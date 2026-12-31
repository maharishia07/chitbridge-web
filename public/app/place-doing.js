/* app/place-doing.js — CB ACCOUNTS › HOW WE ARE DOING, the new page (switch word "doing"): the front page. Four figures, one chart of the pressed one, then who owes whom and the next return
 *           (the form accepted on 27 Dec). What can go wrong and what to do today is Risk & Compliance's, reached from the menu; no figure stands on both.
 * CARD      26-reporting-mis-and-bi/mis
 * OWNS      DOING (this page's state) · doView · doLoad · doPaint · doHtml · doChartHtml
 * CALLED BY app/books-places.js (fetched only when the word "doing" is on, after figure-page.js; it hands its painter to CBPlaces.add): off, today's page stands and nothing here runs
 * FLOW      doView() → GET /api/books/overview?period= → doPaint(): CBFigurePage (title row · figures · body) → the chart drawn at the height its card has left
 * ⭐ NO FIGURE OF ITS OWN: every amount and date is the read's. Nothing is added or taken away here; what the read does not give is said in words, never shown as 0.00.
 * NEEDS     figure-page.js · cap-books-overview.js (ovDeps, ovSplitNote, ovHeldNote and the tax line's readers) · mis-charts.js · CBDraw
 * ID        BKS026
 * OWNER     cb-reports
 * RISK      money (reads only)
 */
'use strict';
if (typeof EP !== 'undefined') {
  if (!EP.booksOverview) EP.booksOverview = { m: 'GET', p: '/api/books/overview', ok: 'y' };
}
var DOING = { period: 'ytd', answer: null, state: 'loading', gen: 0, measure: 'income', kind: 'columns', ticked: null };
var DO_PERIODS = [['ytd', 'This year to date'], ['quarter', 'This quarter so far'], ['mtd', 'This month so far'], ['week', 'This week so far']];
/* a measure: [its name, its key in a month, its key in the answer] */
var DO_MEASURES = { income: ['Income', 'income_minor', 'income'], expense: ['Expenses', 'expense_minor', 'expenses'], profit: ['Profit', 'profit_minor', 'profit'], sales: ['Sales', 'sold_minor', 'sales'] };
var DO_KINDS = [['columns', 'Columns'], ['line', 'Line'], ['table', 'Table']];
var DO_LAST_KEY = 'cb.doing.lastYear';

const doHas = (minor) => minor !== null && minor !== undefined;
const doMoney = (minor) => bkMoney(minor, DOING.answer && DOING.answer.currency);
/** the page's one day form, the shared one */
const doDate = (day) => shopDay(day, 'short');
const doUnread = () => tx('could not be read');

/** last year's amount of a figure, or null where the server has none (books that had not begun answer a change_why beside nothing: no figure) */
function doPast(figure) {
  const past = figure && (figure.prior ? figure.prior.minor : figure.prior_minor);
  return doHas(past) && !(figure.change_why && !past) ? past : null;
}
/** is there anything to compare with: a last year of nothing but nil (books that did not exist then) is none */
const doHasPast = (answer) => ['income', 'expenses', 'profit', 'sales'].some((name) => !!doPast(answer[name]));
/** the tick: what was pressed on this visit; else on where there is a last year, unless this device took it off */
function doTicked(answer) {
  if (DOING.ticked !== null) return DOING.ticked;
  const stored = cbStoreRead(DO_LAST_KEY, null);
  return doHasPast(answer) && stored !== '0';
}

