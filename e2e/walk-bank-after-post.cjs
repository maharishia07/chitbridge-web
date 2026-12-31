#!/usr/bin/env node
/**
 * e2e/walk-bank-after-post.cjs — two statements in one month: after a line is posted on one, the other statement's open lines are still counted, without leaving the page. At 1366 and 390.
 * Screens: accounts.html#bank-one · app/cap-bank-others-open.js · app/bank-one.js · app/cap-bank-transfer.js (walks-select.cjs picks a walk by the names it mentions).
 *   By hand: books open 1,00,000.00. Statement A: two charges of 23.60; statement B: two more. 94.40 to post in all, 47.20 of it on the other statement.
 *   press = one line posted by Post · rule = a rule posts both lines of A on arrival · undo = one posted, then reversed. After each: once posted 0.00, no "unexplained".
 *   said = the sentence of the last posting is gone on the other statement · ask = the held-money question's buttons stand apart.
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-after-post.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');
const books = require('./lib/books-api.cjs');

const HEAD = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'];
const row = (day, i) => day + '/09/26,SMS ALERT CHARGES ' + i + ',,' + day + '/09/26,23.60,,' + (100000 - 23.6 * i).toFixed(2);
const CSV = { f1: HEAD.concat(row('01', 1), row('02', 2)).join('\n'), f2: HEAD.concat(row('03', 3), row('04', 4)).join('\n') };

/* for the question about takings: the later statement ends with money IN (the server asks it of money in only) */
const DEPOSIT = HEAD.concat(row('03', 3), '04/09/26,CARD DEPOSIT 7,,04/09/26,,200.00,100129.20').join('\n');

