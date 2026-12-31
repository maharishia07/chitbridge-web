#!/usr/bin/env node
/**
 * e2e/walk-bank-list-fit.cjs — the Bank list's words are read whole: at 1366 with the menu open and folded, at 1024 and at 390.
 * Screens: accounts.html#bank · app/bank-flow.js · app/bank-hub-card.js (walks-select.cjs picks a walk by the names it mentions).
 *   Three accounts, by hand: 2 statements of 2 lines = 4 · 4 statements of 3 + 2 + 2 + 2 = 9 · none open = 0, so 13 to answer. Two statements of one day disagree on the second.
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-list-fit.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');
const books = require('./lib/books-api.cjs');

const BANKS = [['1500', 'Business bank account', [2, 2]], ['1501', 'Savings account', [3, 2, 2, 2]], ['1502', 'Tax set-aside account', [0]]];
const SAME = 'Two statements end on 25 Sep 2026 with different closing balances.';

async function bankList(run, width, height, folded) {
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width, height } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const kept = [];
  BANKS.forEach(([code, , counts]) => counts.forEach((n, i) => kept.push({ id: 'f' + code + i, account_id: 'acc-' + code, label: null, period_from: '2026-09-01', period_to: i < 2 ? '2026-09-25' : '2026-09-2' + i, open_lines: n, counting_minor: i === 0 ? 367600 : null, same_day: code === '1501' && i === 0 ? { words: SAME } : null, currency: 'INR', name: 'statement.csv', size: 10, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: '2026-09-26T10:0' + i + ':00Z', read_at: null, reads: 0 })));
  await p.route(/\/api\/books\/accounts(\?|$)/, (route) => json(route, { can_rename: false, accounts: BANKS.map(([code, name]) => ({ account_id: 'acc-' + code, code, name, is_group: false, role: 'bank', parent_code: 'G-BANK', active: true, tally_group: 'Group', nature: 'asset' })) }));
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => json(route, { currency: 'INR', today: K.TD.TODAY, months: ['2026-09'], accounts: BANKS.map(([code, name]) => ({ account_id: 'acc-' + code, code, name, label: name })), cells: BANKS.map(([code]) => { const here = kept.filter((file) => file.account_id === 'acc-' + code); return { account_id: 'acc-' + code, month: '2026-09', missing: false, file_ids: here.map((file) => file.id), overlaps: false, newest_id: here[0].id, newest_name: here[0].name, newest_to: here[0].period_to }; }), files: kept, total: kept.length, next: null, older: 0 }));
  await p.route(/\/api\/books\/ledger\/150\d/, (route) => { const code = /ledger\/(150\d)/.exec(route.request().url())[1]; return json(route, books.ledger(code, 'Bank', [], { from: '2026-09-01', to: '2026-09-30', opening_minor: 263600, closing_minor: 263600 })); });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.goto(p.url().replace(/#.*/, '#bank'));
  await p.reload();
  await p.waitForSelector('[data-testid="bank-flow-home"]', { timeout: 30000 });
  await p.waitForTimeout(3000);
  await K.settle(p);
  if (folded) { await p.getByText('Collapse', { exact: true }).click({ timeout: 5000 }).catch((e) => console.log('   not folded: ' + e.message.split('\n')[0])); await p.waitForTimeout(1200); }
  return { ctx, p, tag: width + (folded ? '-folded' : '') };
}

/* a press or a sentence that passes the edge of anything that clips it, or of the window, or is cut inside its own box */
const read = () => {
  const home = document.querySelector('[data-testid="bank-flow-home"]');
  const cut = (one) => {
    const box = one.getBoundingClientRect();
    if (box.right > window.innerWidth + 1 || one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 2) return true;
    for (let up = one.parentElement; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible' && box.right > up.getBoundingClientRect().right + 1) return true;
    return false;
  };
  const bad = [...home.querySelectorAll('button, .bfl-said')].filter((one) => one.offsetParent && cut(one)).map((one) => one.innerText.replace(/\s+/g, ' '));
  const same = home.querySelector('[data-testid^="bank-flow-same-day-"]');
  const box = same && same.closest('.bfl-same'), said = box && box.querySelector('.bfl-said').getBoundingClientRect();
  const under = !!box && !!box.parentElement.querySelector('[data-testid^="bank-flow-open-"]') && said.width >= 200 && same.getBoundingClientRect().top >= said.bottom - 1; /* a readable width, the way out under the sentence */
  return { bad, under, words: home.innerText.replace(/\s+/g, ' ') };
};

(async () => {
  const run = await K.start('walk-bank-list-fit');
  for (const [width, height, folded] of [[1366, 768, false], [1366, 768, true], [1024, 768, false], [390, 844, false]]) {
    const { ctx, p, tag } = await bankList(run, width, height, folded);
    const seen = await p.evaluate(read);
    await p.screenshot({ path: path.join(K.SHOTS, 'list-fit-' + tag + '.png'), fullPage: width < 500 });
    run.ok('whole-' + tag, !seen.bad.length, 'cut or running over: ' + JSON.stringify(seen.bad));
    run.ok('counts-' + tag, /4 lines to answer, 2 statements/.test(seen.words) && /9 lines to answer, 4 statements/.test(seen.words) && /13 to answer/.test(seen.words), '4 + 9 = 13: ' + seen.words.slice(0, 400));
    run.ok('under-' + tag, seen.under && seen.words.indexOf(SAME) >= 0, 'the sentence and its way out stand under the account');
    if (width === 1366 && !folded) {
      await p.locator('[data-testid^="bank-flow-same-day-"]').click({ timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(2000);
      run.ok('way-out', !(await p.locator('[data-testid="bank-flow-home"]').count()) && /different closing balances/.test(await p.locator('body').innerText()), 'the press opens the account\'s statements');
    }
    await ctx.close();
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
