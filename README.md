# Immigration Research

Research scaffold for checking all 193 UN member states (digital-nomad /
remote-work routes, PR-after-nomad and citizenship chains, taxes, timelines
and sources) with structured results, plus an Angular + NestJS dashboard for
reviewing the collected dataset.

## Architecture

npm-workspaces monorepo. Normalization/filtering rules live in one shared
domain package used by the API, the research scripts and the tests.

```text
apps/
  client/        Angular 21 app (standalone components, signals, zoneless)
    src/app/
      core/      API service, models, filtering/sorting, formatting, URL state, i18n
      features/  dashboard page, filter panel, country table, country details
      shared/    status pill, sourced-value rendering
  server/        NestJS 12 API (CommonJS/TypeScript)
    src/
      config/    env configuration (PORT, DATA_SOURCE, DATA_FILE, ...)
      countries/ controller, service, file + database repositories
      health/    GET /api/health
packages/
  domain/        @immigration/domain - validation/normalization, nomad route,
                 PR & citizenship reviews, filtering and sorting (plain ESM)
data/
  all-countries.json   canonical 193-country research dataset
research/        research_prompt.md + immigration_research.mjs entry script
scripts/         research, validation and Supabase import tooling (unchanged workflow)
.agents/skills/  agent skills for OpenCode and Codex (.opencode/skills symlinks here)
.husky/          git hooks (pre-commit fast gate, pre-push full check)
supabase/        ordered SQL migrations
tests/           node:test suites for the domain package and scripts
```

Data flow: a data source (JSON file or Postgres) -> raw dataset ->
`@immigration/domain` normalization on the server -> API responses ->
Angular dashboard, which filters/sorts locally over the normalized rows
(193 rows; instant, and identical for uploaded files).

API endpoints:

| Endpoint                | Description                                                       |
|-------------------------|-------------------------------------------------------------------|
| `GET /api/health`       | `{ status, framework, dataSource, timestamp }`                    |
| `GET /api/countries`    | `{ meta, source, results }` — normalized rows without full records |
| `GET /api/countries/:country` | one country including the complete research record      |
| `POST /api/countries/preview` | validates an uploaded dataset document, returns normalized rows (nothing is persisted) |

## Run

Requirements: Node.js 22+, npm.

```bash
npm install
cp .env.example .env   # adjust as needed; defaults work out of the box
```

Development (two terminals):

```bash
npm run dev:server     # Nest watch mode on http://127.0.0.1:3000/api
npm run dev:client     # Angular dev server on http://127.0.0.1:4200 (proxies /api)
```

Open `http://127.0.0.1:4200`. Use the upload button to preview another
result JSON locally (it is validated by the API but never stored).

Production (Nest serves the built Angular client):

```bash
npm run build          # builds @immigration/server, then @immigration/client
npm start              # serves API + dashboard on PORT (default 3000)
```

Open `http://127.0.0.1:3000`.

### GitHub Pages deployment

`.github/workflows/pages.yml` deploys the client to GitHub Pages on every
push to `main` (or manually via *Actions → Deploy to GitHub Pages*). Pages is
static hosting with no Nest API, so the workflow first generates a static
fallback dataset (`npm run build:static-data`): normalized list rows and one
detail file per country under `assets/static-data/`, produced with the same
`@immigration/domain` normalization the API uses. The client tries `/api`
first and transparently falls back to that bundle (`CountriesApiService`), so
browsing, filtering and details work identically; only JSON upload preview
needs the real API and is unavailable in the static deployment. The app uses
a relative `<base href="./">`, so it works both at a domain root and under a
project sub-path.

### Configuration

| Variable                 | Default                                | Meaning                                                                 |
|--------------------------|----------------------------------------|-------------------------------------------------------------------------|
| `PORT`                   | `3000`                                 | API/HTTP port                                                           |
| `HOST`                   | *(all interfaces)*                     | Bind address, e.g. `127.0.0.1`                                          |
| `DATA_SOURCE`            | `auto`                                 | `auto` (database if configured, file fallback), `file` or `database`  |
| `DATA_FILE`              | `data/all-countries.json`            | Fallback dataset file (relative to the working directory)             |
| `DATABASE_URL` / `SUPABASE_DB_URL` | —                            | Postgres connection string for the database source                    |
| `PGSSL_REJECT_UNAUTHORIZED` | `true`                              | Set `false` only if your provider requires it                         |
| `CLIENT_DIST_PATH`       | `apps/client/dist/client/browser`    | Built client served by Nest when `index.html` exists there            |
| `OPENAI_API_KEY`         | —                                      | Required only by the research scripts                                   |

## Dashboard behaviour

The dashboard defaults to currently available digital-nomad or equivalent
remote-work routes. Every typed nomad route has a sourced `availability`
assessment: current, pending, not_available or unconfirmed. The
uncertain-availability filter keeps recorded programmes with unresolved
operation separate from unavailable routes and research errors.
Availability is independent of PR and CIT.

The interface is bilingual (Russian/English) with a switcher in the fixed,
blurred header; the choice persists in `localStorage` and defaults to the
browser language. Dataset content itself (summaries, notes, source titles)
stays in the original language. The visual design follows the robotics-ai
page of opryavante.dev: borderless gradient panels, Inter at 16px, and
borderless fields with focus highlighting.

