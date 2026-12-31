/* duesrow-walk.cjs - a walk of the one-line Dues page (public/app/place-duesrow.js over duesrow-rows.js) in a real browser: cream and dark, 1366 and 390. The page's own code; a stand-in API answers inside
 * the browser, nothing leaves it. Made-up shop in A$.
 * CARD      16-finance/collections
 * Each pass: the page is drawn · one header line, four figures, the list and its foot · a press on a figure keeps only those lines · a press on a line opens its bills with Receive and Remind ·
 * only the list scrolls · no sideways scroll · AA contrast of its words · its words go through the string layer (tx) · the suppliers' side, the calendar and How they pay are drawn ·
 * the old address of Payables opens the suppliers' side · off, the old page stands. Run on a server: node e2e/duesrow-walk.cjs
 */
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
const { ratio } = require('./lib/contrast.cjs');
const PUB = path.join(__dirname, '..', 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let pass = 0, fail = 0;
const ok = (held, words) => { if (held) { pass++; console.log('  ok  ' + words); } else { fail++; console.log('  XX  ' + words); } };

const names = ['Western Tidewater and Coastal Restoration Cooperative of the Northern Lagoon Moorings', 'Made-up Sailmakers'];
/* the stand-in shop holds one bill per customer and age box: its amount is the box's, its days the box's */
const DAYS = { d0_30: 12, d31_60: 45, over60: 95 };
const BAND = { not_due: 'not_due', d0_30: 'd0_30', d31_60: 'd31_60', over60: 'd90_plus' };
const party = (at) => {
  const ages = { not_due: at === 1 ? 4000000 : 0, d0_30: at % 3 === 0 ? 3000 + at : 0, d31_60: at % 3 === 2 ? 2000 + at : 0, over60: at % 3 === 1 && at !== 1 ? 1000 + at : 0 };
  if (at === 5) ages.over60 = 500; /* one customer with bills in two boxes: under the younger box its days must be that box's, not the oldest bill's */
  const late = ages.d0_30 + ages.d31_60 + ages.over60, owed = late + ages.not_due;
  const age_days = { d0_30: ages.d0_30 ? DAYS.d0_30 : null, d31_60: ages.d31_60 ? DAYS.d31_60 : null, over60: ages.over60 ? DAYS.over60 : null };
  return { age_days, party_id: 'c' + at, party_no: 'P-' + at, name: names[at] || 'Made-up Trader ' + at, side: 'customer', balance_minor: owed, age_minor: ages, late_minor: late, days_late: late ? DAYS[ages.over60 ? 'over60' : ages.d31_60 ? 'd31_60' : 'd0_30'] : null,
    oldest_due: late ? '2026-11-01' : '2027-01-03', needs: { parties: 0, bills: 0, disputed: 0, query: 0, held: 0, overridden: 0, no_tax_invoice: 0, no_terms: 0, overdue: 0, overdue_minor: 0 },bill_nos: ['B-' + at], follow_up: { not_due: 0, d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0, worst: null, no_terms_minor: 0, terms: 'ok' }, pattern: { paid: [], open: [], usual_days: null, tone: 'no_history' } };
};
const PARTIES = Array.from({ length: 40 }, (_, at) => party(at));
const figure = (key) => ({ count: PARTIES.filter((one) => one.age_minor[key]).length, minor: PARTIES.reduce((sum, one) => sum + one.age_minor[key], 0) });
const TOTALS = { not_due: figure('not_due'), d0_30: figure('d0_30'), d31_60: figure('d31_60'), over60: figure('over60') };
const PAY = { money_minor: 550000, cheques_counted: true, rows: [{ kind: 'bill', ref: 'q', party_id: 's1', name: 'Made-up Wholesale', bill_no: 'MW-501', due_date: '2027-01-05', amount_minor: 3000000, after_minor: -2450000, tile: 'month' }],
  next: null, held: [], tiles: { late: { count: 0, minor: 0 }, week: { count: 0, minor: 0 }, month: { count: 1, minor: 3000000 }, later: { count: 0, minor: 0 } } };
function billsOf(url) {
  const id = url.pathname.split('/')[4], band = url.searchParams.get('band'), held = PARTIES.filter((one) => one.party_id === id)[0];
  const bills = ['over60', 'd31_60', 'd0_30', 'not_due'].filter((key) => held && held.age_minor[key] && (!band || BAND[key] === band))
    .map((key) => ({ ref: id + key, bill_no: 'INV-' + id + '-' + key, date: '2026-10-01', due_date: '2026-11-15', days_overdue: key === 'not_due' ? null : DAYS[key], band: BAND[key], owed_minor: held.age_minor[key], chit_id: 'ch-' + id }));
  return { bills, total: bills.length };
}
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/* the stand-in's customers: 40, or as many as a case asks for, with their four figures */
const shopOf = (count) => {
  const parties = Array.from({ length: count }, (_, at) => party(at));
  const of = (key) => ({ count: parties.filter((one) => one.age_minor[key]).length, minor: parties.reduce((sum, one) => sum + one.age_minor[key], 0) });
  return { parties, totals: { not_due: of('not_due'), d0_30: of('d0_30'), d31_60: of('d31_60'), over60: of('over60') } };
};
let shop = { parties: PARTIES, totals: TOTALS };

/* where the total line, the line above it and "Show more" stand against the part of the list that can be seen, after the list's own scroll box is put at `at` (0 start, 0.5 middle, 1 end) */
const totalAt = (page, at) => page.evaluate((share) => {
  const pane = document.querySelector('.duesrow .dr-pane');
  const scrolls = [pane, ...pane.querySelectorAll('*')].filter((box) => /auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 2);
  scrolls.forEach((box) => { box.scrollTop = Math.round((box.scrollHeight - box.clientHeight) * share); });
  const rect = (node) => node.getBoundingClientRect();
  const totals = pane.querySelectorAll('.cbl-row.cbl-total'), total = totals[0], lines = pane.querySelectorAll('.cbl-row:not(.cbl-total)');
  const more = pane.querySelector('[data-testid^="cbl-more-"] button'), last = lines[lines.length - 1];
  const seen = rect(pane), top = Math.max(seen.top, 0), bottom = Math.min(seen.bottom, window.innerHeight), own = total && rect(total);
  const crosses = (node) => !!node && !!own && rect(node).bottom > own.top + 1 && rect(node).top < own.bottom - 1;
  return { totals: totals.length, scrolls: scrolls.length, inside: !!own && own.top >= top - 1 && own.bottom <= bottom + 1, onLast: share === 1 && crosses(last), onMore: share === 1 && crosses(more), more: !!more,
    lastCard: !!own && !!last && own.top >= rect(last).bottom - 1 && getComputedStyle(total).position !== 'sticky', box: own ? [Math.round(own.top), Math.round(own.bottom), Math.round(top), Math.round(bottom)] : null };
}, at);

let unreadable = false;
function answer(route) {
  const name = new URL(route.request().url()).pathname;
  if (name === '/api/entities/me') return json(route, 200, { entity: { display_name: 'Look Shop (made up)', currency_code: 'AUD', ledger_on: true } });
  if (name === '/api/books/health') return json(route, 200, books.health({ currency: 'AUD', waiting: [] }));
  if (name === '/api/books/dues' && unreadable) return json(route, 500, { error: 'INTERNAL', message: 'refused by this walk' });
  if (name === '/api/books/dues') return json(route, 200,Object.assign(books.dues(shop.parties, { asOf: '2026-12-27', currency: 'AUD' }), { currency: 'AUD', band_totals: shop.totals, pay_list: PAY, side_net: { customer: { paid_ahead_minor: 50000, owed_minor: 1, net_minor: 1 }, supplier: { paid_ahead_minor: 0, owed_minor: 0, net_minor: 0 } } }));
  if (/^\/api\/books\/party\/[^/]+\/bills$/.test(name)) return json(route, 200, billsOf(new URL(route.request().url())));
  if (name === '/api/books/accounts') return json(route, 200, { accounts: [] });
  if (name.startsWith('/api/books')) return json(route, 404, { error: 'not served by this walk', message: 'not served by this walk' });
  return json(route, 200, route.request().method() === 'GET' ? {} : { ok: true });
}

/* the words inside the page's own box below AA against the first painted ground behind them; lib/contrast does the maths */
async function faint(page) {
  const seen = await page.evaluate(() => {
    const hex = (text) => { const found = (text.replace('srgb', '').match(/[\d.]+/g) || []).map(Number); const rgb = text.startsWith('color(') ? found.slice(0, 3).map((v) => v * 255) : found.slice(0, 3); return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };
    const ground = (node) => { for (let at = node; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor; const parts = c.match(/[\d.]+/g) || []; if (c !== 'transparent' && (c.startsWith('color(') || parts.length < 4 || Number(parts[3]) > 0.5)) return hex(c); } return '#ffffff'; };
    return Array.from(document.querySelectorAll('.duesrow *'))
      .filter((node) => !node.closest('[disabled],option') && node.getClientRects().length && Array.from(node.childNodes).some((n) => n.nodeType === 3 && /[A-Za-z0-9]/.test(n.textContent)))
      .map((node) => ({ words: node.textContent.trim().slice(0, 30), ink: hex(getComputedStyle(node).color), ground: ground(node) }));
  });
  return seen.filter((one) => !(ratio(one.ink, one.ground) >= 4.5)).map((one) => one.words + ' ' + one.ink + ' on ' + one.ground);
}

const token = () => { const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return part({ alg: 'none' }) + '.' + part({ identity_id: 'ent-L', identity_type: 'entity', exp: 4102444800 }) + '.x'; };

async function open(browser, base, size, theme, words, hash, thrown) {
  const context = await browser.newContext({ viewport: size, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await context.route('**/api/**', (r, request) => answer(C.wrap(r), request));
  await context.addInitScript((given) => {
    localStorage.setItem('cb_sess', JSON.stringify(given.session));
    localStorage.setItem('cb_books_form', given.words);
    localStorage.setItem('cb_theme', given.theme);
  }, { session: { token: token(), role: 'entity', name: 'Look', entity: 'Look Shop' }, theme, words });
  const page = await context.newPage();
  page.on('pageerror', (failure) => thrown.push(failure.message));
  await page.goto(base + '/accounts.html' + hash);
  return { context, page };
}
const show = async (page, view) => {
  await page.waitForSelector('[data-testid="acc-nav-' + view + '"]', { state: 'attached', timeout: 20000 });
  await page.evaluate((id) => document.querySelector('[data-testid="acc-nav-' + id + '"]').click(), view);
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((request, reply) => {
    const file = path.join(PUB, decodeURIComponent(request.url.split('?')[0]));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { reply.writeHead(404); return reply.end('no'); }
    reply.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(reply);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch(), thrown = [];
  const served = new Set();
  server.on('request', (request) => served.add('public' + request.url.split('?')[0]));
  for (const size of [{ width: 1366, height: 768 }, { width: 1138, height: 610 }, { width: 390, height: 844 }]) {
    for (const theme of ['cream', 'dark']) {
      const tag = '@' + size.width + ' ' + theme;
      const { context, page } = await open(browser, base, size, theme, 'duesrow', '', thrown);
      await show(page, 'dues');
      const drawn = await page.waitForSelector('[data-testid="duesrow-list"]', { timeout: 20000 }).then(() => true, () => false);
      ok(drawn, tag + ': the page is drawn');
      if (!drawn) { await context.close(); continue; }
      ok(await page.locator('[data-testid^="tile-"]').count() === 4, tag + ': four figures');
      ok(await page.locator('[data-testid="acc-nav-receivables"], [data-testid="acc-nav-payables"]').count() === 0, tag + ': Receivables and Payables are not in the menu');
      ok(await page.locator('.duesrow .cbl-row [data-pay], .duesrow .cbl-row [data-remind]').count() === 0, tag + ': no buttons in the rows');
      ok(await page.evaluate(() => document.documentElement.scrollWidth) <= size.width, tag + ': no sideways scroll');
      if (size.width > 700) {
        ok(await page.evaluate(() => {
          const pane = document.querySelector('.duesrow .dr-pane');
          const still = (box) => box.scrollHeight <= box.clientHeight + 2;
          for (let at = pane.parentElement; at; at = at.parentElement) if (/auto|scroll/.test(getComputedStyle(at).overflowY) && !still(at)) return false;
          return [pane, ...pane.querySelectorAll('*')].some((box) => /auto|scroll/.test(getComputedStyle(box).overflowY) && !still(box)) && still(document.scrollingElement);
        }), tag + ': only the list scrolls');
        const middles = await page.locator('[data-testid="duesrow-head"] :is(select, input, button):visible').evaluateAll((all) => all.map((one) => { const at = one.getBoundingClientRect(); return { middle: Math.round(at.top + at.height / 2), right: Math.round(at.right) }; }));
        ok(middles.length === 7 && middles.every((one) => Math.abs(one.middle - middles[0].middle) <= 4 && one.right <= size.width), tag + ': the seven controls (the seventh is Open large) stand on one row, inside the window (' + JSON.stringify(middles) + ')');
      }
      await page.screenshot({ path: path.join(SHOTS, 'duesrow-list-' + size.width + '-' + theme + '.png') });
      /* THE SUM: the total under the list is the server's four figures together, and stands last, whichever column and whichever way it is sorted */
      const whole = 'A$' + (Object.values(TOTALS).reduce((sum, one) => sum + one.minor, 0) / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const foot = () => page.evaluate(() => { const rows = Array.from(document.querySelectorAll('.duesrow .cbl-row')), total = document.querySelector('[data-testid="duesrow-total"]'); return { total: total && total.textContent.trim(), last: !!rows.length && rows[rows.length - 1].classList.contains('cbl-total') }; });
      for (const key of ['name', 'name', 'owed', 'owed', 'days', 'days']) {
        const head = page.locator('.duesrow [data-sort="' + key + '"]');
        if (!await head.count() || !await head.first().isVisible()) continue; /* a phone draws cards, without sort heads */
        await head.first().click();
        const seen = await foot();
        ok(seen.total === whole && seen.last, tag + ': sorted by ' + key + ', the total is the server\'s ' + whole + ' and stands last (' + JSON.stringify(seen) + ')');
      }
      const held = await foot();
      ok(held.total === whole, tag + ': the total is the server\'s ' + whole + ' (' + held.total + ')');
      await page.click('[data-testid="tile-d31_60"]');
      const lines = page.locator('.duesrow .cbl-row:not(.cbl-total)');
      ok(await lines.count() === TOTALS.d31_60.count, tag + ': a pressed figure keeps only its lines');
      const days = () => page.locator('[data-testid^="duesrow-days-c"]').allTextContents();
      await page.waitForFunction(() => { const cell = document.querySelector('[data-testid="duesrow-days-c5"]'); return !!cell && /45/.test(cell.textContent); }, null, { timeout: 10000 }).catch(() => {});
      ok((await days()).every((words) => words.trim() === '45'), tag + ': under a figure every line says the days of that box\'s bill, also for a customer with an older one');
      await lines.first().press('Enter');
      await page.waitForSelector('[data-testid="duesrow-bills"]', { timeout: 10000 }).catch(() => {});
      ok(await page.locator('[data-testid^="dues-pay-"]').count() === 1 && await page.locator('[data-testid^="dues-remind-"]').count() === 1 && await page.locator('[data-testid^="bill-open-"]').count() === 1, tag + ': by the keyboard, a line opens with Receive, Remind and Open the bill');
      const low = await faint(page);
      ok(low.length === 0, tag + ': AA contrast of its words' + (low.length ? ', too faint: ' + low.slice(0, 6).join(' | ') : ''));
      await page.screenshot({ path: path.join(SHOTS, 'duesrow-open-' + size.width + '-' + theme + '.png') });
      const pickMenu = async (name, value) => { await page.click('[data-testid="duesrow-' + name + '"]'); await page.click('[data-testid="duesrow-' + name + '-' + value + '"]'); }; /* the top row's menus are buttons */
      await pickMenu('view', 'pattern');
      ok(await page.locator('[data-testid="duesrow-pattern"]').count() === 1, tag + ': How they pay is drawn');
      await pickMenu('side', 'pay');
      const paySide = await page.locator('.duesrow').innerText();
      await page.screenshot({ path: path.join(SHOTS, 'duesrow-pay-' + size.width + '-' + theme + '.png') });
      ok(await page.locator('[data-testid="dues-s1"]').count() === 1 && /More than you have/.test(paySide), tag + ': the suppliers\' side says More than you have (lines s1: ' + await page.locator('[data-testid="dues-s1"]').count() + '; the page says: ' + paySide.replace(/\s+/g, ' ').slice(0, 260) + ')');
      const lowPay = await faint(page);
      ok(lowPay.length === 0, tag + ': AA contrast on the suppliers\' side' + (lowPay.length ? ', too faint: ' + lowPay.slice(0, 6).join(' | ') : ''));
      /* a supplier's "All entries" opens under the suppliers' control account, not the customers' */
      await page.evaluate(() => { window.__picked = null; window.bkTab = () => {}; window.bkLtPickParty = (id, control) => { window.__picked = [id, control]; }; });
      await page.locator('[data-testid="dues-s1"]').press('Enter');
      await page.locator('[data-testid="duesrow-ledger-s1"]').click({ timeout: 10000 }).catch(() => {});
      const picked = await page.evaluate(() => window.__picked);
      ok(JSON.stringify(picked) === '["s1","2100"]', tag + ': a supplier\'s All entries opens under Payables 2100 (' + JSON.stringify(picked) + ')');
      await pickMenu('view', 'calendar');
      for (let at = 0; at < 2 && await page.locator('[data-testid="duesrow-day-2027-01-05"]').count() === 0; at++) await page.click('[data-month="1"]');
      ok(await page.locator('[data-testid="duesrow-day-2027-01-05"].dr-has').count() === 1, tag + ': the calendar shows the bill on its due day');
      await page.screenshot({ path: path.join(SHOTS, 'duesrow-calendar-' + size.width + '-' + theme + '.png') });
      await context.close();
    }
  }
  /* THE TOTAL LINE with 40 and 70 customers: in sight from start to end on a desktop, over nothing; on a phone the last card */
  for (const count of [40, 70]) {
    shop = shopOf(count);
    for (const size of [{ width: 1366, height: 768 }, { width: 1138, height: 610 }, { width: 390, height: 844 }]) {
      const tag = '@' + size.width + ' ' + count + ' customers';
      const { context, page } = await open(browser, base, size, 'cream', 'duesrow', '', thrown);
      await show(page, 'dues');
      const drawn = await page.waitForSelector('.duesrow .cbl-row.cbl-total', { timeout: 20000 }).then(() => true, () => false);
      ok(drawn, tag + ': the list and its total are drawn');
      if (drawn && size.width > 700) {
        for (const share of [0, 0.5, 1]) {
          const seen = await totalAt(page, share);
          ok(seen.totals === 1 && seen.scrolls > 0 && seen.inside && !seen.onLast && !seen.onMore, tag + ': at ' + ['the start', 'the middle', 'the end'][share * 2] + ' one total, inside the visible list, over neither the last line nor Show more ' + JSON.stringify(seen));
          await page.screenshot({ path: path.join(SHOTS, 'duesrow-total-' + size.width + '-' + count + '-' + share * 2 + '.png') });
        }
      } else if (drawn) {
        const seen = await totalAt(page, 1);
        ok(seen.totals === 1 && seen.lastCard, tag + ': one total, and it is the last card ' + JSON.stringify(seen));
        await page.evaluate(() => { const total = document.querySelector('.duesrow .cbl-row.cbl-total'); if (total) total.scrollIntoView({ block: 'end' }); }); /* the list repaints on a phone: the line is found and scrolled in one step */
        await page.screenshot({ path: path.join(SHOTS, 'duesrow-total-' + size.width + '-' + count + '.png') });
      }
      await context.close();
    }
  }
  shop = { parties: PARTIES, totals: TOTALS };
  const marked = await open(browser, base, { width: 1366, height: 768 }, 'cream', 'duesrow', '', thrown);
  await marked.page.waitForFunction(() => typeof window.tx === 'function');
  await marked.page.evaluate(() => { const plain = window.tx; window.tx = (words) => '\u00a7' + plain(words); });
  await show(marked.page, 'dues');
  await marked.page.waitForSelector('[data-testid="duesrow-list"]', { timeout: 20000 }).catch(() => {});
  ok((await marked.page.locator('.duesrow').innerText()).split('\u00a7').length > 6, 'its words go through the string layer');
  await marked.context.close();
  const oldAddress = await open(browser, base, { width: 1366, height: 768 }, 'cream', 'duesrow', '#payables', thrown);
  ok(await oldAddress.page.waitForSelector('[data-testid="dues-s1"]', { timeout: 20000 }).then(() => true, () => false), 'the old address of Payables opens the suppliers\' side');
  await oldAddress.context.close();
  /* the doors from elsewhere are addresses: To do opens #receivables, Risk and the party page open #dues; on and off each must open a list of customers */
  for (const [hash, door] of [['#dues', 'Risk and the party page'], ['#receivables', 'To do']]) {
    for (const [words, drawn, said] of [['duesrow', '[data-testid="dues-c1"]', 'on'], ['none', '#bk_body .cbl-row', 'off']]) {
      const at = await open(browser, base, { width: 1366, height: 768 }, 'cream', words, hash, thrown);
      ok(await at.page.waitForSelector(drawn, { timeout: 20000 }).then(() => true, () => false), 'the door of ' + door + ' (' + hash + ') opens the customers, ' + said);
      await at.context.close();
    }
  }
  const off = await open(browser, base, { width: 1366, height: 768 }, 'cream', 'none', '', thrown);
  await show(off.page, 'dues');
  ok(await off.page.waitForSelector('[data-testid="dues-list"]', { timeout: 20000 }).then(() => true, () => false) && await off.page.locator('.duesrow').count() === 0, 'off, today\'s page stands');
  await off.context.close();
  /* dues that could not be read: said in words with a way to try again, and no list that looks like nobody owes */
  unreadable = true;
  const unread = await open(browser, base, { width: 390, height: 844 }, 'dark', 'duesrow', '', thrown);
  await show(unread.page, 'dues');
  ok(await unread.page.waitForFunction(() => /could not|couldn.t/i.test((document.getElementById('bk_body') || document.body).innerText), null, { timeout: 20000 }).then(() => true, () => false)
    && await unread.page.locator('[data-testid="duesrow-list"], [data-testid="duesrow-empty"]').count() === 0, 'dues that could not be read are said in words, with no list');
  await unread.context.close();
  unreadable = false;
  /* the walk ran the pages' own files, not a stand-in of them */
  for (const file of ['public/app/duesrow-rows.js', 'public/app/place-duesrow.js']) ok(served.has(file), 'the walk loaded ' + file);
  ok(thrown.length === 0, 'no page error: ' + thrown.slice(0, 3).join(' | '));
  await browser.close();
  server.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('  XX crashed ' + failure.stack); process.exit(1); });
