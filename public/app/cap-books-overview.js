/* app/cap-books-overview.js — CB ACCOUNTS › HOW WE ARE DOING: the owner's overview, one read, painted (REP-26, REQ-MIS-SHOWCASE 14, critic c26fe54e).
 * CARD 26-reporting-mis-and-bi/mis
 *
 * ⭐ ONE CALCULATION: every figure, change and sentence piece is the server's — GET /api/books/overview (lib/books-mis): sales (SOLD, tax in) · income, expenses, profit (the P&L, tax out) · to collect, to pay (Dues) · cash ahead (the Cash view, 30 days).
 *   This page formats (money bkMoney → CBLocale in the shop's currency; a percent bkChangePct, basis points) and draws (CBDraw). It adds, rounds and compares NOTHING.
 * ⭐ ABSENT IS NOT DRAWN: a figure the server did not send (no sales yet, no last year, a seat without costs) has no tile; the page never prints a 0 for an unknown figure, and never says "not available".
 * ⭐ "SO FAR": a running period says so in its own words; the comparison is the same dates last year (a week: the same weekdays of the same week).
 * ⭐ THE PICTURES are the MIS components, one per kind (app/mis-charts.js adapters → CBDraw): sales by month against last year (bars + line) · this week by weekday against the same week last year · profit by month · owed to you / you owe by age (hbars) · cash for 30 days (cashLine). Profit per item stays out (REP-29) and the screen says so.
 * ⭐ NEVER COLOUR ALONE: bars solid, the running month hatched (CBDraw), a table under each picture, a change is a signed percent.
 * Host globals (accounts.html): MC (app/mis-charts.js) · api · EP · esc · tx · txf · bkMoney · bkChangePct · bkDate · CBDraw · CBLocale.
 * OWNS      OVERVIEW (this view's state) and the How we are doing view (ovView · ovLoad · ovPaint)
 * CALLED BY public/accounts.html (BK.views.overview)
 * FLOW      #overview → ovView() → ovLoad() → GET /api/books/overview?period= → ovPaint(): headline · tiles · two pictures with their tables
 * Flow step: R2R · reports (docs/process/flows.json).
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksOverview: { m: 'GET', p: '/api/books/overview', ok: 'y' } /* owner · adviser · auditor: how the business is doing, one read (the seat decides the keys) */ });

var OVERVIEW = { period: 'ytd', answer: null, state: 'loading', gen: 0, timer: null, trend: null, cmp: ovCmpRead() };
/* REP-74: the sales picture follows the picker: [the engine's period, how many buckets to show, the title]. The series is the till summary's (rollup.series) — the same read as Reports › Trend; this page adds and compares nothing. */
var OV_TREND = {
  week: ['week', 12, 'Sales by week, including tax'],
  mtd: ['month', 12, 'Sales by month, including tax'],
  quarter: ['quarter', 8, 'Sales by quarter, including tax'],
  ytd: ['year', 5, 'Sales by year, including tax']
};
/* the compare switch: "Same time last year" (the engine's last_year line) | "Recent average" (greyed until the engine sends the average: ONE comparison calculation, never in a page) */
var OV_CMP = [['last_year', 'Same time last year', true], ['average', 'Recent average', false]];
/** the remembered choice (this device; the account's ui prefs have no key for it yet — listed in the PR) */
function ovCmpRead() {
  var saved = null;
  try {
    saved = localStorage.getItem('cb.ov.cmp');
  } catch (failure) {
    console.warn('overview compare: the saved choice could not be read', failure);
  }
  return saved === 'average' ? 'average' : 'last_year';
}
function ovCmpPick(value) {
  OVERVIEW.cmp = value === 'average' ? 'average' : 'last_year';
  try {
    localStorage.setItem('cb.ov.cmp', OVERVIEW.cmp);
  } catch (failure) {
    if (typeof bkQuiet === 'function') bkQuiet('ov-cmp-save', failure);
  }
  ovPaint();
}
/** the bucket read for the chosen period (one trip, after the overview paints); a refusal leaves the month picture the overview carries */
async function ovTrendLoad(period, generation) {
  var want = OV_TREND[period];
  if (!want || typeof EP === 'undefined' || !EP.tillTrend) return;
  var answer = await api('tillTrend', { query: { compare: '1', period: want[0] } }).catch(function (error) {
    console.warn('overview sales series: not read, the months stay', error); toast(cbRefusalSaid(error, tx('Could not be read')));
    return null;
  });
  if (generation !== OVERVIEW.gen || period !== OVERVIEW.period) return;
  OVERVIEW.trend = answer && answer.slots ? { period: period, answer: answer } : null;
  if (document.getElementById('ov_main') && OVERVIEW.state === 'ready') ovPaint();
}
var OV_PERIODS = [
  ['week', 'This week so far'],
  ['mtd', 'This month so far'],
  ['quarter', 'This quarter so far'],
  ['ytd', CB_SAID.ytd]
];
/* UX-137: each control and picture wears its code (register BKS026-..., one row each in the docs SCREENS.json); a tile names its own */
var OV_CODES = { retry: 'BKS026-B01', sales: 'BKS026-B02', income: 'BKS026-B03', profit: 'BKS026-B04', collect: 'BKS026-B05', pay: 'BKS026-B06', cash: 'BKS026-B07', figSales: 'BKS026-B08', figProfit: 'BKS026-B09', head: 'BKS026-P01', picSales: 'BKS026-P02', picProfit: 'BKS026-P03', pick: 'BKS026-S01', gst: 'BKS026-B06' };
var OV_SAME = { week: 'the same weekdays last year', mtd: 'the same dates last year', quarter: 'the same dates last year', ytd: 'the same dates last year' };

