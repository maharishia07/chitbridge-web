/* app/tax-registration.js — THE ONE WEB READER OF "IS THIS SHOP REGISTERED FOR ITS TAX" (G1, Task-17 re-score 4 Dec 2026).
 * CARD 28-platform-and-operations/country-setup
 * OWNER     cb-settings
 * ID        CMP100
 * RISK      plain
 *
 * ⭐ ONE READER: the server holds the owner's answer once (api lib/country-setup registrationOfShop, lib/tax-facts); this file is its one web copy of the ANSWER, never a second rule.
 *   A screen that would paint a tax word (Income, tax out · GST fields · a return ask) asks CBTaxReg.showsTaxWords() and paints the tax-free wording when it says false.
 * ⭐ UNKNOWN IS THE SAFE SIDE: registered true → tax words; false (ONLY the owner's explicit "not registered") → none; null (never said, or the read failed or the seat may not read it) → tax words, as before.
 * ⭐ ONE READ: one GET /api/governance/country-setup a minute for the whole page (the answer is shared by every caller); a failed read is not remembered; reset() after the owner saves the Tax row.
 * Host globals (accounts.html · finance.html · catalogue pages): api (EP.countrySetup from app/accounts-shell.js).

 * OWNS      CBTaxReg { read · creditOf · known · showsTaxWords · reset }
 * CALLED BY accounts.html (the return's menu entry) · app/cap-opening.js (the tax ledgers offered) · app/cap-books-overview.js (Income, tax out) · further tax-word screens as they move (e2e/g1-tax-word-readers.test.cjs lists who is still to move)
 * FLOW      read() → api('countrySetup') → answer.tax.registered (boolean | absent) → true | false | null → showsTaxWords(state)
 */
'use strict';
(function (root) {
  var HOLD_MS = 60000;
  var held = null; /* { at, promise } */
  var lastAnswer = null; /* the newest answered state, for a menu that cannot wait: true · false · null */
  /** the shop's registration: true · false · null (unknown); never throws, never caches a failure */
  function read() {
    var now = Date.now();
    if (held && now - held.at < HOLD_MS) return held.promise;
    var mine = { at: now, promise: null };
    mine.promise = Promise.resolve()
      .then(function () {
        return root.api('countrySetup');
      })
      .then(function (answer) {
        var flag = answer && answer.tax && answer.tax.registered;
        lastAnswer = typeof flag === 'boolean' ? flag : null;
        return lastAnswer;
      })
      .catch(function () {
        if (held === mine) held = null; /* a failed read is asked again next time */
        return null;
      });
    held = mine;
    return mine.promise;
  }
  /** FIN-116b: may this shop claim input credit, as the SERVER says it (answer.tax.input_credit): true · false · null (key absent or a read that failed is unknown, never yes) */
  function creditOf(answer) {
    var flag = answer && answer.tax && answer.tax.input_credit;
    return typeof flag === 'boolean' ? flag : null;
  }
  /** true unless the owner said "not registered": unknown shows the tax words */
  function showsTaxWords(state) {
    return state !== false;
  }
  /** the newest answer already read, without asking: null until a read has answered (the safe side) */
  function known() {
    return lastAnswer;
  }
  /** forget the answer (the owner saved the Tax row, or another login) */
  function reset() {
    held = null;
    lastAnswer = null;
  }
  root.CBTaxReg = { read: read, creditOf: creditOf, known: known, showsTaxWords: showsTaxWords, reset: reset };
})(typeof window !== 'undefined' ? window : globalThis);
