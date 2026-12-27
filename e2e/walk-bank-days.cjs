/* walk-bank-days.cjs — the Days ticks in the payments window of one payee (switch cb_bank_days), the real board and window over a stand-in API and seven made-up payments, with pictures. The window is the one every shop gets (nothing chosen): Days stands under Filters.
 * HAND FIGURES  New South Wales shop. 100.00 on each Monday 05, 12, 19, 26 Oct 2026; 50.00 on Sat 10 and Sun 11 Oct; 150.00 on Fri 25 Dec. All 650.00.
 *               Mondays 400.00 · public holiday 250.00 · Saturdays and Sundays 100.00 · those two and public holiday 350.00 · Weekdays 550.00.
 * CALLED BY     the shard runner and a SIT box. Shots e2e/shots/bank-days-{1366,390}-{light,dark}.png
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
    await ctx.addInitScript(([s, t]) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_theme', t); } catch (_) {} }, [SESSION, theme]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => threw.push(e.message));
    try {
      await p.goto(srv.url('/accounts.html#bank'));
      await p.waitForFunction(() => !!window.CBLate, null, { timeout: 20000 });
      await p.evaluate(() => window.CBLate.ready());
      await p.waitForTimeout(800);
      await p.evaluate(mountBoard);
      await p.click('#days_host [data-testid="bank-group"]');
      const win = p.locator('[data-testid="ledger-window"]');
      await win.waitFor({ timeout: 20000 });
      await p.waitForTimeout(800); /* the shop's state answers and the window paints once more */
      const tickBox = (name, value) => p.locator('.cbdays input[data-days="' + name + '"][value="' + value + '"]');
      const openDays = async () => {
        if (!(await p.locator('[data-testid="ledger-window-days"] input').first().isVisible().catch(() => false))) await p.click('[data-testid="ledger-window-filters"]');
        await p.locator('[data-testid="ledger-window-days"] input').first().waitFor({ timeout: 8000 });
      };
      const tick = async (name, value, on) => { await openDays(); await tickBox(name, value).setChecked(on); await p.waitForTimeout(250); };
      const group = async (name) => { await openDays(); await p.getByRole('button', { name, exact: true }).click(); await p.waitForTimeout(250); };
      const listed = () => p.locator('[data-testid="bank-group-row"]').count();
      const said = async () => String(await p.textContent('[data-testid="bank-group-summary"]')).replace(/\s+/g, ' '); /* the window's foot: the lines ticked and on screen, and what they add to */
      const holds = async (rows, money, what) => ok(await listed() === rows && (await said()).indexOf(rows + ' of ') === 0 && (await said()).indexOf(money) >= 0, tag + ': ' + what + ' ' + money + ' (' + await listed() + ' rows: ' + await said() + ')');
      await holds(7, '650.00', 'nothing ticked, 7 payments');
      await tick('weekday', 1, true);
      await holds(4, '400.00', 'Mondays');
      await p.screenshot({ path: path.join(SHOTS, 'bank-days-' + tag + '.png') });
      await tick('weekday', 1, false);
      await group('Weekend');
      await holds(2, '100.00', 'the Weekend button keeps Saturday and Sunday');
      await group('Weekend');
      await group('Weekdays');
      await holds(5, '550.00', 'the Weekdays button keeps Monday to Friday');
      await group('Weekdays');
      await tick('holiday', 1, true);
      await holds(2, '250.00', 'public holiday');
      await tick('holiday', 1, false);
      await tick('weekday', 6, true);
      await tick('weekday', 7, true);
      await holds(2, '100.00', 'Saturdays and Sundays');
      await tick('holiday', 1, true);
      await holds(4, '350.00', 'with public holiday, each payment once');
      await openDays();
      await p.screenshot({ path: path.join(SHOTS, 'bank-days-weekend-' + tag + '.png') });
      const wide = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      ok(wide[0] <= wide[1], tag + ': nothing scrolls sideways (' + wide.join('/') + ')');
      const cut = await p.evaluate(() => [...document.querySelectorAll('.cbdays label')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.textContent.trim()));
      ok(cut.length === 0, tag + ': every days tick is inside the screen ' + cut.join(', '));
      const axe = await A.check(p, { include: '[data-testid="ledger-window"]' });
      ok(axe.violations.length === 0, tag + ': axe WCAG 2.2 AA on the window' + (axe.violations.length ? ' — ' + axe.violations.map((v) => v.id + ' x' + v.count).join(', ') : ''));
    } catch (failure) {
      ok(false, tag + ': the walk stopped: ' + String(failure && failure.message).slice(0, 300));
      await p.screenshot({ path: path.join(SHOTS, 'bank-days-stopped-' + tag + '.png') }).catch(() => {});
    }
    await ctx.close();
  }
  ok(...C.finish());
  ok(threw.length === 0, 'no page error' + (threw.length ? ': ' + threw.slice(0, 3).join(' | ') : ''));
  await b.close();
  srv.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
