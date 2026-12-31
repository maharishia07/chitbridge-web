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

(async () => {
  const run = await K.start('walk-bank-home-warnings');
  const S = K.stand();
  S.box = true;
  await warningsWalk({ open: run.open, S, ok: run.ok, settle: K.settle });
  await run.finish();
})().catch((e) => { console.log('  XX  the harness stopped: ' + (e && e.stack || e)); process.exit(1); });
