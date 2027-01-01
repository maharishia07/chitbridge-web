#!/usr/bin/env node
/**
 * e2e/walk-bank-open-lines.cjs - what is open stays open on the Bank page (1 Jan 2027), at 1366 and 390, as owner and as an accounting firm.
 * Screens: accounts.html#bank-one · app/bank-one.js · app/cap-bank-home.js · app/cap-bank-sheet.js.
 *     after-sign  W2-89: 1 Sep signed; a file of 1 Sep kept after it holds one new line = To post 1, listed
 *     reopen      W2-85: the signed month offers Re-open to the owner (reason asked, Sign off back); the firm has no such press
 *     own-line    W2-80: the statement read again without its line before the books start: the row posted keeps its own ref
 *     before      W2-79: the line before the books start is "Before your books", not to post and not posted
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-open-lines.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');
const books = require('./lib/books-api.cjs');

const HEAD = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'];
const row = (day, n, balance) => day + ',SMS ALERT CHARGES ' + n + ',,' + day + ',23.60,,' + balance;
const iso = (day) => '20' + day.slice(6, 8) + '-' + day.slice(3, 5) + '-' + day.slice(0, 2);
const file = (id, rows, added) => ({ id, from: iso(rows[0]), to: iso(rows[rows.length - 1]), csv: HEAD.concat(rows).join('\n'), added });
const settle = async (p) => { await p.waitForTimeout(3000); await K.settle(p); };
const quiet = (e) => console.log('   no press: ' + e.message.split('\n')[0]);
const goOn = async (p) => { await p.evaluate(() => { if (bnoRows(bnoAt())) { bnoAskedPress('go'); bnoAgain(); } }); await p.waitForTimeout(800); };
const facts = (p) => p.evaluate(() => {
  const text = (sel) => ((document.querySelector(sel) || {}).innerText || '').replace(/\s+/g, ' ').trim();
  return { tab: +(/(\d+)/.exec(text('[data-testid="bno-tab-todo"]')) || [0, -1])[1], rows: [...document.querySelectorAll('.bno-list [data-testid="bno-row"], .bno-list [data-testid="bno-there"]')].map((one) => (/CHARGES (\d+)/.exec(one.innerText) || [0, '?'])[1]).join(),
    before: text('[data-testid="bno-tab-before"]'), sign: !!document.querySelector('[data-testid="bank-signoff"]'), more: ((document.querySelector('[data-testid="bno-month"]') || {}).innerHTML || '').includes('Re-open sign-off') };
});

async function open(run, size, kept, opts) {
  const o = opts || {};
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const state = { entries: [], posted: (o.posted || []).slice(), signed: (o.signed || []).slice(), reopened: [], sent: [], counts: {} };
  const meta = (one) => ({ id: one.id, account_id: 'acc-1500', label: null, period_from: one.from, period_to: one.to, open_lines: one.id in state.counts ? state.counts[one.id] : null, currency: 'INR', name: one.id + '.csv', size: one.csv.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: one.added, read_at: null, reads: 0 });
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => {
    const list = kept.map(meta).reverse();
    return json(route, { currency: 'INR', today: K.TD.TODAY, months: ['2026-09'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }],
      cells: [{ account_id: 'acc-1500', month: '2026-09', missing: false, file_ids: kept.map((one) => one.id), overlaps: false, newest_id: list[0].id, newest_name: list[0].name, newest_to: list[0].period_to }], files: list, total: list.length, next: null, older: 0 });
  });
  const which = (route) => kept.filter((one) => route.request().url().includes('/' + one.id + '/'))[0];
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/file/, (route) => (which(route) ? route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: which(route).csv }) : route.fallback()));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/count/, (route) => { if (!which(route)) return route.fallback(); const id = which(route).id; state.counts[id] = route.request().postDataJSON().open_lines; return json(route, { id, open_lines: state.counts[id] }); });
  await p.route(/\/api\/books\/ledger\/1500/, (route) => json(route, books.ledger('1500', 'Bank', state.entries, { from: '2026-08-01', to: '2026-09-30', opening_minor: 10000000, closing_minor: state.entries.reduce((total, one) => total + one.dr_minor - one.cr_minor, 10000000) })));
  await p.route(/\/api\/books\/bank\/log/, (route) => {
    const q = new URL(route.request().url()).searchParams, from = q.get('from'), to = q.get('to');
    /* 'all' = no read of the log answers; 'others' = the page's own read answers, the one for the other statements' days does not */
    if (o.logFails === 'all' || (o.logFails === 'others' && q.get('marks_limit') === '0' && /^2026-09-0/.test(from || ''))) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'stand-in: the log did not answer' }) });
    return json(route, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: state.signed, posted: state.posted.filter((one) => (!from || one.at.slice(0, 10) >= from) && (!to || one.at.slice(0, 10) <= to)), posted_more: false, exceptions: [] });
  });
  await p.route(/\/api\/books\/bank\/statements\/\d+\/reopen/, (route) => { state.reopened.push(route.request().postDataJSON()); state.signed = []; return json(route, { ok: true }); });
  const post = (ref, date) => {
    const no = 'PY/2026-27/' + String(100001 + state.entries.length);
    state.sent.push(ref);
    state.entries.push({ entry_id: 'e-' + no.slice(-6), ref: no, date, what: 'SMS alert charges', dr_minor: 0, cr_minor: 2360, source: { how_ref: ref } });
    state.posted.push({ ref, entry_no: no, at: date + 'T13:00:00Z', by: 'Mayur', by_name: 'Mayur' });
    return { ok: true, entry_no: no, posting_date: date };
  };
  await p.route(/\/api\/books\/events\/batch/, (route) => json(route, { results: route.request().postDataJSON().events.map((event) => post(event.client_ref, event.date)) }));
  await p.route(/\/api\/books\/events$/, (route) => (route.request().method() === 'POST' ? json(route, post(route.request().postDataJSON().client_ref, route.request().postDataJSON().date)) : route.fallback()));
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await p.reload();
  await p.waitForSelector('[data-testid="bno-top"]', { timeout: o.logFails ? 12000 : 30000 }).catch((e) => { if (!o.logFails) throw e; });
  if (o.firm) await p.evaluate(() => { CBBooksActing.enter({ id: 'ent-M', name: 'Mayur Bhavan' }, 'adviser', 'adviser_posts', true); if (typeof bnoAgain === 'function') bnoAgain(); });
  await settle(p); await goOn(p); await settle(p);
  return { ctx, p, state };
}
const shot = (p, name) => p.screenshot({ path: path.join(K.SHOTS, 'open-lines-' + name + '.png') });

