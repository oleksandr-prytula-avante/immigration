import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEntry = path.join(root, 'apps/server/dist/main.js');
const built = existsSync(serverEntry);

let child = null;
let baseUrl = null;

async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return response;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw lastError ?? new Error('server did not start in time');
}

before(async (t) => {
  if (!built) {
    t.skip('server is not built (run: npm run build:server)');
    return;
  }
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [serverEntry], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_SOURCE: 'file' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForHealth(baseUrl);
});

after(async () => {
  if (!child) return;
  child.kill('SIGTERM');
  await new Promise((resolve) => {
    child.once('exit', resolve);
    setTimeout(() => {
      child.kill('SIGKILL');
      resolve();
    }, 5000).unref();
  });
  child = null;
});

test('health endpoint reports the service', async (t) => {
  if (!built) return t.skip('server is not built');
  const body = await (await fetch(`${baseUrl}/api/health`)).json();
  assert.equal(body.status, 'ok');
  assert.equal(body.framework, 'NestJS');
  assert.equal(body.dataSource, 'file');
  assert.ok(!Number.isNaN(Date.parse(body.timestamp)));
});

test('countries list returns normalized rows without full records', async (t) => {
  if (!built) return t.skip('server is not built');
  const response = await fetch(`${baseUrl}/api/countries`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.source, 'file');
  assert.equal(body.meta.last_full_research_date, '2026-08-15');
  assert.equal(body.results.length, 193);
  assert.equal(body.results.filter((row) => row.valid === true).length, 48);
  for (const row of body.results) {
    assert.ok(!('data' in row), `${row.country} must not embed the full record in the list`);
    assert.equal(typeof row.notes, 'string');
    assert.ok(row.nomadTransition && row.prTransition);
  }
  const uruguay = body.results.find((row) => row.country === 'Uruguay');
  assert.equal(uruguay.nomadTransition.status, 'confirmed');
  assert.equal(uruguay.prTransition.status, 'confirmed');
  assert.equal(uruguay.citizenshipYears, 5);
});

test('country detail returns the full record and 404s for unknown countries', async (t) => {
  if (!built) return t.skip('server is not built');
  const detail = await (await fetch(`${baseUrl}/api/countries/Uruguay`)).json();
  assert.equal(detail.country, 'Uruguay');
  assert.equal(detail.data.country, 'Uruguay');
  assert.ok(Array.isArray(detail.data.sources) && detail.data.sources.length >= 15);

  const missing = await fetch(`${baseUrl}/api/countries/${encodeURIComponent('Нет Такой Страны')}`);
  assert.equal(missing.status, 404);
});

test('preview rejects invalid datasets and accepts minimal ones', async (t) => {
  if (!built) return t.skip('server is not built');
  const bad = await fetch(`${baseUrl}/api/countries/preview`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ results: [{ country: 'Broken', languages: { official_languages: [1] } }] }),
  });
  assert.equal(bad.status, 400);
  const badBody = await bad.json();
  assert.match(badBody.message, /official languages/);

  const good = await fetch(`${baseUrl}/api/countries/preview`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify([{ country: 'Тест' }]),
  });
  assert.ok(good.status >= 200 && good.status < 300);
  const goodBody = await good.json();
  assert.equal(goodBody.results.length, 1);
  assert.equal(goodBody.results[0].country, 'Тест');
});

test('root serves the built Russian client with the robotics theme', async (t) => {
  if (!built) return t.skip('server is not built');
  const html = await (await fetch(`${baseUrl}/`)).text();
  assert.match(html, /<title>Панель исследования иммиграции<\/title>/);
  assert.match(html, /theme-color" content="#202020"/);
  assert.match(html, /lang="ru"/);
});
