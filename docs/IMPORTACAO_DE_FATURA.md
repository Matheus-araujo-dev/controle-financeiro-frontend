# Importação de fatura de cartão (frontend)

Fluxo único: **soltar o arquivo → revisar a tela já preenchida → confirmar com um clique**. O contrato da API está em `contracts/openapi.json`; o comportamento do servidor está descrito no backend em `docs/IMPORTACAO_E_CONCILIACAO_DE_FATURAS.md`.

## 1. Entrada única: "Importar fatura"

Componente `ImportarFaturaDropzone` (`src/features/financeiro/`), usado em três lugares:

| Tela | Uso |
|---|---|
| `/faturas` | Envio sem escolher nada: cartão e fatura são detectados pelo arquivo. |
| `/faturas/:id` | Versão compacta, com a fatura forçada (`faturaId`). |
| `/faturas/:id/conciliar` sem revisão aberta | Envio para a fatura da tela. |

- Aceita arrastar, clicar, colar (Ctrl+V) e vários arquivos de uma vez (PDF até 20 MB; CSV, TXT e OFX até 5 MB). A validação local usa as mesmas mensagens do servidor (`validarArquivoFatura`).
- Não há campo antes do envio. Senha e escolha de cartão só aparecem se o servidor pedir.
- O hook `useImportarFatura` envia um arquivo por vez (`POST /faturas/importacoes` → `202`) e consulta `GET /faturas/importacoes/{id}` a cada 1,5 s. A fila mostra a etapa real: fila, leitura, cartão e fatura, sugestões.
- `aguardandoCartao`: mostra os cartões candidatos e os finais lidos; a escolha chama `POST …/retomar` com `cartaoId`.
- `aguardandoSenha`: pede a senha; `PDF_SENHA_INVALIDA` mostra a mensagem do servidor e limpa o campo para nova tentativa. Em nenhum dos dois casos o arquivo é reenviado.
- `falhou` e erro de envio mostram a mensagem do servidor, com "Enviar de novo" enquanto o arquivo está em memória. Falha passageira na consulta mostra um aviso e a consulta continua; `404` encerra o item.
- Os envios que o servidor já conhece ficam em `localStorage` (chave por usuário, espaço e fatura; só `id` e nome do arquivo) e voltam a ser acompanhados depois de recarregar a página.
- Com um arquivo só, acompanhado na tela, a navegação segue direto para a revisão. Com vários, cada item ganha "Revisar agora".

### Cancelar um envio

Enquanto o arquivo é processado, ou espera a escolha do cartão ou a senha do PDF, o item da fila tem "Cancelar envio". O cancelamento é feito no servidor (`POST /faturas/importacoes/{id}/cancelar`), que devolve o envio como `falhou` com `erro.codigo = IMPORTACAO_CANCELADA`. A fila mostra "Envio cancelado. Nada foi lançado a partir deste arquivo.", sem tom de erro, e oferece "Enviar de novo" (se o arquivo ainda está em memória) e "Remover".

- Se o processamento terminou antes de o pedido chegar (422), a tela consulta o estado real e segue para a revisão.
- Se o envio não existe mais (404), o item vira falha de envio.
- Um envio cancelado restaurado do navegador depois de recarregar aparece como cancelado.

## 2. Revisão (`/faturas/:id/conciliar`)

`ConciliacaoFaturaPage` abre a revisão indicada em `?sessao=`. Sem o parâmetro, retoma sozinha quando há exatamente uma revisão em andamento; com mais de uma, pergunta qual continuar. Os cadastros usados nos campos são carregados uma vez e reaproveitados por 5 minutos.

### Preenchimento automático

Ordem aplicada por `criarRascunho` e `criarLinhas`:

1. rascunho já salvo pelo usuário;
2. memória ou histórico do estabelecimento (`preferencias`), incluindo forma e conta de receita do reembolso;
3. sugestão do servidor (`sugestao`), só nos campos vazios;
4. pagador: o servidor manda o pagador já resolvido em `pagadorSugeridoId` (com `origemPagador`), na ordem memória do estabelecimento → **membro padrão da conta gerencial** do item → histórico/sugestão → pagador padrão do cartão (ou único pagador ativo). Com rateio, o membro padrão só vale quando todas as partes têm o mesmo. Se a resposta não trouxer o campo, `criarRascunho` aplica a mesma ordem com os cadastros carregados.

O pagador preenchido automaticamente fica marcado no rascunho (`pagadorAutomatico`). Ao trocar a conta gerencial (no item, ao dividir, no "Aplicar a todos deste estabelecimento" ou no preenchimento em lote), o membro padrão da conta nova substitui o pagador automático; o pagador escolhido pela pessoa nunca é substituído.

