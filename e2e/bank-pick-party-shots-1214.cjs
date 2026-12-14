/* bank-pick-party-shots-1214.cjs — BANK-PICK-PARTY-1 (Fable walk rows 37, 38, 46): the Bank line given to a customer who already exists, painted at 1366x768 and 390x844 on a stand-in API.
 * OWNS      the pictures and the counts of: (1) the Add party sheet found "Already your party" with the button "Use this party"; (2) after it, the line asks "Which invoice did they pay?" with
 *           "Keep A$500.00 on account for <name>" beside it, the line held (Add sends nothing); (3) after Keep, the row says the money stays on the account; (4) the Receive popup with its date.
 * CALLED BY a person / the SIT box: node e2e/bank-pick-party-shots-1214.cjs  (SHOTS_DIR = where the pictures go). Stand-in only: no real api, no real books.
 * HAND FIGURES  Harbour Cafe has INV-7 A$1,100.00 and INV-8 A$300.00 open; the statement line is WALK DEPOSIT 01, A$500.00 in.
 */
'use strict';
const { chromium } = require('@playwright/test'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = process.env.SHOTS_DIR || path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const C = require('./lib/contract.cjs'), books = require('./lib/books-api.cjs'), J = C.json;
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(Date.now() / 1000) + 86400 }, c)); };
const OWNER = { token: tok({ identity_id: 'ent-H', identity_type: 'entity' }), role: 'entity', name: 'Harbour', entity: 'Harbour Plumbing' };
const CID = '33333333-3333-4333-8333-333333333333';
const CSV = ['Date,Description,Debit Amount,Credit Amount,Balance', '12/10/2026,WALK DEPOSIT 01,,500.00,20402.00', '13/10/2026,EFT HARBOUR CAFE 5512,,500.00,20902.00', '14/10/2026,WALK DEPOSIT 03,,50.00,20952.00'].join('\n');
const ACCOUNTS = [
  { code: 'G-CASH', name: 'Cash & bank', is_group: true, role: null, parent_code: null },
  { code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: 'G-CASH' },
  { code: '1500', name: 'Business bank account', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true }];
