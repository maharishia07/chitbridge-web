/* app/place-periodend.js — PERIOD END ON ONE PAGE (26 Dec 2026): the year's months, the steps of each month with their state, one button per step that opens the page we have today.
 * ID        BKS031
 * OWNER     cb-finance (the server read is cb-accounting's: GET /api/books/period-end)
 * OWNS      periodEndPage (the page) · periodEndColumns · periodEndSteps (one month's steps) · periodEndOpen (a step's button) · periodEndReturnPick + periodEndStockDay (the chosen month, taken once by the page opened)
 * CALLED BY app/books-places.js with the switch word "periodend" (CBPlaces.add); it stands on #periodend only, the six old pages stay as they are
 * FLOW      one read → the year's months in the shared list → a month opens to its steps → a step's button opens the existing view by its own address → "Back to Period end" in the title row
 * CARD      16-finance/cb-accounts
 * RISK      money
 * The page works nothing out: every state, count and sentence is the server's. A seat that sees no figures gets what the server sends it.
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksPeriodEnd: { m: 'GET', p: '/api/books/period-end' } });
var PERIOD_END = { fy: '', reply: null, picked: null, from: '', open: '' };
/** what this history entry of Period end kept when a step left it: { peMonth, peYear }. Only Back comes to that entry again; the menu makes a new one */
const periodEndKept = () => (window.history && window.history.state) || {};
/** kept on the entry being left, so Back opens the same year and month; way-back.js's own stamp stays on it */
function periodEndKeep(monthKey) {
  var month = monthKey || PERIOD_END.open;
  if (!month || !window.history || !window.history.replaceState) return;
  window.history.replaceState(Object.assign({}, window.history.state, { peMonth: month, peYear: PERIOD_END.fy }), '');
}
/** the month a step was pressed for, given ONCE to the view it opened, so a later visit from the menu opens as it always did */
function periodEndTake(view) {
  var picked = PERIOD_END.picked;
  if (!picked || picked.view !== view) return null;
  PERIOD_END.picked = null;
  return picked.month;
}
/** the tax return is asked for the period holding the chosen month (cap-period.js peGstView: its `on` day) */
function periodEndReturnPick() {
  var month = periodEndTake('gstclose');
  return month ? { on: month.to } : null;
}
/** closing stock opens on the chosen month's end (cap-period-stock.js peStockView) */
function periodEndStockDay() {
  var month = periodEndTake('closingstock');
  return month ? month.to : '';
}
/** a view that cannot be opened on a month says which one to choose there; the return and closing stock open on the month, the month lock names it on its own button */
function periodEndChoose(month, view, follows) {
  if (!view || view === 'lock' || view === 'closingstock' || view === 'gstclose') return '';
  var words = txf(follows ? 'choose {month} there' : 'Choose {month} there', { month: month.label });
  return '<span data-testid="pe-choose-' + esc(month.month) + '-' + esc(view) + '">' + esc(words) + '</span>';
}
/** why a step is there and, on the same line, the month to choose on the page it opens */
function periodEndWhy(detail, month, view) {
  var there = periodEndChoose(month, view, !!detail);
  var why = [detail ? esc(detail) : '', there].filter(Boolean).join('; ');
  return why ? '<small>' + why + '</small>' : '';
}
/** what a cell says where the server's answer is missing: never a blank a person could read as done */
const periodEndUnknown = () => '<span class="muted">' + esc(tx('not known yet')) + '</span>';
/** the word of a part of a month ({ state, words } · { count, words } from the server): no words and no state or count of none = not known yet; a part that has nothing to say = a dash */
function periodEndSaid(part) {
  if (part && part.words) return '<span class="pe-' + esc(String(part.state || 'plain')) + '">' + esc(part.words) + '</span>';
  return part && (part.state || part.count === 0) ? '–' : periodEndUnknown();
}
/** the month lock in a word, only as the server says it */
function periodEndLockWord(lock) {
  var word = lock && lock.state === 'locked' ? tx('locked') : (lock && lock.state === 'open' ? tx('open') : '');
  return word ? '<span class="pe-' + esc(lock.state) + '">' + esc(word) + '</span>' : periodEndUnknown();
}
/** the list's columns: the month, its entries, then the server's words for the bank, what is left to clear up, the tax return and the lock, and what comes next */
function periodEndColumns() {
  return [
    { key: 'month', label: tx('Month'), prio: 1, w: 90, minw: 110, keep: true, html: true, value: function (m) { return m.month; }, cell: function (m) { return '<b>' + esc(m.label || m.month) + '</b>'; } },
    { key: 'entries', label: tx('Entries'), prio: 3, w: 70, minw: 80, num: true, keep: true, html: true, value: function (m) { return m.entries; }, cell: function (m) { return typeof m.entries === 'number' ? esc(String(m.entries)) : periodEndUnknown(); } },
    { key: 'bank', label: tx('Bank'), prio: 3, w: 110, minw: 125, keep: true, html: true, cell: function (m) { return periodEndSaid(m.bank); } },
    { key: 'clear', label: tx('To clear up'), prio: 3, w: 160, stretch: true, minw: 120, keep: true, html: true, cell: function (m) { return periodEndSaid(m.clear_up); } },
    { key: 'tax', label: (typeof returnWordNow === 'function' && returnWordNow()) || tx('Tax return') /* the shop's own word, the one the menu uses: BAS, VAT return */, prio: 2, w: 150, minw: 130, keep: true, html: true, cell: function (m) { return periodEndSaid(m.tax); } },
    { key: 'lock', label: tx('Month lock'), prio: 2, w: 90, keep: true, html: true, cell: function (m) { return periodEndLockWord(m.lock); } },
    { key: 'next', label: tx('Next'), prio: 1, w: 100, keep: true, html: true, cell: function (m) { return m.next ? '<span class="pe-' + esc(m.state) + '">' + esc(m.next) + '</span>' : periodEndUnknown(); } }
  ];
}
/** this seat's menu holds the page a step opens (an adviser or auditor acting for a shop has not all of them): a button never leads to a page that is not there */
const periodEndMayOpen = (view) => typeof MENU_VIEWS === 'undefined' || MENU_VIEWS.some(function (one) { return one[0] === view; });
/** a step that cannot be done while its month is locked carries, as its button, the way to open that month again: the reason stands and the button is live */
const periodEndOpensAgain = (step) => step.key !== 'lock' && !!step.action && step.action.view === 'lock';
/** the step's one button: greyed with the server's reason when it cannot be pressed yet; none where the step has nothing to open */
function periodEndButton(month, step, action, greyed) {
  if (!action) return '';
  var press = greyed ? ' disabled title="' + esc(greyed) + '"' : ' data-pe-view="' + esc(action.view) + '" data-pe-month="' + esc(month.month) + '"';
  return '<button type="button" data-cbsid="BKS036-B01" class="btn' + (step.state === 'now' ? ' supact-pri' : '') + '" data-testid="pe-go-' + esc(month.month) + '-' + esc(step.key) + '"' + press + '>' + esc(action.label) + '</button>';
}
/** what the step says: what it is, why, the server's reason, and whose it is where this seat has not the page */
function periodEndStepSays(month, step, shown) {
  var theirs = shown.theirs && step.state !== 'done' ? '<small data-testid="pe-theirs-' + esc(month.month) + '-' + esc(step.key) + '">' + esc(tx('The shop does this')) + '</small>' : '';
  var chooseOn = shown.action && !shown.blocked && step.state !== 'done' ? shown.action.view : '';
  return '<span>' + esc(step.title) + periodEndWhy(step.detail, month, chooseOn) + (shown.blocked ? '<small>' + esc(shown.blocked) + '</small>' : '') + theirs + '</span>';
}
/** one step: its number, the server's sentence, and its one button */
function periodEndStep(month, step, index) {
  var theirs = !!step.action && !periodEndMayOpen(step.action.view);
  var shown = theirs ? { action: null, blocked: '', theirs: true } : { action: step.action, blocked: step.blocked_why || '', theirs: false };
  var greyed = periodEndOpensAgain(step) ? '' : shown.blocked;
  return (
    '<li class="pe-step pe-' + esc(step.state) + '" data-testid="pe-step-' + esc(month.month) + '-' + esc(step.key) + '"><b>' + (step.state === 'done' ? '✓' : index + 1) + '</b>' +
    periodEndStepSays(month, step, shown) + periodEndButton(month, step, shown.action, greyed) + '</li>'
  );
}
/** a month opened: its steps in the server's order, else the month's own sentence */
function periodEndSteps(month) {
  PERIOD_END.open = month.month;
  var steps = month.steps || [];
  var added = month.lock && month.lock.statement_added_after;
  var said = [month.note && month.note.words, added ? txf('a statement was added on {date}', { date: shopDay(added, 'short') }) : ''].filter(Boolean).join(' · ');
  var note = said ? '<p class="pe-none" data-testid="pe-note-' + esc(month.month) + '">' + esc(said) + '</p>' : ''; /* a month closed without a bank statement keeps its note, and says when one came later */
  if (!steps.length) return note || '<p class="pe-none">' + esc(month.next || tx('not known yet')) + '</p>';
  return note + '<ol class="pe-steps">' + steps.map(function (step, index) { return periodEndStep(month, step, index); }).join('') + '</ol>';
}
/** a step's button: the page we have today for it, by its own address (so Back comes here again), on the month of the step where that page can take one */
function periodEndOpen(view, monthKey) {
  var month = ((PERIOD_END.reply && PERIOD_END.reply.months) || []).filter(function (one) { return one.month === monthKey; })[0];
  PERIOD_END.picked = month ? { view: view, month: month } : null;
  PERIOD_END.from = view;
  periodEndKeep(monthKey);
  location.hash = view;
}
/** the way back on the page a step opened is way-back.js's (CBBack), never a second button here; any other page forgets the step */
function periodEndLeft(view) {
  if (view === PERIOD_END.from) return;
  if (view !== 'periodend') PERIOD_END.picked = null;
  PERIOD_END.from = '';
}
/* one listener for every button of the page: what to open stands in the button's own data, never in a handler's text */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', function (event) {
    if (!event.target.closest) return;
    var go = event.target.closest('[data-pe-view]');
    if (go) periodEndOpen(go.getAttribute('data-pe-view'), go.getAttribute('data-pe-month'));
  }, true);
}
if (window.BK && window.BK.onTab) {
  var periodEndChrome = window.BK.onTab;
  window.BK.onTab = function (view) {
    periodEndChrome(view);
    periodEndLeft(view);
  };
}
/** the year's chooser and the server's one line about the year */
function periodEndHead(reply) {
  var years = reply.years || [];
  var options = years.map(function (year) {
    return '<option value="' + esc(year.key) + '"' + (year.key === reply.fiscal_year ? ' selected' : '') + '>' + esc(year.label) + '</option>';
  }).join('');
  return (
    '<div class="pe-head">' + (years.length > 1 ? '<select data-testid="pe-year" data-cbsid="BKS036-I01" aria-label="' + esc(tx('Year')) + '" onchange="periodEndPage(document.getElementById(\'bk_body\'), this.value)">' + options + '</select>' : '') +
    '<span class="muted" data-testid="pe-summary">' + esc(reply.summary || '') + '</span></div><div id="pe_months" data-testid="pe-months"></div>' + periodEndOthers()
  );
}
/** the tax page is left out where the menu leaves it out: a shop that said it is not registered (accounts-page-chrome.js taxNavHid) */
const periodEndOwed = (view) => view !== 'gstclose' || typeof taxNavHid !== 'function' || !taxNavHid('periodend');
/** with the short menu on, the six old entries have left the menu: they open from here, under the months, so none is lost when no step names it */
function periodEndOthers() {
  if (typeof placeHides !== 'function') return '';
  var links = ['lock', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose'].filter(placeHides).filter(periodEndOwed).map(function (view) {
    var entry = MENU_VIEWS.filter(function (one) { return one[0] === view; })[0];
    if (!entry) return '';
    return '<button type="button" class="btn" data-cbsid="BKS036-B03" data-testid="pe-open-' + view + '" data-pe-view="' + esc(view) + '" data-pe-month="">' + esc(view === 'gstclose' ? tx(entry[1]) : (TITLES[view] || tx(entry[1]))) + '</button>';
  }).join('');
  return links ? '<div class="pe-head" data-testid="pe-others">' + links + '</div>' : '';
}
/** the page: one read, the months in the shared list, the first month that waits opened on its steps; a failed read says so in words and can be tried again */
async function periodEndPage(body, yearKey) {
  var kept = periodEndKept();
  PERIOD_END.fy = yearKey || kept.peYear || '';
  PERIOD_END.open = '';
  try {
    PERIOD_END.reply = await api('booksPeriodEnd', { query: PERIOD_END.fy ? { fy: PERIOD_END.fy } : {} });
  } catch (failure) {
    body.innerHTML = scrErr(failure, tx('the months of the year'), 'periodEndPage(document.getElementById(\'bk_body\'), PERIOD_END.fy)');
    return;
  }
  var reply = PERIOD_END.reply;
  if (typeof navPaint === 'function') navPaint('periodend'); /* the read is here, so the shop's tax word is too: the menu says it as this page does */
  body.innerHTML = periodEndHead(reply);
  periodEndOpenMonth(periodEndList(), reply.months || [], kept.peMonth);
}
/** the year's months as one list */
function periodEndList() {
  CBList.reset && CBList.reset('periodend');
  return CBList.mount(document.getElementById('pe_months'), {
    key: 'periodend',
    t: tx,
    tools: { bar: false }, /* one year's months: nothing to search, sort or download here */
    defaultCols: ['month', 'entries', 'bank', 'clear', 'tax', 'lock', 'next'], /* the whole line of a month: none left for a chooser nobody sees */
    rows: function () { return PERIOD_END.reply.months || []; },
    id: function (month) { return month.month; },
    rowTid: function (month) { return 'pe-month-' + month.month; },
    columns: periodEndColumns(),
    next: periodEndSteps,
    empty: { title: tx('No months yet') }
  });
}
/** the month left open last time stands open again, else the first one waiting */
function periodEndOpenMonth(list, months, last) {
  var shown = months.filter(function (month) { return month.month === last; })[0] || months.filter(function (month) { return month.state === 'waiting'; })[0];
  if (shown && list && list.open) list.open(shown.month, true);
}
if (window.CBPlaces) CBPlaces.add('periodend', function (body) { return periodEndPage(body); });
