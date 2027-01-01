/* walk-bank-choices.cjs - step 2 of the Bank flow (the form every shop gets): To answer, For later, Answered; Undo; a signed month; a locked month; a reader; pictures at 1366, 1100 and 390.
 * HAND FIGURES  September 2026, one account. Books open at 1,000.00. Already in them: the fee 10.00 and the cleaning 40.00 (both out) = 950.00.
 *               The statement: those two, five payments of 12.00 out and 2.00 interest in, ending at 1,000.00 - 10 - 40 - 60 + 2 = 892.00. Eight lines: 6 to answer, 2 answered.
 *               Difference 950.00 - 892.00 = 58.00. The fee taken back: books 960.00, difference 68.00, 7 to answer, 1 answered.
 * CALLED BY     the shard runner (e2e/run-shard.cjs, every walk-*.cjs). The API is a stand-in inside the page; every answer is held to the contract.
 * CARD          16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const serve = require('./lib/serve.cjs'), C = require('./lib/contract.cjs'), books = require('./lib/books-api.cjs');
const SHOTS = path.join(__dirname, 'shots');
let fail = 0;
const ok = (cond, message) => { if (!cond) fail++; console.log((cond ? '  ok  ' : '  XX  ') + message); };
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const tok = (claims) => { const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return part({ alg: 'none' }) + '.' + part(Object.assign({ exp: Math.floor(Date.now() / 1000) + 86400 }, claims)) + '.x'; }; /* clock-ok: a made-up token must not be expired */
const OWNER = { token: tok({ identity_id: 'ent-S', identity_type: 'entity' }), role: 'entity', name: 'Sam', entity: 'Sample Couriers', country: 'AU' };

const CSV = ['Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '01/09/26,MONTHLY ACCOUNT FEE,FEE0001,01/09/26,10.00,,990.00',
  '03/09/26,OFFICE CLEANING,CLN0002,03/09/26,40.00,,950.00',
  '07/09/26,CAR WASH NORTH,,07/09/26,12.00,,938.00',
  '09/09/26,PUMP HOUSE,,09/09/26,12.00,,926.00',
  '11/09/26,MILK BAR,,11/09/26,12.00,,914.00',
  '15/09/26,TYRE SHOP,,15/09/26,12.00,,902.00',
  '18/09/26,NEWS STAND,,18/09/26,12.00,,890.00',
  '25/09/26,CREDIT INTEREST,,25/09/26,,2.00,892.00'].join('\n');
