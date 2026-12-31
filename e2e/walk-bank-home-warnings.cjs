#!/usr/bin/env node
/**
 * e2e/walk-bank-home-warnings.cjs — B14, THE MONEY WARNINGS UNDER THE BANK LIST, and what the server refuses said in sight (split from walk-bank-rec.cjs, 28 Dec: one file was cut at the shard's 240 s).
 * Screens: accounts.html#bank · app/bank-flow.js · app/cap-bank-home.js · app/cap-bank.js · app/cap-bank-statements.js · app/books-suspense-list.js (walks-select.cjs picks a walk by the names it mentions).
 * The page a shop gets (the statements box answers): each warning alone, and none, at 1366 and 390; a parked line draws nothing on the Bank (decided 28 Dec 2026); a refused sign-off and a statement that cannot be opened.
 * The steps are e2e/lib/bank-home-warnings.cjs, the stand-in shop e2e/lib/bank-rec-stand.cjs. B0 as in every walk.
 *
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-home-warnings.cjs
 */
'use strict';
const K = require('./lib/bank-rec-stand.cjs');
const { warningsWalk } = require('./lib/bank-home-warnings.cjs');
const C = require('./lib/contract.cjs'), books = require('./lib/books-api.cjs');

/* ONE OPENING of one account's month (#bank-one): every call listed with when it left and who asked. Each answer is held 300 ms, so the figures are the shape of the waiting, not a server's speed. */
const HOLD = 300, QUIET = 2500;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
function tagger() {
  window.CB_BANK_ONE = true;
  Error.stackTraceLimit = 60;
  const real = window.fetch;
  window.__asked = [];
  window.fetch = function (url) {
    const frames = String(new Error().stack).split('\n').slice(2).map((line) => (/at (?:async )?([\w.$]+).*\/([\w-]+)\.js:(\d+)/.exec(line) || []).slice(1)).filter((f) => f.length && !/^core/.test(f[1]));
    if (/\/api\//.test(String(url))) window.__asked.push(frames.slice(0, 5).map((f) => f[0] + ' (' + f[1] + ':' + f[2] + ')').join(' < '));
    return real.apply(this, arguments);
  };
}
async function reads(run) {
  const S = K.stand();
  S.box = true;
  const { p } = await run.open(S, { hash: 'bank' });
  const log = [];
  const tick = () => Math.round(performance.now()); /* elapsed time only, no calendar day in it */
  let open = 0, last = tick(), zero = tick();
  await p.addInitScript(tagger);
  await p.route('**/api/**', async (route) => {
    const u = new URL(route.request().url()), row = { name: route.request().method() + ' ' + u.pathname.replace('/api/', '') + u.search, from: tick() - zero };
    log.push(row);
    open += 1;
    await pause(HOLD);
    row.to = last = tick();
    row.to -= zero;
    open -= 1;
    await route.fallback();
  });
  const quiet = async () => { for (last = tick(); open > 0 || tick() - last < QUIET;) await pause(100); };
  await quiet();
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await quiet();
  log.length = 0;
  zero = tick();
  await p.reload();
  await p.waitForSelector('[data-testid="bno-file"], .bno-row', { timeout: 30000 });
  await quiet();
  const asked = await p.evaluate(() => window.__asked);
  log.forEach((row, at) => console.log('CALL ' + (at + 1) + ' · ' + row.from + '-' + row.to + ' · ' + row.name + ' · ' + (asked[at] || '')));
  const names = log.map((row) => row.name.replace(/\?.*$/, ''));
  console.log('TOTAL ' + log.length + ' calls · last answered at ' + Math.max(0, ...log.map((row) => row.to)) + ' ms · ' + [...new Set(names)].map((name) => name + ' x' + names.filter((one) => one === name).length).join(' · '));
  run.ok('O1', log.length > 0, 'the calls of one opening are listed');

  /* FRESH AFTER A WRITE, by hand: the books gain entries (as a post would), the page reads again. A figure from the earlier read is red.
     The period's own ledger answers 900 ms late on purpose, so the near read is back first. */
  const entry = (date, ref, minor) => ({ date, what: 'Payment: hand case', ref, source: { how_ref: ref }, dr_minor: 0, cr_minor: minor });
  S.lines.push(entry('2026-09-10', 'HAND/1', 2360), entry('2026-09-28', 'HAND/2', 1500));
  await p.route(/books\/ledger\/1500\?from=2026-09-01/, async (route) => { await pause(900); await route.fallback(); });
  const before = log.length;
  const got = await p.evaluate(async () => {
    await bankBooksReadAgain();
    return { period: BANK_PAGE.ledger.map((row) => row.entry_no), near: (BANK_PAGE.near || []).map((row) => row.entry_no), closing: (BANK_PAGE.ledgerRaw || {}).closing_minor };
  });
  const closing = 10000000 + S.lines.reduce((sum, row) => sum + row.dr_minor - row.cr_minor, 0), again = log.slice(before).map((row) => row.name);
  run.ok('F1', got.period.includes('HAND/1') && got.closing === closing, 'read again, the new entry and the new closing (' + closing + ') are there: ' + JSON.stringify(got));
  run.ok('F2', got.near.join() === 'HAND/2', 'the near list is the new one: the entry outside the statement days, and not the one inside them: ' + got.near.join(' '));
  run.ok('F3', again.filter((name) => name.startsWith('GET books/ledger/1500')).length >= 2 && again.some((name) => name.startsWith('GET books/bank/transfers')), 'the ledger (period and near) and the moves are asked anew: ' + again.length + ' calls');
}

/* KEEP IT on the add page, listed the same way: from the press to the last answer. */
async function keep(run) {
  const S = K.stand();
  S.box = true;
  const { p } = await run.open(S, { hash: 'bank' });
  const log = [];
  let open = 0, last = 0, zero = 0;
  const tick = () => Math.round(performance.now());
  await p.addInitScript(tagger);
  await p.route('**/api/**', async (route) => {
    const u = new URL(route.request().url()), row = { name: route.request().method() + ' ' + u.pathname.replace('/api/', '') + u.search, from: tick() - zero };
    log.push(row);
    open += 1;
    await pause(HOLD);
    row.to = (last = tick()) - zero;
    open -= 1;
    if (row.name.startsWith('POST books/bank/statement-files')) return route.fulfill({ status: 201, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'f1', file: { id: 'f1' }, words: 'Kept.' }) });
    if (u.pathname === '/api/books/ledger/1501') return C.json(route, 200, books.ledger('1501', 'Bank two', [], { from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 0, closing_minor: 0 })); /* the second bank account, which the rules' run reads */
    await route.fallback();
  });
  const quiet = async () => { for (last = tick(); open > 0 || tick() - last < QUIET;) await pause(100); };
  await p.reload();
  await quiet();
  await p.goto(p.url().replace(/#.*/, '#bank/add'));
  await p.setInputFiles('[data-testid="bank-add-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(K.CSV) });
  await p.waitForSelector('[data-testid="bank-add-keep"], [data-testid="bank-add-pick-go"]', { timeout: 30000 });
  if (await p.locator('[data-testid="bank-add-pick-go"]').count()) await p.click('[data-testid="bank-add-pick-go"]');
  await p.waitForSelector('[data-testid="bank-add-keep"]', { timeout: 30000 });
  await quiet();
  log.length = 0;
  await p.evaluate(() => { window.__asked.length = 0; });
  zero = tick();
  await p.click('[data-testid="bank-add-keep"]');
  await quiet();
  const asked = await p.evaluate(() => window.__asked);
  log.forEach((row, at) => console.log('KEEP ' + (at + 1) + ' · ' + row.from + '-' + row.to + ' · ' + row.name + ' · ' + (asked[at] || '')));
  console.log('KEEPTOTAL ' + log.length + ' calls · last answered at ' + Math.max(0, ...log.map((row) => row.to)) + ' ms');
  run.ok('O2', log.some((row) => row.name.startsWith('POST books/bank/statement-files')), 'the calls of one Keep it are listed');
}

(async () => {
  const run = await K.start('walk-bank-home-warnings');
  const S = K.stand();
  S.box = true;
  await warningsWalk({ open: run.open, S, ok: run.ok, settle: K.settle });
  await reads(run);
  await keep(run);
  await run.finish();
})().catch((e) => { console.log('  XX  the harness stopped: ' + (e && e.stack || e)); process.exit(1); });
