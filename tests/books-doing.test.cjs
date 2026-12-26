'use strict';
/**
 * books-doing.test.cjs - How we are doing (the new page, app/place-doing.js) says what the two reads answered and no more: cash below zero today, a failed risk read,
 * a refused one, the bank not looked at, and a past figure the server did not send. No browser, made-up figures.
 * Minimums: walk and aa-contrast walked on a booked server, 26 Dec 2026, at 1138 and 390, cream and dark theme, as owner, in-house accountant and auditor, made-up shop.
 * String layer: every word of the page goes through T() / tx.
 */
const assert = require('assert');
const path = require('path');

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
Object.assign(global, {
  esc: (s) => String(s), tx: (s) => s, txf: fill, txn: (one, many, n) => fill(n === 1 ? one : many, { count: n }), bkMoney: (minor) => 'M' + minor,
  CBLocale: { date: (ms) => new Date(ms).toISOString().slice(0, 10) }, shopDay: (day) => day, OV_FIND_WORDS: { dup: 'Possible duplicate payment' },
  /* today's page's own pieces, stood in for: this case reads which of them the new page puts where */
  ovNote: (...said) => said.filter(Boolean).join(' · '), ovChange: (fig) => (fig && fig.change_bp ? 'up ' + fig.change_bp + ' on last year' : ''),
  CBTaxReg: { showsTaxWords: () => true }, OVERVIEW: { reg: null }, ovSplitNote: () => '', ovTaxFree: (s) => s, ovHeldNote: (toPay) => (toPay && toPay.held_minor ? 'held M' + toPay.held_minor : ''),
  ovOwesEarlier: (t) => !!t.earlier, ovRefundMinor: () => null, ovTaxLabel: (word) => word, ovOwedParts: () => 'earlier part due', ovTaxLineNote: () => '', ovDeps: () => ({}), MC: { cashNote: () => 'cash words' },
  bkDuesNetParts: (reply, side) => (reply.side_groups && side === 'customer' ? { owed: reply.side_groups.rcv.total_minor, paid: -reply.side_groups.cadv.total_minor, net: reply.total_minor } : null)
});
require(path.join(__dirname, '../public/app/risk-words.js'));
const { doHtml } = require(path.join(__dirname, '../public/app/place-doing.js'));

const answer = (over) => Object.assign({
  currency: 'AUD', as_at: '2026-12-26', period: { word: 'ytd', from: '2026-07-01', to: '2026-12-26' }, sales: { minor: 110, prior: { minor: null }, partial: true },
  income: { minor: 100, prior_minor: null }, expenses: { minor: 30, prior_minor: null }, profit: { minor: 70, prior_minor: null }, to_pay: { minor: 40 },
  aged_totals: { customer: { not_due: 47 } }, bars: [{ from: '2026-07-01', to: '2026-07-31', sold_minor: 90 }, { from: '2026-08-01', to: '2026-08-31', sold_minor: 20 }],
  cash: { opening_minor: 55, shortfall: { date: '2027-01-05', words: 'Made-up Supplier is due' }, gst: { payable_minor: 0, due_date: '2027-01-21' } }
}, over);
const risk = (summary, credit, operations) => ({
  summary: Object.assign({ below_zero_now: false, short: null }, summary),
  kinds: [Object.assign({ key: 'credit', state: 'looked', items: [], groups: [], amount_minor: 0 }, credit), Object.assign({ key: 'operations', state: 'looked', items: [], groups: [] }, operations)]
});
const unlooked = { looked: false, rows: [] };
const firsts = (html) => (html.match(/data-testid="do-first-\w+"/g) || []).map((m) => m.slice(22, -1));
/* today's headline sentence stays, first on the page */
global.ovHeadline = (a) => 'HEADLINE ' + a.period.word + ';';
assert.ok(doHtml(answer(), { refused: true }, unlooked).indexOf('HEADLINE ytd;') === 0, 'the headline sentence is today\'s own and comes first');
delete global.ovHeadline;

let html = doHtml(answer(), risk({ below_zero_now: true }, { amount_minor: 900, late_count: 3, items: [{ who: 'One', amount_minor: 100 }, { who: 'Two', amount_minor: 800 }] }), unlooked);
assert.deepStrictEqual(firsts(html), ['cash', 'late', 'bank'], 'three lines at most, in this order');
assert.ok(/Cash below zero today/.test(html) && !/Made-up Supplier is due/.test(html), 'below zero today: said so, the coming day is not given as the reason');
assert.ok(/M900 is late · 3 customers · the largest: Two, M800/.test(html), 'the late line: the server amount and count, the largest named');
assert.ok(/The bank lines have not been looked at here yet/.test(html));
assert.ok(/data-testid="do-row-sales"/.test(html) && /most in 2026-07-01: M90|most in [^<]*: M90/.test(html), 'sold is shown beside income when they differ, with its largest month');
assert.ok(/data-testid="do-row-income"[^]*?<td class="do-n do-past"><\/td>/.test(html), 'no past figure: the cell is empty, never 0');
assert.ok(/M47/.test(html), 'not due yet is the server total');

html = doHtml(answer({ sales: { minor: 100 } }), risk({ short: { minor: 24, date: '2027-01-05' } }, {}, {}), { looked: true, rows: [] });
assert.deepStrictEqual(firsts(html), ['cash'], 'a look that found nothing is no line, nothing late is no line');
assert.ok(/Cash short M24 on 2027-01-05 · Made-up Supplier is due · wages and super not counted/.test(html));
assert.ok(!/do-row-sales/.test(html), 'sold is not repeated when it equals income');

