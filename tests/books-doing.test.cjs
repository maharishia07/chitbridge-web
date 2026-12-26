'use strict';
/**
 * books-doing.test.cjs - How we are doing (the new page, app/place-doing.js) says what the overview read answered and no more: did we earn, and is it more than before.
 * What can go wrong is Risk & Compliance's: it is in the menu, the page has no line for it and never asks for the risk read. No browser, made-up figures.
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

/* Athi, 27 Dec: "income this year to date and what can go wrong lines , is it really required ? because income before tax is already there in the table, and risk & comliance threr in the menu ?" Both lines are out: the page starts at its table, even where today's page's headline maker is loaded */
global.ovHeadline = (a) => 'HEADLINE ' + a.period.word + ';';
assert.ok(!/HEADLINE/.test(doHtml(answer())) && doHtml(answer()).indexOf('<section class="do-card"><table data-testid="do-table"') === 0, 'no sentence above the table: the income line says it');
delete global.ovHeadline;

let html = doHtml(answer({ may_read_risk: true }));
assert.ok(!/do-risk|#risk|What can go wrong/.test(html), 'no link line to Risk & Compliance, whatever the seat may read: it is in the menu');
assert.ok(!/What to look at first|do-late|do-first/.test(html), 'what can go wrong is not listed here');
assert.ok(/data-testid="do-row-sales"/.test(html) && /most in [^<]*: M90/.test(html), 'sold is shown beside income when they differ, with its largest month');
assert.ok(/data-testid="do-row-income"[^]*?<td class="do-n do-past"><\/td>/.test(html), 'no past figure: the cell is empty, never 0');
assert.ok(/M47/.test(html), 'not due yet is the server total');

html = doHtml(answer({ sales: { minor: 100 } }));
assert.ok(!/do-row-sales/.test(html), 'sold is not repeated when it equals income');
assert.ok(/data-testid="do-row-income"[^]*?most in [^<]*: M90[^]*?do-row-cost/.test(html), 'and the best month is then said on the income line');

html = doHtml(answer({ income: undefined, expenses: undefined, profit: undefined, cash: null, cost_hidden: true }));
assert.ok(/not shown for your access/.test(html) && !/do-row-profit|do-row-cash/.test(html), 'a seat without costs: the lines are left out, with a word why');
html = doHtml(answer({ to_collect: { minor: 60 }, to_pay: { minor: 40, held_minor: 7 }, cash: { opening_minor: 55, gst: { payable_minor: 5, owed_total_minor: 12, earlier: { payable_minor: 7 } } } }));
assert.ok(/M60/.test(html) && /held M7/.test(html), 'To collect is the books total; To pay says what is held');
assert.ok(/data-testid="do-tax"[^]*?earlier part due[^]*?M12/.test(html), 'tax from an earlier return: the total with its parts');
assert.ok(!/do-tax/.test(doHtml(answer({ cash: null }))), 'a figure that was not sent has no line');
assert.ok(/up 500 on last year/.test(doHtml(answer({ profit: { minor: 70, prior_minor: 66, change_bp: 500 } }))), 'the change on last year stays beside its line');

const paidAhead = doHtml(answer({ to_collect: { minor: 55 }, side_groups: { rcv: { total_minor: 60 }, cadv: { total_minor: -5 } } }));
assert.ok(/>To collect<[^]*?M60<[^]*?Customers paid ahead[^]*?M5<[^]*?Net, what customers owe you[^]*?M55</.test(paidAhead), 'someone paid ahead: "To collect" is what is owed, as Dues says it, and the net is named net');

/* FIN-250: the Dues reader takes the server's side_net on some bases and side_groups on others; the page hands it both, so it can never fall back to the net alone under "To collect" */
const readNet = global.bkDuesNetParts;
const handed = [];
global.bkDuesNetParts = (reply) => { handed.push(reply); return null; };
doHtml(answer({ to_collect: { minor: 55 }, side_groups: { g: 1 }, side_net: { n: 1 } }));
assert.deepStrictEqual([handed[0].side_groups, handed[0].side_net], [{ g: 1 }, { n: 1 }], 'the reader is handed both heads and nets of the one answer');
global.bkDuesNetParts = readNet;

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
  assert.ok(/data-testid="do-table"/.test(boxes.do_main.innerHTML) && /ITEM NOTE/.test(boxes.do_main.innerHTML), 'the page stands from its one read');
  assert.deepStrictEqual(asked, ['booksOverview'], 'the risk read is not asked here');
  assert.deepStrictEqual(sizes[sizes.length - 1], { width: 866, high: 400 }, 'each chart: the page wide, half the window high');
  assert.strictEqual(global.OVERVIEW.size, null, 'the size is this page\'s only: today\'s page draws its own');
  assert.strictEqual(typeof global.OVERVIEW.redraw, 'function', 'the page leaves its painter for the resize redraw of the charts');
  const whole = doHtml(answer({ to_collect: { minor: 60 } }), 'LARGE-CHARTS', 'LATER-CHARTS');
  const at = (mark) => whole.indexOf(mark);
  assert.ok(at('do-table') < at('LARGE-CHARTS') && at('LARGE-CHARTS') < at('do-owed') && at('do-owed') < at('LATER-CHARTS'), 'the two large charts come before what still waits for Risk & Compliance');
  assert.ok(/<h1>How we are doing</.test(boxes.do_main.innerHTML), 'no app heading (an accountant acting for a client): the bar names the page');
  boxes.title = { textContent: 'How we are doing', getClientRects: () => [1] };
  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(!/<h1>/.test(boxes.do_main.innerHTML), 'the app\'s own heading says it: the page\'s name once');
  delete boxes.title;
  /* a read that could not be had is said in words, never an empty page or a 0 */
  global.api = () => Promise.reject(new Error('down'));
  page.doView({ innerHTML: '' });
  await settle();
  assert.ok(/data-testid="do-error">ERR/.test(boxes.do_main.innerHTML) && !/do-table/.test(boxes.do_main.innerHTML), 'could not read: the page says so and draws no figure');
  console.log('books-doing: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
