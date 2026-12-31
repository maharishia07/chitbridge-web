#!/usr/bin/env node
/**
 * e2e/walk-home-after-signin.cjs - HOME-AFTER-SIGNIN-1 + PRACTICE-LATE-ANSWER-1 (15 Dec 2026, Fable walk): after the in-page sign-in, one slow practice read neither hides the shop's figures for ever
 * nor writes a login's practice into another login's Home.
 *
 * OWNS      (nine cases; the ninth: a new shop with one unrelated card at 500 keeps Start here with the failure line above) the real index.html, signed out: the sign-in window takes an owner (tester code) and Home draws for that session without a reload. The stand-in api answers the sign-in doors, /me (a shop with a
 *           business, its books on), every card's facts WITH hand-set figures (To collect 979.00, 1 entry waiting; the bank card carries a signed statement) and the ONE practice read, which each case holds,
 *           answers, fails or drops. Passes when, in every case, Home never writes "Start here" (the shop has its business, books and statement) and never "Nothing needs you" while a read is out;
 *           while the practice answer is pending Home says "Still loading"; past the ceiling (books-practice.js UNKNOWN_LOGIN_WAIT, 8 s) the shop's figures are PAINTED; a firm that answers
 *           in time or late asks/keeps no shop figure and no card URL twice; a failed read says "Some of Home could not be read" with a styled Try again; and a late answer of user 1 never reaches user 2
 *           (a second sign-in in the same page, no reload: the first answer arrives after the second sign-in).
 * PLACE     31 Dec 2026, requirement 23 (one landing page): the client list left Home, so the firm and failed-practice cases read it on Network > Client work; the shop cases read Home. Start here is the card,
 *           not the header button "Start here next time". Every case ends within CASE_LIMIT and prints its seconds.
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
const FIGURE = 'To collect 979.00', WAITING = '1 entry waiting';
const FACTS = {
  '/api/facts/finance': { lines: [{ text: FIGURE }], figures: {}, may: { ok: true } },
  '/api/facts/accounts': { lines: [{ text: WAITING, tone: 'dn' }], figures: {}, may: { ok: true } },
  '/api/facts/bank': { lines: [{ text: 'Statement signed' }], figures: { statement: true }, may: { ok: true } },
  '/api/facts/crm': { lines: [{ text: '12 customers' }], figures: {}, may: { ok: true } },
  '/api/facts/compare': { lines: [{ text: 'Compared with AU' }], figures: {}, may: { ok: true } },
  '/api/facts/account': { lines: [{ text: 'Standard plan' }], figures: {}, may: { ok: true } },
};
const SHOP = { clients: [], own_trade: true };
const FIRM = { clients: [{ entity_id: 'cl-1', display_name: 'Client One', name: 'Client One', currency: 'AUD', country: 'AU' }], own_trade: false, total: 1, page: 1, limit: 50, has_more: false };
/* [name, how the practice read answers, viewport] */
const CASES = [
  ['held 30 s (a shop)', { wait: 30000, body: SHOP, slow: true, noList: true }, 1366],
  ['answers at 2 s: a shop', { wait: 2000, body: SHOP }, 1366],
  ['answers at 2 s: a firm', { wait: 2000, body: FIRM, net: true }, 1366],
  ['firm answer at 12 s', { wait: 12000, body: FIRM, net: true }, 1366],
  ['practice 500', { status: 500, net: true }, 1366],
  ['offline', { abort: true, net: true }, 1366],
  ['held 30 s (a shop), phone', { wait: 30000, body: SHOP, noList: true }, 390],
  ['a new shop, one unrelated card at 500: Start here stays, the failure line above', { wait: 0, body: SHOP, fresh: true, failCard: '/api/facts/crm' }, 1366],
  ['/me fails (500): no steps, only the failure line, never Start here or Nothing needs you', { wait: 0, body: SHOP, meStatus: 500 }, 1366],
  ['two sign-ins in one page: user 1 is a firm and answers late', { byUser: { 1: { wait: 16000, body: FIRM }, 2: { wait: 0, body: SHOP } }, twice: true, slow: true }, 1366],
];
const CASE_LIMIT = 100000; /* a case that cannot end says so, well inside two minutes */
const within = (ms, what, work) => { let timer; return Promise.race([work, new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(what + ': not within ' + ms / 1000 + ' s')), ms); })]).finally(() => clearTimeout(timer)); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = (who) => b64({ alg: 'none' }) + '.' + b64({ iat: 1, exp: Math.floor(Date.now() / 1000) + 3600, /* clock-ok: a token's expiry, not a business date */ identity_id: 'ent-fx', identity_type: 'entity', display_name: 'Fixture Cafe', bridge_id: 'CB-FX-' + who + '-' + who + who }) + '.x' + who;
const nowMs = () => Date.now(); /* clock-ok: a wait timer, not a business date */

