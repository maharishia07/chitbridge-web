#!/usr/bin/env node
/**
 * e2e/walk-ledger-window-room.cjs — the ledger's window: nothing of the control chart is drawn over the count, the calendar or the list, at 1138x640, 1366x768 and 390, light and dark, by date and grouped by month.
 *
 * OWNS      the measure of the chart's DRAWING (not only its box, which may be lower than what it draws) against the parts under it
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

/* eight rent entries in each of July to November 2026, 100.00 to 170.00: 1,080.00 a month, 5,400.00 in all */
const LINES = [];
for (let month = 7; month <= 11; month++) {
  [2, 5, 9, 12, 16, 19, 23, 26].forEach((day, n) => LINES.push({ date: '2026-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0'), what: 'Rent, part ' + (n + 1), ref: 'MJ/2026-27/' + String(month * 100 + n + 1).padStart(6, '0'), dr_minor: 10000 + n * 1000, cr_minor: 0, party_name: n % 4 === 0 ? 'Kelpfield Charters and Marine Moorings Supplies of Saltbush Cove (demo)' : null }));
}
const SUM = 540000;
const RENT = { code: '6010', name: 'Rent', role: 'x', amount_minor: SUM, prior_minor: 0, change_bp: 0, share_bp: 10000, prior_share_bp: null };
const PL = {
  currency: 'AUD', from: '2026-07-01', to: '2026-11-30', income: [], expense: [], total_income_minor: 0, total_expense_minor: SUM, profit_minor: -SUM, profit_share_bp: 0, total_income_share_bp: 0, total_expense_share_bp: 10000,
  period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-11-30' }, presets: [{ id: 'ytd', label: 'This year to date' }], compare: null,
  by_line: { income: [], expense: [{ line: 'other', label: 'Other expenses', side: 'expense', amount_minor: SUM, prior_minor: 0, change_bp: 0, share_bp: 10000, accounts: [RENT] }] }
};

function answer(route) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, PL);
  if (/^\/api\/books\/ledger\//.test(p)) return J(route, 200, books.ledger('6010', 'Rent', LINES, { currency: 'AUD', closing_minor: SUM }));
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/* in the page: every drawn mark of the chart against the boxes of the parts that stand under or beside it */
const overlaps = () => {
  const sheet = document.getElementById('lw_sheet');
  const marks = Array.from(sheet.querySelectorAll('svg.cbctl-plot circle, svg.cbctl-plot text, svg.cbctl-plot line, svg.cbctl-plot rect'))
    .filter((node) => !/hit/.test(node.getAttribute('class') || ''))
    .map((node) => node.getBoundingClientRect()).filter((r) => r.width || r.height);
  const parts = { count: '[data-testid="ledger-window-count"]', calendar: '.bgc-cal', list: '.bgc-list' };
  const out = { marks: marks.length };
  Object.keys(parts).forEach((name) => {
    const node = sheet.querySelector(parts[name]), box = node && node.getBoundingClientRect();
    out[name] = !box || !box.height ? 'not shown' : marks.filter((r) => r.right > box.left + 1 && r.left < box.right - 1 && r.bottom > box.top + 1 && r.top < box.bottom - 1).length;
  });
  return out;
};

/* the row under the title: no button lies over another, and the entry numbers are whole */
const rowButtons = () => {
  const sheet = document.getElementById('lw_sheet');
  const shown = Array.from(sheet.querySelectorAll('.lw-bar button')).filter((node) => node.getClientRects().length).map((node) => ({ words: node.textContent.trim(), box: node.getBoundingClientRect() }));
  const covered = [];
  shown.forEach((one, at) => shown.slice(at + 1).forEach((two) => {
    if (one.box.right > two.box.left + 1 && one.box.left < two.box.right - 1 && one.box.bottom > two.box.top + 1 && one.box.top < two.box.bottom - 1) covered.push(one.words + ' / ' + two.words);
  }));
  const cut = Array.from(sheet.querySelectorAll('.lw-row .lw-ref')).filter((node) => node.getClientRects().length && node.scrollWidth > node.clientWidth + 1).length;
  return { buttons: shown.length, covered, cut };
};
/* in the page: the open list of Group against its own button */
const underButton = () => {
  const button = document.querySelector('#lw_sheet [data-testid="ledger-window-group-by"]'), list = button.nextElementSibling.getBoundingClientRect(), from = button.getBoundingClientRect();
  /* a popup that stands in the row (no list styles on the page) is as small and as near as a real one: it must lie OVER the page, and the row must keep its height */
  return { width: Math.round(list.width), gap: Math.round(list.top - from.bottom), left: Math.round(list.left - from.left), position: getComputedStyle(button.nextElementSibling).position, row: Math.round(button.closest('.lw-bar').getBoundingClientRect().height) };
};
/* in the page: every pane behind the open list is scrolled, then the list is measured again. A list laid over the window (position fixed) is allowed only if it goes with its button, or shuts */
const scrolledBehind = () => new Promise((done) => {
  const button = document.querySelector('#lw_sheet [data-testid="ledger-window-group-by"]'), popup = button.nextElementSibling, was = button.getBoundingClientRect().top;
  const panes = [document.scrollingElement, ...document.querySelectorAll('#lw_sheet, #lw_sheet *')].filter((pane) => !popup.contains(pane) && pane.scrollHeight > pane.clientHeight + 8 && (pane === document.scrollingElement || /auto|scroll/.test(getComputedStyle(pane).overflowY)));
  panes.forEach((pane) => { pane.scrollTop += 80; pane.dispatchEvent(new Event('scroll')); });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const open = !popup.hidden && popup.getClientRects().length > 0, list = popup.getBoundingClientRect(), from = button.getBoundingClientRect();
    done({ panes: panes.length, buttonMoved: Math.round(from.top - was), open, gap: Math.round(list.top - from.bottom), left: Math.round(list.left - from.left) });
  }));
});

