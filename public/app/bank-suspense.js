/* app/bank-suspense.js — what is PARKED in Suspense, in one quick look across all months: the ONE count, the strip, the list page (#bank/suspense) (walk 23 Dec 2026, FW6-09 P1)
 * OWNS      bsuRead (the ONE reader of count · total · oldest · items, from EVERY page of GET /api/books/suspense/items; no figure from a part) · bsuCount / bsuItemsFor · bsuStripHtml (the one tappable row) · bsuPageHtml + bsuDrawn (the list page) · bsuOpen / bsuParkRule (a rule that is a PARK is never kept as an answer)
 * CALLED BY cap-bank-statements.js bkstHomeHtml (the strip) · bank-hub-tabs.js bankHubPageHtml (the strip) and bankHubDrawn (the page) · bank-hub-card.js (bsuCountFor feeds the card's ONE next action) · cap-bank.js bkbRules (the park guard); tests e2e/bank-suspense.test.cjs
 * FLOW      GET /suspense/items (api lib/books-suspense.itemsAsAt: the SAME reader the sign-off refusal and the trial balance caveat use) ──▶ bsuShape (open items only; the total is the SUM of what is left, never the api's credit-minus-debit net) ──▶ strip, card, list: all read this one object.
 * ⭐ NOTHING IS POSTED HERE. Resolving goes through the existing tax-aware bank answer flow (decided 23 Dec 2026): not built in this slice; the list says how a line is resolved today.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads only)
 */
