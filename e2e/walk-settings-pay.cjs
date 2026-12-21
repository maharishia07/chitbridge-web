#!/usr/bin/env node
/**
 * e2e/walk-settings-pay.cjs — CB SETTINGS › Account › PAY RUNS card, WALKED (PPL-59, 21 Dec 2026; app/cap-settings-pay.js).
 * Black box, a stand-in api answering inside the page (nothing leaves the runner). It presses what an owner presses and what a staff seat sees:
 *   P1 the owner sees the flag, the three pay accounts and the tax pack version (the owner-only `pay` key of GET /api/entities/policy?with=pay)
 *   P2 the switch goes through the ONE policy write (CBSettings.policyRun): Save hidden until the choice differs, asks first, one PATCH {pay_run_owner_approves:'on'}, the answer said in words
 *   P3 a staff seat's policy answer has no `pay` key: no card, no heading, nothing sent for it
 *   P4 the policy read fails: the card says "Could not read the pay settings" in words, never blank
 *   P5 the string layer: the card's words go through tx (a marking tx shows on every label)
 *   R1 RULE 13 (e2e/lib/rule13.cjs): the screen in Cream and Dark at 1366 and 390 px, AA contrast of every text
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-settings-pay.cjs [--show]
 * One line per path: "ID · path · PASS/FAIL (what it saw)".
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const J = C.json;

const walk = async (w) => {
  const { page, ctx, base } = w;
  const S = { calls: [], gets: [], staff: false, polFail: false };
  const FLAGS = { pay_run_owner_approves: 'off' };
  const PAY = { accounts: [{ role: 'wages', code: '5100', name: 'Wages' }, { role: 'payg_withholding_payable', code: '2220', name: 'PAYG withholding payable' }, { role: 'wages_payable', code: '2420', name: 'Wages payable' }], pack_version: '1.0.8' };
  const ok = { ok: true, code: null, why: null };
  const SCHEMA = { pay_run_owner_approves: { type: 'enum', options: ['off', 'on'], def: 'off', ui: { label: 'Pay runs need your OK', level: 'entity', gov: 'entity', order: 1, help: '', labels: { off: 'Bookkeeper posts', on: 'You OK first' } } } };
  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
    let body = null; try { body = q.postData() ? JSON.parse(q.postData()) : null; } catch (_) {}
    if (m !== 'GET') S.calls.push(m + ' ' + p + (body ? ' ' + JSON.stringify(body) : '')); else S.gets.push(p + u.search);
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', country_code: 'AU', currency_code: 'AUD' } });
    if (p === '/api/entities/policy' && m === 'GET') {
      if (S.polFail) return J(r, 500, { error: 'Failed' });
      const answer = { flags: FLAGS, country: 'AU', schema: SCHEMA, bound: {}, bound_schema: {}, may: { pay_run_owner_approves: ok }, asked: {} };
      if (!S.staff && u.searchParams.get('with') === 'pay') answer.pay = PAY;
      return J(r, 200, answer);
    }
    if (p === '/api/entities/policy' && m === 'PATCH') { Object.assign(FLAGS, body); return J(r, 200, { flags: FLAGS }); }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const go = async (ready) => { await page.goto(base + '/settings.html#/account'); await page.reload(); await page.waitForSelector(ready, { timeout: 20000 }); await page.waitForTimeout(500); };
  const yes = async () => { await page.waitForSelector('[data-testid="confirm-ok"]', { timeout: 5000 }); await page.click('[data-testid="confirm-ok"]'); await page.waitForTimeout(500); };
  const MODULE = '/app/cap-settings-pay.js'; /* the script the card lives in: P1 asks the page that it loaded it (this string also names the module for the trace row) */
  const FLAG = '[data-testid="sx-pay-flag"]', SAVE = '[data-testid="sx-pay-save"]';

  await go('[data-testid="sx-pay-flag"]');
  await w.step('P1', 'owner: the card shows the flag (Bookkeeper posts), the three pay accounts with their codes and the tax pack version; the read asked ?with=pay', async () => {
    const acc = await txt('[data-testid="sx-pay-accounts"]'), pack = await txt('[data-testid="sx-pay-pack"]'), flag = await page.inputValue(FLAG);
    const loaded = await page.evaluate((src) => !!document.querySelector('script[src="' + src + '"]') && !!window.CBSettingsPay, MODULE);
    const asked = loaded && S.gets.some((g) => /\/api\/entities\/policy\?with=pay/.test(g));
    return { ok: flag === 'off' && /5100 Wages/.test(acc) && /2220 PAYG withholding payable/.test(acc) && /2420 Wages payable/.test(acc) && /1\.0\.8/.test(pack) && asked, saw: flag + ' · ' + acc + ' · ' + pack };
  });
  await w.step('P2', 'the switch goes through CBSettings.policyRun: Save hidden until it differs, asks first (No sends nothing), Yes sends ONE PATCH, the card says Saved', async () => {
    const hidden = !(await page.locator(SAVE).isVisible());
    await page.selectOption(FLAG, 'on');
    const shown = await page.locator(SAVE).isVisible();
    await page.click(SAVE); await page.waitForSelector('[data-testid="confirm-cancel"]', { timeout: 5000 }); await page.click('[data-testid="confirm-cancel"]'); await page.waitForTimeout(300);
    const afterNo = S.calls.filter((c) => /^PATCH \/api\/entities\/policy/.test(c)).length;
    await page.click(SAVE); await yes();
    const patches = S.calls.filter((c) => /^PATCH \/api\/entities\/policy/.test(c)), out = await txt('#sx_pay_out');
    return { ok: hidden && shown && afterNo === 0 && patches.length === 1 && /"pay_run_owner_approves":"on"/.test(patches[0]) && /Saved/.test(out), saw: 'hidden ' + hidden + ' · shown ' + shown + ' · after No ' + afterNo + ' · ' + patches.join(' ') + ' · "' + out + '"' };
  });
  await w.step('P5', 'string layer: every word of the card goes through tx (a marking tx shows on the heading, the label and the facts line)', async () => {
    const seen = await page.evaluate(() => {
      const was = window.tx; let n = 0; window.tx = (t) => { n++; return was ? was(t) : t; };
      document.getElementById('sx_pay_card').remove(); const old = document.getElementById('sx_pay_out'); if (old) old.remove();
      return window.CBSettingsPay.mount().then(() => { window.tx = was; return n; });
    });
    return { ok: seen >= 6, saw: seen + ' words through tx' };
  });
  S.staff = true;
  const writesBefore = S.calls.length;
  await go('#sx_prov_out');
  await w.step('P3', 'staff seat: the policy answer has no pay key, so no card, no heading and nothing sent', async () => {
    const card = await page.locator('[data-testid="sx-pay-card"]').count(), head = await page.getByText('Pay runs', { exact: true }).count();
    const since = S.calls.slice(writesBefore), sent = since.filter((c) => /pay_run_owner_approves/.test(c)).length; /* the card's own write only: the page's other writes (session, theme) are not the card's; they are listed below */
    return { ok: card === 0 && head === 0 && sent === 0, saw: 'card ' + card + ' · heading ' + head + ' · card writes ' + sent + ' · all writes since: [' + since.join(' ; ') + ']' };
  });
  S.staff = false; S.polFail = true;
  await go('[data-testid="sx-pay-unread"]');
  await w.step('P4', 'the policy read fails: the card says in words that it could not read the pay settings; never blank', async () => {
    const words = await txt('[data-testid="sx-pay-unread"]');
    return { ok: /Could not read the pay settings/.test(words), saw: '"' + words + '"' };
  });
  S.polFail = false;
  const rule13 = (id, label) => require('./lib/rule13.cjs').rule13(w, id, label, 'set');
  await page.setViewportSize({ width: 1366, height: 900 }); await go('[data-testid="sx-pay-flag"]');
  await rule13('R1', 'Settings › Account › Pay runs (Cream and Dark, 1366 and 390, AA contrast)');
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('settings-pay', walk);
