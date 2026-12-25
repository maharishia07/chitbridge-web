/* app/cap-books-risk.js — CB ACCOUNTS › RISK & COMPLIANCE: what is late, short or to look at in five kinds, one read, painted (REQ-RISK-COMPLIANCE step 1).
 * CARD 21-compliance-attestation-and-trade/README
 *
 * ⭐ ONE CALCULATION: every count, amount and date is the server's — GET /api/books/risk (api lib/risk-view) and, in the popup, the Dues list's own GET /api/books/dues?late=. This page adds and rounds nothing.
 * ⭐ NOT LOOKED AT AND FAILED NEVER LOOK CLEAN: a kind the server did not check says so; a failed read says "Could not be read".
 * NOT HERE YET: the unusual bank patterns (read through the helper of "What stands out"), accepted with a reason, the Home line.
 * Host globals (accounts.html): api · EP · esc · tx · txf · bkMoney · bkDate · show · toast · cbRefusalSaid.
 * OWNS      RISK (this view's state) and the Risk & Compliance view (rkView · rkLoad · rkPaint · rkPop)
 * CALLED BY public/accounts.html (BK.views.risk)
 * FLOW      #risk → rkView() → GET /api/books/risk → five bands → a credit band opens the popup → GET /api/books/dues?finance=1&late=
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, { booksRisk: { m: 'GET', p: '/api/books/risk', ok: 'y' } /* the owner alone */, booksCashflow: { m: 'GET', p: '/api/books/cashflow' } });

var RISK = { state: 'loading', answer: null, gen: 0, pop: null };
var RK_PAGE = 50;
var RK_CASH_DAYS = 30;
/** what a kind with nothing to read says, never a figure */
var RK_NO_DATA = { market: 'Nothing here compares what you pay with what you sell for.' };
/** a kind that was looked at and holds nothing */
var RK_NONE = { credit: 'No customer is late.' };
/** a point whose figure no screen shows is not shown (privacy requests have no screen yet) */
var RK_NO_SCREEN = ['privacy_request'];
const rkShown = (point) => !RK_NO_SCREEN.includes(point.rule);
const rkGroups = (kind) => kind.groups.filter(rkShown);
const rkItems = (kind) => kind.items.filter(rkShown);
/** where a kind's one button goes (the screen that owns its figures) */
var RK_OPEN = { credit: ['dues', 'Open Dues'], cash: ['overview', 'Open cash'], operations: ['bank', 'Open Bank'], compliance: ['gstclose', 'Open returns'] };
var RK_RULES = { late: 'Late', supplier_late: 'We pay late', short: 'Cash short', cash_below_zero: 'Cash below zero', bank_unexplained: 'Bank difference not explained', return_overdue: 'Return late', privacy_request: 'Privacy request', no_tax_invoice: 'Supplier bills with no tax invoice', over_limit: 'Over the credit limit' };

const rkMoney = (minor) => (minor === null || minor === undefined ? '' : bkMoney(minor));

