#!/usr/bin/env node
/**
 * e2e/walk-bank-left.cjs — the list says N lines over M statements; the statement page says how N is made and leads on, at 1138 and 390.
 * Screens: accounts.html#bank · accounts.html#bank-one · app/bank-flow.js · app/bank-one-asked.js · app/bank-hub-card.js (walks-select.cjs picks a walk by the names it mentions).
 *   Four kept files of one month with 2, 3, 1 and 4 lines to answer: by hand 10 lines over 4 statements; on the first, 2 of its own and 8 with "Answer".
 *   L1 the list · L2 "To post" holds the list's figure: own rows + rows with "Answer" · L3 "Answer" opens that line's statement · L4 own lines posted: the others stay listed · L5 nothing left elsewhere: nothing said
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-left.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');

const WIDTHS = [[1138, 800], [390, 844]];
const at = K.sel;
/** the account's cell stands once for the table and once for the narrow cards: the one on screen */
const todoCell = (p) => p.locator(at('bank-flow-todo-acc-1500') + ':visible').first();
/** [id, from, to, lines to answer] */
const FIVE = [['f1', '2026-09-01', '2026-09-24', 2], ['f3', '2026-09-28', '2026-09-28', 3], ['f4', '2026-09-29', '2026-09-29', 1], ['f5', '2026-09-30', '2026-09-30', 4]];
/** a statement of bank charges only: each line is ready to post as it is read */
const csv = (from, count) => ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance']
  .concat(Array.from({ length: count }, (none, i) => { const day = String(Math.min(30, Number(from.slice(8)) + i)).padStart(2, '0') + '/09/26'; return day + ',SMS ALERT CHARGES ' + from.slice(8) + '-' + i + ',,' + day + ',23.60,,' + (100000 - 23.6 * (i + 1)).toFixed(2); })).join('\n');

function kept(files, query) {
  const last = query.get('to') || '2026-11', months = [];
  for (let back = Number(query.get('months') || 6) - 1; back >= 0; back--) months.push(new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1 - back, 1)).toISOString().slice(0, 7));
  const list = files.map((one) => ({ id: one[0], account_id: 'acc-1500', label: null, period_from: one[1], period_to: one[2], open_lines: one[3], currency: 'INR', name: one[0] + '.csv', size: 500, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: one[2] + 'T10:00:00Z', read_at: null, reads: 0 }));
  const cells = months.map((month) => { const here = month === '2026-09'; return { account_id: 'acc-1500', month, missing: !here, file_ids: here ? list.map((one) => one.id) : [], overlaps: false, newest_id: here ? 'f5' : null, newest_name: here ? 'f5.csv' : null, newest_to: here ? '2026-09-30' : null }; });
  return { currency: 'INR', today: K.TD.TODAY, months, accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells, files: list, total: list.length, next: null, older: 0 };
}
async function open(run, size) {
  const S = K.stand(), files = FIVE.map((one) => one.slice());
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => json(route, kept(files, new URL(route.request().url()).searchParams)));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/file/, (route) => { const one = files.filter((file) => route.request().url().includes('/' + file[0] + '/'))[0]; return route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: csv(one[1], FIVE.filter((file) => file[0] === one[0])[0][3] || 1) }); });
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/count/, (route) => { const one = files.filter((file) => route.request().url().includes('/' + file[0] + '/'))[0]; one[3] = route.request().postDataJSON().open_lines; return json(route, { ok: true }); });
  await p.route(/\/api\/books\/events\/batch/, (route) => json(route, { results: route.request().postDataJSON().events.map((event, i) => ({ ok: true, entry_no: 'PY/2026-27/00001' + i, posting_date: '2026-09-01' })) }));
  await p.route(/\/api\/books\/events$/, (route) => (route.request().method() === 'POST' ? json(route, { ok: true, entry_no: 'PY/2026-27/000021', posting_date: '2026-09-01' }) : route.fallback()));
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.reload();
  return { ctx, p, files };
}
const shot = (p, name) => p.screenshot({ path: path.join(K.SHOTS, name + '.png') });
/** "To post N", the statement's own rows, the other statements' rows (with "Answer"), the opened line, and anything wider than the screen */
const facts = (p) => p.evaluate(() => ({
  toPost: +(/\d+/.exec((document.querySelector('[data-testid="bno-tab-todo"]') || {}).textContent || '') || [-1])[0],
  own: document.querySelectorAll('.bno-list [data-testid="bno-row"]').length, answer: document.querySelectorAll('.bno-list [data-testid="bno-there"]').length,
  open: ((document.querySelector('.bno-row.on') || {}).innerText || '').replace(/\s+/g, ' ').trim(), wide: document.documentElement.scrollWidth - window.innerWidth
}));
/** the other statements are read after the first paint: their rows are waited for */
const others = async (p) => { await p.waitForSelector('[data-testid="bno-there"]', { timeout: 30000 }).catch(() => {}); await K.settle(p); };
const monthPage = async (p) => {
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await p.reload();
  await p.waitForSelector('.bno-row', { timeout: 30000 });
  await K.settle(p);
};

