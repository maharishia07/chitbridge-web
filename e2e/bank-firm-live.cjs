/* bank-firm-live.cjs - the Bank flow from an outside firm's seat (switch bankflow). env: SHOP, FIRM (json from seed.cjs), MODE (adviser_posts | owner_approves), API, OUT.
 * HAND  Three costs 30.00 + 44.00 + 20.00 out and one EFTPOS deposit 550.00 in; books open at 0.00. Firm that posts: after Accept the books say 94.00 overdrawn, the bank 456.00 in, 550.00 apart. Owner approves: nothing is added.
 * CALLED BY a SIT box (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP || !process.env.FIRM) { console.log('SKIP: SHOP and FIRM are not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', MODE = process.env.MODE || 'adviser_posts';
const shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')), firm = JSON.parse(fs.readFileSync(process.env.FIRM, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
const text = async (page, testid) => flat(await page.locator(id(testid)).first().innerText().catch(() => ''));
async function call(route, token, body) {
  const res = await fetch(process.env.API + route, { method: body ? 'POST' : 'GET', headers: Object.assign({ authorization: 'Bearer ' + token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const said = (answer) => answer.status + ' ' + flat(JSON.stringify(answer.body)).slice(0, 160);
async function give() {
  const asked = await call('/api/network/connections', firm.token, { childBridgeId: shop.bridge, type: 'agency' });
  const edge = asked.body && (asked.body.id || (asked.body.edge && asked.body.edge.id));
  if (edge) console.log('  .. approve ' + said(await call('/api/network/connections/' + edge + '/approve', shop.token, {})));
  const grant = await call('/api/books-grants', shop.token, { grantee: firm.entity, preset: 'adviser', posting: MODE, purpose: 'accountant of the books', expires_at: '2027-03-31', consent: true });
  console.log('  .. connect ' + asked.status + ' · grant ' + said(grant));
}
const HOME = '/accounts.html?acting=' + shop.entity + '#bank';
async function home(page, base) {
  await page.goto(base + HOME);
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.waitForTimeout(5000);
}
async function addStatement(page) {
  await page.evaluate(() => window.bankAddOpen());
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name: 'oct.csv', mimeType: 'text/csv', buffer: Buffer.from('Date,Description,Debit,Credit,Balance\n05/10/2026,CAR WASH,30.00,,-30.00\n08/10/2026,PUMP HOUSE,44.00,,-74.00\n12/10/2026,MILK BAR,20.00,,-94.00\n15/10/2026,EFTPOS SETTLEMENT,,550.00,456.00') });
  for (let turn = 0; turn < 6 && !(await page.locator(id('bank-add-keep')).count()); turn++) {
    await page.waitForSelector(id('bank-add-keep') + ', ' + id('bank-add-pick-go') + ', ' + id('bank-currency-go'), { timeout: 30000 });
    if (await page.locator(id('bank-currency-go')).count()) await page.click(id('bank-currency-go'));
    else if (await page.locator(id('bank-add-pick-go')).count()) {
      const value = await page.locator(id('bka_pick') + ' option').evaluateAll((list) => (list.filter((one) => one.value && /business|1500|cheque/i.test(one.textContent))[0] || {}).value || '');
      await page.selectOption(id('bka_pick'), value);
      await page.click(id('bank-add-pick-go'));
    }
    await page.waitForTimeout(800);
  }
  await page.click(id('bank-add-keep'));
  await page.waitForSelector(id('bank-add-guesses'), { timeout: 30000 });
  await page.click(id('bank-add-guesses'));
  await page.waitForTimeout(4000);
}
/** the EFTPOS deposit answered on its own card, not added there */
async function eftposCard(page) {
  const line = page.locator(id('bank-flow-line')).filter({ hasText: 'EFTPOS' });
  if (!(await line.locator(id('bank-flow-answer')).count())) return;
  await line.locator(id('bank-flow-answer')).click();
  await page.waitForTimeout(3000);
  for (const step of [[id('bd-pick-card_settlement'), '3-eftpos-card'], ['#bgr_host button:has-text("sales")', '4-eftpos-as-sales']]) {
    const button = page.locator(step[0]);
    if (!(await button.count())) continue;
    await button.first().click();
    await page.waitForTimeout(3000);
    await shot(page, step[1]);
    console.log('  .. card now: ' + flat(await page.locator('#bgr_host').innerText().catch(() => 'no card')).slice(0, 500));
  }
  if (await page.locator(id('bank-row-close')).count()) await page.click(id('bank-row-close'));
  await page.waitForTimeout(1500);
}
async function pickAndAccept(page) {
  await page.click(id('bank-flow-all'));
  console.log('  .. ' + (await text(page, 'bank-flow-picked')) + ' | ' + (await text(page, 'bank-flow-in')) + ' | ' + (await text(page, 'bank-flow-out')));
  const common = page.locator(id('bank-flow-common-account'));
  if (await common.count()) {
    const value = await common.locator('option').evaluateAll((list) => (list.filter((one) => /sundry/i.test(one.textContent))[0] || {}).value || '');
    await common.selectOption(value);
    await page.waitForTimeout(1000);
    const tax = page.locator(id('bank-flow-common-tax_kind'));
    if ((await tax.count()) && !(await tax.inputValue())) await tax.selectOption({ index: 1 });
    await page.waitForTimeout(2000);
  }
  await shot(page, '5-bar-' + MODE);
  console.log('  .. bar: ' + (await text(page, 'bank-flow-bar')));
  await page.click(id('bank-flow-accept'));
  await page.waitForTimeout(1500);
  const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
  if (await confirm.count()) {
    await confirm.last().click();
    await page.waitForTimeout(2500);
  }
  const yes = page.getByRole('button', { name: 'Yes, add them', exact: true });
  if (await yes.count()) await yes.last().click();
  else console.log('  .. no "Yes, add them" after Accept');
  await page.waitForTimeout(12000);
  await shot(page, '6-after-' + MODE);
  console.log('  .. after Accept the page says: ' + (await text(page, 'bank-flow-month')).slice(0, 700));
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await give();
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, firm.token, { width: 1366, height: 768 }, firm.entity_name || 'Rig Australia shop', HOME, 'body');
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  page.on('response', (res) => { if (/\/api\/books\/(events|bank)/.test(res.url()) && res.request().method() === 'POST') res.text().then((body) => console.log('  .. POST ' + res.url().replace(/^.*\/api/, '/api') + ' ' + res.status() + ' ' + flat(body).slice(0, 220))).catch(() => {}); });
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow'));
    await page.reload();
    await page.waitForTimeout(8000);
    await shot(page, '1-open-' + MODE);
    console.log('  .. the firm opens: flow home ' + (await page.locator(id('bank-flow-home')).count()));
    await addStatement(page);
    await home(page, base);
    await shot(page, '2-tiles-' + MODE);
    console.log('  .. tiles: ' + (await text(page, 'bank-flow-tiles')) + ' rows: ' + (await page.locator('[data-testid^="bank-flow-row-"]').allInnerTexts()).map(flat).join(' || '));
    await page.locator('[data-testid^="bank-flow-open-"]').first().click();
    await page.click(id('bank-flow-month-2026-10'));
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    await page.click(id('bank-flow-step-needs'));
    await page.waitForTimeout(6000);
    if (MODE === 'adviser_posts') await eftposCard(page);
    await pickAndAccept(page);
    await home(page, base);
    await shot(page, '7-read-again-' + MODE);
    const after = (await page.locator('[data-testid^="bank-flow-row-"]').allInnerTexts()).map(flat).join(' || ');
    if (MODE === 'adviser_posts') ok(/94\.00/.test(after) && /550\.00/.test(after), 'the firm posts: 3 costs in the books (94.00 overdrawn), the 550.00 still apart (saw ' + after + ')');
    else ok(/456\.00/.test(after), 'owner approves: nothing is added, the difference stays 456.00 (saw ' + after + ')');
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    await shot(page, '99-stopped-' + MODE).catch(() => {});
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown.join(' | ') : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
