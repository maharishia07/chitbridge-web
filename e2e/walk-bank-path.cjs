/* walk-bank-path.cjs - the bank sheet path on a REAL api (a SIT box): env API, SHOP (json with token), CSVDIR (walk-nov.csv, walk-dec.csv), OUT, CB_DEVICE_ID, STEP (nov | dec).
 * nov: W-06 (record the opening balance, the Nov page says "before your books start") · dec: W-12/W-13/W-08/W-10 (open the Dec lines, count the clicks and seconds, add). */
'use strict';
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')), STEP = process.env.STEP || 'nov';
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
let clicks = 0, t0 = Date.now();
const say = (m) => console.log('[' + Math.round((Date.now() - t0) / 1000) + 's c' + clicks + '] ' + m);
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
    await dump(p, '[data-testid="bank-finish"]', 900);
    await dump(p, '[data-testid="bank-list"]', 1800);
    await p.screenshot({ path: path.join(OUT, 'dec-1.png') });
    const first = p.locator('[data-testid^="bank-row-"]').first();
    await first.click(); clicks++;
    await p.waitForTimeout(800);
    await dump(p, '.cbl-next', 1500);
    await p.screenshot({ path: path.join(OUT, 'dec-2-open.png') });
  }
  say('done');
  await b.close();
})().catch((e) => { console.log('ERR ' + e.stack); process.exit(1); });
