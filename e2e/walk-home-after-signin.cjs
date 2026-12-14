#!/usr/bin/env node
/**
 * e2e/walk-home-after-signin.cjs - HOME-AFTER-SIGNIN-1 (14 Dec 2026, Fable walk): after the in-page sign-in, ONE slow practice read keeps no shop card from being asked for ever.
 *
 * OWNS      the real index.html, signed out: the sign-in window takes an owner (tester code) and Home draws for that session without a reload. The stand-in api answers the sign-in doors, /me, every card's
 *           facts and the ONE practice read, which each case holds, answers, fails or drops: held 30 s (a shop) · answers at 2 s (shop, firm) · firm answer at 12 s · 500 · offline · another user in the same browser.
 *           Passes when: while the practice answer is pending Home says "Still loading" and no "Start here" / "Nothing needs you"; past the ceiling (books-practice.js UNKNOWN_LOGIN_WAIT, 8 s) the shop
 *           cards are asked and drawn; a firm that answers in time asks no shop card (the call budget); a late firm answer redraws as the firm and asks no card URL twice; a failed read says the client
 *           list could not be read with Try again, never "no clients"; the hint is per sign-in, so the next user is held again.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · by hand on a box: HOLDIDX=n NODE_PATH=$PWD/e2e/node_modules node e2e/walk-home-after-signin.cjs  (n picks one case; a held case is slow)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/shell
 * Which api: a STAND-IN with the shapes of the sign-in doors, /me, the cards' facts and the practice read; the server's rules are the api's own tests.
 */
'use strict';
const fs = require('fs');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const TESTER = 'Lantern-4821';
const SHOP_FACTS = ['facts/finance', 'facts/accounts', 'facts/compare', 'facts/crm', 'facts/bank', 'work/facts'];
const SHOP = { clients: [], own_trade: true };
const FIRM = { clients: [{ entity_id: 'cl-1', display_name: 'Client One', name: 'Client One', currency: 'AUD', country: 'AU' }], own_trade: false, total: 1, page: 1, limit: 50, has_more: false };
/* [name, how the practice read answers, viewport] */
const CASES = [
  ['held 30 s (a shop)', { wait: 30000, body: SHOP }, 1366],
  ['answers at 2 s: a shop', { wait: 2000, body: SHOP }, 1366],
  ['answers at 2 s: a firm', { wait: 2000, body: FIRM }, 1366],
  ['firm answer at 12 s', { wait: 12000, body: FIRM }, 1366],
  ['practice 500', { status: 500 }, 1366],
  ['offline', { abort: true }, 1366],
  ['held 30 s (a shop), phone', { wait: 30000, body: SHOP }, 390],
  ['another user in the same browser', { wait: 30000, body: SHOP, again: true }, 1366],
];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = (who) => b64({ alg: 'none' }) + '.' + b64({ iat: 1, exp: Math.floor(Date.now() / 1000) + 3600, /* clock-ok: a token's expiry, not a business date */ identity_id: 'ent-fx', identity_type: 'entity', display_name: 'Fixture Cafe', bridge_id: 'CB-FX-' + who + '-' + who + who }) + '.x' + who;

