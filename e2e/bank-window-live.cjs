/* bank-window-live.cjs - the bank's lines answered in the large ledger window (switch bankwin) on a REAL api (a SIT box's own; shop from toolset/in-income-rig/seed.cjs, AU). env: API, SHOP (json with token), OUT, CB_DEVICE_ID.
 * HAND FIGURES (statement below; GST is one eleventh of each taxable line, worked per line)
 *   CAR WASH      4 x A$15.00. One unticked: 3 are added, A$45.00, GST 3 x 1.36 = 4.08, Motor vehicle expenses 40.92.
 *   PUMP HOUSE    A$61.60 twice on 11 Oct (held: same day, same amount) and A$44.00. Accept adds the 44.00 only (GST 4.00, motor 40.00); Authorise adds the two held (GST 11.20, motor 112.00).
 *   Books after:  6080 = 40.92 + 40.00 + 112.00 = 192.92 (19292) · GST 4.08 + 4.00 + 11.20 = 19.28 (1928) · one CAR WASH line still waits.
 * CALLED BY a SIT box through toolset/in-income-rig/run.sh (not CI). Never production: lib/live-harbour.cjs refuses it.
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
const ROWS = [['01', 'CAR WASH', '15.00', '-15.00'], ['05', 'ACCOUNT KEEPING FEE', '10.00', '-25.00'], ['08', 'CAR WASH', '15.00', '-40.00'], ['11', 'PUMP HOUSE', '61.60', '-101.60'], ['11', 'PUMP HOUSE', '61.60', '-163.20'],
  ['12', 'ACCOUNT KEEPING FEE', '10.00', '-173.20'], ['15', 'CAR WASH', '15.00', '-188.20'], ['18', 'PUMP HOUSE', '44.00', '-232.20'], ['19', 'ACCOUNT KEEPING FEE', '10.00', '-242.20'], ['22', 'CAR WASH', '15.00', '-257.20'],
  ['23', 'BIG SUPPLIES', '110.00', '-367.20'], ['24', 'BIG SUPPLIES', '22.00', '-389.20'], ['25', 'BIG SUPPLIES', '33.00', '-422.20']]; /* over A$82.50 asks for a tax invoice; the filter and the box are walked on these three */