assert.ok(/What to look at first could not be read/.test(doHtml(answer(), { failed: true }, unlooked)), 'a failed read says so');
assert.ok(!/What to look at first/.test(doHtml(answer(), { refused: true }, unlooked)), 'a seat that may not read it has no card and no error');
assert.ok(/Could not be looked at/.test(doHtml(answer(), risk({}, { state: 'failed' }, { state: 'failed' }), unlooked)), 'a check that failed is never silent');

html = doHtml(answer({ income: undefined, expenses: undefined, profit: undefined, cash: null, cost_hidden: true }), risk({}, {}, {}), unlooked);
assert.ok(/not shown for your access/.test(html) && !/do-row-profit|do-row-cash/.test(html), 'a seat without costs: the lines are left out, with a word why');
html = doHtml(answer({ to_collect: { minor: 60 }, to_pay: { minor: 40, held_minor: 7 }, cash: { opening_minor: 55, gst: { payable_minor: 5, owed_total_minor: 12, earlier: { payable_minor: 7 } } } }), risk({}, {}, {}), unlooked);
assert.ok(/M60/.test(html) && /held M7/.test(html), 'To collect is the books total; To pay says what is held');
assert.ok(/data-testid="do-tax"[^]*?earlier part due[^]*?M12/.test(html), 'tax from an earlier return: the total with its parts');
assert.ok(!/do-tax/.test(doHtml(answer({ cash: null }), risk({}, {}, {}), unlooked)), 'a figure that was not sent has no line');
assert.ok(/up 500 on last year/.test(doHtml(answer({ profit: { minor: 70, prior_minor: 66, change_bp: 500 } }), risk({}, {}, {}), unlooked)), 'the change on last year stays beside its line');

const paidAhead = doHtml(answer({ to_collect: { minor: 55 }, side_groups: { rcv: { total_minor: 60 }, cadv: { total_minor: -5 } } }), risk({}, {}, {}), unlooked);
assert.ok(/>To collect<[^]*?M60<[^]*?Customers paid ahead[^]*?M5<[^]*?Net, what customers owe you[^]*?M55</.test(paidAhead), 'someone paid ahead: "To collect" is what is owed, as Dues says it, and the net is named net');

/* ── the order of the reads (the card's read is slow: the whole cash forecast) ── */
const page = require(path.join(__dirname, '../public/app/place-doing.js'));
const boxes = { do_main: { innerHTML: '', querySelector: () => ({ innerHTML: '' }) }, do_top: { innerHTML: '' }, do_late: { innerHTML: '' } };
const asked = [], timers = [];
let riskReply;
Object.assign(global, {
  document: { getElementById: (id) => boxes[id] || null }, ovCss: () => '', ovCmpSelect: () => '', ovSalesCards: () => '', ovProfitCard: () => '', ovDuesCard: () => '', ovCashCard: () => '',
  ovItemNote: () => 'ITEM NOTE', ovChartWire: () => {}, ovFindBank: () => unlooked, ovTrendLoad: async () => {}, ovCmpPick: () => {}, scrErr: () => 'ERR', CBTaxReg: { showsTaxWords: () => true, read: async () => null },
  api: (name) => {
    asked.push(name);
    return name === 'booksRisk' ? new Promise((yes, no) => { riskReply = { yes, no }; }) : Promise.resolve(answer({ may_read_risk: mayRead }));
  }
});
let mayRead = true;
const settle = () => new Promise((done) => setImmediate(done));
const riskAsks = () => asked.filter((name) => name === 'booksRisk').length;

(async () => {
  const realTimeout = global.setTimeout;
  global.setTimeout = (run) => timers.push(run);
  global.clearTimeout = () => {};

  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(/data-testid="do-table"/.test(boxes.do_main.innerHTML) && /Working it out/.test(boxes.do_main.innerHTML), '1: the page stands while the card is still being worked out');
  assert.strictEqual(typeof global.OVERVIEW.redraw, 'function', 'the page leaves its painter for the resize redraw of the charts');
  assert.ok(/id="do_top"/.test(boxes.do_main.innerHTML) && /data-testid="do-late"/.test(boxes.do_main.innerHTML) && /ITEM NOTE/.test(boxes.do_main.innerHTML), '1: the card and the late figure have their places already');

  const painted = boxes.do_main.innerHTML;
  timers[0]();
  assert.ok(/taking long/.test(boxes.do_top.innerHTML) && /do-first-retry/.test(boxes.do_top.innerHTML), '3: a long wait is said, with Try again');
  riskReply.no(Object.assign(new Error('made up'), { status: 500 }));
  await settle();
  assert.ok(/could not be read/.test(boxes.do_top.innerHTML) && /do-first-retry/.test(boxes.do_top.innerHTML), '3: a failed read is said, with Try again');
  assert.strictEqual(boxes.do_main.innerHTML, painted, '3: the page under it is not drawn again');
  page.doRiskLoad();
  riskReply.yes(risk({}, { amount_minor: 900 }, {}));
  await settle();
  assert.ok(/M900 is late/.test(boxes.do_top.innerHTML) && /M900/.test(boxes.do_late.innerHTML), '3: Try again reads it and fills both places');

  const before = riskAsks();
  page.doPick('mtd');
  await settle();
  assert.strictEqual(riskAsks(), before, '4: another period, no second risk read');
  assert.ok(/M900 is late/.test(boxes.do_main.innerHTML), '4: the card read once stays on the page');

  mayRead = false;
  const sofar = riskAsks();
  page.doView({ innerHTML: '' });
  await settle();
  assert.strictEqual(riskAsks(), sofar, '2: a seat that may not read it: no request');
  assert.ok(!/do_top|What to look at first|do-late/.test(boxes.do_main.innerHTML), '2: no card, no late row, no refusal');

  global.setTimeout = realTimeout;
  console.log('books-doing: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
