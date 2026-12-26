/* remind-window-look.cjs - THE REMINDER WINDOW of a bill with no message thread, PAINTED: CB Accounts in a real browser, a stand-in api answering inside the page (nothing leaves the browser; wa.me is cut off).
 * Proof: earlier contact stands on top, newest first; the words are written and can be changed; WhatsApp names the number and opens wa.me with the whole text (an ampersand and a line break intact) only after one record; the record says "opened", never "sent";
 * a privacy refusal opens nothing and says why; a number without + gives no WhatsApp and leads to the record; changed words are asked about on Close, the corner and Escape; no sideways scroll at 390.
 * Covers app/cap-books-remind.js: theme cream and dark at 1366 and 390, contrast (AA), a read that could not be made said in words, the shop's locale for dates.
 * Pictures: e2e/shots/remind-window-{1138,390}.png
 * Run: node e2e/remind-window-look.cjs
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
const PARTY = '11111111-2222-4333-8444-555555555555';
const WA = 'https://web.whatsapp.com/';
let logged = [], refuse = false, promised = [], filed = [], server = 'new', many = false;
/* the bill as the server holds it when it is read again at the press: net of money paid ahead */
let due = 125000, disputed = false, unreadBill = false, unreadHistory = false;
/* the split the preview gives for a case with real figures: [reference, the bill open, what is still to be asked after money paid ahead]; null = the one bill above */
let split = null;
const proposalOf = () => (split || [['SC-1083', 125000, due]]).map(([ref, open, ask]) => ({ against_ref: ref, bill_no: ref, due_date: '2026-12-01', open_minor: open, due_minor: ask, disputed }));
async function route(r) {
  const u = new URL(r.request().url()), p = u.pathname;
  if (p === '/api/books/payments/preview') return unreadBill ? J(r, 500, { error: 'no', message: 'no' }) : J(r, 200, { currency: 'AUD', party: { party_id: PARTY, name: 'Harbour Cafe' }, proposal: proposalOf() });
  if (p === '/api/crm/parties/' + PARTY + '/timeline' && unreadHistory) return J(r, 500, { error: 'no', message: 'no' });
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (p === '/api/crm/followups') { filed.push(r.request().postDataJSON()); return J(r, 201, C.example('POST /api/crm/followups')); }
  if (p === '/api/crm/parties/' + PARTY + '/outcome') {
    if (server === 'refuses') return J(r, 403, { code: 'CONSENT_WITHDRAWN', why: 'They asked not to be called.', error: 'They asked not to be called.', message: 'They asked not to be called.' });
    if (server === 'old') return J(r, 400, C.example('POST /api/crm/parties/:id/outcome #400'));
    promised.push(r.request().postDataJSON());
    await new Promise((done) => setTimeout(done, 600)); /* slow enough for a second press */
    const answer = C.example('POST /api/crm/parties/:id/outcome');
    if (server !== 'unkept') return J(r, 201, Object.assign(answer, { promise: { day: '2027-01-08', amount_minor: 50000, currency: 'AUD' } }));
    answer.followup.due_day = '2027-01-06'; /* the server rings on its own next working day */
    return J(r, 201, Object.assign(answer, { promise_note: 'The reminder is saved.' }));
  }
  const history = (entries) => J(r, 200, Object.assign(C.example('GET /api/crm/parties/:id/timeline'), { party_id: PARTY, entries, total: entries.length })); /* the server's whole answer, with these entries */
  if (p === '/api/crm/parties/' + PARTY + '/timeline' && many) return history([1, 2, 3, 4, 5, 6, 7].map((n) => ({ kind: 'interaction', interaction_kind: 'call', at: '2026-12-0' + (8 - n) + 'T03:00:00Z', body: 'Reminder call number ' + n })));
  if (p === '/api/crm/parties/' + PARTY + '/timeline') return history([
    ...logged.map((one) => ({ kind: 'interaction', interaction_kind: one.kind, at: new Date().toISOString(), body: one.body })),
    { kind: 'interaction', interaction_kind: 'message', at: '2026-12-20T03:00:00Z', body: 'Reminder for SC-1083 opened in WhatsApp · A$1,250.00' },
    { kind: 'ledger', at: '2026-12-19T03:00:00Z' },
    { kind: 'interaction', interaction_kind: 'call', at: '2026-12-12T03:00:00Z', body: 'Reminder call for SC-1083 · A$1,250.00' }]);
  if (p === '/api/crm/parties/' + PARTY + '/interactions') {
    if (refuse) return J(r, 403, { code: 'CONSENT_WITHDRAWN', why: 'They asked not to be messaged.', error: 'They asked not to be messaged.', message: 'They asked not to be messaged.' });
    logged.push(r.request().postDataJSON());
    return J(r, 201, C.example('POST /api/crm/parties/:id/interactions'));
  }
  if (p.startsWith('/api/books')) return J(r, 404, { error: 'not served by this look harness', message: 'not served by this look harness' });
  return J(r, 200, r.request().method() === 'GET' ? {} : { ok: true });
}
const tok = () => { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return b({ alg: 'none' }) + '.' + b({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };
const target = (phone) => ({ party_id: PARTY, chit_id: '', party: 'Harbour Cafe', currency: 'AUD', reach: !!phone, phone, bill: { bill_no: 'SC-1083', against_ref: 'SC-1083', due_date: '2026-12-01', due_minor: 125000 } });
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
  for (const [w, h] of [[1138, 674], [1366, 768], [390, 844]]) {
    logged = []; refuse = false; due = 125000;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const outside = [];
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { outside.push(r.request().url()); return r.abort(); });
    await ctx.route('**/api/**', (r) => route(C.wrap(r)));
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, { token: tok(), role: 'entity', name: 'Look', entity: 'Look Shop' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => threw.push(e.message));
    const tag = '@' + w, there = (id) => p.locator('[data-testid="' + id + '"]');
    const shown = (id) => there(id).first().waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false);
    const open = async (phone) => { await p.evaluate((t) => bkRemindOpen(t), target(phone)); return shown('remind_draft'); };
    await p.goto(base + '/accounts.html');
    await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
    ok(await open('+61 491 570 006'), tag + ': the window opens with the words written');
    ok(await p.evaluate((name) => typeof window[name] === 'function' && !!document.querySelector('script[src="/app/cap-books-remind.js"]'), 'bkRemindPlain'), tag + ': the window\'s own file, public/app/cap-books-remind.js, was loaded on this first need');
    ok(await shown('remind_earlier') && await there('remind_earlier').count() === 2 && /20 Dec 26/.test(await there('remind_earlier').first().innerText()), tag + ': earlier contact on top, newest first: ' + (await there('remind_history').innerText()).replace(/\s+/g, ' '));
    ok(/SC-1083/.test(await there('remind_draft').inputValue()) && /WhatsApp \+61 491 570 006/.test(await there('remind_whatsapp').innerText()), tag + ': the words name the bill and the button names the number');
    ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, tag + ': no sideways scroll');
    await p.screenshot({ path: path.join(SHOTS, 'remind-window-' + w + '.png') });
    const forLine = await there('remind_for').innerText();
    ok(/due 01 Dec 2026(, \d+ days late)?$/.test(forLine.trim()) && /01 Dec 2026/.test(await there('remind_draft').inputValue()), tag + ': the bill line says what its date is, the words carry the same full form: ' + forLine);
    ok(!/thread/i.test(await p.locator('#acc_sheet').innerText()), tag + ': no word of our own about threads');
    if (w > 700) ok(await p.evaluate(() => { const s = document.getElementById('acc_sheet'), last = document.getElementById('remind_promise').getBoundingClientRect(), foot = s.querySelector('.mfoot').getBoundingClientRect(); return foot.top - last.bottom < 80 && s.getBoundingClientRect().height < window.innerHeight * 0.94; }), tag + ': the window is as tall as what it says');
    await there('remind_draft').fill('Hello Harbour & Sons,\nSC-1083 is due.');
    await there('remind_close').click();
    ok(await p.getByRole('button', { name: 'Discard' }).waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false), tag + ': changed words are asked about on Close');
    await p.getByRole('button', { name: /^(Cancel|Stay|Not now)$/ }).last().click().catch(() => p.keyboard.press('Escape'));
    ok(await there('remind_draft').isVisible() && /Harbour & Sons/.test(await there('remind_draft').inputValue()), tag + ': staying keeps them');
    await there('remind_draft').press('Escape');
    ok(await p.getByRole('button', { name: 'Discard' }).waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false), tag + ': Escape asks too');
    await p.getByRole('button', { name: /^(Cancel|Stay|Not now)$/ }).last().click().catch(() => p.keyboard.press('Escape'));
    const stay = () => p.getByRole('button', { name: /^(Cancel|Stay|Not now)$/ }).last().click().catch(() => p.keyboard.press('Escape'));
    const asks = () => p.getByRole('button', { name: 'Discard' }).waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
    await there('remind_close').focus();
    await p.keyboard.press('Escape');
    ok(await asks() && await there('remind_draft').count() === 1, tag + ': Escape with the focus on a button asks too');
    await stay();
    await p.evaluate(() => document.getElementById('acc_sheet').click());
    ok(await asks() && await there('remind_draft').count() === 1, tag + ': a click beside the sheet asks too');
    await stay();
    await there('remind_whatsapp').click();
    await p.waitForTimeout(1500);
    const link = outside.filter((url) => url.startsWith(WA))[0] || ''; /* a computer's browser: WhatsApp Web (the request is cut off above, nothing is reached) */
    ok(logged.length === 1 && logged[0].kind === 'message' && logged[0].direction === 'out' && /opened in WhatsApp/.test(logged[0].body) && !/sent/i.test(logged[0].body), tag + ': one record, "opened", never "sent": ' + JSON.stringify(logged[0] || null));
    ok(link.startsWith(WA + 'send?phone=61491570006&text=') &&decodeURIComponent(link.split('text=')[1] || '') === 'Hello Harbour & Sons,\nSC-1083 is due.', tag + ': WhatsApp gets the whole text: ' + link.slice(0, 120));
    await there('remind_close').click();
    ok(await there('remind_draft').count() === 0 || !(await there('remind_draft').isVisible()), tag + ': words already used close without a question');
    /* pressed again after closing: WhatsApp opens, and there is still one record; the window says when they were last reminded */
    outside.length = 0;
    await open('+61 491 570 006');
    ok(await shown('remind_last') && /^Last reminded /.test(await there('remind_last').innerText()), tag + ': the window says when they were last reminded, in the shop\'s own date form (locale en-AU)');
    await there('remind_whatsapp').click();
    await p.waitForTimeout(1500);
    ok(logged.length === 1 && outside.some((url) => url.startsWith(WA)), tag + ': pressed again after closing: one record only (' + logged.length + ')');
    await there('remind_close').click();
    /* read again at the press: an amount that moved, a dispute and a bill that cannot be read open nothing */
    logged = []; outside.length = 0;
    await open('+61 491 570 006');
    due = 100000;
    await there('remind_whatsapp').click();
    await p.waitForTimeout(1200);
    ok(logged.length === 0 && !outside.some((url) => url.startsWith(WA)) && /The amount is now A\$1,000\.00/.test(await there('remind_note').innerText()) && /A\$1,000\.00/.test(await there('remind_for').innerText()) && /A\$1,000\.00/.test(await there('remind_draft').inputValue()), tag + ': money paid meanwhile: the new amount is shown and nothing opens');
    disputed = true;
    await there('remind_whatsapp').click();
    await p.waitForTimeout(1200);
    ok(logged.length === 0 && /disputed now/.test(await there('remind_note').innerText()), tag + ': a bill disputed meanwhile opens nothing');
    disputed = false; unreadBill = true;
    await there('remind_whatsapp').click();
    await p.waitForTimeout(1200);
    ok(logged.length === 0 && !outside.some((url) => url.startsWith(WA)) && (await there('remind_note').innerText()).trim().length > 0, tag + ': a bill that could not be read again opens nothing and says why');
    unreadBill = false; due = 125000;
    await there('remind_close').click();
    /* the earlier messages could not be read: said in words, with a way to try again */
    unreadHistory = true;
    await open('+61 491 570 006');
    ok(await shown('remind_history_retry') && /Could not read the earlier messages\./.test(await there('remind_history').innerText()), tag + ': history that could not be read is said');
    unreadHistory = false;
    await there('remind_close').click();
    /* the dark theme: the line about the last reminder keeps AA contrast (at least 4.5 to 1) */
    await p.evaluate(() => localStorage.setItem('cb_theme', 'dark'));
    await p.reload();
    await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
    logged = [];
    await open('+61 491 570 006');
    await shown('remind_last');
    const contrast = await p.evaluate(() => {
      const light = (colour) => { const [r, g, b] = colour.match(/[\d.]+/g).slice(0, 3).map((n) => { const c = Number(n) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const line = document.querySelector('[data-testid="remind_last"]');
      let under = line;
      while (under && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(under).backgroundColor)) under = under.parentElement;
      const [hi, lo] = [light(getComputedStyle(line).color), light(getComputedStyle(under).backgroundColor)].sort((a, c) => c - a);
      return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10;
    });
    ok(contrast >= 4.5, tag + ': dark theme, contrast of the last-reminded line ' + contrast);
    await there('remind_close').click();
    await p.evaluate(() => localStorage.removeItem('cb_theme'));
    await p.reload();
    await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
    logged = [];
    await open('+61 491 570 006');
    await there('remind_close').click();
    refuse = true; outside.length = 0; logged = []; promised = []; filed = []; server = 'new'; many = true;
    await open('+61 491 570 006');
    await there('remind_earlier').first().waitFor({ state: 'visible', timeout: 20000 });
    ok(await there('remind_earlier').count() === 7 && await p.evaluate(() => { const list = document.querySelector('#remind_history ul'); const box = list.getBoundingClientRect(); return list.scrollHeight > list.clientHeight && [...list.children].filter((li) => li.getBoundingClientRect().bottom <= box.bottom + 1).length === 5; }), tag + ': seven earlier contacts, five stand and the rest scroll in their own part');
    await there('remind_promise').last().click();
    await there('remind_promise_save').click();
    ok(promised.length === 0 && /Choose the day/.test(await there('remind_note').innerText()), tag + ': a promise without a day is not noted');
    ok(/^1,?250\.00$/.test(await there('remind_promise_amt').inputValue()), tag + ': the amount stands at the bill, to be changed');
    await there('remind_promise_day').fill('2020-01-08');
    await there('remind_promise_save').click();
    ok(promised.length === 0 && /today or a later day/.test(await there('remind_note').innerText()), tag + ': a day before today is refused');
    await there('remind_promise_amt').fill('500');
    await there('remind_promise_day').fill('2027-01-08');
    server = 'refuses';
    await there('remind_promise_save').click();
    await p.waitForTimeout(800);
    ok(/asked not to be called/.test(await there('remind_note').innerText()) && await there('remind_promised').count() === 0, tag + ': a refusal is said and nothing stands as noted');
    server = 'new';
    await p.evaluate(() => { const save = document.querySelector('[data-testid="remind_promise_save"]'); save.click(); save.click(); });
    ok(await shown('remind_promised') && promised.length === 1 && promised[0].outcome === 'will_pay' && promised[0].due_at === '2027-01-08' && promised[0].amount_minor === 50000 && filed.length === 0 && /Promise noted: A\$500\.00 on 08 Jan 2027/.test(await there('remind_promised').innerText()), tag + ': pressed twice, one promise of a part: ' + JSON.stringify(promised) + ' · ' + await there('remind_promised').innerText());
    await there('remind_close').click();
    await open('+61 491 570 006');
    server = 'old'; promised = [];
    await there('remind_promise').last().click();
    await there('remind_promise_day').fill('2027-01-05');
    await there('remind_promise_save').click();
    ok(await shown('remind_promised') && filed.length === 1 && filed[0].due_at === '2027-01-05' && (await there('remind_promised').innerText()).trim() === 'Follow-up noted for 05 Jan 2027', tag + ': a server with no promises gets a follow-up, and it is called that: ' + await there('remind_promised').innerText());
    await there('remind_close').click();
    await open('+61 491 570 006');
    server = 'unkept'; filed = []; promised = [];
    await there('remind_promise').last().click();
    await there('remind_promise_day').fill('2027-01-05');
    await there('remind_promise_save').click();
    ok(await shown('remind_promised') && filed.length === 0 && (await there('remind_promised').innerText()).trim() === 'The reminder is saved. Follow-up noted for 06 Jan 2027', tag + ': a promise the server did not keep: its words and its day: ' + await there('remind_promised').innerText());
    server = 'new'; filed = []; many = false;
    const before = ctx.pages().length;
    await there('remind_whatsapp').click();
    await p.waitForTimeout(1500);
    ok(/asked not to be messaged/.test(await there('remind_note').innerText()) && !outside.some((url) => url.startsWith(WA)) && ctx.pages().length === before, tag + ': a refusal opens nothing and says why: ' + await there('remind_note').innerText());
    await there('remind_close').click();
    refuse = false;
    const third = await open('0491 570 006');
    ok(third, tag + ': the window opens again after a close' + (third ? '' : ': ' + await p.evaluate(() => { const s = document.getElementById('acc_sheet'); return s ? 'sheet open=' + s.open + ' ' + s.innerHTML.slice(0, 300) : 'no sheet'; })));
    ok(await there('remind_whatsapp').isDisabled() && await there('remind_fix').count() === 1 && await there('remind_call').count() === 1, tag + ': a number without + gives no WhatsApp, leads to the record, Call stays');
    await p.screenshot({ path: path.join(SHOTS, 'remind-nonumber-' + w + '.png') });
    ok(await p.evaluate((name) => typeof window[name] === 'function', 'bkRemindPlain'), tag + ': the window\'s own file, public/app/cap-books-remind.js, is loaded on first need');
    await there('remind_close').click();
    /* the earlier messages could not be read: said in words, with a way to try again; the dates are the shop's locale (en-AU) */
    unreadHistory = true;
    await open('+61 491 570 006');
    ok(await shown('remind_history_retry') && /Could not read the earlier messages\./.test(await there('remind_history').innerText()), tag + ': history that could not be read is said in words');
    unreadHistory = false;
    await there('remind_close').click();
    /* the dark theme: the bill's line keeps AA contrast (at least 4.5 to 1) */
    await p.evaluate(() => localStorage.setItem('cb_theme', 'dark'));
    await p.reload();
    await p.waitForSelector('[data-testid="acc-nav-dues"]', { state: 'attached', timeout: 20000 });
    await open('+61 491 570 006');
    const contrast = await p.evaluate(() => {
      const light = (colour) => { const [red, green, blue] = colour.match(/[\d.]+/g).slice(0, 3).map((n) => { const c = Number(n) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * red + 0.7152 * green + 0.0722 * blue; };
      const line = document.querySelector('[data-testid="remind_for"]');
      let under = line;
      while (under && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(under).backgroundColor)) under = under.parentElement;
      const [hi, lo] = [light(getComputedStyle(line).color), light(under ? getComputedStyle(under).backgroundColor : 'rgb(255,255,255)')].sort((a, c) => c - a);
      return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10;
    });
    ok(contrast >= 4.5, tag + ': dark theme, contrast of the bill line ' + contrast);
    /* one window closes and the next opens at once: the first one's close event comes late and must not empty the second */
    await p.evaluate(() => { modal('<p data-testid="sheet_first">one</p>'); closeModal(); modal('<p data-testid="sheet_second">two</p>'); });
    await p.waitForTimeout(500);
    ok(await there('sheet_second').count() === 1, tag + ': a window opened right after another closed keeps what it says');
    await p.evaluate(() => closeModal());
    /* a firm's seat reads the client's party and may not record on it: no Remind is drawn for it (the Dues row is built by bkDuesActs) */
    const row = () => p.evaluate((id) => { BK.dues = Object.assign({}, BK.dues, { [id]: { kind: 'customer' } }); return bkDuesActs({ party_id: id, name: 'Harbour Cafe', balance_minor: 100 }); }, PARTY);
    const owner = await row();
    const seat = await p.evaluate(() => { const real = window.CBBooksActing.mayCall; window.CBBooksActing.mayCall = () => false; window.__mayCall = real; return true; }) && await row();
    const foot = await p.evaluate(() => payFootHtml('customer'));
    await p.evaluate(() => { window.CBBooksActing.mayCall = window.__mayCall; });
    ok(!/pay_remind/.test(foot) && /pay_remind/.test(await p.evaluate(() => payFootHtml('customer'))), tag + ': nor "Not paid yet, remind me" on the payment sheet');
    ok(/dues-remind-/.test(owner) && !/dues-remind-/.test(seat) && /dues-pay-/.test(seat), tag + ': the owner has Remind, a seat that may not record it has none');
    /* the arrow's new tab: the figure is gone once the tax number is read, so the tab closes again */
    const tabs = ctx.pages().length;
    await p.evaluate(() => { let calls = 0; const real = window.CBBooksSheet; window.CBBooksSheet = Object.assign({}, real, { read: () => Promise.resolve() }); window.CBSheetTab.open(() => (calls++ ? null : {})); window.CBBooksSheet = real; });
    await p.waitForTimeout(800);
    ok(ctx.pages().length === tabs, tag + ': nothing to show after the read, no empty tab stays (' + ctx.pages().length + '/' + tabs + ')');
    await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const s = document.getElementById('acc_sheet'); return !s.open && s.innerHTML === ''; }), tag + ': closed, it holds nothing');
    /* real figures through the Remind press itself: a bill of 330.00 with 110.00 paid ahead is asked at 220.00; of two bills, 200.00 then 330.00, the 110.00
       stands against the older one, which is asked at 90.00; all covered by money paid ahead opens nothing and says so */
    const press = async () => { await p.waitForTimeout(500); await p.evaluate(async (id) => bkRemindOpen(await bkRemindTarget(id)), PARTY); };
    split = [['SC-2001', 33000, 22000]];
    await press();
    ok(await shown('remind_draft') && /A\$220\.00/.test(await there('remind_for').innerText()) && /A\$220\.00/.test(await there('remind_draft').inputValue()) && !/330\.00/.test(await there('remind_draft').inputValue()), tag + ': 330.00 less 110.00 paid ahead is asked at 220.00: ' + await there('remind_for').innerText());
    await there('remind_close').click();
    split = [['SC-2001', 20000, 9000], ['SC-2002', 33000, 33000]];
    await press();
    ok(await shown('remind_draft') && /SC-2001 .*A\$90\.00/.test(await there('remind_for').innerText()) && /SC-2001 for A\$90\.00/.test(await there('remind_draft').inputValue()), tag + ': two bills with 110.00 paid ahead name the older one at what is left of it: ' + await there('remind_for').innerText());
    await there('remind_close').click();
    split = [['SC-2001', 20000, 0], ['SC-2002', 33000, 0]];
    await press();
    await p.waitForTimeout(800);
    ok((await there('remind_draft').count() === 0 || !(await there('remind_draft').isVisible())) && /Paid ahead covers this bill\./.test(await p.locator('body').innerText()), tag + ': money paid ahead covers everything: said, and no window');
    split = null;
    /* the link by the device: WhatsApp Web on a computer, wa.me (the app) on a phone or tablet. Only the address is built, nothing is opened */
    const links = await p.evaluate(() => [{ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148' },
      { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X200) Safari/537.36' }, { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 },
      { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }].map((device) => cbWhatsAppLink('61491570006', 'Hello & thanks', device)));
    const web = 'https://web.whatsapp.com/send?phone=61491570006&text=Hello%20%26%20thanks', app = 'https://wa.me/61491570006?text=Hello%20%26%20thanks';
    ok(JSON.stringify(links) === JSON.stringify([web, app, app, app, web]), tag + ': the link by device (computer, iPhone, Android tablet, iPad, Mac): ' + links.join(' '));
    await ctx.close();
  }
  ok(threw.length === 0, 'no page error: ' + threw.slice(0, 2).join(' | '));
  ok(...C.finish());
  await b.close(); srv.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  XX crashed ' + e.stack); process.exit(1); });
