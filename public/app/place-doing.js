/* app/place-doing.js — CB ACCOUNTS › HOW WE ARE DOING, the new page (switch word "doing"; drawing walk-1225/net/doing.html): what to look at first, four plain lines, who owes whom, the charts.
 * CARD      26-reporting-mis-and-bi/mis
 * OWNS      DOING (this page's state) · doView · doLoad · doPaint · doHtml
 * CALLED BY app/books-places.js (fetched only when the word "doing" is on; it hands its painter to CBPlaces.add): off, today's page stands and nothing here runs
 * FLOW      doView() → GET /api/books/overview?period= and GET /api/books/risk together → doPaint(): first lines · the table · they owe / you owe · today's charts
 * ⭐ NO FIGURE OF ITS OWN: every amount and date is one of the two reads' (or the bank page's own ovFindBank). Nothing is added or taken away here; what no read gives is left out, with a word why where a reader would miss it.
 * OLD PAGE  kept: tiles (as lines and pairs, each a press to its page), tax with earlier parts and due days, held note, pictures and their charts, both pickers, findings, year-start and part-way notes.
 *           not carried: the headline sentence (the table's lines say it, each with its change on last year).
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
var DOING = { period: 'ytd', answer: null, risk: null, state: 'loading', gen: 0 };
var DO_PERIODS = [['ytd', 'This year to date'], ['mtd', 'This month so far'], ['week', 'This week so far'], ['quarter', 'This quarter so far']];

/** the page's one day form, the shared one: 'short' 05 Jan 27 in its lines, 'full' 05 Jan 2027 in its title line */
const doDate = (day, form) => shopDay(day, form || 'short');
const doMoney = (minor) => bkMoney(minor, DOING.answer && DOING.answer.currency);
const doKind = (risk, key) => ((risk && risk.kinds) || []).filter((kind) => kind.key === key)[0] || null;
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
/** "What to look at first": at most these three; no card for a seat that may not read it, and a failed read says so */
function doFirst(risk, answer, bank) {
  if (risk && risk.refused) return '';
  const lines = risk && risk.failed
    ? '<tr data-testid="do-first-failed"><td>' + esc(tx('What to look at first could not be read')) + ' <button type="button" class="btn" onclick="doLoad()">' + esc(tx('Try again')) + '</button></td></tr>'
    : doCashLine(risk, answer) + doLateLine(risk) + doBankLine(risk, bank);
  return lines ? '<section class="do-card" data-testid="do-first"><h2>' + esc(tx('What to look at first')) + '</h2><table><tbody>' + lines + '</tbody></table></section>' : '';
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
function doTable(answer) {
  const sales = answer.sales || {}, income = answer.income, cash = answer.cash;
  const prior = sales.prior ? sales.prior.minor : null;
  const rows = [
    income ? doRow('income', doIncomeName(), '#pl', income.minor, income.prior_minor, ovNote(ovChange(income), ovSplitNote(answer))) : '',
    !income || income.minor !== sales.minor ? doRow('sales', ovTaxFree('Sold, tax in'), '#daybook', sales.minor, prior, ovNote(ovChange(sales), esc(doMostIn(answer)), sales.partial ? esc(tx('books began part-way')) : '')) : '',
    answer.expenses ? doRow('cost', 'What it cost', '#pl', answer.expenses.minor, answer.expenses.prior_minor, '') : '',
    answer.profit ? doRow('profit', 'What is left, the profit', '#pl', answer.profit.minor, answer.profit.prior_minor, ovNote(ovChange(answer.profit), ovSplitNote(answer))) : '',
    cash ? doRow('cash', 'Cash and bank', '/finance.html#/cash', cash.opening_minor, null, cash.words && !(cash.series && cash.series.length) ? esc(MC.cashNote(cash, answer.as_at, ovDeps())) : esc(txf('on {date}', { date: doDate(answer.as_at) }))) : ''
  ].join('');
  return '<section class="do-card"><table data-testid="do-table"><thead><tr><th>' + esc(tx('In plain words')) + '</th><th class="do-n">' + esc(tx('Now')) + '</th><th class="do-n do-past">' + esc(tx('Same time last year')) +
    '</th><th class="do-says">' + esc(tx('What it says')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' + (answer.cost_hidden ? '<p class="do-hint" data-testid="do-blind">' + esc(tx('Cost, profit and cash are not shown for your access.')) + '</p>' : '') + '</section>';
}
const doPair = (name, minor, href, red) =>
  minor === null || minor === undefined ? '' : '<tr><th scope="row"><a href="' + href + '">' + esc(name) + '</a></th><td class="do-n' + (red && minor > 0 ? ' do-red' : '') + '">' + esc(doMoney(minor)) + '</td></tr>';
const doSide = (tid, title, rows) => (rows ? '<section class="do-card" data-testid="do-' + tid + '"><h2>' + esc(tx(title)) + '</h2><table><tbody>' + rows + '</tbody></table></section>' : '');
/** the tax line, as today's tile says it: what is owed (with each earlier return's part and due day), or a refund due, the return's own GST beside the total */
function doTaxRow(tax) {
  if (!tax || typeof tax.payable_minor !== 'number') return '';
  const earlier = ovOwesEarlier(tax), refund = earlier ? null : ovRefundMinor(tax);
  const name = ovTaxLabel(tx(tax.short || 'Tax') + ' ' + tx('owed'), refund, tax);
  const parts = earlier ? ovOwedParts(tax) : [tax.due_date ? esc(tx('return due') + ' ' + doDate(tax.due_date)) : esc(tax.why || ''), ovTaxLineNote(tax)].filter(Boolean).join(' · ');
  const minor = earlier ? tax.owed_total_minor : refund === null ? tax.payable_minor : refund;
  return '<tr data-testid="do-tax"><th scope="row"><a href="#gstclose">' + esc(tx(name)) + '</a>' + (parts ? '<div class="do-hint">' + parts + '</div>' : '') + '</th><td class="do-n">' + esc(doMoney(minor)) + '</td></tr>';
}
/** they owe you and you owe: the books' own totals (To collect, To pay); not due yet as Dues ages it, late as the risk read totals it (never one worked out from the other) */
function doSides(answer, risk) {
  const aged = answer.aged_totals && answer.aged_totals.customer, credit = doKind(risk, 'credit');
  const owed = doPair(tx('To collect'), answer.to_collect ? answer.to_collect.minor : null, '#dues') + doPair(tx('Not due yet'), aged ? aged.not_due : null, '#dues') +
    doPair(tx('Late'), credit && credit.state === 'looked' ? credit.amount_minor : null, '#dues', true);
  const held = ovHeldNote(answer.to_pay);
  const owe = doPair(tx('To pay'), answer.to_pay ? answer.to_pay.minor : null, '#dues') + (held ? '<tr><td colspan="2" class="do-hint">' + held + '</td></tr>' : '') + doTaxRow(answer.cash && answer.cash.gst);
  return '<div class="do-two">' + doSide('owed', 'They owe you', owed) + doSide('owe', 'You owe', owe) + '</div>';
}
/** the whole page from the two reads and the bank page's own look */
function doHtml(answer, risk, bank) {
  return doFirst(risk, answer, bank) + doTable(answer) + doSides(answer, risk);
}
/** today's line that keeps a reader from expecting profit per item: one small line at the foot */
function doFoot() {
  return ovItemNote();
}
/** today's charts, drawn by today's own cards (one calculation); the line about profit per item is dropped */
function doCharts(answer) {
  return '<div class="ov-pics">' + ovSalesCards(answer) + ovProfitCard(answer) + ovDuesCard(answer, 'customer') + ovDuesCard(answer, 'supplier') + ovCashCard(answer) + '</div>';
}
function doBar() {
  const answer = DOING.state === 'ready' ? DOING.answer : null;
  return ovCss() + '<div class="do-bar"><h1>' + esc(tx('How we are doing')) + '</h1>' +
    (answer && answer.books_through ? '<span class="do-hint" data-testid="do-through">' + esc(txf('Books in to {date}', { date: doDate(answer.books_through, 'full') })) + '</span>' : '') +
    '<select class="inp" data-testid="do-pick" aria-label="' + esc(tx('Which period')) + '" onchange="doPick(this.value)">' +
    DO_PERIODS.map((item) => '<option value="' + item[0] + '"' + (item[0] === DOING.period ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>').join('') + '</select>' + ovCmpSelect().replace('ovCmpPick(this.value)', 'doCmp(this.value)') + '</div>'; /* today's compare picker, painting this page */
}
function doPaint() {
  const box = document.getElementById('do_main');
  if (!box) return;
  if (DOING.state === 'loading') box.innerHTML = doBar() + '<p class="do-hint">' + esc(tx('Loading…')) + '</p>';
  else if (DOING.state !== 'ready') box.innerHTML = doBar() + '<div data-testid="do-error">' + scrErr(DOING.error, tx('the overview'), '', 'place-doing') + ' <button class="btn" type="button" data-testid="do-retry" onclick="doLoad()">' + esc(tx('Try again')) + '</button></div>';
  else {
    Object.assign(OVERVIEW, { answer: DOING.answer, period: DOING.period });
    box.innerHTML = doBar() + doHtml(DOING.answer, DOING.risk, ovFindBank()) + '<div class="do-stands"></div><div class="do-pics">' + doCharts(DOING.answer) + '</div>' + doFoot();
    ovChartWire(box.querySelector('.do-pics'));
    if (typeof ovFindingsPaint === 'function') ovFindingsPaint(box.querySelector('.do-stands')); /* today's part 'findings' stays on the page, under the figures */
  }
}
/** the risk read: a refusal shows no card, any other failure says so */
function doReadRisk() {
  return api('booksRisk').catch((error) => {
    console.warn('doing: what to look at first not read', error);
    return error && error.status === 403 ? { refused: true } : { failed: true };
  });
}
/** the two reads together; a newer load wins */
async function doLoad() {
  const generation = ++DOING.gen;
  DOING.state = 'loading';
  doPaint();
  try {
    const registration = CBTaxReg.read();
    const [answer, risk] = await Promise.all([api('booksOverview', { query: { period: DOING.period } }), doReadRisk()]);
    const reg = await registration;
    if (generation !== DOING.gen) return;
    Object.assign(DOING, { answer: answer, risk: risk, state: answer ? 'ready' : 'error' });
    Object.assign(OVERVIEW, { reg: reg, answer: answer, period: DOING.period, trend: null });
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
function doView(body) {
  body.innerHTML = '<div id="do_main" class="do" data-testid="do"></div>';
  doLoad();
}
if (typeof CBPlaces !== 'undefined') CBPlaces.add('doing', (body) => doView(body));
if (typeof module !== 'undefined') module.exports = { DOING, doView, doLoad, doHtml };
