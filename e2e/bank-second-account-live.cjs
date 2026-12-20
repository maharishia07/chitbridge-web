/* bank-second-account-live.cjs - BANK-SECOND-ACCOUNT-1 slice 1 (20 Dec 2026) on a REAL api (a SIT box's own api; the shop comes from toolset/in-income-rig/seed.cjs, run by in-income-rig/run.sh). env: API, SHOP (json with token), OUT, CB_DEVICE_ID.
 * OWNS the proof, in the browser, that a line of a second bank account with NO cash or bank role is refused in words with its code and books nothing, and that the SAME line on the role-bank account still posts.
 * Hand figures: one bank expense of 50.00 (no tax). On "Savings B" (no role): the sheet says no, the trial balance is unchanged (Bank 0.00, no expense). On the Bank (role): Bank Cr 50.00 and the expense Dr 50.00.
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI: it needs a real api)    Shots 1366x768 and 390x844 into OUT. Never production: lib/live-harbour.cjs refuses it.
 * FLOW  a second ledger under the bank group by POST /api/books/accounts (no role) -> pick it on the Bank page -> load a one-line statement -> answer the line as an expense -> open the sheet -> press Add -> read the refusal -> read the trial balance -> repeat on the Bank
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
async function api(method, route, body) {
  const res = await fetch(process.env.API + route, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const csvOf = (day) => ['Date,Description,Debit,Credit,Balance', day + ',OFFICE STATIONERY PURCHASE,50.00,,-50.00'].join('\n');
const dump = async (page, selector, size) => console.log('  .. ' + selector + ' :: ' + flat(await page.locator(selector).first().innerText().catch(() => '(none)')).slice(0, size || 700));
/** the trial balance in cents: Bank (role) and every other row with a figure */
async function books() {
  const rows = ((await api('GET', '/api/books/trial-balance')).body || {}).rows || [];
  return rows.filter((row) => (row.dr_minor || 0) || (row.cr_minor || 0)).map((row) => [String(row.code), row.name, row.dr_minor || 0, row.cr_minor || 0]);
}
async function answerAsExpense(page, text) {
  const rowOf = page.locator('[data-testid^="bank-row-"]', { hasText: text }).first();
  if (!(await page.locator('.cbl-next', { hasText: text }).count())) { await rowOf.click(); await page.waitForTimeout(900); }
  for (const act of ['flowmore', 'flowown']) { if (await page.locator('[data-act="' + act + '"]').count()) await page.locator('[data-act="' + act + '"]').first().click(); await page.waitForTimeout(600); }
  const panel = page.locator('.cbl-next').first(), options = await panel.locator('select[data-act="acct"] option').allInnerTexts().catch(() => []);
  console.log('  .. account options: ' + options.join(' | ').slice(0, 500));
  const pick = options.find((item) => /stationery|office|general|admin/i.test(item)) || options[1];
  if (pick) await panel.locator('select[data-act="acct"]').selectOption({ label: pick });
  await page.waitForTimeout(900);
  const kinds = await panel.locator('select[data-act="taxkind"] option').allInnerTexts().catch(() => []);
  const none = kinds.find((item) => /no gst|free|none|not/i.test(item));
  if (none) await panel.locator('select[data-act="taxkind"]').selectOption({ label: none });
  await page.waitForTimeout(900);
  const cash = page.getByRole('button', { name: 'Cash', exact: true });
  if (await cash.count()) { await cash.first().click(); await page.waitForTimeout(1200); }
  await dump(page, '.cbl-next', 600);
}
/** one run on the account `code`: its statement, the line answered, the sheet opened and Add pressed; the sheet's words and the code they carry */
async function runOn(browser, base, code, label, vp, tag) {
  const { page } = await L.open(browser, base, shop.token, vp, 'Rig second ' + label);
  const thrown = []; page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  await page.evaluate((acct) => { document.getElementById('bk_acct').value = acct; bankAcctPick(acct); }, String(code)); await page.waitForTimeout(800); /* the home hides the picker: the page's own handler is called, as its onchange does */
  await page.setInputFiles('[data-testid="bank-file"]', { name: label + '.csv', mimeType: 'text/csv', buffer: Buffer.from(csvOf('10/10/2026')) });
  await page.waitForSelector('[data-testid="bank-currency-go"], [data-testid="bank-list"]', { timeout: 30000 });
  if (await page.locator('[data-testid="bank-currency-go"]').count()) await page.click('[data-testid="bank-currency-go"]');
  await page.waitForSelector('[data-testid="bank-list"] [data-status]', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const seeAll = page.getByRole('button', { name: /^See (all|the)/ });
  if (await seeAll.count()) { await seeAll.first().click(); await page.waitForTimeout(1500); }
  await page.screenshot({ path: path.join(OUT, tag + '-0-loaded.png') }); await dump(page, '[data-testid="bank-res"]', 900);
  if (await page.locator('[data-testid="bank-opening-go"]').count()) { await page.click('[data-testid="bank-opening-go"]'); await page.waitForTimeout(1500); }
  const allLines = page.getByRole('link', { name: 'All lines' }).or(page.getByRole('button', { name: 'All lines' }));
  if (await allLines.count()) { await allLines.first().click(); await page.waitForTimeout(2000); }
  await page.screenshot({ path: path.join(OUT, tag + '-0b-lines.png') });
  await answerAsExpense(page, 'OFFICE STATIONERY');
  if (await page.locator('[data-testid="bank-opening-go"]').count()) { await page.click('[data-testid="bank-opening-go"]'); await page.waitForTimeout(1500); }
  await page.click('[data-testid="bank-sheet-open"]'); await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, tag + '-1-sheet.png') });
  await page.locator('[data-testid="bank-sheet-add"]').click(); await page.waitForTimeout(2000);
  const confirm = page.getByRole('button', { name: /^(Add|Yes|Confirm|Post)/ }).last();
  if (await confirm.count()) await confirm.click().catch(() => {});
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(OUT, tag + '-2-after.png') });
  const said = flat(await page.locator('[role="dialog"], [data-testid="bank-finish"], body').first().innerText().catch(() => ''));
  const coded = await page.locator('[data-cb-error-code="BANK_ACCOUNT_NO_ROLE"]').count();
  await dump(page, '[role="dialog"]', 900);
  await page.context().close();
  return { said, coded, thrown };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const listed = (await api('GET', '/api/books/accounts')).body, chart = (listed && (listed.accounts || listed.rows)) || listed || [];
  const bank = chart.find((item) => item.role === 'bank');
  ok(!!bank, 'the shop has a Bank ledger with the bank role (' + (bank && bank.code) + ')');
  const made = await api('POST', '/api/books/accounts', { name: 'Savings B', parent_code: bank.parent_code });
  const after = (await api('GET', '/api/books/accounts')).body, again = (after && (after.accounts || after.rows)) || after || [];
  const second = again.find((item) => item.name === 'Savings B');
  ok((made.status < 300 || made.status === 409 || made.status === 422) && second && !second.role, 'a second bank ledger "Savings B" exists with NO role (code ' + (second && second.code) + ')');
  const before = await books();
  console.log('  .. books before ' + JSON.stringify(before));
  const { base } = await L.serve(), browser = await chromium.launch();
  const refusedBig = await runOn(browser, base, second.code, 'savings-b', { width: 1366, height: 768 }, 'b-1366');
  ok(/no cash or bank role/.test(refusedBig.said) && refusedBig.coded > 0, 'Savings B (1366): the sheet says it has no cash or bank role, and the words carry data-cb-error-code BANK_ACCOUNT_NO_ROLE');
  const afterB = await books();
  ok(JSON.stringify(afterB) === JSON.stringify(before), 'Savings B: the trial balance is unchanged (nothing booked to the Bank or anywhere)');
  const refusedSmall = await runOn(browser, base, second.code, 'savings-b-small', { width: 390, height: 844 }, 'b-390');
  ok(/no cash or bank role/.test(refusedSmall.said) && refusedSmall.coded > 0, 'Savings B (390): the same words and code');
  ok(JSON.stringify(await books()) === JSON.stringify(before), 'Savings B (390): the trial balance is still unchanged');
  const posted = await runOn(browser, base, bank.code, 'bank-main', { width: 1366, height: 768 }, 'a-1366');
  const rows = await books(), bankRow = rows.find((row) => row[0] === String(bank.code)) || [0, 0, 0, 0];
  console.log('  .. books after the Bank run ' + JSON.stringify(rows));
  ok(bankRow[3] === 5000 && !/no cash or bank role/.test(posted.said), 'the Bank (role bank): the same 50.00 expense posts, Bank Cr 5000 cents (got ' + bankRow[3] + ')');
  ok([refusedBig, refusedSmall, posted].every((run) => run.thrown.length === 0), 'no page error');
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
