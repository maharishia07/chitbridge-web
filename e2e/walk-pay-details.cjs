#!/usr/bin/env node
/**
 * e2e/walk-pay-details.cjs - PAY DETAILS and PAY ITEMS, WALKED (PPL-53 slice 1: public/app/cap-pay-details.js on employees.html).
 * Black box on a FIXTURE shop: the site is served from this checkout, the api is a stand-in answering inside the page (the contract of api #2037:
 * GET/PUT /api/people/:id/pay, GET /api/people/pay-items, PUT /api/people/pay-items/:key). Nothing reaches a real api. Run on a booked box or CI only.
 * It proves: the owner reads and saves (rate in whole minor units, bank sent only as typed, a changed field only) · the bank is shown as its tail ·
 * a TFN-shaped value is refused with PAY_TFN_REFUSED painted by the one renderer · a staff seat gets 403 and sees a greyed row with the sentence and NO pay content ·
 * the pay items switch and rename · not-ready says its word and draws no form · no calculated PAYG, net or super figure anywhere · the section 7 minimums
 * (AA contrast, nothing clipped, no sideways scroll, light and dark, 1366 and 390 px).
 *   NODE_PATH=C:/dev/toolset/node_modules/e2e node e2e/walk-pay-details.cjs      (or: sh C:/dev/toolset/e2e.sh <checkout> e2e/walk-pay-details.cjs)
 */
'use strict';
const TD = require('./lib/today.cjs');
const W = require('./lib/walk.cjs');
const { measure } = require('./lib/theme-measure.cjs');
const J = require('./lib/contract.cjs').json;

