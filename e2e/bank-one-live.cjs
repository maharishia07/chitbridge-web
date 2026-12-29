/* bank-one-live.cjs - the Bank page's first page (drawing bank-one.html) on a SIT box. env: SHOP, FIRM (json from seed.cjs), API, OUT, COUNT (accounts, default 100).
 * HAND  account 1: statement closing 1,000.00, books nothing posted: Books 0.00, Bank 1,000.00, Difference 1,000.00 (the amount alone). The other accounts have no statement: Books 0.00, Bank and Difference a dash.
 *       The total row counts COUNT accounts (the shop's own bank account is one of them).
 *       CHECKS at 1366, 1100 and 390, owner then firm: no tiles, no "press to read", one row per account, every amount on ONE line, nothing wider than the screen.
 * CALLED BY a SIT box (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP || !process.env.FIRM) { console.log('SKIP: SHOP and FIRM are not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', COUNT = Number(process.env.COUNT || 70); /* over the 60 the server once answered for; one bank group has room for about 79 */
const shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')), firm = JSON.parse(fs.readFileSync(process.env.FIRM, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const DEVICE = process.env.CB_DEVICE_ID || 'sitfull-device-0001';
async function call(route, token, body, extra, method) {
  const res = await fetch(process.env.API + route, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ authorization: 'Bearer ' + token, 'x-device-id': DEVICE }, body ? { 'content-type': 'application/json' } : {}, extra), body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const said = (answer) => answer.status + ' ' + flat(JSON.stringify(answer.body)).slice(0, 220);
async function give() {
  const asked = await call('/api/network/connections', firm.token, { childBridgeId: shop.bridge, type: 'agency' });
  const edge = asked.body && (asked.body.id || (asked.body.edge && asked.body.edge.id));
  if (edge) await call('/api/network/connections/' + edge + '/approve', shop.token, {});
  const grant = await call('/api/books-grants', shop.token, { grantee: firm.entity, preset: 'adviser', posting: 'adviser_posts', purpose: 'accountant of the books', expires_at: '2027-03-31', consent: true });
  console.log('  .. connect ' + asked.status + ' · grant ' + said(grant));
}
/** bank accounts until there are COUNT of them, the shop's own one counted; the parent is that account's own group */
async function addAccounts() {
  const all = (await call('/api/books/accounts', shop.token)).body.accounts || [];
  const main = all.filter((one) => one.role === 'bank')[0];
  const parent = main && main.parent_code ? { code: main.parent_code } : null;
  if (!parent) { console.log('  .. no bank group found: ' + JSON.stringify(main)); return; }
  for (let n = 2; n <= COUNT; n++) {
    let made = await call('/api/books/accounts', shop.token, { name: 'Shop ' + String(n).padStart(3, '0') + ' account', parent_code: parent.code });
    if (made.status === 429) { await new Promise((done) => setTimeout(done, 20000)); made = await call('/api/books/accounts', shop.token, { name: 'Shop ' + String(n).padStart(3, '0') + ' account', parent_code: parent.code }); }
    if (made.status >= 300) { console.log('  .. account ' + n + ' refused ' + said(made)); return; }
  }
}
/** one statement kept on the shop's own bank account: closing 1,000.00 on 30 Nov */
async function addStatement() {
  const all = (await call('/api/books/accounts', shop.token)).body.accounts || [];
  const main = all.filter((one) => one.role === 'bank')[0];
  const csv = 'Date,Description,Debit,Credit,Balance\n05/11/2026,CARD SALES,,1000.00,1000.00\n';
  const sha256 = require('crypto').createHash('sha256').update(csv, 'utf8').digest('hex');
  const kept = await call('/api/books/bank/statement-files', shop.token, { account: main.code, period_from: '2026-11-01', period_to: '2026-11-30', currency: 'AUD', sha256, name: 'nov.csv', text: csv, closing_minor: 100000 });
  console.log('  .. statement ' + said(kept));
  return kept.status < 300;
}
/** what the drawn page says about itself */
const facts = () => {
  const table = document.querySelector('.bfl-accounts');
  const amounts = Array.from(document.querySelectorAll('.bfl-accounts td.num, .bfl-accounts td.bfl-day')).filter((cell) => /\d/.test(cell.textContent));
  const broken = amounts.filter((cell) => {
    const range = document.createRange(), walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      range.selectNodeContents(node);
      if (range.getClientRects().length > 1) return true;
    }
    return false;
  }).map((cell) => cell.textContent);
  return {
    rows: table ? table.querySelectorAll('tbody tr:not(.bfl-sum)').length : 0, broken: broken.slice(0, 5), brokenCount: broken.length,
    wide: document.documentElement.scrollWidth - window.innerWidth, scrollWide: table ? table.parentElement.scrollWidth - table.parentElement.clientWidth : 0,
    tiles: document.querySelectorAll('.bfl-tiles').length, press: /press to read/i.test(document.body.innerText),
    total: table ? table.querySelector('.bfl-sum').innerText.replace(/\s+/g, ' ') : '', first: table ? table.querySelector('tbody tr').innerText.replace(/\s+/g, ' ') : '',
    head: (document.querySelector('header') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 200), icons: document.querySelectorAll('.bfl-ic').length
  };
};
async function look(browser, base, seat, token, target) {
  for (const [width, height] of [[1366, 768], [1100, 700], [390, 800]]) {
    const { ctx, page } = await L.open(browser, base, token, { width, height }, 'Rig Australia shop', '/accounts.html' + target, 'body');
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow,addbank'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(id('bank-flow-home'), { timeout: 60000 }).catch(() => {});
    await page.waitForFunction(() => !/…/.test((document.querySelector('.bfl-accounts') || {}).textContent || '…'), null, { timeout: 120000 }).catch(() => {});
    const seen = await page.evaluate(facts);
    await page.screenshot({ path: path.join(OUT, 'bank-' + seat + '-' + width + '.png') });
    console.log('  .. ' + seat + ' ' + width + ' ' + JSON.stringify(seen));
    const label = seat + ' ' + width + ': ';
    ok(seen.rows === COUNT, label + 'one row per account (' + seen.rows + ')');
    ok(!seen.tiles && !seen.press, label + 'no tiles and no "press to read"');
    ok(seen.brokenCount === 0, label + 'every amount and day on one line');
    ok(seen.wide <= 0 && seen.scrollWide <= 0, label + 'nothing wider than the screen (' + seen.wide + ', ' + seen.scrollWide + ')');
    ok(seen.total.indexOf(COUNT + ' accounts') === 0 || seen.total.indexOf(COUNT + ' accounts') > 0, label + 'the total row counts them');
    await ctx.close();
  }
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await give();
  await addAccounts();
  ok(await addStatement(), 'a statement is kept on the first account');
  const { base } = await L.serve(), browser = await chromium.launch();
  try {
    await look(browser, base, 'owner', shop.token, '#bank');
    await look(browser, base, 'firm', firm.token, '?acting=' + shop.entity + '#bank');
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
  }
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
