#!/usr/bin/env node
/**
 * e2e/walk-home-after-signin.cjs - HOME-AFTER-SIGNIN-1 (14 Dec 2026, Fable walk): after the in-page sign-in Home draws every card as its own read arrives; one slow read holds no other card.
 *
 * OWNS      the real index.html, signed out: the sign-in window takes an owner (tester code) and Home draws for that session without a reload. The stand-in api answers the sign-in doors and every card's
 *           facts; ONE read at a time is held 30 s (practice, entity, bank, work, settings), and for each hold the walk writes which fact reads were asked in the first 8 s and what Home's Do-first row says.
 *           The walk fails when a held read keeps another card's facts from being asked, or when Home says "Nothing needs you" while a read is still held.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · by hand on a box: NODE_PATH=$PWD/e2e/node_modules node e2e/walk-home-after-signin.cjs
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/shell
 * Which api: a STAND-IN with the shapes of the sign-in doors and the cards' facts answers; the server's rules are the api's own tests.
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const TESTER = 'Lantern-4821';
const HOLD_MS = 30000;
const HOLDS = [['none', null], ['practice', /practice/], ['entity', /^\/api\/entities\/me/], ['bank facts', /^\/api\/facts\/bank/], ['work facts', /^\/api\/work\/facts/], ['settings', /settings|governance/]];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = () => b64({ alg: 'none' }) + '.' + b64({ iat: 1, exp: Math.floor(Date.now() / 1000) + 3600, identity_id: 'ent-fx', identity_type: 'entity', display_name: 'Fixture Cafe', bridge_id: 'CB-FX' }) + '.x';

W.run('home-after-signin', async (w) => {
  const { page, ctx, base } = w;
  const S = { hold: null, facts: [], other: [] };
  await ctx.addInitScript(() => { try { localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }); /* the page's api is this stand-in's own origin (no cross-origin preflight) */
  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname;
    if (p === '/api/signin/ask') return C.json(r, 200, { message: 'Enter your code', kind: 'entity', need: 'code', id: 'fxcafe' });
    if (p === '/api/signin/verify') {
      const sent = JSON.parse(q.postData() || '{}');
      if (sent.otp !== TESTER) return C.json(r, 400, { error: 'Sign-in failed', code: 'SIGNIN_REFUSED', message: 'That code did not work.' });
      return C.json(r, 200, { token: token(), identity: { identity_id: 'ent-fx', display_name: 'Fixture Cafe', user_id: 'fxcafe', identity_type: 'entity', bridge_id: 'CB-FX', entity_id: 'ent-fx' } });
    }
    const isFacts = /^\/api\/(facts\/|work\/facts)/.test(p);
    if (S.hold && S.hold.test(p)) await new Promise((done) => setTimeout(done, HOLD_MS)); /* the held read: slow, then answered */
    if (isFacts) { S.facts.push(p); return C.json(r, 200, { lines: [], figures: {}, may: { ok: true } }); }
    S.other.push(p);
    return C.json(r, 200, {});
  });
  const doFirst = () => page.evaluate(() => { const n = document.querySelector('#ix2'); return n ? n.innerText.replace(/\s+/g, ' ').slice(0, 140) : ''; });
  const signIn = async (pattern) => {
    await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
    await page.evaluate(() => { try { localStorage.removeItem('cb_sess'); } catch (_) {} }).catch(() => {});
    await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
    await page.waitForSelector(T('signin-id'), { timeout: 90000 });
    await page.fill(T('signin-id'), 'fxcafe'); await page.click(T('signin-go'));
    await page.waitForSelector(T('signin-code'), { timeout: 15000 });
    await page.fill(T('signin-code'), TESTER);
    S.facts.length = 0; S.other.length = 0; S.hold = pattern; /* held from the sign-in click on, never before */
    await page.click(T('signin-verify'));
  };
  const report = [];
  const ONLY = process.env.HOLDIDX ? [HOLDS[Number(process.env.HOLDIDX)]] : HOLDS; /* HOLDIDX=n: one hold per run (a held step is slow) */
  for (const [name, pattern] of ONLY) {
    await w.step('H-' + name, 'sign in on Home while the ' + name + ' read is held 30 s: the other cards are still asked and drawn, Home does not say "Nothing needs you"', async () => {
      S.hold = null;
      await page.goto('about:blank');
      await signIn(pattern);
      const looks = [];
      for (let i = 0; i < 16; i++) { looks.push(await doFirst()); await page.waitForTimeout(500); }
      const asked = Array.from(new Set(S.facts)).map((u) => u.replace('/api/', ''));
      const premature = looks.filter((t) => /Nothing needs you/.test(t)).length;
      const line = name + ': asked ' + (asked.join(' ') || 'nothing') + ' · "Nothing needs you" in ' + premature + ' of ' + looks.length + ' looks · last look: ' + looks[looks.length - 1].slice(0, 70);
      console.log('HOLD ' + line);
      report.push({ name, asked: asked.length, premature });
      const baseline = 6; /* the six fact reads the stand-in's Home asks with nothing held */
      if (name !== 'none' && !/facts/.test(name) && asked.length < baseline) throw new Error('the held ' + name + ' read kept ' + (baseline - asked.length) + ' card reads from being asked: ' + line);
      if (premature) throw new Error('Home said "Nothing needs you" while the ' + name + ' read was still held: ' + line);
      return { ok: true, saw: line };
    });
  }
});
