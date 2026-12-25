/* walk-group-calendar.cjs — the day grid from SAMPLE DATA (public/chart-sample.html#calendar), then its first real caller: the group board on the Accounts page (its CSS, its late scripts, the real board) with a stand-in API and 300 made-up lines.
 *  0  sample data: empty · one day · twelve months · large figures · holidays, closed days and flags, at 1366 and 390, light and dark: nothing clipped or sideways, AA, axe; a press lists the day's rows
 *     Screenshots: e2e/shots/calendar-sample-{1366,390}-{light,dark}.png
 *  1  switch off: the open group has no control and draws its lines as before; the AU pack gives the national holidays
 *  2  switch on: Lines | Calendar; calendar left and every line right at 1366, stacked at 390; 12 months; nothing scrolls sideways; nothing clipped
 *  3  keyboard: one tab stop, arrows, week ends, a month, Enter picks a day's lines and the list scrolls to them; more days add; a row outlines its day; Clear and Select all
 *  3a flags in words (same day and amount), the shop's state holiday, bands told apart without colour
 *  3b Accept (the real bulk runner over a stand-in controller): only the picked lines go, and each line left says why
 *  3c sort by amount (largest first), a row press brings its day into view, the At least / Under limits narrow list and calendar and unpick what they hide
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
    items.push({ key: 'k' + i, ref: 'r' + i, state: 'open', ready: true, blockers: [], why: '', event: { class: 'motor' }, tax: { tax_minor: 0 }, line: { date, narration: 'FUELMART CARD PURCHASE', debit_minor: 4400 + 110 * (i % 23) } });
  }
  items[5].line.date = items[4].line.date; items[5].line.debit_minor = items[4].line.debit_minor; /* one possible duplicate */
  items[0].ready = false; items[0].why = 'Needs a tax invoice.'; /* the stand-in controller's own words for a line it cannot add */
  window.bkCur = () => 'AUD';
  window.CBStatePick.shopCode = async () => 'NSW';
  window.bkFyPack = () => window.CBRegulation.packFor('AU');
  window.bulkChart = () => ({ expense: [{ role: 'motor', name: 'Motor vehicle expenses' }], taxKinds: [{ id: 'std', name: 'GST included' }] });
  window.bkshGuessItem = (key) => ({ item: items.find((one) => one.key === key) || null });
  window.__posted = [];
  window.bgrNeedKeys = () => items.map((one) => one.key);
  window.bkshPostLine = async (keys) => { window.__posted.push(...keys); };
  window.bkshAfterPost = async () => {};
  window.bkshSay = () => {};
  BKSH.ctl = { resolveMany() {}, forget() {}, checkpoint: () => () => {}, view: () => ({ results: Object.fromEntries(window.__posted.map((key) => [key, { ok: true }])) }) };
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
  const picked = (p) => p.locator('#cal_host [data-testid="bank-group-line"]:checked').count();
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
    await p.waitForTimeout(300); /* the shop's state answers and the board paints once more */
    const g = await p.evaluate(() => {
      const host = document.getElementById('cal_host'), tables = [...host.querySelectorAll('.cbcal table[role="grid"]')];
      const clipped = [...host.querySelectorAll('.cbcal-box i, .cbcal caption, .cbcal th, .bgc-row .bgc-date, .bgc-row .bgc-amt')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).length;
      const cells = [...host.querySelectorAll('.cbcal td[data-cbcal-day]')].map((c) => c.getBoundingClientRect());
      const cal = host.querySelector('.bgc-cal').getBoundingClientRect(), side = host.querySelector('.bgc-side').getBoundingClientRect();
      const bands = new Set([1, 2, 3, 4].map((n) => { const e = host.querySelector('.cbcal-months .cbcal-l' + n); return e ? getComputedStyle(e).boxShadow + getComputedStyle(e).backgroundColor : ''; }));
      return { months: tables.length, beside: side.left >= cal.right - 1, under: side.top >= cal.bottom - 1, sw: document.documentElement.scrollWidth, iw: innerWidth, hsw: host.scrollWidth, hcw: host.clientWidth, clipped, stops: host.querySelectorAll('.cbcal [tabindex="0"]').length, small: Math.min(...cells.map((r) => Math.min(r.width, r.height))), bands: bands.size };
    });
    ok(g.months === 12 && (width === 390 ? g.under : g.beside), tag + ': 12 months, the lines ' + (width === 390 ? 'under' : 'beside') + ' the calendar');
    ok(g.sw <= g.iw && g.hsw <= g.hcw + 1 && g.clipped === 0, tag + ': nothing scrolls sideways or is clipped (' + g.sw + '/' + g.iw + ', clipped ' + g.clipped + ')');
    ok(g.stops === 1 && g.small >= 24 && g.bands === 4, tag + ': one tab stop; the smallest day target is ' + Math.round(g.small) + ' px; 4 bands told apart (' + g.bands + ')');
    const rowsAre = () => p.evaluate(() => [...document.querySelectorAll('#cal_host .bgc-row')].slice(0, 40).filter((row) => { const at = (sel) => row.querySelector(sel).getBoundingClientRect(), box = at('input'), words = at('.bgc-what'), amount = at('.bgc-amt'), r = row.getBoundingClientRect(); return !(box.right <= words.left + 1 && words.right <= amount.left + 1 && Math.abs(box.top - amount.top) < 16 && r.right - amount.right < 14 && box.width < 30); }).length);
    ok(await rowsAre() === 0, tag + ': each line is one row, tick, words, amount at the right');
    await p.click('[data-testid="bank-group-as"][data-as="lines"]');
    const acct = await p.locator('[data-testid="bank-group-account"]').inputValue(), bad = await rowsAre();
    ok(await lines(p) === 300 && bad === 0 && acct === 'motor', tag + ': the Lines view draws the same rows, and the answer starts from this group\'s guess (' + acct + ', ' + bad + ')');
    await p.screenshot({ path: path.join(SHOTS, 'group-lines-' + tag + '.png') });
    await p.click('#cal_host .bgc-row .bgc-desc');
    ok(await picked(p) === 299, tag + ': Lines view, a press on the words unticks the line');
    await p.click('#cal_host .bgc-row .bgc-amt');
    ok(await picked(p) === 300, tag + ': and a press on the amount ticks it back');
    await p.click('[data-testid="bank-group-as"][data-as="calendar"]');
    ok(await lines(p) === 300 && await picked(p) === 0 && await p.locator('[data-testid="bank-group-accept"]').count() === 0, tag + ': all 300 listed, none picked, no Accept yet');
    ok(await p.locator('.bgc-row [data-flag="dup"]').count() === 2 && await p.locator('[data-cbcal-day="2026-07-05"] .cbcal-flag').count() === 1, tag + ': the same day and amount twice is flagged on both rows and on the day');
    ok(await p.locator('[data-cbcal-day="2026-10-05"] .cbcal-holiday').count() === 1, tag + ': the shop state holiday (5 Oct, NSW) is marked');
    await p.locator('[data-cbcal-day="2026-07-01"]').focus();
    const moved = [];
    for (const key of ['ArrowRight', 'ArrowDown', 'Home', 'End', 'PageDown', 'ArrowUp', 'Control+Home']) { await p.keyboard.press(key); moved.push(await focused(p)); }
    ok(moved.join() === '2026-07-02,2026-07-09,2026-07-06,2026-07-12,2026-08-12,2026-08-05,2026-07-01', tag + ': arrows, week ends, month and first day (' + moved.join(' ') + ')');
    await p.keyboard.press('Enter');
    const bar = () => p.textContent('[data-testid="bank-group-picked"]');
    ok(await picked(p) === 1 && /1 line picked.*44\.00/.test(await bar()) && await focused(p) === '2026-07-01', tag + ': Enter picks that day\'s line and focus stays on the day (' + await bar() + ')');
    const said = await p.textContent('.cbcal-read');
    ok(/1 July? 2026/.test(said) && /44\.00, 1 line/.test(said), tag + ': the read-out says the day (' + said + ')');
    await p.click('[data-cbcal-day="2027-05-10"]');
    await p.waitForTimeout(200);
    const seen = await p.evaluate(() => {
      const list = document.querySelector('[data-testid="bank-group-list"]'), row = list.querySelector('[data-day="2027-05-10"]'), r = row.getBoundingClientRect(), l = list.getBoundingClientRect();
      return { inList: r.top >= l.top - 1 && r.bottom <= l.bottom + 1, inWindow: r.top >= 0 && r.bottom <= innerHeight, top: Math.round(list.scrollTop), on: row.classList.contains('on'), side: Math.round(document.querySelector('.bgc-side').getBoundingClientRect().top) };
    });
    ok(seen.on && seen.inWindow && (width === 390 || (seen.inList && seen.top > 0)), tag + ': a second day adds to the picks and the list shows its rows ' + JSON.stringify(seen));
    ok(await picked(p) === 2 && await p.locator('[data-cbcal-day][aria-selected="true"]').count() === 2, tag + ': two days picked on the calendar, two rows ticked');
    await p.screenshot({ path: path.join(SHOTS, 'group-split-' + tag + '.png') });
    if (width === 390) {
      const phone = await p.evaluate(() => { const rows = [...document.querySelectorAll('.bgc-list .bgc-row')].slice(10, 30), bar = document.querySelector('.bgc-act').getBoundingClientRect(); return { tallest: Math.round(Math.max(...rows.map((row) => row.querySelector('.bgc-desc').getBoundingClientRect().height))), bar: bar.bottom <= innerHeight + 1 && bar.top > innerHeight / 2 }; });
      ok(phone.tallest <= 22 && phone.bar, tag + ': one line a row, the action bar pinned at the bottom ' + JSON.stringify(phone));
      await p.locator('.bgc-cal').screenshot({ path: path.join(SHOTS, 'group-cal-' + tag + '.png') });
    }
    await p.locator('[data-day="2027-05-11"] [data-testid="bank-group-see"]').click();
    ok(await p.locator('[data-cbcal-day="2027-05-11"] .cbcal-seen').count() === 1 && await picked(p) === 2, tag + ': a press on a row outlines its day and picks nothing');
    const low = (await p.evaluate(measure)).filter((x) => !x.grad && x.ratio < x.need);
    ok(low.length === 0, tag + ': AA contrast' + (low.length ? ' — ' + low.slice(0, 3).map((x) => '"' + x.text + '" ' + x.ratio).join(' · ') : ''));
    const axe = await A.check(p, { include: '#cal_host' });
    ok(axe.violations.length === 0, tag + ': axe WCAG 2.2 AA on the board' + (axe.violations.length ? ' — ' + axe.violations.map((v) => v.id + ' x' + v.count).join(', ') : ''));
    await p.click('[data-testid="bank-group-none"]');
    ok(await picked(p) === 0, tag + ': Clear unpicks all');
    /* sort by amount and the At least / Under limits (25 Dec). HAND FIGURES: at least 60.00 keeps 13 cycles x 8 lines = 104, A$6,692.40; under 65.00 as well keeps 65 of them */
    const amounts = () => p.locator('#cal_host .bgc-list .bgc-amt').allTextContents();
    const inView = (selector) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }, selector);
    await p.click('[data-testid="bank-group-sort"][data-sort="amount"]');
    const sorted = (await amounts()).map((text) => Number(text.replace(/[^0-9.]/g, '')));
    ok(sorted.length === 300 && sorted.every((value, at) => !at || sorted[at - 1] >= value) && sorted[0] === 68.2, tag + ': by amount, the largest first (' + sorted.slice(0, 3).join(' ') + ')');
    ok(await p.getAttribute('[data-testid="bank-group-list"]', 'aria-label') === 'Lines, largest amount first', tag + ': the list is named for the order shown');
    await p.locator('#cal_host .bgc-list [data-day="2027-06-12"] [data-testid="bank-group-see"]').click();
    await p.waitForTimeout(300);
    ok(await inView('#cal_host .bgc-cal [data-cbcal-day="2027-06-12"]') && await p.locator('[data-cbcal-day="2027-06-12"] .cbcal-seen').count() === 1 && await picked(p) === 0, tag + ': a row press brings its day into view on the calendar, outlined, and picks nothing');
    await p.screenshot({ path: path.join(SHOTS, 'group-sort-seen-' + tag + '.png') });
    await p.click('[data-cbcal-day="2027-05-10"]');
    await p.waitForTimeout(200);
    ok(await picked(p) === 1 && await inView('#cal_host .bgc-list [data-day="2027-05-10"]'), tag + ': sorted by amount, a day press scrolls to that day\'s line');
    await p.click('[data-testid="bank-group-all"]');
    await p.fill('[data-testid="bank-group-over"]', '60.00');
    await p.locator('[data-testid="bank-group-over"]').blur();
    const limits = () => p.textContent('[data-testid="bank-group-limits"]');
    ok(await lines(p) === 104 && await picked(p) === 104 && /104 of 300 lines, [^0-9]*6,692\.40: at least .*60\.00/.test(await limits()) && /196 picked lines/.test(await limits()), tag + ': at least 60.00 narrows the list and unpicks what it hides (' + await limits() + ')');
    ok(await p.locator('[data-cbcal-day="2026-07-01"] .cbcal-none').count() === 1, tag + ': the calendar narrows with it (a 44.00 day is empty)');
    await p.fill('[data-testid="bank-group-under"]', '65');
    await p.locator('[data-testid="bank-group-under"]').blur();
    ok(await lines(p) === 65 && await picked(p) === 65, tag + ': and under 65.00 as well (' + await lines(p) + ')');
    await p.screenshot({ path: path.join(SHOTS, 'group-limits-' + tag + '.png') });
    const wide = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    ok(wide[0] <= wide[1], tag + ': nothing scrolls sideways with the limits on');
    for (const box of ['bank-group-over', 'bank-group-under']) { await p.fill('[data-testid="' + box + '"]', ''); await p.locator('[data-testid="' + box + '"]').blur(); }
    ok(await lines(p) === 300 && await picked(p) === 65 && await p.locator('[data-testid="bank-group-limits"]').count() === 0, tag + ': limits cleared: all 300 shown, what was hidden stays unpicked');
    await p.click('[data-testid="bank-group-none"]');
    /* the reverse: a pick made under a limit stays exactly that when the limit is cleared */
    await p.fill('[data-testid="bank-group-over"]', '60.00');
    await p.locator('[data-testid="bank-group-over"]').blur();
    await p.click('[data-testid="bank-group-all"]');
    await p.fill('[data-testid="bank-group-over"]', '');
    await p.locator('[data-testid="bank-group-over"]').blur();
    ok(await lines(p) === 300 && await picked(p) === 104, tag + ': picked under a limit, then cleared: the pick is still the 104');
    await p.click('[data-testid="bank-group-none"]');
    await p.click('[data-testid="bank-group-sort"][data-sort="date"]');
    await p.click('[data-testid="bank-group-all"]');
    ok(await picked(p) === 300 && /300 lines picked/.test(await bar()), tag + ': Select all picks 300');
    await p.click('[data-testid="bank-group-none"]');
    await p.click('[data-cbcal-day="2026-07-01"]');
    await p.click('[data-cbcal-day="2026-07-02"]');
    await p.selectOption('[data-testid="bank-group-account"]', 'motor');
    await p.selectOption('[data-testid="bank-group-kind"]', 'std');
    await p.click('[data-testid="bank-group-accept"]');
    await p.getByRole('button', { name: 'Yes, add them' }).click({ timeout: 8000 }).catch(async () => { console.log('NO DIALOG', JSON.stringify(await p.evaluate(() => ({ accept: (document.querySelector('[data-testid="bank-group-accept"]') || {}).outerHTML, dialogs: [...document.querySelectorAll('dialog[open], [role=dialog]')].map((d) => d.textContent.slice(0, 200)), posted: window.__posted.length })))); });
    await p.waitForSelector('[data-testid="bank-group-left"]');
    const after = await p.evaluate(() => ({ posted: window.__posted.join(), left: document.querySelector('[data-testid="bank-group-left"]').textContent, row: (document.querySelector('.bgc-row .bgb-why') || {}).textContent, open: !!document.querySelector('.bgc-split') }));
    ok(after.posted === 'k1' && /1 line: Needs a tax invoice\./.test(after.left) && after.row === 'Needs a tax invoice.' && after.open, tag + ': Accept sends the picked line it can; the other says why, on its row and above ' + JSON.stringify(after));
    await p.screenshot({ path: path.join(SHOTS, 'group-split-left-' + tag + '.png') });
    await ctx.close();
  }
  ok(...C.finish());
  ok(threw.length === 0, 'no page error' + (threw.length ? ': ' + threw.slice(0, 3).join(' | ') : ''));
  await b.close();
  srv.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
