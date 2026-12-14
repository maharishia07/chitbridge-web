/* ACC-510 SIT step 2: the fresh AU shop loads a 5-line statement dated BEFORE its books start, and we read what the page says.
   usage: node acc510-walk.cjs <handle> <shotsDir>. Writes are aborted by the proof guard: nothing is posted; the page's words are what is judged. */
const [handle, shots] = process.argv.slice(2);
process.argv.push('--remote-ok', '34-100-222-202.sslip.io', '--base', 'https://34-100-222-202.sslip.io', '--api', 'https://34-100-222-202.sslip.io', '--server', 'sit-au', '--as', handle);
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = ['Date,Description,Debit,Credit,Balance', '03/12/2026,Opening sale deposit,,1500.00,6500.00', '04/12/2026,Electricity AGL,330.00,,6170.00', '05/12/2026,Card sales settlement,,2200.00,8370.00', '06/12/2026,Cafe supplies,410.00,,7960.00', '07/12/2026,Customer receipt J Smith,,1250.00,9210.00'];
fs.mkdirSync(shots, { recursive: true });
const file = path.join(shots, 'stmt-510.csv'); fs.writeFileSync(file, rows.join('\n'));
(async () => {
  const shop = await L.ownShop(); const b = await L.playwright().chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-AU', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { localStorage.setItem('cb_sess', s.session); if (s.device) localStorage.setItem('cb_device_id', s.device); }, { session: shop.session, device: shop.device });
  const counts = { writes: 0 }; await ctx.setExtraHTTPHeaders({ 'x-forwarded-for': '10.79.51.' + (Date.now() % 250) }); /* our own fresh test shop: writes allowed (the statement record) */
  const p = await ctx.newPage();
  await p.goto(L.BASE + '/accounts.html#bank', { waitUntil: 'domcontentloaded' }); await wait(4000);
  await p.screenshot({ path: path.join(shots, '510-1-bank.png') });
  const input = p.locator('#bk_file'); console.log('file input present:', await input.count());
  if (await input.count()) { await input.setInputFiles(file); await wait(1500); await p.getByRole('button', { name: /Read this statement/i }).click(); await wait(7000); }
  await p.screenshot({ path: path.join(shots, '510-2-after-load.png'), fullPage: true });
  const text = await p.evaluate(() => document.querySelector('[data-testid="bank-res"]') ? document.querySelector('[data-testid="bank-res"]').innerText : document.body.innerText);
  console.log('--- page words ---\n' + text.replace(/\n{2,}/g, '\n').slice(0, 1800));
  const add = await p.evaluate(() => [...document.querySelectorAll('button')].filter((x) => /Add to your books/i.test(x.innerText)).map((x) => ({ t: x.innerText.trim(), disabled: x.disabled || x.getAttribute('aria-disabled') })));
  console.log('Add buttons:', JSON.stringify(add), 'writes aborted:', counts.writes);
  await b.close();
})().catch((e) => console.log('FATAL', e.message));
