/* walk-look-pictures-live.cjs - a made-up shop on a test server's own api, then a picture of each books page at 1366, 1138 and 390, with the height and the row count of its header line.
 * OWNS      the pictures a change to the look is judged by: nothing is asserted but that each page draws.
 * HAND      Opening: bank 1500 debit 10,000.00 against the owner's capital. *           Two statements cover October 2026, so the account carries "two statements cover this month".
 * CALLED BY the box web runner with --live (API, TESTER_CODE, CB_DEVICE_ID come from the server's own walk.env). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.TESTER_CODE) { console.log('SKIP: TESTER_CODE is not set: this runs on a test server with --live'); process.exit(78); }
const OUT = path.join(process.cwd(), 'walk-shots'), TZ = 'Australia/Sydney';
const id = (testid) => '[data-testid="' + testid + '"]';
const OCT = 'Date,Description,Debit,Credit,Balance\n01/10/2026,CAR WASH,15.00,,-15.00\n08/10/2026,CAR WASH,15.00,,-30.00\n12/10/2026,PUMP HOUSE,44.00,,-74.00\n15/10/2026,CAR WASH,15.00,,-89.00\n19/10/2026,PUMP HOUSE,44.00,,-133.00';
const OVER = 'Date,Description,Debit,Credit,Balance\n19/10/2026,PUMP HOUSE,44.00,,-133.00\n26/10/2026,MILK BAR,20.00,,-153.00';
const NOV = 'Date,Description,Debit,Credit,Balance\n02/11/2026,MILK BAR,20.00,,-173.00\n09/11/2026,TYRE SHOP,30.00,,-203.00\n16/11/2026,TYRE SHOP,30.00,,-233.00';
const PAGES = ['todo', 'bank', 'bankbatch', 'banksettings', 'bankrules', 'banktransfers', 'daybook', 'ledgers', 'tb', 'pl', 'bs', 'receivables', 'payables', 'dues', 'bills', 'cheques', 'gstclose', 'yearclose', 'overview', 'risk', 'lock', 'closingstock', 'assets', 'accruals', 'opening', 'accounts', 'movein', 'compare']; /* 'overview' is the address of How we are doing, 'lock' of Month lock, 'accounts' of Shop ledgers, 'compare' of Parallel run */
const THEME = process.env.LOOK_THEME || ''; /* 'dark' from the server's walk.env: the same pages in the dark theme, the file names say so */
const ASKED = String(process.env.LOOK_PAGES || '').split(',').filter(Boolean);
const RULED = 'Date,Description,Debit,Credit,Balance\n24/11/2026,PHONE PLAN,45.00,,-278.00\n25/11/2026,POWER SUPPLY,88.00,,-366.00\n26/11/2026,GARDEN SHED,310.00,,-676.00';
const SIZES = [[1366, 768], [1138, 700], [390, 844]].filter(([width]) => String(process.env.LOOK_WIDTHS || '1366,1138,390').split(',').includes(String(width))); /* one run stays inside the runner's limit: the server's walk.env names the widths */

