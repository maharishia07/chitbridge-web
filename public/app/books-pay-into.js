/* app/books-pay-into.js — WHICH ACCOUNT the money of Pay / Receive goes through (W2-58): asked only when the shop has more than one bank (or cash) account.
 * OWNS      CBPayInto: the box under How, its choices (the bank or cash ledgers, by the Bank page's own rule bkbBanks), the usual one chosen, and `account` on the payment body when another is picked
 * CALLED BY app/cap-books.js payOpen · payModePaint · payBody (Receive and Pay alike) · loaded by app/books-start.js
 * FLOW      open -> booksAccounts -> How = bank or cheque: the bank ledgers, cash: the cash ledgers -> more than one? the choice -> POST /api/books/payments { account }
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ THE SERVER DECIDES whether the account fits (api lib/books-pay-account); the usual account is never sent, so a payment left alone is posted as before.
 */
'use strict';
/** the band's own question after a W1/W2: with a part held by a dispute the server's words already say why, so it asks "anyway" (nothing was paid before) */
function payBandAsk(form) {
  if (form.heldByDispute) return form.kind === 'supplier' ? 'Pay {amt} anyway?' : 'Receive {amt} anyway?';
  var repeat = payOpenWarnings().some(function (item) { return item.code === 'same_again'; }); /* W2-44: "again" only when the same money was already recorded */
  if (repeat) return form.kind === 'supplier' ? 'Pay {amt} again as an advance?' : 'Receive {amt} again as an advance?';
  return form.kind === 'supplier' ? 'Pay {amt} and keep the extra as an advance?' : 'Receive {amt} and keep the extra as an advance?';
}
/** the one sentence about how far back the books look for the same money (api lib/books.js: a receipt recorded in the last 24 hours and dated the shop's today); the Receive form and the Bank's keep-on-account line both say it */
function bkPayWindowWords() {
  return tx('We warn you if the same amount was already recorded today. Older ones are not checked.');
}
var CBPayInto = (function () {
  var accounts = [], usual = '', drawnFor = '', unread = '';
  /** where the choice is drawn, under How */
  function slot() { return '<div id="pay_into" data-testid="pay_into"></div>'; }
  /** the ledger role a way of paying settles in; '' for a card or UPI, whose own clearing ledger is the server's */
  function roleOf(mode) {
    if (mode === 'cash') return 'cash';
    return mode === 'bank' || mode === 'cheque' ? 'bank' : '';
  }
  /** the accounts a way of paying can go through */
  function listFor(role) {
    if (!role || typeof bkbBanks !== 'function') return [];
    return bkbBanks(accounts, role).filter(function (item) { return !item.role || item.role === role; });
  }
  /** draw the choice for this way of paying: nothing when there is only one account */
  function show(mode) {
    var box = document.getElementById('pay_into');
    if (!box) return;
    var role = roleOf(mode), list = listFor(role);
    usual = '';
    drawnFor = '';
    if (unread && role) { box.innerHTML = '<p class="pe-note" data-testid="pay_into_unread">' + String(unread).replace(/</g, '&lt;') + '</p>'; return; }
    if (list.length < 2) { box.innerHTML = ''; return; }
    drawnFor = role;
    usual = String((list.filter(function (item) { return item.role === role; })[0] || list[0]).code);
    box.innerHTML = ui.select({ mount: 'ACC002-U35', id: 'pay_account', testid: 'pay_account', label: role === 'cash' ? 'Cash account' : 'Bank account', value: usual, options: list.map(function (item) { return { value: String(item.code), label: item.name }; }) });
  }
  /** read the shop's accounts once the sheet is open; a failed read leaves the usual account, as before */
  async function fill(mode) {
    accounts = [];
    unread = '';
    try {
      if (typeof CBLate !== 'undefined') await CBLate.ready('bank');
      accounts = ((await api('booksAccounts')) || {}).accounts || [];
    } catch (failure) {
      var usualWords = tx('Your accounts could not be read. This goes to the usual one.');
      unread = typeof cbRefusalSaid === 'function' ? cbRefusalSaid(failure, usualWords) : usualWords; /* painted by show() below, in the server's words when it gave a reason */
      if (typeof cbQuiet === 'function') cbQuiet('pay-into: the accounts could not be read, the usual one is used', failure);
    }
    show(typeof payMode === 'function' ? payMode() : mode); /* How may have moved while the accounts were on their way */
  }
  /** the payment body, with the account only when it is not the usual one */
  function body(payment) {
    var picked = (document.getElementById('pay_account') || {}).value;
    if (usual && picked && picked !== usual && drawnFor === roleOf(payment.mode)) payment.account = picked;
    return payment;
  }
  return { slot: slot, show: show, fill: fill, body: body };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CBPayInto;
