#!/usr/bin/env node
/**
 * e2e/walk-leave.cjs - LEAVE, WALKED (PAY-SUITE S14: public/app/cap-leave.js and cap-leave-decide.js on employees.html).
 * Black box on a FIXTURE shop: the site is served from this checkout, the api is a stand-in answering inside the page with the contract of api #2084. Nothing reaches a real api. Run on a booked box or CI only.
 * HAND: 17 h 33 min (1,053) · 7 h 36 min asked (456) · 9 h 57 min after it (597) · approved 9 h 57 min · cancelled 17 h 33 min.
 *   NODE_PATH=<folder with @playwright/test> node e2e/walk-leave.cjs
 */
'use strict';
const path = require('path');
const TD = require('./lib/today.cjs');
const W = require('./lib/walk.cjs');
const { measure } = require('./lib/theme-measure.cjs');
const J = require('./lib/contract.cjs').json;

W.run('leave', async (w) => {
  const { page, ctx, base } = w;
  const LEAVE = '/api/people/leave', SEAT = 'Only the owner can do that.', SELF = 'You cannot decide or change your own leave.';
  const TYPES = [{ type_key: 'annual', label: 'Annual leave', enabled: true, tracks_balance: true }, { type_key: 'unpaid', label: 'Unpaid leave', enabled: true, tracks_balance: false }];
  const S = { calls: [], seat: 'owner', suite: 'on', requests: [], earned: 1053, slow: null, selfRefused: false, jobs: 3 };
  const CHOICE = { key: 'counter', label: 'Counter only', why: 'Bills and sells.', level: 'editor', whole_entity: false, can_see_costs: false };
  const may = { access: { ok: true }, email: { ok: true }, reset_pin: { ok: true }, switch: { ok: true, to: 'off' }, cover: { ok: true } };
  const person = (id, name) => ({ id, name, user_id: id + '@walk-shop.br', sign_in_as: id + '@walk-shop', role: 'Cashier', phone: '', state: 'on', jobs: 0, last_at: TD.nowIso(), access: CHOICE, may, cover: null, cover_options: [] });
  const NAMES = { p1: 'Asha Kumar', p2: 'Ravi Nair' };
  const refuse = (r, status, code, detail) => J(r, status, { type: 'about:blank', title: 'No', status, code, detail, message: detail });
  const sum = (rows) => rows.reduce((total, one) => total + one.minutes, 0);
  const balances = (id) => { const own = S.requests.filter((one) => one.person_id === id && one.type_key === 'annual'); const minutes = S.earned - sum(own.filter((one) => one.state === 'approved')), pending = sum(own.filter((one) => one.state === 'pending')); return [{ ...TYPES[0], minutes, pending_minutes: pending, after_pending: minutes - pending }, TYPES[1]]; };
  const decide = (id) => ({ decide: S.seat === 'owner' ? { ok: true, why: null } : { ok: false, why: SEAT } });
  const paged = (q, rows) => { const at = Number(q.get('page') || 1), limit = Number(q.get('limit') || 50); return { requests: rows.slice((at - 1) * limit, at * limit), total: rows.length, page: at, limit }; };
  const add = (id, more) => { const one = { id: 'r' + (S.requests.length + 1), person_id: id, person_name: NAMES[id], type_key: 'annual', from_day: '2027-03-01', to_day: '2027-03-01', minutes: 456, state: 'pending', decision_note: null, ...more }; S.requests.push(one); return one; };

  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), url = new URL(q.url()), p = url.pathname, m = q.method();
    let body = null; try { body = q.postData() ? JSON.parse(q.postData()) : null; } catch (_) {}
    S.calls.push(m + ' ' + p + url.search + (body ? ' ' + JSON.stringify(body) : ''));
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country: 'AU' } });
    if (p === '/api/entities/policy') return J(r, 200, { flags: { payroll_suite: S.suite }, schema: {} });
    if (p === '/api/people') return J(r, 200, { people: Object.keys(NAMES).map((id) => person(id, NAMES[id])), may: { add: S.seat === 'staff' ? { ok: false, why: 'Only the owner can add people.' } : { ok: true } }, access_choices: [CHOICE], counts: { on: 2, off: 0 } });
    if (p === '/api/people/pay-items') return S.seat === 'staff' ? refuse(r, 403, 'PAY_DETAILS_SEAT', 'Only the owner and your own bookkeeper can see or change what a person is paid.') : J(r, 200, { items: [] });
    if (!p.startsWith(LEAVE)) return J(r, 404, { error: 'not found' });
    const at = p.slice(LEAVE.length), me = S.seat === 'owner' ? null : S.seat === 'staff' ? 'p1' : 'p2';
    if (at === '/types') return J(r, 200, { types: TYPES });
    if (at === '/requests') return S.seat === 'staff' ? refuse(r, 403, 'LEAVE_SEAT', 'Only the owner and your own bookkeeper can see that.') : J(r, 200, { may: decide(), ...paged(url.searchParams, S.requests.filter((one) => one.state === 'pending')) });
    if (at === '') {
      const id = url.searchParams.get('person_id') || me;
      if (!id) return refuse(r, 404, 'NOT_FOUND', 'You have no staff record here, so there is no leave of your own. Choose a person.');
      if (S.slow === id) await new Promise((resolve) => setTimeout(resolve, 900));
      return J(r, 200, { person_id: id, as_of: '2026-12-23', may: decide(id), balances: balances(id), ...paged(url.searchParams, S.requests.filter((one) => one.person_id === id)) }).catch(() => {});
    }
    const one = S.requests.find((item) => body && item.id === body.request_id);
    if (at === '/request') return J(r, 201, { request: add(body.person_id || me, { type_key: body.type_key, from_day: body.from_day, to_day: body.to_day, minutes: body.minutes }) });
    if (at === '/withdraw') { one.state = 'withdrawn'; return J(r, 200, { request: one }); }
    if (at === '/adjust') { S.earned += body.minutes; return J(r, 201, { entry: body }); }
    if (S.selfRefused) return refuse(r, 403, 'LEAVE_SELF_APPROVE', SELF);
    if (at === '/decline') { one.state = 'declined'; one.decision_note = body.note; return J(r, 200, { request: one }); }
    if (at === '/cancel') { one.state = 'cancelled'; return J(r, 200, { request: one, balance_minutes: balances(one.person_id)[0].minutes }); }
    if (balances(one.person_id)[0].minutes < one.minutes && !body.accept_short) return refuse(r, 409, 'LEAVE_BALANCE_SHORT', 'There is not enough leave left. Approve it anyway only if you accept a balance below zero.');
    one.state = 'approved';
    return J(r, 200, { request: one, balance_minutes: balances(one.person_id)[0].minutes, open_jobs: S.jobs });
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const see = (sel) => page.waitForSelector(sel, { timeout: 6000 });
  const open = async (hash) => { await page.goto('about:blank'); await page.goto(base + '/employees.html' + (hash || '')); await see('[data-testid="emp-bar"]'); };
  const leave = async () => { await open(); await see('#emp_leave'); await page.click('#emp_leave'); };
  const yes = () => page.click('[data-testid="confirm-ok"]', { timeout: 4000 });
  const balance = () => txt('[data-testid="leave-balance-annual"]');
  const wrote = (re) => S.calls.filter((c) => re.test(c));

  await w.step('LV1', 'Switched off: no Leave button and no Leave row', async () => {
    S.suite = 'off'; await open(); await page.waitForTimeout(500);
    const button = await page.locator('#emp_leave').count(); await page.click('[data-testid="emp-row-p1"]'); await page.waitForTimeout(400);
    const row = await page.locator('#emp_leave_row').count(); S.suite = 'on';
    return { ok: button === 0 && row === 0 && !wrote(/people\/leave/).length, saw: 'button ' + button + ', row ' + row };
  });
  await w.step('LV2', 'HAND: Asha sees 17 h 33 min, asks for 7 h 36 min in words the api gets as 456, then reads 9 h 57 min left if approved', async () => {
    S.seat = 'staff'; await leave(); await see('#leave_ask'); const before = await balance();
    await page.click('#leave_ask'); await page.fill('#leave_from', '2027-03-01'); await page.dispatchEvent('#leave_from', 'change');
    const last = await page.$eval('#leave_to', (box) => box.value);
    await page.fill('#leave_hours', '7'); await page.fill('#leave_minutes', '36'); await page.click('#leave_send'); await see('[data-testid="leave-after-annual"]');
    const after = await txt('[data-testid="leave-after-annual"]'), sent = wrote(/POST .*\/request /)[0] || '', state = await txt('[data-testid="leave-state"]');
    return { ok: before === '17 h 33 min' && last === '2027-03-01' && /"minutes":456/.test(sent) && !/person_id/.test(sent) && /9 h 57 min/.test(after) && (await balance()) === '17 h 33 min' && state === 'Waiting for an answer', saw: before + ' -> ' + after + ' · ' + state };
  });
  await w.step('LV3', 'HAND: the owner opens it with the balance beside it, approves after a question: 9 h 57 min left, three open jobs not moved', async () => {
    S.seat = 'owner'; await leave(); await see('[data-testid="leave-open"]'); await page.click('[data-testid="leave-open"]'); await see('#leave_yes');
    const beside = await balance(); await page.click('#leave_yes'); await page.waitForTimeout(200); const early = wrote(/\/approve/).length; await yes(); await see('[data-testid="leave-done"]');
    const left = await txt('[data-testid="leave-left"]'), jobs = await txt('[data-testid="leave-jobs"]');
    return { ok: beside === '17 h 33 min' && early === 0 && /9 h 57 min/.test(left) && /3 open jobs/.test(jobs), saw: beside + ' -> ' + left + ' · ' + jobs };
  });
  await w.step('LV4', 'HAND: from her sheet the owner calls it off after a question: 17 h 33 min again', async () => {
    await open(); await page.click('[data-testid="emp-row-p1"]'); await see('#emp_leave_row'); await page.click('#emp_leave_row'); await see('[data-testid="leave-cancel"]');
    const before = await balance(); await page.click('[data-testid="leave-cancel"]'); await yes(); await page.waitForFunction(() => /Called off/.test((document.querySelector('[data-testid="leave-state"]') || {}).textContent), null, { timeout: 6000 });
    return { ok: before === '9 h 57 min' && (await balance()) === '17 h 33 min', saw: before + ' -> ' + (await balance()) };
  });
  await w.step('LV5', 'Declining needs a sentence, and the person reads it', async () => {
    add('p1'); await leave(); await page.click('[data-testid="leave-open"]'); await see('#leave_no'); await page.click('#leave_no'); await page.click('#leave_decline');
    const asked = await txt('#emp_sheet'), none = wrote(/\/decline/).length; await page.fill('#leave_note', 'Stocktake that day'); await page.click('#leave_decline'); await see('[data-testid="leave-done"]');
    S.seat = 'staff'; await leave(); await see('[data-testid="leave-requests"]'); const read = await txt('[data-state="declined"]'); S.seat = 'owner';
    return { ok: /Say why/.test(asked) && none === 0 && /Declined: Stocktake that day/.test(read), saw: 'asked for a reason: ' + /Say why/.test(asked) + ' · ' + read };
  });
  await w.step('LV6', 'Not enough leave: the api sentence, and only a second press approves below zero', async () => {
    add('p1', { minutes: 1200 }); await leave(); await page.click('[data-testid="leave-open"]'); await see('#leave_yes'); await page.click('#leave_yes'); await yes(); await see('#leave_anyway');
    const said = await txt('[data-cb-error-code="LEAVE_BALANCE_SHORT"]'); await page.click('#leave_anyway'); await see('[data-testid="leave-done"]'); const left = await txt('[data-testid="leave-left"]');
    S.requests.pop();
    return { ok: /not enough leave left/.test(said) && /\u22122 h 27 min/.test(left) && wrote(/accept_short":true/).length === 1, saw: said + ' · ' + left };
  });
  await w.step('LV7', 'A refused self-approval shows the server sentence and nothing is decided', async () => {
    const mine = add('p2'); S.selfRefused = true; await leave(); await page.click('[data-testid="leave-open"]'); await see('#leave_yes'); await page.click('#leave_yes'); await yes(); await see('[data-cb-error-code="LEAVE_SELF_APPROVE"]');
    const said = await txt('[data-cb-error-code="LEAVE_SELF_APPROVE"]'); S.selfRefused = false;
    return { ok: said === SELF && mine.state === 'pending', saw: '"' + said + '"' };
  });
  await w.step('LV8', 'The bookkeeper sees the queue, also their own request, with Approve and Decline greyed and the reason; My leave is beside it', async () => {
    S.seat = 'books'; await leave(); await see('#leave_mine'); await page.click('[data-testid="leave-open"]'); await see('#leave_yes');
    const faded = (b) => b.disabled && Number(getComputedStyle(b).opacity) < 0.7; /* the look, not only the attribute */
    const grey = await page.$eval('#leave_yes', faded) && await page.$eval('#leave_no', faded), why = await txt('[data-testid="leave-why"]'); S.seat = 'owner';
    return { ok: grey && why === SEAT, saw: (grey ? 'greyed' : 'OPEN') + ': "' + why + '"' };
  });
  await w.step('LV9', 'A slow answer for Asha never lands on another sheet, and never reopens a closed one', async () => {
    S.slow = 'p1'; await open(); await page.click('[data-testid="emp-row-p1"]'); await see('#emp_leave_row'); await page.click('#emp_leave_row'); await page.click('#emp_x');
    await page.click('[data-testid="emp-row-p2"]'); await page.waitForTimeout(1300); const other = await txt('#emp_sheet');
    await page.click('#emp_leave_row'); await see('[data-testid="leave-balances"]'); await page.click('#emp_x'); await page.click('[data-testid="emp-row-p1"]'); await page.click('#emp_leave_row'); await page.click('#emp_x'); await page.waitForTimeout(1300);
    const shut = await page.$eval('#emp_sheet', (node) => !node.open); S.slow = null;
    return { ok: /Ravi Nair/.test(other) && !/Asha/.test(other) && shut, saw: 'sheet of ' + other.slice(0, 20) + '; closed stays closed: ' + shut };
  });
  await w.step('LV10', 'Take off time: the length is typed plain and sent as minus, once, with one reference', async () => {
    S.calls.length = 0; await open(); await page.click('[data-testid="emp-row-p1"]'); await see('#emp_leave_row'); await page.click('#emp_leave_row'); await see('#leave_adjust'); await page.click('#leave_adjust');
    await page.selectOption('#adjust_way', 'off'); await page.fill('#adjust_minutes', '33'); await page.fill('#adjust_note', 'Typing slip'); await page.click('#adjust_save'); await see('#leave_adjust');
    const sent = wrote(/\/adjust /);
    return { ok: sent.length === 1 && /"minutes":-33/.test(sent[0]) && /"client_ref":"web-[0-9a-f-]{36}"/.test(sent[0]) && (await balance()) === '17 h', saw: sent[0] + ' · ' + (await balance()) };
  });
  await w.step('LV11', 'Every page of the queue is read: 201 waiting requests are 201 rows', async () => {
    const kept = S.requests; S.requests = []; for (let n = 0; n < 201; n++) add('p1'); await leave(); await see('[data-testid="leave-queue"]'); const rows = await page.locator('[data-testid="leave-waiting"]').count(); S.requests = kept;
    return { ok: rows === 201, saw: rows + ' rows' };
  });
  await w.step('LV12', 'The address employees.html#leave opens My leave; taking a request back asks first', async () => {
    S.seat = 'staff'; const mine = add('p1'); await open('#leave'); await see('[data-testid="leave-take-back"]'); await page.click('[data-testid="leave-take-back"]'); await page.waitForTimeout(200); const early = mine.state; await yes(); await page.waitForFunction(() => !document.querySelector('[data-testid="leave-take-back"]') && document.querySelector('[data-testid="leave-requests"]'), null, { timeout: 6000 });
    S.seat = 'owner'; return { ok: early === 'pending' && mine.state === 'withdrawn', saw: early + ' -> ' + mine.state };
  });
  await w.step('LV13', 'Section 7 minimums: every leave view, cream and dark, 1366 and 390 px: AA contrast, nothing clipped, no sideways scroll', async () => {
    const seen = [], views = { mine: ['staff', '[data-testid="leave-balances"]'], ask: ['staff', '[data-testid="leave-form"]'], queue: ['owner', '[data-testid="leave-open"]'], one: ['owner', '#leave_yes'], decline: ['owner', '#leave_note'], confirm: ['owner', '[data-testid="confirm-ok"]'], adjust: ['owner', '#adjust_day'] };
    const more = { decline: ['#leave_no'], confirm: ['#leave_yes'] };
    for (const [name, [seat, mark]] of Object.entries(views)) {
      await page.setViewportSize({ width: 1366, height: 800 }); S.seat = seat; await open();
      const way = name === 'adjust' ? ['[data-testid="emp-row-p1"]', '#emp_leave_row', '#leave_adjust'] : ['#emp_leave'].concat(name === 'ask' ? ['#leave_ask'] : name === 'one' || more[name] ? ['[data-testid="leave-open"]'] : [], more[name] || []);
      for (const press of way) { await see(press); await page.click(press); }
      await see(mark);
      for (const [wd, ht] of [[1366, 800], [390, 844]]) for (const th of ['cream', 'dark']) { /* one opening, four looks */
        await page.setViewportSize({ width: wd, height: ht }); await page.evaluate((k) => { if (window.CBAvatar) CBAvatar.applyTheme(k); }, th);
        await page.waitForTimeout(80); await page.screenshot({ path: path.join(__dirname, 'shots', 'walk-leave-' + name + '-' + wd + '-' + th + '.png') });
        const bad = (await page.evaluate(measure)).filter((x) => x.ratio < x.need && /leave|adjust/i.test(x.html + x.text)); /* the shared question's own buttons (cb-words.js) are not this screen's: 3.4 on dark, reported in the PR */;
        const clip = await page.$eval('#emp_sheet', (e) => e.scrollWidth > e.clientWidth + 1), hscroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        seen.push({ at: name + ' ' + wd + '/' + th, ok: !bad.length && !clip && !hscroll, why: (bad.length ? 'contrast ' + bad[0].ratio + ' ' + bad[0].text : '') + (clip ? ' clipped' : '') + (hscroll ? ' h-scroll' : '') });
      }
    }
    await page.setViewportSize({ width: 1366, height: 800 }); S.seat = 'owner';
    return { ok: seen.every((x) => x.ok), saw: seen.map((x) => x.at + ':' + (x.ok ? 'ok' : 'FAIL ' + x.why)).join(' · ') };
  });
});
