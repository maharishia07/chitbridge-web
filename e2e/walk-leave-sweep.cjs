#!/usr/bin/env node
/**
 * e2e/walk-leave-sweep.cjs - COV-DROPOUT-1 (the owner 14 Dec 2026: "we have to measure it as part of coverage map", "how many silent dropouts").
 *
 * OWNS      the SWEEP over forms and popups: open one, type ONE harmless marker into ONE field, leave by each way out (Esc, the X, browser Back, the side menu, refresh) and record what the page did:
 *             asked   = the page asked before throwing it away (a beforeunload prompt, or a question dialog with its own words)
 *             kept    = the marker is still there (the popup stayed open with it, or the page keeps a draft)
 *             dropped = the marker is gone and nothing was asked: a SILENT DROP-OUT
 *             not tried = the way could not be pressed or the unit has no scripted opener; the reason is written. NOT TRIED IS NOT COUNTED AS RIGHT.
 *           A form that keeps a draft by a request (prefs, draft, autosave) is not "dropped" because the stand-in forgets it: the request is recorded and the cell says "kept at the server, not proven here".
 *           Never presses Save, Post, Send or Delete. A stand-in answers every /api/** call inside the page; any other host is aborted; a write the page makes is recorded and answered 200 {}.
 *           Writes e2e/shots/dropout-leave-sweep.json (schema dropout/1); docs toolset/coverage/dropout-feed.cjs turns it into PM/DROPOUT-PROOF.json and the map line.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · by hand on a box: node e2e/walk-leave-sweep.cjs
 * PROOF     the engine is tried first on two fixture pages that are right (asks) and wrong (silent) on purpose, then on the units; the 8 places the 14 Dec walk saw are listed in KNOWN and each must come out as the walk saw it,
 *           or say "not tried: <why>" (a stand-in that answers differently from the live shop is the stand-in's fault: it is said, the list is not adjusted).
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const C = require('./lib/contract.cjs'), books = require('./lib/books-api.cjs'), TD = require('./lib/today.cjs');
const J = C.json;
const MARK = 'zq' + 'Sweep7', WAYS = ['esc', 'x', 'back', 'menu', 'refresh'];
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(TD.nowMs() / 1000) + 3600 }, c)) + '.x'; };
const OWNER = { token: tok({ identity_id: 'ent-M', identity_type: 'entity' }), role: 'entity', name: 'Mayur', entity: 'Mayur Bhavan', entityId: 'ent-M' };
const ASKS = /discard|unsaved|you.ll lose|will be lost|are you sure|keep editing|save (your )?changes/i;   /* the words of a question that guards a draft; a popup's own help text ("Leave it empty") is not a question */

