/**
 * e2e/walk-pay-calendar.cjs — PEOPLE › the pay screens' look and the Pay calendar, WALKED (payui-1224, 24 Dec 2026; app/cap-pay-calendar.js, cap-payrun.js, cap-payroll-summary.js).
 * Black box, a stand-in api answering inside the page (nothing leaves the runner); every figure and date is the stand-in's, as the server's would be.
 *   C1 payroll_suite ON: the three pay buttons are one numbered group in the order 1 Pay items, 2 Pay run, 3 Payroll summary, also when Pay items answers last; Pay calendar beside it, and the "not done in ChitBridge" line is gone
 *   C2 Pay run: every day box carries the calendar mark; names and hours line up in columns; after Work out, Post is the main button and is on screen without scrolling
 *   C3 Payroll summary: each person once (a pasted run has no id and is matched by name), names on one line, a Total row
 *   C4 Pay calendar: one read; pay days, the super and return dates and a missed pay day are marked; the latest pay day is opened with each person's pay
 *   C5 pressing the missed day says so in words
 *   C6 Later pressed twice, the first answer coming last: the months on screen keep their own pay day
 *   C7 the sheet closed before the answer: nothing breaks
 *   R1-R3 RULE 13 on the three sheets, Cream and Dark at 1366 and 390 (shots also at 1152, the width of the owner's walk)
 *   Shots: e2e/shots/payui-<name>-<width>.png (on a tree without the calendar the walk takes the shots alone)
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-pay-calendar.cjs [--show]
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const J = C.json;
const BEFORE = !require('fs').existsSync(path.join(__dirname, '..', 'public', 'app', 'cap-pay-calendar.js')); /* a tree without the calendar: its shots alone, the 'before' pictures */
const NOT_DONE = 'Pay and payroll filings are not done in ChitBridge yet. Keep paying your people the way you do now.';

