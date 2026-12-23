/* app/bank-suspense.js — what is PARKED in Suspense, in one quick look across all months: the ONE count, the strip, the list page (#bank/suspense) (walk 23 Dec 2026, FW6-09 P1)
 * OWNS      bsuRead (the ONE reader of count · total · oldest · items, from GET /api/books/suspense/items) · bsuCount / bsuItemsFor · bsuStripHtml (the one tappable row) · bsuPageHtml + bsuDrawn (the list page) · bsuOpen / bsuLeave · bsuParkRule (a rule that is a PARK is never kept as an answer)
 * CALLED BY cap-bank-statements.js bkstHomeHtml (the strip) · bank-hub-tabs.js bankHubPageHtml (the strip) and bankHubDrawn (the page) · bank-hub-card.js (bsuCountFor feeds the card's ONE next action) · cap-bank.js bkbRules (the park guard); tests e2e/bank-suspense.test.cjs
 * FLOW      GET /suspense/items (api lib/books-suspense.itemsAsAt: the SAME reader the sign-off refusal and the trial balance caveat use) ──▶ bsuShape (open items only; the total is the SUM of what is left, never the api's credit-minus-debit net) ──▶ strip, card, list: all read this one object.
 * ⭐ NOTHING IS POSTED HERE. Resolving goes through the existing tax-aware bank answer flow (decided 23 Dec 2026): not built in this slice; the list says how a line is resolved today.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads only)
 */
