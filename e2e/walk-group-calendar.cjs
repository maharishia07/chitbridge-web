/* walk-group-calendar.cjs — the day grid from SAMPLE DATA (public/chart-sample.html#calendar), then its first real caller: the group board on the Accounts page (its CSS, its late scripts, the real board) with a stand-in API and 300 made-up lines.
 *  0  sample data: empty · one day · twelve months · large figures · holidays, closed days and flags, at 1366 and 390, light and dark: nothing clipped or sideways, AA, axe; a press lists the day's rows
 *     Screenshots: e2e/shots/calendar-sample-{1366,390}-{light,dark}.png
 *  1  switch off: the open group has no control and draws its lines as before; the AU pack gives the national holidays
 *  2  switch on: Lines | Calendar; 12 months on the page at 1366, one month per row at 390; nothing scrolls sideways; nothing clipped
 *  3  keyboard: one tab stop, arrows, week ends, a month, Enter presses a day and only that day's lines are listed; Show all days brings all back
 *  4  light and dark: AA contrast of every text, axe (WCAG 2.2 AA) on the board
 * Screenshots: e2e/shots/group-calendar-{1366,390}-{light,dark}.png
 */
'use strict';
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const serve = require('./lib/serve.cjs'), { measure } = require('./lib/theme-measure.cjs'), A = require('./lib/a11y-check.cjs');
const C = require('./lib/contract.cjs');
const SHOTS = path.join(__dirname, 'shots');
let fail = 0;
const ok = (c, m) => { if (!c) fail++; console.log((c ? '  ok  ' : '  XX  ') + m); };
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(Date.now() / 1000) + 3600 }, c)) + '.x'; }; /* clock-ok: a made-up token must not be expired */
const SESSION = { token: tok({ identity_id: 'ent-S', identity_type: 'entity' }), role: 'entity', name: 'Sam', entity: 'Sample Couriers' };