async function open(run, size, rule, deposit) {
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const entries = [], posted = [], openLines = { f1: 2, f2: 2 };
  const post = (ref, date) => {
    const no = 'PY/2026-27/' + String(100001 + entries.length);
    entries.push({ entry_id: 'e-' + no.slice(-6), ref: no, date, what: 'SMS alert charges', dr_minor: 0, cr_minor: 2360, source: { how_ref: ref } });
    posted.push({ ref, entry_no: no, at: date + 'T13:00:00Z', by: rule ? 'rule' : 'Mayur', by_name: 'Mayur' });
    return { ok: true, entry_no: no, posting_date: date };
  };
  const file = (id, from, to) => ({ id, account_id: 'acc-1500', label: null, period_from: from, period_to: to, open_lines: openLines[id], currency: 'INR', name: id + '.csv', size: 500, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: to + 'T10:00:00Z', read_at: null, reads: 0 });
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => {
    const files = [file('f2', '2026-09-03', '2026-09-04'), file('f1', '2026-09-01', '2026-09-02')];
    return json(route, { currency: 'INR', today: K.TD.TODAY, months: ['2026-09'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells: [{ account_id: 'acc-1500', month: '2026-09', missing: false, file_ids: ['f1', 'f2'], overlaps: false, newest_id: 'f2', newest_name: 'f2.csv', newest_to: '2026-09-04' }], files, total: 2, next: null, older: 0 });
  });
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/file/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: deposit && /f2\/file/.test(route.request().url()) ? DEPOSIT : CSV[/(f\d)\/file/.exec(route.request().url())[1]] }));
  await p.route(/\/api\/books\/bank\/statement-files\/f\d\/count/, (route) => { openLines[/(f\d)\/count/.exec(route.request().url())[1]] = route.request().postDataJSON().open_lines; return json(route, { ok: true }); });
  await p.route(/\/api\/books\/ledger\/1500/, (route) => json(route, books.ledger('1500', 'Bank', entries, { from: '2026-09-01', to: '2026-09-30', opening_minor: 10000000, closing_minor: 10000000 - 2360 * entries.length })));
  await p.route(/\/api\/books\/bank\/log/, (route) => json(route, { currency: 'INR', account: { account_id: 'acc-1500', code: '1500', name: 'Bank' }, marks: [], statements: [], posted, exceptions: [] }));
  await p.route(/\/api\/books\/events\/batch/, (route) => json(route, { results: route.request().postDataJSON().events.map((event) => post(event.client_ref, event.date)) }));
  await p.route(/\/api\/books\/events$/, (route) => (route.request().method() === 'POST' ? json(route, post(route.request().postDataJSON().client_ref, route.request().postDataJSON().date)) : route.fallback()));
  await p.route(/\/api\/books\/entries\/[^/]+\/reverse/, (route) => {
    const at = entries.findIndex((one) => route.request().url().includes(one.entry_id));
    if (at >= 0) { entries.splice(at, 1); posted.splice(at, 1); }
    return json(route, { ok: true, entry_no: 'JV/2026-27/000001' });
  });
  if (rule) {
    await p.route(/\/api\/books\/bank\/rules(\?|$)/, (route) => json(route, { kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: true, conditions: [{ id: 'r1', posts: true, on: true, when: { words: 'SMS ALERT' }, then: { account: '5200' } }], ordered: false, posting: true }));
    await p.route(/\/api\/books\/bank\/rules\/post/, (route) => {
      const sent = route.request().postDataJSON().lines.filter((line) => !posted.some((one) => one.ref === line.ref));
      return json(route, { posted: sent.map((line) => Object.assign({ ref: line.ref, rule_id: 'r1' }, post(line.ref, line.date))), waits: [] });
    });
  }
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await p.reload();
  await p.waitForSelector('[data-testid="bno-top"]', { timeout: 30000 });
  await K.settle(p);
  await p.waitForTimeout(2500);
  /* the LATER statement is read: the earlier one's open lines are what has to be counted */
  await p.evaluate(() => bnoChoose('f2'));
  await p.waitForSelector('[data-testid="bno-top"]', { timeout: 30000 });
  await K.settle(p);
  await p.waitForTimeout(3000);
  return { ctx, p, entries };
}
/** the later statement's opening differs from the books while the earlier one is unposted: "It is right, go on" */
async function goOn(p) {
  await p.evaluate(() => { bnoAskedPress('go'); bnoAgain(); });
  await p.waitForTimeout(1500);
}
async function ready(run, size, rule, deposit) {
  const made = await open(run, size, rule, deposit);
  await goOn(made.p);
  return made;
}
const facts = (p) => p.evaluate(() => {
  const all = (document.querySelector('.bno-top') || {}).parentNode;
  const text = all ? all.innerText.replace(/\s+/g, ' ') : '';
  const once = /Difference once posted (-?[\d,.]+[^A-Z]*?(?:agrees|does not agree))/.exec(text);
  const said = document.querySelector('[data-testid="bno-said"]');
  return { once: once ? once[1].trim() : '', other: (/-?[\d,.]+ (?:money out )?is on the other statement[^▸]{0,60}/.exec(text) || [''])[0], unexplained: (/[\d,.]+ unexplained[^▸]{0,60}/.exec(text) || [''])[0], said: said ? said.textContent.trim() : '' };
});
const settle = async (p) => { await p.waitForTimeout(2500); await K.settle(p); };
const good = (seen) => /^0\.00.*agrees/.test(seen.once) && !/does not/.test(seen.once) && !seen.unexplained;
const shot = (p, name) => p.screenshot({ path: path.join(K.SHOTS, 'after-' + name + '.png') });