/** what the same time last year held, in words, as markup */
function doLastWords(figure) {
  const past = doPast(figure);
  if (past === null) return esc(tx('last year: no figures'));
  const part = !!(figure.change_why || (figure.prior && figure.prior.partial)); /* the server says the books held only part of that time */
  return esc(txf(part ? 'last year: {amount} (part period)' : 'last year: {amount}', { amount: doMoney(past) }));
}
/** one of Income, Expenses, Profit (or Sales for a seat without costs): pressing it chooses the chart */
function doFigureItem(measure, answer, ticked) {
  const about = DO_MEASURES[measure], figure = answer[about[2]];
  const last = ticked && doHasPast(answer) ? doLastWords(figure) : '';
  const split = measure === 'income' || measure === 'profit' ? ovSplitNote(answer) : '';
  const shown = doFigureShown(figure);
  return { key: measure, label: tx(about[0]), figure: shown.figure, notes: [shown.why, last, split] };
}
/** the amount, or a dash with the server's own reason for none, said as it is */
function doFigureShown(figure) {
  if (figure && doHas(figure.minor)) return { figure: doMoney(figure.minor), why: '' };
  if (figure && figure.why) return { figure: '—', why: esc(tx(figure.why)) };
  return { figure: doUnread(), why: '' };
}
function doCashItem(answer) {
  const cash = answer.cash, held = cash && doHas(cash.opening_minor);
  return {
    key: 'cash', href: '#bank', label: tx('Cash and bank'), figure: held ? doMoney(cash.opening_minor) : doUnread(),
    notes: held ? [esc(txf('on {date}', { date: doDate(answer.as_at) })), cash.overdraft_words ? esc(cash.overdraft_words) : ''] : []
  };
}
/** the figures of this seat: a seat without costs has Sales alone */
function doItems(answer, ticked) {
  if (answer.cost_hidden) return [doFigureItem('sales', answer, ticked)];
  return ['income', 'expense', 'profit'].map((measure) => doFigureItem(measure, answer, ticked)).concat(doCashItem(answer));
}
const doMeasureShown = (answer) => (answer.cost_hidden ? 'sales' : DOING.measure);

