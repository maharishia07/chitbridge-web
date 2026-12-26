/* app/cap-books-risk.js — CB ACCOUNTS › RISK & COMPLIANCE: what is late, short or to look at in five kinds, one read, painted (REQ-RISK-COMPLIANCE step 1).
 * CARD 21-compliance-attestation-and-trade/README
 *
 * ⭐ ONE CALCULATION: every count, amount and date is the server's — GET /api/books/risk (api lib/risk-view) and, in the popup, the Dues list's own GET /api/books/dues?late=. This page adds and rounds nothing.
 * ⭐ NOT LOOKED AT AND FAILED NEVER LOOK CLEAN: a kind the server did not check says so; a failed read says "Could not be read". NOT HERE YET: the unusual bank patterns (read through the helper of "What stands out"), accepted with a reason, a screen for privacy requests.
 * Host globals (accounts.html): api · EP · esc · tx · txf · bkMoney · bkDate · shopDay · show · toast · cbRefusalSaid · CBLocale · CBRiskWords · CBRiskCash (risk-cash-rows.js).
 * OWNS      RISK (this view's state) and the Risk & Compliance view (rkView · rkLoad · rkPaint · rkPop)
 * CALLED BY public/accounts.html (BK.views.risk)
 * FLOW      #risk → rkView() → GET /api/books/risk → five bands → a credit band opens the popup → GET /api/books/dues?finance=1&late=
 * OWNER     cb-compliance
 * RISK      money (a read)
 * ID        BKS031
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksRisk: { m: 'GET', p: '/api/books/risk', ok: 'y' }, paperPutBack: { m: 'POST', p: '/api/governance/compliance/restore', ok: 'y' } /* the owner and the accountant; booksCashflow is named in accounts-shell.js */ });

var RISK = { state: 'loading', answer: null, gen: 0, popup: null, partData: {}, partAsked: {} };
var RK_PAGE = 50; /* the bills of one opened row */
var RK_CASH_DAYS = 30;
/** what a kind with nothing to read says, never a figure */
var RK_NO_DATA = { market: 'Not looked at yet: nothing here compares what you pay with what you sell for.' };
/** how a kind groups its people, said under its name (Dues groups bills, this page groups customers) */
var RK_GROUPED = { credit: (globalThis.CB_SAID || {}).oldestLate }; /* the shared words (day-book-kind.js) */
/** where a kind's one button goes (the screen that owns its figures) */
var RK_OPEN = { credit: ['dues', 'Open Dues'], cash: ['overview', 'Open cash'], operations: ['bank', 'Open Bank'], compliance: ['gstclose', 'Open returns'] };
var RK_RULES = { late: 'Late', supplier_late: 'We pay late', short: 'Cash short', cash_below_zero: 'Cash below zero', bank_unexplained: 'Bank difference not explained', return_overdue: 'Return not closed in the books', over_limit: 'Over the credit limit', privacy_request: 'Privacy request' };
/** a group's own words where the server's say less than the To do does */
var RK_GROUP_WORDS = { return_overdue: 'Returns not closed in the books' };
/** above this width a bill opens beside the page, in a pane that is not a window on top (chit-sheet's own place rule) */
var RK_PANE_OVER = 1100;
/** the groups that open the popup, and the late filter each asks for */
var RK_POPUP = { late: 'any', over_60: 'over_60', '31_60': '31_60', up_to_30: 'up_to_30' };

/** an amount as the books write money, in the currency the answer came in; nothing for no amount */
const rkMoney = (minor) => (minor === null || minor === undefined ? '' : bkMoney(minor, RISK.answer && RISK.answer.currency));
const rkDate = (day) => (typeof shopDay === 'function' ? shopDay(day, 'short') : bkDate(day)); /* 05 Jan 27: the one day writer (helpers.js shopDay), this page writes none itself */
/** a sentence in the small grey type */
const rkHint = (words) => '<p class="hint">' + esc(words) + '</p>';

