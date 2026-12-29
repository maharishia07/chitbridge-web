/* bank-group-answer-live.cjs - the group board's two boxes on a REAL api (a SIT box's own api; shop from toolset/in-income-rig/seed.cjs, AU). env: API (the box host), SHOP (json with token), OUT, CB_DEVICE_ID.
 * The fault of 24 Dec 2026, walked as a person: a statement with three payees is added; group A (CAR WASH, 4 x A$15.00) is answered Motor vehicle expenses + Taxable and accepted (the SERVER posts it);
 * group B (ACCOUNT KEEPING FEE, 3 x A$10.00) is opened next and must show B's own guess, never A's choice; a group nobody guessed (OFFICE SUPPLY) must open with nothing chosen and the tax kind must follow the account.
 * HAND FIGURES  CAR WASH: GST inside each A$15.00 line is 15.00 / 11 = 1.36 (per line), four lines 5.44; Motor vehicle expenses 60.00 - 5.44 = 54.56. The books' trial balance is read back: 6080 must hold 5456 and one tax row 544.
 *               A's answer left on B would have claimed 30.00 / 11 = A$2.73 of GST on bank account fees, which are input-taxed (no GST, no credit).
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI: it needs a real api and a seeded shop). Shots 1366x768 into OUT. Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP (a json with token) is not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const ROWS = [['01', 'CAR WASH', '15.00'], ['05', 'ACCOUNT KEEPING FEE', '10.00'], ['06', 'OFFICE SUPPLY', '44.00'], ['08', 'CAR WASH', '15.00'], ['12', 'ACCOUNT KEEPING FEE', '10.00'], ['15', 'CAR WASH', '15.00'], ['19', 'ACCOUNT KEEPING FEE', '10.00'], ['20', 'OFFICE SUPPLY', '44.00'], ['22', 'CAR WASH', '15.00']];
const BALANCES = ['-15.00', '-25.00', '-69.00', '-84.00', '-94.00', '-109.00', '-119.00', '-163.00', '-178.00']; /* the bank's own running balance column, written out (a statement carries it; nothing is worked here) */
const CSV = ['Date,Description,Debit,Credit,Balance'].concat(ROWS.map((row, at) => row[0] + '/10/2026,' + row[1] + ',' + row[2] + ',,' + BALANCES[at])).join('\n');
/** the api's own answers, read with the shop's token */
async function apiGet(route) {
  const res = await fetch(process.env.API + route, { headers: { authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' } });
  return { status: res.status, body: await res.json().catch(() => null) };
}
/** what is on screen now, for a run that stops where nobody expected: the test ids in view, the first words, a picture */
async function stage(page, name) {
  const seen = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-testid]')].filter((one) => one.offsetParent !== null).map((one) => one.dataset.testid))].slice(0, 60).join(' '));
  console.log('  .. [' + name + '] ' + (await page.evaluate(() => location.hash)) + ' :: ' + seen);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
}
/** the statement goes in through the Add a statement page: the file, the account when it is asked, Keep it, then the account's own page */
async function addStatement(page) {
  if (!(await page.locator('[data-testid="bank-add-file"]').count())) await page.click('[data-testid="bank-stmts-toggle"]');
  await page.waitForSelector('[data-testid="bank-add-file"]', { state: 'attached', timeout: 20000 });
  await page.setInputFiles('[data-testid="bank-add-file"]', { name: 'oct.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  for (let turn = 0; turn < 6 && !(await page.locator('[data-testid="bank-add-keep"]').count()); turn++) {
    await page.waitForSelector('[data-testid="bank-add-keep"], [data-testid="bank-add-pick-go"], [data-testid="bank-currency-go"]', { timeout: 30000 });
    if (await page.locator('[data-testid="bank-currency-go"]').count()) await page.click('[data-testid="bank-currency-go"]');
    else if (await page.locator('[data-testid="bank-add-pick-go"]').count()) {
      const first = await page.locator('[data-testid="bka_pick"] option').evaluateAll((list) => (list.filter((one) => one.value)[0] || {}).value || '');
      await page.selectOption('[data-testid="bka_pick"]', first);
      await page.click('[data-testid="bank-add-pick-go"]');
    }
    await page.waitForTimeout(800);
  }
  await stage(page, '0-add-checks');
  await page.click('[data-testid="bank-add-keep"]');
  await page.waitForSelector('[data-testid="bank-add-guesses"]', { timeout: 30000 });
  await page.click('[data-testid="bank-add-guesses"]');
  await page.waitForSelector('[data-testid="bank-hub-tab-body"]', { timeout: 30000 });
  if (await page.locator('[data-testid="bank-hub-lines-open"]').count()) await page.click('[data-testid="bank-hub-lines-open"]');
  await page.click('[data-testid="bank-hub-tab-needs"]');
  await page.waitForSelector('[data-testid="bank-groups"]', { timeout: 40000 });
}
const rowOf = (page, words) => page.locator('[data-testid="bank-group"]', { hasText: words }).first();
/** open one group and read its two boxes as the person sees them */
async function openGroup(page, words) {
  await rowOf(page, words).locator('[data-testid="bank-group-open"]').click();
  await page.waitForSelector('[data-testid="bank-group-window"]', { timeout: 15000 });
  await page.waitForTimeout(600);
  const label = (testid) => page.locator('[data-testid="' + testid + '"] option:checked').first().innerText().catch(() => '');
  return { account: await page.inputValue('[data-testid="bank-group-account"]'), kind: await page.inputValue('[data-testid="bank-group-kind"]'), accountWords: flat(await label('bank-group-account')), kindWords: flat(await label('bank-group-kind')), row: flat(await rowOf(page, words).innerText()), window: flat(await page.locator('[data-testid="bank-group-window"]').innerText()) };
}
const acceptOff = (page) => page.locator('[data-testid="bank-group-accept"]').isDisabled();
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', '[data-testid="bank-stmts-toggle"], [data-testid="bank-add-file"]');
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    await addStatement(page);
    await stage(page, '1-board');
    const needsHash = await page.evaluate(() => location.hash);
    ok((await page.locator('[data-testid="bank-group"]').count()) >= 3, 'the board lists the three payees as groups: ' + flat(await page.locator('[data-testid="bank-groups"]').innerText()).slice(0, 300));

    /* group A: CAR WASH, answered by the person and accepted; the server posts it */
    const groupA = await openGroup(page, 'CAR WASH');
    console.log('  .. A opens: ' + JSON.stringify(groupA));
    await page.selectOption('[data-testid="bank-group-account"]', 'fuel');
    await page.waitForTimeout(400);
    await page.selectOption('[data-testid="bank-group-kind"]', 'taxable');
    await page.waitForTimeout(600);
    await stage(page, '2-a-answered');
    await page.click('[data-testid="bank-group-accept"]');
    await page.waitForSelector('[data-testid="bank-group-confirm"]', { timeout: 15000 });
    const confirm = flat(await page.locator('[data-testid="bank-group-confirm"]').innerText());
    ok(/4 to Motor vehicle expenses, A\$60\.00, tax A\$5\.44\./.test(confirm), 'the confirm says the engine\'s per-line tax: 4 x A$15.00, tax A$5.44 (saw: ' + confirm + ')');
    await stage(page, '3-a-confirm');
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).click();
    await page.waitForFunction(() => ![...document.querySelectorAll('[data-testid="bank-group"]')].some((row) => /CAR WASH/.test(row.textContent)), null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    await stage(page, '4-a-added');
    /* the post lands on the month's summary: the person goes back to the account's Needs you tab (the same page, nothing is loaded again) */
    if (!(await page.locator('[data-testid="bank-groups"]').count())) await page.evaluate((hash) => { location.hash = hash; }, needsHash);
    await page.waitForSelector('[data-testid="bank-groups"]', { timeout: 40000 });
    await page.waitForTimeout(800);

    /* group B: ACCOUNT KEEPING FEE, opened next */
    const groupB = await openGroup(page, 'ACCOUNT KEEPING FEE');
    console.log('  .. B opens: ' + JSON.stringify(groupB));
    await stage(page, '5-b-open');
    ok(groupB.account !== 'fuel', 'B does not open with A\'s account (Motor vehicle expenses); it shows: ' + (groupB.accountWords || '(nothing)'));
    ok(!(groupB.account === 'fuel' && groupB.kind === 'taxable'), 'A\'s two choices are not sitting in B\'s boxes with Accept one press away');
    ok(groupB.account === 'bank_account_fees' && groupB.kind === 'input_taxed', 'B opens with its own guess in the boxes: Bank account fees (input-taxed) + input-taxed (saw: ' + groupB.account + ' + ' + groupB.kind + ')');
    ok(/guess Bank account fees \(input-taxed\)/.test(groupB.row) && !/bank_charges|bank_account_fees/.test(groupB.row), 'the row says the guess in words, never a raw key: ' + groupB.row);
    ok(/3 to Bank account fees \(input-taxed\), A\$30\.00/.test(groupB.window) && !/tax A\$/.test(groupB.window), 'B\'s review line claims no tax: ' + groupB.window.slice(-220));
    await rowOf(page, 'ACCOUNT KEEPING FEE').locator('[data-testid="bank-group-open"]').click(); /* Close: B is left unanswered */
    await page.waitForTimeout(500);

    /* a group nobody guessed, and the tax kind following the account */
    const groupC = await openGroup(page, 'OFFICE SUPPLY');
    console.log('  .. C opens: ' + JSON.stringify(groupC));
    ok(groupC.account === '' && groupC.kind === '', 'a group with no guess opens with nothing chosen (saw: ' + (groupC.accountWords || '') + ' + ' + (groupC.kindWords || '') + ')');
    ok(/Nothing is chosen for you/.test(groupC.window), 'it says nothing is chosen, in the single line\'s words');
    ok((await acceptOff(page)) && /Choose the account first\./.test(groupC.window), 'Accept is off and says why');
    await stage(page, '6-c-open');
    await page.selectOption('[data-testid="bank-group-account"]', 'bank_account_fees');
    await page.waitForTimeout(600);
    const followed = await page.inputValue('[data-testid="bank-group-kind"]');
    ok(followed === 'input_taxed', 'choosing Bank account fees (input-taxed) sets the tax kind to input-taxed (saw: ' + (followed || '(nothing)') + ')');
    await stage(page, '7-c-follows');
    await page.selectOption('[data-testid="bank-group-kind"]', 'taxable');
    await page.waitForTimeout(400);
    ok((await page.inputValue('[data-testid="bank-group-kind"]')) === 'taxable', 'the person can still change the tax kind');
    /* R18: an answer chosen and not yet accepted asks before the side menu drops it; Stay keeps the group and its answer (closing the group below drops it, so nothing is asked after) */
    await page.locator('.nav-btn[data-view]:not(.active):not([aria-disabled="true"])').first().click();
    const asked = await page.waitForSelector('#cb_confirm', { timeout: 8000 }).then(() => page.evaluate(() => /Unsaved changes/.test(document.querySelector('#cb_confirm').innerText))).catch(() => false);
    ok(asked, 'leaving by the side menu with an answer chosen asks "Unsaved changes"');
    await stage(page, '8-c-leave-asked');
    if (asked) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    await page.waitForTimeout(500);
    ok((await page.locator('[data-testid="bank-group-window"]').count()) === 1 && (await page.inputValue('[data-testid="bank-group-kind"]')) === 'taxable', 'Stay keeps the group open with its answer');
    await rowOf(page, 'OFFICE SUPPLY').locator('[data-testid="bank-group-open"]').click();

    /* the other side: a group opened and left untouched goes by the side menu without a question */
    await openGroup(page, 'OFFICE SUPPLY');
    await page.locator('.nav-btn[data-view]:not(.active):not([aria-disabled="true"])').first().click();
    await page.waitForTimeout(1200);
    ok(!(await page.locator('#cb_confirm[open]').count()), 'an untouched group leaves by the side menu with no question');

    /* one line's own answer card (the preview's form): untouched it goes, an account chosen there asks */
    const aside = () => page.locator('.nav-btn[data-view]:not(.active):not([aria-disabled="true"])').first().click();
    const openLine = async () => {
      await page.evaluate((hash) => { location.hash = hash; }, needsHash);
      await page.waitForSelector('[data-testid="bank-groups"]', { timeout: 40000 });
      await page.evaluate(() => bgrToggle(bgrNeedKeys()[0]));
      await page.waitForSelector('[data-testid="bank-row-host"] select[data-act="acct"]', { timeout: 15000 });
    };
    await openLine();
    await aside();
    await page.waitForTimeout(1200);
    ok(!(await page.locator('#cb_confirm[open]').count()), 'an untouched line card leaves by the side menu with no question');
    await openLine();
    await page.selectOption('[data-testid="bank-row-host"] select[data-act="acct"]', { index: 1 });
    await aside();
    const lineAsked = await page.waitForSelector('#cb_confirm[open]', { timeout: 8000 }).then(() => true, () => false);
    ok(lineAsked, 'an account chosen in the line card asks before the side menu drops it');
    if (lineAsked) await page.click('#cb_confirm [data-testid="confirm-cancel"]');

    /* the books: what the SERVER posted for A, read back (mismatch, not recompute) */
    const tb = await apiGet('/api/books/trial-balance'), rows = (tb.body && tb.body.rows) || [];
    console.log('  .. trial balance (minor) ' + JSON.stringify(rows.map((row) => [row.code, row.name, row.dr_minor, row.cr_minor])));
    const motor = rows.find((row) => String(row.code) === '6080') || {};
    ok(motor.dr_minor === 5456, 'the server posted Motor vehicle expenses 5456 (60.00 less the per-line GST 5.44), got ' + motor.dr_minor);
    ok(rows.some((row) => row.dr_minor === 544), 'the server posted GST 544: the confirm\'s figure, not 545');
    ok(!rows.some((row) => String(row.code) === '6095' || String(row.code) === '6090'), 'nothing was posted for the bank fees by opening their group');
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    await stage(page, '9-stopped').catch(() => {});
    console.log('  .. page said: ' + flat(await page.locator('main, body').first().innerText().catch(() => '')).slice(0, 1500) + ' | threw ' + JSON.stringify((page.__threw || []).slice(0, 8)));
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown[0] : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
