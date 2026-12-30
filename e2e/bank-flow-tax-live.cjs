/* bank-flow-tax-live.cjs - step 2's tax questions, on a SIT box. env: SHOP, API, OUT; CASE = registered (default) | unregistered (the shop's registration is set to no first).
 * HAND  five fuel lines 64.20, 72.35, 55.95, 118.50, 131.00 = 442.00. Registered, taxable, tick empty: GST 5.84 + 6.58 + 5.09 = 17.51 claimed, 10.77 + 11.91 = 22.68 waits.
 *       Not registered: the kind is picked too (the engine asks it), 442.00 is cost, no GST claimed or waiting. Both: then one line 55.00 answered by a saved rule; books 497.00.
 * CALLED BY a SIT box (not CI). CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP is not set: this runs on a SIT box'); process.exit(0); }
const HELD = /-held$/.test(process.env.CASE || ''), PHONE = /-phone$/.test(process.env.CASE || ''), OUT = process.env.OUT || 'e2e/shots', CASE = String(process.env.CASE || 'registered').replace('-phone', '').replace('-held', ''), shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const text = async (page, testid) => flat(await page.locator(id(testid)).first().innerText().catch(() => ''));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, CASE + (PHONE ? '-phone' : '') + '-' + name + '.png') });
/* what a person sees: lines wholly between the page's heading and the bar */
const inSight = (page) => page.evaluate(() => { const bar = document.querySelector('.bfl-bar').getBoundingClientRect(), rows = [...document.querySelectorAll('[data-testid="bank-flow-line"]')].map((row) => row.getBoundingClientRect()); return { lines: rows.filter((box) => box.top >= 56 && box.bottom <= bar.top).length, bar: Math.round(bar.height) }; });
/* Answer on the third line: the card is in view, its line on top */
async function card(page) {
  const press = page.locator(id('bank-flow-answer')).nth(2);
  await press.click();
  await page.waitForTimeout(1500);
  const top = await page.evaluate(() => { const open = document.querySelector('.bfl-lines .bfl-card-row'); return open ? [Math.round(open.closest('.cbl-next').previousElementSibling.getBoundingClientRect().top),Math.round(open.getBoundingClientRect().top)] : []; });
  await shot(page, '0-card');
  const bare = await page.evaluate(() => { const open = document.querySelector('.bfl-lines .bfl-card-row'), row = open && open.closest('.cbl-next').previousElementSibling,words = row && row.children[2].getBoundingClientRect(); return !!words && row.contains(document.elementFromPoint(words.left + 2, words.top + words.height / 2)); });
  ok(bare, 'the line\'s own words are not hidden under the heading');
  ok(top.length === 2 && top[0] >= 56 && top[0] < 260 &&top[1] < page.viewportSize().height - 200, 'Answer brings the card into view, its line on top (line, card at ' + top.join(', ') + ')');
  await page.locator(id('bank-flow-answer')).nth(2).click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelector('[data-testid="bank-flow-line"]').scrollIntoView({ block: 'start' }); });
  await page.waitForTimeout(500);
}
const CSV = 'Date,Description,Debit,Credit,Balance\n01/12/2026,FUEL DEPOT,64.20,,-64.20\n03/12/2026,FUEL DEPOT,72.35,,-136.55\n05/12/2026,FUEL DEPOT,55.95,,-192.50\n07/12/2026,FUEL DEPOT,118.50,,-311.00\n09/12/2026,FUEL DEPOT,131.00,,-442.00';

