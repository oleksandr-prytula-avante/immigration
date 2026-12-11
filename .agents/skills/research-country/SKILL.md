---
name: Research Country
description: Research or refresh one country's immigration record with research/immigration_research.mjs, validate the dataset, and keep data/all-countries.json consistent. Use when asked to research a country, update a country record, re-run the research pipeline, or fix dataset validation errors.
---

# Research a country

All commands run from the repository root. The canonical result file is
`data/all-countries.json` — never write research results anywhere else
(test runs may use `data/test-<slug>.json`).

## Prerequisites

- `OPENAI_API_KEY` in `.env` (see `.env.example`). Without it the script
  fails fast with a clear message — do not work around it by hand-editing JSON.
- The prompt template lives at `research/research_prompt.md`
  (placeholders `{{COUNTRY}}` and `{{TODAY}}`). Read it before changing
  research criteria; edit it carefully — it defines the whole schema.
- Country list: `countries.un-members-193.json` (193 UN member states).

## Workflow

1. Single-country trial (writes a side file, does not touch the dataset):

   ```bash
   npm run research:test-one
   # equivalent explicit form:
   node research/immigration_research.mjs --country Portugal --out data/test-portugal.json
   ```

2. Real run for one country (merges into the canonical dataset, saves
   progress after every country — safe to stop and restart):

   ```bash
   node research/immigration_research.mjs --country Portugal
   ```

3. Re-research and compare against the existing record:

   ```bash
   node research/immigration_research.mjs --country Portugal --force
   node research/immigration_research.mjs --force   # all 193 countries
   ```

   Useful flags: `--limit N`, `--start <Country>`, `--model <name>`,
   `--out <path>`, `--schema-out <path>` (dump the JSON schema and exit —
   handy smoke test that needs no API key).

4. Validate before considering the work done:

   ```bash
   npm run data:validate   # schema, cited availability/PR/CIT chains, >=15 sources/country
   npm test                # dataset/domain regression tests
   ```

5. If validation fails, fix the research (re-run with `--force` or a
   focused pass), not the validator. Unresolved markers trigger a focused
   second pass inside the script; records must finish with at least 15
   distinct source URLs and complete cited reviews for PR and citizenship.
   Honest explained `null`s beat invented values.

## Rules

- Do not hand-edit `data/all-countries.json` to fake sources, dates or
  reviews; every claimed route/PR/citizenship path needs `source_ids`
  that resolve to entries in `sources` with safe http(s) URLs.
- Availability (`current`/`pending`/`not_available`/`unconfirmed`), PR
  path and CIT chain are independent assessments — see
  `packages/domain/AGENTS.md` and `scripts/*-schema.mjs`.
- Alternative runner using the Codex CLI instead of the OpenAI API:
  `scripts/research-with-codex.mjs` (reads `research/research_prompt.md`).
- After a successful dataset update, `npm run check` must pass before
  committing (husky pre-push enforces the same).
