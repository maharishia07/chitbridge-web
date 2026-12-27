/* bank-window-doors-live.cjs - the doors into the payee list, with two statements (switch bankwin), on a SIT box's own api. env as bank-window-live.cjs.
 * HAND  October: CAR WASH 3 x 15.00, PUMP HOUSE 2 x 44.00. November: MILK BAR 2 x 20.00, TYRE SHOP 2 x 30.00. Every "Answer" press opens the payee list of the statement it stands on, and the list says which.
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP (a json with token) is not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const csv = (rows) => ['Date,Description,Debit,Credit,Balance'].concat(rows.map((r) => r.join(',,').replace(',,', ',').replace(/,,(-?\d+\.\d\d)$/, ',,$1'))).join('\n');
const OCT = 'Date,Description,Debit,Credit,Balance\n01/10/2026,CAR WASH,15.00,,-15.00\n08/10/2026,CAR WASH,15.00,,-30.00\n12/10/2026,PUMP HOUSE,44.00,,-74.00\n15/10/2026,CAR WASH,15.00,,-89.00\n19/10/2026,PUMP HOUSE,44.00,,-133.00';
const NOV = 'Date,Description,Debit,Credit,Balance\n02/11/2026,MILK BAR,20.00,,-153.00\n09/11/2026,MILK BAR,20.00,,-173.00\n16/11/2026,TYRE SHOP,30.00,,-203.00\n23/11/2026,TYRE SHOP,30.00,,-233.00';
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
async function add(page, text, name) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.waitForTimeout(2000);
  if (!(await page.locator(id('bank-add-file')).count())) {
    if (await page.locator(id('bank-stmts-toggle')).count()) await page.click(id('bank-stmts-toggle'));
    else await page.evaluate(() => window.bankAddOpen());
  }
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(text) });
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
  await page.click(id('bank-add-guesses'));
  await page.waitForTimeout(4000);
}
/** what the page shows now */
const seen = (page) => page.evaluate(() => {
  const vis = (sel) => [...document.querySelectorAll(sel)].filter((one) => one.offsetParent !== null);
  return {
    hash: location.hash, month: (vis('[data-testid="bank-window-month"]')[0] || {}).innerText || '', groups: vis('[data-testid="bank-group"]').map((row) => row.innerText.replace(/\s+/g, ' ').trim()),
    lineScreen: vis('[data-testid="bank-line-answer"]').length, ways: vis('[data-cbway]').map((one) => one.innerText.trim() + ' @' + (one.closest('#cb_way') ? 'title' : one.closest('nav,div') && (one.closest('nav,div').getAttribute('data-testid') || one.closest('nav,div').className))),
    wide: vis('.bsf-cell b').filter((b) => { const cell = b.closest('.bsf-cell').getBoundingClientRect(), own = b.getBoundingClientRect(); return b.scrollWidth > b.clientWidth + 1 || own.right > cell.right + 1; }).length,
  };
});
async function month(page, value, payee, words, name) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.waitForTimeout(2000);
  await page.evaluate((m) => window.bankHomeOpen('1500', m), value);
  await page.waitForSelector(id('bank-summary-answer'), { timeout: 30000 });
  await page.waitForTimeout(2500);
  let now = await seen(page);
  await shot(page, name + '-month');
  console.log('  .. month page ' + value + ' ' + JSON.stringify(now));
  ok(now.wide === 0, value + ': no figure runs over its card at 1138');
  ok(now.ways.length <= 1, value + ': one way back on the month page (saw ' + now.ways.join(' | ') + ')');
  await page.click(id('bank-summary-answer'));
  await page.waitForTimeout(5000);
  now = await seen(page);
  await shot(page, name + '-list');
  ok(now.lineScreen === 0 && now.groups.some((row) => row.indexOf(payee) === 0) && now.month.indexOf(words) >= 0, value + ': the press opens the payee list of that month (saw ' + now.month + ' | ' + now.groups.join(' ; ') + ')');
  ok(now.ways.length <= 1, value + ': one way back on the list (saw ' + now.ways.join(' | ') + ')');
  const top = flat(await page.locator(id('bank-hub-primary')).innerText().catch(() => '')), own = value === '2026-10' ? 'Answer 5 lines' : 'Answer 4 lines';
  ok(top === own, value + ': the top button counts the statement shown, ' + own + ' (saw ' + top + ')');
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1138, height: 700 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-stmts-toggle') + ', ' + id('bank-add-file'));
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankwin'));
    await page.reload();
    await page.waitForSelector(id('bank-stmts-toggle') + ', ' + id('bank-add-file'), { timeout: 40000 });
    await add(page, OCT, 'oct.csv');
    await add(page, NOV, 'nov.csv');
    await page.evaluate(() => { location.hash = '#bank'; });
    await page.reload();
    await page.waitForSelector('[data-testid^="bank-hub-go-"], [data-testid="bank-hub-primary"]', { timeout: 40000 });
    const press = page.locator('[data-testid^="bank-hub-go-"], [data-testid="bank-hub-primary"]').filter({ hasText: /Answer/ }).first();
    await shot(page, '0-bank');
    const words = flat(await press.innerText());
    await press.click();
    await page.waitForTimeout(6000);
    let now = await seen(page);
    await shot(page, '0-bank-pressed');
    ok(now.lineScreen === 0 && now.groups.length > 0 && now.month.length > 0, '"' + words + '" on the bank page opens the payee list, and it says which statement (saw ' + now.month + ' | ' + now.groups.join(' ; ') + ')');
    await month(page, '2026-10', 'CAR WASH', 'Oct', '1');
    await month(page, '2026-11', 'MILK BAR', 'Nov', '2');
    await month(page, '2026-10', 'CAR WASH', 'Oct', '3');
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
