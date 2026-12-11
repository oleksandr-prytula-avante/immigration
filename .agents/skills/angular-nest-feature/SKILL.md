---
name: Angular Nest Feature
description: Add or change a feature end-to-end in this repo — domain rules in packages/domain, Nest API in apps/server, Angular UI in apps/client with RU/EN translations, plus tests. Use for new endpoints, pages, components, filters, or API changes.
---

# Angular + Nest feature, end to end

Run everything from the repository root. Read `AGENTS.md` first, then the
nested `AGENTS.md` of the area you touch (`packages/domain`, `apps/server`,
`apps/client`).

## 1. Domain rules first (if behavior changes)

- Canonical logic lives in `packages/domain/*.js` (plain ESM, zero deps,
  no build). It is consumed by the Nest server (package name
  `@immigration/domain/...js`), the node scripts in `scripts/` (relative
  imports) and the tests. Never duplicate normalization/filtering elsewhere.
- Adding an export: update the sibling `.d.ts` and the `exports` map in
  `packages/domain/package.json`.
- Error-message wording is asserted by regexes in `tests/*.test.mjs` —
  change messages and tests together.
- Client filtering (`apps/client/src/app/core/filtering.ts`) is a port of
  `filter-model`: keep the semantics identical (max filters exclude
  unknowns, numeric sorts keep nulls last in both directions).

## 2. Server (`apps/server`)

- Structure: `countries/`-style modules — controller → service →
  repositories. Add endpoints to the matching module; keep controllers thin.
- Config: paths resolve from the repo root via
  `src/config/configuration.ts` (`resolveRepoRoot()`), **never** from
  `process.cwd()` — npm runs workspace scripts inside `apps/server`.
- Data sources: file (`data/all-countries.json`, mtime-cached) and
  database (`DATA_SOURCE=auto|file|database`); secrets only from env,
  never to the client.
- Uploads/preview: bodies up to the full dataset (~11 MB) — the 25mb
  body limit in `main.ts` is load-bearing. Do not put whitelist DTO
  validation on the preview endpoint; domain validation produces the errors.

## 3. Client (`apps/client`)

- Standalone components, signals, `OnPush`, zoneless. Areas:
  `core/` (api service, models, filtering, format, url-state, i18n),
  `features/` (pages and feature components), `shared/` (small reusable UI).
- **Translations are mandatory in both languages.** Add keys to both `ru`
  and `en` in `core/i18n/translations.ts` (a parity test enforces this),
  use `i18n.t('key')` in templates and pass `i18n.current()` to format
  helpers. Money uses `ru-RU`/`en-US` formatting — note NBSP separators in
  ru-RU expectations. Dataset content itself stays untranslated.
- URL query state (`core/url-state.ts`) keeps legacy parameter names and
  aliases; defaults are omitted from the URL.
- Styling: robotics-ai palette tokens in `src/styles.css`
  (`--paper #202020`, accent `#ff812f`, peach `#ff985c`, blue `#aebfd8`,
  gold `#dfc18b`); fixed blurred header with brand (no big page title),
  borderless gradient panels/fields, focus highlighting, Inter at 16px.
  `tests/theme.test.mjs` guards the palette, gradients and header.
- API calls use relative paths (`api/...`) so dev proxy, same-origin
  production and the GitHub Pages sub-path all work.

## 4. Tests and verification

- Domain/API behavior: extend `tests/*.test.mjs` (node:test). API tests in
  `tests/api.test.mjs` boot the built server — run `npm run build:server`
  first if `dist/` is stale.
- Client logic/UI: `*.spec.ts` next to the code (`npm run test:client`,
  Vitest + jsdom). Mock `CountriesApiService` for component tests.
- Static GitHub Pages bundle: `tests/static-data.test.mjs` if you touch
  the list/detail projections (`scripts/build-static-data.mjs`).
- Finish with `npm run check` (also enforced by husky pre-push and CI).
  Do not commit `dist/`, `.angular/`, generated `static-data/` or `.env`.
