'use strict';
/* tools/box-taccount-proof.cjs — the T-account proof ON a SIT box (23 Dec 2026, BKS030). Run in the Playwright image with --network host.
 * Signs in the box's AU owner seat, posts ONE bank-to-bank contra (POST /api/books/contra) on that test shop, serves THIS checkout's public/ with /api proxied to the box api,
 * then at 1366 and 390, light and dark: the bank T, the two T's of the contra, the Day book switch pressed once per view.
 * Records the T's closing against the Statement's closing from the SAME api answer (two carried figures, never computed here).
 * ID        BKS030P
 * OWNER     cb-accounting
 * OWNS      the T-account box proof (one contra, the T and the two T's, the Day book switch, pictures)
 * CALLED BY  a lane by hand on a booked SIT box (scp + a literal ssh run line); never CI
 * FLOW      sign in → POST /api/books/contra → walk the page → shots + ok/FAIL lines
 * CARD      14-accounting/books
 * RISK      posts ONE test contra on a test shop
 * env: API (the box api, never production) · WEB (tree with public/) · CODE (tester code) · USER_NAME · OUT. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const API = process.env.API || 'http://172.18.0.4:3000', OUT = process.env.OUT || '/out', USER = process.env.USER_NAME || 'cbt-bhv-au-a@test.chitbridge', CODE = process.env.CODE;
const DEVICE = '7e3c1a52-1119-4c0d-9a2b-5f0e1d2c3b4a';
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) { pass++; console.log('  ok   ' + what); } else { fail++; console.log('  FAIL ' + what + (info ? ' :: ' + String(info).slice(0, 400) : '')); } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const call = (method, p, body, tok) => new Promise((res, rej) => {
  const d = body ? JSON.stringify(body) : '';
  const q = http.request(API + p, { method, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEVICE }, tok ? { authorization: 'Bearer ' + tok } : {}, d ? { 'content-length': Buffer.byteLength(d) } : {}) }, (r) => { let s = ''; r.on('data', (c) => (s += c)); r.on('end', () => { let j = null; try { j = JSON.parse(s); } catch (_) { j = { _text: s.slice(0, 200) }; } j._status = r.statusCode; res(j); }); });
  q.on('error', rej); q.end(d);
});
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await call('POST', '/api/signin/ask', { email: USER, mode: 'login' });
  const R = await call('POST', '/api/signin/verify', { email: USER, mode: 'login', otp: CODE });
  if (!R.token) throw new Error('sign-in failed ' + JSON.stringify(R).slice(0, 200));
  const sess = { token: R.token, role: 'entity', name: R.display_name || USER, entity: R.display_name || USER };
  const chart = await call('GET', '/api/books/accounts', null, R.token);
  const banks = (chart.accounts || []).filter((a) => /^1[45]\d\d$/.test(String(a.code)));
  console.log('bank accounts: ' + banks.map((a) => a.code + ' ' + a.name).join(' | '));
  ok('the shop has two bank or cash accounts for a contra', banks.length >= 2, JSON.stringify(banks.map((a) => a.code)));
  const pick = (c) => banks.find((a) => a.code === c), saving = (chart.accounts || []).find((a) => /^1510$/.test(String(a.code))), from = pick('1500') ? '1500' : banks[0].code, to = saving ? '1510' : banks.find((a) => a.code !== from).code, nameOf = (c) => ((chart.accounts || []).find((a) => String(a.code) === c) || {}).name || c, today = new Date().toISOString().slice(0, 10);
  const posted = process.env.SKIP_CONTRA ? { _status: 200, skipped: true } : await call('POST', '/api/books/contra', { from, to, amount: 2000, date: today, narration: 'Moved from ' + nameOf(from) + ' to ' + nameOf(to), client_ref: 'taccount-proof-' + Date.now() }, R.token);
  console.log('contra posted: ' + JSON.stringify(posted).slice(0, 300));
  ok('the contra posted', posted._status < 300, JSON.stringify(posted).slice(0, 300));
  const readOf = async (code) => { const o = await call('GET', '/api/books/ledger/' + code + '?limit=100', null, R.token); return o; };
  const stmt = { [from]: await readOf(from), [to]: await readOf(to) };
  const srv = http.createServer((q, r) => {
    const url = q.url.split('?')[0];
    if (url === '/config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') {
      const t = new URL(API);
      const up = http.request({ host: t.hostname, port: t.port, path: q.url, method: q.method, headers: Object.assign({}, q.headers, { host: t.host }) }, (resp) => { r.writeHead(resp.statusCode, resp.headers); resp.pipe(r); });
      up.on('error', (e) => { r.writeHead(502); r.end(String(e.message)); });
      return q.pipe(up);
    }
    const f = path.join(PUB, decodeURIComponent(url).replace(/^[/]+/, ''));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch();
  for (const vp of [{ width: 1366, height: 768, tag: '1366' }, { width: 390, height: 844, tag: '390' }]) for (const dark of [false, true]) {
    const tag = vp.tag + (dark ? '-dark' : '-light'), ctx = await b.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block', isMobile: vp.width < 500, hasTouch: vp.width < 500 });
    await ctx.addInitScript(([s, d]) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_device_id', d.id); localStorage.setItem('cb_sess', JSON.stringify(s)); if (d.dark) localStorage.setItem('cb_theme', 'dark'); localStorage.removeItem('cb.lg.viewas'); localStorage.removeItem('cb.db.viewas'); } } catch (_) {} }, [sess, { id: DEVICE, dark }]);
    await ctx.route('http://localhost:3000/**', async (r) => { if (r.request().url().includes('/events/stream')) return r.abort(); const u = new URL(r.request().url()); const hs = Object.assign({}, r.request().headers()); delete hs.origin; delete hs.referer; hs['x-device-id'] = DEVICE; const got = await r.fetch({ url: base + u.pathname + u.search, headers: hs }); if (got.status() === 401 && !global.__d) { global.__d = 1; console.log('H401 ' + JSON.stringify({ dev: hs['x-device-id'], auth: (hs.authorization || '').slice(0, 20), body: (await got.text()).slice(0, 250) })); } return r.fulfill({ response: got }); });
    const page = await ctx.newPage(), threw = [];
    page.on('pageerror', (e) => threw.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) { console.log('HTTP ' + r.status() + ' ' + r.url().slice(0, 120)); if (/entities\/me/.test(r.url())) r.text().then((t) => console.log('BODY ' + t.slice(0, 300) + ' REQHDR ' + JSON.stringify(r.request().headers()).slice(0, 400))); } });
    const shot = (name) => page.screenshot({ path: OUT + '/' + name + '-' + tag + '.png', fullPage: false });
    const theme = async () => { if (false) await page.evaluate(() => { const v = (window.CBScreen && CBScreen.APP_THEMES.dark.vars) || {}; Object.keys(v).forEach((k) => document.documentElement.style.setProperty(k, v[k])); document.documentElement.setAttribute('data-theme', 'dark'); }); };
    await page.goto(base + '/accounts.html#ledgers'); await pause(3500);
    await page.evaluate(() => { if (typeof bkTab === 'function') bkTab('ledgers'); }); await pause(2500);
    await page.evaluate((code) => bkLtPick(code), from); await pause(3000);
    await theme();
    await shot('01-statement');
    console.log('DEBUG ' + tag + ' ' + JSON.stringify(await page.evaluate(() => ({ t: typeof window.bkTSlotHTML, sel: BK.lt.sel, lgout: !!document.getElementById('lg_out'), row: !!document.querySelector('.lg-view-row'), txt: document.body.innerText.slice(0, 200) }))));
    const stClose = await page.evaluate(() => (BK.lt.r || {}).closing_minor);
    ok(tag + ' the switch row is there with Statement and T-account', (await page.locator('[data-testid="lg-view-T"]:visible').count()) === 1);
    await page.locator('[data-testid="lg-view-T"]:visible').click(); await pause(3500); await theme();
    ok(tag + ' ONE press of T-account shows the T', await page.locator('[data-testid="tac"]').count() === 1 && await page.locator('[data-testid="lg-t"]').isVisible());
    await shot('02-bank-T');
    const tClose = await page.evaluate(() => { const h = document.getElementById('lg_t1'); return h && h.__tReply ? h.__tReply.closing_minor : null; });
    ok(tag + " the T's closing equals the Statement's closing (same read): " + tClose + ' vs ' + stClose + ' vs api ' + stmt[from].closing_minor, tClose != null && tClose === stClose && stClose === stmt[from].closing_minor);
    ok(tag + ' the two sides agree (no mismatch words)', (await page.locator('[data-testid="tac-mismatch"]').count()) === 0);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(tag + ' no sideways scroll', sideways <= 1, sideways);
    const other = page.locator('[data-testid="tac-other"]').first();
    ok(tag + ' the contra line offers "Show the other side"', (await other.count()) > 0);
    if (await other.count()) { await other.click(); await pause(3500); await theme(); await shot('03-two-Ts'); ok(tag + ' the other account opens as a T beside', (await page.locator('[data-testid="tac-other"]').count()) >= 1 && (await page.locator('[data-testid="tac-say"]').count()) === 1); }
    await page.locator('[data-testid="lg-view-S"]:visible').click(); await pause(2500);
    ok(tag + ' ONE press of Statement brings the grid back', await page.locator('[data-testid="lg_out"]').isVisible());
    await page.evaluate(() => bkTab('daybook')); await pause(4000); await theme();
    for (const key of ['B', 'C', 'A']) {
      await page.locator('[data-testid="db-viewas-' + key + '"]').click(); await pause(2500); await theme();
      ok(tag + ' Day book: the first press of ' + key + ' takes', (await page.locator('[data-testid="db-viewas-' + key + '"]').getAttribute('aria-selected')) === 'true');
      await shot('04-daybook-' + key);
    }
    ok(tag + ' no page error', threw.length === 0, threw.join(' | '));
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log('pass ' + pass + ' fail ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERR ' + e.stack); process.exit(2); });