/** the real board over 300 made-up lines: 25 a month, July 2026 to June 2027 (only the controller's three readers are stand-ins) */
function mountBoard(on) {
  localStorage.setItem('cb_bank_calendar', on ? '1' : '0');
  const items = [];
  for (let i = 0; i < 300; i += 1) {
    const date = new Date(Date.UTC(2026, 6 + Math.floor(i / 25), 1 + (i % 25))).toISOString().slice(0, 10);
    items.push({ key: 'k' + i, ref: 'r' + i, state: 'open', event: { class: 'motor' }, tax: { tax_minor: 0 }, line: { date, narration: 'FUELMART CARD PURCHASE', debit_minor: 4400 + 110 * (i % 23) } });
  }
  window.bkCur = () => 'AUD';
  window.bulkChart = () => ({ expense: [{ role: 'motor', name: 'Motor vehicle expenses' }], taxKinds: [{ id: 'std', name: 'GST included' }] });
  window.bkshGuessItem = () => ({ item: null });
  const host = document.createElement('div');
  host.id = 'cal_host';
  host.style.cssText = 'padding:12px;max-width:1100px;box-sizing:border-box';
  const main = document.querySelector('.main') || document.body;
  main.textContent = '';
  main.appendChild(host);
  window.bankStmtPaint = () => { host.innerHTML = bgbBoardHtml(items, 'needs'); };
  window.bankStmtPaint();
  host.querySelector('[data-testid="bank-group-open"]').click();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = await serve.serve(), b = await chromium.launch(), threw = [];
  async function open(width, theme) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (route) => {
      const r = C.wrap(route, 'walk-group-calendar'), p = new URL(r.request().url()).pathname; /* every answer served for a contract route is held to the contract */
      const body = p === '/api/entities/me' ? { entity: { display_name: 'Sample Couriers', currency_code: 'AUD' } } : C.example(r.request().method() + ' ' + p);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await ctx.addInitScript(([s, t]) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_theme', t); } catch (_) {} }, [SESSION, theme]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => threw.push(e.message));
    await p.goto(srv.url('/accounts.html#bank'));
    await p.waitForFunction(() => !!window.CBLate, null, { timeout: 20000 });
    await p.evaluate(() => window.CBLate.ready());
    await p.waitForTimeout(800);
    return { ctx, p };
  }
  /* ── 0 · SAMPLE DATA through the parameter contract ── */
  for (const theme of ['cream', 'dark']) for (const width of [1366, 390]) {
    const tag = 'sample ' + width + '-' + (theme === 'dark' ? 'dark' : 'light');
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', (e) => threw.push(e.message));
    await p.goto(srv.url('/chart-sample.html?theme=' + theme));
    await p.waitForSelector('#cal-year table[role="grid"]', { timeout: 20000 });
    const g = await p.evaluate(() => {
      const host = document.getElementById('calendar');
      const clipped = [...host.querySelectorAll('.cbcal-box i, .cbcal caption, .cbcal th')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent).slice(0, 3);
      const months = (key) => document.querySelectorAll('#cal-' + key + ' table[role="grid"]').length;
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, clipped, shape: [months('empty'), months('one'), months('year'), months('large'), months('marks')].join(), holiday: host.querySelectorAll('.cbcal td .cbcal-holiday').length, flag: host.querySelectorAll('.cbcal td .cbcal-flag').length };
    });
    ok(g.shape === '3,1,12,3,3', tag + ': the five cases draw their months (' + g.shape + ')');
    ok(g.sw <= g.iw && g.clipped.length === 0, tag + ': nothing scrolls sideways or is clipped (' + g.sw + '/' + g.iw + ' ' + g.clipped.join(' ') + ')');
    ok(g.holiday === 2 && g.flag === 2, tag + ': 2 holidays and 2 flagged days are marked (' + g.holiday + ', ' + g.flag + ')');
    const low = (await p.evaluate(measure)).filter((x) => !x.grad && x.ratio < x.need);
    ok(low.length === 0, tag + ': AA contrast' + (low.length ? ' — ' + low.slice(0, 4).map((x) => '"' + x.text + '" ' + x.ratio + ' ' + x.tag).join(' · ') : ''));
    const axe = await A.check(p, { include: '#calendar' });
    ok(axe.violations.length === 0, tag + ': axe WCAG 2.2 AA' + (axe.violations.length ? ' — ' + axe.violations.map((v) => v.id + ' x' + v.count).join(', ') : ''));
    await p.locator('#calendar').screenshot({ path: path.join(SHOTS, 'calendar-sample-' + width + '-' + (theme === 'dark' ? 'dark' : 'light') + '.png') });
    await p.click('#cal-year [data-cbcal-day="2026-07-01"]');
    ok(await p.locator('#cal-year [data-testid="calendar-picked"] li').count() === 1, tag + ': a press hands the day\'s rows back and they are listed');
    await ctx.close();
  }

  const lines = (p) => p.locator('#cal_host [data-testid="bank-group-line"]').count();
  const focused = (p) => p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-cbcal-day'));

  {
    const { ctx, p } = await open(1366, 'cream');
    await p.evaluate(mountBoard, false);
    ok(await p.locator('[data-testid="bank-group-as"]').count() === 0 && await lines(p) === 300, 'switch off: no control, the 300 lines as before');
    const days = await p.evaluate(() => { const r = window.CBRegulation && window.CBRegulation.packFor('AU'); const l = r && r.payroll && r.payroll.payday_super && r.payroll.payday_super.holidays; return l ? Object.keys(window.CBDraw.calendar.holidaysInAll(l)) : []; });
    ok(days.includes('2027-01-26') && days.includes('2026-12-25'), 'the AU pack gives the national holidays (' + days.length + ' days)');
    await ctx.close();
  }
  for (const theme of ['cream', 'dark']) for (const width of [1366, 390]) {
    const tag = width + '-' + (theme === 'dark' ? 'dark' : 'light');
    const { ctx, p } = await open(width, theme);
    await p.evaluate(mountBoard, true);
    await p.click('[data-testid="bank-group-as"][data-as="calendar"]');
    await p.waitForSelector('[data-testid="bank-group-calendar"] table[role="grid"] [data-cbcal-day]');
    const g = await p.evaluate(() => {
      const host = document.getElementById('cal_host'), tables = [...host.querySelectorAll('.cbcal table[role="grid"]')];
      const clipped = [...host.querySelectorAll('.cbcal-box i, .cbcal caption, .cbcal th')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).length;
      const cells = [...host.querySelectorAll('.cbcal td[data-cbcal-day]')].map((c) => c.getBoundingClientRect());
      return { months: tables.length, perRow: tables.filter((t) => t.getBoundingClientRect().top === tables[0].getBoundingClientRect().top).length, sw: document.documentElement.scrollWidth, iw: innerWidth, hsw: host.scrollWidth, hcw: host.clientWidth, clipped, stops: host.querySelectorAll('.cbcal [tabindex="0"]').length, small: Math.min(...cells.map((r) => Math.min(r.width, r.height))) };
    });
    ok(g.months === 12 && (width === 390 ? g.perRow === 1 : g.perRow >= 3), tag + ': 12 months, ' + g.perRow + ' a row');
    ok(g.sw <= g.iw && g.hsw <= g.hcw + 1 && g.clipped === 0, tag + ': nothing scrolls sideways or is clipped (' + g.sw + '/' + g.iw + ', clipped ' + g.clipped + ')');
    ok(g.stops === 1 && g.small >= 24, tag + ': one tab stop; the smallest day target is ' + Math.round(g.small) + ' px');
    await p.locator('[data-cbcal-day="2026-07-01"]').focus();
    const moved = [];
    for (const key of ['ArrowRight', 'ArrowDown', 'Home', 'End', 'PageDown', 'ArrowUp', 'Control+Home']) { await p.keyboard.press(key); moved.push(await focused(p)); }
    ok(moved.join() === '2026-07-02,2026-07-09,2026-07-06,2026-07-12,2026-08-12,2026-08-05,2026-07-01', tag + ': arrows, week ends, month and first day (' + moved.join(' ') + ')');
    await p.keyboard.press('Enter');
    ok(await lines(p) === 1 && await focused(p) === '2026-07-01' && await p.locator('[data-testid="bank-group-alldays"]').count() === 1, tag + ': Enter shows that day\'s one line and focus stays on the day');
    const said = await p.textContent('.cbcal-read');
    ok(/1 July? 2026/.test(said) && /44\.00, 1 line/.test(said), tag + ': the read-out says the day (' + said + ')');
    const low = (await p.evaluate(measure)).filter((x) => !x.grad && x.ratio < x.need);
    ok(low.length === 0, tag + ': AA contrast' + (low.length ? ' — ' + low.slice(0, 3).map((x) => '"' + x.text + '" ' + x.ratio).join(' · ') : ''));
    const axe = await A.check(p, { include: '#cal_host' });
    ok(axe.violations.length === 0, tag + ': axe WCAG 2.2 AA on the board' + (axe.violations.length ? ' — ' + axe.violations.map((v) => v.id + ' x' + v.count).join(', ') : ''));
    await p.setViewportSize({ width: width, height: width < 500 ? 4200 : 1800 }); /* the page scrolls inside itself: a tall window so the picture holds every month */
    await p.locator('[data-testid="bank-group-window"]').screenshot({ path: path.join(SHOTS, 'group-calendar-' + tag + '.png') }).catch((e) => ok(false, tag + ': picture ' + e.message));
    await p.click('[data-testid="bank-group-alldays"]');
    ok(await lines(p) === 300, tag + ': Show all days lists all 300');
    await ctx.close();
  }
  ok(...C.finish());
  ok(threw.length === 0, 'no page error' + (threw.length ? ': ' + threw.slice(0, 3).join(' | ') : ''));
  await b.close();
  srv.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