'use strict';
const PARKED = { answer: null, at: 0, loading: false };
const PARKED_TTL_MS = 15000;
const PARKED_ADDRESS = '#bank/suspense';
const bsuMoney = () => (typeof CBMoney !== 'undefined' ? CBMoney : require('../engine/money.js'));
/** the api's answer → what the screens read: only the open items, the total of what is LEFT on them (one sum helper), the oldest day, and whether money came in and went out */
function bsuShape(reply) {
  const currency = (reply && reply.currency) || '', items = ((reply && reply.parked) || []).filter((item) => Number(item.open_minor) !== 0); /* sum-ok: a count of parked lines, not money */
  const total = bsuMoney().sumMinor(items, currency, (item) => Math.abs(Number(item.open_minor))); /* sum-ok: the api's own total is a net (credit minus debit) so an in and an out would cancel; what is LEFT on each open item is added once, here, through the money unit */
  return { currency, items, count: items.length, total_minor: total, oldest: items.length ? items[0].date : null, mixed: new Set(items.map((item) => item.side)).size > 1 };
}
/** the items that belong to one bank account (an item names the accounts on its other side); an item that names none is shown on every account */
const bsuItemsFor = (account) => ((PARKED.answer && PARKED.answer.items) || []).filter((item) => !account || !(item.accounts || []).length || item.accounts.includes(String(account.account_id))); /* sum-ok: a count of parked lines, not money */
/** the one count: all accounts, or one (0 until the first read has landed) */
const bsuCount = (account) => bsuItemsFor(account).length; /* sum-ok: a count of parked lines, not money */
/** the screen is painted again when the parked picture changed (an unchanged one is not: no loop) */
function bsuRepaintIfChanged(before) {
  const onBank = /^#bank/.test(location.hash || '#bank');
  if (before !== JSON.stringify(PARKED.answer && PARKED.answer.items) && onBank && typeof bankStmtPaint === 'function') bankStmtPaint();
}
/** one read of the api into the shared picture; a failure is logged and leaves the last picture (the strip may stay hidden) */
async function bsuFetch() {
  try {
    if (typeof EP !== 'undefined' && !EP.booksSuspenseItems) EP.booksSuspenseItems = { m: 'GET', p: '/api/books/suspense/items' };
    PARKED.answer = bsuShape(await api('booksSuspenseItems', { query: { limit: 500 } }));
    PARKED.failed = '';
  } catch (failure) {
    PARKED.failed = scrErr(failure, tx('the parked lines')); /* the ONE failure card (data-cb-error-code), shown on the list page; the strip stays hidden */
    if (typeof bkQuiet === 'function') bkQuiet('bank-suspense-read', failure);
  }
  PARKED.at = Date.now();
}
/** read the box once (and again after a short while): a changed picture is painted again */
async function bsuRead(force) {
  if (PARKED.loading || (!force && PARKED.answer && Date.now() - PARKED.at < PARKED_TTL_MS)) return PARKED.answer; /* sum-ok: milliseconds since the last read, not money */
  PARKED.loading = true;
  const before = JSON.stringify(PARKED.answer && PARKED.answer.items);
  await bsuFetch();
  PARKED.loading = false;
  bsuRepaintIfChanged(before);
  return PARKED.answer;
}
/** the next read is a fresh one (a month was signed, a line answered) */
const bsuStale = () => { PARKED.at = 0; };
/** "N lines are parked", singular and plural, in the page's own words */
const bsuLinesWords = (n) => txf(n === 1 ? '{n} line is parked until you say what it is' : '{n} lines are parked until you say what they are', { n });
/** the ONE tappable row on the Bank home and on every tab of an account: the count, what is left, the oldest day; '' when nothing is parked (it also asks for a fresh read when the last is old) */
function bsuStripHtml(account) {
  bsuRead().catch((failure) => bkQuiet('bank-suspense-read', failure));
  if (!PARKED.answer || !bsuCount(account)) return '';
  const figures = bsuShape({ currency: PARKED.answer.currency, parked: bsuItemsFor(account) }), say = bkstE;
  return '<button type="button" data-cbsid="BKS014-B98" class="bsu-strip" data-testid="bank-suspense-strip" onclick="bsuOpen()"><span class="bsu-flag" aria-hidden="true">⚑</span><span class="bsu-words"><b>' + say(bsuLinesWords(figures.count)) + '</b> · ' + say(bkMoney(figures.total_minor, figures.currency)) + ' · ' + say(txf('oldest {day}', { day: shopDay(figures.oldest) })) + '</span><span class="bsu-go">' + say(tx('Say what it is')) + ' ›</span></button>';
}
/** one parked line: the day, the statement words, in or out, the month, the days parked, what is left; and how it is resolved today */
function bsuRowHtml(item, currency) {
  const say = bkstE, side = item.side === 'cr' ? tx('Money in') : tx('Money out');
  return '<div class="bsu-row" data-testid="bank-suspense-row-' + say(item.entry_no) + '"><div class="bsu-head"><div class="grow"><b>' + say(shopDay(item.date)) + ' · ' + say(item.line || item.narration || item.entry_no) + '</b><br><span class="bsu-tag">' + say(side) + '</span><span class="bsu-tag">' + say(bkstMonth(item.date.slice(0, 7)) + ' ' + item.date.slice(0, 4)) + '</span><span class="bsu-tag">' + say(txf('{n} days parked', { n: item.days_open })) + '</span></div><div class="bsu-amt">' + say(bkMoney(item.open_minor, currency)) + '</div></div>' +
    '<div class="bsu-how" data-testid="bank-suspense-how">' + say(tx('To resolve it today: reverse the park in the Bank ledger, then answer the line again.')) + '</div></div>';
}
/** the list page: everything parked, all months, and the total */
function bsuPageHtml() {
  if (!PARKED.answer && PARKED.failed) return PARKED.failed;
  const answer = PARKED.answer || bsuShape(null), rows = answer.items.map((item) => bsuRowHtml(item, answer.currency)).join('');
  return '<nav class="bkh-trail"><button type="button" data-cbsid="BKS014-B99" class="bks-link bkh-back" data-testid="bank-suspense-back" onclick="bsuLeave()">← ' + bkstE(tx('Bank')) + '</button><h3 class="bkh-acct">' + bkstE(tx('Parked in Suspense')) + '</h3></nav>' +
    '<div class="bsu-intro">' + bkstE(tx('Everything parked, across all months. Nothing here is in your accounts for real until you say what it is.')) + '</div><div id="bks_out" class="pe-slot" data-testid="bank-stmts-out"></div>' +
    (rows ? '<div class="bsu-list" data-testid="bank-suspense-list">' + rows + '<div class="bsu-total" data-testid="bank-suspense-total">' + bkstE(txf('Total parked {amount}', { amount: bkMoney(answer.total_minor, answer.currency) })) + '</div></div>' : '<div class="pe-note" data-testid="bank-suspense-none">' + bkstE(tx('Nothing is parked in Suspense.')) + '</div>');
}
/** the host takes the list page when the address says so */
function bsuDrawn(host) {
  if ((location.hash || '') !== PARKED_ADDRESS) return false;
  bsuRead(true).catch((failure) => bkQuiet('bank-suspense-read', failure));
  host.style.display = '';
  host.innerHTML = bsuPageHtml();
  return true;
}
/** open the list (its own address, so Back works) */
function bsuOpen() {
  try { history.pushState({ bsu: 1 }, '', PARKED_ADDRESS); } catch (failure) { bkQuiet('bank-suspense-history', failure); }
  bankStmtPaint();
}
/** "← Bank" */
function bsuLeave() {
  try { history.replaceState(null, '', '#bank'); } catch (failure) { bkQuiet('bank-suspense-history', failure); }
  bankStmtPaint();
}
window.addEventListener('popstate', () => { if (typeof bankStmtPaint === 'function' && /^#bank/.test(location.hash || '')) bankStmtPaint(); });
/** a learned rule whose answer is a PARK (a contra into the suspense ledger) is never kept or proposed as an answer: parking is "I do not know yet", not a fact about the payee. `suspenseCodes` = the codes of the chart's suspense-role ledgers */
function bsuParkRule(rule, suspenseCodes) {
  const event = rule && rule.event;
  if (!event || event.type !== 'contra') return false;
  const names = ['suspense'].concat((suspenseCodes || []).map((code) => String(code).toLowerCase()));
  return [event.to, event.from, event.account, event.ledger].some((one) => one != null && names.includes(String(one).toLowerCase()));
}
if (typeof module !== 'undefined') module.exports = { bsuShape, bsuParkRule, bsuRowHtml };