/* ── the stand-in: the books a shop with the ledger on answers; every write is recorded and answered 200 {} ── */
const EVENTS = { events: [{ kind: 'expense', words: 'Pay expense', icon: 'receipt', band: 'paid', preview: true, fields: [{ key: 'amount', kind: 'amount', required: true }, { key: 'narration', kind: 'text', required: false }] }], picks: { mode: ['cash', 'bank'], expense_class: [] } };
const ACCOUNTS = [{ code: '1500', name: 'Bank', is_group: false, role: 'bank', parent_code: null, active: true }];
/* made-up people and access levels for Delegate work (the shapes walk-employees.cjs serves) */
const CHOICES = [{ key: 'counter', label: 'Counter only', why: 'Bills and sells.', level: 'editor', whole_entity: false, can_see_costs: false }, { key: 'books', label: 'Books and costs', why: 'Sees the whole shop and its costs.', level: 'commenter', whole_entity: true, can_see_costs: true }];
const PEOPLE = [{ id: 'p1', name: 'Asha Test', user_id: 'asha@test.chitbridge', sign_in_as: 'asha', role: 'Cashier', phone: '', state: 'on', jobs: 0, last_at: null, access: CHOICES[0], may: {}, cover: null, cover_options: [] }];
const standIn = (S, U) => (r) => {
  const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (m !== 'GET') { let body = null; try { body = q.postDataJSON(); } catch (_) { /* no body */ } S.writes.push({ m, p, body: body ? Object.keys(body).join(',') : '' }); }
  if (m === 'GET' && p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Mayur Bhavan', currency_code: 'INR', ledger_on: !(U && U.off) } });
  if (m === 'GET' && p === '/api/books/health') return J(r, 200, books.health(U && U.off ? { enabled: false } : undefined));
  if (m === 'GET' && p === '/api/books/todo') return J(r, 200, []);
  if (m === 'GET' && p === '/api/books/daybook') return J(r, 200, books.daybook([], { from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14', currency: 'INR', country: 'IN' }));
  if (m === 'GET' && p === '/api/books/periods') return J(r, 200, books.periods([]));
  if (m === 'GET' && p === '/api/books/accounts') return J(r, 200, { accounts: ACCOUNTS.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset' }, a)) });
  if (m === 'GET' && p === '/api/books/events') return J(r, 200, books.eventsAnswer(EVENTS));
  if (m === 'GET' && p === '/api/books/dues') return J(r, 200, books.dues([]));
  if (m === 'GET' && p === '/api/people') return J(r, 200, { people: PEOPLE, may: { add: { ok: true } }, access_choices: CHOICES, counts: { on: 2, off: 0 }, payroll: { here: false, said: 'Pay is not done here yet.' } });
  if (m === 'GET' && p === '/api/books-grants') return J(r, 200, { given: [], received: [] });
  return J(r, 200, {});
};

/* ── two fixture pages: one asks before it drops a draft, one drops it silently. They prove the engine can tell the three answers apart. ── */
const FIX = {
  right: '<!doctype html><title>right</title><button id="o" onclick="document.getElementById(\'d\').showModal()">Open</button><dialog id="d"><input id="f" aria-label="note"><button id="x" aria-label="Close" onclick="tryClose()">x</button></dialog><script>function tryClose(){var f=document.getElementById("f");if(f.value&&!confirmLeave())return;document.getElementById("d").close()}function confirmLeave(){document.getElementById("q").hidden=false;return false}document.getElementById("d").addEventListener("cancel",function(e){e.preventDefault();tryClose()});window.addEventListener("beforeunload",function(e){if(document.getElementById("f").value){e.preventDefault();e.returnValue="x"}})</script><div id="q" hidden role="alertdialog">Discard what you typed?</div>',
  silent: '<!doctype html><title>silent</title><button id="o" onclick="document.getElementById(\'d\').showModal()">Open</button><dialog id="d"><input id="f" aria-label="note"><button id="x" aria-label="Close" onclick="document.getElementById(\'d\').close()">x</button></dialog>',
};

/* the units: how to reach each form or popup and its one field. A unit with no opener here is NOT TRIED (see ROSTER). */
const UNITS = [
  { id: 'fixture-right', code: 'FIX-RIGHT', fixture: 'right', open: async (p) => { await p.click('#o'); }, field: '#f', closeSel: '#x', menuSel: null, expect: 'asked-or-kept' },
  { id: 'fixture-silent', code: 'FIX-SILENT', fixture: 'silent', open: async (p) => { await p.click('#o'); }, field: '#f', closeSel: '#x', menuSel: null, expect: 'dropped' },
  { id: 'daybook-entry', code: 'SCR022', page: 'daybook', open: async (p) => { await p.click('[data-testid="db-add"]'); await p.waitForSelector('#entrysheet[open]', { timeout: 8000 }); await p.click('#entrysheet [data-testid="enx-kind"]'); /* "+ Entry" opens two lines at once; the kind is chosen from the dropdown */ await p.click('#entrysheet button[data-testid^="enx-kind-"]'); await p.waitForSelector('#entrysheet input:not([type=hidden]):not([type=file])', { timeout: 8000 }); },
    field: '#entrysheet input:not([type=hidden]):not([type=file])', closeSel: '[data-testid="en-close"]', menuText: 'Trial balance' },
  { id: 'receive-popup', code: 'CMP042', page: 'receivables', open: async (p) => { await p.waitForFunction(() => typeof payOpen === 'function', null, { timeout: 8000 }); await p.evaluate(() => payOpen('customer', 'pid-1', 'Test Party')); await p.waitForSelector('#pay_ref', { timeout: 8000 }); },
    field: '#pay_ref', closeSel: '[data-pop="POP090"] [aria-label="Close"], #acc_sheet .mx', menuText: 'Trial balance' },
  { id: 'register-step2', code: 'SCR053', url: '/settings.html#/new', noSeed: true, open: async (p) => { await p.waitForSelector('#r_shop', { timeout: 10000 }); }, field: '#r_shop', closeSel: null, menuText: null },
  { id: 'books-on-popup', code: 'SCR045-B03', page: 'todo', prior: '/settings.html', off: true, val: '2026-10-05', open: async (p) => { await p.waitForSelector('#switchOn', { timeout: 10000 }); await p.click('#switchOn'); await p.waitForSelector('[data-testid="ledger-start-date"], #ledger-start-date', { timeout: 8000 }); },
    field: '[data-testid="ledger-start-date"] input, input[data-testid="ledger-start-date"], #ledger-start-date', closeSel: null, menuText: 'To do' },
  { id: 'sale-invoice', code: 'ACC002-sale-invoice', covers: ['POP220'], what: 'New sales invoice', page: 'receivables', open: async (p) => { await p.waitForFunction(() => typeof CBBooksDoc !== 'undefined', null, { timeout: 8000 }); await p.evaluate(() => CBBooksDoc.open('sale_invoice', 'receivables')); await p.waitForSelector('#bd_what', { timeout: 8000 }); },
    field: '#bd_what', closeSel: '[data-pop="POP220"] [aria-label="Close"], #acc_sheet .mx', menuText: 'Trial balance' },
  { id: 'bill', code: 'ACC002-bill', covers: ['POP220'], what: 'New bill', page: 'payables', open: async (p) => { await p.waitForFunction(() => typeof CBBooksDoc !== 'undefined', null, { timeout: 8000 }); await p.evaluate(() => CBBooksDoc.open('supplier_bill', 'payables')); await p.waitForSelector('#bd_what', { timeout: 8000 }); },
    field: '#bd_what', closeSel: '[data-pop="POP220"] [aria-label="Close"], #acc_sheet .mx', menuText: 'Trial balance' },
  { id: 'country-setup', code: 'ACC-packs', covers: [], what: 'Country setup (Packs)', page: 'packs', open: async (p) => { await p.waitForSelector('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', { timeout: 10000 }); },
    field: 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', closeSel: null, menuText: 'Trial balance' },
  { id: 'opening-balances', code: 'BKS022', covers: ["BKS022"], what: 'Opening balances', page: 'opening', open: async (p) => { await p.waitForSelector('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', { timeout: 10000 }); },
    field: 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', closeSel: null, menuText: 'Trial balance' },
  { id: 'give-access', code: 'ACC-access', covers: [], what: 'Give access (Who can see my books)', page: 'access', open: async (p) => { await p.waitForSelector('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', { timeout: 10000 }); },
    field: 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', closeSel: null, menuText: 'Trial balance' },
  { id: 'rates', code: 'BKS025', covers: ["BKS025"], what: 'Rates', page: 'rates', open: async (p) => { await p.waitForSelector('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', { timeout: 10000 }); },
    field: 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', closeSel: null, menuText: 'Trial balance' },
  { id: 'shop-ledgers', code: 'BKS028', covers: ["BKS028"], what: 'Shop ledgers', page: 'ledgers', open: async (p) => { await p.waitForSelector('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', { timeout: 10000 }); },
    field: 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', closeSel: null, menuText: 'Trial balance' },
  { id: 'move-in', code: 'ACC-movein', covers: [], what: 'Move in', page: 'movein', open: async (p) => { await p.waitForSelector('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', { timeout: 10000 }); },
    field: 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), main textarea', closeSel: null, menuText: 'Trial balance' },
  { id: 'delegate-role', code: 'BKS027', page: 'delegate', open: async (p) => { await p.waitForSelector('#emp_give_who', { timeout: 10000 }); },
    type: async (p) => { await p.selectOption('#emp_give_who', 'p1'); await p.waitForSelector('[data-testid="emp-level-books"]', { timeout: 8000 }); await p.check('[data-testid="emp-level-books"]'); },
    read: (p) => p.evaluate(() => { const e = document.querySelector('[data-testid="emp-level-books"]'); return !!(e && e.checked); }), closeSel: null, menuText: 'Trial balance' },
];

/* the roster: every form and popup the sweep is MEANT to cover; a roster entry with no unit above is "not tried: no opener scripted" */
const ROSTER = [
  { code: 'SCR022', covers: ['SCR022', 'POP120'], what: 'Day book + Entry sheet', known: { esc: 5, x: 6 } },
  { code: 'BKS027', what: 'Delegate work, a person chosen', known: { menu: 1 } },
  { code: 'ACC002-sale-invoice', covers: ['POP220'], what: 'New sales invoice' }, { code: 'ACC002-bill', covers: ['POP220'], what: 'New bill' },
  { code: 'ACC-packs', covers: [], what: 'Country setup (Packs)' }, { code: 'BKS022', covers: ['BKS022'], what: 'Opening balances' }, { code: 'ACC-access', covers: [], what: 'Give access (Who can see my books)' },
  { code: 'BKS025', covers: ['BKS025'], what: 'Rates' }, { code: 'BKS028', covers: ['BKS028'], what: 'Shop ledgers' }, { code: 'ACC-movein', covers: [], what: 'Move in' },
  { code: 'POP091', covers: ['POP091'], what: 'Bank: Answer the lines (bankAsk), needs the bank statement stand-in of walk-bank-rec: no opener yet' },
  { code: 'POP217', covers: ['POP217'], what: 'Return popup (askReturn, a reason typed), needs a held row in the To do stand-in: no opener yet' },
  { code: 'CMP042', covers: ['POP090', 'CMP042'], what: 'Receivables > Receive popup', known: { esc: 2, x: 3, back: 4 } },
  { code: 'SCR053', what: 'Register step 2', known: { refresh: 7 } },
  { code: 'SCR045-B03', what: 'Switch the books on? popup', known: { back: 8 } },
];

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    if (/^fixture-(right|silent)\.html$/.test(rel)) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(FIX[rel.slice(8, -5)]); }
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  require('./lib/press-rec.cjs').hook(b, 'walk-leave-sweep');
  const seed = 'try { if (!sessionStorage.getItem("w")) { sessionStorage.setItem("w","1"); localStorage.setItem("cb_sess", ' + JSON.stringify(JSON.stringify(OWNER)) + '); } } catch (_) {}';
  const cells = [];   /* { unit, code, way, result, why } */
  let fails = 0;
  const say = (ok, m) => { if (!ok) fails++; console.log((ok ? '  ok  ' : '  XX  ') + m); };

  /** one fresh page at the unit, its form open and the marker typed; returns { ctx, p, S, asked } */
  async function reach(u) {
    const S = { writes: [] }, ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
    if (TD.injected) await ctx.clock.setFixedTime(TD.now());
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', standIn(S, u));
    if (!u.noSeed) await ctx.addInitScript({ content: seed });
    const p = await ctx.newPage(), seen = { asked: false };
    p.on('dialog', (d) => { if (d.type() === 'beforeunload') seen.asked = true; d.accept().catch(() => {}); });   /* a beforeunload prompt is the page asking; leave */
    if (u.fixture) await p.goto(base + '/fixture-' + u.fixture + '.html');
    else if (u.url) await p.goto(base + u.url);
    else { if (u.prior) await p.goto(base + u.prior); await p.goto(base + '/accounts.html#todo'); await p.waitForTimeout(600); await p.evaluate((h) => { location.hash = h; }, u.page); await p.waitForTimeout(600); }
    await u.open(p);
    if (u.type) await u.type(p); else { await p.waitForSelector(u.field, { timeout: 8000 }); await p.click(u.field); await p.fill(u.field, u.val || MARK); }
    /* the typing must SURVIVE the page's own late paint before any way out is tried: a stand-in answer that makes the page repaint is the stand-in's doing, never a drop-out (batch 2: four page views looked "dropped" by Esc) */
    await p.waitForTimeout(1200);
    const still = u.read ? await u.read(p) : await markerIn(p, u.val || MARK);
    if (!still) { await ctx.close().catch(() => {}); throw new Error('NOT TRIED: the page repainted the typing away before any way out was pressed (the stand-in answer, not a drop-out)'); }
    return { ctx, p, S, seen, val: u.val || MARK, u };
  }
  const markerIn = (p, val) => p.evaluate((m) => { const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('dialog:not([open])'); const v = [...document.querySelectorAll('input,textarea')].some((e) => shown(e) && String(e.value || '').includes(m)); return v; }, val);   /* the marker counts only where a person can still SEE it: a closed popup keeps its input in the page */
  const questionOpen = (p) => p.evaluate((src) => { const re = new RegExp(src, 'i'); return [...document.querySelectorAll('dialog[open],[role=alertdialog],[role=dialog]')].some((e) => !e.hidden && e.getClientRects().length && re.test(e.innerText || '') && !/Close$/.test((e.innerText || '').trim())); }, ASKS.source);

  for (const u of UNITS) {
    for (const way of WAYS) {
      const cell = { unit: u.id, code: u.code, way };
      let h = null;
      try {
        h = await reach(u);
        const { p, S, seen } = h, w0 = S.writes.length;
        if (way === 'esc') await p.keyboard.press('Escape');
        else if (way === 'x') { if (!u.closeSel) throw new Error('NOT TRIED: no X scripted'); await p.click(u.closeSel, { timeout: 3000 }); }
        else if (way === 'back') { const gb = await p.goBack().catch(() => null); if (!gb && !(await p.evaluate(() => history.length > 1))) throw new Error('NOT TRIED: no earlier page to go back to'); }
        else if (way === 'refresh') await p.reload();
        else if (way === 'menu') {
          if (u.fixture || !u.menuText) throw new Error('NOT TRIED: no side menu on this page');
          await p.click('button.nav-btn:has-text("' + u.menuText + '")', { timeout: 2500 }).catch(() => { throw new Error('NOT TRIED: the open popup holds the side menu (cannot be pressed)'); });
        }
        await p.waitForTimeout(500);
        const askedNow = seen.asked || await questionOpen(p), here = h.u.read ? await h.u.read(p) : await markerIn(p, h.val);
        const draftSent = S.writes.slice(w0).filter((x) => /draft|prefs|autosave|session/i.test(x.p));
        if (askedNow) { cell.result = 'asked'; cell.why = seen.asked ? 'beforeunload prompt' : 'a question on screen'; }
        else if (here) { cell.result = 'kept'; cell.why = 'the marker is still on the page'; }
        else if (draftSent.length) { cell.result = 'kept'; cell.why = 'kept at the server, not proven here (' + draftSent.map((x) => x.m + ' ' + x.p).join(', ') + ')'; }
        else { cell.result = 'dropped'; cell.why = 'marker gone, nothing asked, no draft request'; }
      } catch (e) { cell.result = 'not tried'; cell.why = String(e && e.message || e).replace(/^Error: /, '').split('\n')[0].slice(0, 160); }
      if (h) await h.ctx.close().catch(() => {});
      cells.push(cell);
    }
  }

  /* the engine proof, then the 8 known places */
  const at = (unit, way) => cells.find((c) => c.unit === unit && c.way === way) || { result: 'not tried' };
  say(at('fixture-silent', 'esc').result === 'dropped' && at('fixture-silent', 'x').result === 'dropped', 'engine: the silent fixture is found dropped by Esc and by X');
  say(['asked', 'kept'].includes(at('fixture-right', 'x').result) && ['asked', 'kept'].includes(at('fixture-right', 'esc').result), 'engine: the right fixture is never called dropped (it asks, or stays open with its draft)');
  say(at('fixture-right', 'refresh').result === 'asked', 'engine: the right fixture asks before a refresh (beforeunload)');
  /* UNSAVED-LEAVE-1 (15 Dec): the two popups whose way-out door is built (the day-book entry sheet and the Pay / Receive sheet) are never DROPPED by Esc, the X or a refresh */
  for (const unit of ['daybook-entry', 'receive-popup']) for (const way of ['esc', 'x', 'refresh']) { const c = at(unit, way); say(c.result !== 'dropped', 'leave: ' + unit + ' · ' + way + ' → ' + c.result + (c.why ? ' (' + c.why + ')' : '')); }
  /* POP-RECORD (15 Dec): a small page's modal(html, wide, {pop:'POP217'}) names its popup: the sheet carries that code while open and its own code on the next plain open */
  try { const h = await reach({ id: 'pop-option', code: 'POPOPT', page: 'todo', open: async (p) => { await p.evaluate(() => modal('<input id=pp aria-label=note>', false, { pop: 'POP217' })); }, field: '#pp' }); const named = await h.p.evaluate(() => document.getElementById('acc_sheet').getAttribute('data-pop')); const plain = await h.p.evaluate(async () => { closeModal(); await new Promise((done) => setTimeout(done, 100)); return document.getElementById('acc_sheet').getAttribute('data-pop'); }); say(named === 'POP217' && plain === 'POP047', 'pop option: modal with {pop:POP217} carries ' + named + ', and after closeModal ' + plain); await h.ctx.close().catch(() => {}); } catch (e) { say(false, 'pop option: ' + String(e && e.message || e).slice(0, 120)); }
  const known = [];
  for (const r of ROSTER) for (const [way, n] of Object.entries(r.known || {})) {
    const u = UNITS.find((x) => x.code === r.code), c = u ? at(u.id, way) : { result: 'not tried', why: 'no opener scripted yet' };
    known.push({ n, code: r.code, what: r.what, way, result: c.result, why: c.why || '' });
  }
  known.sort((a, b) => a.n - b.n);
  const found = known.filter((k) => k.result === 'dropped').length;
  for (const k of known) console.log('  known #' + k.n + ' · ' + k.what + ' · ' + k.way + ' → ' + k.result + (k.why ? ' (' + k.why + ')' : ''));
  console.log('KNOWN found ' + found + ' of ' + known.length);

  const real = cells.filter((c) => !/^FIX-/.test(c.code));
  const tried = real.filter((c) => c.result !== 'not tried');
  const out = { schema: 'dropout/1', walk: 'walk-leave-sweep', clock: TD.TODAY, units_in_roster: ROSTER.length, units_tried: [...new Set(tried.map((c) => c.code))].length, ways_tried: tried.length, ways_asked: tried.filter((c) => c.result === 'asked').length,
    dropped: tried.filter((c) => c.result === 'dropped').length, kept: tried.filter((c) => c.result === 'kept').length, cells: real, roster: ROSTER.map((r) => ({ code: r.code, what: r.what, scripted: UNITS.some((u) => u.code === r.code), covers: r.covers || [r.code] })), known };
  fs.writeFileSync(path.join(SHOTS, 'dropout-leave-sweep.json'), JSON.stringify(out));
  console.log('SWEEP roster ' + out.units_in_roster + ' · units tried ' + out.units_tried + ' · ways tried ' + out.ways_tried + ' · asked ' + out.ways_asked + ' · dropped ' + out.dropped + ' · kept ' + out.kept);
  await b.close(); srv.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('  XX  the sweep stopped: ' + String(e && e.stack || e).slice(0, 400)); process.exit(1); });
