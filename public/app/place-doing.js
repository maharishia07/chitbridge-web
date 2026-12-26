/* app/place-doing.js — CB ACCOUNTS › HOW WE ARE DOING, the new page (switch word "doing"; drawing walk-1225/net/doing.html): what to look at first, four plain lines, who owes whom, the charts.
 * CARD      26-reporting-mis-and-bi/mis
 * OWNS      DOING (this page's state) · doView · doLoad · doPaint · doHtml
 * CALLED BY app/books-places.js (fetched only when the word "doing" is on; it hands its painter to CBPlaces.add): off, today's page stands and nothing here runs
 * FLOW      doView() → GET /api/books/overview?period= → doPaint(): the table · they owe / you owe · today's charts; then, once a visit and only where the overview says may_read_risk, GET /api/books/risk fills the first card and the late figure
 * ⭐ NO FIGURE OF ITS OWN: every amount and date is one of the two reads' (or the bank page's own ovFindBank). Nothing is added or taken away here; what no read gives is left out, with a word why where a reader would miss it.
 * OLD PAGE  kept: tiles (as lines and pairs, each a press to its page), tax with earlier parts and due days, held note, pictures and their charts, both pickers, findings, year-start and part-way notes.
 *           The headline sentence is today's own (ovHeadline), at the top.
 * NEEDS     risk-words.js · cap-books-findings.js (ovFindBank) · cap-books-overview.js (its chart cards and state) · mis-charts.js
 * ID        BKS026
 * OWNER     cb-reports
 * RISK      money (reads only)
 */
'use strict';
if (typeof EP !== 'undefined') {
  if (!EP.booksOverview) EP.booksOverview = { m: 'GET', p: '/api/books/overview', ok: 'y' };
  if (!EP.booksRisk) EP.booksRisk = { m: 'GET', p: '/api/books/risk', ok: 'y' };
}
/* risk: null = this seat is not asked for it (no card) · {wait} · {slow} · {failed} · {refused} · the read's own answer */
var DOING = { period: 'ytd', answer: null, risk: null, state: 'loading', gen: 0, riskGen: 0 };
var DO_SLOW_MS = 15000;
var DO_PERIODS = [['ytd', 'This year to date'], ['mtd', 'This month so far'], ['week', 'This week so far'], ['quarter', 'This quarter so far']];

/** the page's one day form, the shared one: 'short' 05 Jan 27 in its lines, 'full' 05 Jan 2027 in its title line */
const doDate = (day, form) => shopDay(day, form || 'short');
const doMoney = (minor) => bkMoney(minor, DOING.answer && DOING.answer.currency);
const doKind = (risk, key) => ((risk && risk.kinds) || []).filter((kind) => kind.key === key)[0] || null;
/** true when the risk read's answer is here: not waiting, not failed, not refused */
const doRead = (risk) => !!(risk && risk.kinds);
const doLink = (href, words) => '<a href="' + href + '">' + esc(tx(words)) + '</a>';
const doFirstLine = (tid, red, name, words, href, go) =>
  '<tr data-testid="do-first-' + tid + '"><th scope="row"' + (red ? ' class="do-red"' : '') + '>' + esc(tx(name)) + '</th><td>' + esc(words) + '</td><td class="do-n">' + doLink(href, go) + '</td></tr>';

