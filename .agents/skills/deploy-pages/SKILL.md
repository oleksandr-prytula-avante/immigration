---
name: Deploy Pages
description: Build, run locally, and deploy this app — production Nest server serving the client, and the static GitHub Pages deployment with its generated dataset. Use when asked to run/start the app, verify a build, or deploy to GitHub Pages.
---

# Run and deploy

All commands run from the repository root. Node ≥ 22.

## Local development

```bash
npm install
npm run dev:server   # Nest watch on :3000/api
npm run dev:client   # Angular dev server on :4200, proxies /api to Nest
```

## Production (single process)

```bash
npm run build        # @immigration/server, then @immigration/client
npm start            # Nest serves API + apps/client/dist/client/browser on PORT (3000)
```

Verify with `curl http://127.0.0.1:3000/api/health` and the dashboard at
`http://127.0.0.1:3000/`. Env knobs: `PORT`, `HOST`, `DATA_SOURCE`
(`auto|file|database`), `DATA_FILE`, `DATABASE_URL`/`SUPABASE_DB_URL`,
`CLIENT_DIST_PATH` — see `.env.example`.

## GitHub Pages (static, no API)

GitHub Pages cannot run the Nest server. `.github/workflows/pages.yml`
deploys on push to `main` (or manual dispatch) in this order:
`npm ci` → `npm run check` → `npm run build:pages` → upload
`apps/client/dist/client/browser`.

`build:pages` = `build:static-data` + client build.
`scripts/build-static-data.mjs` generates, from `data/all-countries.json`
using the canonical `@immigration/domain` normalization:

- `assets/static-data/list.json` — same shape as `GET /api/countries`
  (plus `detailFile` per row)
- `assets/static-data/details/<slug>.json` — one file per country, same
  shape as `GET /api/countries/:country`

`CountriesApiService` tries the API first and falls back to these assets,
so browsing/filtering/details work identically on Pages. JSON upload
preview needs the real API and is unavailable statically. The app uses
relative paths (`api/...`, `assets/...`) and `<base href="./">` — do not
switch back to absolute paths, they break under a project sub-path.

One-time setup if the deploy job fails on the Pages step: repository
*Settings → Pages → Source: GitHub Actions*, then re-run the workflow.

## Before deploying

- `npm run check` must pass (husky pre-commit/pre-push run the same gates).
- Never commit `dist/`, `.angular/`, generated `static-data/` or `.env`;
  the workflow regenerates everything from source + dataset.
- Eyeball the result: dashboard loads, default filter shows the nomad
  routes, switching RU/EN works, and (on Pages) details open from the
  static bundle. Simulate Pages locally by serving
  `apps/client/dist/client/browser` under a sub-path and checking
  `assets/static-data/list.json` resolves.