'use strict';
const PARKED = { answer: null, at: 0, loading: false, written: 0, read: 0 }; /* written: saves the Bank page made · read: the save the picture was read after */
const PARKED_TTL_MS = 15000;
const PARKED_ADDRESS = '#bank/suspense';
const BSU_PAGE = 200, BSU_PAGES = 100; /* the api's page maximum; 20,000 lines before the read gives up and says so */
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
/** how many lines are parked on this account, or null while that is not known: never read, the read failed, or the books were saved since */
const bsuKnown = (account) => (PARKED.answer && PARKED.read === PARKED.written ? bsuCount(account) : null);
/** what is on screen of the parked lines, as one word: the lines, whether reading them failed, and whether they are current */
const bsuPicture = () => JSON.stringify([PARKED.answer && PARKED.answer.items, !!PARKED.failed, PARKED.read === PARKED.written]);
/** the screen is painted again when the parked picture changed (an unchanged one is not: no loop) */
function bsuRepaintIfChanged(before) { /* the Bank's address has two forms, '#bank…' and the '#/bank…' a firm or auditor door writes: every test of it takes both */
  const onBank = /^#\/?bank/.test(location.hash || '#bank');
  if (before !== bsuPicture() && onBank && typeof bankStmtPaint === 'function') bankStmtPaint();
}
/** EVERY parked line, page after page up to the server's own items_total (the api answers 200 a page). A line answered meanwhile moves to the end of the list, so the join is checked (each line once, as many as the total) and read once more; still not whole = refused, a part is never shown as the whole */
async function bsuReadAll(again) {
  const reply = await CBPageMore.readAllByPage((page) => api('booksSuspenseItems', { query: page > 1 ? { limit: BSU_PAGE, page } : { limit: BSU_PAGE } }), 'parked', 'items_total', BSU_PAGES);
  if (!reply || reply.items_total == null) return reply;
  const rows = reply.parked || [], once = new Set(rows.map((item) => item.ref || item.entry_no));
  if (!reply.cut && once.size === reply.items_total && rows.length === reply.items_total) return reply; /* sum-ok: counts of lines, not money */
  if (!again) return bsuReadAll(true);
  throw Object.assign(new Error(tx('The parked lines changed while they were read. Try again.')), { status: 409, code: 'LIST_MOVED' });
}
/** one read of the api into the shared picture; a failure is logged and NO figure is kept: the strip and the list say so, with Try again (a seat that may not see costs is shown nothing here) */
async function bsuFetch() {
  const seen = PARKED.written;
  try {
    if (typeof EP !== 'undefined' && !EP.booksSuspenseItems) EP.booksSuspenseItems = { m: 'GET', p: '/api/books/suspense/items' };
    PARKED.answer = bsuShape(await bsuReadAll());
    PARKED.failed = '';
  } catch (failure) {
    PARKED.answer = null;
    PARKED.failed = bsuMayNot(failure) ? '' : scrErr(failure, tx('the parked lines'), 'bsuRetry()'); /* the ONE failure card (data-cb-error-code) with Try again */
    if (typeof bkQuiet === 'function') bkQuiet('bank-suspense-read', failure);
  }
  PARKED.read = seen;
  PARKED.at = seen === PARKED.written ? Date.now() : 0; /* saved while reading: this picture is already old */
}
/** the one refusal that is said elsewhere: a seat that may not see costs (the list and the account say it). Every other failure is a card: a refusal never looks like "nothing parked" */
const bsuMayNot = (failure) => !!failure && failure.status === 403 && (failure.code === 'COST_BLIND' || (typeof bksCostBlind === 'function' && bksCostBlind(failure)));
/** read the box once (and again after a short while): a changed picture is painted again */
async function bsuRead(force) {
  if (PARKED.loading || (!force && (PARKED.answer || PARKED.failed) && Date.now() - PARKED.at < PARKED_TTL_MS)) return PARKED.answer; /* sum-ok: milliseconds since the last read, not money */
  PARKED.loading = true;
  const before = bsuPicture();
  do await bsuFetch();
  while (PARKED.read !== PARKED.written); /* sum-ok: two counters of saves, not money */
  PARKED.loading = false;
  bsuRepaintIfChanged(before);
  return PARKED.answer;
}
/** Try again on the failure card */
function bsuRetry() {
  PARKED.failed = '';
  return bsuRead(true);
}
/** the next read is a fresh one, and until it lands the picture is not believed: the Bank page calls this wherever it reads the books again after a post, a park or an undo */
const bsuStale = () => { PARKED.at = 0; PARKED.written += 1; };
/** "N lines are parked", singular and plural, in the page's own words */
const bsuLinesWords = (n) => txf(n === 1 ? '{n} line is parked until you say what it is' : '{n} lines are parked until you say what they are', { n });
/** the ONE tappable row on the Bank home and on every tab of an account: the count, what is left, the oldest day; '' when nothing is parked (it also asks for a fresh read when the last is old) */
function bsuStripHtml(account, hidden) {
  bsuRead().catch((failure) => bkQuiet('bank-suspense-read', failure));
  if (PARKED.failed) return PARKED.failed;
  if (!PARKED.answer || !bsuCount(account)) return '';
  const figures = bsuShape({ currency: PARKED.answer.currency, parked: bsuItemsFor(account) }), say = bkstE;
  return '<button type="button" data-cbsid="BKS014-B98" class="bsu-strip" data-testid="bank-suspense-strip" onclick="bsuOpen()"><span class="bsu-flag" aria-hidden="true">⚑</span><span class="bsu-words"><b>' + say(bsuLinesWords(figures.count)) + '</b> · ' + say(hidden ? tx('hidden') : bkMoney(figures.total_minor, figures.currency)) + ' · ' + say(txf('oldest {day}', { day: shopDay(figures.oldest) })) + '</span><span class="bsu-go">' + say(tx('Say what it is')) + ' ›</span></button>';
}
/** one parked line: the day, the statement words, in or out, the month, the days parked, what is left; and how it is resolved today */
function bsuRowHtml(item, currency) {
  const say = bkstE, side = item.side === 'cr' ? tx('Money in') : tx('Money out');
  return '<div class="bsu-row" data-testid="bank-suspense-row-' + say(item.entry_no) + '"><div class="bsu-head"><div class="grow"><b>' + say(shopDay(item.date)) + ' · ' + say(item.narration || item.entry_no) + '</b><br><span class="bsu-tag">' + say(side) + '</span><span class="bsu-tag">' + say(bkstMonth(item.date.slice(0, 7)) + ' ' + item.date.slice(0, 4)) + '</span><span class="bsu-tag">' + say(txf('{n} days parked', { n: item.days_open })) + '</span></div><div class="bsu-amt">' + say(bkMoney(item.open_minor, currency)) + '</div></div>' +
    '<div class="bsu-how" data-testid="bank-suspense-how">' + say(tx('To resolve it today: reverse the park in the Bank ledger, then answer the line again.')) + '</div></div>';
}
/** the list page: everything parked, all months, and the total */
function bsuPageHtml() {
  const trail = '<nav class="bkh-trail"><h3 class="bkh-acct">' + bkstE(tx('Parked in Suspense')) + '</h3></nav>';
  if (PARKED.failed) return trail + PARKED.failed;
  if (!PARKED.answer) return trail + '<div class="pe-note" role="status" data-testid="bank-suspense-reading">' + bkstE(tx('Reading the parked lines…')) + '</div>';
  const answer = PARKED.answer, rows = answer.items.map((item) => bsuRowHtml(item, answer.currency)).join('');
  return trail +
    '<div class="bsu-intro">' + bkstE(tx('Everything parked, across all months. Nothing here is in your accounts for real until you say what it is.')) + '</div><div id="bks_out" class="pe-slot" data-testid="bank-stmts-out"></div>' +
    (rows ? '<div class="bsu-list" data-testid="bank-suspense-list">' + rows + '<div class="bsu-total" data-testid="bank-suspense-total">' + bkstE(txf('Total parked {amount}', { amount: bkMoney(answer.total_minor, answer.currency) })) + '</div></div>' : '<div class="pe-note" data-testid="bank-suspense-none">' + bkstE(tx('Nothing is parked in Suspense.')) + '</div>');
}
/** the host takes the list page when the address says so */
function bsuDrawn(host) {
  if ((location.hash || '').replace(/^#\/?/, '#') !== PARKED_ADDRESS) return false;
  bsuRead().catch((failure) => bkQuiet('bank-suspense-read', failure));
  host.style.display = '';
  host.innerHTML = bsuPageHtml();
  return true;
}
/** open the list (its own address, so Back works) */
function bsuOpen() {
  bsuStale();
  if (typeof BANK_HUB !== 'undefined') BANK_HUB.acct = null; /* the account is left, as Add a statement leaves it: a read still running for it must not take the page and its address back (bghReadFile) */
  try { history.pushState({ bsu: 1 }, '', PARKED_ADDRESS); } catch (failure) { bkQuiet('bank-suspense-history', failure); }
  bankStmtPaint();
}
window.addEventListener('popstate', () => { if (typeof bankStmtPaint === 'function' && /^#\/?bank/.test(location.hash || '')) bankStmtPaint(); });
/** a learned rule whose answer is a PARK (a contra into the suspense ledger) is never kept or proposed as an answer: parking is "I do not know yet", not a fact about the payee. `suspenseCodes` = the codes of the chart's suspense-role ledgers */
function bsuParkRule(rule, suspenseCodes) {
  const event = rule && rule.event;
  if (!event || event.type !== 'contra') return false;
  const names = ['suspense'].concat((suspenseCodes || []).map((code) => String(code).toLowerCase()));
  return [event.to, event.from, event.account, event.ledger].some((one) => one != null && names.includes(String(one).toLowerCase()));
}
if (typeof module !== 'undefined') module.exports = { bsuShape, bsuParkRule, bsuRowHtml };
