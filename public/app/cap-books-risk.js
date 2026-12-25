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
if (typeof EP !== 'undefined') Object.assign(EP, { booksRisk: { m: 'GET', p: '/api/books/risk', ok: 'y' } /* the owner alone */ });

var RISK = { state: 'loading', answer: null, gen: 0, pop: null };
var RK_PAGE = 50;
/** where a kind's one button goes (the screen that owns its figures) */
var RK_OPEN = { credit: ['dues', 'Open Dues'], cash: ['overview', 'Open cash'], operations: ['bank', 'Open Bank'], compliance: ['gstclose', 'Open returns'] };
var RK_RULES = { late: 'Late', supplier_late: 'We pay late', short: 'Cash short', cash_below_zero: 'Cash below zero', bank_unexplained: 'Bank difference not explained', return_overdue: 'Return late', privacy_request: 'Privacy request', no_tax_invoice: 'Supplier bills with no tax invoice', over_limit: 'Over the credit limit' };

const rkMoney = (minor) => (minor === null || minor === undefined ? '' : bkMoney(minor));

function rkView(body) {
  body.innerHTML = '<div data-testid="rk" class="rk" data-cbsid="BKS031-P01"></div>';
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
    RISK.state = 'ready';
  } catch (error) {
    if (generation !== RISK.gen) return;
    console.warn('risk: not read', error);
    RISK.state = cbRefusalSaid(error, tx('Could not be read'));
  }
  rkPaint();
}
/** the heading line: late, next date, cash; a part that could not be read says so, and nothing says "not short" alone */
function rkSummary(summary) {
  const parts = [];
  parts.push(summary.late === null ? tx('Late: could not be read') : txf('{n} late', { n: summary.late }));
  if (summary.next_date) parts.push(txf('next date {date}', { date: bkDate(summary.next_date) }));
  if (summary.below_zero_now) parts.push(tx('cash below zero today'));
  else if (summary.short) parts.push(txf('cash short {amount} on {date}', { amount: rkMoney(summary.short.minor), date: bkDate(summary.short.date) }));
  parts.push(tx('wages and super not counted'));
  return parts.join(' · ');
}
const rkStateWords = (kind) => {
  if (kind.state === 'failed') return tx('Could not be read');
  if (kind.state === 'not_looked') return tx('Not looked at');
  return kind.groups.length || kind.items.length ? '' : tx('Nothing open');
};
function rkPoint(kind, point) {
  const words = point.who || point.words || tx(RK_RULES[point.rule] || point.rule);
  const detail = [point.form ? point.form + ' ' + point.label : '', point.days_late ? txf('{n} days late', { n: point.days_late }) : '', point.date ? bkDate(point.date) : '', point.count ? String(point.count) : '', rkMoney(point.amount_minor)].filter(Boolean).join(' · ');
  const popup = kind.key === 'credit' && ['late', 'over_60', '31_60', 'up_to_30', 'largest'].includes(point.rule);
  return '<li>' + (popup ? '<button type="button" class="btn" data-rk-pop="' + esc(point.rule === 'late' || point.rule === 'largest' ? 'any' : point.rule) + '" data-cbsid="BKS031-B02">' : '<span>') +
    '<b>' + esc(words) + '</b> <span class="hint">' + esc(detail) + '</span>' + (popup ? '</button>' : '</span>') + '</li>';
}
function rkBand(kind) {
  const points = kind.items.length ? kind.items : kind.groups.map((group) => Object.assign({}, group, { words: tx(group.words) }));
  const open = RK_OPEN[kind.key];
  const said = rkStateWords(kind);
  return '<section class="card rk-band' + (kind.state === 'not_looked' ? ' rk-off' : '') + '" data-testid="rk-' + esc(kind.key) + '" data-state="' + esc(kind.state) + '">' +
    '<div class="rk-kind"><b>' + esc(tx(kind.label)) + '</b>' + (kind.amount_minor ? '<span>' + esc(rkMoney(kind.amount_minor)) + '</span>' : '') + '</div>' +
    '<ul class="rk-points">' + points.map((point) => rkPoint(kind, point)).join('') + (said ? '<li class="hint">' + esc(said) + '</li>' : '') + '</ul>' +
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

/* ── the popup: the Dues list's own answer with the late filter; its head is the server's, over everything that matched ── */
function rkPop(band) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('data-testid', 'rk-pop');
  dialog.innerHTML = '<div class="rk-pop-head"><b data-rk-head></b><input class="inp" type="search" aria-label="' + esc(tx('Search customer')) + '" data-cbsid="BKS031-I01"><button type="button" class="btn" data-rk-close data-cbsid="BKS031-B03">' + esc(tx('Close')) + '</button></div>' +
    '<p class="hint">' + esc(tx('Each customer is counted once, by the oldest late bill.')) + '</p><div data-rk-rows></div><div><button type="button" class="btn" data-rk-more data-cbsid="BKS031-B05" hidden>' + esc(tx('Show more')) + '</button></div>';
  document.body.appendChild(dialog);
  RISK.pop = { dialog: dialog, band: band, q: '', next: null, rows: [], gen: 0 };
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelector('[data-rk-close]').onclick = () => dialog.close();
  dialog.querySelector('[data-rk-more]').onclick = () => rkPopLoad(true);
  dialog.querySelector('input').oninput = (event) => { RISK.pop.q = event.target.value.trim(); rkPopLoad(false); };
  dialog.showModal();
  rkPopLoad(false);
}
/** one server page; `more` asks the next one and keeps what is shown */
async function rkPopLoad(more) {
  const pop = RISK.pop, generation = ++pop.gen;
  const query = Object.assign({ finance: '1', side: 'customer', late: pop.band, limit: String(RK_PAGE) }, pop.q ? { q: pop.q } : {}, more && pop.next ? { after: pop.next } : {});
  try {
    const answer = await api('booksDues', { query: query });
    if (generation !== pop.gen) return;
    pop.rows = (more ? pop.rows : []).concat(answer.parties);
    pop.next = answer.next;
    pop.dialog.querySelector('[data-rk-head]').textContent = answer.late_count === null ? tx('Late money') : txf('{n} customers · {amount} late', { n: answer.late_count, amount: rkMoney(answer.late_total_minor) });
    pop.dialog.querySelector('[data-rk-rows]').innerHTML = '<table class="tbl"><tbody>' + pop.rows.map((row) => '<tr><td>' + esc(row.name || '') + '</td><td class="num">' + esc(rkMoney(row.needs && row.needs.overdue_minor)) + '</td></tr>').join('') + '</tbody></table>' +
      (pop.rows.length ? '' : '<p class="hint">' + esc(tx('No customer matches')) + '</p>');
    pop.dialog.querySelector('[data-rk-more]').hidden = !answer.more;
  } catch (error) {
    if (generation !== pop.gen) return;
    console.warn('risk popup: not read', error);
    toast(cbRefusalSaid(error, tx('Could not be read')));
  }
}
if (typeof BK !== 'undefined') BK.views.risk = rkView;
if (typeof module !== 'undefined') module.exports = { rkSummary, rkBand };
