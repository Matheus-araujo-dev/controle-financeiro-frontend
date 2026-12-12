# Frontend - Controle Financeiro

[![CI](https://github.com/Matheus-araujo-dev/controle-financeiro-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/Matheus-araujo-dev/controle-financeiro-frontend/actions/workflows/ci.yml)

SPA/PWA do controle financeiro familiar. Consome a API REST do backend (`/api/v1`).

## Stack

| Categoria | Tecnologia |
|-----------|------------|
| Framework | React 19 + Vite |
| Linguagem | TypeScript |
| UI | Componentes próprios com Tailwind CSS v4 (design system em `src/styles` e `src/components`); Ant Design em telas pontuais |
| Dados remotos | TanStack Query + Axios |
| Formulários | React Hook Form + Zod |
| Estado global | Zustand |
| Rotas | React Router |
| Gráficos | Recharts |
| PWA | vite-plugin-pwa (Workbox) |
| Testes | Vitest + Testing Library (unitários) e Playwright (E2E) |

## Scripts

```bash
npm install             # Instalar dependências
npm run dev             # Servidor de desenvolvimento
npm run build           # Typecheck + build de produção
npm run typecheck       # Só o typecheck
npm run lint            # ESLint
npm run test            # Testes unitários (Vitest)
npm run coverage        # Testes com cobertura (mínimo 80% em linhas, funções, statements e branches)
npm run test:e2e        # Testes E2E (Playwright)
npm run pwa:check       # Confere ícones/manifesto/handler de push do PWA
npm run contracts:check # Confere se os tipos gerados batem com contracts/openapi.json
npm run generate:types  # Regera src/types/generated a partir de contracts/openapi.json
npm run security:audit  # audit-ci com a política de .audit-ci.json
npm run quality:check   # Lint + pwa:check + build + cobertura
```

## Estrutura

```
src/
├── app/            # Providers da aplicação
├── components/     # Componentes compartilhados (dados, formulários, layout, feedback)
├── constants/      # Navegação e constantes
├── features/       # Funcionalidades por módulo
├── hooks/          # Hooks compartilhados
├── layouts/        # Shell da aplicação
├── pages/          # Páginas fora de features
├── routes/         # Definição de rotas
├── security/       # CSP e configuração de headers
├── services/http/  # Clientes HTTP por recurso
├── shared/         # Utilitários (datas, moeda, exportação)
├── store/          # Estado global (Zustand)
├── styles/         # Tema e tokens
├── test/           # Utilitários de teste
└── types/          # Tipos; `generated/` vem de contracts/openapi.json
```

## Execução local

```bash
npm install
cp .env.example .env.local   # ajuste as variáveis
npm run dev
```

Variáveis principais (veja `.env.example`): `VITE_API_BASE_URL` (termina em `/api/v1`), `VITE_AUTH_MODE`, `VITE_GOOGLE_CLIENT_ID`, `VITE_PRODUCT_PENDING_ENABLED`.

## Rotas principais

- `/dashboard`, `/agenda`, `/pendencias`, `/fechamento`, `/relatorios`, `/orcamento`, `/simulador-compra`
- Financeiro: `/contas-pagar`, `/contas-receber`, `/movimentacoes`, `/faturas` (detalhe, conciliação e importação), `/recorrencias`, `/conciliacoes`
- Planejamento: `/compras-planejadas`, `/planos`, `/investimentos`, `/alertas`
- Cadastros: `/pessoas`, `/formas-pagamento`, `/contas-bancarias`, `/cartoes`, `/contas-gerenciais`
- Importações e agente: `/importacoes-whatsapp`, `/agente/chat`, `/agente/whatsapp`
- Conta: `/familia`, `/seguranca/api-keys`, `/seguranca/llm`
- Públicas: `/login`, `/auth/callback`, `/convite/:token`

A lista completa está em `src/routes/router.tsx` e `src/routes/route-definitions.tsx`.

## Qualidade

- CI (`.github/workflows/ci.yml`): lint, contratos, typecheck e auditoria; testes com cobertura; build, `pwa:check` e E2E (também contra o build de produção via `vite preview`), em jobs paralelos.
- Cobertura mínima: 80% linhas, funções e statements; 70% branches (`vitest.config.ts`).
- O job do SonarQube foi removido até haver `SONAR_TOKEN`/`SONAR_HOST_URL`; o lcov segue publicado como artefato.
- `npm audit` para vulnerabilidades.

## Documentação

- `docs/CODE_REVIEW.md` — achados do code review e status de cada item.
- `docs/API_CONTRACT_IMPLEMENTATION.md`, `docs/SECURITY_IMPLEMENTATION.md`, `docs/REPORTS_IMPLEMENTATION.md`, `docs/SHARED_TABLE_STANDARD_2026_10_15.md`, `docs/01_ESTRATEGIA_DE_TESTES_FRONTEND.md` — referência viva.
- `docs/historico/` — diários, planos e notas de entregas antigas (não refletem necessariamente o código atual).
