/* periodend-look.cjs - PERIOD END on one page, PAINTED: CB Accounts in a real browser with the switch word `periodend` on, a stand-in api answering inside the page (nothing leaves the browser).
 * The read's shape is the one agreed with cb-accounting on 26 Dec 2026 (GET /api/books/period-end). Made-up shop: three months done, October waiting with four steps.
 * Proof: the menu's Period end opens the page; six months listed, October opened on its four steps in the server's order; one main button; the lock step is greyed with the server's sentence until the steps before it are done;
 * a step on a page that takes no month says which month to choose; the tax step asks the return for October, once; the lock step opens the Month lock with its Lock button, with "Back to Period end" and the browser's Back both leading back;
 * a failed read says so and offers to try again; no sideways scroll at 390. Pictures: e2e/shots/periodend-{1138,390}.png, periodend-lock-1138.png
 * Run: node e2e/periodend-look.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const month = (key, label, entries, state, next, more) => Object.assign({ month: key, label, from: key + '-01', to: key + '-28', state, entries,
  bank: { state: 'no_statement', words: 'no statement' }, clear_up: { count: 0, words: '' }, tax: { state: 'closed', due: null, words: 'closed', submitted: null },
  lock: { state: 'locked', at: null, by: null, may: false, why: '', closed_without_statement: null, statement_added_after: null }, next, steps: [], note: null }, more || {});
const step = (key, state, title, detail, label, view, blocked) => ({ key, state, title, detail, action: { label, view, params: { month: '2026-10' } }, blocked_why: blocked || null });
const open = { state: 'open', at: null, by: null, may: false, why: '', closed_without_statement: null, statement_added_after: null };
const reply = (lockReady) => ({ currency: 'AUD', fiscal_year: '2026-27', years: [{ key: '2026-27', label: 'Year 2026-27' }], summary: '3 months done · 2 months are waiting · December 2026 still runs', months: [
  month('2026-07', 'Jul 26', 15, 'done', 'Done'), month('2026-08', 'Aug 26', 16, 'done', 'Done'),
  month('2026-09', 'Sep 26', 0, 'done', 'Done', { note: { words: 'Closed without a bank statement, 26 Dec 26', by: 'Look', at: '2026-12-26' } }),
  month('2026-10', 'Oct 26', 37, 'waiting', lockReady ? '1 step' : '4 steps', { lock: open, tax: { state: 'late', due: '2026-11-21', words: 'late, was due 21 Nov 26', submitted: null }, clear_up: { count: 37, words: '37 sales without tax kind' }, steps: [
    step('clear_up', lockReady ? 'done' : 'now', 'Say which tax applies to 37 sales', 'They stand at 0% and name no tax kind', 'Answer', 'gstclose'),
    step('bank', lockReady ? 'done' : 'later', 'Add the bank statement for Oct 26', 'The bank balance is then checked', 'Add', 'bank'),
    step('tax', lockReady ? 'done' : 'later', 'Check and close the BAS for Oct 26', 'It was due 21 Nov 26', 'Open BAS', 'gstclose'),
    step('lock', lockReady ? 'now' : 'later', 'Lock Oct 26', 'No bank statement was added for this month', 'Lock', 'lock', lockReady ? null : 'After steps 1 to 3')] }),
  month('2026-11', 'Nov 26', 77, 'later', null, { lock: null, bank: null, tax: null }), month('2026-12', 'Dec 26', 33, 'running', 'still <i>runs</i> & goes', { lock: open })] });
let broken = false, lockReady = false, relock = false;
/* October locked before its return was lodged (the server's own shape): the tax step says why and its button opens the month again */
const WAY = 'October 2026 was locked before its BAS was lodged. Open it again to lodge it.';
const relocked = (answer) => {
  if (!relock) return answer;
  answer.months[3].steps[2] = step('tax', 'now', 'Check and close the BAS for Oct 26', 'It was due 21 Nov 26', 'Open October 2026 again', 'lock', WAY);
  return answer;
};
async function route(r) {
  const u = new URL(r.request().url()), p = u.pathname;
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [], country: { books: true, code: null, why: null, required: false, country: { code: 'AU', name: 'Australia' }, pack: 'AU', version: '1.0.0' }, year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 } }));
  if (p === '/api/books/period-end') return broken ? J(r, 500, { error: 'the books did not answer', message: 'the books did not answer' }) : J(r, 200, relocked(reply(lockReady)));
  if (p === '/api/books/periods') return J(r, 200, { periods: (relock ? [1, 2, 3, 4] : [1, 2, 3]).map((period) => ({ fiscal_year: '2026-27', period, status: 'soft_locked', start_date: '2026-0' + (6 + period) + '-01' })) });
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
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch(), threw = [];
  for (const [w, h] of [[1138, 674], [390, 844]]) {
    broken = false; lockReady = false;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r, request) => route(C.wrap(r), request));
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'periodend'); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
    const tag = '@' + w, there = (id) => p.locator('[data-testid="' + id + '"]');
    const shown = (id) => there(id).first().waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false);
    await p.goto(base + '/accounts.html#periodend');
    ok(await shown('pe-step-2026-10-lock'), tag + ': the address opens Period end');
    ok(await there('acc-nav-periodend').count() > 0, tag + ': the menu has Period end');
    const said = await there('acc-nav-gstclose').first().textContent().catch(() => '');
    ok(said.trim() === 'BAS', tag + ': the menu calls the tax return what the page calls it: "' + said.trim() + '"');
    ok(await p.locator('[data-testid^="pe-month-2026-"]').count() === 6, tag + ': six months listed');
    ok(!/<(b|span)[ >]/.test(await there('pe-months').innerText()), tag + ': the cells are drawn, no tag shown as text');
    const keys = await p.locator('[data-testid^="pe-step-2026-10-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid').slice('pe-step-2026-10-'.length)));
    ok(keys.join() === 'clear_up,bank,tax,lock', tag + ': October is open on its four steps in order: ' + keys.join());
    const october = (await there('pe-month-2026-10').innerText()).toLowerCase();
    ok(['37', 'no statement', '37 sales without tax kind', 'late, was due 21 nov 26', 'open', '4 steps'].every((said) => october.includes(said)), tag + ': October\'s line holds entries, bank, to clear up, the return, the lock and what comes next: ' + october.replace(/\s+/g, ' '));
    const november = await there('pe-month-2026-11').innerText();
    ok(/not known yet/i.test(november) && !/done|closed|locked/i.test(november), tag + ': a month the server does not answer for says "not known yet", never done: ' + november.replace(/\s+/g, ' '));
    ok(await p.locator('[data-testid="pe-months"] i').count() === 0 && (await there('pe-month-2026-12').innerText()).includes('still <i>runs</i> & goes'), tag + ': a server text with markup in it is shown as text, never run');
    ok(await p.locator('.pe-steps .supact-pri').count() === 1, tag + ': one main button');
    const lock = there('pe-go-2026-10-lock');
    ok(await lock.isDisabled() && (await lock.getAttribute('title')) === 'After steps 1 to 3', tag + ': the lock step is greyed with the server\'s sentence');
    const paint = await p.evaluate(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'var(--accent)'; const accent = getComputedStyle(probe).color; probe.remove(); return { main: getComputedStyle(document.querySelector('.pe-steps .supact-pri')).backgroundColor === accent, waits: getComputedStyle(document.querySelector('[data-testid="pe-go-2026-10-lock"]')).borderTopStyle }; });
    ok(paint.main && paint.waits === 'dashed', tag + ': the step that is now has the accent, a waiting one looks waiting: ' + JSON.stringify(paint));
    /* one line under the step, not two (26 Dec): the reason, then the month to choose on the page it opens */
    ok((await there('pe-step-2026-10-bank').locator('small').first().textContent()) === 'The bank balance is then checked; choose Oct 26 there', tag + ': a page that takes no month: the reason\'s own line says which one to choose there');
    ok(!/there/.test(await there('pe-step-2026-10-clear_up').textContent() + await there('pe-step-2026-10-tax').textContent()), tag + ': the steps that open the return on October say nothing about choosing it');
    ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, tag + ': no sideways scroll');
    await p.screenshot({ path: path.join(SHOTS, 'periodend-' + w + '.png') });
    /* October: the tax return is asked for the period holding the chosen month, once; a later visit from the menu asks as before */
    const asked = []; p.on('request', (q) => asked.push(q.url()));
    await p.evaluate(() => periodEndOpen('gstclose', '2026-10'));
    await p.waitForTimeout(2000);
    ok(asked.some((url) => /[?&]on=2026-10-28/.test(url)), tag + ': the BAS is asked for October: ' + asked.filter((url) => /books/.test(url)).map((url) => url.replace(/^.*\/api\//, '')).join(' '));
    asked.length = 0;
    await p.evaluate(() => { bkTab('overview', true); bkTab('gstclose', true); });
    await p.waitForTimeout(2000);
    ok(!asked.some((url) => /[?&]on=2026-10/.test(url)), tag + ': a later visit from the menu does not keep October');
    const backs = () => p.locator('button:visible', { hasText: /^[‹←] Back/ }).count(); /* every back control on show, whoever drew it */
    const wayBack = () => p.locator('[data-testid="way-back"]:visible'); /* the one way back (way-back.js) */
    ok(await backs() === 0, tag + ': a visit from the menu has no Back');
    /* the lock step: the Month lock with its button, and back again both ways */
    lockReady = true;
    await p.evaluate(() => { location.hash = 'periodend'; });
    ok(await shown('pe-go-2026-10-lock') && await there('pe-go-2026-10-lock').isEnabled(), tag + ': with the steps before it done the lock step can be pressed');
    await there('pe-go-2026-10-lock').click();
    ok(await shown('lk-lock-4'), tag + ': the Month lock opens with the Lock button of October');
    ok(await backs() === 1 && /Back to Period end/.test(await wayBack().innerText()), tag + ': the Month lock has one Back, "Back to Period end"');
    if (w === 1138) await p.screenshot({ path: path.join(SHOTS, 'periodend-lock-1138.png') });
    await wayBack().click();
    ok(await shown('pe-go-2026-10-lock') && await backs() === 0, tag + ': the button goes back to Period end');
    await there('pe-go-2026-10-lock').click();
    ok(await shown('lk-lock-4'), tag + ': the lock step again');
    await p.goBack();
    ok(await shown('pe-go-2026-10-lock'), tag + ': the browser\'s Back goes back to Period end too');
    relock = true;
    await p.evaluate(() => periodEndPage(document.getElementById('bk_body')));
    ok(await shown('pe-go-2026-10-tax') && await there('pe-go-2026-10-tax').isEnabled() && (await there('pe-step-2026-10-tax').textContent()).includes(WAY), tag + ': a month locked before its return was lodged: the reason stands and its button can be pressed');
    await there('pe-go-2026-10-tax').click();
    ok(await shown('lk-unlock-4') && await backs() === 1, tag + ': it opens the Month lock, where October can be opened again');
    relock = false;
    await wayBack().click();
    ok(await shown('pe-go-2026-10-lock'), tag + ': and back to Period end');
    /* a seat whose menu has no such page (an adviser or auditor acting for a shop): the step is named, without a button */
    lockReady = false;
    await p.evaluate(() => { const at = MENU_VIEWS.findIndex((one) => one[0] === 'bank'); window.TOOK = MENU_VIEWS.splice(at, 1)[0]; return periodEndPage(document.getElementById('bk_body')); });
    ok(await shown('pe-theirs-2026-10-bank') && await there('pe-go-2026-10-bank').count() === 0 && /The shop does this/.test(await there('pe-step-2026-10-bank').textContent()), tag + ': no button to a page this seat has not; who does it is said');
    await p.evaluate(() => MENU_VIEWS.push(window.TOOK));
    broken = true;
    await p.evaluate(() => periodEndPage(document.getElementById('bk_body')));
    ok(await shown('err-retry') && /load the months of the year/.test(await there('err-retry').locator('xpath=..').innerText()), tag + ': a read that could not be made is said in words and offers to try again');
    /* the reason under a step keeps AA contrast (at least 4.5 to 1) on this walk of the page */
    broken = false;
    await p.evaluate(() => periodEndPage(document.getElementById('bk_body')));
    await shown('pe-step-2026-10-bank');
    const contrast = await p.evaluate(() => {
      const light = (colour) => { const [red, green, blue] = colour.match(/[\d.]+/g).slice(0, 3).map((n) => { const c = Number(n) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * red + 0.7152 * green + 0.0722 * blue; };
      const line = document.querySelector('.pe-steps small');
      let under = line;
      while (under && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(under).backgroundColor)) under = under.parentElement;
      const [hi, lo] = [light(getComputedStyle(line).color), light(under ? getComputedStyle(under).backgroundColor : 'rgb(255,255,255)')].sort((a, c) => c - a);
      return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10;
    });
    ok(contrast >= 4.5, tag + ': contrast of the reason under a step ' + contrast);
    await ctx.close();
  }
  /* with the short menu on too, the six old entries leave the menu and open from under the months */
  broken = false; lockReady = false;
  const short = await b.newContext({ viewport: { width: 1138, height: 674 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await short.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await short.route('**/api/**', (r, request) => route(C.wrap(r), request));
  await short.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'periodend,shortmenu'); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
  const q = await short.newPage(); q.on('pageerror', (e) => threw.push(e.message));
  await q.goto(base + '/accounts.html#periodend');
  await q.locator('[data-testid="pe-others"]').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
  const others = await q.locator('[data-testid^="pe-open-"]').allInnerTexts();
  ok(others.length === 6, 'short menu: the six old pages open from under the months: ' + others.join(', '));
  ok(await q.locator('[data-testid="acc-nav-closingstock"]').count() === 0 || !(await q.locator('[data-testid="acc-nav-closingstock"]').isVisible()), 'short menu: closing stock has left the menu');
  /* each page a press opens from Period end shows exactly one Back (Athi 27 Dec: the BAS showed two) */
  const views = await q.locator('[data-testid^="pe-open-"]').evaluateAll((list) => list.map((one) => one.getAttribute('data-testid')));
  for (const id of views) {
    await q.locator('[data-testid="' + id + '"]').click();
    await q.waitForTimeout(1500);
    const every = await q.locator('button:visible', { hasText: /^[‹←] Back/ }).count();
    ok(every === 1 && await q.locator('[data-testid="way-back"]:visible').count() === 1, 'short menu: ' + id + ' opens with exactly one Back (' + every + ')');
    await q.locator('[data-testid="way-back"]:visible').first().click().catch(() => {});
    await q.locator('[data-testid="pe-others"]').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
  }
  await short.close();
  ok(threw.length === 0, 'no page error: ' + threw.slice(0, 2).join(' | '));
  await b.close(); srv.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX crashed ' + e.stack); process.exit(1); });
