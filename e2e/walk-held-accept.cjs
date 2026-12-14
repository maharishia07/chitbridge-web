#!/usr/bin/env node
/**
 * e2e/walk-held-accept.cjs - P1 (circle counted run, 14 Dec 2026, shop au2gesu0): the owner's To do page: Accept and Return on an entry waiting for the owner's OK reach the server.
 *
 * OWNS      the real accounts.html with its real script list, an owner seat, a stand-in server: the To do row "entries waiting for your OK" (kind entries_to_ok) with one held entry:
 *           Accept -> confirm -> exactly ONE POST /api/books-actions/:id/accept with { store_id, body_hash, total_minor, currency } and an Idempotency-Key, the list read again; Return -> a note -> exactly ONE
 *           POST /api/books-actions/:id/return with { store_id, body_hash, reason }. Before the fix NO request left the browser: books-held-ok.js asked the page's core api() for 'actionsAccept', a row only
 *           books-grant-api.js declared, so the page said "Not posted. Nothing changed." and the error log heard nothing. Then the pattern: an unknown endpoint name reaches the error log.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · by hand on a box: NODE_PATH=$PWD/e2e/node_modules node e2e/walk-held-accept.cjs
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * Which api: a STAND-IN with the shapes of api PR #1313 (the accept and return doors); the server's rules are the api's own tests.
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const ACTION = '58bc1114-8e10-4971-950d-2a98ca22cf57', STORE = 'e0000000-0000-4000-8000-0000000000aa', ENTRY = 'f0000000-0000-4000-8000-0000000000bb';

W.run('held-accept', async (w) => {
  const { page, ctx, base } = w;
  const S = { posts: [], heldOpen: true, errors: [] };
  const held = () => ({ action_id: ACTION, store_id: STORE, kind: 'journal', narration: 'Held 3 Dec expense', total_minor: 33000, currency: 'AUD', body_hash: 'hash-58bc', by: 'Sam Bookkeeper' });
  const todo = () => (S.heldOpen ? [{ kind: 'entries_to_ok', count: 1, words: '1 entry is waiting for your OK.', items: [held()] }] : []);
  await ctx.route(base + '/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
    if (m === 'POST' && /^\/api\/books-actions\//.test(p)) {
      S.posts.push({ path: p, body: JSON.parse(q.postData() || '{}'), idem: q.headers()['idempotency-key'] || null });
      if (/\/accept$/.test(p)) { S.heldOpen = false; return C.json(r, 200, { action: { action_id: ACTION, state: 'accepted', entry_id: ENTRY }, entry: { entry_id: ENTRY, entry_no: 'MJ/2026-27/000009' } }); }
      S.heldOpen = false; return C.json(r, 200, { action: { action_id: ACTION, state: 'returned' } });
    }
    if (p === '/api/books/todo') return C.json(r, 200, { items: todo() });
    return C.json(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  const pending = [], seen = [];
  page.on('request', (rq) => pending.push(rq.url().replace(base, ''))); page.on('requestfinished', (rq) => pending.splice(pending.indexOf(rq.url().replace(base, '')), 1)); page.on('console', (m) => seen.push(m.text().slice(0, 140))); page.on('pageerror', (e) => seen.push('ERR ' + String(e.message).slice(0, 140)));
  /** opens To do afresh: leaves the page first, because a goto to the same #/todo address is only a hash change and keeps the old list */
  const open = async () => {
    await page.goto('about:blank');
    await page.goto(base + '/accounts.html#/todo', { waitUntil: 'commit', timeout: 60000 });
    await page.waitForSelector(T('held-accept-' + ACTION), { timeout: 60000 });
  };

  await open();
  await w.step('A1', 'owner To do: Accept and confirm sends exactly ONE accept with the total and currency of the row, and the list is read again', async () => {
    await page.click(T('held-accept-' + ACTION));
    await page.waitForSelector(T('confirm'), { timeout: 5000 }); await page.click(T('confirm-ok')); await page.waitForTimeout(900);
    const sent = S.posts.filter((x) => /\/accept$/.test(x.path));
    if (sent.length !== 1) throw new Error('expected exactly 1 accept, saw ' + sent.length);
    const b = sent[0].body;
    if (b.total_minor !== 33000 || b.currency !== 'AUD' || b.body_hash !== 'hash-58bc' || b.store_id !== STORE) throw new Error('accept body wrong: ' + JSON.stringify(b));
    if (!sent[0].idem) throw new Error('the accept carries no Idempotency-Key');
    if (await page.locator(T('held-accept-' + ACTION)).count()) throw new Error('the held row is still listed after the accept');
    return { ok: true, saw: 'one accept, ' + sent[0].body.total_minor + ' ' + sent[0].body.currency + ', key sent' };
  });
  S.posts.length = 0; S.heldOpen = true; await open();
  await w.step('R1', 'owner To do: Return with a note sends exactly ONE return with the note', async () => {
    await page.click(T('held-return-' + ACTION)); await page.waitForSelector(T('held-reason'), { timeout: 5000 });
    await page.fill(T('held-reason'), 'Please check the amount'); await page.click(T('held-send')); await page.waitForTimeout(900);
    const sent = S.posts.filter((x) => /\/return$/.test(x.path));
    if (sent.length !== 1) throw new Error('expected exactly 1 return, saw ' + sent.length);
    if (sent[0].body.reason !== 'Please check the amount' || sent[0].body.body_hash !== 'hash-58bc') throw new Error('return body wrong: ' + JSON.stringify(sent[0].body));
    return { ok: true, saw: 'one return with the note' };
  });
  await w.step('E1', 'an endpoint name the page never registered is said to the error log (CBERRS, sent with an incident), not only to the person ("Not posted" hid a programming fault)', async () => {
    const said = await page.evaluate(async () => { try { await api('noSuchEndpointForPin'); return 'resolved'; } catch (e) { return String((e && e.message) || e); } });
    if (!/noSuchEndpointForPin/.test(said)) throw new Error('the unknown endpoint did not say its own name: ' + said);
    const kept = await page.evaluate(() => (window.CBERRS || []).map((x) => x.what).join(' | '));
    if (!/no endpoint noSuchEndpointForPin/.test(kept)) throw new Error('the unknown endpoint did not reach the error log: ' + kept);
    return { ok: true, saw: 'named and kept in CBERRS' };
  });
});
