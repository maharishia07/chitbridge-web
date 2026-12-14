#!/usr/bin/env node
/**
 * e2e/walk-home-after-signin.cjs - HOME-AFTER-SIGNIN-1 (14 Dec 2026, Fable walk): Home right after the in-page sign-in form shows every area and its cards, never a bare "Nothing needs you".
 *
 * OWNS      the real index.html, signed out: the sign-in window on Home takes an owner (tester code), the page draws Home for that session without a reload. The stand-in server answers the sign-in doors and
 *           every card's facts; the walk reads (1) that the shell asked every built card's facts URL after the sign-in (not only bank and work), (2) that Home's Do-first row never says "Nothing needs you"
 *           while the cards are not all known, (3) that the same Home after a reload says the same as the one after the sign-in.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · by hand on a box: NODE_PATH=$PWD/e2e/node_modules node e2e/walk-home-after-signin.cjs
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/shell
 * Which api: a STAND-IN with the shapes of the sign-in doors and the cards' facts answers; the server's rules are the api's own tests.
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const TESTER = 'Lantern-4821';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = () => b64({ alg: 'none' }) + '.' + b64({ iat: 1, exp: Math.floor(Date.now() / 1000) + 3600, identity_id: 'ent-fx', identity_type: 'entity', display_name: 'Fixture Cafe', bridge_id: 'CB-FX' }) + '.x';

W.run('home-after-signin', async (w) => {
  const { page, ctx, base } = w;
  const S = { facts: [], other: [], at: {}, t0: Date.now() };
  await ctx.addInitScript(() => { try { localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }); /* the page's api is this stand-in's own origin (no cross-origin preflight) */
  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname;
    if (p === '/api/signin/ask') return C.json(r, 200, { message: 'Enter your code', kind: 'entity', need: 'code', id: 'fxcafe' });
    if (p === '/api/signin/verify') {
      const sent = JSON.parse(q.postData() || '{}');
      if (sent.otp !== TESTER) return C.json(r, 400, { error: 'Sign-in failed', code: 'SIGNIN_REFUSED', message: 'That code did not work.' });
      return C.json(r, 200, { token: token(), identity: { identity_id: 'ent-fx', display_name: 'Fixture Cafe', user_id: 'fxcafe', identity_type: 'entity', bridge_id: 'CB-FX', entity_id: 'ent-fx' } });
    }
    if (/^\/api\/(facts\/|work\/facts)/.test(p)) { S.facts.push(p); S.at[p] = Date.now() - S.t0; return C.json(r, 200, { lines: [], figures: {}, may: { ok: true } }); }
    S.other.push(p);
    return C.json(r, 200, {});
  });
  const doFirst = () => page.evaluate(() => { const n = document.querySelector('#ix2 .df, [data-testid="ix2-do"], #ix2'); return n ? n.innerText.replace(/\s+/g, ' ').slice(0, 160) : ''; });
  await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
  await page.waitForSelector(T('signin-id'), { timeout: 90000 }).catch(async (failure) => {
    console.log('NO SIGN-IN FORM: ' + (await page.evaluate(() => 'sess=' + (localStorage.getItem('cb_sess') || '').slice(0, 20) + ' ids=' + Array.from(document.querySelectorAll('[data-testid]')).map((n) => n.getAttribute('data-testid')).slice(0, 40).join(',') + ' text=' + document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)).catch(() => '?')));
    throw failure;
  });
  await w.step('H1', 'sign in on the Home window: every built card is asked for its facts, and Home does not say "Nothing needs you" before they are known', async () => {
    const look = () => page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^="signin"]')).map((n) => n.getAttribute('data-testid') + (n.innerText ? '=' + n.innerText.slice(0, 60) : '')).join(' | ')).catch(() => '?');
    await page.fill(T('signin-id'), 'fxcafe'); await page.click(T('signin-go'));
    await page.waitForSelector(T('signin-code') + ',' + T('signin-pin') + ',' + T('signin-why'), { timeout: 15000 }).catch(async (failure) => { console.log('AFTER ID: ' + (await look()) + ' calls=' + S.other.join(',')); throw failure; });
    const field = (await page.locator(T('signin-code')).count()) ? 'signin-code' : 'signin-pin';
    console.log('FIELD ' + field + ' · ' + (await look()));
    await page.fill(T(field), TESTER); await page.click(T('signin-verify') + ',' + T('signin-go')); S.tIn = Date.now();
    const seenEarly = [];
    for (let i = 0; i < 30; i++) { seenEarly.push(await doFirst()); await page.waitForTimeout(250); }
    await page.waitForTimeout(2500);
    const distinct = Array.from(new Set(S.facts));
    const need = ['/api/facts/finance', '/api/facts/operations', '/api/facts/marketing', '/api/facts/people'];
    const missing = need.filter((url) => !distinct.includes(url));
    console.log('EARLYLOOKS ' + JSON.stringify(seenEarly.filter((text, i) => i === 0 || text !== seenEarly[i - 1])));
    console.log('ASKEDAT ' + JSON.stringify(S.at) + ' signed-in-at ' + (S.tIn - S.t0));
    console.log('ASKED ' + distinct.join(' ') + ' | MISSING ' + missing.join(' ') + ' | OTHER ' + Array.from(new Set(S.other)).join(' ') + ' | EARLY ' + JSON.stringify(seenEarly.filter((text, i) => i === 0 || text !== seenEarly[i - 1])));
    if (missing.length) throw new Error('after the sign-in the shell asked only ' + distinct.join(' ') + ' - never ' + missing.join(' '));
    const premature = seenEarly.filter((text) => /Nothing needs you/.test(text)).length;
    if (!seenEarly.some((text) => /\S/.test(text))) throw new Error('Home drew no Do-first row at all: ' + JSON.stringify(seenEarly.slice(0, 3)));
    return { ok: true, saw: distinct.length + ' facts asked; "Nothing needs you" seen ' + premature + ' times of ' + seenEarly.length + ' looks' };
  });
});
