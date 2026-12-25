/* app/cap-books-risk.js — CB ACCOUNTS › RISK & COMPLIANCE: what is late, short or to look at in five kinds, one read, painted (REQ-RISK-COMPLIANCE step 1).
 * CARD 21-compliance-attestation-and-trade/README
 *
 * ⭐ ONE CALCULATION: every count, amount and date is the server's — GET /api/books/risk (api lib/risk-view) and, in the popup, the Dues list's own GET /api/books/dues?late=. This page adds and rounds nothing.
 * ⭐ NOT LOOKED AT AND FAILED NEVER LOOK CLEAN: a kind the server did not check says so; a failed read says "Could not be read".
 * NOT HERE YET: the unusual bank patterns (read through the helper of "What stands out"), accepted with a reason, the Home line.
 * Host globals (accounts.html): api · EP · esc · tx · txf · bkMoney · bkDate · show · toast · cbRefusalSaid · OV_FIND_WORDS.
 * OWNS      RISK (this view's state) and the Risk & Compliance view (rkView · rkLoad · rkPaint · rkPop)
 * CALLED BY public/accounts.html (BK.views.risk)
 * FLOW      #risk → rkView() → GET /api/books/risk → five bands → a credit band opens the popup → GET /api/books/dues?finance=1&late=
 * OWNER     cb-compliance
 * RISK      money (a read)
 * ID        BKS031
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksRisk: { m: 'GET', p: '/api/books/risk', ok: 'y' } /* the owner and the accountant */, booksCashflow: { m: 'GET', p: '/api/books/cashflow' } });

var RISK = { state: 'loading', answer: null, gen: 0, popup: null };
var RK_PAGE = 50;
var RK_CASH_DAYS = 30;
/** what a kind with nothing to read says, never a figure */
var RK_NO_DATA = { market: 'Not looked at yet: nothing here compares what you pay with what you sell for.' };
/** a kind that was looked at and holds nothing: it says what was looked at and what is not, never that all is well */
var RK_NONE = {
  credit: 'No customer is late.',
  operations: 'Looked at: cash drawer, bank difference. Nothing to look at today. Stock is not looked at yet.',
  compliance: 'Looked at: returns due, supplier bills with no tax invoice. Nothing open today. Your own registrations and licences are not looked at yet.'
};
/** how a kind groups its people, said under its name (Dues groups bills, this page groups customers) */
var RK_GROUPED = { credit: 'Customers by their oldest late bill' };
/** a point whose figure no screen shows is not shown (privacy requests have no screen yet) */
var RK_NO_SCREEN = ['privacy_request'];
/** where a kind's one button goes (the screen that owns its figures) */
var RK_OPEN = { credit: ['dues', 'Open Dues'], cash: ['overview', 'Open cash'], operations: ['bank', 'Open Bank'], compliance: ['gstclose', 'Open returns'] };
var RK_RULES = { late: 'Late', supplier_late: 'We pay late', short: 'Cash short', cash_below_zero: 'Cash below zero', bank_unexplained: 'Bank difference not explained', return_overdue: 'Return not closed in the books', over_limit: 'Over the credit limit' };
/** a group's own words where the server's say less than the To do does */
var RK_GROUP_WORDS = { return_overdue: 'Returns not closed in the books' };
/** above this width a bill opens beside the page, in a pane that is not a window on top (chit-sheet's own place rule) */
var RK_PANE_OVER = 1100;
var RK_COST_BLIND = 'Your access does not include costs and margins, so this report is hidden.';
/** the groups that open the popup, and the late filter each asks for */
var RK_POPUP = { late: 'any', over_60: 'over_60', '31_60': '31_60', up_to_30: 'up_to_30' };