async function need(what, answer) {
  console.log('SETUP ' + what + ' -> ' + answer.status);
  if (!answer.ok) throw new Error(what + ' refused: ' + JSON.stringify(answer.body).slice(0, 300));
  return answer.body;
}
/** the shop, made through the routes the pages call */
async function makeShop() {
  const handle = 'lookau' + require('crypto').randomBytes(4).toString('hex');
  await need('register', await L.call('POST', '/api/entities/register', null, { email: handle + '@test.chitbridge', user_id: handle, display_name: 'Harbour Look Shop (demo)', context: { country: 'AU', currency_code: 'AUD', timezone: TZ } }));
  const token = await L.signIn(handle);
  await need('country', await L.call('PUT', '/api/governance/country-setup', token, { country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: TZ, tax: { registered: true, number: '12345679016', scheme: 'regular' }, particulars: { period: 'quarterly', basis: 'accrual' }, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } }));
  await need('books on', await L.call('POST', '/api/books/enable', token, { start_date: '2026-07-01' }));
  const accounts = await need('accounts', await L.call('GET', '/api/books/accounts', token));
  const list = accounts.accounts || accounts.items || accounts;
  const named = (pattern) => (list.find((one) => pattern.test(one.name)) || {}).code;
  const capital = named(/capital/i);
  const post = async (what, date, debit, credit, amount) => need(what, await L.call('POST', '/api/books/entries', token, { date, narration: what, lines: [{ account: debit, dr: amount }, { account: credit, cr: amount }] }));
  await post('Opening', '2026-07-01', '1500', capital, 25000);
  const cash = named(/cash/i), sales = named(/^sales|sales/i), rent = named(/rent(?!.*received)/i), power = named(/electric|power|utilit/i), owed = named(/payable|creditor/i);
  const parent = (list.find((one) => String(one.code) === '1500') || {}).parent_code; /* two more bank accounts: the list of accounts is judged with three */
  for (const name of ['Savings account', 'Payroll account']) console.log('SETUP ' + name + ' -> ' + (await L.call('POST', '/api/books/accounts', token, { name, parent_code: parent })).status);
  console.log('LEDGERS ' + JSON.stringify({ cash, sales, rent, power, owed }));
  const lines = [['Counter takings, week 1', '2026-07-06', '1500', sales, 1840.5], ['Rent for July', '2026-07-07', rent, '1500', 1100], ['Counter takings, week 2', '2026-07-13', cash, sales, 965],
    ['Power bill August', '2026-08-03', power, '1500', 214.35], ['Counter takings, August', '2026-08-17', '1500', sales, 2210.75], ['Rent for August', '2026-09-07', rent, '1500', 1100], ['Cash banked', '2026-09-09', '1500', cash, 900]];
  let last = null;
  for (const [what, date, debit, credit, amount] of lines) {
    try { last = await post(what, date, debit, credit, amount); } catch (failure) { console.log('SETUP entry not posted: ' + failure.message.slice(0, 160)); }
  }
  const made = last && (last.entry_id || (last.entry && last.entry.entry_id));
  if (made) console.log('SETUP reversal -> ' + (await L.call('POST', '/api/books/entries/' + made + '/reverse', token, { reason: 'Banked twice', client_ref: 'look-rev-1' })).status);
  for (const words of ['phone plan', 'power supply']) { /* two rules that post by themselves: the Day book and Bank rules are judged with entries a rule wrote */
    const rule = require('crypto').randomUUID();
    await need('rule ' + words, await L.call('POST', '/api/books/bank/rules', token, { conditions: [{ act: 'save', id: rule, side: 'out', when: { match: 'all', text: [{ field: 'description', op: 'has', value: words }] }, answer: { type: 'expense', class: 'bank_charges', tax_kind: 'gst_free', paid_from: 'bank' }, pack: 'AU@1.0.0' }] }));
    await need('rule posts ' + words, await L.call('POST', '/api/books/bank/rules', token, { conditions: [{ act: 'post_on', id: rule, limit_minor: 10000 }] }));
  }
  return token;
}
/** an accountant's firm the shop has let in: what "Client work" lists */
async function makeFirm(shop) {
  const handle = 'lookfirm' + require('crypto').randomBytes(4).toString('hex');
  await need('firm register', await L.call('POST', '/api/entities/register', null, { email: handle + '@test.chitbridge', user_id: handle, display_name: 'Harbour Accounting (demo)', context: { country: 'AU', currency_code: 'AUD', timezone: TZ } }));
  const token = await L.signInFresh(handle + '@test.chitbridge');
  const claims = (one) => JSON.parse(Buffer.from(one.split('.')[1], 'base64url').toString());
  const asked = await need('connect', await L.call('POST', '/api/network/connections', token, { childBridgeId: claims(shop).bridge_id, type: 'agency' }));
  await need('approve', await L.call('POST', '/api/network/connections/' + (asked.id || (asked.edge && asked.edge.id)) + '/approve', shop, {}));
  await need('grant', await L.call('POST', '/api/books-grants', shop, { grantee: claims(token).identity_id, preset: 'adviser', posting: 'adviser_posts', purpose: 'accountant of the books', expires_at: '2027-03-31', consent: true }));
  return token;
}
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
  await page.waitForTimeout(5000);
}
/** what the header takes: its height, the rows its controls stand in, and how far the page is wider than the window */
const measure = () => {
  const bar = document.querySelector('.titlebar');
  const shown = bar ? [...bar.querySelectorAll('button, input, select, h1')].filter((one) => one.getBoundingClientRect().width > 1 && one.getBoundingClientRect().height > 1) : [];
  const middles = shown.map((one) => Math.round(one.getBoundingClientRect().top + one.getBoundingClientRect().height / 2)).sort((a, b) => a - b);
  return {
    height: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
    rows: middles.filter((middle, at) => at === 0 || middle - middles[at - 1] > 14).length,
    wider: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
};
/** each dropdown of the page's top, pressed: where its button and its menu stand (left, right), how far the first word is from the button's word, and a picture */
async function menus(page, width, view) {
  const openers = page.locator('.titlebar [data-cbtr-open], #bk_body .lgd-head [data-cbtr-open]');
  const many = await openers.count();
  for (let at = 0; at < many; at++) {
    const button = openers.nth(at);
    if (!(await button.isVisible())) continue;
    await button.click();
    await page.waitForTimeout(400);
    const said = await button.evaluate((node) => {
      const menu = node.nextElementSibling, from = node.getBoundingClientRect(), to = menu.getBoundingClientRect(), item = menu.querySelector('button[role="menuitemradio"]');
      const textLeft = (one) => Math.round(one.getBoundingClientRect().left + parseFloat(getComputedStyle(one).paddingLeft) + parseFloat(getComputedStyle(one).borderLeftWidth));
      return { key: node.getAttribute('data-cbtr-open'), kind: menu.className.includes('cbtr-list') ? 'list' : 'panel', button: [Math.round(from.left), Math.round(from.right)], menu: [Math.round(to.left), Math.round(to.right)], words: item ? textLeft(item) - textLeft(node) : null };
    });
    console.log('MENU ' + width + ' ' + view + ' ' + JSON.stringify(said));
    await page.screenshot({ path: path.join(OUT, width + '-' + view + '-menu-' + said.key + '.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const token = await makeShop(), { base } = await L.serve(), browser = await chromium.launch();
  let failed = 0, firm = null;
  try { firm = await makeFirm(token); } catch (failure) { console.log('SETUP firm not made: ' + failure.message.slice(0, 200)); }
  const first = await L.open(browser, base, token, { width: 1366, height: 768 }, 'Harbour Look Shop (demo)', '/accounts.html#bank', id('bank-flow-home') + ', ' + id('bank-add-file'));
  for (const [body, name] of [[OCT, 'oct.csv'], [OVER, 'oct-again.csv'], [NOV, 'nov.csv'], [RULED, 'ruled.csv']]) {
    try { await add(first.page, body, name); } catch (failure) { console.log('SETUP statement ' + name + ' not kept: ' + failure.message.split('\n')[0].slice(0, 160)); }
  }
  await first.ctx.close();
  const dark = THEME === 'dark' ? '-dark' : '';
  for (const [width, height] of SIZES) {
    const { ctx, page } = await L.open(browser, base, token, { width, height }, 'Harbour Look Shop (demo)', '/accounts.html#todo', '.titlebar');
    if (THEME) await page.addInitScript((theme) => { try { localStorage.setItem('cb_theme', theme); } catch (e) { /* no store */ } }, THEME);
    await page.addInitScript(() => { window.CB_BOOKS_DRAWN = true; window.CB_BANK_ONE = true; }); /* the site's two switches, as a person sees the pages */
    await page.reload({ waitUntil: 'domcontentloaded' }); /* the switches are read as the page loads; every page after this is reached by the menu, without a reload */
    for (const view of (width === 1138 ? ['bank', 'daybook', 'ledgers', 'bankrules', 'dues', 'receivables', 'payables', 'gstclose'] : PAGES)) {
      if (ASKED.length && !ASKED.includes(view)) continue;
      try {
        const byMenu = await page.evaluate((id) => { const entry = document.querySelector('[data-testid="acc-nav-' + id + '"]'); if (entry) entry.click(); return !!entry; }, view); /* the page's own menu entry, pressed as a person does */
        if (!byMenu) {
          await page.goto('about:blank'); /* no menu entry: opened from its address, on a fresh page */
          await page.goto(base + '/accounts.html#' + view, { waitUntil: 'domcontentloaded' });
        }
        await page.waitForTimeout(1200);
        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        await page.waitForFunction(() => { const body = document.getElementById('content') || document.body; return !body.querySelector('.bk-skel, [aria-busy="true"]') && !/Reading|Loading/.test(body.innerText); }, null, { timeout: 15000 }).catch(() => console.log('STILL READING ' + view));
        await page.waitForTimeout(800);
        console.log('PAGE ' + width + ' ' + view + ' ' + JSON.stringify(await page.evaluate(measure)));
        if (byMenu && (await page.locator('[data-testid="way-back"]:visible').count())) { failed++; console.log('BACK ' + width + ' ' + view + ' a page opened from the menu shows a way back'); }
        await page.screenshot({ path: path.join(OUT, width + '-' + view + dark + '.png') });
        if (view === 'lock') console.log('LOCKBOX ' + width + ' ' + JSON.stringify(await page.evaluate(() => { const box = document.querySelector('.lk-box'); return box ? { shown: box.clientHeight, whole: box.scrollHeight, bottom: Math.round(box.getBoundingClientRect().bottom), window: innerHeight } : null; })));
        if (width === 390 && (view === 'daybook' || view === 'ledgers')) { /* one line opened: the opened box, its green head and the labels on it */
          const press = page.locator('#bk_body [data-cbo-press]:visible').first();
          if (await press.count()) { await press.click(); await page.waitForTimeout(1500); await page.screenshot({ path: path.join(OUT, width + '-' + view + '-open' + dark + '.png') }); }
        }
        const cut = await page.evaluate(() => Object.keys(window.CBCUT || {}));
        if (cut.length) console.log('CUT ' + width + ' ' + view + ' ' + cut.join(' '));
        if (width !== 1138 && process.env.LOOK_MENUS === '1') await menus(page, width, view);
      } catch (failure) { failed++; console.log('PAGE ' + width + ' ' + view + ' FAILED ' + failure.message.split('\n')[0].slice(0, 160)); }
    }
    await ctx.unrouteAll({ behavior: 'ignoreErrors' });
    await ctx.close();
    const mine = [token, 'Harbour Look Shop (demo)'], theirs = firm ? [firm, 'Harbour Accounting (demo)'] : null;
    const others = [[mine, '/index.html', 'home'], [mine, '/network.html#work', 'clientwork-none']].concat(theirs ? [[theirs, '/index.html', 'home-firm'], [theirs, '/network.html#work', 'clientwork-firm']] : []);
    if (theirs) for (const view of ['bankrules', 'gstclose']) others.push([theirs, '/accounts.html?acting=' + JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).identity_id + '#' + view, 'acting-' + view]); /* the accountant on the client's books */
    others.push([mine, '/app.html', 'home-app']);
    for (const [[who, name], address, label] of others) {
      if (ASKED.length && !ASKED.includes(label)) continue;
      try {
        const { ctx: context, page: other } = await L.open(browser, base, who, { width, height }, name, address, 'body', 'attached'); /* Home's body has no box of its own: it is waited for, not seen */
        if (THEME) { await other.addInitScript((theme) => { try { localStorage.setItem('cb_theme', theme); } catch (e) { /* no store */ } }, THEME); await other.reload({ waitUntil: 'load' }); }
        await other.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        await other.waitForTimeout(2500);
        await other.screenshot({ path: path.join(OUT, width + '-' + label + dark + '.png') });
        console.log('PAGE ' + width + ' ' + label + ' drawn');
        await context.unrouteAll({ behavior: 'ignoreErrors' }); /* Home still asks the server when it is closed */
        await context.close();
      } catch (failure) { failed++; console.log('PAGE ' + width + ' ' + label + ' FAILED ' + failure.message.split('\n')[0].slice(0, 160)); }
    }
  }
  if (!ASKED.length || ASKED.includes('bigentry')) { /* the Day book with a hard entry opened: five lines, a long ledger name, amounts in the millions. Posted last, so no other picture holds it */
    try {
      const list = await need('accounts', await L.call('GET', '/api/books/accounts', token)), all = list.accounts || list.items || list;
      const code = (pattern) => (all.find((one) => pattern.test(one.name)) || {}).code;
      const long = await need('long ledger', await L.call('POST', '/api/books/accounts', token, { name: 'Repairs and maintenance of delivery vehicles and cold room equipment', parent_code: (all.find((one) => String(one.code) === '6010') || {}).parent_code }));
      const longCode = long.code || (long.account && long.account.code);
      await need('big entry', await L.call('POST', '/api/books/entries', token, { date: '2026-12-31', narration: 'Year end settlement of vehicles, rent and capital brought in', lines: [{ account: longCode, dr: 1000000 }, { account: '1500', dr: 1000000 }, { account: code(/rent(?!.*received)/i), dr: 250000.5 }, { account: code(/^sales|sales/i), cr: 2000000 }, { account: code(/capital/i), cr: 250000.5 }] }));
      for (const [width, height] of [[1366, 768], [390, 844], [360, 780]]) {
        const { ctx, page } = await L.open(browser, base, token, { width, height }, 'Harbour Look Shop (demo)', '/accounts.html#todo', '.titlebar');
        await page.addInitScript(() => { window.CB_BOOKS_DRAWN = true; window.CB_BANK_ONE = true; });
        await page.goto('about:blank');
        await page.goto(base + '/accounts.html#daybook', { waitUntil: 'domcontentloaded' });
        await page.locator('#bk_body [data-cbo-press], #bk_body tr.dbd-l').first().waitFor({ timeout: 20000 });
        await page.locator('#bk_body tr.dbd-l').first().click();
        await page.locator('#bk_body .cbx-lines').first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(OUT, width + '-daybook-big-open' + dark + '.png') });
        const cutAmounts = await page.evaluate(() => [...document.querySelectorAll('[data-testid="dbd-table"] td.num')].filter((cell) => cell.scrollWidth > cell.clientWidth).map((cell) => cell.innerText));
        console.log('AMOUNTS CUT ' + width + ' ' + JSON.stringify(cutAmounts));
        if (cutAmounts.length) failed++; /* a figure in the millions is read whole */
        console.log('BIG ' + width + ' ' + JSON.stringify(await page.evaluate(() => { const table = document.querySelector('#bk_body .cbx-lines'), seen = (node) => node.getBoundingClientRect(); return { heads: [...table.querySelectorAll('th')].map((one) => one.innerText + ' ' + Math.round(seen(one).right)), lines: table.tBodies[0].rows.length, right: Math.round(seen(table).right), window: innerWidth, wider: document.querySelector('[data-testid="dbd-body"]').scrollWidth - document.querySelector('[data-testid="dbd-body"]').clientWidth }; })));
        await ctx.unrouteAll({ behavior: 'ignoreErrors' });
        await ctx.close();
      }
    } catch (failure) { failed++; console.log('BIG FAILED ' + failure.message.split('\n')[0].slice(0, 200)); }
  }
  if (ASKED.includes('partyname')) { /* asked by name: a supplier with a long name on the Parties list; the row's arrow stands beside the name, never over it */
    try {
      await need('supplier', await L.call('POST', '/api/relationships/suppliers', token, { name: 'Copper Bend Supplies and Hardware (demo)' }));
      for (const [width, height] of SIZES) {
        const { ctx, page } = await L.open(browser, base, token, { width, height }, 'Harbour Look Shop (demo)', '/crm.html', '[data-testid="crm-name"]');
        await page.screenshot({ path: path.join(OUT, width + '-partyname.png') });
        const covered = await page.evaluate(() => [...document.querySelectorAll('[data-testid="crm-name"]')].filter((name) => {
          const row = name.closest('.cbl-row'), arrow = row && row.querySelector('.cbl-tw');
          if (!arrow) return false;
          const a = arrow.getBoundingClientRect(), b = name.getBoundingClientRect();
          return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        }).map((name) => name.innerText));
        console.log('COVERED ' + width + ' ' + JSON.stringify(covered));
        if (covered.length) failed++;
        await ctx.unrouteAll({ behavior: 'ignoreErrors' });
        await ctx.close();
      }
    } catch (failure) { failed++; console.log('PARTYNAME FAILED ' + failure.message.split('\n')[0].slice(0, 200)); }
  }
  await browser.close();
  console.log('walk look-pictures: ' + failed + ' page(s) failed at width(s) ' + SIZES.map((size) => size[0]).join(' '));
  process.exit(failed ? 1 : 0);
})().catch((failure) => { console.log('walk look-pictures stopped: ' + (failure.stack || failure)); process.exit(1); });
