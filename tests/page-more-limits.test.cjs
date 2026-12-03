/* tests/page-more-limits.test.cjs: the limit suite of the shared pager, run on the Suspense aged list first (the auditor circle). A screen enrols with ONE enrol() line (see support/pager-limits.cjs).
 * Cases: 0 rows · 1 page · page + 1 · 10,441 rows · deep scroll and back · a question change mid-scroll · Selected only across pages · slow network · failed page · the End key.
 * Metrics are printed per screen; PAGER_LIMITS_OUT=<file> writes them as JSON for the map's TEST column. */
'use strict';
const Limits = require('./support/pager-limits.cjs');
const P = Limits.Pager;

/* the Suspense aged list: its rows are keyed by entry_no, its total is the api's (books-suspense-list.js pageMore) */
Limits.enrol('suspense-aged-list', {
  keyOf: (row) => row.id,
  amountOf: (row) => row.amount_minor,
  make: (seed) => P.create({ keyOf: seed.keyOf, first: seed.first, fetch: seed.fetch }),
});
