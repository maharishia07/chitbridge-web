/* walk-bank-days.cjs — the Days ticks in the payments window of one payee (switch cb_bank_days), the real board and window over a stand-in API and seven made-up payments, with pictures.
 * HAND FIGURES  New South Wales shop. 100.00 on each Monday 05, 12, 19, 26 Oct 2026; 50.00 on Sat 10 and Sun 11 Oct; 150.00 on Fri 25 Dec. All 650.00.
 *               Mondays 400.00 (05 Oct is Labour Day: 1 of the 12 Mondays from 05 Oct to 25 Dec) · public holiday 250.00 · Saturdays and Sundays 100.00 · those two and public holiday 350.00.
 * CALLED BY     a SIT box (toolset/sit-box-e2e.sh). Shots e2e/shots/bank-days-{1366,390}-{light,dark}.png
 */
'use strict';
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const serve = require('./lib/serve.cjs'), A = require('./lib/a11y-check.cjs');
const C = require('./lib/contract.cjs');
const SHOTS = path.join(__dirname, 'shots');
let fail = 0;
const ok = (c, m) => { if (!c) fail++; console.log((c ? '  ok  ' : '  XX  ') + m); };
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(Date.now() / 1000) + 3600 }, c)) + '.x'; }; /* clock-ok: a made-up token must not be expired */
const SESSION = { token: tok({ identity_id: 'ent-S', identity_type: 'entity' }), role: 'entity', name: 'Sam', entity: 'Sample Couriers' };

