#!/usr/bin/env node
/**
 * e2e/walk-books-heads.cjs — ACC-176 WALKED, the auditor's HEADS: where the first data row of every view starts, on the firm view (network.html) and on the owner's screens the doors open (accounts.html), on a MOCKED api.
 *
 * OWNS      the proof that each view's header leaves the data by 20% of a 1366×768 screen and 30% of a 390×844 phone (guard e2e/lib/first-data-top.cjs; a held ceiling only falls).
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · the PR's CI walk
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * The shop and the stand-in api: e2e/lib/books-grant-stand.cjs. What the statements say: e2e/walk-books-reports.cjs. Giving, ending and using access: e2e/walk-books-grant.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-books-heads.cjs
 */
'use strict';
const W = require('./lib/walk.cjs');
const K = require('./lib/books-grant-stand.cjs');
const { T, WIDE, NARROW } = K;

W.run('books-heads', async (w) => {
  const { page } = w;
  const { has, openNetwork, openBooks, contractStep, errorStep } = await K.start(w);

  await page.setViewportSize(WIDE);
  await openNetwork(); await openBooks();
  /* W19 (Athi 16 Nov, "be more space cautious in each page"): on a client's books the STATIC header (crumb, name, read only tag, period slot, tabs) takes at most 15% of the viewport height and the DYNAMIC part (totals, filters, the list's own bar and head) at most another 5%, so the first data row starts at 20% or less under the app header; a list under ten rows has no search box. GUARD NAME: w19-first-data-top */
  /* W19 (Athi 16 Nov): the first data row of every client view by 20% (1366x768) / 30% (390x844) of the screen, measured from y = 0: ONE guard for both seats, e2e/lib/first-data-top.cjs (the accountant seat calls it from walk-books-adviser.cjs). The three statements are doors now and are not views of this page: the lib skips them. */
  await w.step('W19', 'the auditor · w19-first-data-top: every books view at 1366x768 and 390x844 starts its data by 20% / 30% of the viewport from y = 0 (a view above it is held at its measured ceiling, which only falls)', () => require('./lib/first-data-top.cjs').firstDataTop(page, { T, has, WIDE, NARROW, seat: 'auditor' }));
  /* the three statements are doors: their first data row is held to the SAME ceilings (20% / 30%, the held ceilings only fall) on the OWNER's screen the door opens in the seat */
  await w.step('W19o', 'the auditor · w19-first-data-top on the owner\'s trial balance, P&L and balance sheet the doors open: first data row by 20% / 30% of the viewport from y = 0', () => require('./lib/first-data-top.cjs').ownerFirstDataTop(page, { T, WIDE, NARROW, seat: 'auditor', openFirm: openBooks }));
  await contractStep();
  await errorStep();
});