Cada item mostra um selo discreto com a origem (Memória, Histórico, Cadastro ou IA) e a confiança. Sugestão por IA abaixo de 50% entra desmarcada. O vínculo com um lançamento existente só vem pré-escolhido quando a correspondência é clara, única e sem parcelamento divergente; item sem candidato começa como "criar novo".

### Campos do item no celular

- Descrição, valores e observações usam campos nativos com a mesma altura, fundo e contorno do `ComboBox` (`formInlineFieldClass`), não mais `Input`/`InputNumber` do antd, que no tema escuro apareciam sem fundo nem borda.
- **Conta gerencial / rateios**: com uma conta só não há campo de valor (é o total do item). "Dividir em outra conta" abre outra linha; dividido, cada parte mostra a conta e, abaixo, o valor e o botão de remover, e o rodapé mostra "Soma X de Y" (em destaque quando não fecha).
- A conta escolhida aparece pelo nome, com o código à direita em tom secundário (`displayHint`); quando falta espaço o nome ganha reticências e o código continua visível. Vale para todo seletor de conta gerencial (lançamentos, lançamento rápido, compras planejadas).
- Os pagadores aparecem como linhas de 44 px com o botão de remover de tamanho de toque.
- A lista em sheet do `ComboBox` acompanha a área visível (`visualViewport`): com o teclado aberto no Android, busca e resultados ficam logo acima do teclado.

### Celular: barra de ferramentas e rodapé

- Os filtros de situação quebram linha em vez de rolar para fora da tela; abaixo de `sm` mostram rótulos curtos ("Faltam", "Conferir"), com o nome completo e a contagem no nome acessível.
- "Agrupar", "Preencher em lote" e "Pedir sugestões" são botões secundários do mesmo tamanho, com ícone.
- Com a revisão aberta, a página define `scroll-padding` em cima e embaixo: o campo focado não fica escondido atrás do cabeçalho nem do rodapé de confirmação. A linha de progresso do rodapé usa até duas linhas.
- O aviso "Complete …" lista só os campos realmente vazios. A forma de pagamento padrão é a do cartão (a lista de formas traz `ehCartao`), e rascunhos gravados sem forma recebem a do cartão ao reabrir.

### Situações e filtros

Cada item cai em uma situação, com contador no filtro: **Prontos**, **Faltam dados**, **Conferir vínculo**, **Concluídos** (e **Todos**). A tela abre no que precisa de atenção. Há busca, ordenação por valor e agrupamento por estabelecimento (preferência guardada no navegador).

- Candidato com parcelamento diferente fica em "Conferir vínculo" e só vincula depois de marcar "É o mesmo lançamento, mesmo com parcelamento diferente" (`aceitarParcelaDivergente`). Valor diferente exige "Usar o valor da fatura".
- Leitura parcial mostra a diferença em relação ao total da fatura e bloqueia a confirmação (botão e atalho) até "Continuar mesmo assim" (`POST …/aceitar-leitura-parcial`).
  Os números da faixa vêm do contrato e fecham entre si: `diferencaLeitura` = total impresso (`totalDocumento`) − total lido; o "lido" é calculado dessa conta, não da soma dos itens da tela (a leitura também soma saldo anterior e pagamentos).
- A caixa de seleção só fica marcada (e só pode ser marcada) em item pronto: o que está em "Faltam dados" ou "Conferir vínculo" aparece desmarcado e travado até ser resolvido. As caixas marcadas são exatamente o que o rodapé conta e o que é enviado.

### Edição em volume

- **Preencher em lote**: pagador, recebedor e conta gerencial numa única ação sobre os itens visíveis; "Mais campos" inclui ignorar e os campos do reembolso; opção "Só preencher o que está vazio".
- **Aplicar a todos deste estabelecimento**: copia a decisão de um item para os irmãos pendentes.
- Campos do reembolso aparecem sozinhos quando a linha gera reembolso; ao ligar o reembolso em outra linha, forma e conta de receita vêm da última usada.
- A lista não é paginada: desenha 60 itens e acrescenta mais conforme a rolagem (há também o botão "Mostrar mais").
- Cada linha é um `<li>` com a caixa de seleção e o botão de abrir lado a lado (sem controle interativo dentro de outro).

### Atalhos

| Tecla | Ação |
|---|---|
| J / K ou setas | Próximo / anterior item |
| Enter | Abre ou fecha o item em foco |
| X | Marca ou desmarca o item |
| Ctrl+Enter (⌘+Enter) | Confirma os itens prontos marcados |