W.run('pay-details', async (w) => {
  const { page, ctx, base } = w;
  const SEAT = 'Only the owner and your own bookkeeper can see or change what a person is paid.';
  const S = { calls: [], seat: 'owner', unavailable: false, pay: null, tfn: false, items: null };
  const CHOICE = { key: 'counter', label: 'Counter only', why: 'Bills and sells.', level: 'editor', whole_entity: false, can_see_costs: false };
  const may = { access: { ok: true }, email: { ok: true }, reset_pin: { ok: true }, switch: { ok: true, to: 'off' }, cover: { ok: true } };
  const person = (id, name) => ({ id, name, user_id: id + '@walk-shop.br', sign_in_as: id + '@walk-shop', role: 'Cashier', phone: '', state: 'on', jobs: 0, last_at: TD.nowIso(), access: CHOICE, may, cover: null, cover_options: [] });
  S.items = [['ordinary', 'Ordinary pay', 'wages'], ['overtime', 'Overtime', 'wages'], ['allowance', 'Allowance', 'wages'], ['deduction', 'Deduction', 'wages_payable'], ['super', 'Super', 'super_payable']].map((x) => ({ item_key: x[0], kind: x[0], label: x[1], ledger_role: x[2], enabled: true }));
  const refuseSeat = (r) => J(r, 403, { type: 'about:blank', title: 'Forbidden', status: 403, code: 'PAY_DETAILS_SEAT', detail: SEAT, request_id: 'r1' });

  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
    let body = null; try { body = q.postData() ? JSON.parse(q.postData()) : null; } catch (_) {}
    S.calls.push(m + ' ' + p + (body ? ' ' + JSON.stringify(body) : ''));
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country: 'AU' } });
    if (p === '/api/people' && m === 'GET') return J(r, 200, { people: [person('p1', 'Asha Kumar'), person('p2', 'Ravi Nair'), person('p3', 'Meena Iyer')], may: { add: { ok: true } }, access_choices: [CHOICE], counts: { on: 3, off: 0 }, payroll: { here: false, said: 'Pay and payroll filings are not done in ChitBridge yet. Keep paying your people the way you do now.' } });
    if (!/^\/api\/people\/(pay-items|[^/]+\/pay)/.test(p)) return J(r, 404, { error: 'not found' });
    if (S.seat !== 'owner') return refuseSeat(r);
    if (p === '/api/people/pay-items' && m === 'GET') return J(r, 200, { items: S.items });
    const item = /^\/api\/people\/pay-items\/(.+)$/.exec(p);
    if (item && m === 'PUT') { const x = S.items.find((i) => i.item_key === item[1]); if (body.enabled !== undefined) x.enabled = body.enabled; if (body.label) x.label = body.label; return J(r, 200, { item: x }); }
    if (m === 'GET') return J(r, 200, S.unavailable ? { available: false, said: 'Pay details cannot be saved yet. They will be available shortly.' } : { available: true, pay: S.pay });
    if (S.tfn) return J(r, 400, { status: 400, code: 'PAY_TFN_REFUSED', detail: 'Do not enter a tax file number here. Tick "declaration held" instead: the number stays in your own records.' });
    const bank = body.bank ? { bank: { routing_masked: '****00', account_masked: '****5678' } } : {};
    S.pay = Object.assign({ person_id: 'p1', end_date: null, bank: null, fund_name: null, fund_ref: null, pack: {} }, S.pay || {}, body, bank, { pack: Object.assign({}, (S.pay || {}).pack, body.pack) });
    return J(r, 200, { pay: S.pay });
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const open = async () => { await page.goto(base + '/employees.html'); await page.waitForSelector('[data-testid="emp-bar"], [data-testid="emp-fail"]', { timeout: 20000 }); await page.waitForTimeout(500); };
  const openAsha = async () => { await open(); await page.click('[data-testid="emp-row-p1"]'); await page.waitForSelector('#emp_pay', { timeout: 6000 }); };
  const next = async () => { await page.click('#pay_next'); await page.waitForTimeout(150); };
  const wrote = (re) => S.calls.filter((c) => re.test(c));

  await w.step('PD1', 'Owner -> Asha -> Pay details -> nothing kept yet -> four steps (pay, when, bank and fund, facts) -> Save -> the view shows the rate, the bank as its tail', async () => {
    await openAsha(); await page.click('#emp_pay'); await page.waitForSelector('[data-testid="pay-none"]', { timeout: 6000 });
    await page.click('#pay_change'); await page.fill('#pay_rate', '85000'); await next();
    await page.selectOption('#pay_freq', 'fortnightly'); await page.fill('#pay_start', '2026-07-01'); await next();
    await page.fill('#pay_routing', '062000'); await page.fill('#pay_account', '12345678'); await page.fill('#pay_fund', 'Fixture Fund'); await next();
    const facts = await txt('[data-testid="pay-facts-later"]'); await next();
    const landed = await page.waitForSelector('[data-testid="pay-view"]', { timeout: 6000 }).then(() => true, () => false);
    if (!landed) {
      const country = await page.evaluate(() => (window.CBAvatar && CBAvatar.shopCountry && CBAvatar.shopCountry()) || 'none');
      const currency = await page.evaluate(() => { const pack = window.shopReg && shopReg('AU'); return pack ? pack.currency : 'no pack'; });
      return { ok: false, saw: 'no view after Save; out "' + (await txt('#pay_out')) + '"; country ' + country + '; currency ' + currency + '; calls ' + S.calls.slice(-3).join(' | ') };
    }
    const view = await txt('[data-testid="pay-view"]'), put = wrote(/^PUT \/api\/people\/p1\/pay/)[0] || '';
    return { ok: /85,000\.00/.test(view) && /a year/.test(view) && /5678/.test(view) && !/12345678/.test(view) && /"rate_minor":8500000/.test(put) && !/tfn|tax_file/i.test(put) && /facts of the country can be set after/.test(facts), saw: 'view "' + view.slice(0, 120) + '"; sent ' + put.slice(0, 160) };
  });
  await w.step('PD2', 'Change one field -> only that field is sent, the bank is not sent and not prefilled', async () => {
    S.calls.length = 0; await page.click('#pay_change'); await next(); await page.selectOption('#pay_freq', 'monthly'); await next();
    const routing = await page.inputValue('#pay_routing'); await next(); await next();
    await page.waitForSelector('[data-testid="pay-view"]', { timeout: 6000 });
    const put = wrote(/^PUT/)[0] || '';
    return { ok: /\{"frequency":"monthly"\}$/.test(put) && routing === '', saw: put + '; bank field "' + routing + '"' };
  });
  await w.step('PD3', 'A TFN-shaped value -> refused with the api sentence, stamped PAY_TFN_REFUSED, the number is not echoed back', async () => {
    S.tfn = true; await page.click('#pay_change'); await next(); await next(); await page.fill('#pay_fundref', '123 456 782'); await next(); await next();
    await page.waitForSelector('[data-cb-error-code="PAY_TFN_REFUSED"]', { timeout: 6000 });
    const said = await txt('[data-cb-error-code="PAY_TFN_REFUSED"]'), all = await txt('#emp_sheet'); S.tfn = false;
    return { ok: /Do not enter a tax file number/.test(said) && !/123 456 782/.test(all), saw: '"' + said.slice(0, 80) + '"' };
  });
  await w.step('PD4', 'No calculated figure anywhere on the pay sheet and the payroll line is unchanged', async () => {
    const sheet = await txt('#emp_sheet'); await page.click('#emp_x'); const line = await txt('[data-testid="emp-payroll"]');
    return { ok: !/withh|PAYG|net pay|take.home|sacrific/i.test(sheet) && /Pay and payroll filings are not done in ChitBridge yet/.test(line), saw: 'sheet words clean: ' + !/withh|PAYG|net pay|sacrific/i.test(sheet) + '; line "' + line.slice(0, 60) + '"' };
  });
  await w.step('PD5', 'Pay items -> five items, switch Overtime off and rename it -> the write carries only enabled and label', async () => {
    S.calls.length = 0; await open(); await page.click('#emp_items'); await page.waitForSelector('[data-testid="pay-items"]', { timeout: 6000 });
    const n = await page.locator('[data-testid="pay-items"] > li').count();
    await page.uncheck('#pi_on_overtime'); await page.fill('#pi_name_overtime', 'Extra hours'); await page.click('#pi_save_overtime'); await page.waitForTimeout(500);
    const put = wrote(/^PUT \/api\/people\/pay-items\/overtime/)[0] || '', list = await txt('[data-testid="pay-items"]');
    return { ok: n === 5 && /\{"enabled":false,"label":"Extra hours"\}$/.test(put) && /Owed to staff, not tax withheld/.test(list), saw: n + ' rows; ' + put };
  });
  await w.step('PD6', 'Not ready (available:false) -> the api word, no form, no Change button', async () => {
    S.unavailable = true; await openAsha(); await page.click('#emp_pay'); await page.waitForSelector('[data-testid="pay-unavailable"]', { timeout: 6000 });
    const said = await txt('[data-testid="pay-unavailable"]'), forms = await page.locator('#pay_change, [data-testid="pay-form"]').count(); S.unavailable = false;
    return { ok: /cannot be saved yet/.test(said) && forms === 0, saw: '"' + said + '"; form controls ' + forms };
  });
  await w.step('PD7', 'A staff seat (403 PAY_DETAILS_SEAT) -> the row is greyed with the server sentence, nothing about pay is read, the Pay items button is greyed too', async () => {
    S.seat = 'staff'; S.calls.length = 0; await open(); await page.click('[data-testid="emp-row-p1"]'); await page.waitForSelector('#emp_pay', { timeout: 6000 });
    const dis = await page.$eval('#emp_pay', (b) => b.disabled), why = await txt('[data-testid="emp_pay-why"]'), itemsDis = await page.$eval('#emp_items', (b) => b.disabled).catch(() => 'missing');
    await page.click('#emp_pay', { force: true, timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300);
    const reads = wrote(/\/api\/people\/p1\/pay/).length, sheet = await txt('#emp_sheet'); S.seat = 'owner';
    return { ok: dis && why === SEAT && reads === 0 && itemsDis === true && !/Salary|Hourly|rate/i.test(sheet), saw: (dis ? 'greyed' : 'NOT greyed') + ': "' + why.slice(0, 60) + '"; pay reads ' + reads + '; items button disabled=' + itemsDis };
  });
  await w.step('PD8', 'Section 7 minimums -> the pay sheet in cream and dark at 1366 and 390 px: AA contrast, nothing clipped, no sideways scroll', async () => {
    const seen = [];
    for (const [wd, ht] of [[1366, 800], [390, 844]]) {
      await page.setViewportSize({ width: wd, height: ht });
      for (const th of ['cream', 'dark']) {
        await openAsha(); await page.evaluate((k) => { if (window.CBAvatar) CBAvatar.applyTheme(k); }, th);
        await page.click('#emp_pay'); await page.waitForSelector('[data-testid="pay-view"]', { timeout: 6000 }); await page.waitForTimeout(100);
        const bad = (await page.evaluate(measure)).filter((x) => x.ratio < x.need && /pay|Pay/.test(x.html + x.text));
        const clip = await page.$eval('#emp_sheet', (e) => e.scrollWidth > e.clientWidth + 1), hscroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        seen.push({ wd, th, ok: !bad.length && !clip && !hscroll, why: (bad.length ? 'contrast ' + bad[0].ratio + ' ' : '') + (clip ? 'clipped ' : '') + (hscroll ? 'h-scroll' : '') });
      }
    }
    await page.setViewportSize({ width: 1366, height: 800 });
    return { ok: seen.every((x) => x.ok), saw: seen.map((x) => x.wd + '/' + x.th + ':' + (x.ok ? 'ok' : 'FAIL ' + x.why)).join(' · ') };
  });
  w.note('PD9', 'Hand cases 9 (salary sacrifice shown) and 10 (three staff on one screen)', 'not built here: a sacrifice amount and a list of every person pay need api fields and a list route that do not exist; named as api asks in the PR');
});
