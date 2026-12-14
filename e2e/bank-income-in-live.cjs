/* bank-income-in-live.cjs - IN-new-4 / #1162: India money in on the Bank sheet against a REAL api (a SIT box's own api, seed: toolset/in-income-rig/seed.cjs). env: API (the box host), SHOP (json with token), OUT, STEP (in | au).
 * in : four credits of other income in an India shop of state 29: 1,180.00 inside, 1,180.00 across (the person picks 27), 1,001.00 inside, 1,001.00 across. Expected GSTR-3B 3.1(a) for the month, HAND-COMPUTED (mismatch, not recompute):
 *      taxable 1000.00 + 1000.00 + 848.30 + 848.31 = 3696.61 · CGST 90.00 + 76.35 = 166.35 · SGST 166.35 · IGST 180.00 + 152.69 = 332.69 (tax 665.39 = 180+180+152.70+152.69).
 *      The sheet says the shop's own state is assumed for the inside lines (words + picker), takes the pick for the across lines, and after the post says the state from the api's answer.
 * exp: FIN-116b, ONE bank expense of 1,180.00 with 18% tax in a regular shop (the credit is claimed: expense 1,000.00 + input tax 180.00 = 1,180.00) and in a composition shop (no credit: the whole 1,180.00 is the cost, said in words). The same spec runs on both shops; the scheme is in the shop json.
 * au : one 1,100.00 credit in an Australia shop: GST 100.00 collected, sales 1,000.00; no state is asked and none is sent.
 * Shots 1366x768 into OUT. Never production: lib/live-harbour.cjs refuses it. */
'use strict';
const { chromium } = require('@playwright/test'),
  fs = require('fs'),
  path = require('path');
const L = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || 'e2e/shots',
  STEP = process.env.STEP || 'in',
  shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
let pass = 0,
  fail = 0;