/** an amount as the books write money, nothing for no amount */
const rkMoney = (minor) => (minor === null || minor === undefined ? '' : bkMoney(minor));
/** is this point shown at all */
const rkShown = (point) => !RK_NO_SCREEN.includes(point.rule);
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
    return null;
  });
}
/** one read; a newer read wins; a failure is a sentence and a button, never a half page */
async function rkLoad() {
  const generation = ++RISK.gen;
  Object.assign(RISK, { state: 'loading', refused: false });
  rkPaint();
  try {
    const answer = await api('booksRisk');
    const cash = await rkReadCash();
    if (generation !== RISK.gen) return;
    Object.assign(RISK, { answer: answer, cash: cash, state: 'ready' });
  } catch (error) {
    if (generation !== RISK.gen) return;
    console.warn('risk: not read', error);
    RISK.refused = error.status === 403; /* a refusal is the server's own sentence and the way home; anything else may be tried again */
    RISK.state = cbRefusalSaid(error, rkRefusedWords(error));
  }
  rkPaint();
}
/** a refusal in the server's own words; a seat without costs is told what every report tells it */
function rkRefusedWords(error) {
  if (error.data && error.data.code === 'COST_BLIND') return tx(RK_COST_BLIND);
  return RISK.refused && error.message ? error.message : tx('Could not be read');
}
/** the heading line: cash. No count of late things here: it would open no list of its own, so nobody could check it */
function rkSummary(summary) {
  return CBRiskWords.parts(summary, { tx, txf, money: rkMoney, date: bkDate }).join(' · '); /* app/risk-words.js: the one set of words, Home's line reads it too */
}
/** what a band says beyond its points: not read, not looked at, or nothing open */
function rkStateWords(kind, points) {
  if (kind.state === 'failed') return tx('Could not be read');
  if (kind.state === 'not_looked') return tx(RK_NO_DATA[kind.key] || 'Not looked at');
  return points.length ? '' : tx(RK_NONE[kind.key] || 'Nothing open');
}
/** when a point falls: a return says the day it was due, anything else its day */
const rkWhen = (point) => (point.rule === 'return_overdue' && point.date ? txf('was due {date}', { date: bkDate(point.date) }) : point.date ? bkDate(point.date) : '');
/** the facts beside a point, in the order they are read; a supplier we pay late says so beside the name */
function rkDetail(point) {
  const facts = [
    point.rule === 'supplier_late' && point.who ? tx(RK_RULES.supplier_late) : '',
    point.form ? point.form + ' ' + point.label : '',
    rkWhen(point),
    point.count ? String(point.count) : '',
    rkMoney(point.amount_minor)
  ];
  return facts.filter(Boolean).join(' · ');
}
/** one point; a customer group is a button that opens its list */
function rkPoint(kind, point) {
  const words = point.who || point.words || tx(RK_RULES[point.rule] || point.rule);
  const inner = '<b>' + esc(words) + '</b> <span class="hint">' + esc(rkDetail(point)) + '</span>';
  const band = kind.key === 'credit' ? RK_POPUP[point.rule] : null;
  if (!band) return '<li><span>' + inner + '</span></li>';
  return '<li><button type="button" class="btn" data-rk-pop="' + esc(band) + '" data-cbsid="BKS031-B02">' + inner + '</button></li>';
}
/** one line of the cash band */
const rkCashLine = (words, value) => '<li><b>' + esc(words) + '</b> <span class="hint">' + esc(value) + '</span></li>';
/** the cash band's own lines: GET /cashflow as it answers it (nothing added or worked out here) */
function rkCashLines(cash) {
  if (!cash) return '<li class="hint">' + esc(tx('The cash figures could not be read')) + '</li>';
  const left = cash.uncounted && cash.uncounted.words;
  return rkCashLine(tx('Today'), rkMoney(cash.opening_minor)) +
    rkCashLine(tx('Coming in'), rkMoney(cash.in_minor) + ' · ' + txf('next {n} days', { n: cash.days })) +
    rkCashLine(tx('Going out'), rkMoney(cash.out_minor) + ' · ' + txf('next {n} days', { n: cash.days })) +
    (cash.words ? '<li>' + esc(cash.words) + '</li>' : '') +
    (left ? '<li class="hint">' + esc(left) + '</li>' : '');
}
/** the points of a band: the named items, else the groups; over the credit limit is no named item, so it stands beside the names; the cash shortfall is already a cash line */
function rkBandPoints(kind) {
  const items = kind.items.filter(rkShown);
  const groups = kind.groups.filter(rkShown).map((group) => Object.assign({}, group, { words: tx(RK_GROUP_WORDS[group.rule] || group.words) }));
  const points = items.length ? items.concat(groups.filter((group) => group.rule === 'over_limit')) : groups;
  return kind.key === 'cash' ? points.filter((point) => point.rule !== 'short') : points;
}
/** the name column: the kind, how it groups, and its amount */
function rkKindHead(kind) {
  const grouped = RK_GROUPED[kind.key];
  return '<div class="rk-kind"><b>' + esc(tx(kind.label)) + '</b>' + (kind.amount_minor ? '<span>' + esc(rkMoney(kind.amount_minor)) + '</span>' : '') +
    (grouped ? '<span class="hint">' + esc(tx(grouped)) + '</span>' : '') + '</div>';
}
/** one of the five bands */
function rkBand(kind) {
  const points = rkBandPoints(kind);
  const said = rkStateWords(kind, points);
  const open = RK_OPEN[kind.key];
  const lines = (kind.key === 'cash' ? rkCashLines(RISK.cash) : '') + points.map((point) => rkPoint(kind, point)).join('') + (said ? '<li class="hint">' + esc(said) + '</li>' : '');
  return '<section class="card rk-band' + (kind.state === 'not_looked' ? ' rk-off' : '') + '" data-testid="rk-' + esc(kind.key) + '" data-state="' + esc(kind.state) + '">' +
    rkKindHead(kind) + '<ul class="rk-points">' + lines + '</ul>' +
    (open ? '<button type="button" class="btn" data-rk-go="' + open[0] + '" data-cbsid="BKS031-B01">' + esc(tx(open[1])) + '</button>' : '') + '</section>';
}
/** the five names, shown while the read is away: no figure, never a nought */
var RK_KINDS = ['Credit', 'Cash', 'Operations', 'Market', 'Compliance'];
/** one band before its answer */
const rkWaiting = (label) => '<section class="card rk-band" data-testid="rk-waiting"><div class="rk-kind"><b>' + esc(tx(label)) + '</b></div><ul class="rk-points"><li class="hint">' + esc(tx('Looking…')) + '</li></ul></section>';
/** what the page holds for its state: reading, a failure with a button, or the heading and the bands */
function rkPageHtml() {
  if (RISK.state === 'loading') return RK_KINDS.map(rkWaiting).join('');
  if (RISK.state === 'ready') return '<p data-testid="rk-summary">' + esc(rkSummary(RISK.answer.summary)) + '</p>' + RISK.answer.kinds.map(rkBand).join('');
  const next = RISK.refused ? '<a class="btn" href="index.html" data-cbsid="BKS031-B10">' + esc(tx('Back to Home')) + '</a>' : '<button type="button" class="btn" data-rk-retry data-cbsid="BKS031-B04">' + esc(tx('Try again')) + '</button>';
  return '<p class="hint" data-testid="rk-failed">' + esc(RISK.state) + '</p>' + next;
}
/** paint the page where it is mounted */
function rkPaint() {
  const host = document.querySelector('[data-testid="rk"]');
  if (!host) return;
  host.innerHTML = rkPageHtml();
  host.onclick = rkPress;
}
/** the page's presses */
function rkPress(event) {
  const press = event.target.closest('button');
  if (!press) return;
  if (press.hasAttribute('data-rk-retry')) rkLoad();
  else if (press.dataset.rkGo) show(press.dataset.rkGo);
  else if (press.dataset.rkPop) rkPop(press.dataset.rkPop);
}