function mountBoard() {
  localStorage.setItem('cb_bank_days', '1');
  const items = [['2026-10-05', 10000], ['2026-10-10', 5000], ['2026-10-11', 5000], ['2026-10-12', 10000], ['2026-10-19', 10000], ['2026-10-26', 10000], ['2026-12-25', 15000]]
    .map(([date, minor], i) => ({ key: 'k' + i, ref: 'r' + i, state: 'open', ready: true, blockers: [], why: '', event: { class: 'motor' }, tax: { tax_minor: 0 }, line: { date, narration: 'FUELMART CARD PURCHASE', debit_minor: minor } }));
  window.bkCur = () => 'AUD';
  window.CBStatePick.shopCode = async () => 'NSW';
  window.bkFyPack = () => window.CBRegulation.packFor('AU');
  window.bulkChart = () => ({ expense: [{ role: 'motor', name: 'Motor vehicle expenses' }], taxKinds: [{ id: 'std', name: 'GST included' }] });
  window.bkshGuessItem = (key) => ({ item: items.find((one) => one.key === key) || null });
  window.bgrNeedKeys = () => items.map((one) => one.key);
  window.bkshPostLine = async () => {};
  window.bkshAfterPost = async () => {};
  window.bkshSay = () => {};
  BKSH.ctl = { resolveMany() {}, forget() {}, checkpoint: () => () => {}, view: () => ({ results: {} }) };
  const host = document.createElement('div');
  host.id = 'days_host';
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
  for (const [theme, width, height] of [['cream', 1366, 900], ['cream', 1138, 640], ['cream', 390, 900], ['dark', 1366, 900], ['dark', 390, 900]]) {
    const tag = width + '-' + (theme === 'dark' ? 'dark' : 'light');
    const ctx = await b.newContext({ viewport: { width, height }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (route) => {
      const r = C.wrap(route, 'walk-bank-days'), p = new URL(r.request().url()).pathname;
      const body = p === '/api/entities/me' ? { entity: { display_name: 'Sample Couriers', currency_code: 'AUD' } } : C.example(r.request().method() + ' ' + p);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    /* the Days ticks are a part of the payments window, which the page shows when the new large window (form words bankwin, bankflow) is not chosen: this walk chooses that form ('none') */
    await ctx.addInitScript(([s, t]) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_theme', t); localStorage.setItem('cb_books_form', 'none'); } catch (_) {} }, [SESSION, theme]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => threw.push(e.message));
    await p.goto(srv.url('/accounts.html#bank'));
    await p.waitForFunction(() => !!window.CBLate, null, { timeout: 20000 });
    await p.evaluate(() => window.CBLate.ready());
    await p.waitForTimeout(800);
    await p.evaluate(mountBoard);
    await p.click('[data-testid="bank-group-window-open"]');
    await p.waitForSelector('[data-testid="bank-group-days"]', { timeout: 20000 });
    await p.waitForTimeout(500); /* the shop's state answers and the window paints once more */
    ok(/05 Oct 26/.test(await p.textContent('#bgw_sheet [data-testid="bank-group-list"]')) || width < 521, tag + ': the list writes the day as 05 Oct 26');
    await p.click('[data-testid="bank-group-days"] > summary');
    const said = () => p.textContent('[data-testid="bank-group-days-said"]');
    const tick = async (name, value, on) => { await p.locator('.cbdays input[data-days="' + name + '"][value="' + value + '"]').setChecked(on); await p.waitForTimeout(250); };
    const listed = () => p.locator('#bgw_sheet [data-testid="bank-group-line"]').count();
    ok(await listed() === 7 && await said() === '', tag + ': nothing ticked: 7 payments and no sentence (' + await listed() + ')');
    await tick('weekday', 1, true);
    ok(await listed() === 4 && /4 payments,.*400\.00.*1 of these 12 Mondays is a public holiday/.test(await said()), tag + ': Mondays 400.00 (' + await listed() + ': ' + await said() + ')');
    await p.screenshot({ path: path.join(SHOTS, 'bank-days-' + tag + '.png') });
    await tick('weekday', 1, false);
    const group = async (name) => { await p.getByRole('button', { name, exact: true }).click(); await p.waitForTimeout(250); };
    await group('Weekend');
    ok(await listed() === 2 && /100\.00/.test(await said()), tag + ': the Weekend button keeps Saturday and Sunday, 100.00 (' + await said() + ')');
    await group('Weekend');
    await group('Weekdays');
    ok(await listed() === 5 && /550\.00/.test(await said()), tag + ': the Weekdays button keeps Monday to Friday, 550.00 (' + await said() + ')');
    await group('Weekdays');
    await tick('holiday', 1, true);
    ok(await listed() === 2 && /2 payments,.*250\.00/.test(await said()), tag + ': public holiday 250.00 (' + await said() + ')');
    await tick('holiday', 1, false);
    await tick('weekday', 6, true);
    await tick('weekday', 7, true);
    ok(await listed() === 2 && /2 payments,.*100\.00/.test(await said()), tag + ': Saturdays and Sundays 100.00 (' + await said() + ')');
    await tick('holiday', 1, true);
    ok(await listed() === 4 && /4 payments,.*350\.00/.test(await said()), tag + ': with public holiday 350.00, each payment once (' + await said() + ')');
    await p.screenshot({ path: path.join(SHOTS, 'bank-days-weekend-' + tag + '.png') });
    const wide = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    ok(wide[0] <= wide[1], tag + ': nothing scrolls sideways (' + wide.join('/') + ')');
    const cut = await p.evaluate(() => [...document.querySelectorAll('.cbdays label')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.textContent.trim()));
    ok(cut.length === 0, tag + ': every days tick is inside the screen ' + cut.join(', '));
    await tick('holiday', 1, false);
    await tick('weekday', 6, false);
    await tick('weekday', 7, false);
    await p.click('[data-testid="bank-group-days-week-head"]');
    await p.waitForSelector('#bgw_sheet .cbdays-table', { timeout: 8000 });
    ok(/650\.00/.test(await p.textContent('.cbdays-table')), tag + ': the weekday table adds to 650.00');
    const room = await p.evaluate(() => {
      const box = (s) => document.querySelector('#bgw_sheet ' + s).getBoundingClientRect(), table = box('.cbdays-table'), hold = box('.bgw-week'), chart = document.querySelector('#bgw_sheet .bgw-chart');
      return { cut: Math.round(table.bottom - hold.bottom), chart: getComputedStyle(chart).display, list: Math.round(box('.bgw-foot').top - box('.bgw-mid').top) };
    });
    ok(room.cut <= 1 && (width < 621 || (room.chart === 'none' && room.list >= 120)), tag + ': the table is whole, in the chart\'s place, and the calendar and list keep their room ' + JSON.stringify(room));
    await p.screenshot({ path: path.join(SHOTS, 'bank-days-week-' + tag + '.png') });
    const axe = await A.check(p, { include: '#bgw_sheet' });
    ok(axe.violations.length === 0, tag + ': axe WCAG 2.2 AA on the window' + (axe.violations.length ? ' — ' + axe.violations.map((v) => v.id + ' x' + v.count).join(', ') : ''));
    await ctx.close();
  }
  ok(...C.finish());
  ok(threw.length === 0, 'no page error' + (threw.length ? ': ' + threw.slice(0, 3).join(' | ') : ''));
  await b.close();
  srv.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