W.run('home-after-signin', async (w) => {
  const { page, ctx, base } = w;
  const S = { how: null, who: 0, facts: [], all: [] };
  await ctx.addInitScript(() => { try { localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }); /* the page's api is this stand-in's own origin (no cross-origin preflight) */
  await ctx.route('**/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname;
    if (p === '/api/signin/ask') return C.json(r, 200, { message: 'Enter your code', kind: 'entity', need: 'code', id: 'fxcafe' });
    if (p === '/api/signin/verify') {
      const sent = JSON.parse(q.postData() || '{}');
      if (sent.otp !== TESTER) return C.json(r, 400, { error: 'Sign-in failed', code: 'SIGNIN_REFUSED', message: 'That code did not work.' });
      return C.json(r, 200, { token: token(++S.who), identity: { identity_id: 'ent-fx', display_name: 'Fixture Cafe', user_id: 'fxcafe', identity_type: 'entity', bridge_id: 'CB-FX', entity_id: 'ent-fx' } });
    }
    S.all.push(p);
    if (/^\/api\/books-grants\/practice/.test(p)) {
      const how = S.how || { wait: 0, body: SHOP };
      if (how.abort) return r.abort('failed');
      if (how.wait) await new Promise((done) => setTimeout(done, how.wait));
      return how.status ? C.json(r, how.status, { error: 'Server error' }) : C.json(r, 200, how.body);
    }
    if (/^\/api\/(facts\/|work\/facts)/.test(p)) { S.facts.push(p.replace('/api/', '')); return C.json(r, 200, { lines: [], figures: {}, may: { ok: true } }); }
    return C.json(r, 200, {});
  });
  const body = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  const shoot = (name) => { fs.mkdirSync('e2e/shots-home', { recursive: true }); return page.screenshot({ path: 'e2e/shots-home/' + name.replace(/[^a-z0-9]+/gi, '-') + '.png' }).catch(() => {}); };
  const signIn = async (how) => {
    await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
    await page.evaluate(() => { try { localStorage.removeItem('cb_sess'); } catch (_) {} }).catch(() => {});
    await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
    await page.waitForSelector(T('signin-id'), { timeout: 90000 });
    await page.fill(T('signin-id'), 'fxcafe'); await page.click(T('signin-go'));
    await page.waitForSelector(T('signin-code'), { timeout: 15000 });
    await page.fill(T('signin-code'), TESTER);
    S.facts.length = 0; S.all.length = 0; S.how = how; /* the case's practice answer, from the sign-in click on */
    await page.click(T('signin-verify'));
    await page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('cb_sess') || 'null').token; } catch (_) { return false; } }, null, { timeout: 90000 }); /* the sign-in is done: the clocks below start here (a slow box signs in slowly) */
  };
  const asks = () => Array.from(new Set(S.facts));
  const ONLY = process.env.HOLDIDX ? [CASES[Number(process.env.HOLDIDX)]] : CASES;
  for (const [name, how, width] of ONLY) {
    await w.step('H-' + name, name + ': after the in-page sign-in', async () => {
      await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
      if (how.again) { await signIn({ wait: 0, body: SHOP }); await page.waitForTimeout(3000); } /* the first user: answered "a shop", the hint says so for HIS token */
      await signIn(how);
      await page.waitForTimeout(3000);
      const early = { where: await page.evaluate(() => { const h = document.documentElement.className, w = !!document.getElementById('bp_wait'), a = !!document.querySelector('[data-testid="shell-areas"]'), st = Array.from(document.querySelectorAll('*')).filter((n) => n.children.length === 0 && /Start here/.test(n.textContent)).map((n) => { const p = n.closest('[id],[data-testid]'); return p ? (p.id || p.getAttribute('data-testid')) : '?'; }).join(','); return 'html.' + h + ' bp_wait=' + w + ' areas=' + a + ' startHereIn=' + st; }), text: await body(), asked: asks().length, urls: asks().join(' '), failed: await page.locator(T('practice-failed')).count() };
      await shoot(name + ' at 3 s');
      await page.waitForTimeout(8500);
      const after = { text: await body(), asked: asks().length, failed: await page.locator(T('practice-failed')).count(), retry: await page.locator(T('read-failed-retry')).count() };
      await shoot(name + ' after the ceiling');
      const waitedFor = how.wait >= 10000 || how.again;
      const facts = (what) => what + ' (3 s: ' + early.asked + ' reads asked' + (early.urls ? ' = ' + early.urls : '') + '; 11.5 s: ' + after.asked + ')';
      if (waitedFor) {
        if (!/Still loading/.test(early.text)) throw new Error('at 3 s with the practice answer pending Home did not say "Still loading" (' + early.where + '): ' + early.text.slice(0, 160));
        if (/Start here|Nothing needs you/.test(early.text)) throw new Error('at 3 s Home said work-to-do words before its reads were in: ' + early.text.slice(0, 160));
        if (early.asked) throw new Error('shop cards were asked before the answer or the ceiling: ' + facts(name));
        if (after.asked < SHOP_FACTS.length) throw new Error('past the ceiling the shop cards were not all asked: ' + facts(name) + ' ' + asks().join(' '));
        if (/Still loading/.test(after.text)) throw new Error('past the ceiling Home still says "Still loading"');
      }
      if (how.body === FIRM && how.wait === 2000 && after.asked >= SHOP_FACTS.length) throw new Error('a firm that answered in time still asked the shop cards: ' + asks().join(' '));
      if (how.body === SHOP && how.wait === 2000 && after.asked < SHOP_FACTS.length) throw new Error('a shop that answered in time did not get all its cards: ' + asks().join(' '));
      if (how.wait === 12000) {
        await page.waitForTimeout(5000);
        const dups = S.facts.length - asks().length;
        if (dups) throw new Error('a late firm answer asked ' + dups + ' card URL(s) a second time: ' + S.facts.join(' '));
        if (!(await page.locator('#bp_practice').count())) throw new Error('the late firm answer did not redraw Home as the firm\'s practice');
      }
      if (how.status || how.abort) {
        if (after.asked < SHOP_FACTS.length) throw new Error('a failed practice read left shop cards unasked: ' + asks().join(' '));
        if (!after.failed || !/client list could not be read/.test(after.text)) throw new Error('a failed practice read did not say the client list could not be read: ' + after.text.slice(0, 200));
        if (!after.retry) throw new Error('the failed practice line has no Try again');
        if (/no clients/i.test(after.text)) throw new Error('a failed read was worded "no clients"');
      }
      return { ok: true, saw: facts(name) + ' · ' + after.text.slice(0, 80) };
    });
  }
});