/** the months the chart shows for the chosen time: the year's or quarter's own; for a month or a week the last three, those before it pale */
function doMonths(answer, measure) {
  const list = (measure === 'sales' ? answer.bars : answer.profit_by_month) || [];
  const short = answer.period.word === 'mtd' || answer.period.word === 'week';
  const shown = short ? list.slice(-3) : list.filter((month) => month.to >= answer.period.from); /* sum-ok: chooses the months to draw by their dates */
  return shown.map((month) => Object.assign({ pale: month.to < answer.period.from }, month));
}
/** the chart's points, made by the one month adapter (its labels, titles and the hatched month so far, the same for every measure) */
function doPoints(months, measure) {
  const key = DO_MEASURES[measure][1];
  return MC.monthPoints(months.map((month) => ({ from: month.from, running: month.running, sold_minor: month[key] })), ovDeps()).map((point) => Object.assign(point, { line: null }));
}
function doTableHtml(months, measure) {
  const key = DO_MEASURES[measure][1];
  const rows = doPoints(months, measure).map((point, index) => '<tr><th scope="row">' + esc(point.label) + (months[index].running ? ' ' + esc(tx('so far')) : '') + '</th><td class="do-n">' +
    esc(doHas(months[index][key]) ? doMoney(months[index][key]) : tx('no figures')) + '</td></tr>').join('');
  return '<table data-testid="do-table"><thead><tr><th scope="col">' + esc(tx('Month')) + '</th><th scope="col" class="do-n">' + esc(tx(DO_MEASURES[measure][0])) + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
}
function doColumnsSvg(points, months, size, aria) {
  const chart = CBDraw.bars(points, { width: size.width, height: size.high, currency: DOING.answer.currency, id: 'doing', tid: 'do-chart', aria: aria });
  return months.filter((month) => month.pale).reduce((drawn, month) => drawn.replace('data-testid="do-chart-bar-' + month.from + '"', 'opacity="0.3" data-testid="do-chart-bar-' + month.from + '"'), chart); /* sum-ok: fades bars in the drawn chart, no number is added */
}
/** what stands under the title of the chart card: the drawing in the chosen form, or a sentence for what is not there */
function doChartHtml(answer, size) {
  const measure = doMeasureShown(answer), months = doMonths(answer, measure), name = tx(DO_MEASURES[measure][0]);
  if (!months.length) return '<p class="do-hint" data-testid="do-nochart">' + esc(tx('No months to draw yet.')) + '</p>';
  if (!months.some((month) => month[DO_MEASURES[measure][1]] !== undefined)) return '<p class="do-hint" data-testid="do-nochart">' + esc(txf('{name} by month is not given yet.', { name: name })) + '</p>';
  if (DOING.kind === 'table') return doTableHtml(months, measure);
  const points = doPoints(months, measure), aria = txf('{name} by month', { name: name });
  if (DOING.kind === 'columns') return doColumnsSvg(points, months, size, aria);
  /* the line writes the exact amount: the columns' short form is the chart engine's own and it does not give it out (engine row asked), so it is not copied here */
  return CBDraw.series('line', points, { fmt: doMoney, currency: answer.currency, tid: 'do-chart', aria: aria, view: 'line', valueLabels: 'inside', fitWidth: size.width, plot: Math.max(80, size.high - 50) });
}
/** the words under the chart name only what is drawn: the hatched bar (or open dot) of the month so far when it holds a figure, the pale months when there are some */
function doKey(answer) {
  if (DOING.kind === 'table') return '';
  const measure = doMeasureShown(answer), months = doMonths(answer, measure), said = [];
  if (months.some((month) => month.running && doHas(month[DO_MEASURES[measure][1]]) && Number(month[DO_MEASURES[measure][1]]) !== 0)) said.push(tx(DOING.kind === 'line' ? 'Open dot = this month so far' : 'Hatched = this month so far'));
  if (months.some((month) => month.pale)) said.push(tx('pale = outside the chosen time'));
  return said.join(' · ');
}
/** the chart card: its name, the way to the Profit and loss and the kind box in one line; the drawing takes the height that is left */
function doCard(answer) {
  const title = txf('{name} by month', { name: tx(DO_MEASURES[doMeasureShown(answer)][0]) });
  const kinds = DO_KINDS.map((kind) => '<option value="' + kind[0] + '"' + (kind[0] === DOING.kind ? ' selected' : '') + '>' + esc(tx(kind[1])) + '</option>').join('');
  return '<section class="do-card do-chart cb-figure-grow"><div class="do-head"><h2>' + esc(title) + '</h2>' + (answer.cost_hidden ? '' : '<a href="#pl">' + esc(tx('Open Profit and loss')) + '</a>') +
    '<select data-cbsid="BKS026-S03" class="inp" data-testid="do-kind" aria-label="' + esc(tx('Chart type')) + '" onchange="doKind(this.value)">' + kinds + '</select></div>' +
    '<div class="do-draw"><div class="do-in" data-testid="do-chart"></div></div><p class="do-hint">' + esc(doKey(answer)) + '</p></section>';
}
const doBox = (testId, href, name, amount, small) => '<a class="do-owe" data-testid="do-' + testId + '" href="' + href + '"><span>' + esc(name) + '</span><strong>' + esc(amount) + '</strong><small>' + small + '</small></a>';
/** what one side owes, in the books' own total; a side not read, or not this seat's, is said in words */
function doSideBox(testId, name, total) {
  const owed = ovStanding(total).minor;
  if (total && doHas(owed)) return doBox(testId, '#dues', name, doMoney(owed), [esc(tx('Open Dues')), ovAheadNote(total, testId === 'owe'), ovHeldNote(total)].filter(Boolean).join(' · '));
  return doBox(testId, '#dues', name, total && total.why === 'cost hidden' ? tx('not shown for your access') : doUnread(), esc(tx('Open Dues')));
}
/** the figure on the return's box: all that is owed where an earlier return still is, else what this one comes to or gives back */
function doReturnAmount(owed, earlier, refund) {
  if (earlier) return owed.owed_total_minor;
  return refund === null ? owed.payable_minor : refund;
}
/** the small line under it: the earlier part, else the day it is due, else why no day is known */
function doReturnNote(owed, earlier) {
  if (earlier) return ovOwedParts(owed);
  return esc(owed.due_date ? tx('due') + ' ' + doDate(owed.due_date) : owed.why || '');
}
/** not registered (the one reader, as the menu) and nothing owed: no amount and no due date. Something owed (wages withheld) is still shown */
function doNoReturn(owed, earlier) {
  return typeof CBTaxReg !== 'undefined' && CBTaxReg.known() === false && !owed.payable_minor && !earlier;
}
/** the next return by its own name (BAS, GST return, VAT return), what it comes to and its day; an earlier one still owed is named with its part */
function doReturnBox(answer) {
  const owed = answer.cash && answer.cash.gst;
  if (!owed || !doHas(owed.payable_minor)) return '';
  const earlier = ovOwesEarlier(owed);
  if (doNoReturn(owed, earlier)) return '<div class="do-owe" data-testid="do-tax"><span>' + esc(txf('Not registered for {tax}', { tax: packWord('taxName') })) + '</span></div>';
  return doReturnOwedBox(owed, earlier);
}
/** the return's box: what is owed or due back, for which return */
function doReturnOwedBox(owed, earlier) {
  const refund = earlier ? null : ovRefundMinor(owed), word = tx(owed.short || 'Tax');
  const named = owed.period_label ? txf('{name} for {period}', { name: word, period: owed.period_label }) : word;
  return doBox('tax', '#gstclose', refund === null ? named : named + ' · ' + tx('Refund due'), doMoney(doReturnAmount(owed, earlier, refund)), doReturnNote(owed, earlier));
}
function doOwedRow(answer) {
  return '<section class="do-card do-owes">' + doSideBox('owed', tx('Customers owe you'), answer.to_collect) + doSideBox('owe', tx('You owe suppliers'), answer.to_pay) + doReturnBox(answer) + '</section>';
}
/** how far the books reach (the server's newest entry day): a time with nothing entered must not read as a bad one. Nothing where no day is sent */
const doThrough = (answer) => (answer && answer.books_through ? '<small class="do-through" data-testid="do-through">' + esc(txf('Books in to {date}', { date: bkDate(answer.books_through).replace(/ /g, '\u00a0') })) + '</small>' : '');
/** the two boxes at the title (which time, and last year), and how far the books reach beside them */
function doControls(answer) {
  const times = DO_PERIODS.map((item) => '<option value="' + item[0] + '"' + (item[0] === DOING.period ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>').join('');
  return '<select data-cbsid="BKS026-S04" class="inp" data-testid="do-pick" aria-label="' + esc(tx('Which period')) + '" onchange="doPick(this.value)">' + times + '</select>' +
    (answer && doHasPast(answer) ? '<label><input data-cbsid="BKS026-I01" type="checkbox" data-testid="do-last"' + (doTicked(answer) ? ' checked' : '') + ' onchange="doLast(this.checked)">' + esc(tx('Last year')) + '</label>' : '') + doThrough(answer);
}
/** the state's own sentence, where there are no figures to show */
function doSay() {
  if (DOING.state === 'loading') return '<p class="do-hint" data-testid="do-reading">' + esc(tx('Reading the books…')) + '</p>';
  if (DOING.state !== 'ready') {
    return '<div data-testid="do-error">' + scrErr(DOING.error, tx('the overview'), 'doLoad()', 'place-doing') + '</div>';
  }
  return '<p class="do-hint" data-testid="do-empty">' + esc(tx('No entries yet. The figures appear once a sale, a bill or a bank line is in the books.')) + '</p>';
}
/** what CBFigurePage is given for the page as it stands */
function doAbout() {
  const answer = DOING.state === 'ready' && DOING.answer.books_through !== null ? DOING.answer : null;
  const about = { title: tx('How we are doing'), controls: doControls(answer), items: [], pressed: null, body: '' };
  if (!answer) return Object.assign(about, { body: doSay() });
  const blind = answer.cost_hidden ? '<p class="do-hint" data-testid="do-blind">' + esc(tx('Income, cost, profit and cash are not shown for your access.')) + '</p>' : '';
  return Object.assign(about, { items: doItems(answer, doTicked(answer)), pressed: doMeasureShown(answer), body: blind + doCard(answer) + doOwedRow(answer) });
}
const doHtml = () => CBFigurePage.html(doAbout());
/** the drawing goes in once its card has its height */
function doDraw(box) {
  const host = box.querySelector('[data-testid="do-chart"]');
  if (!host) return;
  const under = DOING.kind === 'columns' ? 4 : 40; /* the columns' drawing holds its own month names: it takes the whole card */
  const size = { width: Math.max(220, host.clientWidth || 640), high: Math.max(140, (host.clientHeight || 240) - under) };
  host.innerHTML = doChartHtml(DOING.answer, size);
  if (typeof window === 'undefined' || !window.CBSheetTab || DOING.kind === 'table') return;
  window.CBSheetTab.chart(host, { name: tx(DO_MEASURES[doMeasureShown(DOING.answer)][0]), months: tx(DO_PERIODS.filter((item) => item[0] === DOING.period)[0][1]), currency: DOING.answer.currency }, box.querySelector('.do-head'));
}
/** the period and the tick stand on the page's title line where there is one, which saves a row */
function doTitleLine(box) {
  const host = typeof bkTitleMore === 'function' ? bkTitleMore() : null;
  const controls = host && box.querySelector('.cb-figure-controls');
  if (!controls) return;
  const bar = document.createElement('span');
  bar.className = 'do-titled';
  host.innerHTML = '';
  host.appendChild(bar);
  const row = controls.parentNode;
  bar.appendChild(controls);
  if (!row.querySelector('h1')) row.style.display = 'none';
}
/** the whole page as it stands now */
function doPaint() {
  const box = document.getElementById('do_main');
  if (!box) return;
  if (DOING.state === 'ready') Object.assign(OVERVIEW, { answer: DOING.answer, period: DOING.period });
  CBFigurePage.paint(box, doAbout(), doMeasure);
  doTitleLine(box);
  doDraw(box);
  OVERVIEW.redraw = doPaint; /* a resized window draws the chart again (cap-books-overview's one listener) */
}
/** the page's read; a newer load wins */
async function doLoad() {
  const generation = ++DOING.gen;
  DOING.state = 'loading';
  doPaint();
  try {
    const registration = typeof CBTaxReg !== 'undefined' && CBTaxReg.read(); /* never throws; asked beside the figures */
    const answer = await api('booksOverview', { query: { period: DOING.period } });
    await registration;
    if (generation !== DOING.gen) return;
    Object.assign(DOING, { answer: answer, state: answer ? 'ready' : 'error' });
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
function doMeasure(measure) {
  DOING.measure = measure;
  doPaint();
}
function doKind(kind) {
  DOING.kind = kind;
  doPaint();
}
function doLast(ticked) {
  DOING.ticked = ticked;
  try {
    localStorage.setItem(DO_LAST_KEY, ticked ? '1' : '0');
  } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('doing: the tick is not kept on this device', failure); }
  doPaint();
}
/** the painter books-places calls: a fresh visit */
function doView(body) {
  Object.assign(DOING, { answer: null, ticked: null }); /* a new visit reads again */
  body.innerHTML = '<div id="do_main" class="do" data-testid="do"></div>';
  doLoad();
}
if (typeof CBPlaces !== 'undefined') CBPlaces.add('doing', (body) => doView(body));
if (typeof module !== 'undefined') module.exports = { DOING, doView, doLoad, doPick, doMeasure, doKind, doLast, doHtml, doChartHtml };
