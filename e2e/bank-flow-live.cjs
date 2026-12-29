/* bank-flow-live.cjs - the Bank flow's frame (switch bankflow): list, one account, one month in four steps, statements by month. env as bank-window-live.cjs.
 * HAND  October: CAR WASH 3 x 15.00, PUMP HOUSE 2 x 44.00 = 5 lines, the bank ends at 133.00 overdrawn. November: MILK BAR 2 x 20.00, TYRE SHOP 2 x 30.00 = 4 lines, ends at 233.00 overdrawn. Nothing is posted: the books say 0.00.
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
const OCT = 'Date,Description,Debit,Credit,Balance\n01/10/2026,CAR WASH,15.00,,-15.00\n08/10/2026,CAR WASH,15.00,,-30.00\n12/10/2026,PUMP HOUSE,44.00,,-74.00\n15/10/2026,CAR WASH,15.00,,-89.00\n19/10/2026,PUMP HOUSE,44.00,,-133.00';
const NOV = 'Date,Description,Debit,Credit,Balance\n02/11/2026,MILK BAR,20.00,,-153.00\n09/11/2026,MILK BAR,20.00,,-173.00\n16/11/2026,TYRE SHOP,30.00,,-203.00\n23/11/2026,TYRE SHOP,30.00,,-233.00';
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
const text = async (page, testid) => flat(await page.locator(id(testid)).first().innerText().catch(() => ''));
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
  await page.click(id('bank-add-guesses'));
  await page.waitForTimeout(4000);
}
async function home(page) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.waitForTimeout(5000);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1138, height: 700 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-flow-home') + ', ' + id('bank-add-file'));
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow'));
    await page.reload();
    await page.waitForTimeout(6000);
    await add(page, OCT, 'oct.csv');
    await add(page, NOV, 'nov.csv');
    await home(page);
    await shot(page, '1-list');
    const row = flat(await page.locator('[data-testid^="bank-flow-row-"]').first().innerText());
    ok(/23 Nov 2026/.test(row) && /233\.00/.test(row) && /0\.00/.test(row), 'the list: bank 233.00 overdrawn on 23 Nov, books 0.00 (saw ' + row + ')');
    const total = {};
    for (const name of ['account', 'books', 'bank', 'todo']) total[name] = await text(page, 'bank-flow-total-' + name);
    ok(total.account === '1 account' && /0\.00/.test(total.books) && /233\.00/.test(total.bank) && /^9 to answer/.test(total.todo), 'the total row: 1 account, books 0.00, at the bank 233.00 overdrawn, 9 lines to answer (saw ' + JSON.stringify(total) + ')');
    const code = await page.locator('[data-testid^="bank-flow-diff-"]').first().innerText();
    ok(/233\.00/.test(code), 'the difference is the bank less the books on the bank\'s day: 233.00 (saw ' + code + ')');
    ok(await page.evaluate(() => CBBooksActing.opensOnBank('adviser') && CBBooksActing.opensOnBank('auditor')), 'with the switch on, an accountant\'s and an auditor\'s seat open a client on Bank');
    ok(await page.evaluate(() => { localStorage.setItem('cb_books_form', 'none'); const off = CBBooksActing.opensOnBank('adviser'); localStorage.setItem('cb_books_form', 'bankflow'); return !off; }), 'with the switch off, not'); /* off = a saved choice without it: no saved choice is the default, which has it */
    ok((await page.locator(id('bank-flow-add')).count()) === 1, 'one title button: Add a statement');

    await page.locator('[data-testid^="bank-flow-open-"]').first().click();
    await page.waitForSelector(id('bank-flow-account'), { timeout: 30000 });
    await page.waitForTimeout(3000);
    await shot(page, '2-account');
    const oct = await text(page, 'bank-flow-point-2026-10'), nov = await text(page, 'bank-flow-point-2026-11');
    ok(/133\.00/.test(oct) && /233\.00/.test(nov), 'the account: the bank ends October at 133.00 and November at 233.00 (saw ' + oct + ' | ' + nov + ')');

    await page.click(id('bank-flow-month-2026-10'));
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    await page.waitForTimeout(6000);
    await shot(page, '3-step2');
    let lines = (await page.locator(id('bank-flow-line')).allInnerTexts()).map(flat);
    ok(lines.length === 5 && lines.filter((one) => /CAR WASH/.test(one)).length === 3 && !lines.some((one) => /MILK BAR/.test(one)) && !(await page.locator(id('bank-group')).count()), 'October opens at step 2 as one table of its 5 lines, nothing listed twice (saw ' + lines.join(' ; ') + ')');
    await page.locator(id('bank-flow-answer')).first().click();
    await page.waitForTimeout(3000);
    await shot(page, '3b-card');
    ok((await page.locator(id('bank-row-open')).count()) === 1 && (await page.locator(id('bank-line-later')).count()) === 1, 'Answer opens the card under its line, with Ask me later in it');
    await page.click(id('bank-row-close'));
    await page.waitForTimeout(1000);
    for (const step of [['statements', '4-step1', 'bank-flow-files'], ['all', '5-step3', 'bank-flow-check'], ['months', '6-step4', 'bank-flow-sign']]) {
      await page.click(id('bank-flow-step-' + step[0]));
      await page.waitForTimeout(3000);
      await shot(page, step[1]);
      ok((await page.locator(id(step[2])).count()) === 1 && (await page.locator(id('bank-flow-steps')).count()) === 1, 'step ' + step[0] + ' draws under the four steps (saw ' + (await text(page, step[2])) + ')');
    }
    await home(page);
    await page.click(id('bank-flow-year'));
    await page.waitForSelector(id('bank-flow-year-page'), { timeout: 30000 });
    await page.waitForTimeout(1500);
    await shot(page, '7-year');
    const cells = await page.locator('[data-testid^="bank-flow-cell-"]').evaluateAll((list) => list.map((one) => one.dataset.testid.slice(-7) + '=' + one.querySelector('[aria-hidden]').innerText));
    ok(cells.indexOf('2026-10=5') >= 0 && cells.indexOf('2026-11=4') >= 0, 'statements by month: October 5, November 4 (saw ' + cells.join(' ') + ')');
    await page.click('[data-testid^="bank-flow-cell-"][data-testid$="-2026-11"]');
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    const asked = Date.now();
    await page.waitForSelector(id('bank-flow-line'), { timeout: 40000 }).catch(() => console.log('  .. no line after 40 s'));
    console.log('  .. November lines from the year cell after ' + (Date.now() - asked) + ' ms');
    await page.waitForTimeout(2000);
    lines = (await page.locator(id('bank-flow-line')).allInnerTexts()).map(flat);
    await shot(page, '8-from-year');
    ok(lines.length === 4 && lines.some((one) => /MILK BAR/.test(one)) && !lines.some((one) => /CAR WASH/.test(one)), 'the November cell opens November (saw ' + lines.join(' ; ') + ')');
    await page.goBack();
    await page.waitForTimeout(3000);
    ok((await page.locator(id('bank-flow-year-page')).count()) === 1, 'Back returns to the months');
    /* FIN-264: December, two lines the page can answer itself. HAND: fee 10.00 out, interest 2.00 in; after Accept the books say 8.00 overdrawn, the bank 241.00 overdrawn, difference 233.00 (October and November not added) */
    await home(page);
    await add(page, 'Date,Description,Debit,Credit,Balance\n01/12/2026,OPENING BALANCE 2026-12,,,-233.00\n01/12/2026,MONTHLY ACCOUNT FEE,10.00,,-243.00\n02/12/2026,CREDIT INTEREST,,2.00,-241.00', 'dec.csv');
    await home(page);
    await page.locator('[data-testid^="bank-flow-open-"]').first().click();
    await page.click(id('bank-flow-month-2026-12'));
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    await page.click(id('bank-flow-step-needs'));
    await page.waitForSelector(id('bank-flow-pick'), { timeout: 30000 });
    await page.waitForTimeout(3000);
    /* the auditor's Find: only what is shown is ticked, and a hidden tick is said */
    await page.fill(id('bank-flow-find'), 'account fee');
    await page.waitForTimeout(1000);
    await page.click(id('bank-flow-all'));
    const found = (await page.locator(id('bank-flow-line')).count()) + ' | ' + (await text(page, 'bank-flow-picked'));
    await page.fill(id('bank-flow-find'), 'interest');
    await page.waitForTimeout(1000);
    const other = await text(page, 'bank-flow-picked');
    await shot(page, '9b-find');
    ok(/^1 \| 1 of 2 selected$/.test(found) && /1 more selected, not shown/.test(other), 'Find leaves one line, Select all ticks it, and it stays counted when hidden (saw ' + found + ' | ' + other + ')');
    await page.fill(id('bank-flow-find'), '');
    await page.waitForTimeout(1000);
    await page.click(id('bank-flow-all'));
    const picked = await text(page, 'bank-flow-picked'), moneyIn = await text(page, 'bank-flow-in'), moneyOut = await text(page, 'bank-flow-out');
    await shot(page, '10-select-all');
    console.log('  .. December rows: ' + flat((await page.locator(id('bank-flow-line')).allInnerTexts()).join(' ; ')));
    ok(/^2 of 2/.test(picked) && /2\.00/.test(moneyIn) && /10\.00/.test(moneyOut), 'Select all takes both lines: money in 2.00, money out 10.00 (saw ' + [picked, moneyIn, moneyOut].join(' | ') + ')');
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(1500);
    ok(/^2 lines need an account/.test(await text(page, 'bank-flow-need')) && !(await page.getByRole('button', { name: 'Yes, add them', exact: true }).count()), 'Accept with no account asks for it and adds nothing');
    await shot(page, '10b-need-account');
    const fee = await page.locator(id('bank-flow-common-account') + ' option').evaluateAll((list) => (list.filter((one) => /input-taxed/i.test(one.textContent))[0] || {}).value || '');
    console.log('  .. accounts offered: ' + flat((await page.locator(id('bank-flow-common-account') + ' option').allInnerTexts()).join(' ; ')));
    await page.selectOption(id('bank-flow-common-account'), fee);
    if (!(await page.locator(id('bank-flow-common-tax_kind')).count() === 0) && !(await page.locator(id('bank-flow-common-tax_kind')).inputValue())) await page.locator(id('bank-flow-common-tax_kind')).selectOption({ index: 1 });
    await page.waitForTimeout(2000);
    await page.locator(id('bank-flow-line')).filter({ hasText: 'CREDIT INTEREST' }).locator(id('bank-flow-tick')).uncheck(); /* money in has no common pick: it is answered on its own card */
    console.log('  .. the steps: ' + (await page.locator('.bfl-step').evaluateAll((list) => list.map((one) => one.className + ' ' + getComputedStyle(one).backgroundColor).join(' | '))));
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(1500);
    /* books 0.00 and the statement opens overdrawn: the statement check asks before the first Add, nothing being carried */
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
    if (await confirm.count()) { await confirm.last().click(); await page.waitForTimeout(2500); }
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
    await page.waitForTimeout(9000);
    await shot(page, '11-accepted');
    await home(page);
    await shot(page, '12-read-again');
    const diff = flat((await page.locator('[data-testid^="bank-flow-diff-"]').allInnerTexts())[0]), books = flat((await page.locator('[data-testid^="bank-flow-books-"]').allInnerTexts())[0]);
    ok(/10\.00/.test(books) && /231\.00/.test(diff), 'read again after Accept of the fee: books 10.00 overdrawn, difference 231.00 (saw ' + books + ' | ' + diff + ')');

    /* the three choices above step 2: put off, found again, added, taken back, added again. HAND (December): bank 241.00 overdrawn; with the fee in the books they say 10.00 and the difference is 231.00; taken back they say 0.00 and it is 241.00 */
    const month = async (key) => {
      await home(page);
      await page.locator('[data-testid^="bank-flow-open-"]').first().click();
      await page.click(id('bank-flow-month-' + key));
      await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
      await page.click(id('bank-flow-step-needs'));
      await page.waitForSelector(id('bank-flow-pick'), { timeout: 30000 });
      await page.waitForTimeout(3000);
    };
    const choices = async () => (await page.locator(id('bank-flow-show') + ' option').allInnerTexts()).map(flat).join(' / ');
    const choose = async (value) => { await page.selectOption(id('bank-flow-show'), value); await page.waitForTimeout(1500); };
    const widths = async (name) => {
      for (const [width, height] of [[1366, 768], [1100, 700], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(OUT, name + '-' + width + '.png') });
      }
      await page.setViewportSize({ width: 1138, height: 700 });
    };
    const openCard = async (words) => { await page.locator(id('bank-flow-line')).filter({ hasText: words }).locator(id('bank-flow-answer') + ', ' + id('bank-flow-change')).click(); await page.waitForSelector(id('bank-line-later'), { timeout: 20000 }); };
    const standing = async () => { await home(page); return flat((await page.locator('[data-testid^="bank-flow-books-"]').allInnerTexts())[0]) + ' | ' + flat((await page.locator('[data-testid^="bank-flow-diff-"]').allInnerTexts())[0]); };
    await month('2026-12');
    ok(await choices() === 'To answer (1) / For later (0) / Answered (1)', 'after the Accept: one line to answer, none for later, one answered (saw ' + await choices() + ')');
    await openCard('CREDIT INTEREST');
    await page.click(id('bank-line-later'));
    await page.waitForTimeout(1500);
    ok(await choices() === 'To answer (0) / For later (1) / Answered (1)', 'Ask me later moves the line to For later (saw ' + await choices() + ')');
    await choose('later');
    await widths('19-for-later');
    ok((await page.locator(id('bank-flow-line')).filter({ hasText: 'CREDIT INTEREST' }).count()) === 1, 'For later lists the line put off');
    await openCard('CREDIT INTEREST');
    await page.click(id('bank-line-later'));
    await page.waitForTimeout(1500);
    await choose('answer');
    await widths('20-to-answer');
    ok(await choices() === 'To answer (1) / For later (0) / Answered (1)', 'put back, it is under To answer again (saw ' + await choices() + ')');
    await choose('answered');
    await widths('21-answered');
    const done = flat((await page.locator(id('bank-flow-done')).allInnerTexts()).join(' ; '));
    ok((await page.locator(id('bank-flow-done')).count()) === 1 && /01 Dec 2026/.test(done) && /MONTHLY ACCOUNT FEE/.test(done) && /10\.00/.test(done) && (await text(page, 'bank-flow-did')).length > 0 && (await page.locator(id('bank-line-undo')).count()) === 1, 'Answered: date, words, amount, what did it and Undo (saw ' + done + ')');
    await page.evaluate(() => { window.realSeat = window.bkReadOnlySeat; window.bkReadOnlySeat = () => true; window.bankStmtPaint(); });
    await page.waitForTimeout(800);
    ok((await page.locator(id('bank-flow-done')).count()) === 1 && (await page.locator(id('bank-line-undo')).count()) === 0, 'a person who only reads sees the line and no Undo');
    await page.evaluate(() => { window.bkReadOnlySeat = window.realSeat; window.bankStmtPaint(); });
    await page.waitForTimeout(800);
    /* a month with a difference cannot be signed for real here: the signed and the locked state are set in the page, and the page's own words and buttons are read */
    await page.evaluate(() => { window.realSigned = window.bflSigned; window.bflSigned = () => true; window.bankStmtPaint(); });
    await page.waitForTimeout(800);
    await shot(page, '21b-signed');
    ok((await page.locator(id('bank-line-undo')).count()) === 0 && /signed off\. Re-open the sign-off first/.test(await text(page, 'bank-flow-shut')) && (await page.locator(id('bank-flow-go-signoff')).count()) === 1, 'a signed month: no Undo, the words, and the way to step 4 (saw ' + (await text(page, 'bank-flow-shut')) + ')');
    await page.evaluate(() => { window.bflSigned = window.realSigned; window.realLock = window.CBBankLock.lockedOf; window.CBBankLock.lockedOf = () => ({ key: '2026-12' }); window.bankStmtPaint(); });
    await page.waitForTimeout(800);
    await shot(page, '21c-locked');
    ok((await page.locator(id('bank-line-undo')).count()) === 1 && /locked: a reversal is dated in the next open month/.test(await text(page, 'bank-flow-locked')), 'a locked month: Undo stays and says where the reversal goes (saw ' + (await text(page, 'bank-flow-locked')) + ')');
    await page.evaluate(() => { window.CBBankLock.lockedOf = window.realLock; window.bankStmtPaint(); });
    await page.waitForTimeout(800);
    await page.click(id('bank-line-undo'));
    await page.locator('[data-testid="en-reason"]').fill('added to the wrong account');
    await page.getByRole('button', { name: 'Reverse', exact: true }).last().click();
    await page.waitForTimeout(9000);
    ok(await choices() === 'To answer (2) / For later (0) / Answered (0)', 'after Undo, with no reload, the line is under To answer and Answered is one less (saw ' + await choices() + ')');
    await shot(page, '22-after-undo');
    const undone = await standing();
    ok(/^0\.00 \| .*241\.00/.test(undone), 'the books say 0.00 and the difference is 241.00 (saw ' + undone + ')');
    await month('2026-12');
    await page.click(id('bank-flow-all'));
    await page.locator(id('bank-flow-line')).filter({ hasText: 'CREDIT INTEREST' }).locator(id('bank-flow-tick')).uncheck();
    if (await page.locator(id('bank-flow-common-account')).count()) {
      await page.selectOption(id('bank-flow-common-account'), fee);
      if ((await page.locator(id('bank-flow-common-tax_kind')).count()) && !(await page.locator(id('bank-flow-common-tax_kind')).inputValue())) await page.locator(id('bank-flow-common-tax_kind')).selectOption({ index: 1 });
      await page.waitForTimeout(2000);
    }
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(1500);
    if (await confirm.count()) { await confirm.last().click(); await page.waitForTimeout(2500); }
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
    await page.waitForTimeout(9000);
    const added = await standing();
    ok(/10\.00/.test(added) && /231\.00/.test(added), 'added again once: books 10.00 overdrawn, difference 231.00, nothing twice (saw ' + added + ')');
    await month('2026-12');
    ok(await choices() === 'To answer (1) / For later (0) / Answered (1)', 'and one line answered (saw ' + await choices() + ')');
    await page.setViewportSize({ width: 390, height: 844 });
    await month('2026-10');
    await page.locator(id('bank-flow-line')).first().evaluate((row) => row.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(800);
    const whole = await page.locator(id('bank-flow-line')).evaluateAll((list) => list.filter((row) => { const box = row.getBoundingClientRect(); return box.top >= 0 && box.bottom <= window.innerHeight; }).length);
    await page.screenshot({ path: path.join(OUT, '23-five-lines-390.png') });
    ok(whole >= 5, 'at 390 five whole lines are in sight (saw ' + whole + ')');
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.waitForTimeout(800);
    const tall = await page.locator(id('bank-flow-line')).evaluateAll((list) => Math.max(...list.map((row) => Math.round(row.getBoundingClientRect().height))));
    await page.screenshot({ path: path.join(OUT, '24-rows-1100.png') });
    ok(tall <= 44, 'at 1100 a line is one line high (tallest ' + tall + ' px)');
    await page.setViewportSize({ width: 1138, height: 700 });

    /* one row of months, '1 bank account', a count never taken. Lines before the books start are NOT walked here (these shops' books start before every month the page shows): hand cases in bank-flow-rest.test.cjs */
    await home(page);
    await page.locator('[data-testid^="bank-flow-open-"]').first().click();
    await page.waitForSelector(id('bank-flow-account'), { timeout: 30000 });
    await page.waitForTimeout(3000);
    await shot(page, '13-account-one-row');
    ok((await page.locator('.bfl-points').count()) === 0, 'the account page has one row of month buttons');
    await page.setViewportSize({ width: 390, height: 800 });
    await home(page);
    await shot(page, '9-phone');
    ok((await text(page, 'bank-flow-total-account')) === '1 account', '1 account, not accounts');
    await page.evaluate(() => { BKST.data.files.forEach((file) => { file.open_lines = null; }); bankStmtPaint(); });
    await page.waitForTimeout(4000);
    await shot(page, '15-press-to-read');
    const todo = async () => flat(await page.locator('[data-testid^="bank-flow-todo-"]').first().innerText());
    ok(/Count the lines/.test(await todo()), 'a count never taken is a press, not "not known" (saw ' + (await todo()) + ')');
    await page.locator('[data-testid^="bank-flow-answer-"]').first().click();
    await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
    await page.waitForTimeout(8000);
    await shot(page, '16-pressed');
    const pressed = await text(page, 'bank-flow-month');
    ok(/October 2026/.test(pressed) && (await page.locator(id('bank-flow-line')).count()) > 0, 'the press reads the oldest month not signed off, on step 2 with its lines (saw ' + pressed.slice(0, 120) + ')');
    /* the months beside, and the menu's Bank from inside a month */
    await page.setViewportSize({ width: 1138, height: 700 });
    await page.click(id('bank-flow-after'));
    await page.waitForTimeout(6000);
    const later = await text(page, 'bank-flow-month');
    await shot(page, '17-month-after');
    await page.click(id('bank-flow-before'));
    await page.waitForTimeout(6000);
    const again = await text(page, 'bank-flow-month');
    ok(/November 2026/.test(later) && /October 2026/.test(again), 'the month page steps to the month after and before (saw ' + later.slice(0, 40) + ' | ' + again.slice(0, 40) + ')');
    await page.evaluate(() => window.bankPaint()); /* a late answer of the read must not paint the old statement screen over the month page */
    await page.waitForTimeout(2000);
    ok((await page.locator(id('bank-flow-month')).count()) === 1 && /#bank\/acct\//.test(page.url()), 'a late paint leaves the month page where it is (saw ' + page.url().split('accounts.html')[1] + ')');
    await page.click('#nav .nav-btn[data-view="bank"]');
    await page.waitForTimeout(5000);
    await shot(page, '18-menu-bank');
    ok((await page.locator(id('bank-flow-home')).count()) === 1 && !(await page.locator(id('bank-flow-month')).count()) && /#bank$/.test(page.url()), 'the menu entry Bank opens the Bank home from a month (saw ' + page.url().split('accounts.html')[1] + ')');
    await page.setViewportSize({ width: 390, height: 800 });
    await home(page);
    const counted = flat(await page.locator('[data-testid^="bank-flow-todo-"]').first().innerText());
    ok(/^\d+ lines? to answer/.test(counted), 'read once, the count stays on the start page (saw ' + counted + ')');
    await shot(page, '9-phone');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no sideways scroll of the page at 390');
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    await shot(page, '99-stopped').catch(() => {});
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown.join(' | ') : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
