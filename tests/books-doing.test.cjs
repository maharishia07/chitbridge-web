'use strict';
/**
 * books-doing.test.cjs - How we are doing (the new page, app/place-doing.js) says what the overview read answered and no more: did we earn, and is it more than before.
 * What can go wrong is Risk & Compliance's: one line, only for a seat that may read it, and this page never asks for the risk read. No browser, made-up figures.
 * Minimums: walk and aa-contrast walked on a booked server, 26 Dec 2026, at 1138 and 390, cream and dark theme, as owner, in-house accountant and auditor, made-up shop.
 * String layer: every word of the page goes through T() / tx.
 */
const assert = require('assert');
const path = require('path');

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
Object.assign(global, {
  esc: (s) => String(s), tx: (s) => s, txf: fill, txn: (one, many, n) => fill(n === 1 ? one : many, { count: n }), bkMoney: (minor) => 'M' + minor,
  CBLocale: { date: (ms) => new Date(ms).toISOString().slice(0, 10) }, shopDay: (day) => day,
  /* today's page's own pieces, stood in for: this case reads which of them the new page puts where */
  ovNote: (...said) => said.filter(Boolean).join(' · '), ovChange: (fig) => (fig && fig.change_bp ? 'up ' + fig.change_bp + ' on last year' : ''),
  CBTaxReg: { showsTaxWords: () => true }, OVERVIEW: { reg: null }, ovSplitNote: () => '', ovTaxFree: (s) => s, ovHeldNote: (toPay) => (toPay && toPay.held_minor ? 'held M' + toPay.held_minor : ''),
  ovOwesEarlier: (t) => !!t.earlier, ovRefundMinor: () => null, ovTaxLabel: (word) => word, ovOwedParts: () => 'earlier part due', ovTaxLineNote: () => '', ovDeps: () => ({}), MC: { cashNote: () => 'cash words' },
  bkDuesNetParts: (reply, side) => (reply.side_groups && side === 'customer' ? { owed: reply.side_groups.rcv.total_minor, paid: -reply.side_groups.cadv.total_minor, net: reply.total_minor } : null)
});
const { doHtml } = require(path.join(__dirname, '../public/app/place-doing.js'));

const answer = (over) => Object.assign({
  currency: 'AUD', as_at: '2026-12-26', period: { word: 'ytd', from: '2026-07-01', to: '2026-12-26' }, sales: { minor: 110, prior: { minor: null }, partial: true },
  income: { minor: 100, prior_minor: null }, expenses: { minor: 30, prior_minor: null }, profit: { minor: 70, prior_minor: null }, to_pay: { minor: 40 },
  aged_totals: { customer: { not_due: 47 } }, bars: [{ from: '2026-07-01', to: '2026-07-31', sold_minor: 90 }, { from: '2026-08-01', to: '2026-08-31', sold_minor: 20 }],
  cash: { opening_minor: 55, gst: { payable_minor: 0, due_date: '2027-01-21' } }
}, over);

/* today's headline sentence stays, first on the page */
global.ovHeadline = (a) => 'HEADLINE ' + a.period.word + ';';
assert.ok(doHtml(answer()).indexOf('HEADLINE ytd;') === 0, 'the headline sentence is today\'s own and comes first');
delete global.ovHeadline;

let html = doHtml(answer({ may_read_risk: true }));
assert.ok(/data-testid="do-risk"><a href="#risk">/.test(html) && html.indexOf('do-risk') < html.indexOf('do-table'), 'one line to Risk & Compliance, above the table');
assert.ok(!/do-risk/.test(doHtml(answer())), 'a seat that may not read risk has no line');
assert.ok(!/What to look at first|do-late|do-first/.test(html), 'what can go wrong is not listed here');
assert.ok(/data-testid="do-row-sales"/.test(html) && /most in [^<]*: M90/.test(html), 'sold is shown beside income when they differ, with its largest month');
assert.ok(/data-testid="do-row-income"[^]*?<td class="do-n do-past"><\/td>/.test(html), 'no past figure: the cell is empty, never 0');
assert.ok(!/do-owed|do-owe|do-tax/.test(html), 'who owes whom is not listed here');

html = doHtml(answer({ sales: { minor: 100 } }));
assert.ok(!/do-row-sales/.test(html), 'sold is not repeated when it equals income');
assert.ok(/data-testid="do-row-income"[^]*?most in [^<]*: M90[^]*?do-row-cost/.test(html), 'and the best month is then said on the income line');

html = doHtml(answer({ income: undefined, expenses: undefined, profit: undefined, cash: null, cost_hidden: true }));
assert.ok(/not shown for your access/.test(html) && !/do-row-profit|do-row-cash/.test(html), 'a seat without costs: the lines are left out, with a word why');
assert.ok(/up 500 on last year/.test(doHtml(answer({ profit: { minor: 70, prior_minor: 66, change_bp: 500 } }))), 'the change on last year stays beside its line');

/* ── one read, and the charts at the page's own size ── */
const page = require(path.join(__dirname, '../public/app/place-doing.js'));
const boxes = { do_main: { innerHTML: '', clientWidth: 900, querySelector: () => ({ innerHTML: '' }) } };
const asked = [], sizes = [];
Object.assign(global, {
  window: { innerHeight: 800 }, document: { getElementById: (id) => boxes[id] || null }, ovCss: () => '', ovCmpSelect: () => '',
  ovSalesCards: () => { sizes.push(global.OVERVIEW.size); return ''; }, ovProfitCard: () => '', ovDuesCard: () => '', ovCashCard: () => '',
  ovItemNote: () => 'ITEM NOTE', ovChartWire: () => {}, ovTrendLoad: async () => {}, ovCmpPick: () => {}, scrErr: () => 'ERR', CBTaxReg: { showsTaxWords: () => true, read: async () => null },
  api: (name) => { asked.push(name); return Promise.resolve(answer({ may_read_risk: true })); }
});
const settle = () => new Promise((done) => setImmediate(done));

(async () => {
  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(/data-testid="do-table"/.test(boxes.do_main.innerHTML) && /do-risk/.test(boxes.do_main.innerHTML) && /ITEM NOTE/.test(boxes.do_main.innerHTML), 'the page stands from its one read');
  assert.deepStrictEqual(asked, ['booksOverview'], 'the risk read is not asked here');
  assert.deepStrictEqual(sizes[sizes.length - 1], { width: 866, high: 400 }, 'each chart: the page wide, half the window high');
  assert.strictEqual(global.OVERVIEW.size, null, 'the size is this page\'s only: today\'s page draws its own');
  assert.strictEqual(typeof global.OVERVIEW.redraw, 'function', 'the page leaves its painter for the resize redraw of the charts');
  const whole = doHtml(answer(), 'LARGE-CHARTS');
  const at = (mark) => whole.indexOf(mark);
  assert.ok(at('do-table') < at('LARGE-CHARTS') && !/do-stands|do-owed/.test(whole), 'the two large charts come straight after the table, nothing under them');
  /* a read that could not be had is said in words, never an empty page or a 0 */
  global.api = () => Promise.reject(new Error('down'));
  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(/data-testid="do-error">ERR/.test(boxes.do_main.innerHTML) && !/do-table/.test(boxes.do_main.innerHTML), 'could not read: the page says so and draws no figure');
  console.log('books-doing: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
