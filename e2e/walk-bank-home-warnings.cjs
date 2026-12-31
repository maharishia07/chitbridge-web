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
}

(async () => {
  const run = await K.start('walk-bank-home-warnings');
  const S = K.stand();
  S.box = true;
  await warningsWalk({ open: run.open, S, ok: run.ok, settle: K.settle });
  await reads(run);
  await run.finish();
})().catch((e) => { console.log('  XX  the harness stopped: ' + (e && e.stack || e)); process.exit(1); });