/** the view's mount: a firm acting for a client is told so and nothing is read */
function rkView(body) {
  body.innerHTML = '<div data-testid="rk" class="rk" data-cbsid="BKS031-P01"></div>';
  if (window.CBBooksActing && CBBooksActing.current()) {
    body.firstChild.innerHTML = '<p class="hint" data-testid="rk-firm">' + esc(tx("Risk & Compliance is for the shop's owner and accountant.")) + '</p>';
    return;
  }
  rkLoad();
}
/** the cash forecast's own answer, or null when it cannot be read */
function rkReadCash() {
  return api('booksCashflow', { query: { days: String(RK_CASH_DAYS) } }).catch((error) => {
    console.warn('risk: cash not read', error);
    return { failed: cbRefusalSaid(error, tx('Could not be read')) };
  });
}
/** the part files of the words that are on, so the first paint has them (books-places.js fetches each once) */
const rkPartFiles = () => (typeof placeLoad === 'function' ? Promise.all(RK_KINDS.map((label) => 'risk-' + label.toLowerCase()).filter(placeOn).map(placeLoad)) : null);
/** the Compliance list is asked for only while its part is switched on: the server reads the papers for nobody else */
const rkAsks = () => (typeof bookForm === 'function' && bookForm('risk-compliance') ? { query: { list: 'compliance' } } : undefined);
/** one read; a newer read wins; a failure is a sentence and a button, never a half page */
async function rkLoad() {
  const generation = ++RISK.gen;
  Object.assign(RISK, { state: 'loading', refused: false });
  rkPaint();
  try {
    const [answer, cash] = await Promise.all([api('booksRisk', rkAsks()), rkReadCash(), rkPartFiles()]);
    if (generation !== RISK.gen) return;
    Object.assign(RISK, rkAnswered(answer, cash));
  } catch (error) {
    if (generation !== RISK.gen) return;
    console.warn('risk: not read', error);
    RISK.refused = error.status === 403; /* a refusal is the server's own sentence and the way home; anything else may be tried again */
    RISK.state = cbRefusalSaid(error, rkRefusedWords(error));
  }
  rkPaint();
}
/** what the page holds after a read: an answer that is not whole is said, never half drawn */
const rkAnswered = (answer, cash) => (CBRiskWords.whole(answer) ? { answer: answer, cash: cash, state: 'ready', partData: {} } : { state: tx('Could not be read') });
/** a refusal in the server's own words; a seat without costs is told what every report tells it */
function rkRefusedWords(error) {
  if (error.data && error.data.code === 'COST_BLIND') return CBRoles.refusal('costs');
  return RISK.refused && error.message ? error.message : tx('Could not be read');
}
/** the heading line: cash. No count of late things here: it would open no list of its own, so nobody could check it */
function rkSummary(summary) {
  return CBRiskWords.parts(summary, { tx, txf, money: rkMoney, date: rkDate }).join(' · '); /* app/risk-words.js: the one set of words, Home's line reads it too */
}
/** what a band says beyond its points: what was looked at and what was not, from its checks (CBRiskWords) */
function rkStateWords(kind, points) {
  if (kind.state === 'not_looked' && RK_NO_DATA[kind.key]) return tx(RK_NO_DATA[kind.key]);
  const said = CBRiskWords.checked(kind, { tx: tx, txf: txf }, points.length);
  if (said) return said;
  if (kind.state === 'failed') return tx('Could not be read');
  return points.length ? '' : tx('Not looked at');
}
/** when a point falls: a return or a privacy request says the day it is or was due, anything else its day */
function rkWhen(point) {
  if (!point.date) return '';
  const day = { date: rkDate(point.date) };
  if (point.rule === 'return_overdue' || (point.rule === 'privacy_request' && point.late)) return txf('was due {date}', day);
  return point.rule === 'privacy_request' ? txf('due {date}', day) : day.date;
}
/** the groups that count customers: their number says what it counts, so 30 is not read as days */
var RK_OF_CUSTOMERS = ['over_60', '31_60', 'up_to_30', 'over_limit'];
/** how many a group counts */
function rkCount(point) {
  if (!point.count) return '';
  return RK_OF_CUSTOMERS.includes(point.rule) ? txn('{count} customer', '{count} customers', point.count) : String(point.count);
}
/** the facts beside a point, in the order they are read; a supplier we pay late says so beside the name */
function rkDetail(point) {
  const facts = [
    point.rule === 'supplier_late' && point.who ? tx(RK_RULES.supplier_late) : '',
    point.form ? point.form + ' ' + point.label : '',
    rkWhen(point),
    rkCount(point),
    rkMoney(point.amount_minor)
  ];
  return facts.filter(Boolean).join(' · ');
}
/** one point; a customer group is a button that opens its list */
function rkPoint(kind, point) {
  const words = point.who || point.words || tx(RK_RULES[point.rule] || point.rule);
  const inner = '<b>' + esc(words) + '</b> <span class="hint">' + esc(rkDetail(point)) + '</span>';
  const band = kind.key === 'credit' && (point.count || point.amount_minor) ? RK_POPUP[point.rule] : null; /* money of an age opens its list, also where no customer is counted in it */
  if (!band) return '<li><span>' + inner + '</span></li>';
  return '<li><button type="button" class="btn" data-rk-pop="' + esc(band) + '" data-cbsid="BKS031-B02">' + inner + '</button></li>';
}
const rkCashLine = (words, value) => '<li><b>' + esc(words) + '</b> <span class="hint">' + esc(value) + '</span></li>';
/** the lowest day or the shortfall, in the Overview's own words (mis-charts cashWords: cents, translated) */
function rkCashSentence(cash) {
  const words = MC.cashWords(cash,{ tx: tx, money: bkMoney, date: rkDate, cur: cash.currency });
  return words ? '<li>' + esc(words) + '</li>' : '';
}
/** the cash band's own lines: GET /cashflow as it answers it (nothing added or worked out here) */
function rkCashLines(cash) {
  if (!cash || cash.failed) return '<li class="hint">' + esc((cash && cash.failed) || tx('The cash figures could not be read')) + '</li>';
  const left = cash.uncounted && cash.uncounted.words;
  return rkCashLine(tx('Today'), rkMoney(cash.opening_minor)) +
    rkCashLine(tx('Coming in'), rkMoney(cash.in_minor) + ' · ' + txf('next {n} days', { n: cash.days })) +
    rkCashLine(tx('Going out'), rkMoney(cash.out_minor) + ' · ' + txf('next {n} days', { n: cash.days })) +
    rkCashSentence(cash) +
    (left ? '<li class="hint">' + esc(left) + '</li>' : '');
}
/** the points of a band: the named items, else the groups; over the credit limit is no named item, so it stands beside the names; the cash shortfall is already a cash line */
function rkBandPoints(kind) {
  const items = kind.items;
  const groups = kind.groups.map((group) => Object.assign({}, group, { words: tx(RK_GROUP_WORDS[group.rule] || group.words) }));
  const points = items.length ? items.concat(groups.filter((group) => group.rule === 'over_limit')) : groups;
  return kind.key === 'cash' ? points.filter((point) => point.rule !== 'short') : points;
}
/** the name column: the kind, how it groups, and its amount */
function rkKindHead(kind) {
  const grouped = RK_GROUPED[kind.key];
  return '<div class="rk-kind"><b>' + esc(tx(kind.label)) + '</b>' + (kind.amount_minor ? '<span>' + esc(rkMoney(kind.amount_minor)) + '</span>' : '') +
    (grouped ? '<span class="hint">' + esc(tx(grouped)) + '</span>' : '') + '</div>';
}
var RK_ARROW = ' <span aria-hidden="true">↗</span>';
/** the house mark, and what makes a link open beside this page: a real link, so the middle button and the keyboard work */
const rkNewTab = (href) => 'href="' + esc(href) + '" target="_blank" rel="noopener" title="' + esc(tx('Opens in a new tab')) + '"';
/** the kind's one button to the screen that owns its figures; none for a kind without a screen */
function rkOpenLink(key) {
  const open = RK_OPEN[key];
  return open ? '<a class="btn" data-rk-go="' + open[0] + '" data-cbsid="BKS031-B01" ' + rkNewTab('/accounts.html#' + open[0]) + '>' + esc(tx(open[1])) + RK_ARROW + '</a>' : '';
}
/** the plain lines of a band: the cash read's own, the server's points, then what there is to say */
const rkBandLines = (kind, points, said) => (kind.key === 'cash' ? rkCashLines(RISK.cash) : '') + points.map((point) => rkPoint(kind, point)).join('') + (said ? '<li class="hint">' + esc(said) + '</li>' : '');
/** one of the five bands; `table` is what a switched-on part drew for it, standing where the plain lines stand */
function rkBand(kind, table, top) { /* top: what a part puts above the lines */
  const points = rkBandPoints(kind);
  const cashSays = kind.key === 'cash' && kind.state === 'looked' && !!RISK.cash; /* the cash lines already say something: no "Nothing open" under them */
  const said = cashSays && !points.length ? '' : rkStateWords(kind, points);
  const part = (top || '') + (table ? '<div class="rk-cash-part">' + table + '</div>' : '');
  const lines = table ? '' : rkBandLines(kind, points, said);
  return '<section class="card rk-band' + (table ? ' rk-wide' : '') + (kind.state === 'not_looked' ? ' rk-off' : '') + '" data-testid="rk-' + esc(kind.key) + '" data-state="' + esc(kind.state) + '">' +
    rkKindHead(kind) + part + '<ul class="rk-points">' + lines + '</ul>' +
    rkOpenLink(kind.key) + '</section>';
}
/** what a part is given: the server's entry for its kind, its own read if it has one, and the page's writers */
function rkPartContext(part, kind) {
  const own = part.load ? RISK.partData[part.key] || {} : { data: kind.key === 'cash' || kind.key === 'compliance' ? RISK.cash : null }; /* the cash read carries the tax line too */
  return { kind: kind, answer: RISK.answer, data: own.data, failed: own.failed, say: { tx: tx, txf: txf, esc: esc, money: rkMoney, date: rkDate } };
}
/** a part with its own read that has not answered yet */
const rkStillReading = (part) => !!part.load && !RISK.partData[part.key];
/** one tile of a switched-on part */
function rkTile(part, kind) {
  const said = rkStillReading(part) ? { big: tx('Being read'), under: '' } : CBRiskParts.tile(part, rkPartContext(part, kind));
  return said ? '<div class="card rk-tile" data-testid="rk-tile-' + esc(part.key) + '"><b>' + esc(tx(part.title)) + '</b><strong' + (said.bad ? ' class="rk-neg"' : '') + '>' + esc(said.big) + '</strong><span class="hint">' + esc(said.under) + '</span></div>' : '';
}
/** the switched-on parts of this page */
const rkParts = () => (typeof CBRiskParts === 'undefined' ? [] : CBRiskParts.shown({}));
/** the tiles on top and the five bands; with no part switched on the page is the plain one */
function rkReadyHtml() {
  const rkDrawn = (kind) => !/^(operations|market)$/.test(kind.key) || typeof placeOn !== 'function' || placeOn('risk-' + kind.key); /* a word that is off draws nothing of its part */
  const parts = rkParts(), kinds = RISK.answer.kinds;
  const tiles = parts.map((part) => { const kind = kinds.find((one) => one.key === part.key); return kind ? rkTile(part, kind) : ''; }).join('');
  const bands = kinds.filter(rkDrawn).map((kind) => {
    const part = parts.find((one) => one.key === kind.key);
    return rkBand(kind, part && !rkStillReading(part) ? CBRiskParts.body(part, rkPartContext(part, kind)) : '', part && CBRiskParts.above(part, rkPartContext(part, kind)));
  }).join('');
  const first = parts.length && typeof CBRiskFirst !== 'undefined' ? CBRiskFirst.html(RISK.answer, { tx: tx, txf: txf, esc: esc, money: rkMoney, date: rkDate }) : '';
  return '<p data-testid="rk-summary">' + esc(rkSummary(RISK.answer.summary)) + '</p>' + first + (tiles ? '<div class="rk-tiles">' + tiles + '</div>' : '') + bands;
}
/** after the paint: each part with its own read asks once, so the other bands never wait for it */
function rkLoadParts() {
  if (RISK.state !== 'ready') return;
  const generation = RISK.gen;
  rkParts().filter((part) => part.load && RISK.partAsked[part.key] !== generation).forEach((part) => {
    RISK.partAsked[part.key] = generation;
    const kind = RISK.answer.kinds.find((one) => one.key === part.key);
    const keep = (own) => {
      if (generation !== RISK.gen) return;
      RISK.partData[part.key] = own;
      rkPaint();
    };
    new Promise((resolve) => resolve(part.load(rkPartContext(part, kind)))).then((data) => keep({ data: data })).catch((error) => {
      console.warn('risk part ' + part.key + ': not read', error);
      keep({ failed: cbRefusalSaid(error, tx('Could not be read')) });
    });
  });
}
/** the five names, shown while the read is away: no figure, never a nought */
var RK_KINDS = ['Credit', 'Cash', 'Operations', 'Market', 'Compliance'];
/** one band before its answer */
const rkWaiting = (label) => '<section class="card rk-band" data-testid="rk-waiting"><div class="rk-kind"><b>' + esc(tx(label)) + '</b></div><ul class="rk-points"><li class="hint">' + esc(tx('Looking…')) + '</li></ul></section>';
/** what the page holds for its state: reading, a failure with a button, or the heading and the bands */
function rkPageHtml() {
  if (RISK.state === 'loading') return RK_KINDS.map(rkWaiting).join('');
  if (RISK.state === 'ready') return rkReadyHtml();
  const next = RISK.refused ? '<a class="btn" href="index.html" data-cbsid="BKS031-B10">' + esc(tx('Back to Home')) + '</a>' : '<button type="button" class="btn" data-rk-retry data-cbsid="BKS031-B04">' + esc(tx('Try again')) + '</button>';
  return '<p class="hint" data-testid="rk-failed">' + esc(RISK.state) + '</p>' + next;
}
/** paint the page where it is mounted */
function rkPaint() {
  const host = document.querySelector('[data-testid="rk"]');
  if (!host) return;
  host.innerHTML = rkPageHtml();
  rkLoadParts();
  host.onclick = rkPress;
}
/** the page's presses */
function rkPress(event) {
  const press = event.target.closest('button');
  if (!press) return;
  if (press.hasAttribute('data-rk-retry')) rkLoad();
  else if (press.dataset.rkPop) rkPop(press.dataset.rkPop);
}

