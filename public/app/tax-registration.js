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

 * OWNS      CBTaxReg { read · readAnswer · bandWords · paintBand · creditOf · known · showsTaxWords · reset }
 * CALLED BY accounts.html (the return's menu entry) · app/cap-opening.js (the tax ledgers offered) · app/cap-books-overview.js (Income, tax out) · further tax-word screens as they move (e2e/g1-tax-word-readers.test.cjs lists who is still to move)
 * FLOW      read() → api('countrySetup') → answer.tax.registered (boolean | absent) → true | false | null → showsTaxWords(state)
 */
'use strict';
(function (root) {
  var HOLD_MS = 60000;
  var held = null; /* { at, promise } */
  var bandWired = false;
  var lastAnswer = null; /* the newest answered state, for a menu that cannot wait: true · false · null */
  /** the whole answer of the ONE read (a firm seat gets the cut one: country, tax.registered, tax.number, asked.basis); null when it failed; never throws, never caches a failure */
  function readAnswer() {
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
        return answer || null;
      })
      .catch(function () {
        if (held === mine) held = null; /* a failed read is asked again next time */
        return null;
      });
    held = mine;
    return mine.promise;
  }
  /** the shop's registration: true · false · null (unknown); never throws, never caches a failure */
  function read() {
    return readAnswer().then(function () {
      return lastAnswer;
    });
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
  /** one word through the page's translator when it has one */
  function wordOf(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  /** the basis the owner stated (cash or accrual), else "basis not known" */
  function basisWords(answer) {
    var basis = (answer && answer.asked && answer.asked.basis) || '';
    return basis === 'cash' ? wordOf('cash basis') : basis === 'accrual' ? wordOf('accrual basis') : wordOf('basis not known');
  }
  /** the tax number with the pack's own word (GSTIN · ABN · TRN), else the word and "not known" */
  function numberWords(answer) {
    var code = answer && answer.country && answer.country.code,
      word = typeof root.taxIdWord === 'function' ? root.taxIdWord(code) : wordOf('Tax number');
    return word + ' ' + ((answer.tax && answer.tax.number) || wordOf('not known'));
  }
  /** ACC-449: the client's registration in words for a firm seat, read only: what the server sent, and "not known" for what it did not (never blank, never 0) */
  function bandWords(answer) {
    var registered = answer && answer.tax && answer.tax.registered,
      head = wordOf('Tax registration') + ': ';
    if (registered === false) return head + wordOf('not registered');
    if (registered !== true) return head + wordOf('not known');
    return [head + wordOf('registered'), numberWords(answer), basisWords(answer)].join(' · ');
  }
  /** the band of a firm seat's client screen carries the client's registration, read only (no control, no link); only while a firm acts for a client, and the client's answer is forgotten when another client is entered */
  function paintBand(host) {
    var band = host && host.querySelector && host.querySelector('#ba_band');
    var acting = root.CBBooksActing && root.CBBooksActing.current();
    if (!band || !acting || acting.role === 'owner') return; /* a firm seat only: the owner has Country setup */
    if (!bandWired) {
      bandWired = true;
      root.CBBooksActing.onClear(reset); /* a client's answer never shows on another client */
      var style = root.document.createElement('style');
      style.textContent = '.ba-reg{font-size:13px;color:var(--grey);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}@media (max-width:700px){.bv-band .ba-reg{order:6;flex:1 1 100%;white-space:normal}}';
      root.document.head.appendChild(style);
    }
    var chip = band.querySelector('[data-testid="ba-registration"]');
    if (!chip) {
      chip = root.document.createElement('span');
      chip.className = 'ba-reg';
      chip.setAttribute('data-testid', 'ba-registration');
      chip.setAttribute('title', wordOf('Read only: the owner keeps this'));
      band.insertBefore(chip, band.querySelector('.bv-slot'));
    }
    readAnswer().then(function (answer) {
      chip.textContent = bandWords(answer);
    });
  }
  root.CBTaxReg = { read: read, readAnswer: readAnswer, bandWords: bandWords, paintBand: paintBand, creditOf: creditOf, known: known, showsTaxWords: showsTaxWords, reset: reset };
})(typeof window !== 'undefined' ? window : globalThis);