W.run('ledger-window-room', async (w) => {
  for (const vp of [{ width: 1138, height: 640 }, { width: 1366, height: 768 }, { width: 1423, height: 800 }, { width: 1536, height: 864 }, { width: 390, height: 844 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'ledgerwin,ledgergroup'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
    await page.goto(w.base + '/accounts.html#pl');
    for (const [group, theme] of [['date', 'light'], ['month', 'light'], ['date', 'dark'], ['month', 'dark']]) {
      await w.step(vp.width + '-' + group + '-' + theme, 'the chart draws over nothing, by ' + group + ', ' + theme + ', at ' + vp.width + 'x' + vp.height, async () => {
        errs.length = 0;
        if (!(await page.locator('#lw_sheet').count())) {
          await page.waitForSelector('[data-testid="pl-table"]', { timeout: 30000 });
          await page.locator('[data-testid="pl-table"] button.bk-dl', { hasText: 'Rent' }).first().click({ timeout: 8000 });
          await page.waitForSelector('[data-testid="ledger-window-row"]', { timeout: 15000 });
        }
        await page.evaluate((name) => { localStorage.setItem('cb_theme', name); window.CBAvatar.apply(); }, theme); /* a theme is the avatar's variables, not the attribute alone */
        await page.locator('[data-testid="ledger-window-group-by"]').click({ timeout: 8000 });
        await page.locator('[data-testid="ledger-window-group-by-' + (group === 'date' ? 'none' : group) + '"]').click({ timeout: 8000 });
        await page.waitForTimeout(700);
        const seen = await page.evaluate(overlaps);
        await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-' + group + '-' + theme + '.png') });
        if (production.length) throw new Error('a request went to a production host');
        const clear = ['count', 'calendar', 'list'].every((name) => seen[name] === 0 || seen[name] === 'not shown');
        return { ok: seen.marks > 10 && clear && !errs.length, saw: JSON.stringify(seen) + (errs.length ? ' error ' + errs[0].slice(0, 120) : '') };
      });
    }
    await w.step(vp.width + '-row', 'no button of the row covers another, the list of Group stands under its button, at ' + vp.width + 'x' + vp.height, async () => {
      const row = await page.evaluate(rowButtons);
      let list = null, after = null;
      if (vp.width > 640) {
        await page.locator('[data-testid="ledger-window-group-by"]').click({ timeout: 8000 });
        list = await page.evaluate(underButton);
        await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-row.png') });
        after = await page.evaluate(scrolledBehind);
        await page.keyboard.press('Escape');
      }
      const under = !list || (/^(absolute|fixed)$/.test(list.position) && list.row < 60 && list.width < 320 && list.gap >= 0 && list.gap < 12 && Math.abs(list.left) < 4);
      const holds = !after || !after.open || (after.gap >= 0 && after.gap < 12 && Math.abs(after.left) < 4);
      return { ok: row.buttons >= 3 && !row.covered.length && !row.cut && under && holds, saw: JSON.stringify({ row, list, after }) };
    });
    await w.step(vp.width + '-rows', 'not grouped: a long name and a long entry number stand whole, and a heading orders the list and turns it over, at ' + vp.width + 'x' + vp.height, async () => {
      await page.locator('[data-testid="ledger-window-group-by"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-group-by-none"]').click({ timeout: 8000 });
      await page.waitForTimeout(400);
      const row = await page.evaluate(rowButtons);
      await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-rows.png') });
      /* on a phone the headings are not drawn: the order is the one kept */
      let orders = [];
      if (vp.width > 620) {
        const amounts = () => page.$$eval('#lw_sheet .lw-row .num', (nodes) => nodes.map((node) => Number(node.textContent.replace(/[^0-9.]/g, ''))));
        await page.locator('[data-testid="ledger-window-col-amount"]').click({ timeout: 8000 });
        await page.waitForTimeout(300);
        const down = await amounts();
        await page.locator('[data-testid="ledger-window-col-amount"]').click({ timeout: 8000 });
        await page.waitForTimeout(300);
        const up = await amounts();
        orders = [down[0] > down[down.length - 1], up[0] < up[up.length - 1]];
        await page.locator('[data-testid="ledger-window-col-date"]').click({ timeout: 8000 });
        await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-sort.png') });
      }
      const stands = await page.locator('#lw_sheet').count();
      return { ok: orders.every(Boolean) && stands === 1 && !row.cut, saw: JSON.stringify({ orders, stands, cut: row.cut }) };
    });
    await w.step(vp.width + '-filters', 'At least 150.00 keeps three of the eight a month, says so on a chip, and its × gives them back, at ' + vp.width + 'x' + vp.height, async () => {
      const count = () => page.locator('[data-testid="ledger-window-count"]').textContent();
      await page.locator('[data-testid="ledger-window-filters"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-over"]').fill('150');
      await page.locator('[data-testid="ledger-window-over"]').press('Tab');
      await page.waitForTimeout(400);
      const narrowed = await count();
      const chips = await page.locator('#lw_sheet .cbl-fchip').allTextContents();
      const days = await page.locator('#lw_sheet .cbdays').count();
      await page.locator('[data-testid="ledger-window-twins"]').click({ timeout: 8000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-filters-twins.png') });
      /* the two filters' presses are one pill, the date box stands like the amount boxes, and the holiday list is not left "reading" */
      const look = await page.evaluate(() => {
        const sheet = document.getElementById('lw_sheet'), css = (node) => getComputedStyle(node);
        const twins = sheet.querySelector('[data-testid="ledger-window-twins"]'), week = sheet.querySelector('[data-days-week]'), date = sheet.querySelector('input[data-days="day"]');
        return { twins: [twins.getAttribute('aria-pressed'), css(twins).borderRadius, css(twins).fontWeight], week: css(week).borderRadius, date: date ? css(date).borderRadius : 'no box', holiday: sheet.querySelector('.cbdays').textContent };
      });
      if (look.twins[0] !== 'true' || look.twins[2] !== '700' || look.twins[1] !== look.week || look.date !== '999px' || /Reading the holiday list/.test(look.holiday)) return { ok: false, saw: JSON.stringify(look) };
      await page.locator('[data-testid="ledger-window-twins"]').click({ timeout: 8000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-filters.png') });
      await page.locator('[data-testid="ledger-window-filters"]').click({ timeout: 8000 });
      await page.locator('#lw_sheet [data-cbtr-remove="over"]').click({ timeout: 8000 });
      await page.waitForTimeout(400);
      const whole = await count();
      /* HAND: 100.00 to 170.00 in eight steps, so 150.00, 160.00 and 170.00 a month: 15 entries, 2,400.00 */
      return { ok: /15 of 40 entries/.test(narrowed) && /2,400\.00/.test(narrowed) && chips.length === 1 && days === 1 && /Shown 40 of 40/.test(whole), saw: JSON.stringify({ narrowed, chips, days, whole }) };
    });
    /* HAND: eight entries a month, 1,080.00; September alone, then August by its name under the points, then one day */
    await w.step(vp.width + '-when', 'a month in Filters, a month under the points and a pressed day each keep their entries, with a label, at ' + vp.width + 'x' + vp.height, async () => {
      const count = () => page.locator('[data-testid="ledger-window-count"]').textContent();
      const chips = () => page.locator('#lw_sheet .cbl-fchip').allTextContents();
      const unchip = async (key) => { await page.locator('#lw_sheet [data-cbtr-remove="' + key + '"]').click({ timeout: 8000 }); await page.waitForTimeout(400); };
      const seen = {};
      await page.locator('[data-testid="ledger-window-filters"]').click({ timeout: 8000 });
      await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-when-panel.png') });
      await page.locator('[data-testid="ledger-window-when-2026-09"]').click({ timeout: 8000 });
      await page.waitForTimeout(600);
      await page.locator('[data-testid="ledger-window-filters"]').click({ timeout: 8000 });
      seen.month = [await count(), await chips()];
      await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-when-month.png') });
      await unchip('when');
      await page.locator('#lw_sheet [data-cbctl-month="2026-08"]').click({ timeout: 8000 });
      await page.waitForTimeout(600);
      seen.name = [await count(), await chips()];
      await unchip('when');
      await page.locator('#lw_sheet [data-cbcal-day="2026-08-12"]').click({ timeout: 8000 });
      await page.waitForTimeout(600);
      seen.day = [await count(), await chips()];
      await unchip('day');
      seen.back = await count();
      await page.locator('[data-testid="ledger-window-filters"]').click({ timeout: 8000 });
      await page.locator('[data-testid="ledger-window-when-year"]').click({ timeout: 8000 });
      await page.waitForTimeout(900);
      seen.year = [await count(), await page.locator('#lw_sheet').getAttribute('data-read-ms')];
      await page.locator('[data-testid="ledger-window-filters"]').click({ timeout: 8000 });
      await unchip('when');
      return { ok: /Shown 8 of 40/.test(seen.month[0]) && /Sep 2026/.test(seen.month[1].join()) && /Shown 8 of 40/.test(seen.name[0]) && /Aug 2026/.test(seen.name[1].join()) && /Shown 1 of 40/.test(seen.day[0]) && /Shown 40 of 40/.test(seen.back) && /Shown 40 of 40/.test(seen.year[0]) && !errs.length, saw: JSON.stringify(seen) + (errs[0] || '') };
    });
    /* every ground is a mix of theme tokens: Cream and Dark are judged, Terminal and High Contrast Dark are for the pictures */
    await w.step(vp.width + '-themes', 'the chart stands in its frame on each theme, at ' + vp.width + 'x' + vp.height, async () => {
      const seen = {};
      for (const name of ['cream', 'dark', 'terminal', 'hcdark']) {
        await page.evaluate((theme) => { localStorage.setItem('cb_theme', theme); window.CBAvatar.apply(); }, name);
        await page.waitForTimeout(300);
        seen[name] = await page.evaluate(() => { const frame = getComputedStyle(document.querySelector('#lw_sheet .cbctl')); return [frame.borderTopWidth, frame.backgroundColor]; });
        await page.screenshot({ path: path.join(SHOTS, 'ledger-room-' + vp.width + '-theme-' + name + '.png') });
      }
      return { ok: seen.cream[0] === '1px' && seen.dark[0] === '1px' && seen.cream[1] !== seen.dark[1] && !errs.length, saw: JSON.stringify(seen) };
    });
    await ctx.close();
  }
});
