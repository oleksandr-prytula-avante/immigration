import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const styles = await fs.readFile(new URL('../front/src/styles.css', import.meta.url), 'utf8');
const indexHtml = await fs.readFile(new URL('../front/src/index.html', import.meta.url), 'utf8');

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
  // Flat page background like the site's screen revision (no body radial glow).
  assert.match(styles, /body\s*\{[^}]*background:\s*var\(--bg\);/);
  assert.ok(!styles.includes('ellipse at 72% 0'), 'body radial gradient must be gone');
  assert.match(styles, /font-family:\s*Inter,/);
  assert.match(styles, /outline:\s*3px solid var\(--accent\)/);
  assert.match(styles, /tbody tr:hover\s*\{[^}]*background:\s*rgba\(58, 52, 48, 0\.72\)/);
  assert.match(styles, /tbody tr\.active\s*\{[^}]*background:\s*rgba\(68, 50, 41, 0\.85\)/);
  assert.match(styles, /scrollbar-color:\s*var\(--accent-soft\)\s+var\(--panel-soft\)/);
  assert.match(styles, /\.pill\.good\s*\{[^}]*linear-gradient\(135deg, rgba\(255, 152, 92, 0\.24\)/);
  assert.match(styles, /\.pill\.warn\s*\{[^}]*linear-gradient\(135deg, rgba\(223, 193, 139, 0\.24\)/);
  assert.match(styles, /\.pill\.info\s*\{[^}]*linear-gradient\(135deg, rgba\(174, 191, 216, 0\.26\)/);
});

test('robotics-ai gradient treatments soften the panels', () => {
  // Project-card diagonal used for the main panels.
  assert.match(styles, /background:\s*linear-gradient\(155deg, #2f2f2f, var\(--panel\) 55%\)/);
  // Hero radial glow on the metric cards.
  assert.match(styles, /radial-gradient\(ellipse at 100% 0, rgba\(68, 50, 41, 0\.65\), transparent 70%\)/);
  assert.match(styles, /\.metrics span\s*\{[^}]*color:\s*var\(--accent-soft\)/);
  // Timeline gradient on filters and the table wrap.
  assert.match(styles, /background:\s*linear-gradient\(160deg, var\(--panel-soft\), var\(--panel\) 34%\)/);
  // Sticky header: translucent gradient + blur, like the site topbar.
  assert.match(styles, /backdrop-filter:\s*blur\(12px\)/);
  assert.match(styles, /linear-gradient\(180deg, rgba\(51, 51, 51, 0\.94\), rgba\(41, 41, 41, 0\.88\)\)/);
  // Even-row striping lets the panel gradient show through.
  assert.match(styles, /tbody tr:nth-child\(even\)\s*\{[^}]*background:\s*rgba\(36, 36, 36, 0\.55\)/);
  // Accent gradients on the primary button, language switch and explain callout.
  assert.match(styles, /\.file-button\s*\{[^}]*linear-gradient\(135deg, var\(--accent\), var\(--accent-soft\)\)/);
  assert.match(styles, /\.lang-switch button\[aria-pressed="true"\]\s*\{[^}]*linear-gradient\(135deg, var\(--accent\), var\(--accent-soft\)\)/);
  assert.match(styles, /linear-gradient\(90deg, rgba\(var\(--color-accent-rgb\) \/ 0\.16\), rgba\(var\(--color-accent-rgb\) \/ 0\.04\)\)/);
  // Tax brackets reuse the project-card gradient.
  assert.match(styles, /\.tax-bracket\s*\{[^}]*linear-gradient\(155deg, #2f2f2f, var\(--panel\) 55%\)/);
  // Flat panels: no drop shadow (site screen revision), separation by surface only.
  assert.match(styles, /\.metrics article,\s*\.filters,\s*\.table-wrap,\s*\.details\s*\{[^}]*box-shadow:\s*none;/);
  assert.match(styles, /table\s*\{[^}]*font-size:\s*14px;/);
});

test('fixed blurred header, borderless elements and site typography', () => {
  // Fixed header like the robotics-ai topbar (74px, sticky, blurred).
  assert.match(styles, /\.topbar\s*\{[^}]*position:\s*sticky[^}]*top:\s*0[^}]*height:\s*var\(--header-h\)/);
  assert.match(styles, /\.topbar\s*\{[^}]*backdrop-filter:\s*blur\(16px\)/);
  assert.match(styles, /\.brand-mark\s*\{[^}]*background:\s*var\(--surface-active\)/);
  // Borderless panels and fields (site screen revision), row separators stay.
  assert.match(styles, /\.metrics article,\s*\.filters,\s*\.table-wrap,\s*\.details\s*\{[^}]*border:\s*0;/);
  assert.match(styles, /\.filters label\s*\{[^}]*border:\s*0;/);
  assert.match(styles, /input,\s*select\s*\{[^}]*border:\s*0;/);
  assert.match(styles, /\.lang-switch\s*\{[^}]*border:\s*0;/);
  // Filter focus highlight and active-state highlighting.
  assert.match(styles, /\.filters label:focus-within\s*\{[^}]*background:\s*var\(--surface-hover\)/);
  assert.match(styles, /tbody tr\.active \.country-name\s*\{[^}]*color:\s*var\(--accent-soft\)/);
  assert.match(styles, /th\[aria-sort="ascending"\] button,\s*th\[aria-sort="descending"\] button\s*\{[^}]*color:\s*var\(--accent-soft\)/);
  // Right details panel sticks below the fixed header and scrolls internally.
  assert.match(styles, /--header-h:\s*74px;/);
  assert.match(styles, /\.details\s*\{[^}]*top:\s*calc\(var\(--header-h\) \+ 18px\)/);
  assert.match(styles, /\.details\s*\{[^}]*max-height:\s*calc\(100vh - var\(--header-h\) - 36px\)/);
  assert.match(styles, /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(380px, 460px\)/);
  // Header actions share one height (language switch and upload button).
  assert.match(styles, /\.lang-switch\s*\{[^}]*height:\s*40px;/);
  assert.match(styles, /\.lang-switch button\s*\{[^}]*height:\s*34px;/);
  assert.match(styles, /\.file-button\s*\{[^}]*height:\s*40px;/);
  // Typography and button sizes from the site.
  assert.match(styles, /font-size:\s*16px;\s*line-height:\s*1\.6;/);
  assert.match(styles, /\.file-button\s*\{[^}]*padding:\s*0 16px[^}]*font-size:\s*13px[^}]*line-height:\s*1;/);
});

test('index.html is Russian with the robotics theme colour and Inter font', () => {
  assert.match(indexHtml, /<html lang="ru">/);
  assert.match(indexHtml, /<title>Панель исследования иммиграции<\/title>/);
  assert.match(indexHtml, /<meta name="theme-color" content="#202020" \/>/);
  assert.match(indexHtml, /family=Inter:wght@400;500;700;800/);
});
