# API-01 — contratos derivados do OpenAPI

## Necessidade

Os DTOs eram declarados manualmente no frontend, permitindo divergências silenciosas em campos, enums e nulabilidade. O contrato gerado agora serve como fonte das propriedades dos modelos consumidos pela aplicação, mantendo o backend e o frontend como repositórios independentes.

## Implementação

Mais de 100 declarações em `src/types/` passaram a derivar de `src/types/generated/api.ts`. O helper somente de tipos `ApiContract` preserva as expectativas existentes de campos presentes, campos opcionais e nulos, compensando a marcação ampla de propriedades opcionais do Swagger atual. Objetos aninhados usam os aliases locais derivados. Os filtros de tela, paginação genérica, estado de autenticação local, códigos de exibição mais restritos e compatibilidade legada continuam como modelos de UI.

Campos de detalhes e tokens também usam `Pick` do contrato gerado. Mudanças de tipo ou remoção de propriedades no OpenAPI passam a quebrar a compilação dos respectivos aliases/consumidores, em vez de manter uma definição manual desconectada.

O cruzamento encontrou uma divergência concreta em investimentos: `JsonStringEnumConverter` retorna nomes de enums, enquanto os selects e filtros existentes usam valores numéricos. O adapter HTTP normaliza respostas para esses valores numéricos, tanto em listagens como em operações individuais; continua aceitando o formato numérico legado. Os mapas são exaustivos em relação aos enums gerados. A estrutura dos formulários e os payloads numéricos aceitos pelo backend foram preservados.

## Validação

- Typecheck completo validado após primeira migração; repetido após refinamentos finais.
- TDD do adapter: o teste reproduziu `RendaFixa`/`Diaria` chegando como strings antes da correção; depois passou com valores UI 1/1. Cobre também respostas numéricas legadas e detalhe individual.
- Cobertura do adapter: 100% linhas, statements, funções e branches; mínimo 80% mantido.
- Testes existentes de tela, exportação e HTTP de investimentos executados como regressão.
- Gate global e promoção DEVELOP→main continuam sob responsabilidade do integrador. Nenhuma etapa é concluída antes das duas pipelines verdes.

## Escopo dos modelos locais

Aliases e refinamentos TypeScript não validam JSON em tempo de execução. Esta etapa mantém as garantias já existentes dos serviços; não introduz coerção global de dados nem altera significado de valores nulos. Campos extras de compatibilidade, como `contaVinculadaId`, permanecem explicitamente no modelo de UI, não no gerado. O arquivo gerado deve ser atualizado pelo script oficial, nunca editado manualmente.

## Migração dos contratos restantes (API-08)

Anexos, fechamento mensal, conciliação bancária e de fatura, pessoas (resumo financeiro), família, agente (insights, categorização, conversas, WhatsApp), planos, investimentos (envelopes paginados) e importação de fatura agora derivam de `types/generated/api.ts` via `ApiContract`. Os tipos de conciliação bancária que continuam locais são modelos de tela, adaptados em `conciliacoes-api.ts`. O teste `src/types/contracts-guard.test.ts` falha se qualquer `*-api.ts` em `src/` (fora de `generated/`) declarar `export interface`: modelos de API novos devem nascer como alias do contrato gerado.

## Contrato de dezembro/2026 (backend #279 e #281)

`contracts/openapi.json` foi atualizado com o contrato do backend #281 (que inclui o #279) e os tipos foram regenerados. Este PR só pode ir para `main` depois que o backend #281 estiver em produção: as rotas e os campos abaixo não existem na versão anterior da API.

| Item | O que mudou no front |
| --- | --- |
| LOG-09 | `linhasIgnoradas` na resposta da criação da conciliação: ao importar o extrato, um aviso diz quantas linhas foram ignoradas (sem data ou valor legível); o detalhe mostra o aviso quando o campo vier preenchido. |
| API-13 | Resumo da pessoa usa `aPagar` (a pessoa é pagadora) e `aReceber` (a pessoa é recebedora), contando contas a pagar e a receber nas duas direções; `contasRecentes[].direcao` vira o selo "Deve"/"Tem a receber". |
| ARQ-02 | Cancelar conta com vinculada envia `cancelarContaVinculada: true` numa única chamada; editar envia `propagarParaVinculada: true` quando o usuário escolhe "Salvar nas duas". O diálogo pergunta antes de salvar. |
| PERF-08 | Lista de conciliações em `GET /conciliacoes/paginado` (`page`, `pageSize`, `busca`), com o nome da conta em `contaBancariaNome`. |
| BUG-20 | Movimentações agrupadas por conta usam `summary.porContaBancaria`. |
| PROD-01 | Realizar compra planejada envia `valorCompra` (campo "Valor da compra"). |
| CC-10 | Cancelar plano e transferência usam `POST .../cancelar`; conciliar e ignorar item do extrato usam `POST`. |
| PRD-01/02 | Fatura mostra a compra cancelada riscada ao lado da linha de estorno (o total confere); a conta com reembolso pendente oferece "Cancelar reembolso" (`POST /reembolsos/{grupoReembolsoId}/cancelar`). |
| `pageSize` | O backend limita `pageSize` a 1000; `src/security/page-size-limit.test.ts` falha se algum `pageSize` literal ou constante de página passar disso. |

O cabeçalho `Idempotency-Key` aceito em `POST /contas-pagar` e `/contas-receber` ainda não é enviado pelo front.