W.run('pay-calendar', async (w) => {
  const { page, ctx, base } = w;
  const may = { access: { ok: true }, email: { ok: true }, reset_pin: { ok: true }, switch: { ok: true, to: 'off' }, cover: { ok: true } };
  const CHOICE = { key: 'books', label: 'Books and costs', why: 'Sees the whole shop and what it costs.', level: 'commenter', whole_entity: true, can_see_costs: true };
  const person = (id, name) => ({ id, name, user_id: id + '@walk-shop.br', sign_in_as: id + '@walk-shop', role: 'Staff', phone: '', state: 'on', jobs: 0, last_at: null, access: CHOICE, may });
  const NAMES = ['Mira Kestrel', 'Owen Drayton', 'Sana Whitlock', 'Theo Marsh'];
  const PEOPLE = NAMES.map((name, at) => person('p' + (at + 1), name));
  const FIG = [[280000, 53100, 33600, 226900], [171000, 19400, 18900, 151600], [108500, 3450, 13020, 105050], [210000, 30000, 25200, 180000]];
  const figures = (row) => ({ gross_minor: row[0], withheld_minor: row[1], super_minor: row[2], net_minor: row[3] });
  const TOTAL = { by_currency: [Object.assign({ currency: 'AUD', n: 4 }, figures([769500, 105950, 90720, 663550]))] };
  const lines = () => NAMES.map((name, at) => Object.assign({ employee_id: null, name, currency: 'AUD', lines: 1 }, figures(FIG[at])));
  const payDay = (date, from) => ({ date, periods: [{ from, to: date }], lines: lines(), totals: TOTAL });
  const CALENDAR = {
    available: true, from: '2026-06-01', to: '2027-01-31', today: '2026-12-24', 
    pay_days: [payDay('2026-11-13', '2026-10-31'), payDay('2026-11-27', '2026-11-14')],
    due: [{ kind: 'super', date: '2026-11-24', label: '', pay_days: ['2026-11-13'] }, { kind: 'super', date: '2026-12-08', label: '', pay_days: ['2026-11-27'] }, { kind: 'return', date: '2027-02-28', label: 'BAS', pay_days: ['2026-11-13', '2026-11-27'] }],
    flags: [{ kind: 'missed', date: '2026-12-11', from: '2026-11-28', to: '2026-12-11' }]
  };
  const reads = [];
  const slow = { items: 0, calendar: [], done: 0 }; /* ms each stand-in answer is held back: C1, C6, C7 */
  const held = (ms) => new Promise((go) => setTimeout(go, ms));
  /** an answer for the range asked: one pay day, in the first month on screen (five months after the first month read) */
  const answerFor = (from) => { const day = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1 + 5, 13)).toISOString().slice(0, 10); return Object.assign({}, CALENDAR, { pay_days: [payDay(day, day)], due: [], flags: [] }); };
  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), m = q.method(), p = u.pathname;
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country: 'AU' } });
    if (p === '/api/entities/policy' && m === 'GET') return J(r, 200, { flags: { payroll_suite: 'on' }, schema: {} });
    if (p === '/api/people/pay-items') { if (slow.items) await held(slow.items); return J(r, 200, { items: [] }); }
    if (p === '/api/people' && m === 'GET') return J(r, 200, { people: PEOPLE, may: { add: { ok: true } }, access_choices: [CHOICE], counts: { on: 4, off: 0 }, payroll: { here: false, said: NOT_DONE } });
    if (p === '/api/people/pay-calc') return J(r, 200, { pay_date: '2026-12-25', lines: FIG.map((row, at) => Object.assign({ person_id: 'p' + (at + 1) }, figures(row))), totals: TOTAL, basis: 'c3d4e5f6'.repeat(4) });
    if (p === '/api/people/payroll/ytd') return J(r, 200, { available: true, year: { label: '2026-27', start: '2026-07-01', end: '2027-06-30' }, people: lines(), totals: TOTAL });
    if (p === '/api/people/payroll/calendar') { reads.push(u.search); if (!slow.calendar.length) return J(r, 200, CALENDAR); await held(slow.calendar.shift()); await J(r, 200, answerFor(u.searchParams.get('from'))); slow.done++; return; }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const open = async (width) => { await page.setViewportSize({ width, height: width > 500 ? 900 : 844 }); await page.goto(base + '/employees.html'); await page.waitForSelector('[data-testid="emp_paysum"]', { timeout: 20000 }); await page.waitForTimeout(400); };
  const shot = (name, width) => page.screenshot({ path: path.join(__dirname, 'shots', 'payui-' + name + '-' + width + '.png') });
  const payRun = async () => { await page.click('[data-testid="emp_payrun"]'); await page.waitForSelector('[data-testid="payrun-work"]'); };
  const summary = async () => { await page.click('[data-testid="emp_paysum"]'); await page.waitForSelector('[data-testid="paysum-show"]'); await page.fill('[data-testid="paysum-date"]', '2026-12-24'); await page.click('[data-testid="paysum-show"]'); await page.waitForSelector('[data-testid="paysum-list"]'); };
  const workOut = async () => { await page.fill('[data-testid="payrun-date"]', '2026-12-25'); await page.click('[data-testid="payrun-work"]'); await page.waitForSelector('.pr-figs, [data-testid="payrun-result-0"]:not(:empty)'); await page.waitForTimeout(400); };

  for (const width of [1366, 1152, 390]) {
    await open(width); await shot('people', width);
    await payRun(); await shot('payrun', width); await workOut(); await shot('payrun-worked', width);
    await open(width); await summary(); await shot('summary', width);
  }
  if (BEFORE) return w.note('B1', 'shots of the tree before the change', 'taken');

  slow.items = 1500; /* Pay items answers after the policy: the order must hold */
  await open(1366);
  await w.step('C1', 'the pay buttons are one numbered group in the order they are used, though Pay items answers last; the calendar is beside it; the not-done line is gone', async () => {
    await page.waitForSelector('#emp_items', { timeout: 8000 }); slow.items = 0;
    const steps = await page.locator('[data-testid="emp-steps"] > .emp-add').evaluateAll((all) => all.map((one) => (one.getAttribute('data-step') || '-') + ' ' + one.querySelector('button').id).join(', '));
    const group = await page.locator('[data-testid="emp-steps"] button').count(), line = await page.locator('[data-testid="emp-payroll"]').count();
    return { ok: group === 4 && line === 0 && steps === '1 emp_items, 2 emp_payrun, 3 emp_paysum, - emp_paycal', saw: steps + '; ' + group + ' buttons in the group, ' + line + ' not-done lines' };
  });
  await w.step('C2', 'Pay run: the day boxes carry the calendar mark, hours line up, Post leads after Work out and is on screen', async () => {
    await payRun(); await workOut();
    const marked = await page.locator('#emp_sheet input[data-cbdf]').evaluateAll((all) => all.filter((box) => /svg/.test(getComputedStyle(box).backgroundImage)).length);
    const lefts = await page.locator('#emp_sheet .pr-row input').evaluateAll((all) => [...new Set(all.map((box) => Math.round(box.getBoundingClientRect().left)))]);
    const post = await page.locator('#pr_post').boundingBox(), lead = await page.locator('#pr_post').evaluate((b) => !b.classList.contains('quiet'));
    return { ok: marked === 3 && lefts.length === 1 && lead && post.y + post.height <= 900, saw: marked + ' marked, hours boxes at x=' + lefts.join(',') + ', post leads ' + lead + ', post bottom ' + Math.round(post.y + post.height) };
  });
  await open(1366);
  await w.step('C3', 'Payroll summary: each person once, names on one line, a Total row', async () => {
    await summary();
    const text = await page.locator('[data-testid="paysum-list"]').innerText(), mira = (text.match(/Mira Kestrel/g) || []).length;
    const height = await page.locator('[data-testid="paysum-list"] tbody td').first().evaluate((cell) => cell.getBoundingClientRect().height);
    return { ok: mira === 1 && !/No pay this year/.test(text) && /Total AUD/.test(text) && height < 45, saw: 'Mira listed ' + mira + ' time(s), name cell ' + Math.round(height) + 'px' };
  });
  await open(1366);
  await w.step('C4', 'Pay calendar: one read; pay days, due dates and the missed day are marked; the latest pay day is open with each person', async () => {
    await page.click('[data-testid="emp_paycal"]'); await page.waitForSelector('[data-testid="paycal-day"]');
    const pay = await page.locator('.cbcal-tone-pay:not(.cbcal-legend i)').count(), due = await page.locator('td .cbcal-tone-due').count(), warn = await page.locator('td .cbcal-tone-warn').count();
    const people = await page.locator('[data-testid="paycal-people"] tbody tr').count();
    await shot('calendar', 1366);
    return { ok: reads.length === 1 && pay === 2 && due === 2 && warn === 1 && people === 4, saw: reads.join(' ') + ' · pay ' + pay + ', due ' + due + ', warn ' + warn + ', people ' + people };
  });
  await w.step('C5', 'pressing the missed day says so', async () => {
    await page.click('[data-cbcal-day="2026-12-11"]');
    const text = await page.locator('[data-testid="paycal-day"]').innerText();
    return { ok: /No pay run with a line for each person covers/.test(text), saw: text.replace(/\s+/g, ' ') };
  });
  await w.step('C6', 'Later pressed twice, the first answer last: the months on screen keep their own pay day', async () => {
    slow.done = 0; slow.calendar = [1500, 50];
    await page.click('[data-testid="paycal-next"]'); await page.click('[data-testid="paycal-next"]');
    await page.waitForSelector('[data-testid="paycal-day"]');
    const seen = async () => ({ month: await page.locator('[data-cbcal-month]').first().getAttribute('data-cbcal-month'), days: await page.locator('td:has(.cbcal-tone-pay)').evaluateAll((all) => all.map((one) => one.getAttribute('data-cbcal-day')).join(',')) });
    const before = await seen();
    for (let turn = 0; turn < 40 && slow.done < 2; turn++) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    const after = await seen();
    return { ok: slow.done === 2 && before.days === before.month + '-13' && after.days === before.days && after.month === before.month, saw: slow.done + ' answers; before the late one ' + before.days + ', after it ' + (after.days || 'no pay day') };
  });
  await w.step('C7', 'the sheet closed before the answer: nothing breaks', async () => {
    slow.done = 0; slow.calendar = [600]; const errors = w.errs.length;
    await page.click('[data-testid="paycal-next"]'); await page.click('#emp_x');
    for (let turn = 0; turn < 40 && slow.done < 1; turn++) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    return { ok: slow.done === 1 && w.errs.length === errors, saw: slow.done + ' answer after closing, ' + (w.errs.length - errors) + ' new page errors' };
  });
  for (const width of [1152, 390]) { await open(width); await page.click('[data-testid="emp_paycal"]'); await page.waitForSelector('[data-testid="paycal-day"]'); await shot('calendar', width); }

  const { rule13 } = require('./lib/rule13.cjs');
  await open(1366); await payRun(); await workOut();
  await rule13(w, 'R1', 'People › Pay run worked out', 'emp_sheet', page);
  await open(1366); await summary();
  await rule13(w, 'R2', 'People › Payroll summary', 'emp_sheet', page);
  await open(1366); await page.click('[data-testid="emp_paycal"]'); await page.waitForSelector('[data-testid="paycal-day"]');
  await rule13(w, 'R3', 'People › Pay calendar', 'emp_sheet', page);
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
});
