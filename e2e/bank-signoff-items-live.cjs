/* bank-signoff-items-live.cjs - a month with a cheque not yet presented is signed off (the server wants the entries behind the net: api BANK_SIGNOFF_NET_UNPROVEN). env as bank-window-live.cjs; WANT=refused for a web without the list.
 * HAND  1 Nov: deposit 1,150.00 (Dr bank, Cr capital) and cheque 000101 of 150.00 (Dr motor, Cr bank): the books say 1,000.00. The statement holds the deposit only and closes at 1,150.00. Listed: the cheque, net 150.00.
 *       TRANSFER  500.00 posted from the business bank's statement line to a second bank account, not yet on that account's statement: what its sign-off says is printed (the case, no repair).
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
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
const said = (answer) => answer.status + ' ' + (answer.body.code || '') + ' ' + flat(answer.body.detail || answer.body.message || answer.body.error || answer.body.title || answer.body.words || '').slice(0, 300);
async function entry(date, narration, dr, cr, amount, ref) {
  const answer = await call('/api/books/entries', Object.assign({ date, narration, lines: [{ account: dr, dr: amount }, { account: cr, cr: amount }] }, ref ? { client_ref: ref } : {}));
  if (answer.status >= 300) throw new Error(narration + ' was not posted: ' + said(answer));
  return answer.body;
}
async function add(page, body, name) {
  await page.evaluate(() => { location.hash = '#bank'; window.bankAddOpen(); });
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
/** press Sign off on November's summary and give back what the server answered (and what was sent) */
async function sign(page, name) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForTimeout(3000);
  await page.evaluate(() => { location.hash = '#bank/1500/2026-11'; });
  await page.reload();
  await page.waitForSelector(id('bank-signoff'), { timeout: 40000 });
  await page.waitForTimeout(2500);
  await shot(page, name + '-before');
  const answered = page.waitForResponse((res) => /\/api\/books\/bank\/statements$/.test(res.url()) && res.request().method() === 'POST', { timeout: 30000 });
  await page.locator(id('bank-signoff')).first().click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Sign off', exact: true }).last().click();
  const res = await answered;
  await page.waitForTimeout(2500);
  await shot(page, name);
  return { status: res.status(), body: await res.json().catch(() => ({})), sent: JSON.parse(res.request().postData() || '{}') };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1138, height: 700 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-stmts-toggle') + ', ' + id('bank-add-file'));
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    const chart = (await call('/api/books/accounts')).body.accounts || [];
    const capital = (chart.find((a) => a.role === 'capital') || chart.find((a) => /^3/.test(String(a.code))) || {}).code, bank = chart.find((a) => String(a.code) === '1500') || {};
    const deposit = await entry('2026-11-01', 'DEPOSIT', '1500', capital, 1150);
    const cheque = await entry('2026-11-01', 'Cheque 000101', '6080', '1500', 150);
    await page.reload();
    await page.waitForTimeout(5000);
    await add(page, 'Date,Description,Debit,Credit,Balance\n01/11/2026,DEPOSIT,,1150.00,1150.00', 'nov.csv');
    if (!REFUSED) {
      let wrong = deposit.entry_id;
      await page.route('**/api/books/bank/statements', (route) => (route.request().method() === 'POST' ? route.continue({ postData: JSON.stringify(Object.assign(JSON.parse(route.request().postData()), { timing_items: [{ entry_id: wrong }] })) }) : route.fallback()));
      let answer = await sign(page, '1-wrong-item');
      ok(answer.status === 409, 'a list naming the deposit instead of the cheque stays refused: ' + said(answer));
      wrong = '00000000-0000-4000-8000-000000000000';
      answer = await sign(page, '2-unknown-item');
      ok(answer.status === 409, 'a list naming an entry that is not in the books stays refused: ' + said(answer));
      await page.unroute('**/api/books/bank/statements');
    }
    const answer = await sign(page, '3-sign');
    console.log('  .. sent ' + JSON.stringify({ closing_bank_minor: answer.sent.closing_bank_minor, closing_books_minor: answer.sent.closing_books_minor, exceptions_minor: answer.sent.exceptions_minor, difference_minor: answer.sent.difference_minor, timing_items: answer.sent.timing_items }));
    ok(answer.sent.closing_bank_minor === 115000 && answer.sent.closing_books_minor === 100000 && answer.sent.exceptions_minor === 15000, 'the page says bank 1,150.00, books 1,000.00, listed 150.00');
    if (REFUSED) ok(answer.status === 409 && answer.body.code === 'BANK_SIGNOFF_NET_UNPROVEN' && !answer.sent.timing_items, 'without the list the server refuses: ' + said(answer));
    else {
      ok((answer.sent.timing_items || []).length === 1 && answer.sent.timing_items[0].entry_id === cheque.entry_id, 'the list holds the cheque and nothing else');
      ok(answer.status < 300, 'the month is signed off: ' + said(answer));
      /* a transfer posted from the business bank's line: what the other account's sign-off says */
      const made = await call('/api/books/accounts', { name: 'Savings account', parent_code: bank.parent_code });
      const second = (made.body.account || {}).code;
      const moved = await entry('2026-11-20', 'TRANSFER TO SAVINGS', String(second), '1500', 500, 'bank:' + 'a'.repeat(24) + '-1');
      const other = await call('/api/books/bank/statements', { account: String(second), period_from: '2026-11-01', period_to: '2026-11-30', opening_minor: 0, closing_bank_minor: 0, closing_books_minor: 50000, statement_end: '2026-11-30', unmatched_lines: 0, exceptions_minor: -50000, difference_minor: 0, currency: 'AUD', file_hash: 'b'.repeat(16), timing_items: [{ entry_id: moved.entry_id }] });
      console.log('  .. TRANSFER case (books 500.00, statement 0.00, the transfer listed as not yet at the bank): ' + said(other));
    }
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    await shot(page, '9-stopped').catch(() => {});
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown.join(' | ') : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