(async () => {
  const run = await K.start('walk-bank-left');
  for (const size of WIDTHS) {
    const wide = size[0];
    { const { ctx, p } = await open(run, size);
      const cell = todoCell(p);
      await cell.waitFor({ timeout: 20000 });
      await K.settle(p);
      const said = (await cell.textContent()).trim();
      await shot(p, 'left-1-list-' + wide);
      run.ok('L1-' + wide, /10 lines to answer, 4 statements/.test(said), 'the list says how many lines and over how many statements: ' + said);
      await monthPage(p);
      await others(p);
      const seen = await facts(p);
      await shot(p, 'left-2-first-' + wide);
      run.ok('L2-' + wide, seen.toPost === 10 && seen.toPost === Number((/(\d+) lines? to answer/.exec(said) || [])[1]) && seen.own === 2 && seen.answer === 8 && seen.wide <= 0, 'To post 10, the list\'s figure: 2 rows of this statement and 8 with Answer, nothing wider than the screen: ' + JSON.stringify(seen));
      await p.locator(at('bno-there')).first().click({ timeout: 5000 }).catch(() => {});
      await p.waitForSelector('.bno-row.on', { timeout: 30000 }).catch(() => {});
      await others(p);
      const next = await facts(p);
      await shot(p, 'left-3-next-' + wide);
      run.ok('L3-' + wide, !!next.open && next.own === 3 && next.answer === 7, 'Answer on the first line of another statement opens its statement with that line open: 3 rows and 7 with Answer: ' + JSON.stringify(next));
      await ctx.close(); }
    { const { ctx, p } = await open(run, size);
      await monthPage(p);
      /* both lines ticked (the stand's shop has not said whether it is registered), then posted by the page's own "Post all" door */
      await p.evaluate(async () => { const ctl = bkshNow().ctl; const keys = ctl.view().items.filter((one) => one.state !== 'in_books').map((one) => one.key); keys.forEach((key) => ctl.tick(key)); await bnoPostKeys(keys); });
      await p.waitForTimeout(2500);
      await K.settle(p);
      await others(p);
      const done = await facts(p);
      await shot(p, 'left-4-posted-' + wide);
      run.ok('L4-' + wide, done.toPost === 8 && done.own === 0 && done.answer === 8, 'both lines of this statement posted: To post 8, no row of its own and 8 with Answer: ' + JSON.stringify(done));
      await ctx.close(); }
    { const { ctx, p, files } = await open(run, size);
      files.forEach((file) => { if (file[0] !== 'f1') file[3] = 0; });
      await p.reload();
      await todoCell(p).waitFor({ timeout: 20000 });
      const said = (await todoCell(p).textContent()).trim();
      await monthPage(p);
      run.ok('L5-' + wide, /2 lines to answer/.test(said) && !/statements/.test(said) && !(await p.locator(at('bno-left')).count()), 'one statement open: the list as before, nothing said inside: ' + said);
      await ctx.close(); }
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