A dica fica acima da lista em telas largas e os atalhos constam no diálogo aberto por `?`. Não disparam enquanto se digita num campo nem com diálogo aberto.

### Rascunho

Toda alteração vai na hora para uma cópia local (por usuário, espaço e revisão) e, 1,5 s depois da última edição, para o servidor num pedido só (`PUT …/rascunhos`, até 100 itens por pedido). Conflito de versão é repetido com a versão nova até duas vezes; depois vira erro visível com "Tentar de novo". Ao esconder a aba o envio é imediato. Ao reabrir, o que ficou só no navegador é recuperado e avisado. O aviso de saída só aparece quando o servidor recusou o rascunho.

### Confirmação

O rodapé fixo é compacto (até 72 px, uma linha com "N prontos · total", barra fina de progresso e o botão "Confirmar N itens"); o motivo de bloqueio aparece numa linha curta e como descrição acessível do botão. A confirmação é um pedido (`POST …/itens/lote`, em blocos de 100). O resultado vem por item: os que falharam continuam na lista com o motivo do servidor, e a primeira linha recusada é aberta. `409` recarrega a revisão e pede nova confirmação. Com ao menos um item confirmado, `invalidateFinanceiro` invalida faturas, contas a pagar e a receber, painel, extrato, agenda e orçamento. Quando não sobra item pendente, a tela volta para a fatura.

## 3. Valor da fatura nas telas de faturas

Assim que o arquivo é processado, o valor da fatura (`valorTotal`) é o total impresso no documento (`valorDocumento`), mesmo antes da revisão; a soma dos lançamentos vem em `valorConferido`. Na lista (`/faturas`) e no detalhe (`/faturas/:id`, card "Total da fatura (PDF)") aparece abaixo do valor "conferido R$ X de R$ Y" quando os dois diferem (`fatura-conferencia.ts`). Sem documento importado nada muda: o valor é a soma dos lançamentos.

O detalhe da fatura tem o voltar ao lado do título, o status na linha de contexto e as ações ("Revisar importação", "Fechar/Reabrir fatura") com a mesma altura, empilhadas no celular; fechar pede confirmação. Valores usam cor neutra (cores só no status). O card "Lançamentos" mostra "N na importação · M confirmados" da revisão mais recente (`totalItens`/`itensConciliados` em `GET /faturas/{id}/conciliacoes`).

## 4. Celular e PWA

- Revisão em cartões compactos, alvos de toque de 44 px, rodapé fixo acima da barra inferior e sem rolagem horizontal (verificado no e2e).
- `public/manifest.json` declara `share_target` (`POST /faturas/compartilhar`, campo `arquivo`) e o atalho "Importar fatura" (`/faturas?importar=1`).
- `public/share-target.js`, carregado pelo service worker (`workbox.importScripts` em `vite.config.ts`), guarda os arquivos compartilhados num cache temporário e redireciona para `/faturas?compartilhado=N`; a tela lê os arquivos, apaga o cache e os põe na fila.

**Limitações do compartilhamento:** só funciona com o app instalado e o service worker já ativo (Android/Chromium; o iOS não oferece `share_target`). Em desenvolvimento o service worker fica desligado. Se o pedido chegar sem service worker, a rota `/faturas/compartilhar` leva para `/faturas` com o aviso "Não encontramos o arquivo compartilhado". Cada compartilhamento substitui o anterior (até 10 arquivos).

## 5. Testes

| Arquivo | Cobre |
|---|---|
| `ImportarFaturaDropzone.test.tsx` | clique, arrastar, colar, vários arquivos, etapas, cartão ambíguo, senha (inclusive inválida), falhas, cancelamento (200, 422, 404), retomada e compartilhamento |
| `share-target.test.ts`, `importar-fatura-compartilhada.test.ts` | manifesto, service worker e leitura do cache |
| `fatura-conferencia.test.ts`, `FaturasPage.test.tsx`, `FaturaDetailPage.test.tsx` | total do documento e "conferido" na lista e no detalhe |
| `conciliacao-fatura-form.test.ts`, `conciliacao-fatura-revisao.test.ts` | preenchimento (inclusive pagador pelo membro padrão da conta e troca da conta), situações, busca, ordem, agrupamento, lote, montagem do pedido, cópia local |
| `useRevisaoFatura.test.tsx` | gravação automática, conflito, recuperação, confirmação com falha parcial, 409, invalidação |
| `ConciliacaoFaturaPage.test.tsx` | abertura e retomada, filtros, teclado, lote, parcela divergente, leitura parcial |
| `tests/e2e/importar-fatura.spec.ts` | envio → etapas → revisão → confirmação, em desktop e celular, com API simulada |
