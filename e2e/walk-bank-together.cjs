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
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/file/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: which(route).csv }));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/count/, (route) => { const id = which(route).id; state.counts[id] = state.kept[id] = route.request().postDataJSON().open_lines; return json(route, { id, open_lines: state.kept[id] }); });
  await p.route(/\/api\/books\/ledger\/1500/, (route) => json(route, books.ledger('1500', 'Bank', state.entries, { from: '2026-08-01', to: '2026-09-30', opening_minor: 10000000, closing_minor: 10000000 - 2360 * state.entries.length })));
  await p.route(/\/api\/books\/bank\/log/, (route) => json(route, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: [], posted: state.posted, exceptions: [] }));
  await p.route(/\/api\/books\/events\/batch/, (route) => json(route, { results: route.request().postDataJSON().events.map((event) => post(event.client_ref, event.date)) }));
  await p.route(/\/api\/books\/events$/, (route) => (route.request().method() === 'POST' ? json(route, post(route.request().postDataJSON().client_ref, route.request().postDataJSON().date)) : route.fallback()));
  if (o.retired) await p.route(/\/api\/books\/accounts(\?|$)/, async (route) => { const reply = await route.fetch(); const body = await reply.json(); (body.accounts || []).forEach((one) => { if (one.code === '1500') one.active = false; }); return json(route, body); });
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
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

