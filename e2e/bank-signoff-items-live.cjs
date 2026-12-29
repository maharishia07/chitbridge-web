/* bank-signoff-items-live.cjs - a month with a cheque not yet presented is signed off, and the cheque stays listed month after month (the server wants the entries behind the net: api BANK_SIGNOFF_NET_UNPROVEN).
 * env as bank-window-live.cjs; WANT=refused for a web without the list.
 * HAND  Sep: deposit 1,150.00 (Dr bank, Cr capital), cheque 000101 of 150.00 (Dr motor, Cr bank): books 1,000.00, statement 1,150.00, the cheque listed, net 150.00.
 *       Oct: 200.00 in, in the books and at the bank: books 1,200.00, statement 1,350.00, September's cheque still listed. September taken back: nothing carries, October stays shut.
 *       Nov: the bank pays 150.00: 1,200.00 = 1,200.00, nothing listed (whether the page matches it by itself is PRINTED; matching an old entry by hand is FIN-195).
 *       TRANSFER  500.00 posted from the business bank's statement line to a second bank account, not yet on that account's statement: what its sign-off says is PRINTED (the case, no repair).
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
const C = require('./lib/contract.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP (a json with token) is not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')), REFUSED = process.env.WANT === 'refused';
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
async function call(route, body) {
  const res = await fetch(process.env.API + route, { method: body ? 'POST' : 'GET', headers: Object.assign({ authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const said = (answer) => answer.status + ' ' + (answer.body.code || '') + ' ' + flat(answer.body.detail || answer.body.message || answer.body.error || answer.body.title || answer.body.words || answer.body.timing_words || '').slice(0, 300);
async function entry(date, narration, dr, cr, amount, ref) {
  const answer = await call('/api/books/entries', Object.assign({ date, narration, lines: [{ account: dr, dr: amount }, { account: cr, cr: amount }] }, ref ? { client_ref: ref } : {}));
  if (answer.status >= 300) throw new Error(narration + ' was not posted: ' + said(answer));
  return answer.body;
}
const csv = (rows) => 'Date,Description,Debit,Credit,Balance\n' + rows.join('\n');
async function add(page, body, name) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.bankAddOpen());
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  for (let turn = 0; turn < 6 && !(await page.locator(id('bank-add-keep')).count()); turn++) {
    await page.waitForSelector(id('bank-add-keep') + ', ' + id('bank-add-pick-go') + ', ' + id('bank-currency-go'), { timeout: 30000 });
    if (await page.locator(id('bank-currency-go')).count()) await page.click(id('bank-currency-go'));
    else if (await page.locator(id('bank-add-pick-go')).count()) {
      const first = await page.locator(id('bka_pick') + ' option').evaluateAll((list) => (list.filter((one) => one.value)[0] || {}).value || '');
      await page.selectOption(id('bka_pick'), first);
      await page.click(id('bank-add-pick-go'));
    }
    await page.waitForTimeout(800);
  }
  await page.click(id('bank-add-keep'));
  await page.waitForSelector(id('bank-add-guesses'), { timeout: 30000 });
}
/** the Bank list, this account, this month, as a person gets there; step 2 is pressed first, for that reads the month's statement, then step 3 "Check the balance" */
async function checkStep(page, month) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.waitForTimeout(3000);
  const account = await page.evaluate(() => (bkhAccountByCode('1500') || {}).account_id);
  await page.click(id('bank-flow-open-' + account));
  await page.click(id('bank-flow-month-' + month));
  await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
  await page.click(id('bank-flow-step-needs'));
  await page.waitForSelector(id('bank-flow-pick'), { timeout: 40000 });
  await page.waitForTimeout(2000);
  await page.click(id('bank-flow-step-all'));
  await page.waitForSelector(id('bank-flow-check'), { timeout: 40000 });
  await page.waitForTimeout(2500);
}
/** check the month, then step 4 and press Sign off: what the server answered and what was sent; status 0 = the button is shut, with the words beside it */
async function sign(page, month, name) {
  await checkStep(page, month);
  /* FIN-261: what step 3 says about the account and what is still on the way (read before any press) */
  const onway = flat((await page.locator(id('bank-onway-out')).allInnerTexts()).join(' ')), asked = await page.locator(id('bank-opening-check')).count();
  const why = (await page.getByText('Say why before going on').count()) + (await page.getByRole('button', { name: 'Confirm and go on' }).count());
  console.log('  .. ' + name + ': opening question ' + asked + ' · second asker ' + why + ' · on the way: ' + onway);
  if (name === '6-october') ok(!asked && !why && /150\.00/.test(onway), 'October: the carried cheque is shown and nothing asks about the account (banner ' + asked + ', second asker ' + why + ')');
  await shot(page, name + '-summary');
  await page.click(id('bank-flow-step-months'));
  await page.waitForSelector(id('bank-flow-sign') + ' ' + id('bank-signoff'), { timeout: 40000 });
  await page.waitForTimeout(1500);
  await shot(page, name + '-before');
  const button = page.locator(id('bank-signoff')).first();
  if (await button.isDisabled()) {
    const why = flat((await page.locator(id('bank-signoff-why') + ', ' + id('bank-flow-sign-why')).allInnerTexts()).join(' ') || (await button.getAttribute('title')) || '');
    return { status: 0, body: { detail: 'Sign off is shut: ' + why }, sent: {} };
  }
  const answered = page.waitForResponse((res) => /\/api\/books\/bank\/statements$/.test(res.url()) && res.request().method() === 'POST', { timeout: 30000 });
  await button.click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Sign off', exact: true }).last().click();
  const res = await answered;
  await page.waitForTimeout(2500);
  await shot(page, name);
  return { status: res.status(), body: await res.json().catch(() => ({})), sent: JSON.parse(res.request().postData() || '{}') };
}
const sentOf = (answer) => JSON.stringify({ bank: answer.sent.closing_bank_minor, books: answer.sent.closing_books_minor, listed: answer.sent.exceptions_minor, difference: answer.sent.difference_minor, items: (answer.sent.timing_items || []).length });
const figures = (answer, bank, books, listed, message) => ok(answer.sent.closing_bank_minor === bank && answer.sent.closing_books_minor === books && answer.sent.exceptions_minor === listed, message + ' (sent ' + sentOf(answer) + ')');
const signed = (answer) => answer.status >= 200 && answer.status < 300;
async function takeBack(period_to) {
  const log = await call('/api/books/bank/log?account=1500&marks_limit=0');
  const row = (log.body.statements || []).find((item) => String(item.period_to) === period_to);
  const answer = await call('/api/books/bank/statements/' + (row || {}).seq + '/reopen', { account: '1500', reason: 'taken back for the case' });
  ok(answer.status < 300, 'the sign-off to ' + period_to + ' is taken back: ' + said(answer));
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1138, height: 700 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-flow-home') + ', ' + id('bank-add-file'));
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    const chart = (await call('/api/books/accounts')).body.accounts || [];
    const capital = (chart.find((a) => a.role === 'capital') || chart.find((a) => /^3/.test(String(a.code))) || {}).code, bank = chart.find((a) => String(a.code) === '1500') || {};
    const deposit = await entry('2026-09-01', 'DEPOSIT', '1500', capital, 1150);
    const cheque = await entry('2026-09-01', 'Cheque 000101', '6080', '1500', 150);
    await add(page, csv(['01/09/2026,DEPOSIT,,1150.00,1150.00']), 'sep.csv');
    if (!REFUSED) {
      let wrong = deposit.entry_id;
      await page.route('**/api/books/bank/statements', (r) => { const route = C.wrap(r); return route.request().method() === 'POST' ? route.fallback({ postData: /* fallback, not continue: the harbour's own route sends the call on to the api; continue went to localhost:3000 and was never answered */ JSON.stringify(Object.assign(JSON.parse(route.request().postData()), { timing_items: [{ entry_id: wrong }] })) }) : route.fallback(); });
      let answer = await sign(page, '2026-09', '1-wrong-item');
      ok(answer.status === 409, 'a list naming the deposit instead of the cheque stays refused: ' + said(answer));
      wrong = '00000000-0000-4000-8000-000000000000';
      answer = await sign(page, '2026-09', '2-unknown-item');
      ok(answer.status === 409, 'a list naming an entry that is not in the books stays refused: ' + said(answer));
      await page.unroute('**/api/books/bank/statements');
    }
    let answer = await sign(page, '2026-09', '3-september');
    figures(answer, 115000, 100000, 15000, 'September: bank 1,150.00, books 1,000.00, listed 150.00');
    if (REFUSED) ok(answer.status === 409 && answer.body.code === 'BANK_SIGNOFF_NET_UNPROVEN' && !answer.sent.timing_items, 'without the list the server refuses: ' + said(answer));
    else {
      ok((answer.sent.timing_items || []).length === 1 && answer.sent.timing_items[0].entry_id === cheque.entry_id, 'the list holds the cheque and nothing else');
      ok(signed(answer), 'September is signed off: ' + said(answer));
      console.log('  .. the server says of the list: ' + String(answer.body.timing_words || '(nothing)'));
      await entry('2026-10-05', 'DEPOSIT OCTOBER', '1500', capital, 200);
      await add(page, csv(['05/10/2026,DEPOSIT OCTOBER,,200.00,1350.00']), 'oct.csv');
      if (/not kept/.test(String(answer.body.timing_words || ''))) {
        /* a server without b937 keeps no list: the second month has nothing to carry. It must stay shut and name the 150.00, never 0.00 */
        answer = await sign(page, '2026-10', '4-october-without-b937');
        console.log('  .. WITHOUT b937, October: ' + said(answer));
        ok(!signed(answer) && /150\.00/.test(said(answer)) && !/(^|[^\d.])0\.00 unexplained/.test(said(answer)), 'without b937 October is not signed and the words name the 150.00, not 0.00');
      } else {
      await takeBack('2026-09-01');
      answer = await sign(page, '2026-10', '4-october-without-september');
      ok(!signed(answer), 'a sign-off taken back does not carry: ' + said(answer));
      answer = await sign(page, '2026-09', '5-september-again');
      ok(signed(answer), 'September is signed off again: ' + said(answer));
      answer = await sign(page, '2026-10', '6-october');
      figures(answer, 135000, 120000, 15000, 'October: bank 1,350.00, books 1,200.00, September\'s cheque still listed');
      ok(signed(answer) && (answer.sent.timing_items || [])[0].entry_id === cheque.entry_id, 'October is signed off with the carried cheque: ' + said(answer));
      await add(page, csv(['03/11/2026,Cheque 000101,150.00,,1200.00']), 'nov.csv');
      answer = await sign(page, '2026-11', '7-november');
      console.log('  .. NOVEMBER (the bank pays the cheque): ' + said(answer) + ' ' + (answer.status ? sentOf(answer) : ''));
      if (signed(answer)) figures(answer, 120000, 120000, 0, 'November: 1,200.00 both sides, nothing listed');
      }
      /* a transfer posted from the business bank's line: what the other account's sign-off says */
      const made = await call('/api/books/accounts', { name: 'Savings account', parent_code: bank.parent_code });
      const second = String((made.body.account || {}).code);
      const moved = await entry('2026-10-20', 'TRANSFER TO SAVINGS', second, '1500', 500, 'bank:' + 'a'.repeat(24) + '-1');
      const other = await call('/api/books/bank/statements', { account: second, period_from: '2026-10-01', period_to: '2026-10-31', opening_minor: 0, closing_bank_minor: 0, closing_books_minor: 50000, statement_end: '2026-10-31', unmatched_lines: 0, exceptions_minor: -50000, difference_minor: 0, currency: 'AUD', file_hash: 'b'.repeat(16), timing_items: [{ entry_id: moved.entry_id }] });
      console.log('  .. TRANSFER case (savings books 500.00, its statement 0.00, the transfer listed as not yet at the bank): ' + said(other));
    }
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    await shot(page, '9-stopped').catch(() => {});
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown.join(' | ') : ''));
  ok(...C.finish());
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