/* ── the popup: the house list (CBList) over the Dues list's own answer with the late filter; its head is the server's, over everything that
   matched. A row opens to the phone, a message, the CRM record and the party's bills; a bill opens on its own sheet (chit-sheet). The server does
   the search and the late band; it has no order by late money, so every matched customer is read and the order chosen is put on the whole list. ── */
/** the late bands as the Dues list's own ?late= names them */
var RK_BANDS = [['over_60', 'Over 60 days'], ['31_60', '31–60 days'], ['up_to_30', '0–30 days']]; /* the age words of the Dues boxes */
/** a row's late money on the customer side, as the server gave it */
const rkLateOf = (row) => (row.needs && row.needs.overdue_minor) || 0;
/** the popup's fixed frame: the house sheet's head, body and foot */
function rkPopFrame() {
  const close = esc(tx('Close'));
  return '<div class="mhd"><span class="t" data-rk-head></span><button type="button" class="mx" data-rk-close data-cbsid="BKS031-B03" aria-label="' + close + '" title="' + close + '">✕</button></div>' +
    '<div class="mbody"><div class="rk-two"><div data-rk-view></div><div data-rk-list></div></div></div>' +
    '<div class="mfoot"><button type="button" data-rk-csv data-cbsid="BKS031-B06">' + esc(tx('Download')) + '</button></div>';
}
/** the page's one notice stands inside our window while it is open: outside it, a modal window hides it */
function rkNoticeIn(node) {
  if (typeof toastHost === 'function') node.appendChild(toastHost(false));
}
/** the customer's own oldest bill: a party on both lists has a netted oldest_due beside it */
const rkOldestDue = (row) => row.customer_oldest_due || row.oldest_due;
/** days past due as the server counted them; nothing for a bill not yet due */
const rkDaysWords = (days) => (days ? txf(days === 1 ? '{n} day' : '{n} days', { n: days }) : '');
/** the list's columns; a list of one age says each customer's money of that age beside all that is late */
function rkCols(band) {
  return [
    { key: 'name', label: tx('Customer'), prio: 1, sort: 'name', w: 280, html: true, cell: (row) => esc(row.name || '') },
    { key: 'oldest', label: tx('Oldest bill due'), prio: 2, sort: 'oldest', w: 150, cell: (row) => (rkOldestDue(row) ? rkDate(rkOldestDue(row)) : '') },
    { key: 'days', label: tx('Days late'), prio: 1, sort: 'days', dir0: -1, w: 110, num: true, cell: (row) => rkDaysWords(row.days_late) },
    band !== 'any' && { key: 'age', label: tx('Amount'), prio: 1, sort: 'amount', dir0: -1, w: 160, num: true, keep: true, cell: (row) => rkMoney(row.age_minor) },
    { key: 'late', label: band === 'any' ? tx('Amount') : tx('Late in all'), prio: 1, sort: band === 'any' ? 'amount' : 'late', dir0: -1, w: 160, num: true, keep: true, cell: (row) => rkMoney(rkLateOf(row)) }
  ].filter(Boolean);
}
/** the orders offered; the first press on "Late" already shows the biggest first */
function rkSorts(band) {
  const aged = !!band && band !== 'any'; /* "amount" is the money shown: of the age asked, else all that is late */
  return [
    { key: 'amount', label: tx('Amount'), cmp: bkSortBy(aged ? (row) => row.age_minor : rkLateOf, true) },
    aged && { key: 'late', label: tx('Late in all'), cmp: bkSortBy(rkLateOf, true) },
    { key: 'name', label: tx('Customer'), cmp: bkSortBy((row) => row.name || '') },
    { key: 'oldest', label: tx('Oldest bill due'), cmp: bkSortBy((row) => rkOldestDue(row) || '9999') },
    { key: 'days', label: tx('Days late'), cmp: bkSortBy((row) => row.days_late || 0, true) }
  ].filter(Boolean);
}
/** the matched rows in the order chosen */
function rkOrdered(popup) {
  const sorts = rkSorts(popup.band), chosen = sorts.find((one) => one.key === popup.sort.key) || sorts[0];
  const rows = popup.rows.slice().sort(chosen.cmp);
  return popup.sort.dir === -1 ? rows.reverse() : rows;
}
/** what CBList is given */
function rkListOptions(popup) {
  return {
    key: 'rk-late',
    t: tx,
    store: { get: () => null, set: () => {} } /* the order starts at biggest first each time */,
    fill: false /* the sheet's body scrolls, not the window */,
    sortDefault: { key: 'amount', dir: -1 } /* biggest first, shown as the other lists show a descending order */,
    preset: { filt: popup.band === 'any' ? {} : { band: popup.band } },
    rows: [],
    state: () => popup.state,
    error: () => ({ title: popup.failed }),
    onRetry: () => rkPopLoad(),
    id: (row) => row.party_id,
    rowTid: (row) => 'rk-party-' + row.party_id,
    columns: () => rkCols(popup.band),
    cardMax: 3 /* on a phone the date is the field left out */,
    sorts: rkSorts(popup.band),
    search: (row) => row.name || '',
    filters: [{ key: 'band', label: tx('How late'), all: tx('Any'), options: RK_BANDS.map((band) => ({ v: band[0], label: tx(band[1]) })) }],
    remote: { filters: true, total: () => popup.total, onQuery: rkQueried },
    next: (row) => rkNext(popup, row),
    csv: (rows) => rkCsv(popup, rows),
    empty: { title: tx('No customer is late.') }
  };
}
/** open the late list of one band */
function rkPop(band) {
  if (rkAlreadyOpen()) return;
  const dialog = document.createElement('dialog');
  dialog.setAttribute('data-testid', 'rk-pop');
  dialog.setAttribute('data-cbsid', 'BKS031-P02');
  dialog.setAttribute('data-pop', 'POP225');
  dialog.className = 'sheet rk-pop';
  dialog.innerHTML = rkPopFrame();
  document.body.appendChild(dialog);
  const popup = (RISK.popup = { dialog: dialog, band: band, q: '', all: {}, head: [], sort: { key: 'amount', dir: -1 }, rows: [], total: 0, state: 'loading', failed: '', gen: 0, away: false, list: null });
  dialog.addEventListener('close', () => {
    rkNoticeIn(document.body);
    if (!popup.away) dialog.remove();
  });
  dialog.onclick = rkPopPress;
  dialog.onkeydown = (event) => { if (event.key === 'Enter' && event.target.matches('tr[data-rk-bill]')) event.target.click(); };
  dialog.showModal();
  rkNoticeIn(dialog);
  CBList.reset('rk-late');
  popup.list = CBList.mount(dialog.querySelector('[data-rk-list]'), rkListOptions(popup));
  rkPopLoad();
}
/** a press in the list's search, filter or order: the search and the band are asked of the server again, an order alone is not */
function rkQueried(query) {
  const popup = RISK.popup, band = [].concat(query.filt.band || [])[0] || 'any';
  if (query.sort) popup.sort = query.sort;
  if (query.q === popup.q && band === popup.band) return popup.list.refresh(rkShown(popup));
  Object.assign(popup, { q: query.q, band: band });
  rkPopLoad();
}
/** what each press inside the popup does, by the attribute the pressed thing carries */
var RK_ACTS = {
  rkClose: () => RISK.popup.dialog.close(),
  rkCsv: () => rkCsv(RISK.popup, rkOrdered(RISK.popup)),
  rkAs: (which) => CBRiskCalendar.choose(RISK.popup, which), /* List or Calendar */
  rkMessage: (id, press) => bkRemind(id, press), /* the reminder is a window on top of ours; with no open bill, ours stays and says why */
  rkBill: (chit) => rkAway(chit)
};
/** the popup's presses */
function rkPopPress(event) {
  const press = event.target.closest('button, a, tr[data-rk-bill]');
  if (!press) return;
  const act = Object.keys(press.dataset).find((name) => RK_ACTS[name]);
  if (act) RK_ACTS[act](press.dataset[act], press);
}
/** a bill opens on top of ours. On a wide screen it opens in a pane beside the page, which would lie under our window: there ours steps aside and comes back, scrolled where it was, when the bill's own sheet closes */
function rkAway(chit) {
  if (window.innerWidth <= RK_PANE_OVER) return openChitSheet(chit);
  const popup = RISK.popup, body = popup.dialog.querySelector('.mbody'), scrolled = body.scrollTop;
  popup.away = true;
  popup.dialog.close();
  const comeBack = (event) => {
    if (event.target.id !== 'chitsheet' || !popup.away) return; /* a question closed inside the pane is not the bill closing */
    document.removeEventListener('close', comeBack, true);
    popup.away = false;
    popup.dialog.showModal();
    rkNoticeIn(popup.dialog);
    body.scrollTop = scrolled;
  };
  document.addEventListener('close', comeBack, true);
  openChitSheet(chit);
}
/** a failed read of an opened row, as the words to show in its place */
function rkLineFailed(error) {
  console.warn('risk popup: line not read', error);
  return { failed: cbRefusalSaid(error, tx('Could not be read')) };
}
/** why a bill typed in Accounts opens to nothing */
const rkNoItems = () => tx('Typed in Accounts: its items were not kept.');
/** one bill of an opened row; a bill typed in Accounts has no items to open. `said`: the reason already stands above all of them */
function rkBill(bill, said) {
  const kept = bill.chit_id ? ' data-rk-bill="' + esc(bill.chit_id) + '" tabindex="0"' : '';
  const due = bill.due_date ? txf('due {date}', { date: rkDate(bill.due_date) }) : '';
  const lateBy = bill.overdue ? txf(bill.days_overdue === 1 ? '{n} day late' : '{n} days late', { n: bill.days_overdue }) : '';
  const row = '<tr' + kept + '><td>' + esc(bill.bill_no || (bill.date ? rkDate(bill.date) : '')) + '</td><td class="hint">' + esc(due) + '</td><td class="hint">' + esc(lateBy) + '</td><td class="num">' + esc(rkMoney(bill.owed_minor)) + '</td></tr>';
  return bill.chit_id || said ? row : row + '<tr><td colspan="4" class="hint">' + esc(rkNoItems()) + '</td></tr>';
}
/** one page of a customer's late bills (the server picks them: the reason "overdue", most days late first) */
function rkLateBills(id, page) {
  const query = { side: 'customer', tab: 'open', why: 'overdue', sort: 'days', limit: String(RK_PAGE), page: String(page) };
  return api('booksPartyBills', { params: { id: id }, query: query }).catch((error) => rkLineFailed(error));
}
/** money of this customer that is not yet due, on its own quiet line: the server's band, never part of the late sum */
function rkNotDue(list) {
  const later = list.bands && list.bands.not_due;
  return later ? rkHint(txf('Not yet due: {amount}', { amount: rkMoney(later) })) : '';
}
/** more late bills than one page: how many are shown of how many, and the house pair of page buttons */
function rkBillsPager(list) {
  if (!list.next && !(list.page > 1)) return '';
  const to = (page) => 'rkBillsPage(this,' + page + ')';
  return rkHint(txf('Showing {shown} of {total} late bills', { shown: list.bills.length, total: list.total })) +
    CBList.pager({ prev: { label: tx('Previous'), tid: 'rk-bills-prev', act: to(list.page - 1), off: !(list.page > 1) }, next: { label: tx('Next'), tid: 'rk-bills-next', act: to(list.next), off: !list.next } });
}
/** the late bills of an opened row under the row's own late sum, or why they are not shown */
function rkBills(row, list) {
  if (list.failed) return rkHint(list.failed);
  const id = String(row.party_id);
  const bills = list.bills || [];
  const none = bills.length > 0 && bills.every((bill) => !bill.chit_id);
  return '<div data-rk-bills-box="' + esc(id) + '"><p><b>' + esc(txf('{amount} late', { amount: rkMoney(rkLateOf(row)) })) + '</b></p>' + (none ? rkHint(rkNoItems()) : '') +
    '<table class="tbl rk-bills"><tbody>' + bills.map((bill) => rkBill(bill, none)).join('') + '</tbody></table>' + rkBillsPager(list) + rkNotDue(list) + '</div>';
}
/** another page of an opened row's late bills, in place */
async function rkBillsPage(button, page) {
  const box = button.closest('[data-rk-bills-box]');
  const id = box.getAttribute('data-rk-bills-box');
  const list = await rkLateBills(id, page);
  const row = RISK.popup && RISK.popup.rows.find((one) => String(one.party_id) === id);
  if (box.isConnected && row) box.outerHTML = rkBills(row, list);
}
/** the call link, or why there is none */
function rkPhone(record) {
  if (!record.phone) return '<span class="hint">' + esc(record.failed || tx('No phone number')) + '</span>';
  return '<a class="cbl-tbtn" href="tel:' + esc(String(record.phone).replace(/\s+/g, '')) + '" data-testid="rk-call" data-cbsid="BKS031-B09">' + esc(tx('Call')) + ' ' + esc(record.phone) + '</a>';
}
/** what a row opens to: the party's contact and its open bills, read when it is opened */
async function rkNext(popup, row) {
  const id = String(row.party_id);
  const [record, bills] = await Promise.all([
    api('crmParty', { params: { id: id } }).catch((error) => rkLineFailed(error)),
    rkLateBills(id, 1)
  ]);
  return '<div data-testid="rk-line">' + rkPhone(record) +
    (typeof bkMayRemind !== 'function' || bkMayRemind() ? ' <button type="button" class="cbl-tbtn" data-rk-message="' + esc(id) + '" data-testid="rk-message" data-cbsid="BKS031-B07">' + esc(tx('Message')) + '</button>' : '') +
    ' <a class="cbl-tbtn" data-rk-crm="' + esc(id) + '" data-cbsid="BKS031-B08" ' + rkNewTab('/crm.html#/party/' + encodeURIComponent(id)) + '>' + esc(tx('Open in CRM')) + RK_ARROW + '</a>' + rkBills(row, bills) + '</div>';
}
/** which late list this is, in the words of the group or the filter that chose it */
function rkPopTitle(band) {
  const chosen = RK_BANDS.find((one) => one[0] === band);
  return tx(chosen ? chosen[1] : 'All late customers');
}
/** under the title, the server's own count and total; a search says how many of the group it found; a seat without costs is told no figure */
function rkPopCount(popup, answer) {
  if (answer.late_count === null) return tx('Late money');
  const aged = popup.band !== 'any', all = popup.all[popup.band], found = aged ? answer.age_count : answer.late_count;
  const count = popup.q && all !== undefined ? txf('{found} of {count} customers', { found: found, count: all }) : txn('{count} customer', '{count} customers', found);
  return count + ' · ' + (aged ? txf('{amount} in bills of this age', { amount: rkMoney(answer.age_total_minor) }) : txf('{amount} late in all', { amount: rkMoney(answer.late_total_minor) })); /* the server's sum of what the list shows */
}
/** the window's two head lines, kept for the download */
function rkPopHead(popup, answer) {
  if (!popup.q) popup.all[popup.band] = popup.band === 'any' ? answer.late_count : answer.age_count;
  const whose = CBBooksSheet.line(txf('late on {date}', { date: shopDay(RISK.answer.as_of) }), RISK.answer.currency);
  popup.head = [whose, rkPopTitle(popup.band), rkPopCount(popup, answer)];
  popup.dialog.querySelector('[data-rk-head]').innerHTML = esc(popup.head[1]) + '<small class="hint rk-count" data-rk-who>' + esc(popup.head[0]) + '</small><small class="hint rk-count" data-rk-count>' + esc(popup.head[2]) + '</small>';
}
/** every customer the server matches, page after page */
async function rkEveryone(popup) {
  let rows = [], after = null, head = null;
  do {
    const query = Object.assign({ finance: '1', side: 'customer', late: popup.band, limit: '200' }, popup.q ? { q: popup.q } : {}, after ? { after: after } : {});
    const answer = await api('booksDues', { query: query });
    head = head || answer;
    rows = rows.concat(answer.parties);
    after = answer.more ? answer.next : null;
  } while (after);
  return { head: head, rows: rows };
}
/** read what the search and the band ask for; the newer read wins */
async function rkPopLoad() {
  const popup = RISK.popup, generation = ++popup.gen;
  try {
    const found = await rkEveryone(popup);
    if (generation !== popup.gen) return;
    Object.assign(popup, { rows: found.rows, total: found.rows.length, state: null });
    rkPopHead(popup, found.head);
  } catch (error) {
    if (generation !== popup.gen) return;
    console.warn('risk popup: not read', error);
    Object.assign(popup, { state: 'error', failed: cbRefusalSaid(error, tx('Could not be read')) });
  }
  if (typeof CBRiskCalendar !== 'undefined') CBRiskCalendar.inWindow(popup, { tx: tx, txf: txf, esc: esc, money: rkMoney, date: rkDate }); /* first: it clears a picked day */
  popup.list.refresh(rkShown(popup));
}
if (typeof module !== 'undefined') module.exports = { RISK, rkSummary, rkBand, rkBills, rkReadCash };
