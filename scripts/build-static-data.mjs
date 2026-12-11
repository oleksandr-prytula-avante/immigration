import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeResults } from '../packages/domain/dataset-model.js';

/**
 * Generates the static fallback dataset used when the app is deployed
 * without the Nest API (e.g. GitHub Pages):
 *
 *   apps/client/src/assets/static-data/list.json
 *   apps/client/src/assets/static-data/details/<slug>.json
 *
 * The shape mirrors the API responses (`GET /api/countries` and
 * `GET /api/countries/:country`) using the canonical domain normalization.
 * The output directory is generated — it is gitignored and rebuilt by CI.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const datasetPath = path.resolve(root, process.env.DATA_FILE ?? 'data/all-countries.json');
const outDir = path.join(root, 'apps/client/src/assets/static-data');
const detailsDir = path.join(outDir, 'details');

function slugify(country) {
  const slug = country
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'country';
}

const document = JSON.parse(await fs.readFile(datasetPath, 'utf8'));
const meta = Array.isArray(document) ? {} : (document.meta ?? {});
const rows = normalizeResults(document);

await fs.rm(outDir, { recursive: true, force: true });
await fs.mkdir(detailsDir, { recursive: true });

const listResults = [];
const usedSlugs = new Set();
for (const row of rows) {
  const { data, ...rest } = row;
  const notes = typeof data?.notes === 'string' ? data.notes : '';

  let slug = slugify(row.country);
  let unique = slug;
  let suffix = 2;
  while (usedSlugs.has(unique)) {
    unique = `${slug}-${suffix}`;
    suffix += 1;
  }
  usedSlugs.add(unique);

  const detailFile = `${unique}.json`;
  const detail = { ...row, notes, meta, source: 'static' };
  await fs.writeFile(path.join(detailsDir, detailFile), JSON.stringify(detail));
  listResults.push({ ...rest, notes, detailFile });
}

await fs.writeFile(
  path.join(outDir, 'list.json'),
  JSON.stringify({ meta, source: 'static', results: listResults }),
);

console.log(
  `static dataset: ${listResults.length} countries -> ${path.relative(root, outDir)}`,
);
