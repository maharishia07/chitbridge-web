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
  var lastNumber = ''; var lastAnswer = null; /* the newest answered state, for a menu that cannot wait: true · false · null */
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
        lastAnswer = typeof flag === 'boolean' ? flag : null; lastNumber = (flag === true && answer.tax.number) || '';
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
    lastAnswer = null; lastNumber = '';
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
  /** the country pack's own reader of its tax number (ABN, TRN, GSTIN), or null */
  function readerOf(code) {
    var pack = typeof root.shopReg === 'function' ? root.shopReg(code) : null;
    return (pack && (pack.abn || pack.trn || pack.gstin)) || null;
  }
  /** the number as the country's pack writes it (ABN in groups); a number it cannot read stays as sent */
  function grouped(code, number) {
    var reader = number && readerOf(code),
      verdict = reader && typeof reader.check === 'function' ? reader.check(number) : null;
    return verdict && verdict.formatted ? verdict.formatted : number;
  }
  /** the tax number with the pack's own word (GSTIN · ABN · TRN), else the word and "not known" */
  function numberWords(answer) {
    var code = answer && answer.country && answer.country.code,
      word = typeof root.taxIdWord === 'function' ? root.taxIdWord(code) : wordOf('Tax number');
    return word + ' ' + (grouped(code, answer.tax && answer.tax.number) || wordOf('not known'));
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
  /** where the facts chip sits: after the crumbs and the role tag, before the period slot; on a phone its own last line of the bar (order 9), one small line, so the crumbs, role and way-back keep their one row */
  function placeChip(band, chip) {
    band.insertBefore(chip, band.querySelector('.bv-slot'));
  }
  /** the facts on the band's one line; when something on the line would be cut, the facts fold to a mark that holds them in its tooltip */
  function showFacts(band, chip, words) {
    chip.className = 'ba-reg';
    chip.textContent = words;
    chip.setAttribute('title', words + ' · ' + wordOf('Tax registration, read only: the owner keeps it'));
    if (isCrowded(band)) foldFacts(chip, words);
  }
  /** is the line too long: the band overflows, or the client's name in the crumbs is shortened */
  function isCrowded(band) {
    var name = band.querySelector('[data-testid=crumb-client]');
    return band.scrollWidth > band.clientWidth || (!!name && name.scrollWidth > name.clientWidth);
  }
  function foldFacts(chip, words) {
    chip.className = 'ba-reg ba-reg-folded';
    chip.textContent = 'ⓘ';
    chip.setAttribute('aria-label', words);
  }
  /** the band of a firm seat's client screen carries the client's registration, read only (no control, no link); only while a firm acts for a client, and the client's answer is forgotten when another client is entered */
  function paintBand(host) {
    var band = host && host.querySelector && host.querySelector('#ba_band');
    if (!band || !root.CBBooksActing || !root.CBBooksActing.isFirm()) return; /* a firm seat only: the owner has Country setup */
    if (!bandWired) {
      bandWired = true;
      root.CBBooksActing.onClear(reset); /* a client's answer never shows on another client */
      var style = root.document.createElement('style');
      style.textContent = '.ba-reg{font-size:12.5px;color:var(--grey);white-space:nowrap;flex:none;border-inline-start:1px solid var(--line-3,#d8ccb0);padding-inline-start:8px}.ba-reg.ba-reg-folded{border:0;padding:0;cursor:help}.bv-band .bv-slot:empty{display:none}.bv-band .ba-tools{margin-inline-start:auto}'; /* LW25-23 (Athi 25 Dec): one line, never two; with no room the facts go to the tooltip of a small mark (fitBand), then the client's name in the crumbs shortens */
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
    paintFacts(band, chip);
  }
  /** the facts, painted at once; when the page's country pack is still on its way (Accounts loads it late) they are painted once more with it, so the number reads in the pack's groups */
  function paintFacts(band, chip) {
    readAnswer();
    var asked = held;
    asked.promise.then(function (answer) {
      showFacts(band, chip, bandWords(answer, onPhone()));
      var late = root.CBLate;
      if (!late) return;
      late.ready('tax').then(function () {
        if (chip.isConnected && held === asked) showFacts(band, chip, bandWords(answer, onPhone())); /* not after the band was redrawn, nor after another client was entered */
      });
    });
  }
  root.CBTaxReg = { read: read, readAnswer: readAnswer, bandWords: bandWords, paintBand: paintBand, creditOf: creditOf, known: known, knownNumber: function () { return lastNumber; }, showsTaxWords: showsTaxWords, reset: reset };
})(typeof window !== 'undefined' ? window : globalThis);
