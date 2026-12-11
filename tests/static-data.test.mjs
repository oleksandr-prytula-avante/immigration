import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'front/src/assets/static-data');
const detailsDir = path.join(outDir, 'details');

before(() => {
  execFileSync(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/build-static-data.ts')], {
    cwd: root,
    stdio: 'pipe',
  });
});

test('static build emits a normalized list without full records', async () => {
  const list = JSON.parse(await fs.readFile(path.join(outDir, 'list.json'), 'utf8'));
  assert.equal(list.source, 'static');
  assert.equal(list.meta.last_full_research_date, '2026-08-15');
  assert.equal(list.results.length, 193);
  assert.equal(list.results.filter((row) => row.valid === true).length, 48);
  for (const row of list.results) {
    assert.ok(!('data' in row), `${row.country} must not embed the full record in the static list`);
    assert.equal(typeof row.notes, 'string');
    assert.match(row.detailFile, /^[a-z0-9-]+\.json$/);
  }
  const slugs = list.results.map((row) => row.detailFile);
  assert.equal(new Set(slugs).size, slugs.length, 'detail file names must be unique');
});

test('static build emits one detail file per country with the full record', async () => {
  const list = JSON.parse(await fs.readFile(path.join(outDir, 'list.json'), 'utf8'));
  const files = (await fs.readdir(detailsDir)).sort();
  assert.equal(files.length, 193);

  const uruguay = list.results.find((row) => row.country === 'Uruguay');
  assert.equal(uruguay.detailFile, 'uruguay.json');
  const detail = JSON.parse(await fs.readFile(path.join(detailsDir, uruguay.detailFile), 'utf8'));
  assert.equal(detail.country, 'Uruguay');
  assert.equal(detail.data.country, 'Uruguay');
  assert.equal(detail.nomadTransition.status, 'confirmed');
  assert.equal(detail.prTransition.status, 'confirmed');
  assert.equal(detail.source, 'static');

  const saintKitts = list.results.find((row) => row.country === 'Saint Kitts and Nevis');
  assert.equal(saintKitts.detailFile, 'saint-kitts-and-nevis.json');
  await fs.stat(path.join(detailsDir, saintKitts.detailFile));
});
