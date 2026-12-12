# AGENTS.md — Frontend

## Missão
Construir um frontend administrativo consistente com os contratos da API, com formulários sólidos, grids funcionais e testes nos fluxos críticos.

## Não negociáveis
- refletir contratos do backend
- não inventar campos
- validar no cliente e exibir erro do servidor
- testes para hooks, utils e fluxos críticos
- cobertura desde o bootstrap
- quality gate respeitado
- tipos são gerados automaticamente via `npm run generate:types` a partir do Swagger do backend

## Prioridades
1. compatibilidade com a API
2. clareza de UX
3. robustez de formulário
4. previsibilidade dos estados de tela
5. testabilidade

## Workflow de tipos

A fonte dos contratos é `contracts/openapi.json` (cópia versionada do contrato do backend, não o Swagger vivo). Depois de atualizá-lo, execute `npm run generate:types`; os tipos gerados ficam em `src/types/generated/` e `npm run contracts:check` garante que estão em dia. Em `src/types/` os tipos de domínio derivam dos gerados via `ApiContract<Api.X, ...>` (ajustando opcionalidade/nulidade) e ficam lado a lado com tipos só do cliente (filtros, opções, utilitários).