/* ── the popup: the Dues list's own answer with the late filter; its head is the server's, over everything that matched. A line opens to the
   phone, a message, the CRM record and the party's bills; a bill opens on its own sheet (chit-sheet), and the window comes back where it was. ── */
/** the popup's fixed frame: the house sheet's head, body and foot */
function rkPopFrame() {
  const close = esc(tx('Close')), search = esc(tx('Search customer'));
  return '<div class="mhd"><span class="t" data-rk-head></span><button type="button" class="mx" data-rk-close data-cbsid="BKS031-B03" aria-label="' + close + '" title="' + close + '">✕</button></div>' +
    '<div class="mbody"><input class="inp" type="search" aria-label="' + search + '" placeholder="' + search + '" data-cbsid="BKS031-I01">' +
    rkHint(tx('Each customer is counted once, by the oldest late bill.')) + '<div data-rk-rows></div></div>' +
    '<div class="mfoot"><button type="button" data-rk-more data-cbsid="BKS031-B05" hidden>' + esc(tx('Show more')) + '</button>' +
    '<button type="button" data-rk-csv data-cbsid="BKS031-B06">' + esc(tx('Download')) + '</button></div>';
}
/** the page's one notice stands inside our window while it is open: outside it, a modal window hides it */
function rkNoticeIn(node) {
  if (typeof toastHost === 'function') node.appendChild(toastHost(false));
}
/** open the late list of one band */
function rkPop(band) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('data-testid', 'rk-pop');
  dialog.setAttribute('data-cbsid', 'BKS031-P02');
  dialog.setAttribute('data-pop', 'POP225');
  dialog.className = 'sheet rk-pop';
  dialog.innerHTML = rkPopFrame();
  document.body.appendChild(dialog);
  RISK.popup = { dialog: dialog, band: band, q: '', next: null, rows: [], open: null, party: {}, bills: {}, gen: 0, away: false };
  dialog.addEventListener('close', () => {
    rkNoticeIn(document.body);
    if (!RISK.popup.away) dialog.remove();
  });
  dialog.querySelector('input').oninput = (event) => { RISK.popup.q = event.target.value.trim(); rkPopLoad(false); };
  dialog.onclick = rkPopPress;
  dialog.showModal();
  rkNoticeIn(dialog);
  rkPopLoad(false);
}
/** what each press inside the popup does, by the attribute the pressed thing carries */
var RK_ACTS = {
  rkClose: () => RISK.popup.dialog.close(),
  rkMore: () => rkPopLoad(true),
  rkCsv: () => rkCsv(),
  rkMessage: (id, press) => bkRemind(id, press), /* the reminder is a window on top of ours; with no open bill, ours stays and says why */
  rkCrm: (id) => window.open('/crm.html#/party/' + encodeURIComponent(id), '_blank', 'noopener'),
  rkBill: (chit) => rkOpenBill(chit),
  rkParty: (id) => rkOpenLine(id)
};
/** the popup's presses */
function rkPopPress(event) {
  const press = event.target.closest('button, a, tr[data-rk-party], tr[data-rk-bill]');
  if (!press) return;
  const act = Object.keys(press.dataset).find((name) => RK_ACTS[name]);
  if (act) RK_ACTS[act](press.dataset[act], press);
}
/** a bill opens on top of ours. On a wide screen it opens in a pane beside the page, which would lie under our window: there ours steps aside and comes back, scrolled where it was, when the pane closes */
function rkOpenBill(chit) {
  if (window.innerWidth <= RK_PANE_OVER) return openChitSheet(chit);
  const popup = RISK.popup, list = popup.dialog.querySelector('.mbody'), scrolled = list.scrollTop;
  popup.away = true;
  popup.dialog.close();
  const comeBack = (event) => {
    if (event.target === popup.dialog || !popup.away) return;
    document.removeEventListener('close', comeBack, true);
    popup.away = false;
    popup.dialog.showModal();
    rkNoticeIn(popup.dialog);
    list.scrollTop = scrolled;
  };
  document.addEventListener('close', comeBack, true);
  openChitSheet(chit);
}
/** a failed read of an opened line, as the words to show in its place */
function rkLineFailed(error) {
  console.warn('risk popup: line not read', error);
  return { failed: cbRefusalSaid(error, tx('Could not be read')) };
}
/** one line opens: the party's contact and its open bills, each read once */
async function rkOpenLine(id) {
  const popup = RISK.popup;
  popup.open = popup.open === id ? null : id;
  rkPopPaint();
  if (!popup.open || popup.party[id]) return;
  const answers = await Promise.all([
    api('crmParty', { params: { id: id } }).catch(rkLineFailed),
    api('booksPartyBills', { params: { id: id }, query: { side: 'customer', tab: 'open', limit: String(RK_PAGE) } }).catch(rkLineFailed)
  ]);
  popup.party[id] = answers[0];
  popup.bills[id] = answers[1];
  rkPopPaint();
}
/** one bill of an opened line; a bill typed in Accounts has no items to open */
function rkBill(bill) {
  const kept = bill.chit_id ? ' data-rk-bill="' + esc(bill.chit_id) + '" tabindex="0"' : '';
  const due = bill.due_date ? txf('due {date}', { date: bkDate(bill.due_date) }) : '';
  const lateBy = bill.overdue ? txf('{n} days late', { n: bill.days_overdue }) : '';
  const row = '<tr' + kept + '><td>' + esc(bill.bill_no || (bill.date ? bkDate(bill.date) : '')) + '</td><td class="hint">' + esc(due) + '</td><td class="hint">' + esc(lateBy) + '</td><td class="num">' + esc(rkMoney(bill.owed_minor)) + '</td></tr>';
  return bill.chit_id ? row : row + '<tr><td colspan="4" class="hint">' + esc(tx('Typed in Accounts: its items were not kept.')) + '</td></tr>';
}
/** the bills of an opened line, or why they are not shown */
function rkBills(list) {
  if (list.failed) return rkHint(list.failed);
  return '<table class="tbl"><tbody>' + (list.bills || []).map(rkBill).join('') + '</tbody></table>';
}
/** the call link, or why there is none */
function rkPhone(record) {
  if (!record.phone) return '<span class="hint">' + esc(record.failed || tx('No phone number')) + '</span>';
  return '<a class="btn" href="tel:' + esc(String(record.phone).replace(/\s+/g, '')) + '" data-testid="rk-call" data-cbsid="BKS031-B09">' + esc(tx('Call')) + ' ' + esc(record.phone) + '</a>';
}
/** the opened part under a customer */
function rkLine(row) {
  const popup = RISK.popup, id = String(row.party_id), record = popup.party[id];
  if (!record) return '<tr><td colspan="2" class="hint">' + esc(tx('Reading…')) + '</td></tr>';
  return '<tr data-testid="rk-line"><td colspan="2">' + rkPhone(record) +
    ' <button type="button" class="btn" data-rk-message="' + esc(id) + '" data-testid="rk-message" data-cbsid="BKS031-B07">' + esc(tx('Message')) + '</button>' +
    ' <button type="button" class="btn" data-rk-crm="' + esc(id) + '" data-cbsid="BKS031-B08">' + esc(tx('Open in CRM')) + '</button>' + rkBills(popup.bills[id]) + '</td></tr>';
}
/** one customer of the list, with what is late on the customer side */
function rkRow(row) {
  const opened = RISK.popup.open === String(row.party_id);
  return '<tr data-rk-party="' + esc(row.party_id) + '" tabindex="0"><td>' + esc(row.name || '') + '</td><td class="num">' + esc(rkMoney(row.needs && row.needs.overdue_minor)) + '</td></tr>' + (opened ? rkLine(row) : '');
}
/** paint the list rows */
function rkPopPaint() {
  const popup = RISK.popup;
  const none = popup.rows.length ? '' : rkHint(tx('No customer matches'));
  popup.dialog.querySelector('[data-rk-rows]').innerHTML = '<table class="tbl"><tbody>' + popup.rows.map(rkRow).join('') + '</tbody></table>' + none;
}
/** the question the list asks the Dues door */
const rkQuery = (popup, limit, after) => Object.assign({ finance: '1', side: 'customer', late: popup.band, limit: String(limit) }, popup.q ? { q: popup.q } : {}, after ? { after: after } : {});
/** the popup's head from the server's own count and total; a seat without costs is told no figure */
const rkPopHead = (answer) => (answer.late_count === null ? tx('Late money') : txf('{n} customers · {amount} late', { n: answer.late_count, amount: rkMoney(answer.late_total_minor) }));
/** one server page; `more` asks the next one and keeps what is shown */
async function rkPopLoad(more) {
  const popup = RISK.popup, generation = ++popup.gen;
  try {
    const answer = await api('booksDues', { query: rkQuery(popup, RK_PAGE, more && popup.next) });
    if (generation !== popup.gen) return;
    popup.rows = (more ? popup.rows : []).concat(answer.parties);
    popup.next = answer.next;
    popup.dialog.querySelector('[data-rk-head]').textContent = rkPopHead(answer);
    popup.dialog.querySelector('[data-rk-more]').hidden = !answer.more;
    rkPopPaint();
  } catch (error) {
    if (generation !== popup.gen) return;
    console.warn('risk popup: not read', error);
    toast(cbRefusalSaid(error, tx('Could not be read')));
  }
}
/** every customer the list matches, page after page */
async function rkEveryone(popup) {
  let rows = [], after = null;
  do {
    const answer = await api('booksDues', { query: rkQuery(popup, 200, after) });
    rows = rows.concat(answer.parties);
    after = answer.more ? answer.next : null;
  } while (after);
  return rows;
}
/** one line of the file, through the books' one CSV cell */
const rkCsvLine = (cells) => cells.map(bkCsvCell).join(',') + '\r\n';
/** everyone matched, not only the page shown, as a file */
async function rkCsv() {
  try {
    const rows = await rkEveryone(RISK.popup);
    const lines = rows.map((row) => rkCsvLine([row.name || '', rkMoney(row.needs && row.needs.overdue_minor)]));
    bkSaveCsv('late-customers.csv', rkCsvLine([tx('Customer'), tx('Late')]) + lines.join(''));
  } catch (error) {
    console.warn('risk: download not made', error);
    toast(cbRefusalSaid(error, tx('Could not be read')));
  }
}
if (typeof module !== 'undefined') module.exports = { rkSummary, rkBand };
