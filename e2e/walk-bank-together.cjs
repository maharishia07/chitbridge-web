#!/usr/bin/env node
/**
 * e2e/walk-bank-together.cjs — "To post" holds every open line of the account, from all its statements, and the account's number is that number. At 1366 and 390, as owner and as an accounting firm.
 * Screens: accounts.html#bank-one · accounts.html#bank · app/bank-one-all.js (walks-select.cjs picks a walk by the names it mentions).
 *   By hand, every line a charge of 23.60:
 *     one      a single statement of 2 lines                                          = 2
 *     three    31 Aug (3 lines) + 1-2 Sep (2) + 3-4 Sep (2)                           = 7, money out 7 x 23.60 = 165.20
 *     books    the same, one August line already in the books (a move entered from the other account) = 6, 141.60
 *     copy     the same three, the 1-2 Sep file kept twice                            = 7, the copy keeps 0
 *     retired  the same three, the account retired                                    = 7
 *     answered one line posted from the list                                          = 6
 *     long     45 + 40 + 30 lines                                                     = 115, 100 drawn and "Show more (15 left)"
 *     sign     1-2 Sep done, 31 Aug still open: Sign off is shut and says so; 1-2 Sep done, only 3-4 Sep open: it is not
 *     said     the sentence of the last posting is gone on the other statement
 *     undo     one posted, then reversed                                               = 7 again, 165.20
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-together.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');
const books = require('./lib/books-api.cjs');

const HEAD = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'];
/* lines numbered through the files, so the running balance carries from one to the next */
function files(sizes, days) {
  let n = 0;
  return sizes.map((size, at) => {
    const rows = [];
    for (let i = 0; i < size; i++) {
      n += 1;
      const day = days[at][i % days[at].length];
      rows.push(day + ',SMS ALERT CHARGES ' + n + ',,' + day + ',23.60,,' + (100000 - 23.6 * n).toFixed(2));
    }
    rows.sort((a, b) => a.slice(0, 8).localeCompare(b.slice(0, 8)));
    const iso = (day) => '20' + day.slice(6, 8) + '-' + day.slice(3, 5) + '-' + day.slice(0, 2);
    return { id: 'f' + at, from: iso(days[at][0]), to: iso(days[at][days[at].length - 1]), csv: HEAD.concat(rows).join('\n'), size };
  });
}
const THREE = () => files([3, 2, 2], [['31/08/26'], ['01/09/26', '02/09/26'], ['03/09/26', '04/09/26']]);

