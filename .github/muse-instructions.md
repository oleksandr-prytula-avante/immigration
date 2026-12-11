# Copilot instructions

Follow the repository instructions in [`../AGENTS.md`](../AGENTS.md), including
the nested files scoped to the area you are editing:

- [`../apps/client/AGENTS.md`](../apps/client/AGENTS.md) — Angular client
- [`../apps/server/AGENTS.md`](../apps/server/AGENTS.md) — NestJS server
- [`../packages/domain/AGENTS.md`](../packages/domain/AGENTS.md) — shared domain logic

In short: npm-workspaces monorepo (Angular 21 + NestJS 12, Node ≥ 22). Run
`npm run check` from the repository root after changes; it must pass. The
canonical dataset is `data/all-countries.json`. Domain normalization lives only
in `packages/domain` — do not duplicate it in the client or server. The UI is
bilingual RU/EN via `core/i18n/translations.ts` (add keys in both languages);
see the nested client instructions. Reusable agent skills live in
`.agents/skills/` (research-country, angular-nest-feature, deploy-pages).