function rkView(body) {
  body.innerHTML = '<div data-testid="rk" class="rk" data-cbsid="BKS031-P01"></div>';
  if (window.CBBooksActing && CBBooksActing.current()) { /* a firm acting for a client: one sentence, nothing read */
    body.firstChild.innerHTML = '<p class="hint" data-testid="rk-firm">' + esc(tx("Risk & Compliance is for the shop's owner and accountant.")) + '</p>';
    return;
  }
  rkLoad();
}
/** one read; a newer read wins; a failure is a sentence and a button, never a half page */
async function rkLoad() {
  const generation = ++RISK.gen;
  RISK.state = 'loading';
  rkPaint();
  try {
    const answer = await api('booksRisk');
    if (generation !== RISK.gen) return;
    RISK.answer = answer;
    RISK.cash = await api('booksCashflow', { query: { days: String(RK_CASH_DAYS) } }).catch((error) => {
      console.warn('risk: cash not read', error);
      return null;
    });
    if (generation !== RISK.gen) return;
    RISK.state = 'ready';
  } catch (error) {
    if (generation !== RISK.gen) return;
    console.warn('risk: not read', error);
    RISK.state = cbRefusalSaid(error, tx('Could not be read'));
  }
  rkPaint();
}
/** the heading line: next date and cash. No count of late things here: it would open no list of its own, so nobody could check it */
function rkSummary(summary) {
  const parts = [];
  if (summary.next_date) parts.push(txf('next date {date}', { date: bkDate(summary.next_date) }));
  if (summary.below_zero_now) parts.push(tx('cash below zero today'));
  else if (summary.short) parts.push(txf('cash short {amount} on {date}', { amount: rkMoney(summary.short.minor), date: bkDate(summary.short.date) }));
  parts.push(tx('wages and super not counted'));
  return parts.join(' · ');
}
const rkStateWords = (kind) => {
  if (kind.state === 'failed') return tx('Could not be read');
  if (kind.state === 'not_looked') return tx(RK_NO_DATA[kind.key] || 'Not looked at');
  return rkGroups(kind).length || rkItems(kind).length ? '' : tx(RK_NONE[kind.key] || 'Nothing open');
};
function rkPoint(kind, point) {
  const words = point.who || point.words || tx(RK_RULES[point.rule] || point.rule);
  const detail = [point.form ? point.form + ' ' + point.label : '', point.days_late ? txf('{n} days late', { n: point.days_late }) : '', point.date ? bkDate(point.date) : '', point.count ? String(point.count) : '', rkMoney(point.amount_minor)].filter(Boolean).join(' · ');
  const popup = kind.key === 'credit' && ['late', 'over_60', '31_60', 'up_to_30', 'largest'].includes(point.rule);
  return '<li>' + (popup ? '<button type="button" class="btn" data-rk-pop="' + esc(point.rule === 'late' || point.rule === 'largest' ? 'any' : point.rule) + '" data-cbsid="BKS031-B02">' : '<span>') +
    '<b>' + esc(words) + '</b> <span class="hint">' + esc(detail) + '</span>' + (popup ? '</button>' : '</span>') + '</li>';
}
/** the cash band's own lines: GET /cashflow as it answers it (nothing added or worked out here) */
function rkCashLines(cash) {
  if (!cash) return '<li class="hint">' + esc(tx('The cash figures could not be read')) + '</li>';
  const line = (words, value) => '<li><b>' + esc(words) + '</b> <span class="hint">' + esc(value) + '</span></li>';
  const short = cash.shortfall;
  return line(tx('Today'), rkMoney(cash.opening_minor)) +
    line(txf('Coming in by due date, {n} days', { n: cash.days }), rkMoney(cash.in_minor)) +
    line(txf('Going out by due date, {n} days', { n: cash.days }), rkMoney(cash.out_minor)) +
    line(tx('First day below zero'), short ? bkDate(short.date) + ' \u00b7 ' + rkMoney(short.short_minor) : txf('none in {n} days', { n: cash.days })) +
    (cash.uncounted && cash.uncounted.words ? '<li class="hint">' + esc(cash.uncounted.words) + '</li>' : '');
}
function rkBand(kind) {
  const points = rkItems(kind).length ? rkItems(kind) : rkGroups(kind).map((group) => Object.assign({}, group, { words: tx(group.words) }));
  const open = RK_OPEN[kind.key];
  const said = rkStateWords(kind);
  return '<section class="card rk-band' + (kind.state === 'not_looked' ? ' rk-off' : '') + '" data-testid="rk-' + esc(kind.key) + '" data-state="' + esc(kind.state) + '">' +
    '<div class="rk-kind"><b>' + esc(tx(kind.label)) + '</b>' + (kind.amount_minor ? '<span>' + esc(rkMoney(kind.amount_minor)) + '</span>' : '') + '</div>' +
    '<ul class="rk-points">' + (kind.key === 'cash' ? rkCashLines(RISK.cash) : '') + points.filter((point) => !(kind.key === 'cash' && point.rule === 'short')).map((point) => rkPoint(kind, point)).join('') + (said ? '<li class="hint">' + esc(said) + '</li>' : '') + '</ul>' +
    (open ? '<button type="button" class="btn" data-rk-go="' + open[0] + '" data-cbsid="BKS031-B01">' + esc(tx(open[1])) + '</button>' : '') + '</section>';
}
function rkPaint() {
  const host = document.querySelector('[data-testid="rk"]');
  if (!host) return;
  if (RISK.state === 'loading') { host.innerHTML = '<p class="hint">' + esc(tx('Reading…')) + '</p>'; return; }
  if (RISK.state !== 'ready') {
    host.innerHTML = '<p class="hint" data-testid="rk-failed">' + esc(RISK.state) + '</p><button type="button" class="btn" data-rk-retry data-cbsid="BKS031-B04">' + esc(tx('Try again')) + '</button>';
  } else {
    host.innerHTML = '<p data-testid="rk-summary">' + esc(rkSummary(RISK.answer.summary)) + '</p>' + RISK.answer.kinds.map(rkBand).join('');
  }
  host.onclick = rkPress;
}
function rkPress(event) {
  const press = event.target.closest('button');
  if (!press) return;
  if (press.hasAttribute('data-rk-retry')) rkLoad();
  else if (press.dataset.rkGo) show(press.dataset.rkGo);
  else if (press.dataset.rkPop) rkPop(press.dataset.rkPop);
}

