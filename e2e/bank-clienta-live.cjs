/* bank-clienta-live.cjs - the end-to-end case of 27 Dec, client A, steps 1, 2 and 5 WITHOUT the transfer (switch bankflow), at laptop and phone width. env as bank-window-live.cjs. The seat is the owner's.
 * HAND  Cheque opens at 10,000.00 in the books and on the statement; Savings 0.00. Cheque lines: sale +2,200.00, rent -1,100.00, to savings -500.00, fee -22.00 (bank 10,578.00). Savings: +500.00.
 *       Before: books 10,000.00, bank 11,078.00, difference 1,078.00, 5 lines to answer. All of the cheque selected: in 2,200.00, out 1,622.00.
 *       After sale, rent and fee (the transfer left): cheque books 11,078.00, bank 10,578.00, difference -500.00; savings books 0.00, bank 500.00, difference 500.00.
 * CALLED BY a SIT box (not CI). Never production: lib/live-harbour.cjs refuses it.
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
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
const text = async (page, testid) => flat(await page.locator(id(testid)).first().innerText().catch(() => ''));
async function call(route, body) {
  const res = await fetch(process.env.API + route, { method: body ? 'POST' : 'GET', headers: Object.assign({ authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function add(page, body, name, pick) {
  await home(page);
  await page.evaluate(() => window.bankAddOpen());
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  for (let turn = 0; turn < 6 && !(await page.locator(id('bank-add-keep')).count()); turn++) {
    await page.waitForSelector(id('bank-add-keep') + ', ' + id('bank-add-pick-go') + ', ' + id('bank-currency-go'), { timeout: 30000 });
    if (await page.locator(id('bank-currency-go')).count()) await page.click(id('bank-currency-go'));
    else if (await page.locator(id('bank-add-pick-go')).count()) {
      const value = await page.locator(id('bka_pick') + ' option').evaluateAll((list, words) => (list.filter((one) => one.value && new RegExp(words, 'i').test(one.textContent))[0] || {}).value || '', pick);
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
async function home(page) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.waitForTimeout(5000);
}
async function tiles(page) {
  const out = {};
  for (const name of ['accounts', 'books', 'bank', 'open']) out[name] = await text(page, 'bank-flow-tile-' + name);
  return out;
}
const rows = async (page) => (await page.locator('[data-testid^="bank-flow-row-"]').allInnerTexts()).map(flat);
async function chequeStep2(page) {
  await home(page);
  await page.locator(id('bank-flow-open-' + cheque.account_id)).click();
  await page.click(id('bank-flow-month-2026-10'));
  await page.waitForSelector(id('bank-flow-month'), { timeout: 30000 });
  await page.click(id('bank-flow-step-needs'));
  await page.waitForTimeout(6000);
}
let cheque = {};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, shop.entity || 'Rig Australia shop', '/accounts.html#bank', id('bank-stmts-toggle') + ', ' + id('bank-add-file'));
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    const chart = (await call('/api/books/accounts')).body.accounts || [];
    cheque = chart.find((a) => String(a.code) === '1500') || {};
    const capital = (chart.find((a) => a.role === 'capital') || chart.find((a) => /^3/.test(String(a.code))) || {}).code;
    await call('/api/books/entries', { date: '2026-09-30', narration: 'Opening', lines: [{ account: '1500', dr: 10000 }, { account: capital, cr: 10000 }] });
    await call('/api/books/accounts', { name: 'Savings account', parent_code: cheque.parent_code });
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow'));
    await page.reload();
    await page.waitForTimeout(6000);
    await add(page, 'Date,Description,Debit,Credit,Balance\n01/10/2026,CARD SALES,,2200.00,12200.00\n05/10/2026,MURRAY RENT,1100.00,,11100.00\n08/10/2026,TRANSFER TO SAVINGS,500.00,,10600.00\n12/10/2026,MONTHLY ACCOUNT FEE,22.00,,10578.00', 'cheque.csv', 'business|cheque|1500');
    await add(page, 'Date,Description,Debit,Credit,Balance\n08/10/2026,TRANSFER FROM CHEQUE,,500.00,500.00', 'savings.csv', 'savings');
    await home(page);
    await shot(page, '1-before-laptop');
    let t = await tiles(page);
    ok(t.accounts === '2' && /10,000\.00/.test(t.books) && /11,078\.00/.test(t.bank) && t.open === '5', '1 before: 2 accounts, books 10,000.00, bank 11,078.00, 5 to answer (saw ' + JSON.stringify(t) + ')');
    console.log('  .. rows: ' + (await rows(page)).join(' || '));
    await chequeStep2(page);
    const all = async () => {
      await page.click(id('bank-flow-all'));
      return { picked: await text(page, 'bank-flow-picked'), in: await text(page, 'bank-flow-in'), out: await text(page, 'bank-flow-out') };
    };
    let s = await all();
    await shot(page, '2-select-all-laptop');
    console.log('  .. lines: ' + (await page.locator(id('bank-flow-line')).allInnerTexts()).map(flat).join(' ; '));
    console.log('  .. SELECT ALL takes ' + JSON.stringify(s) + ' (the hand case wants in 2,200.00 and out 1,622.00, which needs every line answered first)');
    ok(/^4 of 4/.test(s.picked) && /2,200\.00/.test(s.in) && /1,622\.00/.test(s.out), '2 select all: 4 of 4, money in 2,200.00, money out 1,622.00 (saw ' + JSON.stringify(s) + ')');
    const line = (words) => page.locator(id('bank-flow-line')).filter({ hasText: words });
    /* rent and fee picked by hand, each on its own line; the sale is money in (its own card) and the transfer is not for today */
    const pick = async (words, account, kind) => {
      const list = line(words).locator(id('bank-flow-own-account'));
      const value = await list.locator('option').evaluateAll((all2, re) => (all2.filter((one) => new RegExp(re, 'i').test(one.textContent))[0] || {}).value || '', account);
      await list.selectOption(value);
      await page.waitForTimeout(1500);
      const tax = line(words).locator(id('bank-flow-own-tax_kind'));
      if (await tax.count()) {
        const want = await tax.locator('option').evaluateAll((all2, re) => (all2.filter((one) => new RegExp(re, 'i').test(one.textContent))[0] || {}).value || '', kind);
        if (kind && want && !(await tax.inputValue())) await tax.selectOption(want);
      }
      await page.waitForTimeout(2000);
    };
    console.log('  .. accounts offered: ' + flat((await line('MURRAY RENT').locator(id('bank-flow-own-account') + ' option').allInnerTexts()).join(' ; ')));
    await pick('MURRAY RENT', 'rent', 'taxable|GST on');
    await pick('MONTHLY ACCOUNT FEE', 'input-taxed', 'input'); /* the pack's own account for a bank's account fee */
    await line('CARD SALES').locator(id('bank-flow-tick')).uncheck();
    await line('TRANSFER TO SAVINGS').locator(id('bank-flow-tick')).uncheck();
    await shot(page, '2b-picked-laptop');
    console.log('  .. ' + (await text(page, 'bank-flow-picked')) + ' | need: ' + (await text(page, 'bank-flow-need')) + ' | money in: ' + (await text(page, 'bank-flow-money-in')));
    if (await page.locator(id('bank-flow-invoice')).count()) await page.locator(id('bank-flow-invoice')).check(); /* rent 1,100.00 with GST: the business holds the invoice */
    await page.waitForTimeout(1000);
    await shot(page, '2c-bar-laptop');
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(1000);
    await shot(page, '2d-bar-phone');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
    await page.waitForTimeout(9000);
    await shot(page, '3-accepted-laptop');
    await home(page);
    await shot(page, '5-read-again-laptop');
    t = await tiles(page);
    const after = (await rows(page)).join(' || ');
    ok(/8,878\.00/.test(after) && /1,700\.00/.test(after), '5 after rent and fee: cheque books 8,878.00, difference 1,700.00 (saw ' + after + ')');
    /* money in, on its own card, to the end by the screen. HAND: books 8,878.00 + 2,200.00 = 11,078.00, difference 500.00 (the transfer) */
    await chequeStep2(page);
    await line('CARD SALES').locator(id('bank-flow-answer')).click();
    await page.waitForTimeout(3000);
    const card = async (name) => {
      await page.waitForTimeout(3000);
      await shot(page, name);
      console.log('  .. ' + name + ': ' + flat(await page.locator('#bgr_host').innerText().catch(() => 'no card')).slice(0, 600));
      console.log('  .. controls: ' + flat((await page.locator('#bgr_host select, #bgr_host input, #bgr_host button, [data-testid="bank-row-add"]').evaluateAll((list) => list.map((one) => (one.getAttribute('data-testid') || one.textContent.trim().slice(0, 30)) + (one.disabled ? ' (off)' : '')))).join(' ; ')).slice(0, 500));
    };
    await card('9-money-in-card');
    await page.click(id('bd-pick-card_settlement'));
    await card('9b-money-in-takings');
    const sales = page.locator('#bgr_host button:has-text("sales")');
    if (await sales.count()) {
      await sales.first().click();
      await card('9c-money-in-sales');
    }
    const addIt = page.locator(id('bank-row-add'));
    if (await addIt.isEnabled().catch(() => false)) {
      await addIt.click();
      await page.waitForTimeout(3000);
      const ask = page.getByRole('button', { name: /^(Confirm|Yes, add them|Add)$/ });
      if (await ask.count()) await ask.last().click();
      await page.waitForTimeout(9000);
    } else console.log('  .. the card\'s Add is off');
    await home(page);
    const sold = (await rows(page)).join(' || ');
    await shot(page, '9d-money-in-added');
    ok(/11,078\.00/.test(sold) && /A\$500\.00/.test(sold.split('||')[0]), 'money in added: cheque books 11,078.00, difference 500.00 (saw ' + sold + ')');
    /* a second statement of the same payees: answered by history. HAND: books 11,078.00 less 1,122.00 = 9,956.00 */
    await add(page, 'Date,Description,Debit,Credit,Balance\n05/11/2026,MURRAY RENT,1100.00,,9478.00\n12/11/2026,MONTHLY ACCOUNT FEE,22.00,,9456.00', 'cheque-nov.csv', 'business|cheque|1500');
    await home(page);
    await page.locator(id('bank-flow-open-' + cheque.account_id)).click();
    await page.click(id('bank-flow-month-2026-11'));
    await page.click(id('bank-flow-step-needs'));
    await page.waitForTimeout(6000);
    const second = await all();
    await shot(page, '8-history-laptop');
    console.log('  .. November items: ' + (await page.evaluate(() => JSON.stringify(bulkSheet().ctl.view().items.filter((one) => one.line && /2026-11/.test(one.line.date)).map((one) => ({ words: one.line.narration, class: one.event && one.event.class, tax: one.event && one.event.tax_kind, state: one.state, needs: one.needs, blockers: one.blockers, why: one.why, source: one.source && one.source.narration, rule: one.rule_flag, invoice: [one.event && one.event.tax_invoice, one.tax_invoice], tax_minor: one.tax && one.tax.tax_minor, resolveWhy: one.resolveWhy, ready: one.ready }))))));
    console.log('  .. November lines: '+ (await page.locator(id('bank-flow-line')).allInnerTexts()).map(flat).join(' ; '));
    ok(/^2 of 2/.test(second.picked) && !(await page.locator(id('bank-flow-need')).count()), 'the second statement comes answered by history (saw ' + second.picked + ' ' + (await text(page, 'bank-flow-need')) + ')');
    if (!(await page.locator(id('bank-flow-need')).count())) {
      await page.click(id('bank-flow-accept'));
      await page.waitForTimeout(1500);
      const confirm = page.getByRole('button', { name: 'Confirm', exact: true }); /* November opens apart from the books (the sale is not in): the page asks first */
      if (await confirm.count()) {
        await shot(page, '8b-opens-apart');
        await confirm.last().click();
        await page.waitForTimeout(2500);
      }
      await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
      await page.waitForTimeout(9000);
      await home(page);
      const last = (await rows(page)).join(' || ');
      ok(/9,956\.00/.test(last), 'read again: cheque books 9,956.00 (saw ' + last + ')');
    }
    /* one way back: the list chosen from the menu shows none */
    await chequeStep2(page);
    await page.locator('#side, .cbsh-nav').getByText('Bank', { exact: true }).first().click();
    await page.waitForTimeout(4000);
    await shot(page, '10-list-from-menu');
    ok(!(await page.getByText('Back to Bank').count()), 'the list of accounts opened from the menu has no "Back to Bank"');
    await page.setViewportSize({ width: 390, height: 800 });
    await home(page);
    await shot(page, '6-list-phone');
    await chequeStep2(page);
    await shot(page, '7-lines-phone');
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
