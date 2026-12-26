/* accounts-main-button-look.cjs - THE MAIN BUTTON OF CB ACCOUNTS has its accent wherever it stands: in a page's action row, on its own in the page and in a sheet.
 * A stand-in api answers inside the page (nothing leaves the browser). The buttons are put where the screens put theirs and their painted colour is read; a disabled one stays grey.
 * Picture: e2e/shots/accounts-main-button-1138.png
 * Run: node e2e/accounts-main-button-look.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs'); /* every stand-in answer for a contract route is held to the API's shape */
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
async function route(r) {
  const p = new URL(r.request().url()).pathname;
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (p.startsWith('/api/books')) return J(r, 404, { error: 'not served by this look harness', message: 'not served by this look harness' });
  return J(r, 200, r.request().method() === 'GET' ? {} : { ok: true });
}
const tok = () => { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return b({ alg: 'none' }) + '.' + b({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), threw = [];
  const ctx = await b.newContext({ viewport: { width: 1138, height: 674 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.route('**/api/**', (r) => route(C.wrap(r)));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/accounts.html');
  await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
  await p.waitForSelector('#bk_body', { state: 'attached', timeout: 20000 });
  await p.waitForTimeout(1500);
  /* each case: [name, classes, wrapper class] */
  const paint = (where) => p.evaluate((place) => {
    const cases = [['row', 'supact-pri', 'supacts'], ['alone', 'supact-pri', ''], ['pri', 'pri', ''], ['empty', 'btn pri', ''], ['off', 'supact-pri', 'supacts'], ['plain', '', 'supacts']];
    const html = cases.map(([id, cls, wrap]) => '<div class="' + wrap + '"><button type="button" id="mb_' + id + '" class="' + cls + '"' + (id === 'off' ? ' disabled' : '') + '>' + id + '</button></div>').join('');
    if (place === 'page') document.getElementById('bk_body').innerHTML = html;
    else modal('<h3>Sheet</h3>' + html);
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'var(--accent)';
    const accent = getComputedStyle(probe).color;
    probe.remove();
    return Object.fromEntries(cases.map(([id]) => [id, getComputedStyle(document.getElementById('mb_' + id)).backgroundColor === accent]));
  }, where);
  for (const where of ['page', 'sheet']) {
    const lit = await paint(where);
    ok(lit.row && lit.alone && lit.pri && lit.empty, where + ': a main button has the accent in an action row and alone: ' + JSON.stringify(lit));
    ok(!lit.off && !lit.plain, where + ': a disabled one and a plain one do not');
    if (where === 'page') await p.screenshot({ path: path.join(SHOTS, 'accounts-main-button-1138.png') });
  }
  /* the entry sheet's own main button (Save) reads in the light and in the dark theme: at least 4.5 to 1 */
  for (const theme of ['cream', 'dark']) {
    await p.evaluate((key) => localStorage.setItem('cb_theme', key), theme);
    await p.reload();
    await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
    await p.waitForTimeout(1000);
    /* the sheet's styles come with its first opening; the opening itself may wait for reads this stand-in does not serve, so it is not waited for */
    await p.evaluate(() => { enOpen({ kind: 'journal' }); });
    await p.waitForSelector('#entrysheet', { state: 'attached', timeout: 20000 });
    await p.waitForTimeout(800);
    const seen = await p.evaluate(() => {
      const sheet = document.getElementById('entrysheet');
      const save = sheet.appendChild(document.createElement('button'));
      save.className = 'en-btn pri';
      save.textContent = 'Save';
      const style = getComputedStyle(save);
      const light = (colour) => { const [r, g, b] = colour.match(/[\d.]+/g).slice(0, 3).map((n) => { const c = Number(n) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const [hi, lo] = [light(style.color), light(style.backgroundColor)].sort((a, c) => c - a);
      return { theme: document.documentElement.getAttribute('data-theme'), ink: style.color, ground: style.backgroundColor, ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10 };
    });
    ok(seen.ratio >= 4.5, theme + ': Save on the entry sheet reads: ' + JSON.stringify(seen));
    if (theme === 'cream') ok(seen.ink === 'rgb(255, 255, 255)' && seen.ground === 'rgb(22, 105, 63)', 'light is as it was: white on the green: ' + JSON.stringify(seen));
    await p.screenshot({ path: path.join(SHOTS, 'accounts-main-button-' + theme + '.png') });
  }
  ok(threw.length === 0, 'no page error: ' + threw.slice(0, 2).join(' | '));
  ok(...C.finish());
  await b.close(); srv.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX crashed ' + e.stack); process.exit(1); });
