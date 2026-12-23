#!/usr/bin/env node
/**
 * e2e/walk-payrun.cjs — PEOPLE › Pay run (preview, then post), WALKED (payroll build S04 and S05, 23 Dec 2026; app/cap-payrun.js, opened from the People bar).
 * Black box, a stand-in api answering inside the page (nothing leaves the runner). The figures are the SERVER's (hand case 10 of HAND-FIGURES-PAYROLL-AU.md): this walk only holds that the screen sends and shows them.
 *   P1 payroll_suite OFF: the People bar has no Pay run button
 *   P2 payroll_suite ON: the button is there; the sheet lists the three people switched on and the Post button is live (P6 holds what it sends)
 *   P3 Work out sends ONE POST /api/people/pay-calc {pay_date, lines[3]} with hours only where typed; each row shows the server's four figures, the totals show 7,511.23 / 1,556.00 / 901.35 / 5,955.23
 *   P4 a person with no pay details: the server's sentence shows beside the row with data-cb-error-code, the totals say they wait for every line
 *   P5 the server refuses the seat (403): its words show with the code, no figure
 *   P6 Post sends ONE POST /api/people/pay-run with the same lines, the typed period and the basis the server stamped on the worked-out figures; the screen says it was posted
 *   P7 the server answers the figures moved (409 PAY_RUN_CHANGED): its words show with the code, nothing is called posted
 *   P8 Payroll summary (S07): with the switch on the button is beside Pay run; with a day picked the screen sends ONE GET /api/people/payroll/ytd?as_at= and shows the income year, each person's four server figures and the server totals
 *   R1 RULE 13 (e2e/lib/rule13.cjs): the sheet with the figures, Cream and Dark at 1366 and 390, AA contrast, no clipping
 *   Module paths the page loads at runtime (named here for the trace row): '/app/cap-payrun.js' '/app/cap-payroll-summary.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-payrun.cjs [--show]
 * One line per path: "ID · path · PASS/FAIL (what it saw)".
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const J = C.json;

W.run('payrun', async (w) => {
  const { page, ctx, base } = w;
  const may = (o) => Object.assign({ access: { ok: true }, email: { ok: true }, reset_pin: { ok: true }, switch: { ok: true, to: 'off' }, cover: { ok: true } }, o || {});
  const CHOICE = { key: 'books', label: 'Books and costs', why: 'Sees the whole shop and what it costs.', level: 'commenter', whole_entity: true, can_see_costs: true };
  const person = (id, name) => ({ id, name, user_id: id + '@walk-shop.br', sign_in_as: id + '@walk-shop', role: 'Staff', phone: '', state: 'on', jobs: 0, last_at: null, access: CHOICE, may: may(), cover: null, cover_options: [] });
  const PEOPLE = [person('p1', 'Jun Abara'), person('p2', 'Kit Lowen'), person('p3', 'Mel Soren')];
  const LINES = [
    { person_id: 'p1', gross_minor: 326923, withheld_minor: 68200, super_minor: 39231, net_minor: 258723 },
    { person_id: 'p2', gross_minor: 224200, withheld_minor: 57400, super_minor: 26904, net_minor: 166800 },
    { person_id: 'p3', gross_minor: 200000, withheld_minor: 30000, super_minor: 24000, net_minor: 170000, last: { pay_date: '2026-09-11', currency: 'AUD', gross_minor: 190000, net_minor: 160000 }, change: { gross_minor: 10000, net_minor: 10000 } }
  ];
  const TOTALS = { by_currency: [{ currency: 'AUD', n: 3, gross_minor: 751123, withheld_minor: 155600, super_minor: 90135, net_minor: 595523 }] };
  const NO_PAY = 'No pay details are kept for this person, so their pay was not worked out.';
  const S = { suite: 'off', mode: 'ok', sent: [], posts: [], postMode: 'ok', reads: [] };
  const BASIS = 'c3d4e5f6'.repeat(4);

  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), m = q.method(), p = u.pathname;
    let body = null; try { body = q.postData() ? JSON.parse(q.postData()) : null; } catch (_) {}
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country: 'AU' } });
    if (p === '/api/entities/policy' && m === 'GET') return J(r, 200, { flags: { payroll_suite: S.suite }, schema: {} });
    if (p === '/api/people/pay-items') return J(r, 200, { items: [] });
    if (p === '/api/people' && m === 'GET') return J(r, 200, { people: PEOPLE, may: { add: { ok: true } }, access_choices: [CHOICE], counts: { on: 3, off: 0 }, payroll: { here: true, said: '' } });
    if (p === '/api/people/pay-calc' && m === 'POST') {
      S.sent.push(body);
      if (S.mode === 'seat') return J(r, 403, { code: 'PAY_DETAILS_SEAT', message: 'Only the owner and your own accountant can work out pay.', detail: 'Only the owner and your own accountant can work out pay.' });
      if (S.mode === 'nopay') return J(r, 200, { pay_date: body.pay_date, lines: [LINES[0], LINES[1], { person_id: 'p3', refused: { code: 'PAY_CALC_NO_PAY', reason: NO_PAY } }], totals: null });
      return J(r, 200, { pay_date: body.pay_date, lines: LINES, totals: TOTALS, basis: BASIS });
    }
    if (p === '/api/people/payroll/ytd' && m === 'GET') {
      S.reads.push(u.search);
      return J(r, 200, { available: true, year: { label: '2026-27', start: '2026-07-01', end: '2027-06-30' }, people: [{ employee_id: 'p1', name: 'Jun Abara', currency: 'AUD', lines: 2, gross_minor: 653846, withheld_minor: 136400, super_minor: 78462, net_minor: 517446 }, { employee_id: 'p2', name: 'Kit Lowen', currency: 'AUD', lines: 1, gross_minor: 224200, withheld_minor: 57400, super_minor: 26904, net_minor: 166800 }], totals: { by_currency: [{ currency: 'AUD', n: 2, gross_minor: 878046, withheld_minor: 193800, super_minor: 105366, net_minor: 684246 }] } });
    }
    if (p === '/api/people/pay-run' && m === 'POST') {
      S.posts.push(body);
      if (S.postMode === 'changed') return J(r, 409, { code: 'PAY_RUN_CHANGED', message: 'The figures have changed since you worked them out. Work the run out again.', detail: 'The figures have changed since you worked them out. Work the run out again.' });
      return J(r, 200, { ok: true, duplicate: false, entry_id: 'e-1', entry_no: 1, posting_date: body.pay_date });
    }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const open = async () => { await page.goto(base + '/employees.html'); await page.waitForSelector('[data-testid="emp-bar"], [data-testid="emp-fail"]', { timeout: 20000 }); await page.waitForTimeout(600); };
  const sheet = async () => { await page.click('[data-testid="emp_payrun"]'); await page.waitForSelector('[data-testid="payrun-work"]', { timeout: 5000 }); await page.fill('[data-testid="payrun-date"]', '2026-09-25'); };

  await open();
  await w.step('P1', 'payroll_suite off: the People bar has no Pay run button', async () => {
    const n = await page.locator('[data-testid="emp_payrun"]').count();
    return { ok: n === 0, saw: n + ' Pay run buttons' };
  });
  S.suite = 'on'; await open();
  await w.step('P2', 'payroll_suite on: the button is there; three people are listed; Post is live', async () => {
    await sheet();
    const rows = await page.locator('[data-testid^="payrun-row-"]').count(), post = await page.locator('#pr_post').getAttribute('aria-disabled').catch(() => null), all = await txt('[data-testid="payrun-list"]');
    return { ok: rows === 3 && post !== 'true' && /Jun Abara/.test(all), saw: rows + ' rows · post disabled ' + post };
  });
  await w.step('P3', 'Work out sends ONE POST with hours only where typed; each row shows the server figures and the totals are the server totals', async () => {
    S.sent.length = 0; await page.fill('[data-testid="payrun-hours-1"]', '76'); await page.click('[data-testid="payrun-work"]');
    await page.waitForFunction(() => /7,?511\.23/.test((document.querySelector('[data-testid="payrun-totals"]') || {}).textContent || ''), null, { timeout: 5000 });
    const sent = S.sent[0] || {}, tot = await txt('[data-testid="payrun-totals"]'), row2 = await txt('[data-testid="payrun-result-1"]');
    const lines = sent.lines || [];
    return { ok: S.sent.length === 1 && sent.pay_date === '2026-09-25' && lines.length === 3 && lines[1].hours === '76' && lines[0].hours === undefined && /1,?556\.00/.test(tot) && /901\.35/.test(tot) && /5,?955\.23/.test(tot) && /2,?242\.00/.test(row2) && /1,?668\.00/.test(row2), saw: JSON.stringify(sent) + ' · ' + tot + ' · ' + row2 };
  });
  await w.step('P4', 'a person with no pay details: the server sentence beside the row with its code; the totals wait', async () => {
    S.mode = 'nopay'; await page.click('[data-testid="payrun-work"]');
    await page.waitForFunction(() => document.querySelector('[data-testid="payrun-result-2"] [data-cb-error-code]'), null, { timeout: 5000 });
    const line = await txt('[data-testid="payrun-result-2"]'), code = await page.getAttribute('[data-testid="payrun-result-2"] [data-cb-error-code]', 'data-cb-error-code'), tot = await txt('[data-testid="payrun-totals"]');
    return { ok: code === 'PAY_CALC_NO_PAY' && line === NO_PAY && /every line is worked out/.test(tot), saw: code + ' · "' + line + '" · "' + tot + '"' };
  });
  await w.step('P5', 'the server refuses the seat: its words show with the code', async () => {
    S.mode = 'seat'; await page.click('[data-testid="payrun-work"]');
    await page.waitForSelector('[data-testid="payrun-refusal"]', { timeout: 5000 });
    const say = await txt('[data-testid="payrun-refusal"]'), code = await page.getAttribute('[data-testid="payrun-refusal"]', 'data-cb-error-code');
    return { ok: code === 'PAY_DETAILS_SEAT' && /Only the owner/.test(say), saw: code + ' · "' + say + '"' };
  });
  S.mode = 'ok'; await page.click('[data-testid="payrun-work"]'); await page.waitForFunction(() => /7,?511\.23/.test(document.querySelector('[data-testid="payrun-totals"]').textContent), null, { timeout: 5000 });
  await w.step('P6', 'Post sends the same lines, the typed period and the stamp, and says it was posted', async () => {
    await page.fill('[data-testid="payrun-from"]', '2026-09-12'); await page.fill('[data-testid="payrun-to"]', '2026-09-25'); S.posts.length = 0;
    await page.click('#pr_post'); await page.waitForFunction(() => /Posted to the books/.test((document.querySelector('[data-testid="payrun-out"]') || {}).textContent || ''), null, { timeout: 5000 });
    const sent = S.posts[0] || {}, lines = sent.lines || [];
    return { ok: S.posts.length === 1 && sent.pay_date === '2026-09-25' && sent.period_from === '2026-09-12' && sent.period_to === '2026-09-25' && sent.basis === BASIS && lines.length === 3 && lines[1].hours === '76', saw: JSON.stringify(sent) };
  });
  await w.step('P7', 'the figures moved: the server words show with their code and nothing is called posted', async () => {
    S.postMode = 'changed'; await page.click('#pr_post');
    await page.waitForSelector('[data-testid="payrun-refusal"]', { timeout: 5000 });
    const say = await txt('[data-testid="payrun-out"]'), code = await page.getAttribute('[data-testid="payrun-refusal"]', 'data-cb-error-code');
    return { ok: code === 'PAY_RUN_CHANGED' && /Work the run out again/.test(say) && !/Posted to the books/.test(say), saw: code + ' · "' + say + '"' };
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await require('./lib/rule13.cjs').rule13(w, 'R1', 'People › Pay run with the worked-out figures', 'emp_sheet', page);
  await w.step('P8', 'Payroll summary: one read with the day, the income year, each person and the totals as the server sent them', async () => {
    await page.click('[data-testid="payrun-close"]'); await page.getByRole('button', { name: 'Discard' }).click(); /* the app asks before dropping typed hours */
    await page.click('#emp_paysum'); await page.waitForSelector('[data-testid="paysum-show"]', { timeout: 5000 });
    await page.fill('[data-testid="paysum-date"]', '2026-12-23'); S.reads.length = 0; await page.click('[data-testid="paysum-show"]');
    await page.waitForSelector('[data-testid="paysum-list"]', { timeout: 5000 });
    const year = await txt('[data-testid="paysum-year"]'), list = await txt('[data-testid="paysum-list"]'), tot = list;
    return { ok: S.reads.length === 1 && S.reads[0] === '?as_at=2026-12-23' && /2026-27/.test(year) && /1 Jul 2026/.test(year) && /No pay this year/.test(list) && /6,?538\.46/.test(list) && /5,?174\.46/.test(list) && /2,?242\.00/.test(list) && /8,?780\.46/.test(tot) && /6,?842\.46/.test(tot), saw: JSON.stringify(S.reads) + ' · ' + year + ' · ' + list + ' · ' + tot };
  });
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
});