const FILE = { id: 'f1', account_id: 'acc-1500', label: null, period_from: '2026-09-01', period_to: '2026-09-30', currency: 'AUD', name: 'september.csv', size: CSV.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Sam', by_firm: null, for_client: false, added_at: '2026-10-01T00:00:00Z', read_at: null, reads: 0, closing_minor: 89200 };
const CHART = [{ code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: null }, { code: '1500', name: 'Bank', is_group: false, role: 'bank', parent_code: 'G-BANK' }]
  .map((one) => Object.assign({ account_id: 'acc-' + one.code, tally_group: 'Group', nature: 'asset', active: true }, one));
const entry = (entry_id, ref, date, what, how, dr_minor, cr_minor, more) => Object.assign({ entry_id, ref, date, what, source: { how_ref: how }, dr_minor, cr_minor, evidence: null }, more);
const across = (code, name) => ({ other: { code, name } }); /* the account on the entry's other side, as the ledger read sends it */

/** the stand-in's books: two bank entries, and the reversal the Undo makes */
function stand(signed) {
  const S = { posts: [], lines: [entry('e-fee', 'MJ/26-27/0001', '2026-09-01', 'Payment: bank charges', 'FEE0001', 0, 1000, across('6090', 'Bank charges')), entry('e-clean', 'MJ/26-27/0002', '2026-09-03', 'Payment: cleaning', 'CLN0002', 0, 4000, across('6100', 'Cleaning'))], reversed: [], signed: [] };
  if (signed) S.signed = [{ period_from: '2026-09-01', period_to: '2026-09-30', at: '2026-10-02T01:00:00Z', by_name: 'Sam', difference_minor: 5800, tied: true, currency: 'AUD', seq: 1 }];
  S.reverse = (entryId) => {
    const was = S.lines.find((one) => one.entry_id === entryId);
    was.reversed_by = 'rev-1';
    S.lines.push(entry('rev-1', 'MJ/26-27/0099', was.date, 'Reversal of ' + was.ref, null, was.cr_minor, was.dr_minor, { reverses_entry_id: entryId }));
    S.reversed.push(entryId);
    return { ok: true, entry_id: 'rev-1', entry_no: 'MJ/26-27/0099', posting_date: was.date, moved: false, reverses: was.ref, reverses_entry_id: entryId, items: 0, reopened: [], words: 'Reversed ' + was.ref + ' by MJ/26-27/0099.' };
  };
  return S;
}
/** what an add leaves in the stand-in's books: the bank entry of that day and amount, so the line agrees on the next read; → the answer of POST /events */
function added(S, body) {
  const minor = Math.round(Number(body.amount) * 100), n = S.lines.length + 1, entry_no = 'MJ/26-27/' + String(100 + n).padStart(4, '0'); /* sum-ok: the stand-in's own books */
  S.lines.push(entry('e-new-' + n, entry_no, body.date, 'Payment: bank charges', null, 0, minor, across('6090', 'Bank charges')));
  return Object.assign({ kind: body.kind, payee_id: null }, { ok: true, entry_id: 'e-new-' + n, entry_no, posting_date: body.date, doc_date: body.date, moved: false, lines: 2, items: 0, note: null });
}
function answer(S, route) {
  const request = route.request(), url = new URL(request.url()), at = url.pathname, method = request.method();
  if (method === 'POST' && (at === '/api/books/events' || at === '/api/books/events/batch')) {
    const body = request.postDataJSON();
    S.posts.push({ at, body });
    return json(route, 200, at.endsWith('batch') ? { results: body.events.map((one) => added(S, one)) } : added(S, body));
  }
  const reverse = /^\/api\/books\/entries\/([^/]+)\/reverse$/.exec(at);
  if (reverse && method === 'POST') return json(route, 200, S.reverse(decodeURIComponent(reverse[1])));
  if (at === '/api/entities/me') return json(route, 200, { entity: { display_name: 'Sample Couriers', currency_code: 'AUD', ledger_on: true } });
  if (at === '/api/books/health') return json(route, 200, Object.assign(books.health(), { currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (at === '/api/books/todo') return json(route, 200, []);
  if (at === '/api/books/accounts') return json(route, 200, { can_rename: false, accounts: CHART });
  if (at === '/api/books/dues') return json(route, 200, books.dues([]));
  if (at === '/api/books/bank/log') return json(route, 200, { currency: 'AUD', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: S.signed, posted: [], exceptions: [] });
  if (at === '/api/books/bank/rail') return json(route, 200, { currency: 'AUD', from: url.searchParams.get('from'), to: url.searchParams.get('to'), me: 'Sample Couriers', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } });
  if (at === '/api/books/ledger/1500') {
    const closing = S.lines.reduce((sum, one) => sum + one.dr_minor - one.cr_minor, 100000); /* sum-ok: the stand-in's own books */
    return json(route, 200, books.ledger('1500', 'Bank', S.lines, { currency: 'AUD', from: url.searchParams.get('from'), to: url.searchParams.get('to'), opening_minor: 100000, closing_minor: closing }));
  }
  if (at === '/api/books/periods' && method === 'GET') return json(route, 200, books.periods([]));
  if (at === '/api/books/events' && method === 'GET') return json(route, 200, books.eventsAnswer({ events: [], picks: { mode: ['cash', 'bank'], expense_class: [{ role: 'bank_charges', code: '6090', name: 'Bank charges' }] } }));
  if (at === '/api/books/bank/statement-files' && method === 'GET') {
    const month = url.searchParams.get('to') || '2026-11', months = [];
    for (let back = Number(url.searchParams.get('months') || 6) - 1; back >= 0; back--) months.push(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - back, 1)).toISOString().slice(0, 7));
    const cells = months.map((one) => { const here = one === '2026-09'; return { account_id: 'acc-1500', month: one, missing: !here, file_ids: here ? ['f1'] : [], overlaps: false, newest_id: here ? 'f1' : null, newest_name: here ? FILE.name : null, newest_to: here ? FILE.period_to : null }; });
    return json(route, 200, { currency: 'AUD', today: '2026-11-16', months, accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells, files: [Object.assign({ counting_minor: FILE.closing_minor }, FILE)] /* the server marks the one statement that counts on its day with the figure */, total: 1, next: null, older: 0 });
  }
  if (at === '/api/books/bank/statement-files/f1/file') return route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: CSV });
  /* the two reads the server always answers whole: a bare {} is rightly said by the page as "could not be read", and that card takes a line's room at 390 */
  if (at === '/api/books/bank/rules') return json(route, 200, { kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: false, conditions: [], ordered: false, posting: false });
  if (at === '/api/books/suspense/items') return json(route, 200, { currency: 'AUD', items_total: 0, parked: [], page: 1, limit: 200 });
  const known = C.example(method + ' ' + at);
  return json(route, 200, known || {});
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await serve.serve(), browser = await chromium.launch(), thrown = [];
  const open = async (S) => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    await context.clock.setFixedTime(new Date('2026-11-16T10:00:00+11:00'));
    await context.route('**/api/**', (route) => answer(S, C.wrap(route, 'walk-bank-choices')));
    await context.addInitScript((session) => { try { localStorage.setItem('cb_sess', JSON.stringify(session)); } catch (_) {} }, OWNER);
    const page = await context.newPage();
    page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
    await page.goto(server.url('/accounts.html#bank'));
    await page.waitForSelector(id('bank-flow-home'), { timeout: 30000 });
    return { context, page };
  };
  const text = async (page, testid) => flat(await page.locator(id(testid)).first().innerText().catch(() => ''));
  const count = (page, testid) => page.locator(id(testid)).count();
  const toStepTwo = async (page) => {
    await page.locator('[data-testid^="bank-flow-open-"]').first().click();
    await page.click(id('bank-flow-month-2026-09'));
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    if (await count(page, 'bank-flow-step-needs')) await page.click(id('bank-flow-step-needs'));
    await page.waitForSelector(id('bank-flow-show'), { timeout: 30000 });
    await page.waitForTimeout(1500);
  };
  const choices = async (page) => (await page.locator(id('bank-flow-show') + ' option').allInnerTexts()).map(flat).join(' / ');
  const choose = async (page, value) => { await page.selectOption(id('bank-flow-show'), value); await page.waitForTimeout(600); };
  const widths = async (page, name) => {
    for (const [width, height] of [[1366, 768], [1100, 700], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'bank-choices-' + name + '-' + width + '.png') });
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), name + ' at ' + width + ': nothing scrolls sideways');
    }
    await page.setViewportSize({ width: 1366, height: 768 });
  };
  try {
    const S = stand(false), { context, page } = await open(S);
    /* whole lines in sight as the page opens at 390: nothing is scrolled, and the foot that stays on screen covers what is under it */
    const inSight = async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(500);
      return page.locator(id('bank-flow-line')).evaluateAll((list) => { const foot = document.querySelector('.bfl-bar'), end = Math.min(window.innerHeight, foot ? foot.getBoundingClientRect().top : window.innerHeight); return list.filter((row) => { const box = row.getBoundingClientRect(); return box.top >= 0 && box.bottom <= end + 1; }).length; });
    };
    if (process.env.MEASURE) { /* run this file on an earlier head with MEASURE=1: it says how many lines that head showed and stops */
      await page.locator('[data-testid^="bank-flow-open-"]').first().click();
      await page.click(id('bank-flow-month-2026-09'));
      if (await count(page, 'bank-flow-step-needs')) await page.click(id('bank-flow-step-needs'));
      await page.waitForSelector(id('bank-flow-line'), { timeout: 30000 });
      await page.waitForTimeout(1500);
      console.log('MEASURE whole lines in sight at 390: ' + await inSight());
      await browser.close();
      server.close();
      process.exit(0);
    }
    await toStepTwo(page);
    ok(await choices(page) === 'To answer (6) / For later (0) / Answered (2)', 'eight lines: 6 to answer, 2 answered (saw ' + await choices(page) + ')');
    await widths(page, '1-to-answer');

    const whole = await inSight(), want = Number(process.env.WANT_LINES || 3); /* 3 today (2 before the choices): five needs a lower head above the list; this number may only rise */
    ok(whole >= want, 'at 390, unscrolled, ' + want + ' whole lines are in sight (saw ' + whole + ')');
    const oneRow = await page.locator(id('bank-flow-line')).first().evaluate((row) => { const box = row.querySelector('select'), press = row.querySelector('[data-testid="bank-flow-answer"], [data-testid="bank-flow-change"]'); return !box || !press || Math.abs((box.getBoundingClientRect().top + box.getBoundingClientRect().height / 2) - (press.getBoundingClientRect().top + press.getBoundingClientRect().height / 2)) < 12; });
    ok(oneRow, 'at 390 the account box and its press stand on one row');
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.waitForTimeout(400);
    const tall = await page.locator(id('bank-flow-line')).evaluateAll((list) => Math.max(...list.map((row) => Math.round(row.getBoundingClientRect().height))));
    ok(tall <= 44, 'at 1100 a line is one line high (tallest ' + tall + ' px)');
    await page.setViewportSize({ width: 1366, height: 768 });

    await page.locator(id('bank-flow-line')).filter({ hasText: 'NEWS STAND' }).locator(id('bank-flow-answer') + ', ' + id('bank-flow-change')).click();
    /* a card that does not open says what the page holds, so one run tells a press that did nothing from a card that closed */
    await page.waitForSelector(id('bank-line-later'), { timeout: 15000 }).catch(async () => console.log('  the card did not open: ' + await page.evaluate(() => JSON.stringify({ open_key: bankRowNow().key, sheet: !!BKSH.ctl, card: !!document.querySelector('.bfl-card-row'), lines: document.querySelectorAll('[data-testid="bank-flow-line"]').length }))));
    await page.click(id('bank-line-later'));
    await page.waitForTimeout(800);
    ok(await choices(page) === 'To answer (5) / For later (1) / Answered (2)', 'Ask me later moves the line to For later (saw ' + await choices(page) + ')');
    await choose(page, 'later');
    ok((await count(page, 'bank-flow-line')) === 1 && /NEWS STAND/.test(await text(page, 'bank-flow-line')), 'For later lists it');
    await widths(page, '2-for-later');
    await choose(page, 'answer');
    ok((await count(page, 'bank-flow-line')) === 5, 'To answer no longer lists it');

    await choose(page, 'answered');
    const done = flat((await page.locator(id('bank-flow-done')).allInnerTexts()).join(' ; '));
    ok((await count(page, 'bank-flow-done')) === 2 && /01 Sep 2026/.test(done) && /MONTHLY ACCOUNT FEE/.test(done) && /10\.00/.test(done) && /40\.00/.test(done) && (await count(page, 'bank-line-undo')) === 2, 'Answered: the two booked lines with date, words, amount and Undo (saw ' + done + ')');
    ok((await text(page, 'bank-flow-did')).length > 0, 'and says what did it (saw ' + await text(page, 'bank-flow-did') + ')');
    const names = (await page.locator(id('bank-flow-done-account')).allInnerTexts()).map(flat).join(' / ');
    ok(names === 'Bank charges / Cleaning', 'each answered line names its account: Bank charges, Cleaning (saw ' + names + ')');
    await widths(page, '3-answered');

    await page.evaluate(() => { window.realSeat = window.bkReadOnlySeat; window.bkReadOnlySeat = () => true; window.bankStmtPaint(); });
    await page.waitForTimeout(400);
    ok((await count(page, 'bank-flow-done')) === 2 && (await count(page, 'bank-line-undo')) === 0, 'a person who only reads sees the lines and no Undo');
    await page.evaluate(() => { window.bkReadOnlySeat = window.realSeat; window.realLock = window.CBBankLock.lockedOf; window.CBBankLock.lockedOf = () => ({ key: '2026-09' }); window.bankStmtPaint(); });
    await page.waitForTimeout(400);
    ok((await count(page, 'bank-line-undo')) === 2 && /locked: a reversal is dated in the next open month/.test(await text(page, 'bank-flow-locked')), 'a locked month: Undo stays and says where the reversal goes (saw ' + await text(page, 'bank-flow-locked') + ')');
    await page.screenshot({ path: path.join(SHOTS, 'bank-choices-4-locked-1366.png') });
    await page.evaluate(() => { window.CBBankLock.lockedOf = window.realLock; window.bankStmtPaint(); });
    await page.waitForTimeout(400);

    await page.locator(id('bank-flow-done')).filter({ hasText: 'MONTHLY ACCOUNT FEE' }).locator(id('bank-line-undo')).click();
    await page.locator('[data-testid="en-reason"]').fill('added to the wrong account');
    await page.getByRole('button', { name: 'Reverse', exact: true }).last().click();
    await page.waitForTimeout(4000);
    ok(S.reversed.join() === 'e-fee', 'Undo asks the one reversal door once, for the fee (saw ' + S.reversed.join() + ')');
    ok(await choices(page) === 'To answer (6) / For later (1) / Answered (1)', 'with no reload the line is under To answer and Answered is one less (saw ' + await choices(page) + ')');
    await choose(page, 'answer');
    ok((await page.locator(id('bank-flow-line')).filter({ hasText: 'MONTHLY ACCOUNT FEE' }).count()) === 1, 'the fee is listed to answer again');
    await page.screenshot({ path: path.join(SHOTS, 'bank-choices-5-after-undo-1366.png') });
    await page.click('#nav .nav-btn[data-view="bank"]');
    await page.waitForSelector(id('bank-flow-home'), { timeout: 30000 });
    await page.waitForTimeout(3000);
    const home = flat((await page.locator('[data-testid^="bank-flow-books-"]').allInnerTexts()).join(' ')) + ' | ' + flat((await page.locator('[data-testid^="bank-flow-diff-"]').allInnerTexts()).join(' '));
    ok(/960\.00/.test(home) && /68\.00/.test(home), 'Bank home: books 960.00, difference 68.00 (saw ' + home + ')');
    await context.close();

    const signed = await open(stand(true));
    await toStepTwo(signed.page);
    await choose(signed.page, 'answered');
    ok((await count(signed.page, 'bank-flow-done')) === 2 && (await count(signed.page, 'bank-line-undo')) === 0 && /Re-open the sign-off first/.test(await text(signed.page, 'bank-flow-shut')), 'a signed month: the lines, no Undo, the words (saw ' + await text(signed.page, 'bank-flow-shut') + ')');
    await widths(signed.page, '6-signed');
    await signed.page.click(id('bank-flow-go-signoff'));
    await signed.page.waitForTimeout(1500);
    ok((await signed.page.locator('[data-testid^="bank-home-reopen-"]').count()) >= 1, 'the press leads to step 4, where Re-open is');
    await signed.page.screenshot({ path: path.join(SHOTS, 'bank-choices-7-step4-1366.png') });
    await signed.context.close();

    /* THE WORK ITSELF: one line added from its card, then two ticked lines accepted. Each 12.00 out, to Bank charges */
    const work = stand(false), books2 = await open(work), at = books2.page;
    await toStepTwo(at);
    const lineOf = (words) => at.locator(id('bank-flow-line')).filter({ hasText: words });
    const pick = async (words) => {
      await lineOf(words).locator(id('bank-flow-own-account')).selectOption('bank_charges');
      await at.waitForTimeout(800);
      const tax = lineOf(words).locator(id('bank-flow-own-tax_kind'));
      if (await tax.count() && !await tax.inputValue()) await tax.selectOption({ index: 1 });
      await at.waitForTimeout(500);
    };
    const said = (body) => JSON.stringify(body);
    const right = (body, date) => Number(body.amount) === 12 && body.date === date && /bank_charges/.test(said(body));
    await pick('CAR WASH NORTH');
    await lineOf('CAR WASH NORTH').locator(id('bank-flow-answer') + ', ' + id('bank-flow-change')).click();
    await at.locator(id('bank-row-add')).click({ timeout: 15000 });
    await at.waitForTimeout(5000);
    ok(work.posts.length === 1 && work.posts[0].at === '/api/books/events' && right(work.posts[0].body, '2026-09-07'), 'Add from the card: one request, 12.00 of 7 Sep to Bank charges (saw ' + said(work.posts) + ')');
    ok((await lineOf('CAR WASH NORTH').count()) === 0 && await choices(at) === 'To answer (5) / For later (0) / Answered (3)', 'the line leaves To answer and the count is one less (saw ' + await choices(at) + ')');
    const under = await at.evaluate(() => { const c = document.querySelectorAll('.bfl-card-row'); return c.length === 1 ? c[0].closest('.cbl-next').previousElementSibling.textContent :String(c.length) + ' cards'; });
    ok(/PUMP HOUSE/.test(under), 'the next line\'s card is open (saw ' + flat(under).slice(0, 80) + ')');
    await at.screenshot({ path: path.join(SHOTS, 'bank-choices-8-added-1366.png') });
    await pick('PUMP HOUSE');
    await pick('MILK BAR');
    for (const words of ['PUMP HOUSE', 'MILK BAR']) if (!await lineOf(words).locator(id('bank-flow-tick')).isChecked()) await lineOf(words).locator(id('bank-flow-tick')).check();
    await at.click(id('bank-flow-accept'));
    await at.getByRole('button', { name: 'Yes, add them' }).click({ timeout: 15000 });
    await at.waitForTimeout(6000);
    const run = work.posts.slice(1), sent = [].concat(...run.map((one) => one.body.events || [one.body]));
    ok(sent.length === 2 && right(sent[0], '2026-09-09') && right(sent[1], '2026-09-11'), 'Accept with two ticked: those two, 12.00 each, 9 and 11 Sep, to Bank charges (saw ' + said(run) + ')');
    ok((await lineOf('PUMP HOUSE').count()) + (await lineOf('MILK BAR').count()) === 0 && await choices(at) === 'To answer (3) / For later (0) / Answered (5)', 'both leave To answer and Answered has five (saw ' + await choices(at) + ')');
    await at.screenshot({ path: path.join(SHOTS, 'bank-choices-9-accepted-1366.png') });
    await books2.context.close();
  } catch (failure) {
    ok(false, 'the walk stopped: ' + String(failure && failure.message).slice(0, 400));
  }
  ok(...C.finish());
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown.slice(0, 3).join(' | ') : ''));
  await browser.close();
  server.close();
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.error(failure); process.exit(1); });
