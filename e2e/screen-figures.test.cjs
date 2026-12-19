'use strict';
// @type: unit
/* TEST of e2e/lib/screen-figures.cjs (SCREEN = API, the owner 11 Dec 2026). Offline: a fake page answers the one evaluate() the capture makes; api rows are the api-compare.cjs rowsOf() shape.
   Both directions: an equal figure is ok; a planted difference (the firm Day book summing debit lines of a cut entry; Months profit = sales) is SCREEN-DIFF; a figure with no api reader is SCREEN-UNKNOWN.
   Run: node e2e/screen-figures.test.cjs  ->  prints "N checks" */
const assert = require('assert');
const SF = require('./lib/screen-figures.cjs');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// money text -> minor units (integers, never floats)
eq(SF.minorOf('A$1,234.50'), 123450, 'AU amount'); eq(SF.minorOf('Total assets 5,000.00 4,000.00'), 500000, 'first amount of the element');
eq(SF.minorOf('-₹12.00'), -1200, 'negative rupee'); eq(SF.minorOf('(5.00)'), -500, 'parenthesis = negative'); eq(SF.minorOf('1,23,456.00'), 12345600, 'en-IN grouping');
eq(SF.minorOf('Opening 0.07'), 7, 'seven cents'); eq(SF.minorOf('AED 19,900'), 1990000, 'integer when no decimals'); eq(SF.minorOf('no money here'), null, 'no amount');
eq(SF.apiMinor('AUD 1234.50'), { minor: 123450, ccy: 'AUD' }, 'api value'); eq(SF.apiMinor('AUD -0.50').minor, -50, 'api negative cents');
eq(SF.shownMinor({ word: true }, 'Loss A$12.00 · 5% of income'), -1200, 'Loss word = negative'); eq(SF.shownMinor({ word: true }, 'Profit A$12.00'), 1200, 'Profit word = positive');

