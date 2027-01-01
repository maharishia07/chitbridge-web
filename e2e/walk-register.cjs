#!/usr/bin/env node
/**
 * e2e/walk-register.cjs — NEW SHOP? REGISTER, WALKED FROM A SMALL APP (FX-UX2 F5, 2026-10-14).
 * Black box: Home's sign-in window (and a CBFrame page's) → "New shop? Register" → CB Settings › New shop (settings.html#/new) → User ID ·
 * e-mail → the code · the gov panel · the agree gate (reg-agree) → Verify → HOME, signed in. Never app.html. The form is the workshop's
 * own (app/register-form.js) — R6 proves app.html #/register still paints the same controls (e2e/fixtures.js mintEntity drives those).
 *   default   the API is a stand-in answering inside the page (nothing leaves the runner)
 *   --real    the local api (e2e/lib/real-stack.cjs: ../chitbridge-api/server.js on CB_REAL_DB, DEV_OTP 123456) — a real shop is minted
 * Then RULE 13: the form and the code step, Cream and Dark, 1366 and 390 px — AA contrast (lib/theme-measure.cjs), no clipped text, no
 * inner sideways scroll, nothing floating over a control, no link to app.html, copy within the text budget (≤140 chars, ≤2 sentences).
 *
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-register.cjs [--real] [--show]
 * One line per path: "ID · path · PASS/FAIL (what it saw)". Screenshots: e2e/shots/walk-register-NN.png.
 */
'use strict';
const TD = require('./lib/today.cjs');
const W = require('./lib/walk.cjs');
const REAL = process.argv.includes('--real');
const J = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

