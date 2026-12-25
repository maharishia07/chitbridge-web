/* bank-reverse-frees-line-live.cjs - a reversal frees its bank line, whichever screen it was pressed on (lane bankfix2-1224, 24 Dec 2026) on a REAL api (a SIT box's own api; shop from toolset/in-income-rig/seed.cjs, AU).
 * env: API (the box host), SHOP (json with token), OUT, CB_DEVICE_ID.
 * The faults, walked as a person on ONE page session (no reload between the steps, as the auditor walked it):
 *   1 a statement of three lines is added; CAR WASH (2 x A$15.00) is answered and added by the SERVER, OFFICE SUPPLY (A$44.00) is left
 *   2 All lines: every row offers its own action (Answer on a line that waits, Undo and the entry's number on a line in the books), never a bare word
 *   3 Day book: the first CAR WASH entry is reversed with a reason (the ONE reverse)
 *   4 Bank again: that line is no longer "Already in your books", it waits for an answer; Still to explain moved by A$15.00
 *   5 the second CAR WASH line is taken back with the row's own Undo (the same reverse, the same reason box) and reads the same way
 * HAND FIGURES  the statement closes at -74.00 (15 + 15 + 44 out). Books after the add: bank -30.00. After the first reversal -15.00, after the second 0.00.
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI: it needs a real api and a seeded shop). Shots 1366x768 into OUT. Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP (a json with token) is not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const MONTH = process.env.STMT_MONTH || '10'; /* a second run on the same shop takes another month (the same file is refused as already kept) */
const CSV = ['Date,Description,Debit,Credit,Balance', '01/' + MONTH + '/2026,CAR WASH,15.00,,-15.00', '06/' + MONTH + '/2026,OFFICE SUPPLY,44.00,,-59.00', '08/' + MONTH + '/2026,CAR WASH,15.00,,-74.00'].join('\n');
/** the api's own answers, read with the shop's token */
async function apiGet(route) {
  const res = await fetch(process.env.API + route, { headers: { authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' } });
  return { status: res.status, body: await res.json().catch(() => null) };
}
/** what is on screen now: the test ids in view, a picture */
async function stage(page, name) {
  const seen = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-testid]')].filter((one) => one.offsetParent !== null).map((one) => one.dataset.testid))].slice(0, 70).join(' '));
  console.log('  .. [' + name + '] ' + (await page.evaluate(() => location.hash)) + ' :: ' + seen);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
}
/** the statement goes in through the Add a statement page: the file, the account when it is asked, Keep it, then the account's own page on Needs you */
async function addStatement(page) {
  if (!(await page.locator('[data-testid="bank-add-file"]').count())) await page.click('[data-testid="bank-stmts-toggle"]');
  await page.waitForSelector('[data-testid="bank-add-file"]', { state: 'attached', timeout: 20000 });
  await page.setInputFiles('[data-testid="bank-add-file"]', { name: 'm' + MONTH + '.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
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
  await page.click('[data-testid="bank-add-keep"]');
  await page.waitForSelector('[data-testid="bank-add-guesses"]', { timeout: 30000 });
  await page.click('[data-testid="bank-add-guesses"]');
  await page.waitForSelector('[data-testid="bank-hub-tab-body"]', { timeout: 30000 });
  if (await page.locator('[data-testid="bank-hub-lines-open"]').count()) await page.click('[data-testid="bank-hub-lines-open"]');
  await page.click('[data-testid="bank-hub-tab-needs"]');
  await page.waitForSelector('[data-testid="bank-groups"]', { timeout: 40000 });
}
/** the CAR WASH group answered (Motor vehicle expenses, taxable) and added: the SERVER posts the two entries */
async function addCarWash(page) {
  await page.locator('[data-testid="bank-group"]', { hasText: 'CAR WASH' }).first().locator('[data-testid="bank-group-open"]').click();
  await page.waitForSelector('[data-testid="bank-group-window"]', { timeout: 15000 });
  await page.selectOption('[data-testid="bank-group-account"]', 'fuel');
  await page.waitForTimeout(400);
  await page.selectOption('[data-testid="bank-group-kind"]', 'taxable');
  await page.waitForTimeout(600);
  await page.click('[data-testid="bank-group-accept"]');
  await page.waitForSelector('[data-testid="bank-group-confirm"]', { timeout: 15000 });
  await page.getByRole('button', { name: 'Yes, add them', exact: true }).click();
  await page.waitForFunction(() => ![...document.querySelectorAll('[data-testid="bank-group"]')].some((row) => /CAR WASH/.test(row.textContent)), null, { timeout: 90000 });
  await page.waitForTimeout(2500);
}
/** the account's All lines tab, on the page as it is (no reload): the rows as { words, tier, actions } */
async function allLines(page, hubHash) {
  await page.evaluate((hash) => { if (location.hash !== hash) location.hash = hash; }, hubHash);
  await page.waitForSelector('[data-testid="bank-hub-tab-all"]', { timeout: 40000 });
  await page.click('[data-testid="bank-hub-tab-all"]');
  await page.waitForSelector('[data-testid^="bank-line-"]', { timeout: 40000 });
  await page.waitForTimeout(1200);
  return page.locator('[data-testid="bank-hub-tab-body"] .bht-row').evaluateAll((rows) => rows.map((row) => ({
    words: row.textContent.replace(/\s+/g, ' ').trim(), tier: (row.querySelector('[data-testid="bank-line-tier"]') || {}).textContent || '',
    actions: [...row.querySelectorAll('button, a')].filter((one) => one.offsetParent !== null).map((one) => one.dataset.testid || one.textContent.trim())
  })));
}
/** the bank account's balance in the books, minor units, from the trial balance (the SERVER's figure, read back) */
async function bankInBooks() {
  const tb = await apiGet('/api/books/trial-balance'), rows = (tb.body && tb.body.rows) || [];
  const bank = rows.find((row) => /bank/i.test(String(row.role || '')) || /^Business bank account/i.test(String(row.name || ''))) || {};
  return { dr: bank.dr_minor || 0, cr: bank.cr_minor || 0, name: bank.name || '(no bank row)' };
}
/** the month's summary on the page as it is (no reload): the words of Still to explain */
async function explainOf(page, monthHash) {
  await page.evaluate((hash) => { if (location.hash !== hash) location.hash = hash; }, monthHash);
  await page.waitForSelector('[data-testid="bank-summary-explain"]', { timeout: 40000 });
  await page.waitForTimeout(1200);
  return flat(await page.locator('[data-testid="bank-summary-explain"]').innerText());
}
/** the reason typed into the ONE reverse question and sent */
async function giveReason(page, reason) {
  await page.waitForSelector('[data-testid="en-reason"]', { timeout: 15000 });
  await page.fill('[data-testid="en-reason"]', reason);
  await page.getByRole('button', { name: 'Reverse', exact: true }).click();
  await page.waitForTimeout(4000);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', '[data-testid="bank-stmts-toggle"], [data-testid="bank-add-file"]');
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    /* 1 the statement, CAR WASH added by the server */
    await addStatement(page);
    await addCarWash(page);
    const monthHash = await page.evaluate(() => location.hash), hubHash = '#bank/acct/' + monthHash.split('/')[1] + '/all'; /* the add lands on the month's summary (#bank/<account>/<month>); All lines is a tab of the account's own page */
    const posted = await bankInBooks();
    console.log('  .. after the add the books hold ' + JSON.stringify(posted) + ' · hub ' + hubHash);

    /* 2 All lines: each row has its own action */
    const before = await allLines(page, hubHash);
    await stage(page, '1-all-lines-added');
    console.log('  .. all lines ' + JSON.stringify(before));
    const inBooks = before.filter((row) => /CAR WASH/.test(row.words)), waits = before.filter((row) => /OFFICE SUPPLY/.test(row.words));
    ok(inBooks.length === 2 && inBooks.every((row) => /Already in your books/.test(row.tier)), 'both CAR WASH lines read "Already in your books" after the add');
    ok(waits.length === 1 && waits[0].actions.includes('bank-line-answer'), 'All lines: the line that waits offers Answer (saw: ' + JSON.stringify(waits[0] && waits[0].actions) + ')');
    ok(inBooks.length === 2 && inBooks.every((row) => row.actions.includes('bank-line-undo') && /MJ\/\d{4}-\d\d\/\d+/.test(row.words)), 'All lines: a line in the books names its entry and offers Undo (saw: ' + JSON.stringify(inBooks.map((row) => [row.words, row.actions])) + ')');

    /* 3 Day book: the first CAR WASH entry reversed with a reason */
    ok(/A\$44\.00/.test(await explainOf(page, monthHash)), 'before any reversal Still to explain is A$44.00 (the one line nobody answered)');
    await page.evaluate(() => bkTab('daybook'));
    await page.waitForSelector('[data-testid^="db-entry-"]', { timeout: 30000 });
    const first = page.locator('[data-testid^="db-entry-"]', { hasText: '01 Oct' }).first();
    await first.click();
    await page.waitForSelector('[data-testid="db-reverse"]', { timeout: 15000 });
    await stage(page, '2-daybook-row-open');
    await page.locator('[data-testid="db-reverse"]').first().click();
    await giveReason(page, 'Posted to the wrong account');
    await stage(page, '4-daybook-reversed');
    const afterDaybook = await bankInBooks();
    ok(posted.cr - afterDaybook.cr + (afterDaybook.dr - posted.dr) === 1500, 'the server reversed one A$15.00 entry (bank in the books moved by 1500: ' + JSON.stringify(afterDaybook) + ')');

    /* 4 Bank again, the same page session: the line is free */
    await page.evaluate(() => bkTab('bank'));
    await page.waitForTimeout(3000);
    const explained = await explainOf(page, monthHash);
    await stage(page, '4b-summary-after-daybook-reverse');
    ok(/A\$59\.00/.test(explained), 'P1: Still to explain moved to A$59.00 (44.00 + the 15.00 line that is free again), saw: ' + explained);
    const kept = await page.evaluate(() => Object.keys(bkbRec().accepted || {}));
    ok(kept.length === 1 && !kept.some((key) => /^2026-\d\d-01\|/.test(key)), 'ONE LOGIC: the reversed line lost its accept, as after the row\'s own Undo (accepts kept: ' + JSON.stringify(kept) + ')');
    const freed = await allLines(page, hubHash);
    await stage(page, '5-all-lines-after-daybook-reverse');
    console.log('  .. all lines ' + JSON.stringify(freed));
    const wash = freed.filter((row) => /CAR WASH/.test(row.words));
    ok(wash.filter((row) => /Already in your books/.test(row.tier)).length === 1, 'P1: after the Day book reversal ONE CAR WASH line is still in the books, not two (saw tiers: ' + JSON.stringify(wash.map((row) => row.tier)) + ')');
    ok(wash.filter((row) => /Needs you|Sure|Likely/.test(row.tier)).length === 1, 'P1: the reversed line is back to be answered');

    /* 5 the row's own Undo on the second line: the same reverse */
    const undo = page.locator('[data-testid="bank-hub-tab-body"] .bht-row', { hasText: 'CAR WASH' }).locator('[data-testid="bank-line-undo"]').first();
    ok((await undo.count()) === 1, 'A15: the line still in the books offers Undo on its row');
    if (await undo.count()) {
      await undo.click();
      await giveReason(page, 'Not this account either');
      const afterUndo = await bankInBooks();
      ok(afterDaybook.cr - afterUndo.cr + (afterUndo.dr - afterDaybook.dr) === 1500, 'A15: the row Undo reversed the second A$15.00 entry on the server (' + JSON.stringify(afterUndo) + ')');
      const left = await explainOf(page, monthHash);
      ok(/A\$74\.00/.test(left), 'A15: Still to explain is the whole statement again, A$74.00, saw: ' + left);
      const last = await allLines(page, hubHash);
      await stage(page, '6-all-lines-after-row-undo');
      console.log('  .. all lines ' + JSON.stringify(last));
      ok(!last.some((row) => /Already in your books/.test(row.tier)), 'A15: no line reads "Already in your books" after both were taken back');
    }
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
