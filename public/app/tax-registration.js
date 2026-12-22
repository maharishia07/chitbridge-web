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
  /** does the country's pack offer a choice of basis (pack.tax.timing.bases holds two or more: Australia's cash or accrual)? false where it holds one (India, the UAE) and when no pack is known */
  function offersBasis(code) {
    var pack = typeof root.shopReg === 'function' ? root.shopReg(code) : null,
      bases = pack && pack.tax && pack.tax.timing && pack.tax.timing.bases;
    return !!bases && bases.length > 1;
  }
  /** the basis the owner stated (cash or accrual); else "basis not known" only where the pack offers the choice, and nothing where it does not (the question would not exist) */
  function basisWords(answer) {
    var basis = (answer && answer.asked && answer.asked.basis) || '';
    if (basis === 'cash' || basis === 'accrual') return wordOf(basis + ' basis');
    return offersBasis(answer && answer.country && answer.country.code) ? wordOf('basis not known') : '';
  }
  /** the tax number with the pack's own word (GSTIN · ABN · TRN), else the word and "not known" */
  function numberWords(answer) {
    var code = answer && answer.country && answer.country.code,
      word = typeof root.taxIdWord === 'function' ? root.taxIdWord(code) : wordOf('Tax number');
    return word + ' ' + ((answer.tax && answer.tax.number) || wordOf('not known'));
  }
  /** ACC-449: the client's registration in words for a firm seat, read only: what the server sent, and "not known" for what it did not (never blank, never 0) */
  function bandWords(answer, short) {
    var registered = answer && answer.tax && answer.tax.registered;
    if (registered === false) return wordOf('Not registered for tax');
    if (registered !== true) return wordOf('Tax registration not known');
    return [short ? '' : wordOf('Tax registered'), numberWords(answer), basisWords(answer)].filter(Boolean).join(' · '); /* short (a phone): the number and the basis, one line, so the facts never cost the bar a second line */
  }
  /** is this a phone-width screen (the bar's phone rules: max 700 px) */
  function onPhone() {
    return !!(root.matchMedia && root.matchMedia('(max-width:700px)').matches);
  }
  /** where the facts chip sits: on a phone inside the way-back row (one flex row by construction, so the bar is no taller than without them: W19); wide, after the crumbs and the role tag, before the period slot */
  function placeChip(band, chip) {
    var tools = band.querySelector('.ba-tools');
    if (onPhone() && tools) tools.insertBefore(chip, tools.firstChild);
    else band.insertBefore(chip, band.querySelector('.bv-slot'));
  }
  /** the band of a firm seat's client screen carries the client's registration, read only (no control, no link); only while a firm acts for a client, and the client's answer is forgotten when another client is entered */
  function paintBand(host) {
    var band = host && host.querySelector && host.querySelector('#ba_band');
    if (!band || !root.CBBooksActing || !root.CBBooksActing.isFirm()) return; /* a firm seat only: the owner has Country setup */
    if (!bandWired) {
      bandWired = true;
      root.CBBooksActing.onClear(reset); /* a client's answer never shows on another client */
      var style = root.document.createElement('style');
      style.textContent = '.ba-reg{font-size:13px;color:var(--grey);white-space:normal;overflow-wrap:anywhere;min-width:0;flex:0 1 auto;max-width:100%}@media (min-width:701px){.bv-band .ba-reg{flex:0 0 auto;white-space:nowrap}}@media (max-width:700px){.bv-band .ba-tools{flex:1 1 100%}.ba-tools .ba-reg{order:0;flex:1 1 0;font-size:12px;line-height:1.2;max-height:2.4em;overflow:hidden}}'; /* FW4-06: the facts WRAP (never cut mid-word with an ellipsis: cash basis is the fact an adviser needs); on a wide screen they stay on the one line; on a phone they share the way-back button's row, so the first data starts no lower (W19) */
      root.document.head.appendChild(style);
    }
    var chip = band.querySelector('[data-testid="ba-registration"]');
    if (!chip) {
      chip = root.document.createElement('span');
      chip.className = 'ba-reg';
      chip.setAttribute('data-testid', 'ba-registration');
      chip.setAttribute('title', wordOf('Tax registration, read only: the owner keeps it'));
      placeChip(band, chip);
    }
    readAnswer().then(function (answer) {
      chip.textContent = bandWords(answer, onPhone());
    });
  }
  root.CBTaxReg = { read: read, readAnswer: readAnswer, bandWords: bandWords, paintBand: paintBand, creditOf: creditOf, known: known, showsTaxWords: showsTaxWords, reset: reset };
})(typeof window !== 'undefined' ? window : globalThis);
