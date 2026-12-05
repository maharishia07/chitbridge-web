/* bank-path-live.cjs - the bank sheet path on a REAL api (a SIT box): env API, SHOP (json with token), CSVDIR (walk-nov.csv, walk-dec.csv), OUT, CB_DEVICE_ID, STEP (nov | dec).
 * nov: W-06 (record the opening balance, the Nov page says "before your books start") · dec: W-12/W-13/W-08/W-10 (open the Dec lines, count the clicks and seconds, add). */
'use strict';
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP (a json with token) is not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')), STEP = process.env.STEP || 'nov';
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
let clicks = 0, t0 = performance.now();
const say = (m) => console.log('[' + Math.round((performance.now() - t0) / 1000) + 's c' + clicks + '] ' + m);
async function load(p, name) {
  await p.setInputFiles('[data-testid="bank-file"]', { name, mimeType: 'text/csv', buffer: fs.readFileSync(path.join(process.env.CSVDIR, name)) });
  await p.waitForSelector('[data-testid="bank-currency-go"], [data-testid="bank-list"]', { timeout: 20000 });
  if (await p.locator('[data-testid="bank-currency-go"]').count()) await p.click('[data-testid="bank-currency-go"]');
  await p.waitForSelector('[data-testid="bank-list"] [data-status]', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(2500);
}
const dump = async (p, sel, n) => say(sel + ' :: ' + flat(await p.locator(sel).first().innerText().catch(() => '(none)')).slice(0, n || 1500));
(async () => {
  const { base } = await L.serve(), b = await chromium.launch();
  const { page: p } = await L.open(b, base, shop.token, { width: 1366, height: 800 }, 'Harbour Path');
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
  if (STEP === 'nov') {
    await load(p, 'walk-nov.csv');
    await dump(p, '[data-testid="bank-opening-check"]');
    await p.screenshot({ path: path.join(OUT, 'nov-1-before.png') });
    await p.click('[data-testid="bank-opening-record"]'); clicks++;
    await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Record', exact: true }).click(); clicks++;
    await p.waitForTimeout(5000);
    const body = flat(await p.innerText('body'));
    say('AFTER OPENING: ' + ((await p.locator('[data-testid="bank-before-books-start"]').count()) ? 'before-books-start note shown' : 'NOTE MISSING'));
    say('needs-you words present: ' + /Needs you/.test(body) + ' · differs-from-books: ' + /differs from your books/.test(body));
    say(body.slice(body.indexOf('Bank'), body.indexOf('Bank') + 900));
    await p.screenshot({ path: path.join(OUT, 'nov-2-after.png') });
  } else {
    await load(p, 'walk-dec.csv');
    if (await p.locator('[data-testid="bank-opening-go"]').count()) { await p.click('[data-testid="bank-opening-go"]'); clicks++; await p.waitForTimeout(1500); }
    await dump(p, '[data-testid="bank-finish"]', 700);
    const rows = p.locator('[data-testid^="bank-row-"]');
    const n = await rows.count();
    say('rows ' + n);
    await p.screenshot({ path: path.join(OUT, 'dec-1.png') });
    const tStart = performance.now(), c0 = clicks;
    const rowOf = (t) => p.locator('[data-testid^="bank-row-"]', { hasText: t }).first();
    const isOpen = async (t) => (await rowOf(t).locator('xpath=following-sibling::*[1]').locator('xpath=self::*[contains(@class,"cbl-next")]|.//*[contains(@class,"cbl-next")]').count()) > 0;
    const open = async (t) => { if (!(await isOpen(t))) { await rowOf(t).click(); clicks++; await p.waitForTimeout(700); } return p.locator('.cbl-next'); };
    const account = async (t, acct) => { const pn = await open(t); await pn.locator('select[data-act="acct"]').selectOption({ label: acct }); clicks++; await pn.locator('select[data-act="taxkind"]').selectOption({ label: 'Taxable supply' }); clicks++; await p.waitForTimeout(900); const inv = p.getByRole('button', { name: 'Yes, I hold it' }); if (await inv.count()) { await inv.first().click(); clicks++; await p.waitForTimeout(900); } };
    await account('ELECTRICITY', 'Electricity, gas and water');
    say('after electricity :: ' + flat(await p.locator('[data-testid="bank-finish"]').innerText()).slice(0, 260));
    await account('ADVERTISING', 'Advertising');
    let pn = await open('DRAWING'); await p.getByRole('button', { name: 'I took money out for myself' }).click(); clicks++; await p.waitForTimeout(900);
    pn = await open('CARD SETTLEMENT'); await p.getByRole('button', { name: 'No, record them as sales' }).click(); clicks++; await p.waitForTimeout(900);
    for (let i = 0; i < 5; i++) say('ROW ' + i + ' :: ' + flat(await rows.nth(i).innerText()).slice(0, 220));
    say('4 lines answered in ' + Math.round((performance.now() - tStart) / 1000) + 's, ' + (clicks - c0) + ' clicks (' + ((clicks - c0) / 4) + ' per line)');
    await p.screenshot({ path: path.join(OUT, 'dec-answered.png') });
    const prim = p.locator('[data-testid="bank-sheet-open"]');
    say('HEADER :: ' + flat(await p.locator('[data-testid="bank-list"]').innerText()).slice(0, 700));
    say('PRIMARY :: ' + flat(await prim.innerText().catch(() => '(none)')) + ' disabled=' + (await prim.isDisabled().catch(() => 'n/a')));
    await prim.click(); clicks++;
    await p.waitForTimeout(2500);
    const dlg = p.locator('[role="dialog"]').first();
    say('DIALOG :: ' + flat(await dlg.innerText().catch(() => '(none)')).slice(0, 900));
    await p.screenshot({ path: path.join(OUT, 'dec-dialog.png') });
    const go = p.locator('[data-testid="bank-sheet-add"]');
    if (await go.count()) { await go.click(); clicks++; await p.waitForTimeout(1500); }
    const ok = p.getByRole('button', { name: /^(Add|Yes|Confirm|Post)/ }).last();
    say('CONFIRM :: ' + (await ok.innerText().catch(() => '(none)')));
    await ok.click().catch(() => {}); clicks++;
    await p.waitForTimeout(5000);
    say('AFTER ADD :: ' + flat(await p.locator('[data-testid="bank-finish"]').innerText().catch(() => '')).slice(0, 700));
    await p.screenshot({ path: path.join(OUT, 'dec-added.png') });
  }
  say('done');
  await b.close().catch(() => {});
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.stack); process.exit(1); });