async function open(run, size, kept, opts) {
  const o = opts || {};
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const state = { entries: (o.books || []).slice(), posted: [], counts: {}, kept: Object.assign({}, o.counts) };
  const post = (ref, date) => {
    const no = 'PY/2026-27/' + String(100001 + state.entries.length);
    state.entries.push({ entry_id: 'e-' + no.slice(-6), ref: no, date, what: 'SMS alert charges', dr_minor: 0, cr_minor: 2360, source: { how_ref: ref } });
    state.posted.push({ ref, entry_no: no, at: date + 'T13:00:00Z', by: 'Mayur', by_name: 'Mayur' });
    return { ok: true, entry_no: no, posting_date: date };
  };
  const meta = (one) => ({ id: one.id, account_id: 'acc-1500', label: null, period_from: one.from, period_to: one.to, open_lines: one.id in state.kept ? state.kept[one.id] : null, currency: 'INR', name: one.id + '.csv', size: one.csv.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: one.to + 'T10:0' + one.id.slice(1) + ':00Z', read_at: null, reads: 0 });
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => {
    const list = kept.map(meta).reverse(), months = ['2026-08', '2026-09'];
    const cells = months.map((month) => { const here = list.filter((file) => file.period_from.slice(0, 7) === month); return { account_id: 'acc-1500', month, missing: !here.length, file_ids: here.map((file) => file.id), overlaps: false, newest_id: here.length ? here[0].id : null, newest_name: here.length ? here[0].name : null, newest_to: here.length ? here[0].period_to : null }; });
    return json(route, { currency: 'INR', today: K.TD.TODAY, months, accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells, files: list, total: list.length, next: null, older: 0 });
  });
  const which = (route) => kept.filter((one) => route.request().url().includes('/' + one.id + '/'))[0];
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/file/, (route) => (which(route) ? route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: which(route).csv }) : route.fallback()));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/count/, (route) => { if (!which(route)) return route.fallback(); const id = which(route).id;state.counts[id] = state.kept[id] = route.request().postDataJSON().open_lines; return json(route, { id, open_lines: state.kept[id] }); });
  await p.route(/\/api\/books\/ledger\/1500/, (route) => json(route, books.ledger('1500', 'Bank', state.entries, { from: '2026-08-01', to: '2026-09-30', opening_minor: 10000000, closing_minor: state.entries.reduce((total, one) => total + one.dr_minor - one.cr_minor, 10000000) })));
  /* as the server answers (api lib/bank-rec-log postedBankRefs): the posted lines of the days asked for, never the account's whole history */
  const within = (url) => { const q = new URL(url).searchParams, from = q.get('from'), to = q.get('to'); return state.posted.filter((one) => (!from || one.at.slice(0, 10) >= from) && (!to || one.at.slice(0, 10) <= to)); };
  await p.route(/\/api\/books\/bank\/log/, (route) => json(route, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: [], posted: within(route.request().url()), posted_more: false, exceptions: [] }));
  await p.route(/\/api\/books\/events\/batch/, (route) => json(route, { results: route.request().postDataJSON().events.map((event) => post(event.client_ref, event.date)) }));
  await p.route(/\/api\/books\/events$/, (route) => (route.request().method() === 'POST' ? json(route, post(route.request().postDataJSON().client_ref, route.request().postDataJSON().date)) : route.fallback()));
  await p.route(/\/api\/books\/entries\/[^/]+\/reverse/, (route) => {
    /* as the books keep it: the entry stays, marked reversed, and the reversal is an entry of its own */
    const made = state.entries.filter((one) => route.request().url().includes(one.entry_id))[0];
    if (made) {
      made.reversed_by = 'JV/2026-27/000001';
      state.entries.push({ entry_id: 'e-reversal', ref: made.reversed_by, date: made.date, what: 'Reversed', dr_minor: made.cr_minor, cr_minor: made.dr_minor, reverses_entry_id: made.entry_id });
      state.posted = state.posted.filter((one) => one.entry_no !== made.ref);
    }
    return json(route, { ok: true, entry_no: 'JV/2026-27/000001' });
  });
  const chart = [['G-BANK', 'Bank accounts', null, true], ['1500', 'Bank', 'bank'], ['1501', 'Bank two', 'bank']];
  if (o.retired) await p.route(/\/api\/books\/accounts(\?|$)/, (route) => json(route, { can_rename: false, accounts: chart.map(([code, name, role, group]) => ({ account_id: 'acc-' + code, code, name, role, is_group: !!group, parent_code: group ? null : 'G-BANK', active: code !== '1500', tally_group: 'Group', nature: 'asset' })) }));
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  p.on('response', (r) => { if (/\/count(\?|$)/.test(r.url()) && !r.ok()) console.log('COUNT REFUSED ' + r.status() + ' ' + r.url().replace(/^.*statement-files/, '')); });
  const go = async (hash) => {
    await p.goto(p.url().replace(/#.*/, hash));
    await p.reload();
    await p.waitForSelector(hash === '#bank' ? '[data-testid="bank-flow-home"]' : '[data-testid="bno-top"]', { timeout: 30000 });
    if (o.firm) await p.evaluate(() => { CBBooksActing.enter({ id: 'ent-M', name: 'Mayur Bhavan' }, 'adviser', 'adviser_posts', true); if (typeof bnoAgain === 'function') bnoAgain(); });
    await settle(p);
  };
  await go('#bank-one/1500/2026-09');
  return { ctx, p, state, go };
}
const settle = async (p) => { await p.waitForTimeout(3000); await K.settle(p); };
/** the later statements' opening differs from the books while earlier ones are unposted: "It is right, go on" */
const goOn = async (p) => { await p.evaluate(() => { if (bnoRows(bnoAt())) { bnoAskedPress('go'); bnoAgain(); } }); await p.waitForTimeout(800); };
const facts = (p) => p.evaluate(() => {
  const text = (sel) => ((document.querySelector(sel) || {}).innerText || '').replace(/\s+/g, ' ').trim();
  return { tab: +(/(\d+)/.exec(text('[data-testid="bno-tab-todo"]')) || [0, -1])[1], here: document.querySelectorAll('.bno-list [data-testid="bno-row"]').length, there: document.querySelectorAll('.bno-list [data-testid="bno-there"]').length,
    out: text('[data-testid="bno-out"] b'), all: text('[data-testid="bno-all"]'), more: text('[data-testid="bno-more"]') };
});
const sum = (counts) => Object.values(counts).reduce((total, n) => total + (n || 0), 0);
const shot = (p, name) => p.screenshot({ path: path.join(K.SHOTS, 'together-' + name + '.png') });
const quiet = (e) => console.log('   no press: ' + e.message.split('\n')[0]);
/** open one line of the list (a press on an open line would shut it) and post it */
async function postLine(p, name) {
  if (!(await p.locator('.bno-row.on').filter({ hasText: name }).count())) await p.locator('[data-testid="bno-row"]').filter({ hasText: name }).first().click({ timeout: 5000 }).catch(quiet);
  await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch(quiet);
  await settle(p);
}
/** a line that looks like one already in the books (the same 23.60): opened, answered "It is new", then posted */
async function postNew(p, name) {
  if (!(await p.locator('.bno-row.on').filter({ hasText: name }).count())) await p.locator('[data-testid="bno-row"]').filter({ hasText: name }).first().click({ timeout: 5000 }).catch(quiet);
  await p.locator('[data-bno-new]:visible').first().click({ timeout: 5000 }).catch(quiet);
  await settle(p);
  await postLine(p, name);
}
const said = (p) => p.evaluate(() => ((document.querySelector('[data-testid="bno-said"]') || {}).textContent || '').trim());
/** the sign-off button, the words by it and the presses that open the statements holding it */
const sign = (p) => p.evaluate(() => {
  const press = document.querySelector('[data-testid="bank-signoff"]');
  const words = (sel) => [...document.querySelectorAll(sel)].map((one) => one.textContent.replace(/\s+/g, ' ').trim()).join(' ');
  return { drawn: !!press, shut: !!press && press.disabled, why: words('[data-testid="bno-signoff-why"]'), held: words('[data-testid="bank-signoff-why-other-line"]'), ways: document.querySelectorAll('[data-bno-file]').length };
});
/** the account's own words on the Bank list */
const account = async (p) => (await p.locator('[data-testid="bank-flow-home"]').innerText().catch(() => '')).replace(/\s+/g, ' ');

async function listed(run, name, size, kept, want, out, opts) {
  const { ctx, p, state, go } = await open(run, size, kept, opts);
  await goOn(p);
  const seen = await facts(p);
  await shot(p, name);
  run.ok(name, seen.tab === want && seen.here + seen.there === want && (!out || seen.out === out) && sum(state.counts) === want, 'want ' + want + ': ' + JSON.stringify(seen) + ' kept ' + JSON.stringify(state.counts));
  return { ctx, p, state, go, seen };
}

/* 0101: three statements of ONE month, lines posted in each day range. Whatever is opened, in whatever order, fresh or by a switch: the same lines, the same count, the same money, and nothing kept wrongly.
 *   By hand, 23.60 a line: 1 Sep (1, 2, 3) + 2-3 Sep (4, 5) + 4 Sep (6, 7) = 7; 1 and 4 posted = 5 left (2, 3, 5, 6, 7), 118.00; kept f0 2 · f1 1 · f2 2 */
const MONTH = () => files([3, 2, 2], [['01/09/26'], ['02/09/26', '03/09/26'], ['04/09/26']]);
const ORDERS = [['f0', 'f1', 'f2'], ['f0', 'f2', 'f1'], ['f1', 'f0', 'f2'], ['f1', 'f2', 'f0'], ['f2', 'f0', 'f1'], ['f2', 'f1', 'f0']];
const listedNumbers = (p) => p.evaluate(() => [...document.querySelectorAll('.bno-list [data-testid="bno-row"], .bno-list [data-testid="bno-there"]')].map((row) => (/CHARGES (\d+)/.exec(row.innerText) || [0, '?'])[1]).sort().join());
const told = (p) => p.evaluate(() => ((document.getElementById('bno_host') || document.body).innerText || '').replace(/\s+/g, ' '));
const choose = async (p, id) => { await p.evaluate((file) => bnoChoose(file), id); await settle(p); await goOn(p); };
const answerThere = async (p, name) => { await p.locator('[data-testid="bno-there"]').filter({ hasText: name }).first().click({ timeout: 5000 }).catch(quiet); await settle(p); await goOn(p); };
const onLine = (p) => p.evaluate(() => ((document.querySelector('.bno-row.on') || {}).innerText || '').replace(/\s+/g, ' '));

async function everyOrder(run, size, firm) {
  const tag = size[0] + (firm ? '-firm' : '-owner');
  /* wrongly kept: too many on the first, none on the second */
  const { ctx, p, state, go } = await open(run, size, MONTH(), { firm, counts: { f0: 7, f1: 0, f2: 5 } });
  await goOn(p);
  const kept = () => [state.counts.f0, state.counts.f1, state.counts.f2].join();
  const first = await facts(p);
  run.ok('healed-' + tag, first.tab === 7 && first.here + first.there === 7 && kept() === '3,2,2', 'counts kept wrongly are put right at the read: ' + JSON.stringify(first) + ' kept ' + kept());
  await postLine(p, 'CHARGES 1');
  await answerThere(p, 'CHARGES 4');
  const opened = await onLine(p);
  run.ok('answer-opens-' + tag, /CHARGES 4/.test(opened), 'the pressed line of another statement is the one opened: ' + opened.slice(0, 80));
  await p.locator('[data-bno-new]:visible').first().click({ timeout: 5000 }).catch(quiet); /* CHARGES 4 looks like line 1, the same 23.60: the page says "Already in your books", so: it is new */
  await settle(p);
  await postLine(p, 'CHARGES 4');
  const wrong = [];
  const look = async (where) => {
    const seen = await facts(p), lines = await listedNumbers(p), page = await told(p);
    if (!(seen.tab === 5 && seen.here + seen.there === 5 && lines === '2,3,5,6,7' && seen.out === '118.00' && kept() === '2,1,2') || /left that no open line explains/.test(page)) wrong.push(where + ' ' + JSON.stringify(seen) + ' lines ' + lines + ' kept ' + kept());
  };
  await look('after two posts');
  await go('#bank-one/1500/2026-09'); await goOn(p);
  await look('fresh load');
  for (const order of ORDERS) {
    await go('#bank-one/1500/2026-09'); await goOn(p);
    for (const id of order) { await choose(p, id); await look(order.join('>') + ' at ' + id); }
  }
  await shot(p, 'orders-' + tag);
  run.ok('every-order-' + tag, !wrong.length, ORDERS.length + ' orders, fresh and switched: ' + (wrong.slice(0, 4).join(' | ') || 'the same list, count and money each time'));
  /* both lines of the last statement posted from a switch: what is left open elsewhere is never laid on the opening balance */
  await go('#bank-one/1500/2026-09'); await goOn(p);
  await answerThere(p, 'CHARGES 6');
  await postNew(p, 'CHARGES 6');
  await postNew(p, 'CHARGES 7');
  const after = await facts(p), page = await told(p), held = await sign(p), why = held.why + ' ' + held.held;
  await shot(p, 'no-opening-' + tag);
  run.ok('no-opening-blame-' + tag, after.tab === 3 && after.here + after.there === 3 && kept() === '2,1,0' && !/the books show .* the day before|no opening balance for this account/.test(page) && held.shut,
    'three lines of the earlier statements are open: ' + JSON.stringify(after) + ' kept ' + kept() + ' sign ' + why.slice(0, 160));
  run.ok('names-the-statement-' + tag, /statement/i.test(why) && held.ways >= 1, 'the sign-off names the statement holding it and opens it: ' + JSON.stringify(held).slice(0, 220));
  await ctx.close();
}

(async () => {
  const run = await K.start('walk-bank-together');
  for (const size of [[1366, 768], [390, 844]]) {
    for (const firm of [false, true]) {
      const tag = size[0] + (firm ? '-firm' : '-owner'), seat = { firm };
      { const one = await listed(run, 'one-' + tag, size, files([2], [['01/09/26', '02/09/26']]), 2, '47.20', seat);
        await one.ctx.close(); }
      { const three = await listed(run, 'three-' + tag, size, THREE(), 7, '165.20', seat);
        const { p, state, go, seen } = three;
        /* a press on many takes only remembered answers: the two shown lines are said to be remembered, as a second month would find them */
        const all = await p.evaluate(() => bnoAllWords(2)); /* the stand-in shop has no remembered answer, so the press is not drawn: its own words are read from the helper that writes them */
        run.ok('post-words-' + tag, /^Post 2 from the statement/.test(all), 'the press names what it takes: ' + all + ' (before: ' + seen.all + ')');
        /* a line of another statement: the find box and the list stay, and the line opens where it was */
        await p.locator('[data-testid="bno-find"]').fill('CHARGES');
        await p.locator('[data-testid="bno-there"]').filter({ hasText: 'CHARGES 2' }).first().click({ timeout: 5000 }).catch(() => {});
        const at = Date.now(); /* clock-ok: how long the opening takes, never a day */
        await p.waitForSelector('.bno-row.on [data-testid], .bno-row.on', { timeout: 20000 }).catch(() => {});
        const took = Date.now() - at; /* clock-ok: a duration */
        await settle(p); await goOn(p);
        const open2 = await p.evaluate(() => ({ on: ((document.querySelector('.bno-row.on') || {}).innerText || '').replace(/\s+/g, ' '), find: (document.getElementById('bno_find') || {}).value, hash: location.hash }));
        const after = await facts(p);
        await shot(p, 'opened-' + tag);
        run.ok('open-there-' + tag, /CHARGES 2/.test(open2.on) && open2.find === 'CHARGES' && after.tab === 7 && after.here + after.there === 7, 'opened in ' + took + ' ms: ' + JSON.stringify(open2) + ' ' + JSON.stringify(after));
        await go('#bank');
        const words = await account(p);
        await shot(p, 'account-' + tag);
        run.ok('account-' + tag, /7 lines to answer/.test(words) && sum(state.counts) === 7, 'the account says the number listed: ' + words.slice(0, 200));
        /* someone else answers a line: the server reads that statement as not counted (api: countBehindSql) */
        state.kept.f1 = null;
        await go('#bank');
        const stale = await account(p);
        await shot(p, 'account-behind-' + tag);
        run.ok('account-behind-' + tag, /Count the lines/.test(stale) && !/\d+ lines? to answer/.test(stale), 'no number while one statement is not counted: ' + stale.slice(0, 200));
        await three.ctx.close(); }
      { const inBooks = [{ entry_id: 'e-move', ref: 'CN/2026-27/000001', date: '2026-08-31', what: 'Moved to the other account', dr_minor: 0, cr_minor: 2360 }];
        const made = await listed(run, 'books-' + tag, size, THREE(), 6, '141.60', { firm, books: inBooks }); await made.ctx.close(); }
      { const twice = THREE(); twice.push(Object.assign({}, twice[1], { id: 'f3' }));
        const made = await listed(run, 'copy-' + tag, size, twice, 7, '165.20', seat);
        run.ok('copy-zero-' + tag, [made.state.counts.f1, made.state.counts.f3].sort().join() === '0,2', 'the second copy keeps no line: ' + JSON.stringify(made.state.counts));
        await made.ctx.close(); }
      { const made = await listed(run, 'retired-' + tag, size, THREE(), 7, '165.20', { firm, retired: true }); await made.ctx.close(); }
      { const made = await listed(run, 'answered-before-' + tag, size, THREE(), 7, '165.20', seat);
        const { p, state } = made;
        await p.locator('[data-testid="bno-row"]').filter({ hasText: 'CHARGES 4' }).first().click({ timeout: 5000 }).catch(() => {});
        await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch((e) => console.log('   no press: ' + e.message.split('\n')[0]));
        await settle(p);
        const seen = await facts(p);
        await shot(p, 'answered-' + tag);
        run.ok('answered-' + tag, seen.tab === 6 && seen.here + seen.there === 6 && sum(state.counts) === 6, 'one posted: ' + JSON.stringify(seen) + ' kept ' + JSON.stringify(state.counts));
        /* the last line of the statement on the page: the other statements' lines are still listed and counted, with no press to another statement */
        /* the page may already have opened the next line: a press on an open line would shut it */
        if (!(await p.locator('.bno-row.on').filter({ hasText: 'CHARGES 5' }).count())) await p.locator('[data-testid="bno-row"]').filter({ hasText: 'CHARGES 5' }).first().click({ timeout: 5000 }).catch(() => {});
        await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch((e) => console.log('   no press: ' + e.message.split('\n')[0]));
        await settle(p);
        const done = await facts(p);
        await shot(p, 'here-done-' + tag);
        run.ok('here-done-' + tag, done.tab === 5 && done.here === 0 && done.there === 5 && done.out === '118.00' && sum(state.counts) === 5, 'both lines of the statement on the page posted: ' + JSON.stringify(done) + ' kept ' + JSON.stringify(state.counts));
        /* 31 Aug has 3 lines to answer and starts before this statement: the server refuses its sign-off, so the button says so first */
        const held = await sign(p);
        await shot(p, 'sign-earlier-' + tag);
        run.ok('sign-earlier-' + tag, held.drawn && held.shut && /An earlier statement has 3 lines to answer/.test(held.why + held.held) && held.ways >= 1, 'shut, with the way out: ' + JSON.stringify(held));
        await made.ctx.close(); }
      { const made = await listed(run, 'sign-later-before-' + tag, size, files([2, 2], [['01/09/26', '02/09/26'], ['03/09/26', '04/09/26']]), 4, '94.40', seat);
        const { p } = made;
        await postLine(p, 'CHARGES 1');
        await postLine(p, 'CHARGES 2');
        const free = await sign(p);
        await shot(p, 'sign-later-' + tag);
        run.ok('sign-later-' + tag, free.drawn && !free.shut, 'only a later statement has lines: it waits its turn: ' + JSON.stringify(free));
        await made.ctx.close(); }
      { const made = await listed(run, 'said-before-' + tag, size, THREE(), 7, '165.20', seat);
        const { p } = made;
        await postLine(p, 'CHARGES 4');
        const first = await said(p);
        await p.locator('[data-testid="bno-there"]').filter({ hasText: 'CHARGES 6' }).first().click({ timeout: 5000 }).catch(quiet);
        await settle(p); await goOn(p);
        const next = await said(p);
        await shot(p, 'said-' + tag);
        run.ok('said-' + tag, !!first && !next, 'the last posting\'s sentence is gone on the other statement: ' + JSON.stringify({ first, next }));
        await made.ctx.close(); }
      { const made = await listed(run, 'undo-before-' + tag, size, THREE(), 7, '165.20', seat);
        const { p, state } = made;
        await postLine(p, 'CHARGES 4');
        const was = state.entries.length;
        await p.locator('[data-testid="bno-tab-books"]').click({ timeout: 5000 }).catch(quiet);
        await p.locator('.bno-row').filter({ hasText: 'CHARGES 4' }).first().click({ timeout: 5000 }).catch(quiet);
        await p.locator('[data-bno-undo]:visible').first().click({ timeout: 5000 }).catch(quiet);
        await p.locator('dialog[open] textarea, dialog[open] input').first().fill('posted by mistake').catch(quiet);
        await p.locator('dialog[open] button', { hasText: /^Reverse$/ }).first().click({ timeout: 5000 }).catch(quiet);
        await settle(p);
        await p.locator('[data-testid="bno-tab-todo"]').click({ timeout: 5000 }).catch(quiet);
        await settle(p); await goOn(p);
        const back = await facts(p);
        await shot(p, 'undo-' + tag);
        run.ok('undo-' + tag, was === 1 && state.entries.length === 2 && !!state.entries[0].reversed_by && back.tab === 7 && back.here + back.there === 7 && back.out === '165.20' && sum(state.counts) === 7, 'posted, then undone: ' + JSON.stringify(back) + ' kept ' + JSON.stringify(state.counts) + ' entries ' + was + ' then ' + state.entries.length);
        await made.ctx.close(); }
    }
    for (const firm of [false, true]) await everyOrder(run, size, firm);
    { const long = files([45, 40, 30], [['28/08/26', '31/08/26'], ['01/09/26', '02/09/26'], ['03/09/26', '04/09/26']]);
      const { ctx, p } = await open(run, size, long);
      await goOn(p);
      const seen = await facts(p);
      await shot(p, 'long-' + size[0]);
      run.ok('long-' + size[0], seen.tab === 115 && seen.here + seen.there === 100 && /15 left/.test(seen.more), 'a long list: ' + JSON.stringify(seen));
      const scroll = () => p.evaluate(() => (window.innerWidth > 600 ? document.querySelector('.bno-list').scrollTop : window.scrollY));
      const target = p.locator('[data-testid="bno-there"]').nth(30);
      const name = (await target.innerText().catch(() => '')).replace(/\s+/g, ' ');
      await target.scrollIntoViewIfNeeded().catch(() => {});
      const before = await scroll(), at = Date.now(); /* clock-ok: how long the opening takes, never a day */
      await target.click({ timeout: 5000 }).catch(() => {});
      await p.waitForSelector('.bno-row.on', { timeout: 30000 }).catch(() => {});
      const took = Date.now() - at; /* clock-ok: a duration */
      await p.waitForTimeout(800);
      const on = await p.evaluate(() => { const row = document.querySelector('.bno-row.on'); if (!row) return { words: '', seen: false }; const box = row.getBoundingClientRect(); return { words: row.innerText.replace(/\s+/g, ' '), seen: box.bottom > 0 && box.top < window.innerHeight }; });
      const opened = await scroll();
      await shot(p, 'long-opened-' + size[0]);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(800);
      const shut = await p.evaluate((words) => { const row = [...document.querySelectorAll('.bno-list tbody tr')].filter((one) => one.innerText.indexOf(words) >= 0)[0]; if (!row) return false; const box = row.getBoundingClientRect(); return box.bottom > 0 && box.top < window.innerHeight; }, (/SMS ALERT CHARGES \d+/.exec(name) || ['?'])[0]);
      run.ok('long-open-' + size[0], on.seen && on.words.indexOf((/SMS ALERT CHARGES \d+/.exec(name) || ['?'])[0]) >= 0 && shut, '115 lines, 3 statements: the line opened in ' + took + ' ms, list at ' + before + ' then ' + opened + ', the line on screen when shut ' + shut + ' opened row ' + JSON.stringify(on));
      await ctx.close(); }
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