/* the page's own sentence of the two balances */
const money = async (page) => (flat(await page.locator('#content').innerText()).match(/Statement A\$.{0,110}/) || [''])[0].split(' Find ')[0];
/* add a statement and open December's lines that need an answer */
async function statement(page, name, csv) {
  await page.evaluate(() => { location.hash = '#bank'; window.bankAddOpen(); });
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(csv) });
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
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.locator('[data-testid^="bank-flow-open-"]').first().click();
  await page.click(id('bank-flow-month-2026-12'));
  await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
  await page.click(id('bank-flow-step-needs'));
  await page.waitForSelector(id('bank-flow-pick'), { timeout: 30000 });
  await page.waitForTimeout(3000);
}
/* one line answered by a rule saved here: 55.00 more, books 497.00 */
async function ruleLine(page) {
  /* the rule is the one the books kept when the five were added (the api here takes no written rule): a new line of the same payee comes answered */
  await statement(page, 'more.csv', 'Date,Description,Debit,Credit,Balance\n15/12/2026,FUEL DEPOT,55.00,,-497.00');
  const said = flat(await page.locator(id('bank-flow-line')).first().innerText());
  console.log('  .. the new line: ' + said);
  ok(/Motor vehicle/.test(said) && !/say the tax kind/.test(said), 'the saved answer fills the new line');
  if (!/1 of 1 selected/.test(await text(page, 'bank-flow-bar'))) await page.click(id('bank-flow-all'));
  await page.waitForTimeout(1500);
  await shot(page, '6-rule');
  console.log('  .. rule bar: ' + (await text(page, 'bank-flow-bar')));
  await page.click(id('bank-flow-accept'));
  await page.waitForTimeout(2000);
  const sure = page.getByRole('button', { name: 'Confirm', exact: true });
  if (await sure.count()) { await sure.last().click(); await page.waitForTimeout(2500); }
  await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
  await page.waitForTimeout(12000);
  const after = await money(page);
  console.log('  .. rule after: ' + after);
  ok(/books A\$497\.00 overdrawn/i.test(after) && !/ more| less/.test(after), 'the rule line is in the books: books 497.00 overdrawn, no difference left');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (CASE === 'unregistered') {
    const res = await fetch(process.env.API + '/api/governance/country-setup', { method: 'PUT', headers: { authorization: 'Bearer ' + shop.token, 'content-type': 'application/json', 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' }, body: JSON.stringify({ country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: 'Australia/Sydney', tax: { registered: false }, confirm_deregister: true, particulars: {}, source: { country: 'rig', currency: 'rig', fy_start_month: 'rig', tax: 'typed' } }) });
    ok(res.status === 200, 'the shop is set to not registered (saw ' + res.status + ' ' + (await res.text()).slice(0, 200) + ')');
  }
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, PHONE ? { width: 390, height: 844 } : { width: 1366, height: 700 },shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-stmts-toggle') + ', ' + id('bank-add-file') + ', ' + id('bank-flow-home'));
  const thrown = [], sent = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  page.on('request', (request) => { if (request.method() === 'POST' && /\/api\/books\/events/.test(request.url())) sent.push(request.postData() || ''); });
  page.on('response', async (response) => { if (/\/api\/books\/events/.test(response.url())) console.log('  .. ' + response.status() + ' ' + (await response.text().catch(() => '')).slice(0, 200)); });
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'head,bankflow')); /* as shown: the written rules come with 'head' */
    await page.reload();
    await page.waitForTimeout(6000);
    await page.evaluate(() => { location.hash = '#bank'; window.bankAddOpen(); });
    await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
    await statement(page, 'fuel.csv', CSV);
    await page.click(id('bank-flow-all'));
    await page.waitForTimeout(1000);
    await card(page);
    console.log('  .. in sight, bar shut: ' + JSON.stringify(await inSight(page)));
    if (PHONE) ok(await page.evaluate(() => new Set([...document.querySelectorAll('.bfl-foot > *')].map((one) => Math.round((one.getBoundingClientRect().top + one.getBoundingClientRect().bottom) / 40))).size <= 2 && document.querySelector('.bfl-foot').getBoundingClientRect().height <= 90), 'the phone\'s bar is two rows');
    await shot(page, '1-shut');
    /* an amount alone does not say in or out: every money value on a phone line has its name seen beside it */
    if (PHONE) {
      const money = await page.evaluate(() => {
        const cells = [...document.querySelectorAll('.bfl-lines .cbl-row .cbl-cell:nth-child(4), .bfl-lines .cbl-row .cbl-cell:nth-child(5)')].filter((cell) => cell.textContent.trim());
        const bare = cells.filter((cell) => { const way = cell.querySelector('.cbl-way'); return !way || getComputedStyle(way).display === 'none' || getComputedStyle(way).visibility === 'hidden' || !/^(in|out)$/.test(way.textContent.trim()) || way.getBoundingClientRect().width === 0 || cell.getBoundingClientRect().width === 0; });
        return { cells: cells.length, bare: bare.length };
      });
      ok(money.cells > 0 && money.bare === 0, 'the phone says in or out beside every amount (' + money.bare + ' bare of ' + money.cells + ')');
    }
    if (PHONE) { await page.click(id('bank-flow-common-press')); await page.waitForTimeout(800); }
    const account =await page.locator(id('bank-flow-common-account') + ' option').evaluateAll((list) => (list.filter((one) => /fuel|motor|vehicle|sundry/i.test(one.textContent))[0] || {}).value || '');
    console.log('  .. account picked: ' + account);
    await page.selectOption(id('bank-flow-common-account'), account);
    await page.waitForTimeout(2000);
    const kind = page.locator(id('bank-flow-common-tax_kind'));
    await shot(page, '1-kind');
    ok((await kind.count()) === 1, 'the GST kind is offered beside the account');
    if (!(await kind.inputValue())) ok(/Choose the GST kind/.test(await text(page, 'bank-flow-need')), 'a missing kind is called by its name (saw ' + (await text(page, 'bank-flow-need')) + ')');
    await kind.selectOption(await kind.locator('option').evaluateAll((list) => (list.filter((one) => /^taxable/i.test(one.textContent.trim()))[0] || {}).value || ''));
    await page.waitForTimeout(2000);
    console.log('  .. before: ' + (await money(page)));
    if (PHONE) {
      if (await page.locator(id('bank-flow-common-press')).count()) await page.click(id('bank-flow-common-press')); /* gone once every ticked line has its account */
      await page.waitForTimeout(800);
      const seen = await inSight(page);
      ok(seen.lines >= 3, 'at least three lines stay in sight on the phone (' + JSON.stringify(seen) + ')');
    }
    if (HELD) { await page.click(id('bank-flow-invoice')); await page.waitForTimeout(1500); }
    await shot(page, '2-bar');
    console.log('  .. bar: ' + (await text(page, 'bank-flow-bar')));
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(2000);
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
    if (await confirm.count()) { await confirm.last().click(); await page.waitForTimeout(2500); }
    await shot(page, '3-asks');
    const asks = flat(await page.locator('body').innerText()); /* the question has no dialog role; its sentences are nowhere else on the page */
    if (CASE === 'unregistered') ok(/Add these lines/.test(asks) && !/tax invoice/.test(asks), 'Accept asks to add, with no word about tax');
    else if (HELD) ok(!/their GST waits/.test(asks.split('Add these lines?')[1] || ''), 'the ticked box: nothing said of waiting');
    else ok(/2 lines without a tax invoice: their GST waits/.test(asks), 'the empty tick is an answer, said in one line');
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
    await page.waitForTimeout(12000);
    await shot(page, '4-added');
    const body = sent.join(' '), waits = (body.match(/"tax_invoice":"not_asked"/g) || []).length, taxed = (body.match(/"input_tax_minor":\d+/g) || []).map((one) => +one.split(':')[1]);
    console.log('  .. sent tax: ' + taxed.join(' ') + ' | not asked: ' + waits);
    const after = await money(page);
    console.log('  .. after: ' + after);
    ok(/books A\$442\.00 overdrawn/i.test(after) && !/ more| less/.test(after), 'the five are in the books: books 442.00 overdrawn, no difference left');
    if (CASE === 'unregistered') ok(sent.length > 0 && !taxed.some((one) => one > 0) && !waits, 'no GST is claimed and none waits');
    else if (HELD) ok(taxed.reduce((sum, one) => sum + one, 0) === 4019 && !waits && (body.match(/"tax_invoice":"held"/g) || []).length === 2, 'held: five GST figures go out, two said held (saw ' + taxed.join(' ') + ')');
    else ok(taxed.reduce((sum, one) => sum + one, 0) === 4019 && waits === 2,'five GST figures of 40.19 in all go out, two marked not asked (saw ' + taxed.join(' ') + ', ' + waits + ')');
    if (HELD) ok(!(await text(page, 'bank-flow-note')), 'the owner: no note, the word was kept (saw "' + (await text(page, 'bank-flow-note')) + '")');
    else await ruleLine(page);
    await page.evaluate(() => { location.hash = '#gstclose'; });
    await page.waitForTimeout(9000);
    const quarter = page.locator('#content select').filter({ hasText: 'FY27 Q2' }).first();
    await quarter.selectOption(await quarter.locator('option').evaluateAll((list) => (list.filter((one) => /FY27 Q2/.test(one.textContent))[0] || {}).value || ''));
    await page.waitForTimeout(8000);
    await shot(page, '5-bas');
    console.log('  .. BAS waiting: ' + (await text(page, 'pr-credit-waiting')));
    if (HELD) ok(!(await text(page, 'pr-credit-waiting')), 'the return holds nothing as waiting (saw "' + (await text(page, 'pr-credit-waiting')) + '")');
    else if (CASE !== 'unregistered') ok(/22\.68/.test(await text(page, 'pr-credit-waiting')), 'the return for Oct to Dec holds 22.68 as waiting');
    console.log('  .. BAS page: ' + flat(await page.locator('#content').innerText()).slice(0, 500));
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