/* ── the popup: the Dues list's own answer with the late filter; its head is the server's, over everything that matched. A line opens to the
   phone, a message, the CRM record and the party's bills; a bill opens on its own sheet (chit-sheet), and the window comes back where it was. ── */
function rkPop(band) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('data-testid', 'rk-pop');
  dialog.className = 'rk-pop';
  dialog.innerHTML = '<div class="rk-pop-head"><b data-rk-head></b></div><button type="button" class="mx rk-pop-x" data-rk-close data-cbsid="BKS031-B03" aria-label="' + esc(tx('Close')) + '" title="' + esc(tx('Close')) + '">\u2715</button>' +
    '<div class="rk-pop-tools"><input class="inp" type="search" aria-label="' + esc(tx('Search customer')) + '" placeholder="' + esc(tx('Search customer')) + '" data-cbsid="BKS031-I01"><button type="button" class="btn" data-rk-csv data-cbsid="BKS031-B06">' + esc(tx('Download')) + '</button></div>' +
    '<p class="hint">' + esc(tx('Each customer is counted once, by the oldest late bill.')) + '</p><div data-rk-rows></div><div><button type="button" class="btn" data-rk-more data-cbsid="BKS031-B05" hidden>' + esc(tx('Show more')) + '</button></div>';
  document.body.appendChild(dialog);
  RISK.pop = { dialog: dialog, band: band, q: '', next: null, rows: [], open: null, party: {}, bills: {}, gen: 0, away: false };
  dialog.addEventListener('close', () => { if (!RISK.pop.away) dialog.remove(); });
  dialog.querySelector('input').oninput = (event) => { RISK.pop.q = event.target.value.trim(); rkPopLoad(false); };
  dialog.onclick = rkPopPress;
  dialog.showModal();
  rkPopLoad(false);
}
function rkPopPress(event) {
  const press = event.target.closest('button, a, tr[data-rk-party], tr[data-rk-bill]');
  if (!press) return;
  const pop = RISK.pop;
  if (press.hasAttribute('data-rk-close')) pop.dialog.close();
  else if (press.hasAttribute('data-rk-more')) rkPopLoad(true);
  else if (press.hasAttribute('data-rk-csv')) rkCsv();
  else if (press.dataset.rkMessage) rkAway(() => bkRemind(press.dataset.rkMessage, press));
  else if (press.dataset.rkCrm) window.open('/crm.html#/party/' + encodeURIComponent(press.dataset.rkCrm), '_blank', 'noopener');
  else if (press.dataset.rkBill) rkAway(() => openChitSheet(press.dataset.rkBill));
  else if (press.dataset.rkParty) rkOpenLine(press.dataset.rkParty);
}
/** another window (a bill, a reminder) opens: ours steps aside and comes back, scrolled where it was, when that one closes */
function rkAway(open) {
  const pop = RISK.pop, at = pop.dialog.scrollTop;
  pop.away = true;
  pop.dialog.close();
  const back = (event) => {
    if (event.target === pop.dialog || !pop.away) return;
    document.removeEventListener('close', back, true);
    pop.away = false;
    pop.dialog.showModal();
    pop.dialog.scrollTop = at;
  };
  document.addEventListener('close', back, true);
  open();
}
/** one line opens: the party's contact and its open bills, each read once */
async function rkOpenLine(id) {
  const pop = RISK.pop;
  pop.open = pop.open === id ? null : id;
  rkPopPaint();
  if (!pop.open || pop.party[id]) return;
  const said = (error) => { console.warn('risk popup: line not read', error); return { failed: cbRefusalSaid(error, tx('Could not be read')) }; };
  const got = await Promise.all([
    api('crmParty', { params: { id: id } }).catch(said),
    api('booksPartyBills', { params: { id: id }, query: { side: 'customer', tab: 'open', limit: String(RK_PAGE) } }).catch(said)
  ]);
  pop.party[id] = got[0];
  pop.bills[id] = got[1];
  rkPopPaint();
}
function rkLine(row) {
  const pop = RISK.pop, id = String(row.party_id), rec = pop.party[id], list = pop.bills[id];
  if (!rec) return '<tr><td colspan="2" class="hint">' + esc(tx('Reading\u2026')) + '</td></tr>';
  const phone = rec.phone ? '<a class="btn" href="tel:' + esc(String(rec.phone).replace(/\s+/g, '')) + '" data-testid="rk-call">' + esc(tx('Call')) + ' ' + esc(rec.phone) + '</a>' : '<span class="hint">' + esc(rec.failed || tx('No phone number')) + '</span>';
  const bills = list.failed ? '<p class="hint">' + esc(list.failed) + '</p>' : '<table class="tbl"><tbody>' + (list.bills || []).map((bill) =>
    '<tr' + (bill.chit_id ? ' data-rk-bill="' + esc(bill.chit_id) + '" tabindex="0"' : '') + '><td>' + esc(bill.bill_no || (bill.date ? bkDate(bill.date) : '')) + '</td><td class="hint">' + esc(bill.due_date ? txf('due {date}', { date: bkDate(bill.due_date) }) : '') + '</td><td class="hint">' + esc(bill.overdue ? txf('{n} days late', { n: bill.days_overdue }) : '') + '</td><td class="num">' + esc(rkMoney(bill.owed_minor)) + '</td></tr>' +
    (bill.chit_id ? '' : '<tr><td colspan="4" class="hint">' + esc(tx('Typed in Accounts: its items were not kept.')) + '</td></tr>')).join('') + '</tbody></table>';
  return '<tr data-testid="rk-line"><td colspan="2">' + phone + ' <button type="button" class="btn" data-rk-message="' + esc(id) + '" data-testid="rk-message" data-cbsid="BKS031-B07">' + esc(tx('Message')) + '</button> <button type="button" class="btn" data-rk-crm="' + esc(id) + '" data-cbsid="BKS031-B08">' + esc(tx('Open in CRM')) + '</button>' + bills + '</td></tr>';
}
function rkPopPaint() {
  const pop = RISK.pop;
  pop.dialog.querySelector('[data-rk-rows]').innerHTML = '<table class="tbl"><tbody>' + pop.rows.map((row) =>
    '<tr data-rk-party="' + esc(row.party_id) + '" tabindex="0"><td>' + esc(row.name || '') + '</td><td class="num">' + esc(rkMoney(row.needs && row.needs.overdue_minor)) + '</td></tr>' + (pop.open === String(row.party_id) ? rkLine(row) : '')).join('') + '</tbody></table>' +
    (pop.rows.length ? '' : '<p class="hint">' + esc(tx('No customer matches')) + '</p>');
}
const rkQuery = (pop, limit, after) => Object.assign({ finance: '1', side: 'customer', late: pop.band, limit: String(limit) }, pop.q ? { q: pop.q } : {}, after ? { after: after } : {});
/** one server page; `more` asks the next one and keeps what is shown */
async function rkPopLoad(more) {
  const pop = RISK.pop, generation = ++pop.gen;
  try {
    const answer = await api('booksDues', { query: rkQuery(pop, RK_PAGE, more && pop.next) });
    if (generation !== pop.gen) return;
    pop.rows = (more ? pop.rows : []).concat(answer.parties);
    pop.next = answer.next;
    pop.dialog.querySelector('[data-rk-head]').textContent = answer.late_count === null ? tx('Late money') : txf('{n} customers \u00b7 {amount} late', { n: answer.late_count, amount: rkMoney(answer.late_total_minor) });
    pop.dialog.querySelector('[data-rk-more]').hidden = !answer.more;
    rkPopPaint();
  } catch (error) {
    if (generation !== pop.gen) return;
    console.warn('risk popup: not read', error);
    toast(cbRefusalSaid(error, tx('Could not be read')));
  }
}
/** everyone matched, not only the page shown, as a file (the books' one CSV cell and saver) */
async function rkCsv() {
  const pop = RISK.pop;
  try {
    let rows = [], after = null;
    do {
      const answer = await api('booksDues', { query: rkQuery(pop, 200, after) });
      rows = rows.concat(answer.parties);
      after = answer.more ? answer.next : null;
    } while (after);
    const line = (cells) => cells.map(bkCsvCell).join(',') + '\r\n';
    bkSaveCsv('late-customers.csv', line([tx('Customer'), tx('Late')]) + rows.map((row) => line([row.name || '', rkMoney(row.needs && row.needs.overdue_minor)])).join(''));
  } catch (error) {
    console.warn('risk: download not made', error);
    toast(cbRefusalSaid(error, tx('Could not be read')));
  }
}
if (typeof BK !== 'undefined') BK.views.risk = rkView;
if (typeof module !== 'undefined') module.exports = { rkSummary, rkBand };