W.run('home-after-signin', async (w) => {
  const { page, ctx, base } = w;
  const S = { how: null, who: 0, facts: [], all: [] };
  /* SLOWNESS ON PURPOSE (so a slow machine fails here on a fast box too): the cards' manifest is held, and the browser's processor is throttled, in every case */
  const HOLD_MANIFEST_MS = Number(process.env.HOLD_MANIFEST_MS || 9000), CPU_RATE = Number(process.env.CPU_RATE || 10);
  await ctx.route('**/app/manifest.json', async (r) => { if (S.how && S.how.slow) await new Promise((done) => setTimeout(done, HOLD_MANIFEST_MS)); return r.continue(); }); /* only the cases marked slow: the whole walk must stay short */
  const cdp = await ctx.newCDPSession(page);
  const throttle = (slow) => cdp.send('Emulation.setCPUThrottlingRate', { rate: slow ? CPU_RATE : 1 });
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
    if (p === '/api/entities/me' && S.how && S.how.meStatus) return C.json(r, S.how.meStatus, { error: 'Server error' });
    if (p === '/api/entities/me') return C.json(r, 200, { entity: { display_name: 'Fixture Cafe', country: 'AU', currency_code: 'AUD', ledger_on: !(S.how && S.how.fresh) } });
    if (/^\/api\/books-grants\/practice/.test(p)) {
      const asked = /x(\d+)$/.exec(String(q.headers().authorization || ''));
      const how = (S.how && S.how.byUser && asked && S.how.byUser[asked[1]]) || S.how || { wait: 0, body: SHOP };
      if (how.abort) return r.abort('failed');
      if (how.wait) await new Promise((done) => setTimeout(done, how.wait));
      const sent = how.status ? C.json(r, how.status, { error: 'Server error' }) : C.json(r, 200, how.body).catch(() => {});
      if (S.lateResolve && asked && asked[1] === '1') S.lateResolve(); /* user 1's held answer has now been sent */
      return sent;
    }
    if (/^\/api\/(facts\/|work\/facts)/.test(p)) {
      S.facts.push(p.replace('/api/', ''));
      if (S.how && S.how.failCard === p) return C.json(r, 500, { error: 'Server error' });
      if (S.how && S.how.fresh) return C.json(r, 200, p === '/api/facts/bank' ? { lines: [], figures: {}, may: { ok: true } } : { lines: [], figures: {}, may: { ok: true } });
      return C.json(r, 200, FACTS[p] || { lines: [], figures: {}, may: { ok: true } });
    }
    return C.json(r, 200, {});
  });
  const body = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  const shoot = (name) => { fs.mkdirSync('e2e/shots-home', { recursive: true }); return page.screenshot({ path: 'e2e/shots-home/' + name.replace(/[^a-z0-9]+/gi, '-') + '.png' }).catch(() => {}); };
  /* what Home held when a card did not paint (the failure line carries it: a 1-in-100 miss is read from the line, not re-run): the frames, the card spots and their reads, the rows, the asks */
  const homeState = () => page.evaluate((asked) => JSON.stringify({ frames: document.querySelectorAll('[data-testid="cbshell"]').length, more: (document.querySelector('.cbsh-more') || { children: [] }).children.length, rows: document.querySelectorAll('#ix2 [data-testid^="ix2-row"]').length, pass: !!document.querySelector('[data-facts-pass="1"]'), hold: document.documentElement.className, spots: Array.from(document.querySelectorAll('[data-testid^="shell-facts-"]')).map((spot) => spot.getAttribute('data-testid').slice(12) + ':' + (spot.getAttribute('data-read') || '-') + ':' + spot.textContent.length).join(' '), asked: asked.length }), asks()).catch((failure) => 'state unread: ' + failure.message);
  const asks = () => Array.from(new Set(S.facts));
  const startCard = () => page.evaluate(() => !!document.querySelector('[data-testid^="ix2-step-"]') || Array.from(document.querySelectorAll('.df-t')).some((line) => line.textContent.trim() === 'Start here'));
  /* Network > Client work is the client list's place; card reads counted from here are that page's own */
  const toClientWork = async () => {
    await until(() => !!document.querySelector('[data-facts-pass="1"]'), null, 30000).catch(() => {});
    await page.goto(base + '/network.html#work', { waitUntil: 'commit', timeout: 30000 });
    S.facts.length = 0; /* only once the new page has taken over: Home's last card reads can still go out while it is being left */
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
  };
  const sessionStored = () => page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('cb_sess') || 'null').token; } catch (_) { return false; } }, null, { timeout: 90000 });
  const formIn = async (how) => {
    await page.waitForSelector(T('signin-id'), { timeout: 90000 });
    await page.fill(T('signin-id'), 'fxcafe'); await page.click(T('signin-go'));
    await page.waitForSelector(T('signin-code'), { timeout: 30000 });
    await page.fill(T('signin-code'), TESTER);
    S.facts.length = 0; S.all.length = 0; S.how = how; /* the case's practice answer, from the sign-in click on */
    await page.click(T('signin-verify'));
    await sessionStored(); /* the clocks start here (a slow box signs in slowly) */
  };
  const freshForm = async () => {
    await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
    await page.evaluate(() => { try { localStorage.removeItem('cb_sess'); localStorage.removeItem('cb_practice_hint'); } catch (_) {} }).catch(() => {}); /* the last case's hint (per token tail) is not this case's */
    await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 60000 });
  };
  const until = (fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 30000, polling: 250 });
  const ONLY = process.env.HOLDIDX ? [CASES[Number(process.env.HOLDIDX)]] : CASES;
  await w.step('S1', 'Sign in: a wrong code is refused in words and nobody is signed in; the right code opens this shop, by its name', async () => {
    await throttle(false);
    await page.setViewportSize({ width: 1366, height: 900 });
    S.who = 0;
    S.how = { wait: 0, body: SHOP };
    await freshForm();
    await page.waitForSelector(T('signin-id'), { timeout: 90000 });
    await page.fill(T('signin-id'), 'fxcafe'); await page.click(T('signin-go'));
    await page.waitForSelector(T('signin-code'), { timeout: 30000 });
    await page.fill(T('signin-code'), 'Wrong-0000'); await page.click(T('signin-verify'));
    await until(() => ((document.querySelector('[data-testid="signin-why"]') || {}).textContent || '').trim().length > 0, null, 30000);
    const why = (await page.locator(T('signin-why')).textContent()).trim();
    const nobody = await page.evaluate(() => !localStorage.getItem('cb_sess'));
    await page.fill(T('signin-code'), TESTER); await page.click(T('signin-verify'));
    await sessionStored();
    await until(() => /Fixture Cafe/.test(document.body ? document.body.innerText : ''), null, 60000);
    await shoot('signin-wrong-then-right');
    const ok = why.length > 0 && nobody;
    if (ok) w.screen('SCR054', 'a wrong code is refused in words with nobody signed in; the right code opens Fixture Cafe by name');
    await page.evaluate(() => { try { localStorage.removeItem('cb_sess'); } catch (_) {} });
    return { ok, saw: 'refused "' + why + '" · nobody signed in ' + nobody + ' · then Fixture Cafe' };
  });
  for (const [name, how, width] of ONLY) {
    const oneCase = async () => {
      await throttle(how.slow);
      await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
      S.who = 0; /* user numbers count from 1 in every case (the stand-in tells user 1 from user 2 by it) */
      S.how = how; /* before the page loads: the slow cases hold the manifest from the first request */
      await freshForm();
      const samples = [];
      let cardSeen = '';
      const sampler = setInterval(() => { body().then((text) => { samples.push(text); return startCard().then((shown) => { if (shown && !cardSeen) cardSeen = text; }); }).catch(() => {}); }, 300);
      try {
        if (how.twice) {
          S.late = new Promise((done) => { S.lateResolve = done; });
          await formIn(how);
          await toClientWork();
          await until(() => /Still loading/.test(document.body ? document.body.innerText : ''), null, 15000);
          S.who = 2;
          await page.evaluate((second) => { localStorage.setItem('cb_sess', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('cb_sess')), { token: second }))); window.dispatchEvent(new StorageEvent('storage', { key: 'cb_sess' })); }, token(2)); /* user 2 signs in from another tab, no reload here; user 1's firm answer is still out */
        } else {
          await formIn(how);
          if (how.net && how.body === FIRM) await toClientWork();
        }
        const held = how.wait >= 10000 && !how.noList; /* user 2 of the two-sign-in case answers at once: only user 1 was held */
        const signedAt = nowMs();
        if (held) {
          await until(() => /Still loading/.test(document.body ? document.body.innerText : ''), null, 7000).catch(() => { throw new Error('with the practice answer pending Home did not say "Still loading": ' + (samples[samples.length - 1] || '').slice(0, 160)); });
          if (asks().length) throw new Error('shop cards were asked before the answer or the ceiling: ' + asks().join(' '));
          await shoot(name + ' at 3 s');
        }
        if (how.fresh) {
          await until(() => !!document.querySelector('[data-testid^="ix2-step-"]') && /could not be read/.test(document.body ? document.body.innerText : ''), null, 30000).catch(async () => { throw new Error('a new shop with one card at 500 lost Start here or its failure line: ' + (await body()).slice(0, 240)); });
          if (/Nothing needs you|See your To do/.test(await body())) throw new Error('a failed card was covered by Nothing needs you');
          await shoot(name);
          return { ok: true, saw: name + ' (cards asked: ' + asks().sort().join(',') + ')' };
        }
        if (how.meStatus) {
          await until(() => /could not be read/.test(document.body ? document.body.innerText : ''), null, 30000).catch(async () => { throw new Error('/me 500, page says: ' + (await body()).slice(0, 150)); });
          if (await page.evaluate(() => !!document.querySelector('[data-testid^="ix2-step-"]'))) throw new Error('a failed /me still drew steps');
          await shoot(name);
        }
        const shopHome = !how.meStatus && (!!how.status || !!how.abort || how.body === SHOP || how.twice);
        if (shopHome && !how.twice) {
          const t2 = nowMs();
          await until((asked) => !!document.querySelector('[data-facts-pass="1"]') && Array.from(document.querySelectorAll('[data-testid^="shell-facts-"]')).filter((spot) => asked.indexOf(spot.getAttribute('data-testid').replace('shell-facts-', '')) >= 0).every((spot) => /^(ok|failed)$/.test(spot.getAttribute('data-read') || '')), asks().map((url) => url.replace(/^facts\//, '').replace(/\/facts$/, '')), 60000).catch(() => { throw new Error('the cards asked were never all answered (a state, not a count): ' + asks().join(' ')); });
          if (held && nowMs() - t2 > 14500) throw new Error('the shop cards came ' + (nowMs() - t2) + ' ms after the Still loading frame: the ceiling is 8 s');
          await until((figure) => { const spot = document.querySelector('[data-testid="shell-facts-finance"]'); return !!spot && spot.textContent.includes(figure); }, FIGURE, 12000).catch(async () => { throw new Error('after the ceiling the Finance card did not paint "' + FIGURE + '": ' + (await body()).slice(0, 220) + ' · ' + (await homeState())); }); /* the card sits in a folded panel: its painted text is read from the card */
          await until((line) => document.body.innerText.includes(line), WAITING, 12000).catch(async () => { throw new Error('"' + WAITING + '" was not shown on Home: ' + (await body()).slice(0, 220)); });
          await shoot(name + ' after the ceiling');
        }
        if (how.noList) { /* requirement 23: Home does not wait for a client list it no longer shows */
          if (nowMs() - signedAt > 25000) throw new Error('the shop figures took ' + (nowMs() - signedAt) + ' ms: they waited for the 30 s practice read');
          if (S.all.some((asked) => asked.indexOf('/api/books-grants/practice') === 0)) throw new Error('Home read the practice list');
          if (await page.evaluate(() => !!document.querySelector('[data-testid="practice-loading"]'))) throw new Error('Home said "Still loading" for a client list');
        }
        if (how.body === FIRM && !how.twice) {
          await until(() => !!document.querySelector('#bp_practice'), null, 30000).catch(() => { throw new Error('the firm answer did not draw the practice'); });
          await until((figure) => !document.body.innerText.includes(figure), FIGURE, 10000).catch(() => {}); /* the shop figure goes when the firm's answer redraws; the check below says if it stayed */
          const text = await body();
          if (text.includes(FIGURE)) throw new Error('a shop figure is left standing in a firm\'s Home: ' + text.slice(0, 200));
          const dups = S.facts.length - asks().length;
          if (dups) throw new Error('a late firm answer asked ' + dups + ' card URL(s) a second time: ' + S.facts.join(' '));
          if (how.wait === 2000 && asks().length >= SHOP_FACTS.length) throw new Error('a firm that answered in time still asked the shop cards: ' + asks().join(' '));
        }
        if (how.status || how.abort) {
          await toClientWork();
          await until(() => !!document.querySelector('[data-testid="practice-failed"]'), null, 30000).catch(() => { throw new Error('a failed practice read left no line'); });
          const text = await body(), radius = await page.evaluate(() => { const b = document.querySelector('[data-testid="read-failed-retry"]'); return b ? getComputedStyle(b).borderRadius : ''; });
          if (!/Some of Home could not be read/.test(text)) throw new Error('the failed line did not say what failed in words a shop owner knows: ' + text.slice(0, 200));
          if (radius !== '18px') throw new Error('Try again is not drawn in the page\'s button style (radius "' + radius + '")');
          if (/no clients|client list/i.test(text)) throw new Error('a failed read was worded as clients: ' + text.slice(0, 200));
          await shoot(name + ' failed line');
        }
        if (how.twice) {
          await within(25000, 'user 1\'s held practice read was never sent', S.late); /* user 1's firm answer (held 16 s) has been sent, after user 2's sign-in */
          await until(() => !!document.querySelector('#bp_practice') || document.documentElement.classList.contains('bp-firm') || /^1:/.test(localStorage.getItem('cb_practice_hint') || ''), null, 2500).catch(() => {}); /* wait for the BAD state (user 1's practice in user 2's Home); the page has had its time to show it, the checks below say if it did */
          const mine = await page.evaluate(() => ({ practice: !!document.querySelector('#bp_practice'), firm: document.documentElement.classList.contains('bp-firm'), hint: localStorage.getItem('cb_practice_hint') || '', text: document.body.innerText, card: (document.querySelector('[data-testid="shell-facts-finance"]') || { textContent: '' }).textContent }));
          if (mine.practice || mine.firm || /Client One/.test(mine.text)) throw new Error('user 1\'s late answer reached user 2\'s Home: ' + JSON.stringify({ practice: mine.practice, firm: mine.firm }));
          if (/^1:/.test(mine.hint)) throw new Error('user 1\'s answer wrote the "firm" hint under user 2\'s token: ' + mine.hint);
          await page.goto(base + '/index.html', { waitUntil: 'commit', timeout: 30000 });
          await until((figure) => { const spot = document.querySelector('[data-testid="shell-facts-finance"]'); return !!spot && spot.textContent.includes(figure); }, FIGURE, 30000).catch(() => { throw new Error('user 2 lost the shop figures after user 1\'s answer arrived'); });
        }
      } finally { clearInterval(sampler); }
      const sawStart = cardSeen, sawNothing = samples.find((text) => /Nothing needs you|See your To do/.test(text));
      if (sawStart) throw new Error('a shop with its business, books and statement saw Start here: ' + sawStart.slice(0, 160));
      if (sawNothing) throw new Error('Home said "Nothing needs you" while a read was out: ' + sawNothing.slice(0, 160));
      const drawn = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^="shell-facts-"]')).map((spot) => spot.getAttribute('data-testid').replace('shell-facts-', '') + '=' + (spot.getAttribute('data-read') || 'unread')).join(' ')).catch(() => '?'); /* the cards this seat's Home draws, and each one's read: box and CI are compared by this line */
      return { ok: true, saw: name + ' (' + asks().length + ' card reads asked: ' + asks().sort().join(',') + '; ' + samples.length + ' looks, never Start here; drawn: ' + drawn + ')' };
    };
    await w.step('H-' + name, name + ': after the in-page sign-in', async () => {
      const from = nowMs(), secs = () => ' [' + Math.round((nowMs() - from) / 1000) + ' s]';
      try {
        const out = await within(CASE_LIMIT, name, oneCase());
        return { ok: out.ok, saw: out.saw + secs() };
      } catch (failure) {
        throw new Error(failure.message + secs());
      }
    });
  }
});