const SID = '44444444-4444-4444-8444-444444444444';
const PARTY = { party_id: CID, display_name: 'Harbour Cafe Pty Ltd', party_no: 'P-00003', role: 'customer' };
const OPEN = [{ ref: 'INV-7', bill_no: 'INV-7', party: CID, side: 'customer', open_minor: 110000, date: '2026-09-01', due_date: '2026-09-30' }, { ref: 'INV-8', bill_no: 'INV-8', party: CID, side: 'customer', open_minor: 30000, date: '2026-09-15', due_date: '2026-10-15' }];
const posted = [];

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch();
  for (const vp of [{ width: 1366, height: 768, tag: '1366' }, { width: 390, height: 844, tag: '390' }]) {
    const ctx = await b.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r) => {
      const u = new URL(r.request().url()), p = u.pathname, m = r.request().method();
      if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Harbour Plumbing', currency_code: 'AUD' } });
      if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', country: books.csStatus('AU', 'Australia'), year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 } }));
      if (p === '/api/books/todo') return J(r, 200, []);
      if (p === '/api/books/periods') return J(r, 200, books.periods([]));
      if (p === '/api/books/accounts') return J(r, 200, { accounts: ACCOUNTS.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset', active: true }, a)) });
      if (p === '/api/books/events' && m === 'GET') return J(r, 200, books.eventsAnswer({ events: [], picks: { mode: ['cash', 'bank', 'upi', 'card'], expense_class: [], income_class: [] } }));
      if (/^\/api\/books\/ledger\//.test(p)) return J(r, 200, books.ledger(p.split('/').pop(), 'Ledger', [], { currency: 'AUD', from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 1850000, closing_minor: 1850000 }));
      if (p === '/api/books/bank/rail') return J(r, 200, { currency: 'AUD', from: u.searchParams.get('from'), to: u.searchParams.get('to'), me: 'Harbour Plumbing', rail_chits: [], parties: [], books: { parties: [{ id: SID, name: 'Harbour Freight', kind: 'supplier' }, { id: CID, name: 'Harbour Cafe', kind: 'customer' }], open_items: OPEN, card_sales: [] }, may: { ask: { ok: true } } });
      if (/crm\/parties|relationships|parties/.test(p) && m === 'GET' && u.searchParams.get('q')) return J(r, 200, /Freight/i.test(u.searchParams.get('q')) ? { parties: [{ party_id: SID, display_name: 'Harbour Freight Pty Ltd', party_no: 'P-00004', role: 'supplier' }], total: 1 } : { parties: [PARTY], total: 1 });
      if (m !== 'GET') { posted.push(m + ' ' + p + ' ' + String(r.request().postData() || '').slice(0, 200)); return J(r, 200, { payment: {}, posted: { entry_no: 'RC-1' } }); }
      return J(r, 200, {});
    });
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s)); } } catch (_) {} }, OWNER);
    const p = await ctx.newPage(), say = (t) => console.log('[' + vp.tag + '] ' + t);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base + '/accounts.html#bank');
    await p.waitForSelector('[data-testid="bank-file"]', { timeout: 15000 });
    await p.setInputFiles('[data-testid="bank-file"]', { name: 'Harbour-Oct2026.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await p.waitForSelector('[data-testid="bank-currency"], [data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 });
    if (await p.locator('[data-testid="bank-currency"]').count()) await p.click('[data-testid="bank-currency-go"]');
    await p.waitForSelector('[data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 });
    if (await p.locator('[data-testid="bank-summary-all"]').count()) await p.click('[data-testid="bank-summary-all"]');
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-0-lines.png') });
    const rowOf = (text) => p.locator('[data-testid="bank-list"] [data-row]').filter({ hasText: text }).first(), row = rowOf('WALK DEPOSIT 01');
    await row.locator('[data-act="open"]').first().click().catch(() => row.click());
    await p.waitForTimeout(500);
    say('row text: ' + (await p.locator('[data-testid="bank-list"]').innerText()).replace(/\s+/g, ' ').slice(0, 400));
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-1-line-open.png') });
    /* the Add party door: Something else > Name it yourself > + Add as customer */
    for (const act of ['flowmore', 'flowown']) { const b1 = p.locator('[data-act="' + act + '"]').first(); say('press ' + act + ': ' + (await b1.count())); if (await b1.count()) { await b1.click(); await p.waitForTimeout(400); say('now: ' + (await p.locator('[data-testid="bank-list"]').innerText()).replace(/\s+/g, ' ').slice(150, 700)); } }
    const add = p.locator('[data-act="addparty"]').first();
    ok(await add.count() === 1, vp.tag + ': the line offers "Add as customer"');
    await add.click();
    await p.waitForSelector('#crm_addq', { timeout: 8000 });
    await p.fill('#crm_addq', 'Harbour');
    await p.waitForSelector('[data-testid="crm-add-mine"]', { timeout: 8000 });
    ok(await p.locator('[data-testid="crm-add-pick"]').count() === 1, vp.tag + ': "Already your party" carries ONE "Use this party" button');
    const chosenRole = await p.locator('[data-pa="role"]:checked').first().getAttribute('data-v');
    ok(chosenRole === 'customer', vp.tag + ': money in opens the sheet with Customer chosen (it opened with ' + chosenRole + ')');
    const edge = await p.evaluate(() => { const box = document.querySelector('#crm_addres'), foot = [...document.querySelectorAll('button')].filter((n) => /^Cancel$/.test(n.textContent.trim())).pop(), local = [...document.querySelectorAll('[data-pa="local"]')][0]; const r = (n) => n && n.getBoundingClientRect(); return { vh: innerHeight, cancelBottom: foot && Math.round(r(foot).bottom), localBottom: local && Math.round(r(local).bottom), roleLeft: Math.round(r(document.querySelector('[data-pa="role"]')).left), roleLabelLeft: 0 }; });
    say('sheet edges: ' + JSON.stringify(edge));
    ok(edge.cancelBottom <= edge.vh, vp.tag + ': the sheet buttons are inside the screen (' + JSON.stringify(edge) + ')');
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-2-already-your-party.png') });
    await p.click('[data-testid="crm-add-pick"]');
    await p.waitForTimeout(700);
    say('picked line as the controller holds it: ' + JSON.stringify(await p.evaluate(() => { const c = (typeof BKSH !== 'undefined' && BKSH.ctl) || (typeof BANK_PAGE !== 'undefined' && BANK_PAGE.ctl); const it = c && c.view().items.filter((x) => /WALK DEPOSIT/.test(x.line.narration))[0]; return it ? { needs: it.needs, state: it.state, openBills: (it.openBills || []).length, event: it.event, against: it.against, why: it.resolveWhy, blockers: it.blockers, entry: !!it.entry } : 'no controller'; })));
    say('after the pick: ' + (await p.locator('[data-testid="bank-list"]').innerText()).replace(/\s+/g, ' ').slice(100, 500));
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-3-after-use-this-party.png') });
    /* the second line names the customer in its words: the engine finds the party and carries the open invoices */
    const second = rowOf('EFT HARBOUR CAFE 5512');
    await second.locator('[data-act="open"]').first().click().catch(() => second.click());
    await p.waitForSelector('[data-testid="bd-keep-on-account"]', { timeout: 8000 }).catch(async () => { say('NO KEEP BUTTON: ' + (await p.locator('[data-testid="bank-list"]').innerText()).replace(/\s+/g, ' ').slice(0, 900)); });
    const asked = (await p.locator('[data-testid="bd-keep-on-account"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/Keep A\$500\.00 on account for Harbour Cafe/.test(asked), vp.tag + ': the line asks which invoice, with the plain button "' + asked + '"');
    ok(await p.locator('[data-testid="bd-invoice-pick"]').count() >= 1, vp.tag + ': the open invoices are offered in the one picker');
    await p.waitForTimeout(1900);
    const UU = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, listText = async () => (await p.locator('[data-testid="bank-list"]').innerText()).replace(/\s+/g, ' ');
    ok(!UU.test(await listText()), vp.tag + ': no raw key (uuid) in the painted text of the line');
    const reasons = (await p.locator('[data-testid="bank-list"] .bd-why').allInnerTexts()).join(' ');
    ok(!/\d{4}-\d{2}-\d{2}/.test(reasons), vp.tag + ': no YYYY-MM-DD day in the reasons');
    const inView = await p.evaluate(() => { const b = document.querySelector('[data-testid="bd-invoice-pick"]'); const r = b && b.getBoundingClientRect(), l = b && b.closest('.cbl-list'), lr = l ? l.getBoundingClientRect() : { top: 0, bottom: innerHeight }; return !!r && r.top >= Math.max(0, lr.top) && r.top < Math.min(innerHeight, lr.bottom) - 20; });
    ok(inView, vp.tag + ': the question and its choice start inside the visible list');
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-3-which-invoice-or-keep.png') });
    await p.locator('[data-testid="bd-invoice-pick"]').first().scrollIntoViewIfNeeded();
    await p.locator('[data-act="invoicepick"]').first().click();
    await p.waitForTimeout(500);
    const nudge = await listText();
    ok(/Choose an invoice first\./.test(nudge), vp.tag + ': "Use this invoice" with none chosen says in words what is missing');
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-3b-choose-first.png') });
    await p.locator('[data-testid="bd-keep-on-account"]').first().click();
    await p.waitForTimeout(700);
    const kept = await p.evaluate(() => { const c = (typeof BKSH !== 'undefined' && BKSH.ctl) || (typeof BANK_PAGE !== 'undefined' && BANK_PAGE.ctl); const it = c && c.view().items.filter((x) => /HARBOUR CAFE/.test(x.line.narration))[0]; return it ? { needs: it.needs, state: it.state, kept: it.kept } : null; });
    ok(kept && kept.kept === true && !kept.needs, vp.tag + ': after Keep the line is answered (kept, no longer asking): ' + JSON.stringify(kept));
    const head = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    ok(/2 of 3 lines to answer/.test(head), vp.tag + ': the head counts only the line still to answer (2 of 3): ' + (head.match(/\d of \d lines? to answer/) || ['none'])[0]);
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-4-kept-on-account.png') });
    /* a SUPPLIER picked for money in: what the person reads (one sentence, never a raw refusal) */
    const third = rowOf('WALK DEPOSIT 03');
    await third.locator('[data-act="open"]').first().click().catch(() => third.click());
    await p.waitForTimeout(500);
    for (const act of ['flowmore', 'flowown']) { const b2 = p.locator('[data-act="' + act + '"]').first(); if (await b2.count()) { await b2.click(); await p.waitForTimeout(400); } }
    await p.locator('[data-act="addparty"]').first().click();
    await p.waitForSelector('#crm_addq', { timeout: 8000 });
    await p.fill('#crm_addq', 'Freight');
    await p.waitForSelector('[data-testid="crm-add-pick"]', { timeout: 8000 });
    await p.click('[data-testid="crm-add-pick"]');
    await p.waitForSelector('#toast:not(:empty)', { timeout: 4000 }).catch(() => {});
    say('dbg ' + JSON.stringify(await p.evaluate(() => window.__dbg)));
    const toastSaid = (await p.locator('#toast').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/Harbour Freight Pty Ltd is a supplier, and this line is money coming in\./.test(toastSaid), vp.tag + ': a supplier picked for money in is told in one sentence: "' + toastSaid + '"');
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-4b-supplier-for-money-in.png') });
    const supplierSaid = (await p.locator('[data-testid="bank-list"]').innerText()).replace(/\s+/g, ' ');
    say('page says: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').match(/[^.]*is a supplier[^.]*\.[^.]*\./) + ' | toast: ' + (await p.locator('[data-testid*=toast], .toast, [role=status]').allInnerTexts()).join(' / ').slice(0, 300));
    say('supplier for money in: ' + supplierSaid.slice(supplierSaid.indexOf('WALK DEPOSIT 03'), supplierSaid.indexOf('WALK DEPOSIT 03') + 600));
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-4b-supplier-for-money-in.png') });
    /* Receive: the popup now asks the day the money moved (today at first) and refuses a cleared day in words */
    await p.evaluate((id) => payOpen('customer', id, 'Harbour Cafe'), CID);
    await p.waitForSelector('[data-testid="pay_date"]', { timeout: 8000 });
    const dayShown = await p.inputValue('[data-testid="pay_date"]'), dayIso = await p.evaluate(() => document.getElementById('pay_date').value);
    ok(/^\d{4}-\d{2}-\d{2}$/.test(dayIso) && /2026/.test(dayShown), vp.tag + ': the Receive popup shows a "Date received" field, today at first (' + dayShown + ')');
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-5-receive-date.png') });
    await p.fill('#pay_amt', '500.00');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { document.getElementById('pay_date').value = ''; payRecord(); });
    await p.waitForTimeout(500);
    const why = (await p.locator('[data-testid="pay_why"]').innerText()).replace(/\s+/g, ' ');
    ok(/Choose the date the money moved/.test(why), vp.tag + ': a cleared date is refused in words: "' + why + '"');
    await p.screenshot({ path: path.join(SHOTS, 'bpp-' + vp.tag + '-6-receive-refusal.png') });
    ok(errs.length === 0, vp.tag + ': no page error' + (errs.length ? ' (' + errs[0] + ')' : ''));
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log('posted by the stand-in: ' + posted.length + (posted.length ? ' · ' + posted[0] : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
