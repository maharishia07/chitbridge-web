#!/usr/bin/env node
/**
 * e2e/walk-pay-runs.cjs — PEOPLE › Past pay runs, WALKED (app/cap-pay-runs.js, opened by the button on the People bar). Made-up people only.
 * Black box, a stand-in api answering inside the page. The figures are the SERVER's: this walk only holds that the screen asks once and shows them.
 *   P1 payroll_suite OFF: no button
 *   P2 the button opens the list: one GET, pay day, period, people, net, paid and still to pay of each run
 *   P3 an opened line shows each person's figures, the advance where there is one, money paid without a name and the entry number
 *   P4 "Show more" asks the next page once and adds its runs
 *   P5 the server refuses the seat (403): its words show with the code, no figure
 *   Pictures for the eye at 1138x730 and 390 wide go to SHOTS (default e2e/shots-pay-runs)
 *   Module paths the page loads at runtime (named here for the trace row): '/app/cap-pay-runs.js' '/app/cap-payrun.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-pay-runs.cjs [--show]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const W = require('./lib/walk.cjs');
const J = require('./lib/contract.cjs').json;
const SHOTS = process.env.SHOTS || path.join(__dirname, 'shots-pay-runs');

const person = (name, net, paid, owed, advance) => ({ person: name.toLowerCase().replace(/\W/g, ''), name, net_minor: net, paid_minor: paid, owed_minor: owed, advance_minor: advance });
const run = (n, payDay, from, people, unnamed) => {
  const sum = (key) => people.reduce((total, one) => total + one[key], 0);
  return { run_id: 'r' + n, entry_id: 'e' + n, entry_no: 'PAY/' + n, pay_day: payDay, period_from: from, period_to: payDay, net_minor: sum('net_minor'), paid_minor: sum('paid_minor'), advance_minor: sum('advance_minor'), owed_minor: sum('owed_minor'), unnamed_minor: unnamed || 0, people };
};
const FIRST = [
  run(9, '2026-12-25', '2026-12-12', [person('Jun Abara', 258723, 0, 258723, 0), person('Kit Lowen', 166800, 100000, 66800, 0), person('Mel Soren', 170000, 170000, 0, 0)]),
  run(8, '2026-12-11', '2026-11-28', [person('Jun Abara', 258723, 258723, 0, 0), person('Kit Lowen', 166800, 174800, 0, 8000)], 5000),
  { run_id: 'r7', entry_id: 'e7', entry_no: 'PAY/7', pay_day: '2026-11-27', period_from: null, period_to: null, net_minor: 0, paid_minor: 0, advance_minor: 0, owed_minor: 310000, unnamed_minor: 0, people: [] }
];
const SECOND = [run(6, '2026-11-13', '2026-10-31', [person('Mel Soren', 170000, 170000, 0, 0)])];

W.run('pay-runs', async (w) => {
  const { page, ctx, base } = w;
  const CHOICE = { key: 'books', label: 'Books and costs', why: 'Sees the whole shop and what it costs.', level: 'commenter', whole_entity: true, can_see_costs: true };
  const S = { suite: 'off', mode: 'ok', reads: [] };
  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname;
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country: 'AU' } });
    if (p === '/api/entities/policy' && q.method() === 'GET') return J(r, 200, { flags: { payroll_suite: S.suite }, schema: {} });
    if (p === '/api/people/pay-items') return J(r, 200, { items: [] });
    if (p === '/api/people') return J(r, 200, { people: [], may: { add: { ok: true } }, access_choices: [CHOICE], counts: { on: 0, off: 0 }, payroll: { here: true, said: '' } });
    if (p === '/api/books/pay-runs') {
      S.reads.push(u.search);
      if (S.mode === 'seat') return J(r, 403, { code: 'PAY_DETAILS_SEAT', message: 'Only the owner and your own accountant can see pay.', detail: 'Only the owner and your own accountant can see pay.' });
      const page2 = u.searchParams.get('page') === '2';
      return J(r, 200, { currency: 'AUD', runs: page2 ? SECOND : FIRST, total: 4, page: page2 ? 2 : 1, limit: 50 });
    }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  fs.mkdirSync(SHOTS, { recursive: true });

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const open = async () => { await page.goto(base + '/employees.html'); await page.waitForSelector('[data-testid="emp-bar"], [data-testid="emp-fail"]', { timeout: 20000 }); await page.waitForTimeout(600); };
  const list = async () => { await page.click('[data-testid="emp_payruns"]'); await page.waitForSelector('[data-testid="payrun-past-r9"], [data-testid="payruns-refusal"]', { timeout: 5000 }); await page.waitForTimeout(400); };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });

  await page.setViewportSize({ width: 1138, height: 730 });
  await open();
  await w.step('P1', 'payroll_suite off: no Past pay runs button', async () => {
    const n = await page.locator('[data-testid="emp_payruns"]').count();
    return { ok: n === 0, saw: n + ' buttons' };
  });
  S.suite = 'on'; await open();
  await w.step('P2', 'the button opens the list with one read and the server figures', async () => {
    S.reads.length = 0; await list(); await shot('1138-list');
    const all = await txt('[data-testid="payruns-list"]');
    return { ok: S.reads.length === 1 && /5,?955\.23/.test(all) && /2,?708\.00/.test(all) && /3,?255\.23/.test(all) && /3,?100\.00/.test(all), saw: JSON.stringify(S.reads) + ' · ' + all };
  });
  await w.step('P3', 'an opened line: each person, the advance, the money without a name, the entry', async () => {
    await page.click('[data-testid="payrun-past-r8"]'); await page.waitForSelector('[data-testid="payruns-inside-r8"]', { timeout: 5000 }); await page.waitForTimeout(400); await shot('1138-opened');
    const inside = await txt('[data-testid="payruns-inside-r8"]');
    return { ok: /Jun Abara/.test(inside) && /80\.00/.test(inside) && /50\.00/.test(inside) && /PAY\/8/.test(inside), saw: inside };
  });
  await w.step('P4', 'Show more asks page 2 once and adds its run', async () => {
    S.reads.length = 0; await page.click('[data-testid="payruns-more"]'); await page.waitForSelector('[data-testid="payrun-past-r6"]', { timeout: 5000 });
    const more = await page.locator('[data-testid="payruns-more"]').count();
    return { ok: S.reads.length === 1 && /page=2/.test(S.reads[0]) && more === 0, saw: JSON.stringify(S.reads) + ' · ' + more + ' more buttons' };
  });
  await page.setViewportSize({ width: 390, height: 800 });
  await open(); await list(); await shot('390-list');
  await page.click('[data-testid="payrun-past-r8"]'); await page.waitForSelector('[data-testid="payruns-inside-r8"]', { timeout: 5000 }); await page.waitForTimeout(400); await shot('390-opened');
  S.mode = 'seat'; await open();
  await w.step('P5', 'the seat is refused: the server words with their code and no figure', async () => {
    await list();
    const say = await txt('[data-testid="payruns-refusal"]'), code = await page.getAttribute('[data-testid="payruns-refusal"]', 'data-cb-error-code');
    return { ok: code === 'PAY_DETAILS_SEAT' && /Only the owner/.test(say) && (await page.locator('[data-testid^="payrun-past-"]').count()) === 0, saw: code + ' · "' + say + '"' };
  });
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
});
