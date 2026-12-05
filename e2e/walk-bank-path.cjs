/* walk-bank-path.cjs - the bank sheet path on a REAL api (a SIT box): env API, SHOP (json with token), CSVDIR (walk-nov.csv, walk-dec.csv), OUT. */
'use strict';
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
(async () => {
  const { base } = await L.serve(), b = await chromium.launch();
  const { page: p } = await L.open(b, base, shop.token, { width: 1366, height: 900 }, 'Harbour Path');
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
  await p.setInputFiles('[data-testid="bank-file"]', { name: 'nov.csv', mimeType: 'text/csv', buffer: fs.readFileSync(path.join(process.env.CSVDIR, 'walk-nov.csv')) });
  await p.waitForTimeout(7000);
  await p.screenshot({ path: path.join(OUT, 's1.png') });
  console.log(flat(await p.innerText('body')).slice(0, 3000));
  await b.close();
})().catch((e) => { console.log('ERR ' + e.stack); process.exit(1); });