// capture: a fake page. The hooks come from the page; the as-at the screen used comes from the page's own request
const raw = { tid: [{ id: 'tb-dr', text: 'A$5,000.00' }, { id: 'tb-cr', text: 'A$5,000.00' }, { id: 'db-total-JE-0001', text: 'A$330.00' }, { id: 'pl-profit', text: 'Loss A$20.00' }, { id: 'bs-net', text: 'Net assets A$4,000.00' }], fig: [{ key: 'tb.total.debit', minor: '500000', ccy: 'AUD', asat: '2026-12-11', text: 'x' }] };
const page = { evaluate: async () => raw };
const st = { routes: { tb: '/api/books/trial-balance?asOf=2026-12-11', pl: '/api/books/pl?from=2026-07-01&to=2026-12-11', bs: '/api/books/bs?asOf=2026-12-11', daybook: '/api/books/daybook?from=2026-07-01&to=2026-12-11' }, headers: {}, base: 'http://x' };
(async () => {
  const cap = await SF.capture(page, st, { screen: 'Trial balance', seat: 'owner', shop: 'circlewalk-0900', shot: 's.png' });
  eq(cap.cells.length, 6, 'five testid cells and one data-figure cell');
  const tb = cap.cells.find((c) => c.key === 'tb.total.debit' && c.source === 'testid'); eq(tb.window, { to: '2026-12-11' }, 'as-at from the screen\'s own request'); eq(tb.shown_minor, 500000);
  const pl = cap.cells.find((c) => c.key === 'pl.profit'); eq(pl.window, { from: '2026-07-01', to: '2026-12-11' }, 'a range hook carries from/to'); eq(pl.shown_minor, -2000, 'Loss read as negative');
  const dv = cap.cells.find((c) => c.key === 'daybook.total:JE-0001'); ok(dv, 'the per-entry hook keeps the entry number in the key');

  // join: ok, then planted differences
  const api = {
    'tb.total.debit': [{ screen: 'Trial balance', value: 'AUD 5000.00', asat: '2026-12-11' }, { screen: 'Trial balance (sum of rows)', value: 'AUD 5000.00', asat: '2026-12-11' }],
    'tb.total.credit': [{ screen: 'Trial balance', value: 'AUD 5000.00', asat: '2026-12-11' }],
    'pl.profit|2026-07-01..2026-12-11': [{ screen: 'Profit and loss', value: 'AUD -20.00', asat: '2026-12-11' }],
    'bs.net_assets|2026-12-11': [{ screen: 'Balance sheet', value: 'AUD 4000.00', asat: '2026-12-11' }],
    'daybook.total:JE-0001': [{ screen: 'Day book', value: 'AUD 330.00', asat: null }],
  };
  let j = SF.join(cap.cells, api);
  eq(j.summary.screen_diff, 0, 'all equal: no SCREEN-DIFF'); eq(j.summary.ok, 6, 'six cells equal'); ok(j.cells.every((c) => c.state === 'ok'));

  // PLANT 1 (the dup audit finding 1): the firm Day book Amount = the sum of the DEBIT lines of a cut entry (300.00), the api total is 330.00
  const planted = cap.cells.map((c) => (c.key === 'daybook.total:JE-0001' ? Object.assign({}, c, { shown_minor: 30000, text: 'A$300.00' }) : c));
  j = SF.join(planted, api); eq(j.summary.screen_diff, 1, 'the planted line-sum is caught'); const d = j.cells.find((c) => c.state === 'SCREEN-DIFF');
  ok(/daybook\.total:JE-0001/.test(d.why) && /3\.30|330\.00/.test(d.why) && /300\.00/.test(d.why), 'the finding names the key, the screen value and the api value: ' + d.why);
  // PLANT 2 (finding 2): Profit shows the month's SALES when the api sent no profit
  j = SF.join(cap.cells.map((c) => (c.key === 'pl.profit' ? Object.assign({}, c, { shown_minor: 123400 }) : c)), api); eq(j.summary.screen_diff, 1, 'profit = sales is caught');
  // the abs hook compares sizes only
  const absCell = { screen: 'P&L', seat: 'owner', key: 'pl.profit', abs: true, shown_minor: 2000, api_screen: 'Profit and loss', window: { from: '2026-07-01', to: '2026-12-11' }, route: 'pl' };
  eq(SF.join([absCell], api).cells[0].state, 'ok', 'abs hook: |api| equals the size shown');

  // unknown figure, wrong as-at, refused route, unreadable element
  eq(SF.join([{ screen: 'Home', seat: 'owner', key: 'nope.key', shown_minor: 100, api_screen: 'X', window: {}, route: 'ov' }], api).cells[0].state, 'SCREEN-UNKNOWN', 'a figure the register does not know');
  eq(SF.join([Object.assign({}, tb, { window: { to: '2026-11-30' } })], api).cells[0].state, 'PERIOD-MISMATCH', 'screen as-at differs from the api rows');
  eq(SF.join([tb], api, { refused: new Set(['tb']) }).cells[0].state, 'REFUSED', 'a refused seat is not a difference');
  eq(SF.join([Object.assign({}, tb, { shown_minor: null })], api).cells[0].state, 'SCREEN-UNREAD');
  // only the figure's own route answers: the sum-of-rows twin must not be picked by accident
  eq(SF.candidates(tb, api).length, 1, 'one api row from the route\'s own label');

  // matrix: a screen with no hook is listed, never counted as equal
  const lines = SF.matrixLines(SF.join(cap.cells, api), [{ seat: 'owner', screen: 'Trial balance' }, { seat: 'owner', screen: 'Bank' }]);
  ok(lines.some((l) => /owner \| Bank · NO HOOK/.test(l)), 'Bank listed without hook'); ok(/screens without hooks 1/.test(lines[lines.length - 1]), lines[lines.length - 1]);
  // the hook table itself: every hook names a route the api reader knows
  for (const h of SF.HOOKS) ok(SF.ROUTE_OF['/api/books/' + ({ tb: 'trial-balance', cashflow: 'cashflow', pl: 'pl', bs: 'bs', daybook: 'daybook' }[h.route])] === h.route, 'hook ' + h.tid + ' route ' + h.route);
  console.log('screen-figures.test.cjs ok: ' + n + ' checks');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
