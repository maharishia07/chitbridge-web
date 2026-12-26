/* app/place-doing.js — CB ACCOUNTS › HOW WE ARE DOING, the new page (switch word "doing"): did we earn, and is it more than before? What can go wrong and what to do today is Risk & Compliance's, one line says so.
 * CARD      26-reporting-mis-and-bi/mis
 * OWNS      DOING (this page's state) · doView · doLoad · doPaint · doHtml
 * CALLED BY app/books-places.js (fetched only when the word "doing" is on; it hands its painter to CBPlaces.add): off, today's page stands and nothing here runs
 * FLOW      doView() → GET /api/books/overview?period= → doPaint(): the headline · the Risk line · the table · they owe / you owe · the charts, one under the other at the page's width
 * ⭐ NO FIGURE OF ITS OWN: every amount and date is the read's. Nothing is added or taken away here; what the read does not give is left out, with a word why where a reader would miss it.
 * ⚠️ They owe / you owe, the dues-by-age charts, the cash chart and today's findings stay here until Risk & Compliance has a place for them; nothing leaves before that.
 * NEEDS     cap-books-findings.js · cap-books-overview.js (its chart cards and state) · mis-charts.js
 * ID        BKS026
 * OWNER     cb-reports
 * RISK      money (reads only)
 */
'use strict';
if (typeof EP !== 'undefined') {
  if (!EP.booksOverview) EP.booksOverview = { m: 'GET', p: '/api/books/overview', ok: 'y' };
}
var DOING = { period: 'ytd', answer: null, state: 'loading', gen: 0 };
var DO_PERIODS = [['ytd', 'This year to date'], ['mtd', 'This month so far'], ['week', 'This week so far'], ['quarter', 'This quarter so far']];