const walk = async (w) => {
  const { page, ctx, base } = w;
  const S = { calls: [], stack: null };
  const handle = 'walkreg' + String(Date.now()).slice(-6), email = handle + '@test.example';   /* clock-ok: a unique handle */
  let api = base;
  if (REAL) {
    S.stack = await require('./lib/real-stack.cjs').up({ webBase: base });
    api = S.stack.api;
    ctx.on('request', (q) => { if (q.url().startsWith(api) && q.method() !== 'GET' && q.method() !== 'OPTIONS') S.calls.push(q.method() + ' ' + new URL(q.url()).pathname + ' ' + (q.postData() || '')); });
  } else {
    await ctx.route('**/api/**', async (r) => {
      const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
      if (m !== 'GET') S.calls.push(m + ' ' + p + ' ' + (q.postData() || ''));
      if (p === '/api/entities/register') return J(r, 200, { email });
      if (p === '/api/entities/constitutions') return J(r, 200, { constitutions: [{ key: 'base', label: 'Base', is_default: true, capabilities: [] }], countries: [{ code: 'AU', name: 'Australia', currency: 'AUD', tax: { scheme: 'GST', id: 'ABN' } }, { code: 'IN', name: 'India', currency: 'INR', tax: { scheme: 'GST', id: 'GSTIN' } }], installation: { country: null } });
      if (p === '/api/entities/verify') return J(r, 200, { finish_registration: true, registration_token: 'walk-ticket', email }); /* three steps: the code proves the mailbox, the shop is made by register/finish */
      if (p === '/api/entities/register/finish') {
        const token = b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-new', identity_type: 'entity', display_name: handle, exp: Math.floor(TD.nowMs() / 1000) + 3600 }) + '.x';
        return J(r, 200, { token, entity: { identity_id: 'ent-new', identity_type: 'entity', display_name: handle, bridge_id: 'CBNEW0001' } });
      }
      if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: handle, ui_prefs: {} } });
      return J(r, 200, {});
    });
  }
  await ctx.addInitScript((a) => { try { localStorage.setItem('cb_api_base', a); } catch (_) {} }, api);

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const wrote = (re) => S.calls.filter((c) => re.test(c));
  const signedOut = async () => { await page.evaluate(() => { try { localStorage.removeItem('cb_sess'); } catch (_) {} }).catch(() => {}); };

  await page.goto(base + '/'); await signedOut(); await page.goto(base + '/');
  await w.step('R1', 'Home, signed out -> the sign-in window\'s "New shop? Register" points at CB Settings › New shop, never the workshop', async () => {
    await page.waitForSelector('[data-testid="signin-register"]', { timeout: 20000 });
    const href = await page.getAttribute('[data-testid="signin-register"]', 'href');
    return { ok: href === '/settings.html#/new', saw: 'href ' + href };
  });
  await w.step('R2', 'a CBFrame page (Tasks), signed out -> the same register door', async () => {
    await page.goto(base + '/tasks.html'); await page.waitForSelector('[data-testid="signin-register"]', { timeout: 20000 });
    const href = await page.getAttribute('[data-testid="signin-register"]', 'href');
    return { ok: href === '/settings.html#/new', saw: 'href ' + href };
  });
  await w.step('R3', 'Home -> press "New shop? Register" -> CB Settings › New shop: the User ID and e-mail fields, no sign-in window over it', async () => {
    await page.goto(base + '/'); await page.click('[data-testid="signin-register"]');
    await page.waitForSelector('[data-testid="reg-name"]', { timeout: 20000 });
    const url = page.url().replace(base, ''), side = await txt('[data-testid="skel-side"]'), win = await page.locator('.cbsh-signin [data-testid="signin-id"]').count(), bar = await txt('[data-testid="shell-header"]');
    /* requirement 23 (27 Dec): a visitor has no side menu, so neither "Your shop" nor "Country" can stand there; the page's name is on its bar */
    return { ok: /settings\.html#\/new$/.test(url) && side === '' && /Register/.test(bar) && win === 0, saw: url + ' · sidebar "' + side + '" · bar "' + bar.slice(0, 60) + '" · sign-in fields ' + win };
  });
  /* three steps (1 Jan 2027): details -> only the code -> set up and terms. The code step is measured on the way (R5), then the set-up step is read (R4) */
  const rule13 = (id, label) => require('./lib/rule13.cjs').rule13(w, id, label, 'set');
  let preselected = '';
  await w.step('R3b', 'New shop -> the Country first, then Business name, User ID, e-mail -> the code is sent and only the code is asked', async () => {
    await page.waitForSelector('[data-testid="reg-country"]', { timeout: 20000 });
    preselected = await page.locator('[data-testid="reg-country"]').inputValue();
    await page.selectOption('[data-testid="reg-country"]', 'AU');
    await page.fill('[data-testid="reg-shop-name"]', 'Walk Shop'); await page.fill('[data-testid="reg-name"]', handle); await page.fill('[data-testid="reg-email"]', email);
    await page.click('[data-testid="reg-submit"]');
    await page.waitForSelector('[data-testid="reg-otp"]', { timeout: 15000 });
    return { ok: true, saw: 'the code step' };
  });
  await rule13('R5', 'the code step');
  await w.step('R4', 'New shop -> the Country first, from the server list (the suggested one is picked, the user changes it) -> User ID + e-mail -> Create -> one register call carrying the country; the code step with the gov panel; Verify greyed until "These are right" is ticked', async () => {
    await page.fill('[data-testid="reg-otp"]', '123456'); await page.click('[data-testid="reg-submit"]');
    await page.waitForSelector('[data-testid="reg-agree"]', { timeout: 15000 });
    const reg = wrote(/POST \/api\/entities\/register /), gov = await page.locator('[data-testid="reg-gov"]').count();
    const greyed = await page.locator('[data-testid="reg-submit"]').isDisabled();
    return { ok: /^[A-Z]{2}$/.test(preselected) /* SET-REG-27: the suggested country, a real signal, is picked */ && reg.length === 1 && /"context"/.test(reg[0]) && /"country":"AU"/.test(reg[0]) && gov === 1 && greyed, saw: 'preselected "' + preselected + '" · ' + reg.length + ' register' + (reg[0] ? ' ' + (reg[0].match(/"country":"[A-Z]+"/) || ['no country'])[0] : '') + ' · gov panel ' + gov + ' · Verify greyed ' + greyed };
  });
  /* the gov panel and the agreement are on the set-up step now: measured there too, before it is used */
  await rule13('R5b', 'the set-up step');
  await w.step('R5c', 'Finish without the tick -> said at the tick, and no shop is made (no register/finish call)', async () => {
    await page.click('[data-testid="reg-submit"]');
    const said = await txt('[data-testid="reg-screen"] .cbf-e'), made = wrote(/POST \/api\/entities\/register\/finish/).length;
    return { ok: /accept the terms/i.test(said) && made === 0, saw: '"' + said + '" · finish calls ' + made };
  });
  await w.step('R5d', 'tick + Finish -> ONE register/finish call carrying agreed_at and the country picked', async () => {
    await page.check('[data-testid="reg-agree"]'); await page.click('[data-testid="reg-submit"]');
    await page.waitForSelector('[data-testid="reg-second-later"]', { timeout: 8000 });
    const made = wrote(/POST \/api\/entities\/register\/finish/);
    return { ok: made.length === 1 && /"agreed_at"/.test(made[0]) && /"country":"AU"/.test(made[0]), saw: made.length + ' finish' + (made[0] ? ' · ' + (made[0].match(/"agreed_at":"[^"]{10}/) || ['no agreed_at'])[0] : '') };
  });
  await w.step('R6', 'tick "These are right" + the code -> Verify -> one verify call carrying agreed_at -> HOME, signed in as the new shop (never app.html)', async () => {
    await page.waitForSelector('[data-testid="reg-second-later"]',{timeout:8000}); await page.click('[data-testid="reg-second-later"]'); await page.click('[data-testid="reg-lock-skip"]', { timeout: 8000 }).catch(() => {}); /* OWNER-LOCK: the optional lock PIN step, skipped */ /* C10: every new owner is stopped for a second contact before Home; Not now goes on */
    await page.waitForURL((u) => new URL(u).pathname === '/', { timeout: 20000 });
    await page.waitForSelector('[data-testid="cbavatar"]', { timeout: 20000 });
    const v = wrote(/POST \/api\/entities\/verify/), sess = await page.evaluate(() => JSON.parse(localStorage.getItem('cb_sess') || 'null'));
    const visited = S.calls.concat([page.url()]).some((c) => /app\.html/.test(c));
    return { ok: v.length === 1 && /"agreed_at"/.test(v[0]) && sess && sess.token && sess.role === 'entity' && !visited,
      saw: v.length + ' verify · now at ' + page.url().replace(base, '') + ' · cb_sess ' + (sess ? sess.role + ' ' + sess.name : 'none') };
  });
  await signedOut();
  await page.goto(base + '/settings.html#/new'); await page.waitForSelector('[data-testid="reg-name"]', { timeout: 20000 });
  await rule13('R7', 'the User ID step');
  await w.step('R8', 'the workshop keeps its door: app.html #/register paints the SAME form (reg-name · reg-email · reg-submit), mintEntity\'s controls', async () => {
    await page.goto(base + '/app.html#/register'); await page.waitForSelector('[data-testid="reg-name"]', { timeout: 20000 });
    const n = await page.locator('[data-testid="reg-name"],[data-testid="reg-email"],[data-testid="reg-submit"]').count();
    return { ok: n === 3, saw: n + ' of 3 controls' };
  });
  if (w.errs.length) w.note('R99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
  if (S.stack) S.stack.stop();
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('register', walk);