/** G1: a shop that said "not registered" has no tax in its figures, so a label drops ", tax in" / ", tax out"; unknown shows the words (CBTaxReg.showsTaxWords) */
function ovTaxFree(text) {
  return CBTaxReg.showsTaxWords(OVERVIEW.reg) ? text : text.replace(/, (tax (in|out)|including tax)$/, '');
}
function ovView(body) {
  body.innerHTML = '<div data-testid="ov" class="ov"><div id="ov_bar"></div><div id="ov_main"></div></div>';
  ovLoad();
}
/** one read; a newer read wins; a failure is a sentence and a button, never a half page */
async function ovLoad() {
  var generation = ++OVERVIEW.gen;
  OVERVIEW.state = 'loading';
  OVERVIEW.trend = null;
  ovPaint();
  try {
    var registration = CBTaxReg.read(); /* G1: one shared read, asked beside the overview */
    var answer = await api('booksOverview', { query: { period: OVERVIEW.period } });
    OVERVIEW.reg = await registration;
    if (generation !== OVERVIEW.gen) return;
    OVERVIEW.answer = answer || null;
    OVERVIEW.state = 'ready';
    ovTrendLoad(OVERVIEW.period, generation);
  } catch (error) {
    if (generation !== OVERVIEW.gen) return;
    if (typeof cblog === 'function') cblog('error', 'overview: ' + ((error && error.message) || error));
    OVERVIEW.state = 'error';
    OVERVIEW.error = error;
  }
  ovPaint();
}
function ovPick(period) {
  OVERVIEW.period = period;
  ovLoad();
}
function ovMoney(minor) {
  return bkMoney(minor, OVERVIEW.answer && OVERVIEW.answer.currency);
}
function ovSelect() {
  return (
    '<select class="inp" id="ov_pick" data-cbsid="' + OV_CODES.pick + '" data-testid="ov-pick" aria-label="' + esc(tx('Which period')) + '" onchange="ovPick(this.value)">' +
    OV_PERIODS.map(function (item) {
      return '<option value="' + item[0] + '"' + (item[0] === OVERVIEW.period ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>';
    }).join('') +
    '</select>'
  );
}
/** the compare switch beside the picker: a choice not ready is greyed WITH its sentence */
function ovCmpSelect() {
  return (
    '<select class="inp" id="ov_cmp" data-cbsid="BKS026-S02" data-testid="ov-cmp" aria-label="' + esc(tx('Compare with')) + '" onchange="ovCmpPick(this.value)">' +
    OV_CMP.map(function (item) {
      return '<option value="' + item[0] + '"' + (item[0] === OVERVIEW.cmp ? ' selected' : '') + (item[2] ? '' : ' disabled title="' + esc(tx('Needs the average from the server, not shown yet')) + '"') + '>' + esc(tx(item[1])) + '</option>';
    }).join('') +
    '</select>'
  );
}
/** the sales card for the picked period: the engine's buckets (newest ones, the running one hatched, an empty one a tick), else the overview's own months */
function ovSalesByPeriod(deps) {
  var want = OV_TREND[OVERVIEW.period],
    trend = OVERVIEW.trend;
  if (!want || !trend || trend.period !== OVERVIEW.period) return null;
  var slots = trend.answer.slots.slice(-want[1]),
    points = MC.salesPoints(slots, want[0], deps);
  if (!ovHas(points)) return null;
  var kept = ovTrim(points, slots);
  points = kept.points;
  slots = kept.rows;
  var title = ovTaxFree(want[2]);
  return ovCard('sales', 'BKS026-P02', ovMessageTitle(title, (OVERVIEW.answer || {}).sales, 'Sales'), ovChartSwitch('ov-sales', points, CBDraw.bars(points, { width: ovWidth(), height: ovHigh(), currency: deps.cur, id: 'ovsales', tid: 'ov-sales', aria: tx(title) }), tx(title)), tx('Solid = sales · line = same time last year · hatched = the period so far') + ovFillWords(kept.hidden), MC.salesTable(slots, want[0], deps), 'BKS026-B08');
}
/** the top line: the lead figure (income, tax out; sales for a reader without costs), what it is, and its change on last year, all carried */
function ovHeadline(a) {
  var lead = a.income && a.income.minor != null ? { words: 'Income', fig: a.income } : a.sales && a.sales.minor != null ? { words: 'Sales', fig: a.sales } : null;
  if (!lead) return '';
  var change = lead.fig.change_bp != null ? ' (' + bkChangePct(lead.fig.change_bp, true, lead.fig.prior_minor) + ' ' + esc(tx('on')) + ' ' + esc(tx(OV_SAME[a.period.word])) + ')' : '';
  return '<p data-cbsid="' + OV_CODES.head + '" data-testid="ov-headline" class="ov-head">' + esc(tx(lead.words)) + ' ' + esc(tx(OV_PERIODS.filter(function (x) { return x[0] === a.period.word; })[0][1]).toLowerCase()) + ': <b>' + esc(ovMoney(lead.fig.minor)) + '</b>' + change + '</p>';
}
/** one tile: a label, the figure, its note; a link into the page that holds the figure; absent → nothing */
function ovTile(tid, label, minor, note, href) {
  if (minor == null) return '';
  return (
    '<a class="ov-tile" href="' + href + '" data-cbsid="' + OV_CODES[tid] + '" data-testid="ov-' + tid + '"><span class="ov-l">' + esc(tx(label)) + '</span><span class="ov-v">' + esc(ovMoney(minor)) + '</span>' +
    (note ? '<span class="ov-n">' + note + '</span>' : '') + '</a>'
  );
}
function ovChange(fig) {
  return fig && fig.change_bp != null ? bkChangePct(fig.change_bp, true, fig.prior_minor) + ' ' + esc(tx('on last year')) : '';
}
/** the cash tile is a wide words tile only when the server sent words and no series for a chart */
function ovCashWide(cash) {
  return !!(cash && cash.words && !(cash.series && cash.series.length));
}
/** FW4-09: the Sold label of a period, from the day the books begin when that is later (the api's sales.begins; null = the period's own start): ONE reader for every books screen that says "Sold this year so far · from – to" */
function bkSoldLabelFrom(period, booksBegin) {
  return bkSoldLabel(period && period.from ? Object.assign({}, period, { from: bkPeriodFrom(period.from, booksBegin) }) : period);
}
/** PF-2: a period across the financial-year start says so beside income and profit (the sum of two years); partial = the books began inside it (the sales tile's own word) */
function ovSplitNote(answer) {
  var split = answer.year_split;
  if (!split) return '';
  return esc(tx(split.partial ? 'books began part-way' : 'includes the year start'));
}
/** the non-empty notes of a tile, joined */
function ovNote() {
  return Array.prototype.filter.call(arguments, Boolean).join(' · ');
}
/** "Customers owe you" is what they owe, money paid ahead said apart (one name, one figure, FIN-250): the api's owed_minor, never worked out here. An older api sends none: its figure stands */
function ovStanding(total) {
  const apart = total && typeof total.owed_minor === 'number';
  return { minor: apart ? total.owed_minor : total && total.minor, ahead: apart ? total.paid_ahead_minor : 0 };
}
/** the paid-ahead words beside it, the Dues page's own sentences; nothing where nothing is paid ahead */
function ovAheadNote(total, supplier) {
  const ahead = ovStanding(total).ahead;
  const words = supplier ? 'Paid ahead to a supplier: {amount}, not taken off here.' : 'Paid ahead by a customer: {amount}, not taken off here.';
  return ahead > 0 ? esc(txf(words, { amount: ovMoney(ahead) })) : '';
}
/** drift 8: To pay counts the bills held in dispute (the Payables page does not); the server's held line (one reader) is said under the figure so the two screens reconcile */
function ovHeldNote(toPay) {
  return toPay && Number(toPay.held_minor) > 0 ? esc(cbHeldNote(ovMoney(Number(toPay.held_minor)))) : '';
}
/** W-RH1-P1-10: nothing owed and the return's own signed 1A − 1B (the api's net_minor) below zero = a REFUND: the amount as the BAS screen shows it (only its sign dropped), else null */
function ovRefundMinor(taxLine) {
  return taxLine.payable_minor === 0 && typeof taxLine.net_minor === 'number' && taxLine.net_minor < 0 ? Math.abs(taxLine.net_minor) : null; /* sum-ok: the sign test and the dropped sign of the api's own net_minor, no sum */
}
/** a BAS: the return's own GST beside its total, named by the pack's own label; the SIGNED 1A − 1B when the api sends it (a refund is negative), else its gst_minor */
function ovTaxLineNote(taxLine) {
  var shown = typeof taxLine.net_minor === 'number' ? taxLine.net_minor : taxLine.gst_minor;
  var note = typeof shown === 'number' ? esc((taxLine.gst_label ? tx(taxLine.gst_label) + ' ' : '') + ovMoney(shown)) : '';
  return [note, taxLine.waiting_words ? esc(taxLine.waiting_words) : ''].filter(Boolean).join(' · ');
}
/** basowed-1224: the books owe tax from BEFORE the period the line holds (the api's earlier.payable_minor above zero) and the api sent the total they owe in all */
function ovOwesEarlier(taxLine) {
  return typeof taxLine.owed_total_minor === 'number' && !!taxLine.earlier && Number(taxLine.earlier.payable_minor) > 0; /* sum-ok: a presence test of the api's own figure */
}
/** one named part of the tax owed: "FY27 Q1 A$2,330.00 due 28 Oct 26 · overdue" (the api's label, figure and due day; nothing is worked out) */
function ovOwedPart(label, minor, dueDate, overdue) {
  var due = dueDate ? ' ' + tx('due') + ' ' + shopDay(dueDate, 'short') : ''; /* the house day, with its year */
  return esc((label ? label + ' ' : '') + ovMoney(minor) + due + (overdue ? ' · ' + tx('overdue') : ''));
}
/** the parts the total is made of, oldest first: each earlier return the api names, what no return holds, then the period the line holds; every figure is the api's */
function ovOwedParts(taxLine) {
  var earlier = taxLine.earlier,
    named = earlier.returns || [],
    parts = named.map(function (item) { return ovOwedPart(item.label, item.payable_minor, item.due_date, item.overdue); }),
    rest = named.length ? Number(earlier.other_minor) : Number(earlier.payable_minor);
  if (rest > 0) parts.push(ovOwedPart(tx('On no return'), rest, null, false)); /* sum-ok: a presence test of the api's own figure */
  if (Number(taxLine.payable_minor) > 0) parts.push(ovOwedPart(taxLine.period_label || tx('This period'), taxLine.payable_minor, taxLine.due_date, false)); /* sum-ok: a presence test */
  return parts.join('<br>');
}
/** the tax tile's label; cap-books-findings.js names the quarter on it when its part is on */
function ovTaxLabel(word, refund, taxLine) {
  var plain = refund == null ? word : 'Refund due';
  return typeof ovFindTaxLabel === 'function' ? ovFindTaxLabel(plain, taxLine) : plain;
}
/** the headline tiles (sales · income · profit · to collect · to pay · cash): a figure the server did not send has no tile */
function ovTiles(answer) {
  /* W6-31: the tax owed is the return's OWN figure, carried by the api (cash.gst, from the cash view's one return reader); this page adds and works out nothing. The word is the pack's (GST · BAS · VAT), the date the return's due date; nothing when the api sent none */
  var gstTile = function (cash) {
    var taxLine = cash && cash.gst;
    if (!taxLine || typeof taxLine.payable_minor !== 'number') return '';
    var word = tx(taxLine.short || 'Tax') + ' ' + tx('owed'),
      note = taxLine.due_date ? esc(tx('return due') + ' ' + CBLocale.date(Date.parse(taxLine.due_date + 'T00:00:00Z'), { day: 'numeric', month: 'short' })) : taxLine.why ? esc(taxLine.why) : '',
      refund = ovRefundMinor(taxLine);
    if (ovOwesEarlier(taxLine)) return ovTile('gst', word, taxLine.owed_total_minor, ovOwedParts(taxLine), '#gstclose'); /* basowed-1224: a return of an earlier period is still owed (closed is not paid): the ledger's own total, each part named */
    return ovTile('gst', ovTaxLabel(word, refund, taxLine), refund == null ? taxLine.payable_minor : refund, ovNote(note, ovTaxLineNote(taxLine)), '#gstclose');
  };
  var salesFig = answer.sales || {},
    cash = answer.cash;
  var tiles = [
    ovTile('sales', bkSoldLabelFrom(answer.period, salesFig.begins), salesFig.minor, ovNote(CBTaxReg.showsTaxWords(OVERVIEW.reg) ? esc(MC.basisWords('sold', ovDeps())) : '', ovChange(salesFig), salesFig.partial ? esc(tx('books began part-way')) : ''), '#daybook'),
    answer.income ? ovTile('income', CBTaxReg.showsTaxWords(OVERVIEW.reg) ? MC.withBasis('Income', 'income', ovDeps()) : tx('Income'), answer.income.minor, ovNote(ovChange(answer.income), ovSplitNote(answer)), '#pl') : '',
    answer.profit ? ovTile('profit', 'Profit', answer.profit.minor, ovNote(ovChange(answer.profit), ovSplitNote(answer)), '#pl') : '',
    answer.to_collect ? ovTile('collect', 'To collect', ovStanding(answer.to_collect).minor, ovAheadNote(answer.to_collect), '#dues') : '',
    answer.to_pay ? ovTile('pay', 'To pay', ovStanding(answer.to_pay).minor, [ovAheadNote(answer.to_pay, true), ovHeldNote(answer.to_pay)].filter(Boolean).join(' · '), '#dues') : '',
    gstTile(cash)
  ];
  if (ovCashWide(cash)) tiles.push('<a class="ov-tile ov-wide" href="/finance.html#/cash" data-cbsid="' + OV_CODES.cash + '" data-testid="ov-cash"><span class="ov-l">' + esc(tx('Cash ahead, 30 days')) + '</span><span class="ov-n">' + esc(MC.cashNote(cash, answer.as_at, ovDeps())) + '</span></a>');
  return '<div class="ov-tiles">' + tiles.join('') + '</div>';
}
/** the words deps the adapters (app/mis-charts.js) take: the one text, money and date makers of this page */
function ovDeps() {
  return { tx: tx, money: bkMoney, date: CBLocale.date, cur: OVERVIEW.answer && OVERVIEW.answer.currency };
}
/** three cards a row on a wide window (the whole page then fits 1366 x 768 without a page scroll), two on a tablet, one on a phone */
function ovCols() {
  return window.innerWidth >= 1200 ? 3 : window.innerWidth > 900 ? 2 : 1;
}
/** the chart's height: shorter when three cards share a row, so two rows of cards + the tiles end at the screen */
function ovHigh() {
  if (OVERVIEW.size) return OVERVIEW.size.high; /* a page that lays the pictures out itself says their size (place-doing) */
  return ovCols() === 3 ? 84 : 140;
}
/** a card's chart width, so it is drawn at the size it shows (no scaling surprise at 390): half the page on a wide screen, all of it on a narrow one */
function ovWidth() {
  if (OVERVIEW.size) return OVERVIEW.size.width;
  var box = document.getElementById('ov_main');
  return Math.max(220, Math.floor(((box && box.clientWidth) || 640) / ovCols()) - 28);
}
/** the table under a chart (a table under every chart): head + rows from the adapter, behind "Show the figures" */
function ovTable(table, code, tid) {
  if (!table || !table.rows.length) return '';
  return (
    '<details><summary data-cbsid="' + code + '" data-testid="ov-pic-' + tid + '-figures">' + esc(tx('Show the figures')) + '</summary><table class="bk-st"><thead><tr>' +
    table.head.map(function (cell, i) { return '<th scope="col"' + (i ? ' class="num"' : '') + '>' + esc(cell) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    table.rows.map(function (row) { return '<tr>' + row.map(function (cell, i) { return '<td' + (i ? ' class="num"' : '') + '>' + esc(cell) + '</td>'; }).join('') + '</tr>'; }).join('') +
    '</tbody></table></details>'
  );
}
/** one picture card: title, the chart (the adapter's points through the ONE CBDraw component of its kind), its legend line and its table; nothing to draw → no card, never an empty frame */
function ovCard(tid, code, title, svg, legend, table, tableCode) {
  if (!svg) return '';
  return (
    '<section class="ov-pic" data-testid="ov-pic-' + tid + '" data-cbsid="' + code + '"><h3>' + esc(tx(title)) + '</h3>' + svg +
    (legend ? '<p class="ov-n" data-testid="ov-pic-' + tid + '-legend">' + esc(legend) + '</p>' : '') + ovTable(table, tableCode, tid) + '</section>'
  );
}
/* ═══ Journey 07 (W6-30/34): Chart ▾ on the sales and profit pictures — the existing bars with last year (the default) · Line · Columns · Bars · Table, ONE shared drawer (CBDraw.series); the choice is remembered ═══ */
const OV_VIEWS = [['withlast', 'Columns with last year'], ['line', 'Line'], ['columns', 'Columns'], ['bars', 'Bars'], ['table', 'Table']];
const OV_CASH_VIEWS = OV_VIEWS.slice(1); /* ACC-499: the cash picture has no last year: its own drawing is the Line, then the shared Columns · Bars · Table */
const OV_VIEW_KEY = 'cb.ov.chartView';
const OV_CHARTS = {};
/** the picture's body for the chosen view: the card's own bars (with last year), or the shared drawer's svg, or nothing (Table: the figures sit in the card's table under it) */
function ovChartBody(chart, view) {
  if (view === chart.base) return chart.bars;
  if (view === 'table') return '';
  return CBDraw.series(view, chart.points.map(function (point) { return Object.assign({ reason: null }, point); }), Object.assign({ fmt: ovMoney, currency: OVERVIEW.answer && OVERVIEW.answer.currency, tid: chart.tid + '-' + view, aria: chart.aria, view: view }, chart.size, chart.looks));
}
/** P-10: a picture's title says its MESSAGE ("Sales up 12.5% on the same dates last year"), from the api's own change (change_bp, carried); no change carried = the plain title. Nothing is worked out here but the word up / down / level */
function ovMessageTitle(plain, fig, noun) {
  var same = OV_SAME[((OVERVIEW.answer || {}).period || {}).word];
  if (!fig || fig.change_bp == null || !same) return plain;
  var bp = Number(fig.change_bp);
  if (bp === 0) return tx(noun) + ' ' + tx('level with') + ' ' + tx(same);
  var said = CBUiMoney.changePercent(Math.abs(bp), false, fig.prior_minor);
  return said ? tx(noun) + ' ' + tx(bp > 0 ? 'up' : 'down') + ' ' + said + ' ' + tx('on') + ' ' + tx(same) : plain;
}
/** the remembered view, or the default when none or one this page no longer offers */
function ovChartView(views, base) {
  var view = CBDraw.remembered ? CBDraw.remembered(OV_VIEW_KEY, base) : base;
  return views.some(function (item) { return item[0] === view; }) ? view : base;
}
/** the views a picture offers: the cash one has no last year; one drawn with the shared figures-on-bars looks starts on its Columns */
function ovViewsFor(cash, looks, noPast) {
  if (looks) return [OV_VIEWS[2], OV_VIEWS[1], OV_VIEWS[3], OV_VIEWS[4]];
  if (cash) return OV_CASH_VIEWS;
  return noPast ? [['withlast', 'Columns'], OV_VIEWS[1], OV_VIEWS[3], OV_VIEWS[4]] : OV_VIEWS; /* no last year to show: its first view is plain Columns, and "with last year" is not said */
}
/** the first view's drawing: the card's own bars, or with looks the shared drawer's columns from the 0 line */
function ovFirstBody(chart) {
  return chart.looks ? ovChartBody(Object.assign({}, chart, { base: '' }), chart.base) : chart.bars;
}
/** the Chart ▾ dropdown over a picture: html for the card, the points kept for the change handler */
function ovChartSwitch(tid, points, barsHtml, aria, cash, looks) {
  if (!barsHtml) return '';
  var views = ovViewsFor(cash, looks, OVERVIEW.size && !points.some(function (point) { return point.line !== null && point.line !== undefined; })), base = views[0][0], view = ovChartView(views, base);
  OV_CHARTS[tid] = { points: points, bars: barsHtml, tid: tid, aria: aria, base: base, looks: looks, size: OVERVIEW.size && { width: OVERVIEW.size.width, height: OVERVIEW.size.high } };
  OV_CHARTS[tid].bars = ovFirstBody(OV_CHARTS[tid]);
  return '<div data-ov-chart="' + tid + '"><label class="ov-views"><select class="inp" data-cbsid="CMP041-S01" data-testid="ov-chart-type" aria-label="' + esc(tx('Chart type')) + '">' +
    views.map(function (item) { return '<option value="' + item[0] + '"' + (item[0] === view ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>'; }).join('') +
    '</select></label><div data-ov-body>' + ovChartBody(OV_CHARTS[tid], view) + '</div></div>';
}
/** the one change listener on the pictures' area, put once (the area stays; its pictures are painted again) */
function ovChartWire(main) {
  if (main.getAttribute('data-ov-chart-on')) return;
  main.setAttribute('data-ov-chart-on', '1');
  main.addEventListener('change', ovChartChange);
}
/** one listener for every picture's dropdown: the picked view is remembered and redrawn in place */
function ovChartChange(event) {
  var select = event.target,
    host = select && select.closest ? select.closest('[data-ov-chart]') : null;
  if (!host || !select.matches('[data-testid=ov-chart-type]')) return;
  var chart = OV_CHARTS[host.getAttribute('data-ov-chart')];
  if (!chart) return;
  if (CBDraw.remember) CBDraw.remember(OV_VIEW_KEY, select.value);
  host.querySelector('[data-ov-body]').innerHTML = ovChartBody(chart, select.value);
}
/** ACC-499: only what has figures is drawn: the points (and the rows under them) between the first and last month with data, and how many months were left out (the shared CBDraw.dataSpan) */
function ovTrim(points, rows) {
  var span = CBDraw.dataSpan ? CBDraw.dataSpan(points) : null;
  if (!span || (span.from === 0 && span.to === points.length - 1)) return { points: points, rows: rows, hidden: 0 };
  return { points: points.slice(span.from, span.to + 1), rows: rows.slice(span.from, span.to + 1), hidden: points.length - (span.to - span.from + 1) };
}
/** the one plain sentence that says what fills the months not drawn; '' when none were left out */
function ovFillWords(hidden) {
  return hidden ? ' · ' + tx('Only months with figures are drawn; the others fill in as each month closes.') : '';
}
function ovHas(points) {
  return points.some(function (point) { return point.value !== null && point.value !== undefined; });
}
/** sales by month against the same month last year (bars + the dashed line), and sales by weekday: this ISO week against the same week last year */
function ovSalesCards(answer) {
  var deps = ovDeps(),
    monthRows = MC.monthPoints(answer.bars, deps),
    kept = ovTrim(monthRows, answer.bars || []),
    months = kept.points,
    days = MC.weekdayPoints(answer.weekdays, deps);
  return (
    (ovSalesByPeriod(deps) || ovCard('sales', 'BKS026-P02', ovTaxFree('Sales by month, including tax'), ovHas(months) ? ovChartSwitch('ov-sales', months, CBDraw.bars(months, { width: ovWidth(), height: ovHigh(), currency: deps.cur, id: 'ovsales', tid: 'ov-sales', aria: tx(ovTaxFree('Sales by month, including tax')) }), tx(ovTaxFree('Sales by month, including tax'))) : '', tx('Solid = sales · line = same time last year · hatched = the month so far') + ovFillWords(kept.hidden), MC.monthTable(kept.rows, 'sold_minor', deps, true), 'BKS026-B08')) +
    ovCard('weekday', 'BKS026-P04', 'This week by weekday', ovHas(days) ? ovChartSwitch('ov-weekday', days, CBDraw.bars(days, { width: ovWidth(), height: ovHigh(), currency: deps.cur, id: 'ovweek', tid: 'ov-weekday', aria: tx('Sales by weekday this week') }), tx('Sales by weekday this week')) : '', tx('Solid = this week · line = the same weekday last year'), MC.weekdayTable(answer.weekdays, deps), 'BKS026-B10')
  );
}
/** the profit picture: its title and spoken name say Loss when every month is a loss, and the sentence against last year stays under it */
function ovProfitCard(answer) {
  if (!answer.profit_by_month) return '';
  var deps = ovDeps(),
    all = MC.profitPoints(answer.profit_by_month, deps),
    kept = ovTrim(all, answer.profit_by_month),
    points = kept.points,
    looks = typeof ovFindProfit === 'function' ? ovFindProfit(points, answer.currency, ovWidth()) : null,
    allLoss = !!looks && looks.side === 'loss'; /* months all at a loss: said once in the title, as the P&L says it, and no word under each month */
  var name = allLoss ? 'Loss by month' : 'Profit by month',
    said = allLoss ? ovMessageTitle('', answer.profit, 'Profit') : ''; /* all losses: the title says Loss, and the sentence against last year stays, under the picture */
  return ovCard('profit', 'BKS026-P03', allLoss ? name : ovMessageTitle('Profit by month', answer.profit, 'Profit'), ovHas(points) ? ovChartSwitch('ov-profit', points, CBDraw.bars(points, { width: ovWidth(), height: ovHigh(), currency: deps.cur, id: 'ovprofit', tid: 'ov-profit', aria: tx(name) }), tx(name), false, looks) : '', (said ? said + ' · ' : '') + tx('Hatched = the month so far') + ovFillWords(kept.hidden), MC.monthTable(kept.rows, 'profit_minor', deps, false), 'BKS026-B09');
}
/** what customers owe and what we owe, each by age (hbars); a side the server did not send has no card */
function ovDuesCard(a, side) {
  var deps = ovDeps(),
    out = MC.duesRows(a, side, deps),
    key = side === 'customer' ? 'owed' : 'owe',
    title = side === 'customer' ? 'Owed to you, by age' : 'You owe, by age';
  if (!out.rows.some(function (row) { return row.value > 0; })) return '';
  var svg = CBDraw.hbars(out.rows, { width: ovWidth(), id: 'ov' + key, tid: 'ov-' + key + '-hb', title: tx(title), desc: out.rows.map(function (r) { return r.title; }).join(', ') });
  return ovCard(key, side === 'customer' ? 'BKS026-P05' : 'BKS026-P06', title, svg, tx('Hatched') + ' = ' + tx(CB_SAID.overdue), out.table, side === 'customer' ? 'BKS026-B11' : 'BKS026-B12');
}
/** cash for the next 30 days (the cash view's own series, lowest day and words) */
function ovCashCard(a) {
  if (!a.cash || !a.cash.series || !a.cash.series.length) return '';
  var deps = ovDeps(),
    out = MC.cashPoints(a.cash, deps);
  var flat = out.points.length > 1 && out.points.every(function (point) { return point.value === out.points[0].value; }), /* the same figure on every day: nothing falls due in or out */
    svg = flat
      ? '<p class="ov-n" data-testid="ov-cash-flat">' + esc(txf('Nothing is expected in or out in the next 30 days, so your cash stays at {amount}.', { amount: out.startWords })) + '</p>'
      : ovChartSwitch('ov-cash', out.points, CBDraw.cashLine(out.points, { width: ovWidth(), height: 140 /* the cash line keeps the phone card's height at every width: 84px left it 34px of drawing */, currency: deps.cur, id: 'ovcash', tid: 'ov-cashline-svg', title: tx('Cash for the next 30 days'), desc: MC.cashWords(a.cash, deps), startWords: out.startWords, endWords: out.endWords, lowestAt: out.lowestAt, lowestWords: out.lowestWords }), tx('Cash for the next 30 days'), true);
  return ovCard('cashline', 'BKS026-P07', 'Cash, next 30 days', svg, MC.cashNote(a.cash, a.as_at, deps), out.table, 'BKS026-B13'); /* G3 NW-16 + INT-03: the day it is read at and the card money on the way that the forecast leaves out */
}
/** profit PER ITEM is not drawn: it needs what each item cost (REP-29); the screen says so, never an empty chart */
function ovItemNote() {
  return '<p class="ov-n" data-testid="ov-item-note" data-cbsid="BKS026-P08">' + esc(tx('Profit per item needs the cost of each item, so it is not shown yet.')) + '</p>';
}
function ovPictures(a) {
  return '<div class="ov-pics">' + ovSalesCards(a) + ovProfitCard(a) + ovDuesCard(a, 'customer') + ovDuesCard(a, 'supplier') + ovCashCard(a) + '</div>' + ovItemNote();
}
function ovCss() {
  return [
    '<style>.ov{padding:0 12px 12px}.ov-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}.ov-head{margin:4px 0 8px;font:600 var(--fs-3,17px) var(--sans,sans-serif);color:var(--ink,#2a2418)}',
    '.ov-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px}.ov-tile{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:1px solid var(--line-3,#d8ccb0);border-radius:8px;background:var(--card,#fffdf8);color:var(--ink,#2a2418);text-decoration:none}',
    '.ov-l{font-size:var(--fs-1,12px);color:var(--muted,#6f6450)}.ov-v{font:700 var(--fs-3,17px) var(--sans,sans-serif)}.ov-n{font-size:var(--fs-1,12px);color:var(--muted,#6f6450)}.ov-wide{grid-column:1/-1}',
    '.ov-pic{position:relative}.ov-views{position:absolute;top:6px;right:10px}.ov-views .inp{width:auto;min-width:0;padding:2px 6px;font-size:var(--fs-1,12px)}.ov-pic:has(.ov-views)>h3{padding-right:190px}@media(max-width:600px){.ov-views{position:static;display:block;text-align:right}.ov-pic:has(.ov-views)>h3{padding-right:0}}' +
    '.ov-pics{display:grid;grid-template-columns:1fr;gap:10px}@media(min-width:901px){.ov-pics{grid-template-columns:1fr 1fr}}@media(min-width:1200px){.ov-pics{grid-template-columns:repeat(3,minmax(0,1fr))}}.ov-pic{border:1px solid var(--line-3,#d8ccb0);border-radius:8px;padding:6px 10px;background:var(--card,#fffdf8);min-width:0;overflow:hidden}.ov-pic h3{margin:0 0 2px;font-size:var(--fs-2,14px)}.ov-pic details{font-size:var(--fs-1,12px)}.ov .bk-st .num{text-align:right}.ov-pic .bk-st{width:100%;border-collapse:collapse}.ov-pic .bk-st th{text-align:start;color:var(--muted,#6f6450);font-weight:500}</style>'
  ].join('');
}
/** paint the bar and the main area for the state the view is in: loading · error with a retry · the answer (headline, tiles, pictures) */
function ovPaint() { /* unsaved-exempt: the two pickers (period, compare with) only re-read the figures shown; nothing typed or chosen is work to save */
  var bar = document.getElementById('ov_bar'),
    main = document.getElementById('ov_main');
  if (!bar || !main) return;
  bar.innerHTML = ovCss() + '<div class="ov-bar">' + ovSelect() + ovCmpSelect() + (OVERVIEW.state === 'ready' && OVERVIEW.answer && OVERVIEW.answer.books_through ? '<span style="color:var(--grey);font-size:var(--fs-1)" data-testid="ov-through">' + esc(txf('Books in to {date}', { date: bkDate(OVERVIEW.answer.books_through) })) + '</span>' : '') + '</div>';
  if (OVERVIEW.state === 'loading') main.innerHTML = '<p class="hint">' + esc(tx('Loading…')) + '</p>';
  else if (OVERVIEW.state !== 'ready' || !OVERVIEW.answer) main.innerHTML = '<div data-testid="ov-error">' + scrErr(OVERVIEW.error, tx('the overview'), '', 'cap-books-overview') + ' <button class="btn" type="button" data-cbsid="' + OV_CODES.retry + '" data-testid="ov-retry" onclick="ovLoad()">' + esc(tx('Try again')) + '</button></div>';
  else {
    var answer = OVERVIEW.answer;
    main.innerHTML = ovHeadline(answer) + ovTiles(answer) + ovPictures(answer);
    ovChartWire(main);
    if (typeof ovFindingsPaint === 'function') ovFindingsPaint(main); /* what stands out, first on the page (cap-books-findings.js, bookForm findings) */
  }
}
/* the charts are drawn to the window's width, so a resize draws them again: here, or by the page that draws these cards elsewhere (it leaves its painter in OVERVIEW.redraw) */
window.addEventListener('resize', function () {
  clearTimeout(OVERVIEW.timer);
  OVERVIEW.timer = setTimeout(function () {
    if (document.getElementById('ov_main')) { if (OVERVIEW.state === 'ready') ovPaint(); }
    else if (OVERVIEW.redraw) OVERVIEW.redraw(); /* a page that draws these figures elsewhere leaves its painter here (place-doing) */
  }, 150);
});