/** the page's one day form, the shared one: 'short' 05 Jan 27 in its lines, 'full' 05 Jan 2027 in its title line */
const doDate = (day, form) => shopDay(day, form || 'short');
const doMoney = (minor) => bkMoney(minor, DOING.answer && DOING.answer.currency);
/** one line to Risk & Compliance, only for a seat the server says may read it; no number: the risk read gives no total, and this page does not ask for it */
function doRiskLine(answer) {
  return answer.may_read_risk ? '<p class="do-risk" data-testid="do-risk"><a href="#risk">' + esc(tx('What can go wrong, and what to do today: Risk & Compliance')) + '</a></p>' : '';
}
/** the month with the most sales among the period's own months, said only when there is more than one */
function doMostIn(answer) {
  const months = (answer.bars || []).filter((bar) => bar.sold_minor !== null && bar.to >= answer.period.from && bar.from <= answer.period.to);
  if (months.length < 2) return '';
  const most = months.reduce((best, bar) => (bar.sold_minor > best.sold_minor ? bar : best));
  return txf('most in {month}: {amount}', { month: CBLocale.date(Date.parse(most.from + 'T00:00:00Z'), { month: 'short', year: '2-digit', timeZone: 'UTC' }), amount: doMoney(most.sold_minor) });
}
/** the income line's name: a shop that is not registered has no tax in its figures */
const doIncomeName = () => (CBTaxReg.showsTaxWords(OVERVIEW.reg) ? 'Income, before tax' : 'Income');
/** one line of the table; a figure the server did not send has no line, a past figure it did not send leaves its cell empty */
function doRow(tid, name, href, now, past, says) {
  if (now === null || now === undefined) return '';
  return '<tr data-testid="do-row-' + tid + '"><th scope="row"><a href="' + href + '">' + esc(tx(name)) + '</a></th><td class="do-n"><b>' + esc(doMoney(now)) + '</b></td><td class="do-n do-past">' +
    esc(past === null || past === undefined ? '' : doMoney(past)) + '</td><td class="do-says">' + (says || '') + '</td></tr>'; /* says arrives as HTML: today's change words carry their own markup */
}
/** money in: income, and the sales line where it differs from it */
function doIncomeRows(answer) {
  const sales = answer.sales || {}, income = answer.income;
  const prior = sales.prior ? sales.prior.minor : null;
  return [
    income ? doRow('income', doIncomeName(), '#pl', income.minor, income.prior_minor, ovNote(ovChange(income), ovSplitNote(answer), income.minor === sales.minor ? esc(doMostIn(answer)) : '')) : '',
    !income || income.minor !== sales.minor ? doRow('sales', ovTaxFree('Sold, tax in'), '#daybook', sales.minor, prior, ovNote(ovChange(sales), esc(doMostIn(answer)), sales.partial ? esc(tx('books began part-way')) : '')) : ''
  ].join('');
}
/** what it cost, what is left, and the money in hand */
function doCostRows(answer) {
  const cash = answer.cash;
  return [
    answer.expenses ? doRow('cost', 'What it cost', '#pl', answer.expenses.minor, answer.expenses.prior_minor, '') : '',
    answer.profit ? doRow('profit', 'What is left, the profit', '#pl', answer.profit.minor, answer.profit.prior_minor, ovNote(ovChange(answer.profit), ovSplitNote(answer))) : '',
    cash ? doRow('cash', 'Cash and bank', '/finance.html#/cash', cash.opening_minor, null, cash.words && !(cash.series && cash.series.length) ? esc(MC.cashNote(cash, answer.as_at, ovDeps())) : esc(txf('on {date}', { date: doDate(answer.as_at) }))) : ''
  ].join('');
}
/** the four plain lines: income (and sales where they differ), cost, profit, cash and bank, each against the same time last year */
function doTable(answer) {
  const rows = doIncomeRows(answer) + doCostRows(answer);
  return '<section class="do-card"><table data-testid="do-table"><thead><tr><th>' + esc(tx('In plain words')) + '</th><th class="do-n">' + esc(tx('Now')) + '</th><th class="do-n do-past">' + esc(tx('Same time last year')) +
    '</th><th class="do-says">' + esc(tx('What it says')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' + (answer.cost_hidden ? '<p class="do-hint" data-testid="do-blind">' + esc(tx('Cost, profit and cash are not shown for your access.')) + '</p>' : '') + '</section>';
}
const doPair = (name, minor, href) =>
  minor === null || minor === undefined ? '' : '<tr><th scope="row"><a href="' + href + '">' + esc(name) + '</a></th><td class="do-n">' + esc(doMoney(minor)) + '</td></tr>';
const doSide = (tid, title, rows) => (rows ? '<section class="do-card" data-testid="do-' + tid + '"><h2>' + esc(tx(title)) + '</h2><table><tbody>' + rows + '</tbody></table></section>' : '');
/** under the tax line when nothing earlier is owed: the return's due day (or why there is none) and today's note */
const doTaxDetail = (tax) => [tax.due_date ? esc(tx('return due') + ' ' + doDate(tax.due_date)) : esc(tax.why || ''), ovTaxLineNote(tax)].filter(Boolean).join(' · ');
/** the tax line, as today's tile says it: what is owed (with each earlier return's part and due day), or a refund due, the return's own GST beside the total */
function doTaxRow(tax) {
  if (!tax || typeof tax.payable_minor !== 'number') return '';
  const earlier = ovOwesEarlier(tax), refund = earlier ? null : ovRefundMinor(tax);
  const name = ovTaxLabel(tx(tax.short || 'Tax') + ' ' + tx('owed'), refund, tax);
  const parts = earlier ? ovOwedParts(tax) : doTaxDetail(tax);
  const minor = earlier ? tax.owed_total_minor : refund === null ? tax.payable_minor : refund;
  return '<tr data-testid="do-tax"><th scope="row"><a href="#gstclose">' + esc(tx(name)) + '</a>' + (parts ? '<div class="do-hint">' + parts + '</div>' : '') + '</th><td class="do-n">' + esc(doMoney(minor)) + '</td></tr>';
}
/** one side's standing: the server's net figure alone, or (paid ahead) owed · paid ahead · net as the Dues page heads them */
function doStanding(answer, total, side, words) {
  if (!total || total.minor === null || total.minor === undefined) return '';
  const reply = { side_groups: answer.side_groups, side_net: answer.side_net, total_minor: side === 'supplier' ? -total.minor : total.minor }; /* sum-ok: the sign the Dues reply gives a supplier net, no sum */
  const parts = bkDuesNetParts(reply, side);
  if (!parts) return doPair(tx(words[0]), total.minor, '#dues');
  return doPair(tx(words[0]), parts.owed, '#dues') + doPair(tx(words[1]), parts.paid, '#dues') + doPair(tx(words[2]), parts.net, '#dues');
}
/** they owe you and you owe: the books' own totals (To collect, To pay); not due yet as Dues ages it */
function doSides(answer) {
  const aged = answer.aged_totals && answer.aged_totals.customer;
  /* "To collect" and "To pay" are the Dues page's own figures under its own words: what is owed, and where someone was paid ahead the net beside it (bkDuesNetParts, the one reader) */
  const owed = doStanding(answer, answer.to_collect, 'customer', ['To collect', 'Customers paid ahead', 'Net, what customers owe you']) + doPair(tx('Not due yet'), aged ? aged.not_due : null, '#dues');
  const held = ovHeldNote(answer.to_pay);
  const owe = doStanding(answer, answer.to_pay, 'supplier', ['To pay', 'Suppliers paid ahead', 'Net, you owe']) + (held ? '<tr><td colspan="2" class="do-hint">' + held + '</td></tr>' : '') + doTaxRow(answer.cash && answer.cash.gst);
  return '<div class="do-two">' + doSide('owed', 'They owe you', owed) + doSide('owe', 'You owe', owe) + '</div>';
}
/** the whole page from the read, in order: today's own headline sentence (the lead figure with its change on last year), the Risk line, the table, the two large charts; below them what still
 * waits for its place on Risk & Compliance. The charts arrive drawn (charts, later), so this stays a reading of the answer. */
function doHtml(answer, charts, later) {
  const top = (typeof ovHeadline === 'function' ? ovHeadline(answer) : '') + doRiskLine(answer) + doTable(answer) + (charts || '');
  return top + doSides(answer) + '<div class="do-stands"></div>' + (later || '');
}
/** today's line that keeps a reader from expecting profit per item: one small line at the foot */
function doFoot() {
  return ovItemNote();
}
/** today's own picture cards (one calculation each), drawn at a size this page says: the page's width, and the height given */
function doSized(box, high, draw) {
  OVERVIEW.size = { width: Math.max(220, (box.clientWidth || 640) - 34), high: high };
  const html = draw();
  OVERVIEW.size = null;
  return '<div class="ov-pics">' + html + '</div>';
}
/** the two charts that are this page's own: sales and profit, one under the other, each half the window high */
function doCharts(answer, box) {
  const half = Math.max(220, Math.round((window.innerHeight || 700) / 2));
  return doSized(box, half, () => ovSalesCards(answer) + ovProfitCard(answer));
}
/** what customers owe and what we owe, by age: here until Risk & Compliance has them */
function doDuesPics(answer) {
  return ovDuesCard(answer, 'customer') + ovDuesCard(answer, 'supplier');
}
/** the pictures still waiting for their place on Risk & Compliance, at today's card height */
function doLater(answer, box) {
  return doSized(box, 140, () => doDuesPics(answer) + doCashPic(answer));
}
/** the 30 days of cash ahead: here until Risk & Compliance has it */
function doCashPic(answer) {
  return ovCashCard(answer);
}
/** the arrow that takes a chart out into its own tab, on the two charts that stay (the shared one, app/sheet-tab: where it is loaded) */
function doArrows(box) {
  if (typeof window === 'undefined' || !window.CBSheetTab) return;
  const period = DOING.answer.period;
  const month = (day) => CBLocale.date(Date.parse(day + 'T00:00:00Z'), { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const months = month(period.from) + ' – ' + month(period.to);
  [['ov-sales', 'Sales'], ['ov-profit', 'Profit']].forEach((card) => {
    const body = box.querySelector('[data-ov-chart="' + card[0] + '"] [data-ov-body]');
    if (body) window.CBSheetTab.chart(body, { name: tx(card[1]), months: months, currency: DOING.answer.currency });
  });
}
/** the title row: how far the books are in, the period picker and today's compare picker */
function doBar() {
  const answer = DOING.state === 'ready' ? DOING.answer : null;
  return ovCss() + '<div class="do-bar"><h1>' + esc(tx('How we are doing')) + '</h1>' +
    (answer && answer.books_through ? '<span class="do-hint" data-testid="do-through">' + esc(txf('Books in to {date}', { date: doDate(answer.books_through, 'full') })) + '</span>' : '') +
    '<select class="inp" data-testid="do-pick" aria-label="' + esc(tx('Which period')) + '" onchange="doPick(this.value)">' +
    DO_PERIODS.map((item) => '<option value="' + item[0] + '"' + (item[0] === DOING.period ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>').join('') + '</select>' + ovCmpSelect().replace('ovCmpPick(this.value)', 'doCmp(this.value)') + '</div>'; /* today's compare picker, painting this page */
}
/** the whole page as it stands now: loading, not read with Try again, or the answer */
function doPaint() {
  const box = document.getElementById('do_main');
  if (!box) return;
  if (DOING.state === 'loading') box.innerHTML = doBar() + '<p class="do-hint">' + esc(tx('Loading…')) + '</p>';
  else if (DOING.state !== 'ready') box.innerHTML = doBar() + '<div data-testid="do-error">' + scrErr(DOING.error, tx('the overview'), '', 'place-doing') + ' <button class="btn" type="button" data-testid="do-retry" onclick="doLoad()">' + esc(tx('Try again')) + '</button></div>';
  else {
    Object.assign(OVERVIEW, { answer: DOING.answer, period: DOING.period });
    box.innerHTML = doBar() + '<div class="do-pics">' + doHtml(DOING.answer, doCharts(DOING.answer, box), doLater(DOING.answer, box)) + '</div>' + doFoot();
    ovChartWire(box.querySelector('.do-pics'));
    doArrows(box);
    OVERVIEW.redraw = doPaint; /* a resized window draws the charts again (cap-books-overview's one listener) */
    if (typeof ovFindingsPaint === 'function') ovFindingsPaint(box.querySelector('.do-stands')); /* today's part 'findings' stays on the page, under the figures */
  }
}
/** the page's read; a newer load wins */
async function doLoad() {
  const generation = ++DOING.gen;
  DOING.state = 'loading';
  doPaint();
  try {
    const registration = CBTaxReg.read();
    const answer = await api('booksOverview', { query: { period: DOING.period } });
    const taxRegistration = await registration;
    if (generation !== DOING.gen) return;
    Object.assign(DOING, { answer: answer, state: answer ? 'ready' : 'error' });
    Object.assign(OVERVIEW, { reg: taxRegistration, answer: answer, period: DOING.period, trend: null });
    if (answer) ovTrendLoad(DOING.period, OVERVIEW.gen).then(() => { if (generation === DOING.gen && OVERVIEW.trend) doPaint(); }); /* today's second read: the sales buckets of the period */
  } catch (error) {
    if (generation !== DOING.gen) return;
    console.warn('doing: not read', error);
    Object.assign(DOING, { state: 'error', error: error });
  }
  doPaint();
}
function doPick(period) {
  DOING.period = period;
  doLoad();
}
function doCmp(value) {
  ovCmpPick(value);
  doPaint();
}
/** the painter books-places calls: a fresh visit */
function doView(body) {
  DOING.answer = null; /* a new visit reads again */
  body.innerHTML = '<div id="do_main" class="do" data-testid="do"></div>';
  doLoad();
}
if (typeof CBPlaces !== 'undefined') CBPlaces.add('doing', (body) => doView(body));
if (typeof module !== 'undefined') module.exports = { DOING, doView, doLoad, doPick, doHtml };