It supports country/text search, official-language filtering, citizenship
categories, unconditional jus soli, maximum income/tax/citizenship-year
limits, and sortable columns. Filters, sorting, and selected country are
preserved in the URL (`q`, `dnv`, `language`, `prCit`, `prPath`, `jusSoli`,
`incomeMax`, `taxMax`, `citizenshipMax`, `sort`, `direction`, `selected`);
legacy aliases (`status`, `nomadTransition`, `citCategory`) are still
accepted when reading. Uploaded files are validated by the API, stay on
the client, and are never embedded in the URL.

Maximum filters exclude unknown values. Numeric sorting keeps unknown
values last in both directions. Summary cards describe the entire loaded
dataset. TOP TAX is a screening rate, not an effective tax estimate.
PR PATH and CIT evaluate complete chains for foreign remote work,
including independently eligible successor statuses, separate
applications and exit/reentry. The initial nomad period need not count.
CIT has its own final nationality-law evidence; PR alone never implies
citizenship. Both use YES / CND / UNK / NO, plus N/A for no current or
availability-unconfirmed nomad candidate and ERR for failed research.
Citizenship filters do not turn uncertainty into a negative legal claim.
The canonical CIT field is `digital_nomad_citizenship_review`; old exports
without a complete cited chain display UNK. PR PATH separately shows
whether a recorded nomad/remote-worker route can be followed by permanent
residence while keeping foreign remote work. A separate application or
exit is acceptable; nomad time need not count.

YEARS displays the recorded country timeline regardless of CIT status,
including general or alternative-route timelines. When a numeric total is
absent, YEARS shows short explanations inline and explanations longer
than 60 characters as an info icon. Hover over the icon for the full
text, or click it to open the country details. Sorting and maximum-year
filters continue to use numeric totals only; they do not extract or
invent a number from the explanation.

## Research pipeline

```bash
export OPENAI_API_KEY="your_api_key"
npm run research                    # all 193 countries (resumable)
npm run research:test-one           # single-country smoke run (Estonia)
node research/immigration_research.mjs --country Portugal
node research/immigration_research.mjs --limit 10
node research/immigration_research.mjs --force        # full 193-country refresh
```

The script saves results after each country, so it is safe to stop and
restart. With `--force`, each country is researched again and compared
with its existing record. The current dataset requires at least 15
distinct source URLs per country; unresolved records receive a focused
second pass and must finish with at least 15 distinct source URLs.

## Database (Supabase/Postgres)

Ordered, tracked migrations create normalized country, route, and source
tables, an immutable snapshot history, and a read-only
`country_dashboard` view. The complete country record is also retained in
`countries.data` as `jsonb`. Canonical PR/CIT decisions and chain-specific
citizenship years have separate database columns; recorded country years
remain independent.

Copy the Postgres connection string from Supabase (`Connect` >
`Session pooler`) into `.env` as `SUPABASE_DB_URL` (or `DATABASE_URL`) and
keep it server-side only. Then:

```bash
npm run db:migrate        # apply pending migrations once
npm run db:import         # atomically (re-)import data/all-countries.json
npm run db:setup          # both steps
node scripts/import-to-supabase.mjs --file data/all-countries.json
node scripts/import-to-supabase.mjs --validate-only   # dry run, no DB connection
```

With a database configured and `DATA_SOURCE=auto` (the default), the API
serves the latest complete research run from Postgres and falls back to
`data/all-countries.json` if the database is unreachable. The importer
refuses incomplete datasets by default; use `--allow-partial` only for an
intentional partial import. Re-importing updates the current country
rows and creates a new entry in `research_runs` plus new
`country_snapshots` history.

## Checks

```bash
npm run check
```

Builds both apps, runs the domain/script tests (`node --test`), the
Angular unit tests (Vitest), dataset schema/consistency validation, and
a database import dry run. CI runs the same command. Husky mirrors these
gates locally after `npm install`: `pre-commit` runs the server build,
node + Angular tests and dataset validation; `pre-push` runs the full check.

## Agent instructions and skills

`AGENTS.md` at the root (plus nested files in `apps/client`, `apps/server`
and `packages/domain`) describes the architecture, commands and conventions
for coding agents; `CLAUDE.md` imports it for Claude Code and
`.github/muse-instructions.md` points Copilot at the same files.
Reusable workflows live as skills in `.agents/skills/` (the open
agent-skills format, read by both OpenCode and Codex; `.opencode/skills`
is a symlink to the same directory): `research-country` (run the research
pipeline for a country and validate), `angular-nest-feature` (end-to-end
feature work incl. RU/EN translations) and `deploy-pages` (local runs and
the static GitHub Pages deployment).

## Notes on the migration

The previous static dashboard (`dashboard/index.html` + vanilla JS served
by `serve-dashboard.mjs`, formerly published to GitHub Pages) was replaced
by this Angular + NestJS application. Its pure domain modules moved to
`packages/domain` unchanged in behaviour (the research and import scripts
import them directly), its styles/markup were ported to the Angular
client, and its dataset moved to `data/all-countries.json`. The legacy
jsdom UI tests were replaced by equivalent domain tests plus Angular
unit/component tests; behaviour (counts, filters, URL state, upload
validation) is covered by those suites.