(async () => {
  const run = await K.start('walk-bank-after-post');
  for (const size of [[1366, 768], [390, 844]]) {
    const wide = size[0];
    { const { ctx, p, entries } = await ready(run, size);
      const before = await facts(p);
      await shot(p, '1-before-' + wide);
      run.ok('before-' + wide, good(before) && /^47\.20 money out is on/.test(before.other),'the later statement, before posting: ' + JSON.stringify(before));
      await p.locator('.bno-row').filter({ hasText: 'CHARGES 3' }).first().click({ timeout: 5000 }).catch(() => {});
      await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch((e) => console.log('   no press: ' + e.message.split('\n')[0]));
      await settle(p);
      const after = await facts(p);
      await shot(p, '2-press-' + wide);
      run.ok('press-' + wide, entries.length === 1 && good(after) && !!after.other, 'one line posted by Post, without leaving: ' + JSON.stringify(after) + ' entries ' + entries.length);
      /* another statement of the same account comes onto the page the way the Add flow brings it */
      await p.evaluate(() => { Object.assign(BANK_ONE, { chosen: { key: BANK_ONE.chosen.key, id: 'f1' }, tab: 'todo' }); bnoAgain(); });
      await settle(p);
      const next = await facts(p);
      await shot(p, '3-next-' + wide);
      run.ok('said-' + wide, !next.said, 'on the other statement the last posting\'s sentence is gone: ' + JSON.stringify(next));
      await ctx.close(); }
    { const { ctx, p, entries } = await ready(run, size);
      await p.locator('.bno-row').filter({ hasText: 'CHARGES 3' }).first().click({ timeout: 5000 }).catch(() => {});
      await p.locator('[data-bno-post]:not([disabled]):visible').first().click({ timeout: 5000 }).catch((e) => console.log('   no press: ' + e.message.split('\n')[0]));
      await settle(p);
      const was = entries.length;
      await p.locator('[data-testid="bno-tab-books"]').click({ timeout: 5000 }).catch(() => {});
      await p.locator('.bno-row').filter({ hasText: 'CHARGES 3' }).first().click({ timeout: 5000 }).catch(() => {});
      await p.locator('[data-bno-undo]:visible').first().click({ timeout: 5000 }).catch((e) => console.log('   no undo: ' + e.message.split('\n')[0]));
      await p.locator('dialog[open] textarea, dialog[open] input').first().fill('posted by mistake').catch(() => {});
      await p.locator('dialog[open] button', { hasText: /^Reverse$/ }).first().click({ timeout: 5000 }).catch(() => {});
      await settle(p);
      const after = await facts(p);
      await shot(p, '4-undo-' + wide);
      run.ok('undo-' + wide, was === 1 && entries.length === 0 && good(after), 'posted, then undone: ' + JSON.stringify(after) + ' entries ' + was + ' then ' + entries.length);
      await ctx.close(); }
    { const { ctx, p, entries } = await open(run, size, true);
      const after = await facts(p);
      await shot(p, '5-rule-' + wide);
      run.ok('rule-' + wide, entries.length >= 2 && good(after), 'a rule posted the lines as each statement was read: ' + JSON.stringify(after) + ' entries ' + entries.length);
      await ctx.close(); }
    { const { ctx, p } = await ready(run, size);
      /* one ledger, one name: the closed line, the opened line's green head and the box's own dropdown */
      const row3 = p.locator('.bno-row').filter({ hasText: 'CHARGES 3' }).first();
      const closed = await row3.innerText().catch(() => '');
      await row3.click({ timeout: 5000 }).catch(() => {});
      await p.waitForSelector('[data-testid="bno-account"]', { timeout: 5000 }).catch(() => {});
      const headed = await p.locator('.bno-row.on').first().innerText().catch(() => ''), picked = await p.locator('[data-testid="bno-account"]').first().innerText().catch(() => '');
      await shot(p, '7-names-' + wide);
      run.ok('names-' + wide, [closed, headed, picked].every((words) => /Bank charges/.test(words) && !/bank_charges/.test(words)), 'one ledger, one name: ' + JSON.stringify([closed, headed, picked].map((words) => words.replace(/\s+/g, ' '))));
      await ctx.close(); }
    { const { ctx, p } = await ready(run, size, false, true);
      await p.locator('.bno-row').filter({ hasText: 'CARD DEPOSIT' }).first().click({ timeout: 5000 }).catch(() => {});
      await p.evaluate(() => { bktAsk([{ money: true, way: 'part_of_takings', total_minor: 30000, currency: 'INR', entry_no: '1105 Card clearing', posting_date: '2026-09-01', amount_minor: 30000 }], bkshNow().ctl.view().items.filter((one) => /CARD DEPOSIT/.test(one.line.narration))[0].ref); });
      await p.waitForSelector('[data-testid="bkt-ask"]', { timeout: 5000 }).catch(() => {});
      const gaps = await p.evaluate(() => { const boxes = [...document.querySelectorAll('[data-testid="bkt-ask"] button')].map((one) => one.getBoundingClientRect()); return boxes.slice(1).map((box, i) => Math.round(Math.abs(box.top - boxes[i].top) < 10 ? box.left - boxes[i].right : box.top - boxes[i].bottom)); });
      await p.locator('[data-testid="bkt-ask"]').scrollIntoViewIfNeeded().catch(() => {});
      await shot(p, '6-ask-' + wide);
      run.ok('ask-' + wide, gaps.length === 2 && gaps.every((gap) => gap >= 6), 'the question\'s buttons stand apart: ' + JSON.stringify(gaps));
      await ctx.close(); }
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
