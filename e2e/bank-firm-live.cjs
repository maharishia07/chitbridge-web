/* bank-firm-live.cjs - the Bank flow from an outside firm's seat (switch bankflow). env: SHOP, FIRM (json from seed.cjs), MODE (adviser_posts | owner_approves), API, OUT.
 * HAND  Three costs 30.00 + 44.00 + 20.00 out and one EFTPOS deposit 550.00 in; books open at 0.00. Firm that posts: the deposit's line says it is the owner's; after Accept the books say 94.00 overdrawn, 550.00 apart, no 403.
 *       Owner approves: the three costs ticked, Accept: they wait for the owner (3), the books stay 0.00.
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
const rows = async (page) => (await page.locator('[data-testid^="bank-flow-row-"]').allInnerTexts()).map(flat).join(' || ');
async function addStatement(page) {
  await page.evaluate(() => window.bankAddOpen());
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name: 'oct.csv', mimeType: 'text/csv', buffer: Buffer.from(process.env.INVOICE ? FOUR : 'Date,Description,Debit,Credit,Balance\n05/10/2026,CAR WASH,30.00,,-30.00\n08/10/2026,PUMP HOUSE,44.00,,-74.00\n12/10/2026,MILK BAR,20.00,,-94.00' + (process.env.SIGN ? '' : '\n15/10/2026,EFTPOS SETTLEMENT,,550.00,456.00')) });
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
/* INVOICE=1: two costs under A$82.50 and two over, the box ticked. HAND 45.00 89.00 45.00 99.00 = 278.00; GST 4.09 + 4.09 = 8.18 claimed; 8.09 + 9.00 = 17.09 waits, because the firm's word is not kept, and the page says so. */
const FOUR = 'Date,Description,Debit,Credit,Balance\n05/10/2026,BLUE DEPOT,45.00,,-45.00\n08/10/2026,BLUE DEPOT,89.00,,-134.00\n12/10/2026,BLUE DEPOT,45.00,,-179.00\n15/10/2026,BLUE DEPOT,99.00,,-278.00';
async function invoiceNote(page) {
  const note = await text(page, 'bank-flow-note');
  await shot(page, '10-note');
  ok(/tax invoice is held was not kept here/.test(note), 'the page says the word was not kept (saw "' + note + '")');
}
/** the firm that posts takes all; the one that proposes ticks the three costs only */
async function tick(page) {
  if (MODE === 'adviser_posts') return page.click(id('bank-flow-all'));
  for (const words of ['CAR WASH', 'PUMP HOUSE', 'MILK BAR']) {
    await page.locator(id('bank-flow-line')).filter({ hasText: words }).locator(id('bank-flow-tick')).check();
    await page.waitForTimeout(500);
  }
}
async function pickAndAccept(page) {
  await tick(page);
  console.log('  .. ' + (await text(page, 'bank-flow-picked')) + ' | ' + (await text(page, 'bank-flow-in')) + ' | ' + (await text(page, 'bank-flow-out')) + ' | owner only: ' + (await text(page, 'bank-flow-owner-only')));
  const common = page.locator(id('bank-flow-common-account'));
  if (await common.count()) {
    const value = await common.locator('option').evaluateAll((list) => (list.filter((one) => /sundry/i.test(one.textContent))[0] || {}).value || '');
    await common.selectOption(value);
    await page.waitForTimeout(1000);
    const tax = page.locator(id('bank-flow-common-tax_kind'));
    if ((await tax.count()) && !(await tax.inputValue())) await tax.selectOption(await tax.locator('option').evaluateAll((list) => (list.filter((one) => /^taxable/i.test(one.textContent.trim()))[0] || list[1] || {}).value || ''));
    await page.waitForTimeout(2000);
  }
  if (process.env.INVOICE) { await page.click(id('bank-flow-invoice')); await page.waitForTimeout(1500); }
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
  if (process.env.INVOICE) await invoiceNote(page);
  console.log('  .. after Accept the page says: ' + (await text(page, 'bank-flow-month')).slice(0, 700));
  const note = await text(page, 'bank-bulk-summary');
  console.log('  .. toasts and sheets: ' + flat((await page.locator('.toast, [role="status"], [role="dialog"]').allInnerTexts().catch(() => [])).join(' | ')).slice(0, 500));
  if (MODE === 'owner_approves') ok(/3 sent to the owner to approve/.test(note) && !/added/.test(note), 'the run says what waits, never "added" (saw "' + note + '")');
}
/** SIGN=1: the three costs are in the books, nothing is apart and no line is open: the firm signs off on step 4, may not take it back, and is told who can */
async function signOff(page, base) {
  await page.locator('[data-testid^="bank-flow-open-"]').first().click();
  await page.click(id('bank-flow-month-2026-10'));
  await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
  await page.click(id('bank-flow-step-months'));
  await page.waitForTimeout(8000);
  await shot(page, '8-step4-before');
  console.log('  .. step 4: ' + (await text(page, 'bank-flow-month')).slice(0, 300));
  await page.locator(id('bank-flow-sign') + ' ' + id('bank-signoff')).first().click();
  await page.waitForTimeout(1500);
  const dialog = page.getByRole('button', { name: 'Sign off', exact: true });
  console.log('  .. asks: ' + (await dialog.count()) + ' ' + (await text(page, 'bank-signoff-reach')));
  if (await dialog.count()) await dialog.last().click();
  await page.waitForTimeout(1200);
  const toast = flat((await page.locator('.toast, [role="status"]').allInnerTexts().catch(() => [])).join(' | '));
  await page.waitForTimeout(5000);
  await shot(page, '9-step4-after');
  ok(/Signed off\./.test(toast), 'the firm signs off: "Signed off." (saw ' + toast.slice(0, 200) + ')');
  const log = await call('/api/books/bank/log?account=1500', shop.token);
  const kept = ((log.body && log.body.statements) || [])[0] || {};
  console.log('  .. kept: ' + log.status + ' ' + flat(JSON.stringify(kept)).slice(0, 400));
  ok(/firm|Rig/i.test(JSON.stringify([kept.by_firm, kept.by_name, kept.by])) && !!kept.by_firm, 'person and firm are kept (by ' + kept.by_name + ', firm ' + JSON.stringify(kept.by_firm) + ')');
  const words = await text(page, 'bank-flow-takeback'), back = await page.getByText('Re-open', { exact: false }).count();
  ok(words === 'Only the owner can take this back.' && !back, 'step 4 says who can take it back (saw "' + words + '", re-open offers ' + back + ')');
  const signedLine = await text(page, 'bank-signed-line');
  ok(!!signedLine && !/\(owner\)/.test(signedLine), 'the signed line does not call the firm the owner (saw "' + signedLine + '")');
  const tried = await fetch(process.env.API + '/api/books/bank/statements/' + kept.seq + '/reopen', { method: 'POST', headers: { authorization: 'Bearer ' + firm.token, 'content-type': 'application/json', 'x-books-for': shop.entity, 'x-books-store': shop.entity, 'x-books-role': 'adviser','x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' }, body: JSON.stringify({ account: '1500', reason: 'walk' }) });
  console.log('  .. the firm tries to take it back: ' + tried.status + ' ' + flat(await tried.text()).slice(0, 200));
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await give();
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, firm.token, { width: 1366, height: 768 }, firm.entity_name || 'Rig Australia shop', HOME, 'body');
  const thrown = [], refused = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  page.on('response', (res) => {
    if (!/\/api\/books/.test(res.url()) || res.request().method() !== 'POST' || /statement-files|bank\/(marks|rules)|preview/.test(res.url())) return;
    if (res.status() === 403) refused.push(res.url().replace(/^.*\/api/, '/api'));
    res.text().then((body) => console.log('  .. POST ' + res.url().replace(/^.*\/api/, '/api') + ' ' + res.status() + ' ' + flat(body).slice(0, 160))).catch(() => {});
  });
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow'));
    await page.reload();
    await page.waitForTimeout(8000);
    console.log('  .. the firm opens: flow home ' + (await page.locator(id('bank-flow-home')).count()));
    await addStatement(page);
    await home(page, base);
    await shot(page, '2-tiles-' + MODE);
    console.log('  .. rows: ' + (await rows(page)));
    await page.locator('[data-testid^="bank-flow-open-"]').first().click();
    await page.click(id('bank-flow-month-2026-10'));
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    await page.click(id('bank-flow-step-needs'));
    await page.waitForTimeout(6000);
    const mine = await text(page, 'bank-flow-owner-only');
    if (MODE === 'adviser_posts' && !process.env.SIGN && !process.env.INVOICE) ok(mine === 'Only the owner can add this one.', 'the deposit line says it is the owner\'s (saw "' + mine + '")');
    await pickAndAccept(page);
    await home(page, base);
    if (process.env.SIGN) await signOff(page, base);
    await shot(page, '7-read-again-' + MODE);
    const after = await rows(page);
    if (process.env.SIGN || process.env.INVOICE) console.log('  .. rows after: ' + after);
    else if (MODE === 'adviser_posts') {
      ok(/94\.00/.test(after) && /550\.00/.test(after), 'the firm posts: 3 costs in the books (94.00 overdrawn), the 550.00 still apart (saw ' + after + ')');
      ok(refused.length === 0, 'nothing was sent that the server refuses (403: ' + refused.join(' ') + ')');
    } else {
      ok(/456\.00/.test(after), 'owner approves: books unchanged, the difference stays 456.00 (saw ' + after + ')');
      const list = await call('/api/books-actions?limit=20', shop.token);
      console.log('  .. the owner reads: ' + list.status + ' total ' + (list.body && list.body.total) + ' ' + flat(JSON.stringify(((list.body && list.body.actions) || []).map((one) => [one.kind, one.state]))).slice(0, 300));
      ok(!!list.body && list.body.total === 3, 'the owner sees 3 waiting (saw ' + (list.body && list.body.total) + ')');
    }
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