async function bankList(run, width, height, folded) {
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width, height } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const banks = [['1500', 'Business bank account', [2, 2]], ['1501', 'Savings account', [3, 2, 2, 2]], ['1502', 'Tax set-aside account', [0]]];
  const kept = [];
  banks.forEach(([code, , counts]) => counts.forEach((n, i) => kept.push({ id: 'f' + code + i, account_id: 'acc-' + code, label: null, period_from: '2026-09-01', period_to: i < 2 ? '2026-09-25' : '2026-09-2' + i, open_lines: n, counting_minor: i === 0 ? 12460 : null, same_day: code === '1501' && i === 0 ? { words: 'Two statements end on 25 Sep 2026 with different closing balances.' } : null, currency: 'INR', name: 'statement.csv', size: 10, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: '2026-09-26T10:0' + i + ':00Z', read_at: null, reads: 0 })));
  await p.route(/\/api\/books\/accounts(\?|$)/, (route) => json(route, { can_rename: false, accounts: banks.map(([code, name]) => ({ account_id: 'acc-' + code, code, name, is_group: false, role: 'bank', parent_code: 'G-BANK', active: true, tally_group: 'Group', nature: 'asset' })) }));
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => json(route, { currency: 'INR', today: K.TD.TODAY, months: ['2026-09'], accounts: banks.map(([code, name]) => ({ account_id: 'acc-' + code, code, name, label: name })), cells: banks.map(([code]) => { const here = kept.filter((file) => file.account_id === 'acc-' + code); return { account_id: 'acc-' + code, month: '2026-09', missing: false, file_ids: here.map((file) => file.id), overlaps: false, newest_id: here[0].id, newest_name: here[0].name, newest_to: here[0].period_to }; }), files: kept, total: kept.length, next: null, older: 0 }));
  await p.route(/\/api\/books\/ledger\/150\d/, (route) => { const code = /ledger\/(150\d)/.exec(route.request().url())[1]; return json(route, books.ledger(code, 'Bank', [], { from: '2026-09-01', to: '2026-09-30', opening_minor: 263600, closing_minor: 263600 })); });
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.goto(p.url().replace(/#.*/, '#bank'));
  await p.reload();
  await p.waitForSelector('[data-testid="bank-flow-home"]', { timeout: 30000 });
  await settle(p);
  if (folded) { await p.getByText('Collapse', { exact: true }).click({ timeout: 5000 }).catch((e) => console.log('   not folded: ' + e.message.split('\n')[0])); await p.waitForTimeout(800); }
  return { ctx, p, tag: width + (folded ? '-folded' : '') };
}

(async () => {
  const run = await K.start('walk-bank-together');
  for (const size of [[1366, 768], [390, 844]]) {
    for (const firm of [false, true]) {
      const tag = size[0] + (firm ? '-firm' : '-owner'), seat = { firm };
      { const one = await listed(run, 'one-' + tag, size, files([2], [['01/09/26', '02/09/26']]), 2, '47.20', seat); await one.ctx.close(); }
      { const three = await listed(run, 'three-' + tag, size, THREE(), 7, '165.20', seat);
        const { p, state, go, seen } = three;
        run.ok('post-words-' + tag, /^Post 2 from the statement/.test(seen.all), 'the press names what it takes: ' + seen.all);
        /* a line of another statement: the find box and the list stay, and the line opens where it was */
        await p.locator('[data-testid="bno-find"]').fill('CHARGES');
        await p.locator('[data-testid="bno-there"]').filter({ hasText: 'CHARGES 2' }).first().click({ timeout: 5000 }).catch(() => {});
        const at = Date.now();
        await p.waitForSelector('.bno-row.on [data-testid], .bno-row.on', { timeout: 20000 }).catch(() => {});
        const took = Date.now() - at;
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
        await p.locator('[data-testid="bno-row"]').filter({ hasText: 'CHARGES 6' }).first().click({ timeout: 5000 }).catch(() => {});
        await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch((e) => console.log('   no press: ' + e.message.split('\n')[0]));
        await settle(p);
        const seen = await facts(p);
        await shot(p, 'answered-' + tag);
        run.ok('answered-' + tag, seen.tab === 6 && seen.here + seen.there === 6 && sum(state.counts) === 6, 'one posted: ' + JSON.stringify(seen) + ' kept ' + JSON.stringify(state.counts));
        await made.ctx.close(); }
    }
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
      const before = await scroll(), at = Date.now();
      await target.click({ timeout: 5000 }).catch(() => {});
      await p.waitForSelector('.bno-row.on', { timeout: 30000 }).catch(() => {});
      const took = Date.now() - at;
      await p.waitForTimeout(800);
      const on = await p.evaluate(() => { const row = document.querySelector('.bno-row.on'); if (!row) return { words: '', seen: false }; const box = row.getBoundingClientRect(); return { words: row.innerText.replace(/\s+/g, ' '), seen: box.bottom > 0 && box.top < window.innerHeight }; });
      const opened = await scroll();
      await shot(p, 'long-opened-' + size[0]);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(800);
      const shut = await p.evaluate((words) => { const row = [...document.querySelectorAll('.bno-list tbody tr')].filter((one) => one.innerText.indexOf(words) >= 0)[0]; if (!row) return false; const box = row.getBoundingClientRect(); return box.bottom > 0 && box.top < window.innerHeight; }, (/SMS ALERT CHARGES \d+/.exec(name) || ['?'])[0]);
      run.ok('long-open-' + size[0], on.seen && on.words.indexOf((/SMS ALERT CHARGES \d+/.exec(name) || ['?'])[0]) >= 0 && shut, '115 lines, 3 statements: the line opened in ' + took + ' ms, list at ' + before + ' then ' + opened + ', the line on screen when shut ' + shut);
      await ctx.close(); }
  }
  /* the Bank list: three accounts, 4 + 9 + 0 lines, two statements of one day that disagree. Every word is read whole */
  for (const [width, height, folded] of [[1366, 768, false], [1366, 768, true], [1024, 768, false], [390, 844, false]]) {
    const { ctx, p, tag } = await bankList(run, width, height, folded);
    const seen = await p.evaluate(() => {
      const home = document.querySelector('[data-testid="bank-flow-home"]'), edge = Math.min(window.innerWidth, home.getBoundingClientRect().right);
      const bad = [...home.querySelectorAll('button, .bfl-said')].filter((one) => one.offsetParent).filter((one) => { const box = one.getBoundingClientRect(); return box.right > edge + 1 || one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 2; }).map((one) => one.innerText.replace(/\s+/g, ' '));
      const same = home.querySelector('[data-testid^="bank-flow-same-day-"]');
      return { bad, under: !!same && !!same.closest('.bfl-signed') && !!same.parentNode.parentNode.querySelector('[data-testid^="bank-flow-open-"]'), words: home.innerText.replace(/\s+/g, ' ') };
    });
    await shot(p, 'list-' + tag);
    run.ok('list-' + tag, !seen.bad.length && seen.under && /4 lines to answer, 2 statements/.test(seen.words) && /9 lines to answer, 4 statements/.test(seen.words) && /13 to answer/.test(seen.words), 'cut or running over: ' + JSON.stringify(seen.bad) + ' under the account ' + seen.under);
    await ctx.close();
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