/** cash: short today or on a coming day, with what drives it where the Cash view names it; the words about what is not counted stay beside it */
function doCashLine(risk, answer) {
  const summary = risk.summary;
  if (!summary.below_zero_now && !summary.short) return '';
  const said = CBRiskWords.parts(summary, { tx, txf, money: doMoney, date: doDate });
  const why = !summary.below_zero_now && answer.cash && answer.cash.shortfall && answer.cash.shortfall.words;
  return doFirstLine('cash', true, 'Cash', [said[0]].concat(why ? [why] : [], said.slice(1)).join(' · '), '/finance.html#/cash', 'See the days');
}
/** late money: the amount and the number of customers as the server counted them; the largest only where the answer names the customers */
function doLateLine(risk) {
  const credit = doKind(risk, 'credit');
  if (!credit) return '';
  if (credit.state === 'failed') return doFirstLine('late', false, 'Late money', tx('Could not be looked at'), '#dues', 'Open Dues');
  if (!(credit.amount_minor > 0)) return '';
  const count = credit.late_count;
  let words = txf('{amount} is late', { amount: doMoney(credit.amount_minor) });
  if (count) words += ' · ' + txn('{count} customer', '{count} customers', count);
  const named = (credit.items || []).filter((item) => item.who).sort((a, b) => b.amount_minor - a.amount_minor); /* sum-ok: an order of the server's own figures */
  if (named.length > 1) words += ' · ' + txf('the largest: {name}, {amount}', { name: named[0].who, amount: doMoney(named[0].amount_minor) });
  return doFirstLine('late', true, 'Late money', words, '#dues', 'Whom to ask');
}
/** the bank: a difference the books hold, lines the bank page holds back, or that nobody looked. A look that found nothing is no line */
function doBankLine(risk, bank) {
  const operations = doKind(risk, 'operations');
  const line = (red, words) => doFirstLine('bank', red, 'Bank', words, '#bank', 'Open the bank');
  if (operations && operations.state === 'failed') return line(false, tx('Could not be looked at'));
  const points = operations ? operations.items.concat(operations.groups) : [];
  if (points.some((point) => point.rule === 'bank_unexplained')) return line(true, tx('Bank difference not explained'));
  if (!bank.looked) return line(false, tx('The bank lines have not been looked at here yet'));
  return bank.rows.length ? line(true, bank.rows.map((row) => tx(OV_FIND_WORDS[row.kind]) + ': ' + txn('{count} line', '{count} lines', row.count)).join(' · ')) : '';
}
const doAgain = (words) => '<tr data-testid="do-first-failed"><td>' + esc(tx(words)) + ' <button type="button" class="btn" data-testid="do-first-retry" onclick="doRiskLoad()">' + esc(tx('Try again')) + '</button></td></tr>';
const doSaid = (tid, words) => '<tr data-testid="do-first-' + tid + '"><td class="do-hint">' + esc(tx(words)) + '</td></tr>';
/** what the card holds: at most these three lines, or where the read stands */
function doFirstBody(risk, answer, bank) {
  if (risk.wait) return doSaid('wait', 'Working it out');
  if (risk.slow) return doAgain('This is taking long');
  if (risk.failed) return doAgain('What to look at first could not be read');
  return doCashLine(risk, answer) + doLateLine(risk) + doBankLine(risk, bank) || doSaid('none', 'Nothing to look at first was found');
}
/** "What to look at first": no card for a seat that is not asked for it or was refused; its place is held while the read is out */
function doFirst(risk, answer, bank) {
  if (!risk || risk.refused) return '';
  return '<section class="do-card" data-testid="do-first"><h2>' + esc(tx('What to look at first')) + '</h2><table><tbody>' + doFirstBody(risk, answer, bank) + '</tbody></table></section>';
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
    income ? doRow('income', doIncomeName(), '#pl', income.minor, income.prior_minor, ovNote(ovChange(income), ovSplitNote(answer))) : '',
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
/** the late figure beside what they owe: the risk read's total, never one worked out here; its row holds its place while the read is out */
function doLateCell(risk) {
  if (risk.wait || risk.slow) return '<span class="do-hint">' + esc(tx('Working it out')) + '</span>';
  if (!doRead(risk)) return '<span class="do-hint">' + esc(tx('Could not be read')) + '</span>';
  const credit = doKind(risk, 'credit');
  if (!credit || credit.state !== 'looked') return '<span class="do-hint">' + esc(tx('Could not be looked at')) + '</span>';
  return '<span' + (credit.amount_minor > 0 ? ' class="do-red"' : '') + '>' + esc(doMoney(credit.amount_minor || 0)) + '</span>';
}
/** one side's standing: the server's net figure alone, or (paid ahead) owed · paid ahead · net as the Dues page heads them */
function doStanding(answer, total, side, words) {
  if (!total || total.minor === null || total.minor === undefined) return '';
  const reply = { side_groups: answer.side_groups, total_minor: side === 'supplier' ? -total.minor : total.minor }; /* sum-ok: the sign the Dues reply gives a supplier net, no sum */
  const parts = bkDuesNetParts(reply, side);
  if (!parts) return doPair(tx(words[0]), total.minor, '#dues');
  return doPair(tx(words[0]), parts.owed, '#dues') + doPair(tx(words[1]), parts.paid, '#dues') + doPair(tx(words[2]), parts.net, '#dues');
}
/** they owe you and you owe: the books' own totals (To collect, To pay); not due yet as Dues ages it */
function doSides(answer, risk) {
  const aged = answer.aged_totals && answer.aged_totals.customer;
  const late = risk && !risk.refused ? '<tr><th scope="row"><a href="#dues">' + esc(tx('Late')) + '</a></th><td class="do-n" id="do_late" data-testid="do-late">' + doLateCell(risk) + '</td></tr>' : '';
  /* "To collect" and "To pay" are the Dues page's own figures under its own words: what is owed, and where someone was paid ahead the net beside it (bkDuesNetParts, the one reader) */
  const owed = doStanding(answer, answer.to_collect, 'customer', ['To collect', 'Customers paid ahead', 'Net, what customers owe you']) + doPair(tx('Not due yet'), aged ? aged.not_due : null, '#dues') + late;
  const held = ovHeldNote(answer.to_pay);
  const owe = doStanding(answer, answer.to_pay, 'supplier', ['To pay', 'Suppliers paid ahead', 'Net, you owe']) + (held ? '<tr><td colspan="2" class="do-hint">' + held + '</td></tr>' : '') + doTaxRow(answer.cash && answer.cash.gst);
  return '<div class="do-two">' + doSide('owed', 'They owe you', owed) + doSide('owe', 'You owe', owe) + '</div>';
}
/** the whole page from the two reads and the bank page's own look */
function doHtml(answer, risk, bank) {
  /* the headline sentence is today's own (ovHeadline): the lead figure with its change on last year */
  return (typeof ovHeadline === 'function' ? ovHeadline(answer) : '') + (risk ? '<div class="do-top" id="do_top">' + doFirst(risk, answer, bank) + '</div>' : '') + doTable(answer) + doSides(answer, risk);
}
/** today's line that keeps a reader from expecting profit per item: one small line at the foot */
function doFoot() {
  return ovItemNote();
}
/** today's charts, drawn by today's own cards (one calculation); the line about profit per item is dropped */
function doCharts(answer) {
  return '<div class="ov-pics">' + ovSalesCards(answer) + ovProfitCard(answer) + ovDuesCard(answer, 'customer') + ovDuesCard(answer, 'supplier') + ovCashCard(answer) + '</div>';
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
    box.innerHTML = doBar() + doHtml(DOING.answer, DOING.risk, ovFindBank()) + '<div class="do-stands"></div><div class="do-pics">' + doCharts(DOING.answer) + '</div>' + doFoot();
    ovChartWire(box.querySelector('.do-pics'));
    OVERVIEW.redraw = doPaint; /* a resized window draws the charts again (cap-books-overview's one listener) */
    if (typeof ovFindingsPaint === 'function') ovFindingsPaint(box.querySelector('.do-stands')); /* today's part 'findings' stays on the page, under the figures */
  }
}
/** the risk read's two places only: the card and the late figure; nothing else on the page is drawn again, so nothing moves */
function doPaintRisk() {
  const top = document.getElementById('do_top'), late = document.getElementById('do_late');
  if (top) top.innerHTML = doFirst(DOING.risk, DOING.answer, ovFindBank());
  if (late && DOING.risk && !DOING.risk.refused) late.innerHTML = doLateCell(DOING.risk);
}
/** GET /risk works out the whole cash forecast and does not depend on the period: asked after the page stands, once a visit, again only by "Try again" */
function doRiskLoad() {
  const generation = ++DOING.riskGen;
  /* puts an answer on the page, unless a newer read was started */
  const set = (risk) => {
    if (generation !== DOING.riskGen) return;
    DOING.risk = risk;
    doPaintRisk();
  };
  set({ wait: true });
  const slow = setTimeout(() => { if (DOING.risk && DOING.risk.wait) set({ slow: true }); }, DO_SLOW_MS);
  /* the answer, a refusal for this seat, or a failure with Try again */
  return api('booksRisk').then((risk) => { clearTimeout(slow); set(risk || { failed: true }); }, (error) => {
    clearTimeout(slow);
    console.warn('doing: what to look at first not read', error);
    set(error && error.status === 403 ? { refused: true } : { failed: true });
  });
}
/** the page's read; a newer load wins. The risk read is not waited for, and only a seat the server says may read it asks */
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
  const mayAskRisk = DOING.state === 'ready' && DOING.answer.may_read_risk === true && !DOING.risk;
  if (mayAskRisk) DOING.risk = { wait: true };
  doPaint();
  if (mayAskRisk) doRiskLoad();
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
  Object.assign(DOING, { answer: null, risk: null, riskGen: DOING.riskGen + 1 }); /* a new visit asks again */
  body.innerHTML = '<div id="do_main" class="do" data-testid="do"></div>';
  doLoad();
}
if (typeof CBPlaces !== 'undefined') CBPlaces.add('doing', (body) => doView(body));
if (typeof module !== 'undefined') module.exports = { DOING, doView, doLoad, doPick, doRiskLoad, doHtml };
