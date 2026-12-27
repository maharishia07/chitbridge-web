/* bank-group-switch-live.cjs - an answer chosen on the Bank group board asks before the client switcher drops it (and an untouched board switches with no question). On a REAL api (a SIT box's own).
 * env: API (the box host), OUT, SEATS (a folder with firm.json {token, handle, entity} and shop1.json, shop2.json {token, entity}: addclient's seats kit seeds them), CB_DEVICE_ID.
 * The two shops grant the firm here (adviser, posts itself), so the band on the firm's page offers both clients. Never production: lib/live-harbour.cjs refuses it.
 * CALLED BY a person or a lane on a SIT box (not CI: it needs a real api and seeded seats).
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SEATS) { console.log('SKIP: SEATS (a folder with firm.json and shop1.json, shop2.json) is not set: this runs on a SIT box'); process.exit(0); }
const seat = (name) => JSON.parse(fs.readFileSync(path.join(process.env.SEATS, name + '.json'), 'utf8'));
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const CSV = ['Date,Description,Debit,Credit,Balance', '01/10/2026,CAR WASH,15.00,,-15.00', '08/10/2026,CAR WASH,15.00,,-30.00', '15/10/2026,CAR WASH,15.00,,-45.00'].join('\n');
const id = (name) => '[data-testid="' + name + '"]';

async function grant(token, firm) {
  const res = await fetch(process.env.API + '/api/books-grants', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' },
    body: JSON.stringify({ grantee: firm, preset: 'adviser', posting: 'adviser_posts', expires_at: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), consent: true }) });
  if (res.status >= 300 && res.status !== 409) throw new Error('grant refused: ' + res.status);
}
async function addStatement(page) {
  if (!(await page.locator(id('bank-add-file')).count())) await page.click(id('bank-stmts-toggle'));
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name: 'oct.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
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
  await page.waitForSelector(id('bank-hub-tab-body'), { timeout: 30000 });
  if (await page.locator(id('bank-hub-lines-open')).count()) await page.click(id('bank-hub-lines-open'));
  await page.click(id('bank-hub-tab-needs'));
  await page.waitForSelector(id('bank-groups'), { timeout: 40000 });
}
const openGroup = async (page) => {
  await page.locator(id('bank-group'), { hasText: 'CAR WASH' }).first().locator(id('bank-group-open')).click();
  await page.waitForSelector(id('bank-group-window'), { timeout: 15000 });
  await page.waitForTimeout(600);
};
/** choose the other client in the band's switcher → was the question asked? */
async function switchTo(page, store) {
  await page.selectOption('#ba_switch', store);
  return page.waitForSelector('#cb_confirm[open]', { timeout: 5000 }).then(() => true, () => false);
}
(async () => {
  const firm = seat('firm'), one = seat('shop1'), two = seat('shop2');
  for (const shop of [one, two]) await grant(shop.token, firm.entity);
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, firm.token, { width: 1366, height: 768 }, firm.handle, '/accounts.html?acting=' + one.entity + '&role=adviser#bank', id('bank-stmts-toggle') + ', ' + id('bank-add-file'));
  try {
    await addStatement(page);
    await openGroup(page);
    await page.selectOption(id('bank-group-account'), 'fuel');
    const asked = await switchTo(page, two.entity);
    ok(asked, 'switching the client with an answer chosen on the group board asks');
    if (asked) await page.click('#cb_confirm ' + id('confirm-cancel'));
    await page.waitForTimeout(500);
    ok((await page.inputValue('#ba_switch')) === one.entity && (await page.inputValue(id('bank-group-account'))) === 'fuel', 'Stay keeps this client and the answer');
    await page.locator(id('bank-group'), { hasText: 'CAR WASH' }).first().locator(id('bank-group-open')).click(); /* close: the answer is dropped */
    await page.waitForTimeout(500);
    await openGroup(page);
    const quiet = !(await switchTo(page, two.entity));
    ok(quiet, 'an untouched group switches the client with no question');
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    if (process.env.OUT) await page.screenshot({ path: path.join(process.env.OUT, 'switch-stopped.png') }).catch(() => {});
  }
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