(async () => {
  const run = await K.start('walk-bank-open-lines');
  for (const size of [[1366, 768], [390, 844]]) {
    for (const firm of [false, true]) {
      const tag = size[0] + (firm ? '-firm' : '-owner');
      const signedRow = { seq: 1, period_from: '2026-09-01', period_to: '2026-09-01', at: '2026-09-01T12:00:00Z', by_name: 'Mayur', opening_bank_minor: 10000000, closing_bank_minor: 9997640, closing_books_minor: 9997640, difference_minor: 0, currency: 'INR', file_hash: null };
      { const kept = [file('f0', [row('01/09/26', 1, '99976.40')], '2026-09-01T10:00:00Z'), file('f1', [row('01/09/26', 2, '99952.80')], '2026-09-01T13:00:00Z')];
        const { ctx, p } = await open(run, size, kept, { firm, signed: [signedRow], posted: [] });
        const seen = await facts(p);
        await shot(p, 'after-sign-' + tag);
        run.ok('after-sign-' + tag, seen.tab >= 1 && seen.rows.split(',').includes('2'), 'the line of the file kept after the sign-off is listed to post: ' + JSON.stringify(seen));
        await ctx.close(); }
      { const kept = [file('f0', [row('01/09/26', 1, '99976.40')], '2026-09-01T10:00:00Z')];
        const { ctx, p, state } = await open(run, size, kept, { firm, signed: [signedRow] });
        const seen = await facts(p);
        await shot(p, 'signed-' + tag);
        if (firm) run.ok('reopen-' + tag, !seen.more, 'the firm is offered no re-open: ' + JSON.stringify(seen));
        else {
          await p.evaluate(() => bnoReopen());
          await p.locator('dialog[open] textarea, dialog[open] input').first().fill('undo it').catch(quiet);
          await p.locator('dialog[open] button', { hasText: /re-?open/i }).first().click({ timeout: 5000 }).catch(quiet);
          await settle(p); await goOn(p);
          const after = await facts(p);
          await shot(p, 'reopened-' + tag);
          run.ok('reopen-' + tag, seen.more && state.reopened.length === 1 && state.reopened[0].reason === 'undo it' && after.sign, 'offered under More, reason sent, Sign off back: ' + JSON.stringify([seen.more, state.reopened, after.sign]));
        }
        await ctx.close(); }
      { const kept = [file('f0', [row('30/08/26', 1, '99976.40'), row('01/09/26', 2, '99952.80'), row('01/09/26', 3, '99929.20'), row('01/09/26', 4, '99905.60')], '2026-09-02T10:00:00Z')];
        const { ctx, p, state } = await open(run, size, kept, { firm });
        const own = await p.evaluate(() => bkshPairing(BANK_PAGE.parsed.lines).line_refs);
        await p.evaluate(() => { BANK_PAGE.booksStart = '2026-09-01'; bankRun(); });
        await settle(p); await goOn(p);
        const seen = await facts(p);
        await shot(p, 'before-' + tag);
        run.ok('before-' + tag, seen.tab === 3 && !seen.rows.split(',').includes('1') && /Before your books/.test(seen.before), 'the 30 Aug line stands apart: ' + JSON.stringify(seen));
        if (!(await p.locator('.bno-row.on').filter({ hasText: 'CHARGES 2' }).count())) await p.locator('[data-testid="bno-row"]').filter({ hasText: 'CHARGES 2' }).first().click({ timeout: 5000 }).catch(quiet);
        await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch(quiet);
        await settle(p);
        run.ok('own-line-' + tag, state.sent.length === 1 && state.sent[0] === own[1], 'the entry is kept under its own line, not the neighbour\'s: sent ' + state.sent.join() + ' of ' + own.join());
        await ctx.close(); }
      for (const logFails of ['all', 'others']) {
        const kept = [file('f0', [row('01/09/26', 1, '99976.40')], '2026-09-02T10:00:00Z'), file('f1', [row('03/09/26', 2, '99952.80')], '2026-09-04T10:00:00Z')];
        const { ctx, p } = await open(run, size, kept, { firm, logFails });
        const words = await p.evaluate(() => (document.getElementById('bno_host') || document.body).innerText.replace(/\s+/g, ' '));
        const seen = await facts(p);
        await shot(p, 'log-' + logFails + '-' + tag);
        run.ok('log-' + logFails + '-' + tag, /could not be read|did not answer/i.test(words) && !/Reading the other statements/.test(words), 'said, not "reading" for ever: ' + JSON.stringify([seen.tab, seen.rows, (/[^.]*(could not be read|did not answer|Reading the)[^.]*/i.exec(words) || [''])[0]]));
        await ctx.close(); }
    }
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
