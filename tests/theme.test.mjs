import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const styles = await fs.readFile(new URL('../apps/client/src/styles.css', import.meta.url), 'utf8');
const indexHtml = await fs.readFile(new URL('../apps/client/src/index.html', import.meta.url), 'utf8');

function tokenEquals(name, expected) {
  const match = styles.match(new RegExp(`--${name}:\\s*([^;]+);`));
  assert.ok(match, `missing CSS token --${name}`);
  assert.equal(match[1].trim(), expected, `--${name}`);
}

test('client palette comes from the robotics-ai page', () => {
  tokenEquals('color-bg', '#202020');
  tokenEquals('color-accent', '#ff812f');
  tokenEquals('color-accent-soft', '#ff985c');
  tokenEquals('color-accent-rgb', '255 129 47');
  tokenEquals('panel', '#292929');
  tokenEquals('panel-soft', '#333333');
  tokenEquals('surface-hover', '#3a3430');
  tokenEquals('surface-active', '#443229');
  tokenEquals('on-accent', '#202020');
  tokenEquals('field', '#242424');
  tokenEquals('ink', '#f7f7f7');
  tokenEquals('muted', '#bfbfbe');
  tokenEquals('line', '#494949');
  tokenEquals('warn', '#dfc18b');
  tokenEquals('info', '#aebfd8');
  tokenEquals('radius', '16px');
});

test('previous main-site palette is fully replaced', () => {
  for (const stale of ['#272727', '#ff652e', '#f1ac7e', '#9ba8a9', '#333a3d', 'Ubuntu']) {
    assert.ok(!styles.includes(stale), `styles.css still contains ${stale}`);
    assert.ok(!indexHtml.includes(stale), `index.html still contains ${stale}`);
  }
});

test('robotics-ai surface treatments are preserved in layout CSS', () => {
  assert.match(styles, /radial-gradient\(ellipse at 72% 0, #302a26 0, transparent 34rem\)/);
  assert.match(styles, /font-family:\s*Inter,/);
  assert.match(styles, /outline:\s*3px solid var\(--accent\)/);
  assert.match(styles, /tbody tr:hover\s*\{[^}]*background:\s*var\(--surface-hover\)/);
  assert.match(styles, /tbody tr\.active\s*\{[^}]*background:\s*var\(--surface-active\)/);
  assert.match(styles, /scrollbar-color:\s*var\(--accent-soft\)\s+var\(--panel-soft\)/);
  assert.match(styles, /\.pill\.good\s*\{[^}]*rgba\(255, 152, 92, 0\.16\)/);
  assert.match(styles, /\.pill\.warn\s*\{[^}]*rgba\(223, 193, 139, 0\.16\)/);
  assert.match(styles, /\.pill\.info\s*\{[^}]*rgba\(174, 191, 216, 0\.18\)/);
});

test('index.html is Russian with the robotics theme colour and Inter font', () => {
  assert.match(indexHtml, /<html lang="ru">/);
  assert.match(indexHtml, /<title>Панель исследования иммиграции<\/title>/);
  assert.match(indexHtml, /<meta name="theme-color" content="#202020" \/>/);
  assert.match(indexHtml, /family=Inter:wght@400;500;700;800/);
});