const CSV = ['Date,Description,Debit,Credit,Balance'].concat(ROWS.map((row) => row[0] + '/10/2026,' + row[1] + ',' + row[2] + ',,' + row[3])).join('\n');
const WIN = '#lw_sheet';
const id = (testid) => '[data-testid="' + testid + '"]';
async function apiGet(route) {
  const res = await fetch(process.env.API + route, { headers: { authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' } });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
/** the books as the server has them: the trial balance, and each Day book entry's words and debit total */
async function books(tag) {
  const tb = await apiGet('/api/books/trial-balance'), day = await apiGet('/api/books/daybook?limit=100&from=2026-10-01&to=2026-10-31');
  const rows = ((tb.body && tb.body.rows) || []).map((row) => [String(row.code), row.dr_minor, row.cr_minor]);
  const entries = ((day.body && day.body.entries) || []).map((entry) => ({ words: (JSON.stringify(entry).match(/CAR WASH|PUMP HOUSE|ACCOUNT KEEPING FEE/) || ['other'])[0], minor: (entry.lines || []).reduce((sum, line) => sum + (Number(line.dr_minor) || 0), 0) }));
  console.log('  .. ' + tag + ' trial balance ' + JSON.stringify(rows) + ' | day book ' + JSON.stringify(entries.map((e) => e.words + ' ' + e.minor)) + (day.status === 200 ? '' : ' (day book answered ' + day.status + ')'));
  return { rows, entries, status: day.status, count: (words, minor) => entries.filter((e) => e.words === words && e.minor === minor).length };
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
const rowOf = (page, words) => page.locator(id('bank-group'), { hasText: words }).first();
async function openWindow(page, words) {
  await rowOf(page, words).click();
  await page.waitForSelector(WIN + ' ' + id('bank-group-line'), { timeout: 20000 });
  await page.waitForTimeout(900);
}
/** what the window shows: the ticks, the foot's sentence, the buttons */
const seen = (page) => page.evaluate(() => {
  const win = document.querySelector('#lw_sheet');
  const all = (testid) => [...win.querySelectorAll('[data-testid="' + testid + '"]')];
  return {
    ticks: all('bank-group-line').map((box) => box.checked), rows: all('bank-group-row').map((row) => row.innerText.replace(/\s+/g, ' ').trim()),
    sum: (all('bank-group-summary')[0] || {}).innerText || '', accept: (all('bank-group-accept')[0] || {}).innerText || '', authorise: (all('bank-window-authorise')[0] || {}).innerText || '',
    chart: !!win.querySelector('[data-cbctl]'), sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
async function answer(page) {
  await page.selectOption(id('bank-group-account'), 'fuel');
  await page.waitForTimeout(600);
  if (await page.locator(id('bank-group-kind')).count()) await page.selectOption(id('bank-group-kind'), 'taxable');
  await page.waitForTimeout(600);
}
async function yes(page, words) {
  await page.waitForSelector(id('bank-group-confirm'), { timeout: 20000 });
  const said = flat(await page.locator(id('bank-group-confirm')).innerText());
  await page.getByRole('button', { name: words, exact: true }).click();
  await page.waitForTimeout(6000);
  return said;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-stmts-toggle') + ', ' + id('bank-add-file'));
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankwin'));
    await page.reload();
    await page.waitForSelector(id('bank-stmts-toggle') + ', ' + id('bank-add-file'), { timeout: 40000 });
    await addStatement(page);
    await shot(page, '1-list');
    ok((await page.locator(id('bank-group') + ' button').count()) === 0 && (await page.locator(id('bank-group-open')).count()) === 0, 'no button inside a row');
    ok((await page.locator(id('bank-line-answer')).count()) === 0 && /13 lines/.test(flat(await page.locator(id('bank-window-one')).innerText())), 'no single line and no row button under the list; One by one says 13 lines');
    await page.click(id('bank-window-one'));
    await page.waitForTimeout(1200);
    ok((await page.locator(id('bank-line-answer')).count()) === 13, 'One by one shows all thirteen lines as before');
    await shot(page, '1b-one-by-one');
    await page.click(id('bank-window-one'));
    await page.waitForTimeout(800);
    ok((await page.locator(id('bank-line-answer')).count()) === 0, 'back to the list');

    const before = await books('before');
    ok(before.status === 200 && before.entries.length === 0, 'before: the books hold nothing');
    const needsHash = await page.evaluate(() => location.hash);
    await openWindow(page, 'CAR WASH');
    let now = await seen(page);
    await shot(page, '2-window');
    ok(now.ticks.length === 4 && now.ticks.every(Boolean) && now.chart, 'CAR WASH: four lines, all ticked, the chart above (saw ' + JSON.stringify(now.ticks) + ', chart ' + now.chart + ')');
    await page.locator(WIN + ' ' + id('bank-group-line')).first().click();
    await page.waitForTimeout(500);
    await answer(page);
    now = await seen(page);
    await shot(page, '3-one-unticked');
    ok(/3 of 4 picked/.test(now.sum) && /45\.00/.test(now.sum) && /Accept 3/.test(now.accept), 'one unticked: 3 of 4, 45.00 (saw ' + now.sum + ' | ' + now.accept + ')');
    await page.locator(id('bank-group-accept')).dblclick();
    await page.waitForSelector(id('bank-group-confirm'), { timeout: 20000 });
    await page.waitForTimeout(1500);
    ok((await page.locator(id('bank-group-confirm')).count()) === 1, 'Accept pressed twice asks once');
    let said = flat(await page.locator(id('bank-group-confirm')).innerText());
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).dblclick();
    await page.waitForTimeout(7000);
    ok(/3 to Motor vehicle expenses, A\$45\.00, GST A\$4\.08\./.test(said),'the confirm says 3 lines, 45.00, tax 4.08 (saw: ' + said + ')');
    const first = await books('after the first Accept');
    ok(first.entries.length === 3 && first.count('CAR WASH', 1500) === 3, 'Day book: three CAR WASH entries of 15.00, none twice');
    now = await seen(page);
    await shot(page, '4-after');
    const done = flat(await page.locator(id('bank-group-progress')).innerText().catch(() => ''));
    ok(/3 payments added\./.test(done), 'the window says what was done: 3 payments added (saw: ' + done + ')');
    ok(now.ticks.length === 1, 'the one line not ticked still waits (saw ' + now.ticks.length + ')');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    ok((await page.locator(WIN).count()) === 0, 'Esc shuts the window');

    await openWindow(page, 'PUMP HOUSE');
    await answer(page);
    now = await seen(page);
    await shot(page, '5-held');
    ok(now.ticks.filter(Boolean).length === 1 && now.ticks.length === 3 && /Accept 1/.test(now.accept) && !now.authorise, 'the two held lines are not ticked; Accept 1 (saw ' + JSON.stringify(now.ticks) + ' | ' + now.accept + ')');
    ok(now.rows.filter((row) => /Please look/.test(row)).length === 2, 'both held lines say Please look');
    await page.click(id('bank-group-accept'));
    said = await yes(page, 'Yes, add them');
    ok(/1 to Motor vehicle expenses, A\$44\.00, GST A\$4\.00\./.test(said),'the confirm has the one plain line only (saw: ' + said + ')');
    for (let at = 0; at < 2; at++) await page.locator(WIN + ' ' + id('bank-group-line')).nth(at).click();
    await page.waitForTimeout(600);
    await answer(page);
    now = await seen(page);
    ok(/Authorise and add 2/.test(now.authorise) && /Accept 0/.test(now.accept), 'ticked by hand: Authorise and add 2, nothing for Accept (saw ' + now.authorise + ' | ' + now.accept + ')');
    await shot(page, '6-authorise');
    await page.click(id('bank-window-authorise'));
    await page.waitForSelector(id('bank-group-confirm'), { timeout: 20000 });
    said = flat(await page.locator(id('bank-group-confirm')).innerText());
    ok(/123\.20/.test(said) && /GST A\$11\.20/.test(said),'the question names the two held lines: 123.20, tax 11.20 (saw: ' + said + ')');
    await page.getByRole('button', { name: 'Yes, authorise and add', exact: true }).click();
    await page.waitForTimeout(150);
    await page.reload(); /* in the middle of the run */
    await page.waitForTimeout(9000);
    await page.evaluate((hash) => { location.hash = hash; }, needsHash);
    await page.waitForSelector(id('bank-groups') + ', ' + id('bank-hub-tab-needs'), { timeout: 40000 });
    await page.waitForTimeout(2000);
    await books('after the reload');
    await shot(page, '7-reloaded');
    if (await rowOf(page, 'PUMP HOUSE').count()) {
      await openWindow(page, 'PUMP HOUSE');
      for (const box of await page.locator(WIN + ' ' + id('bank-group-line')).all()) if (!(await box.isChecked())) await box.click();
      await answer(page);
      const held = (await page.locator(id('bank-window-authorise')).count()) > 0;
      await page.click(id(held ? 'bank-window-authorise' : 'bank-group-accept'));
      said = await yes(page, held ? 'Yes, authorise and add' : 'Yes, add them');
      console.log('  .. taken up again after the reload: ' + said);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
    }
    const last = await books('at the end');
    ok(last.entries.length === 6 && last.count('PUMP HOUSE', 4400) === 1 && last.count('PUMP HOUSE', 6160) === 2, 'Day book: 44.00 once, 61.60 twice (its two lines), six entries in all, nothing twice');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(800);
    await shot(page, '8-phone-list');
    await openWindow(page, 'ACCOUNT KEEPING FEE');
    await shot(page, '9-phone-window');
    ok(!(await seen(page)).sideways, 'no sideways scroll at phone width');

    const tb = await apiGet('/api/books/trial-balance'), rows = (tb.body && tb.body.rows) || [];
    console.log('  .. trial balance (minor) ' + JSON.stringify(rows.map((row) => [row.code, row.dr_minor, row.cr_minor])));
    const motor = rows.find((row) => String(row.code) === '6080') || {};
    ok(motor.dr_minor === 19292, 'the server posted Motor vehicle expenses 19292, got ' + motor.dr_minor);
    ok(rows.some((row) => row.dr_minor === 1928), 'the server posted GST 1928');
    ok(!rows.some((row) => String(row.code) === '6095' || String(row.code) === '6090'), 'nothing posted to the fees by opening their window');

    /* a line a filter hides is not posted; the tax invoice box. HAND: At least 30 hides 22.00. Without the box only 33.00 goes (GST 3.00, motor 30.00); with it 110.00 (GST 10.00, motor 100.00) */
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(800);
    await openWindow(page, 'BIG SUPPLIES');
    await page.locator(WIN).getByRole('button', { name: /Filters/ }).click();
    await page.fill(id('ledger-window-over'), '30');
    await page.locator(id('ledger-window-over')).press('Enter');
    await page.waitForTimeout(900);
    await answer(page);
    let big = await seen(page);
    await shot(page, '10-filtered');
    ok(big.ticks.length === 2 && /Accept 2/.test(big.accept) && /143\.00/.test(big.sum), 'At least 30: two lines shown and picked, 143.00 (saw ' + big.sum + ' | ' + big.accept + ')');
    ok((await page.locator(id('bank-window-invoice')).count()) === 1, 'the tax invoice box is asked for the 110.00 line');
    await page.click(id('bank-group-accept'));
    let asked = await yes(page, 'Yes, add them');
    const without = await books('without the invoice');
    ok(without.count('other', 3300) === 1 || without.entries.some((e) => e.minor === 3300), 'without the box only the 33.00 line is added (question: ' + asked + ')');
    ok(!without.entries.some((e) => e.minor === 11000 || e.minor === 2200), 'the 110.00 waits and the hidden 22.00 is not added');
    big = await seen(page);
    await shot(page, '11-invoice-waits');
    if ((await page.locator(id('bank-group-kind')).count()) || (await page.locator(id('bank-group-account')).count())) await answer(page);
    await page.locator(id('bank-window-invoice')).check();
    await page.waitForTimeout(600);
    await page.click(id('bank-group-accept'));
    asked = await yes(page, 'Yes, add them');
    ok(/A\$110\.00, GST A\$10\.00/.test(asked), 'with the box the 110.00 line carries GST 10.00 (saw: ' + asked + ')');
    const full = await books('with the invoice');
    ok(!full.entries.some((e) => e.minor === 2200) && full.entries.length === 8, 'eight entries, the hidden 22.00 never posted');
    ok((full.rows.find((r) => r[0] === '6080') || [])[1] === 32292 && (full.rows.find((r) => r[0] === '2210') || [])[1] === 3228, '6080 = 322.92, GST 32.28');
    await page.evaluate(() => document.addEventListener('keydown', (event) => event.key === 'Escape' && setTimeout(() => { window.__esc = { prevented: event.defaultPrevented, target: event.target.tagName + ' ' + (event.target.dataset.testid || event.target.id), dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id) }; }), true));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    if (await page.locator(WIN).count()) {
      console.log('  .. the Escape: ' + JSON.stringify(await page.evaluate(() => window.__esc || null)));
      console.log('  .. still open after Esc: ' + JSON.stringify(await page.evaluate(() => ({ dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id), popup: String(window.CBTopRow && window.CBTopRow.openKey(document.getElementById('lw_sheet'))), focus: document.activeElement && (document.activeElement.tagName + ' ' + (document.activeElement.dataset.testid || document.activeElement.id)), moved: typeof bgbMoved === 'function' && bgbMoved(), posting: typeof bgbPosting === 'function' && !!bgbPosting() }))));
      await shot(page, '11b-still-open');
      await page.click(id('ledger-window-close'));
      await page.waitForTimeout(800);
      ok(false, 'Esc shuts the window after a filter and two Accepts');
      ok((await page.locator(WIN).count()) === 0, 'Close shuts it');
    }

    /* Ask me later: the fee lines leave the list and the window; nothing is posted */
    await openWindow(page, 'ACCOUNT KEEPING FEE');
    await page.selectOption(id('bank-group-account'), 'later');
    await page.waitForTimeout(500);
    await page.click(id('bank-window-later'));
    await page.waitForTimeout(1500);
    big = await seen(page);
    await shot(page, '12-later');
    ok(big.ticks.length === 0, 'set aside: the window has no line left to tick (saw ' + big.ticks.length + ')');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    ok((await rowOf(page, 'ACCOUNT KEEPING FEE').count()) === 0 && (await books('after Ask me later')).entries.length === 8, 'the group is off the list and nothing was posted');
    await page.getByRole('button', { name: 'Week', exact: true }).click();
    await page.waitForTimeout(900);
    await shot(page, '13-week');
    await page.locator(id('bank-group')).first().click();
    await page.waitForTimeout(2000);
    await shot(page, '14-week-window');
    ok((await page.locator(WIN + ' ' + id('bank-group-line')).count()) > 0, 'a row of the Week view opens the same window with its lines');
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