const ok = (cond, message) => {
  if (cond) {
    pass++;
    console.log('  ok  ' + message);
  } else {
    fail++;
    console.log('  XX  ' + message);
  }
};
const LINES = {
  in: [
    ['10/10/2026', 'SERVICE FEE ALPHA', '1180.00', '1180.00', ''],
    ['11/10/2026', 'SERVICE FEE BRAVO', '1180.00', '2360.00', '27'],
    ['12/10/2026', 'SERVICE FEE CHARLIE', '1001.00', '3361.00', ''],
    ['13/10/2026', 'SERVICE FEE DELTA', '1001.00', '4362.00', '27']
  ],
  au: [['10/10/2026', 'SERVICE FEE ALPHA', '1100.00', '1100.00', '']],
  exp: [['10/10/2026', 'OFFICE STATIONERY PURCHASE', '1180.00', '', '']]
}[STEP];
const csv = ['Date,Description,Debit,Credit,Balance'].concat(LINES.map((row) => (STEP === 'exp' ? row[0] + ',' + row[1] + ',' + row[2] + ',,-1180.00' : row[0] + ',' + row[1] + ',,' + row[2] + ',' + row[3]))).join('\n');
/** a GSTIN of the given state with its check character (the standard mod-36 sum) */
function gstin(state, pan) {
  const set = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    body = state + pan + '1Z';
  const sum = body.split('').reduce((total, ch, i) => {
    const v = set.indexOf(ch) * (i % 2 ? 2 : 1);
    return total + Math.floor(v / 36) + (v % 36);
  }, 0);
  return body + set[(36 - (sum % 36)) % 36];
}
/** the api's own answers, read with the shop's token */
async function apiGet(route) {
  const res = await fetch(process.env.API + route, { headers: { authorization: 'Bearer ' + shop.token, 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001' } });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const dump = async (page, selector, size) => console.log('  .. ' + selector + ' :: ' + flat(await page.locator(selector).first().innerText().catch(() => '(none)')).slice(0, size || 900));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(),
    browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, 'Rig ' + STEP);
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  await page.setInputFiles('[data-testid="bank-file"]', { name: 'oct.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.waitForSelector('[data-testid="bank-currency-go"], [data-testid="bank-list"]', { timeout: 30000 });
  if (await page.locator('[data-testid="bank-currency-go"]').count()) await page.click('[data-testid="bank-currency-go"]');
  await page.waitForSelector('[data-testid="bank-list"] [data-status]', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const seeAll = page.getByRole('button', { name: /^See (all|the)/ });
  if (await seeAll.count()) {
    await seeAll.first().click();
    await page.waitForSelector('[data-testid^="bank-row-"]', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path: path.join(OUT, STEP + '-1-lines.png') });
  await dump(page, '[data-testid="bank-list"]', 1200);
  /* each line: say it is other income with its tax kind; the sheet then asks or assumes the state */
  const rowOf = (text) => page.locator('[data-testid^="bank-row-"]', { hasText: text }).first();
  /* a row click toggles: click only when this line's own panel is not already open (the flow opens the next line by itself) */
  const openRow = async (text) => {
    if (!(await page.locator('.cbl-next', { hasText: text }).count())) {
      await rowOf(text).click();
      await page.waitForTimeout(900);
    }
  };
  for (const line of LINES) {
    await openRow(line[1]);
    /* the stepped flow: "Something else…" then "Name the party or account yourself…" opens the account and tax-kind boxes */
    if (await page.locator('[data-act="flowmore"]').count()) await page.locator('[data-act="flowmore"]').first().click();
    await page.waitForTimeout(500);
    if (await page.locator('[data-act="flowown"]').count()) await page.locator('[data-act="flowown"]').first().click();
    await page.waitForTimeout(700);
    const panel = page.locator('.cbl-next').first();
    console.log('  .. panel ' + line[1] + ' :: ' + flat(await panel.innerText().catch(() => '(none)')).slice(0, 500));
    const options = await panel.locator('select[data-act="acct"] option').allInnerTexts().catch(() => []);
    console.log('  .. account options: ' + options.join(' | ').slice(0, 600));
    const income = STEP === 'exp' ? options.find((text) => /stationery|office|general|admin/i.test(text)) || options[1] : options.find((text) => /^Sundry income$/i.test(text.trim())) || options.find((text) => /income/i.test(text) && !/^Not income/i.test(text) && !/sales/i.test(text));
    if (income) await panel.locator('select[data-act="acct"]').selectOption({ label: income });
    const kinds = await panel.locator('select[data-act="taxkind"] option').allInnerTexts().catch(() => []);
    console.log('  .. tax kinds: ' + kinds.join(' | ').slice(0, 400));
    const want = kinds.find((text) => /18/.test(text));
    if (want) await panel.locator('select[data-act="taxkind"]').selectOption({ label: want });
    await page.waitForTimeout(900);
    const cash = page.getByRole('button', { name: 'Cash', exact: true });
    if (await cash.count()) {
      await cash.first().click(); /* the shop's own word on cash or accrual, asked once */
      await page.waitForTimeout(1200);
    }
    if (STEP === 'exp') {
      const supplier = page.locator('[data-act="supplierfield"]').first();
      if (await supplier.count()) {
        console.log('  .. the line asks the supplier number (scheme ' + shop.scheme + ')');
        await supplier.fill(gstin('27', 'AAPFU0939F'));
        await page.locator('[data-act="supplier"]').first().click();
        await page.waitForTimeout(2500);
        const again = page.getByRole('button', { name: 'Cash', exact: true });
        if (await again.count()) {
          await again.first().click(); /* the supplier answer brought the basis question */
          await page.waitForTimeout(1500);
        }
      }
    }
    console.log('  .. after the answer ' + line[1] + ' :: ' + flat(await page.locator('.cbl-next').first().innerText().catch(() => '')).slice(0, 700));
    if (STEP === 'in' && !(await page.locator('[data-testid="bd-place-assumed"], [data-testid="bd-place-said"]').count())) {
      await openRow(line[1]); /* the flow moved on to the next line: open this one again to read its last step */
    }
    if (line[4]) {
      const picker = page.locator('[data-testid="bd-place-pick"]').first();
      ok((await picker.count()) > 0, line[1] + ': the picker is offered for a state');
      await picker.selectOption(line[4]);
      await page.locator('[data-testid="bd-place-use"]').first().click();
      await page.waitForTimeout(800);
    } else if (STEP === 'in') {
      ok((await page.locator('[data-testid="bd-place-assumed"]').count()) > 0, line[1] + ': says the shop\'s own state is assumed, in words');
    }
    await page.screenshot({ path: path.join(OUT, STEP + '-2-' + line[1].split(' ').pop().toLowerCase() + '.png') });
  }
  await dump(page, '[data-testid="bank-finish"]', 600);
  await page.click('[data-testid="bank-sheet-open"]');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, STEP + '-3-sheet.png') });
  await dump(page, '[role="dialog"]', 1500);
  await page.locator('[data-testid="bank-sheet-add"]').click();
  await page.waitForTimeout(2000);
  const confirm = page.getByRole('button', { name: /^(Add|Yes|Confirm|Post)/ }).last();
  if (await confirm.count()) await confirm.click().catch(() => {});
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(OUT, STEP + '-4-added.png') });
  await dump(page, '[role="dialog"], [data-testid="bank-finish"]', 1500);
  if (STEP === 'in') console.log('  .. posted-state note on screen after the post: ' + (await page.locator('[data-testid="bd-place-posted"]').count()) + ' (read only: the books are the proof)');
  /* the books: India's GSTR reads the frozen invoices, not the ledgers, so the bank-posted tax is read from the trial balance (cents) */
  const tb = await apiGet('/api/books/trial-balance');
  const rows = (tb.body && tb.body.rows) || [];
  const cents = (code) => {
    const row = rows.find((one) => String(one.code) === code) || {};
    return { dr: row.dr_minor || 0, cr: row.cr_minor || 0 };
  };
  console.log('  .. trial balance (cents) ' + JSON.stringify(rows.map((row) => [row.code, row.name, row.dr_minor, row.cr_minor])));
  if (STEP === 'in') {
    ok(cents('1500').dr === 436200, 'Bank 436200 (1180.00 x2 + 1001.00 x2), got ' + cents('1500').dr);
    ok(cents('4290').cr === 369661, 'Sundry income 369661 (1000.00 + 1000.00 + 848.30 + 848.31), got ' + cents('4290').cr);
    ok(cents('2200').cr === 16635 && cents('2201').cr === 16635, 'Output CGST and SGST 16635 each (9000 + 7635), got ' + cents('2200').cr + ' / ' + cents('2201').cr);
    ok(cents('2202').cr === 33269, 'Output IGST 33269 (18000 + 15269), got ' + cents('2202').cr);
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown[0] : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => {
  console.log('ERR ' + failure.stack);
  process.exit(1);
});
