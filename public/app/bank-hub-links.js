/* app/bank-hub-links.js — links OUT of a bank account's page to Receivables, Payables and Cheques, and the return bar that brings you BACK to the same place (bank flow v2, 17 Dec 2026)
 * OWNS      BANK_RETURN (the place left: account, tab, month) · bhlPlaceOf (pure) · bhlLinksHtml (the three buttons) · bankLinkOut (the press) · bhlBarHtml (pure: the bar's words) · bhlBarPaint (draws or removes the bar over a Ledger view) · bankLinkBack (the return)
 * CALLED BY bank-hub-tabs.js bankHubPageHtml (the links) · cap-books.js bkTab (the bar; one line); tests e2e/bank-hub-links.test.cjs
 * FLOW      the account page ──▶ Receivables | Payables (bkDues with its side, via BK.duesPick) | Cheques (bkTab) ──▶ the return bar names the account and the tab you left ──▶ "Back" opens the Bank view again; BANK_HUB (account, tab, month) was never cleared, so the page is where it was.
 * ⭐ NOTHING IS COPIED: the three views are the Ledger's own; this file only opens them and remembers the way back. Nothing posts.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      reads (navigation only)
 */
'use strict';
const BANK_RETURN = { place: null };
const BHL_VIEWS = { rcv: { tab: 'dues', words: 'Receivables' }, pay: { tab: 'dues', words: 'Payables' }, cheques: { tab: 'cheques', words: 'Cheques' } };
/** the place to come back to: { acct, tab, month } from the page's own place, or null when no account is open */
const bhlPlaceOf = (hub) => (hub && hub.acct ? { acct: String(hub.acct), tab: hub.tab || 'statements', month: hub.month || '' } : null);
/** the three buttons on the account page */
function bhlLinksHtml() {
  return '<details class="bhl-menu" data-testid="bank-hub-links"><summary class="bks-link" aria-label="' + bkstE(tx('More')) + '" data-testid="bank-hub-more">…</summary><span class="bhl-links">' + ['rcv', 'pay', 'cheques'].map((kind) => '<button data-cbsid="BKS014-B99" type="button" class="bks-btn" data-testid="bank-link-' + kind + '" data-kind="' + kind + '" onclick="bankLinkOut(this.dataset.kind)">' + bkstE(tx(BHL_VIEWS[kind].words)) + '</button>').join(' ') + '</span></details>';
}
/** the press: remember the place, then open the Ledger's own view */
function bankLinkOut(kind) {
  const view = BHL_VIEWS[kind];
  if (!view) return;
  BANK_RETURN.place = bhlPlaceOf(BANK_HUB);
  if (view.tab === 'dues') bhlDuesOn(kind);
  bkTab(view.tab);
}
/** the Ledger's Dues view opens on ONE side (Receivables or Payables) for the next paint only: the view's own painter is swapped in through BK.views and put back as it runs */
function bhlDuesOn(side) {
  const book = BK, was = book.views;
  book.views = Object.assign({}, was, { dues: (target) => { book.views = was; return bkDues(target, side); } });
}
/** the bar's words: "Back to Bank · Everyday · Needs you", the account named by `nameOf(code)` and the tab by `tabWords` */
function bhlBarHtml(place, nameOf, tabWords) {
  if (!place || typeof CBBack !== 'undefined') return ''; /* the title row's way back says it (way-back.js) */
  const where = [tx('Bank'), nameOf(place.acct), tabWords[place.tab] ? tx(tabWords[place.tab]) : ''].filter(Boolean).join(' · ');
  return '<button data-cbsid="BKS014-B99" type="button" class="bks-btn" data-testid="bank-return" onclick="bankLinkBack()">← ' + bkstE(tx('Back to')) + ' ' + bkstE(where) + '</button>';
}
const BHL_TAB_WORDS = { statements: 'Statements', guessed: 'Guessed', needs: 'Needs you', all: 'All lines', months: 'Months' };
/** called by bkTab for every view opened: the bar shows over Receivables, Payables and Cheques while there is a place to return to, and goes away on any other view */
function bhlBarPaint(tabName) {
  const body = document.getElementById('bk_body');
  let bar = document.getElementById('bk_return');
  if (!BANK_RETURN.place || (tabName !== 'dues' && tabName !== 'cheques')) {
    if (bar) bar.remove();
    if (tabName !== 'dues' && tabName !== 'cheques') BANK_RETURN.place = null;
    return;
  }
  if (!body || !body.parentNode) return;
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'bk_return';
    bar.className = 'bkh-trail';
    bar.setAttribute('data-testid', 'bank-return-bar');
    body.parentNode.insertBefore(bar, body);
  }
  bar.innerHTML = bhlBarHtml(BANK_RETURN.place, (code) => ((typeof bkhAccountByCode === 'function' && bkhAccountByCode(code)) ? bkstAccountName(bkhAccountByCode(code)) : code), BHL_TAB_WORDS);
}
/** the return: the Bank view opens on the account page where it was left */
function bankLinkBack() {
  const place = BANK_RETURN.place;
  BANK_RETURN.place = null;
  if (!place) return bkTab('bank');
  const bankPlace = BANK_HUB;
  bankPlace.acct = place.acct;
  bankPlace.tab = place.tab;
  bankPlace.month = place.month;
  bkTab('bank');
  bhtKeepAddress(); /* the view wrote the page's name alone: the account page's own address again */
}
/** the Ledger's bkTab also paints the return bar: wrapped once here, so the Ledger's own file is untouched */
if (typeof bkTab === 'function' && !bkTab.bhlWrapped) {
  const bkTabOwn = bkTab;
  bkTab = (tabName, silent) => {
    bhlBarPaint(tabName);
    return bkTabOwn(tabName, silent);
  };
  bkTab.bhlWrapped = true;
}
if (typeof module !== 'undefined') module.exports = { bhlPlaceOf, bhlBarHtml, BHL_VIEWS };
