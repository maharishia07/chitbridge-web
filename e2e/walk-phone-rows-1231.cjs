/* walk-phone-rows-1231.cjs - two transfers between accounts with long names, measured on a phone; and one reversed entry in Ledgers, which says its word once per pair.
 * OWNS      nothing is cut at the right edge of a transfer row at 390; from and to take two lines each at most; where it stands has its own line; a held pair shows "reversed" once and no "reverses" word.
 * HAND      500.00 and 750.00 leave the business account on 20 and 27 Nov and arrive in the savings account the same days.
 * CALLED BY the box web runner with --live (API, TESTER_CODE, CB_DEVICE_ID come from the server's own walk.env). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.TESTER_CODE) { console.log('SKIP: TESTER_CODE is not set: this runs on a test server with --live'); process.exit(78); }
const OUT = path.join(process.cwd(), 'walk-shots'), TZ = 'Australia/Sydney', SHOP = 'Harbour Phone Shop (demo)';
const id = (testid) => '[data-testid="' + testid + '"]';
const LONG = 'Savings account for the quarterly tax money';
const HEAD = 'Date,Description,Debit,Credit,Balance\n';
const OUT_CSV = HEAD + '20/11/2026,TRANSFER TO SAVINGS REFERENCE 2041,500.00,,-500.00\n27/11/2026,TRANSFER TO SAVINGS REFERENCE 2042,750.00,,-1250.00';
const IN_CSV = HEAD + '20/11/2026,TRANSFER FROM BUSINESS REFERENCE 2041,,500.00,500.00\n27/11/2026,TRANSFER FROM BUSINESS REFERENCE 2042,,750.00,1250.00';
let failed = 0;
const ok = (name, holds, seen) => { console.log((holds ? 'ok   ' : 'FAIL ') + name + (holds ? '' : ' :: ' + JSON.stringify(seen).slice(0, 300))); if (!holds) failed++; };

async function need(what, answer) {
  if (!answer.ok) throw new Error(what + ' refused: ' + JSON.stringify(answer.body).slice(0, 300));
  return answer.body;
}
/** the shop, made through the routes the pages call: a second bank account with a long name, and one entry reversed */
async function makeShop() {
  const handle = 'phone' + require('crypto').randomBytes(4).toString('hex');
  await need('register', await L.call('POST', '/api/entities/register', null, { email: handle + '@test.chitbridge', user_id: handle, display_name: SHOP, context: { country: 'AU', currency_code: 'AUD', timezone: TZ } }));
  const token = await L.signIn(handle);
  await need('country', await L.call('PUT', '/api/governance/country-setup', token, { country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: TZ, tax: { registered: true, number: '12345679016', scheme: 'regular' }, particulars: { period: 'quarterly', basis: 'accrual' }, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } }));
  await need('books on', await L.call('POST', '/api/books/enable', token, { start_date: '2026-07-01' }));
  const reply = await need('accounts', await L.call('GET', '/api/books/accounts', token));
  const list = reply.accounts || reply.items || reply;
  await need('second account', await L.call('POST', '/api/books/accounts', token, { name: LONG, parent_code: list.find((one) => String(one.code) === '1500').parent_code }));
  const sales = list.find((one) => /sales/i.test(one.name)).code;
  const entry = await need('takings', await L.call('POST', '/api/books/entries', token, { date: '2026-09-11', narration: 'Stall takings', lines: [{ account: '1500', dr: 101 }, { account: sales, cr: 101 }] }));
  await need('reversal', await L.call('POST', '/api/books/entries/' + (entry.entry_id || entry.entry.entry_id) + '/reverse', token, { reason: 'Banked twice', client_ref: 'phone-rev-1' }));
  return token;
}
/** Add a statement, to the account named */
async function add(page, body, name, wanted) {
  await page.evaluate(() => { location.hash = '#bank'; window.bankAddOpen(); });
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  let moved = wanted !== LONG; /* a file the page matched to the first account by itself is moved to the one named */
  for (let turn = 0; turn < 8 && !(moved && (await page.locator(id('bank-add-keep')).count())); turn++) {
    await page.waitForSelector([id('bank-add-keep'), id('bank-add-pick-go'), id('bank-currency-go')].join(', '), { timeout: 30000 });
    if (await page.locator(id('bank-currency-go')).count()) await page.click(id('bank-currency-go'));
    else if (!moved && (await page.locator(id('bank-add-other') + ':visible').count())) await page.click(id('bank-add-other'));
    else if (await page.locator(id('bank-add-pick-go')).count()) {
      const value = await page.locator(id('bka_pick') + ' option').evaluateAll((all, want) => ((all.filter((one) => one.value && one.textContent.includes(want))[0] || all.filter((one) => one.value)[0]) || {}).value || '', wanted);
      await page.selectOption(id('bka_pick'), value);
      await page.click(id('bank-add-pick-go'));
      moved = true;
    }
    await page.waitForTimeout(800);
  }
  if (await page.locator('#cb_confirm[open]').count()) { /* the page asks something before it keeps: said in the log, answered yes */
    console.log('ASKED ' + name + ': ' + (await page.locator('#cb_confirm').innerText()).replace(/\s+/g, ' ').slice(0, 300));
    await page.screenshot({ path: path.join(OUT, 'asked-' + name + '.png') });
    await page.locator('#cb_confirm button').last().click();
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path: path.join(OUT, 'keep-' + name + '.png') });
  if (await page.locator(id('bank-add-keep')).count()) await page.click(id('bank-add-keep'));
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(OUT, 'kept-' + name + '.png') });
}
/** every transfer row as it is drawn: how far right anything reaches, the lines each name takes, and where the three parts stand */
const measureRows = () => [...document.querySelectorAll('[data-testid="bxt-row"]')].map((row) => {
  const cells = [...row.children], names = [...row.children[2].querySelectorAll('.bxt-n')];
  const box = (one) => one.getBoundingClientRect();
  return {
    right: Math.round(Math.max(...cells.map((one) => box(one).right))),
    spill: cells.filter((one) => one.scrollWidth > one.clientWidth + 1).length,
    nameLines: names.map((one) => Math.round(box(one).height / parseFloat(getComputedStyle(one).lineHeight || '22'))),
    names: names.length,
    amountRight: Math.round(box(cells[3]).right), rowRight: Math.round(box(row).right),
    standsBelow: box(cells[4]).top >= box(cells[2]).bottom - 1
  };
});
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const token = await makeShop(), { base } = await L.serve(), browser = await chromium.launch();
  for (const [body, name, wanted] of [[OUT_CSV, 'business.csv', 'Business'], [IN_CSV, 'savings.csv', LONG]]) { /* a page each: the first add leaves answers behind, which the next would be asked about */
    const one = await L.open(browser, base, token, { width: 1366, height: 768 }, SHOP, '/accounts.html#bank', id('bank-flow-home') + ', ' + id('bank-add-file'));
    await add(one.page, body, name, wanted);
    await one.ctx.close();
  }
  for (const [width, height] of [[390, 844], [1366, 768]]) {
    const { ctx, page } = await L.open(browser, base, token, { width, height }, SHOP, '/accounts.html#todo', '.titlebar');
    await page.addInitScript(() => { window.CB_BOOKS_DRAWN = true; window.CB_BANK_ONE = true; });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="acc-nav-banktransfers"]', { state: 'attached', timeout: 30000 });
    await page.evaluate(() => document.querySelector('[data-testid="acc-nav-banktransfers"]').click());
    await page.waitForSelector(id('bxt-row'), { timeout: 30000 }).catch(async (failure) => { await page.screenshot({ path: path.join(OUT, width + '-no-rows.png') }); throw failure; });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, width + '-banktransfers.png') });
    if (width === 390) {
      const rows = await page.evaluate(measureRows);
      ok('two transfers are listed', rows.length === 2, rows);
      ok('nothing reaches past the right edge', rows.every((one) => one.right <= width && !one.spill), rows);
      ok('from and to take two lines each at most', rows.every((one) => one.names === 2 && one.nameLines.every((lines) => lines <= 2)), rows);
      ok('the amount stands at the right of its row', rows.every((one) => one.rowRight - one.amountRight <= 14), rows);
      ok('where it stands is on its own line under the names', rows.every((one) => one.standsBelow), rows);
      await page.locator(id('bxt-row')).first().locator('td.bxt-w').click();
      await page.waitForTimeout(800);
      ok('a press on the row shows the long name whole', (await page.locator('.cbpt-two h4', { hasText: LONG }).count()) === 1, await page.locator('.cbpt-two h4').allInnerTexts());
      await page.screenshot({ path: path.join(OUT, width + '-banktransfers-open.png') });
    }
    await page.evaluate(() => document.querySelector('[data-testid="acc-nav-ledgers"]').click());
    await page.waitForSelector('.lgd-tag', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const tags = await page.evaluate(() => ({ words: [...document.querySelectorAll('.lgd-tag')].map((one) => (one.querySelector('.lgd-tw') || one).textContent.trim()), quiet: document.querySelectorAll('.lgd-rv').length }));
    ok(width + ': a held pair says its word once (reversed), and the reversal carries the quiet arrow', tags.words.join(',') === 'reversed' && tags.quiet === 1, tags);
    await page.screenshot({ path: path.join(OUT, width + '-ledgers.png') });
    await ctx.close();
  }
  await browser.close();
  console.log('walk phone-rows: ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((failure) => { console.log('walk phone-rows stopped: ' + (failure.stack || failure)); process.exit(1); });
