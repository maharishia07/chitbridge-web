#!/usr/bin/env node
/**
 * e2e/walk-bank-twice.cjs — the bank paid the same charge twice on one day, and the two stand in two statements: the page says the second is not offered, and the month still has a way on.
 * Screens: accounts.html#bank-one · app/bank-overlap.js · app/bank-one-asked.js (walks-select.cjs picks a walk by the names it mentions).
 *   By hand: 23.60 and 23.60 on 10 Sep. Statement A (added first) holds the first and it is posted. Statement B holds the whole day (W), the afternoon with another line (P) or the afternoon alone (ONLY).
 *   W/P/ONLY: the sentence stands, naming statement A's days · W-entry, P-entry: the second entered with + Entry in the books: what the page and Sign off say then is printed.
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-twice.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');
const books = require('./lib/books-api.cjs');

const HEAD = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'];
const FIRST = '10/09/26,SMS ALERT CHARGES,,10/09/26,23.60,,99976.40';
const SECOND = '10/09/26,SMS ALERT CHARGES,,10/09/26,23.60,,99952.80';
const B = { W: [FIRST, SECOND], P: [SECOND, '11/09/26,DEPOSIT WALK IN BUYER,,11/09/26,,100.00,100052.80'], ONLY: [SECOND] };

const entry = (no, what, ref) => ({ entry_id: 'e-' + no, ref: 'PY/2026-27/00000' + no, date: '2026-09-10', what, dr_minor: 0, cr_minor: 2360, source: ref ? { how_ref: ref } : {} });

async function open(run, size, which, byHand) {
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const state = { ref: '' };
  const file = (id, to, openLines, added) => ({ id, account_id: 'acc-1500', label: null, period_from: '2026-09-10', period_to: to, open_lines: openLines, currency: 'INR', name: id + '.csv', size: 500, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: id === 'f2', by_name: 'Mayur', by_firm: null, for_client: false, added_at: added, read_at: null, reads: 0 });
  /* B was just added and its count still says one line: the page opens on it */
  const files = [file('f1', '2026-09-10', 0, '2026-09-10T12:00:00Z'), file('f2', which === 'P' ? '2026-09-11' : '2026-09-10', 1, '2026-09-11T10:00:00Z')];
  const csv = { f1: HEAD.concat(FIRST).join('\n'), f2: HEAD.concat(B[which]).join('\n') };
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => json(route, { currency: 'INR', today: K.TD.TODAY, months: ['2026-09'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells: [{ account_id: 'acc-1500', month: '2026-09', missing: false, file_ids: ['f1', 'f2'], overlaps: true, newest_id: 'f2', newest_name: 'f2.csv', newest_to: files[1].period_to }], files, total: 2, next: null, older: 0 }));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/file/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: csv[/(f\d)\/file/.exec(route.request().url())[1]] }));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/count/, (route) => json(route, { ok: true }));
  await p.route(/\/api\/books\/ledger\/1500/, (route) => {
    const lines = [entry(1, 'SMS alert charges', state.ref)].concat(byHand ? [entry(2, 'SMS alert charges, the second one')] : []);
    return json(route, books.ledger('1500', 'Bank', lines, { from: '2026-09-01', to: '2026-09-30', opening_minor: 10000000, closing_minor: 10000000 - 2360 * lines.length }));
  });
  await p.route(/\/api\/books\/bank\/log/, (route) => json(route, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: [], posted: state.ref ? [{ ref: state.ref, entry_no: 'PY/2026-27/000001', at: '2026-09-10T13:00:00Z', by: 'Mayur', by_name: 'Mayur' }] : [], exceptions: [] }));
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  const arrive = async () => {
    await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
    await p.reload();
    await p.waitForSelector('[data-testid="bno-head"]', { timeout: 30000 });
    await p.waitForSelector('[data-testid="bno-top"]', { timeout: 20000 }).catch(() => console.log('   the figures never came'));
    await K.settle(p);
    await p.waitForTimeout(1000);
  };
  await arrive();
  /* the ref statement A's line was posted with: the engine's own, asked of the page */
  state.ref = await p.evaluate(() => { const lines = (BANK_PAGE.parsedRaw || {}).lines; return lines ? bkshEngine().project.refsOf(lines.slice(0, 1), bkshRefAccount(), lines.slice(0, 1))[0] : ''; });
  await arrive();
  return { ctx, p };
}
/** everything the page says about the month */
const facts = (p) => p.evaluate(() => {
  const text = (selector) => [...document.querySelectorAll(selector)].map((node) => node.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const sign = [...document.querySelectorAll('[data-testid="bno-sign"] button')].filter((node) => /sign/i.test(node.textContent))[0];
  const page = BANK_PAGE, read = page.parsed || {};
  return { file: String(typeof BANK_HUB !== 'undefined' ? BANK_HUB.readId : '') + ' chosen ' + BANK_ONE.chosen.id, lines: (read.lines || []).map((line) => line.balance_minor), dropped: read.overlap_dropped || 0, raw: ((page.parsedRaw || {}).lines || []).map((line) => line.balance_minor), closing: read.closing_minor, figures:text('[data-testid="bno-top"]')[0] || '', tabs: text('[data-bno-tab]'), rows: text('.bno-row'), same: text('[data-testid="bno-same"]')[0] || '', said: text('.bno-said'), sign: sign ? sign.textContent.trim() + (sign.disabled ? ' (greyed: ' + (sign.title || '') + ')' : ' (ready)') : 'no sign button', notes: text('[data-testid="bno-signoff-why"], [data-testid^="bank-signoff"], .bno-why'), notice: text('#bk_out'), body: text('[data-testid="bno-head"]').length ? document.querySelector('[data-testid="bno-head"]').closest('main, body').innerText.replace(/\s+/g, ' ').slice(-600) : '', wide: document.documentElement.scrollWidth - window.innerWidth };
});

(async () => {
  const run = await K.start('walk-bank-twice');
  for (const [which, byHand, size] of [['W', false, [1138, 800]], ['P', false, [1138, 800]], ['ONLY', false, [1138, 800]], ['W', true, [1138, 800]], ['P', true, [1138, 800]], ['W', false, [390, 844]]]) {
    const name = which + (byHand ? '-entry' : '') + '-' + size[0];
    const { ctx, p } = await open(run, size, which, byHand);
    const seen = await facts(p);
    console.log('   probe ' + await p.evaluate(async () => {
      const data = typeof BKST !== 'undefined' ? BKST.data : null, engine = bkshEngine(), raw = BANK_PAGE.parsedRaw;
      const run = raw ? await bankOverlapRun(raw, 'f2.csv') : null;
      return JSON.stringify({ kept: data ? (data.files || []).map((f) => f.id) : null, hubKept: data ? bkhKept(data).map((f) => f.id) : null, accounts: data ? (data.accounts || []).map((a) => a.code) : null, acct: BANK_PAGE.acct, period: typeof bkstPeriod === 'function' && raw ? bkstPeriod(raw) : null, fp: !!(engine && engine.project && engine.project.fingerprintOf), words: run && run.words, dropped: run && run.parsed.overlap_dropped, was: BANK_PAGE.overlapWords });
    }));
    console.log('   ' + name + ' ' + JSON.stringify(seen));
    await p.screenshot({ path: path.join(K.SHOTS, 'twice-' + name + '.png'), fullPage: true });
    run.ok(name, /also stands in the statement/.test(seen.same) && seen.wide <= 0, 'the page says the second is not offered: ' + (seen.same || 'nothing said'));
    await ctx.close();
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
