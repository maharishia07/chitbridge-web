/* app/cap-country-tax.js — Country setup, the tax row: registered or not, scheme, number and its check, registered-since, the tax body of the write (split from cap-country.js, moved verbatim).
 * OWNS      the tax registration row and its rules: csuWarningsHTML (the save's warnings) · csuTaxRow · csuTaxIdWhy · csuGstinWhy · csuRegisteredOnWhy · csuTaxBody · csuDeregisters · csuDeregisterConfirm · csuTaxNeedsPick (R49 number check, SET-49 pick, SET-86 stop-charging confirm, SET-87 registered-since)
 * WHY HERE  one responsibility that changes when a country registration rules change; the rest of the Country step (country · money · year · zone · supplies · the save) changes for other reasons, so REQ-COUNTRY-FIRST lands in cap-country.js alone
 * CALLED BY cap-country.js (csuRowsHTML, csuSet, csuSaveBody, csuSave); loaded first through CAP_WITH.country (app.html) and a script tag before cap-country.js (settings.html)
 * DEPENDS ON one-way, at call time only (this file declares functions and runs nothing at load): csuRow · csuSel · csuSet · CSU · csuScheme · csuPack · csuTaxIdHint from cap-country.js; tx · txf · esc · packRegForm · taxIdWord from the shell; cap-country.js reads no field of this file
 * FLOW      csuSet(field) ──▶ csuTaxIdWhy / csuRegisteredOnWhy ──▶ CSU.taxErr ──▶ csuTaxRow paints · Save ──▶ csuTaxNeedsPick ──▶ csuTaxBody (+ csuDeregisters ──▶ csuDeregisterConfirm)
 * CARD      28-platform-and-operations/country-setup
 * ID        LIB007
 * OWNER     cb-accounting
 * RISK      money (the registered answer decides whether every new invoice carries tax)
 */
'use strict';
/**
 * R49 · R7: THE TAX NUMBER IS CHECKED WHEN THE PERSON LEAVES THE BOX, by the checker the server uses for that country (api profile.taxIdRefusal): a GSTIN by
 * profile-map.gstinChecksum (the engine /engine/profilemap.js, loaded on first need), an ABN / TRN by the pack's own check() (CBRegulation, /engine/tax.js).
 * Returns '' when fine (or when the checker is not here — the server still refuses on Save), else the reason in words. A GSTIN's 'format' answer covers a
 * wrong shape AND a holder letter outside CPHFATBLJG; they are told apart as the server does (api profile.gstinCheck): swap in a valid letter and ask again.
 */
function csuGstinWhy(number, country) {
  var profileMap = window.CBProfileMap;
  if (!profileMap) return '';
  var checked = profileMap.gstinChecksum(number),
    idWord = taxIdWord(country);
  if (checked.ok) return '';
  if (checked.reason !== 'format') return txf('That {id} does not check out — look at the last character.', { id: idWord });
  var upper = String(number).trim().toUpperCase();
  return profileMap.gstinChecksum(upper.slice(0, 5) + 'C' + upper.slice(6)).reason === 'format'
    ? txf('That does not look like a {id} (15 characters, e.g. 27AAPFU0939F1ZV).', { id: idWord })
    : txf(
        'Place 6 of the {id} is the holder type and is not valid here — P person, C company, F firm, H HUF, T trust, A association, B body of individuals, L local authority, J juridical person, G government.',
        { id: idWord }
      );
}
/** W-07: the tax number as the PACK writes it (ABN: 98 765 432 122 — the pack check's own `formatted`); a number it cannot read stays as typed */
function csuTaxIdShown(country, number) {
  var typed = String(number || '').trim(),
    taxId = typed ? csuTaxIdPack(country) : null,
    verdict = taxId && typeof taxId.check === 'function' ? taxId.check(typed) : null;
  return verdict && verdict.ok && verdict.formatted ? verdict.formatted : typed;
}
/** the country pack's tax-number reader (ABN · TRN · GSTIN), or null */
function csuTaxIdPack(country) {
  var pack = csuPack(country);
  return (pack && (pack.abn || pack.trn || pack.gstin)) || null;
}
/** W-07: a day as the shop's locale writes it (never the stored ISO 2026-07-01) */
function csuDayShown(iso) {
  try {
    return typeof CBLocale !== 'undefined' && iso ? CBLocale.date(iso) : iso;
  } catch (_) {
    return iso;
  }
}
/** W-34: the sentence naming each character that is not a digit in a typed number, or '' when all are digits */
function csuNonDigits(text) {
  var wrongChars = [];
  text.split('').forEach(function (ch) {
    if (!/\d/.test(ch) && wrongChars.indexOf(ch) < 0) wrongChars.push(ch);
  });
  if (!wrongChars.length) return '';
  var quoted = wrongChars.map(function (ch) { return "'" + ch + "'"; }).join(', ');
  return tx('Only digits.') + ' ' + quoted + ' ' + (wrongChars.length > 1 ? tx("aren't allowed.") : tx("isn't allowed."));
}
/** W-34: how many digits the pack takes (a range when it has one) against how many were typed */
function csuDigitsNeeded(lo, hi, typedCount) {
  if (lo < hi) return txf('{lo} or {n} digits needed, {m} typed.', { lo: lo, n: hi, m: typedCount });
  return txf('{n} digits needed, {m} typed.', { n: hi, m: typedCount });
}
/** W-34: the pack's number shape ({ length, numeric }, served by the api in countries[].tax.id_shape) → what is wrong with what is typed, in words; '' when the shape is right.
    The SAME sentences the api refuses with (lib/tax-id-shape.explain); the pack's checksum is asked after this. */
function csuTaxShapeWhy(country, typed) {
  var shape = csuIdShape(country),
    text = csuUntyped(typed);
  if (!shape || !text) return '';
  var letters = shape.numeric ? csuNonDigits(text) : '';
  if (letters) return letters;
  var shortest = shape.min || shape.length; /* a pack that takes a range (NZ IRD: 8 or 9) says both, as the api does */
  if (text.length >= shortest && text.length <= shape.length) return '';
  return csuDigitsNeeded(shortest, shape.length, text.length);
}
/** W-34: the pack's number shape for a country (served as countries[].tax.id_shape), or null */
function csuIdShape(country) {
  var pack = csuPackOf(country);
  return (pack && pack.tax && pack.tax.id_shape) || null;
}
/** a typed number without its spaces and dashes */
function csuUntyped(typed) {
  return String(typed == null ? '' : typed).replace(/[\s-]/g, '');
}
/** W-34: the number box checks as the person types: the reason appears under it and Save waits; no repaint (focus stays) */
function csuTaxLive(input) {
  if (!CSU.edit) return;
  var why = csuTaxShapeWhy(CSU.edit.country, input.value);
  var line = document.getElementById('cs-tax-error'),
    save = document.getElementById('cs-save');
  if (line) line.textContent = why;
  if (save) save.disabled = !!why;
  CSU.liveWhy = why;
}
/** load the profile-map engine once, then check the typed number again */
function csuLoadProfileMap() {
  if (CSU.pmLoading) return;
  CSU.pmLoading = true;
  var script = document.createElement('script');
  script.src = '/engine/profilemap.js';
  script.onload = function () {
    if (CSU.edit && packRegForm(CSU.edit.country).idCheck === 'profilemap') csuSet('number', CSU.edit.number);
  };
  document.head.appendChild(script);
}
/** why a typed tax number is refused, in words (empty when nothing is typed or it passes): the country's number shape first, then the pack's own check; the profile-map engine loads once, on demand */
function csuTaxIdWhy(country, number) {
  var typed = String(number == null ? '' : number).trim();
  if (!typed) return '';
  var shapeWhy = csuTaxShapeWhy(country, typed);
  if (shapeWhy) return shapeWhy;
  if (packRegForm(country).idCheck === 'profilemap') {
    if (!window.CBProfileMap) {
      csuLoadProfileMap();
      return '';
    }
    return csuGstinWhy(typed, country);
  }
  var taxId = csuTaxIdPack(country);
  if (taxId && typeof taxId.check === 'function') {
    var verdict = taxId.check(typed);
    if (!verdict.ok) return tx(verdict.why || 'That tax number does not check out.');
  }
  return '';
}
/** WALK-REG R8: what Regular and Composition mean — an ⓘ, never a line under the row (India's GST; AU and AE have no composition) */
var CSU_SCHEME_WHY = {
  regular: 'GST on every bill, input credit, tax invoice',
  composition: 'flat % of turnover, no GST on the bill, bill of supply, no input credit, no inter-state sales'
};
/** the ⓘ beside a scheme word: its meaning on hover */
function csuSchemeInfo(scheme) {
  return (
    ' <span data-testid="cs-scheme-info" title="' +
    esc(tx(CSU_SCHEME_WHY[scheme] || CSU_SCHEME_WHY.regular)) +
    '" style="cursor:help;color:var(--grey)">ⓘ</span>'
  );
}
/** SET-87: today as the owner's own calendar says it (the server checks again in the shop's zone) */
function csuTodayISO() {
  var now = new Date();
  var pad = function (n) {
    return (n < 10 ? '0' : '') + n;
  };
  return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
}
/** SET-87: '' when the registration day is fine or not given (it may be earlier than the shop's sign-up), else why not: it cannot be in the future */
function csuRegisteredOnWhy(day) {
  return day && day > csuTodayISO() ? tx('The registration day cannot be in the future.') : '';
}
/** the tax registration row: registered or not, India's regular / composition scheme, and the number */
function csuTaxRow(e, sources) {
  var india = packRegForm(e.country).schemes.length > 1; /* the pack offers a choice of scheme (India: regular · composition) */
  var summary = csuTaxSummary(e, india);
  return csuTaxRowHTML(e, sources, india, summary);
}
/** what the Tax row says once answered: "Not set yet" while unknown (SET-49), else the scheme and number, or "Not registered" */
function csuTaxSummary(e, india) {
  if (e.registered === null) return esc(tx('Not set yet'));
  return e.registered
    ? [
        india ? esc(e.scheme === 'composition' ? tx('Composition') : tx('Regular')) + csuSchemeInfo(e.scheme) : esc(tx('Registered')),
        esc(csuTaxIdShown(e.country, e.number)), /* no number yet: no empty part, so no stray dot after "Registered" */
        e.registeredOn ? esc(txf('since {d}', { d: csuDayShown(e.registeredOn) })) : ''
      ]
        .filter(Boolean)
        .join(' · ')
    : esc(tx('Not registered'));
}
/** the registered pick (no default): not registered, or registered for this country's scheme */
function csuTaxRegPick(e) {
  return csuSel(
    'cs-tax-reg',
    'registered',
    [
      { v: '', t: tx('Pick one'), off: e.registered !== null },
      { v: 'no', t: tx('Not registered') },
      { v: 'yes', t: txf('Registered for {s}', { s: csuScheme(e.country) }) }
    ],
    e.registered === null ? '' : e.registered ? 'yes' : 'no'
  );
}
/** India's regular / composition pick, with its info mark; empty unless registered under a pack that offers a choice */
function csuTaxSchemePick(e, india) {
  if (!(e.registered && india)) return '';
  return (
    '<span style="display:flex;align-items:center;gap:6px">' +
    csuSel(
      'cs-tax-scheme',
      'scheme',
      [
        { v: 'regular', t: tx('Regular'), title: tx(CSU_SCHEME_WHY.regular) },
        { v: 'composition', t: tx('Composition'), title: tx(CSU_SCHEME_WHY.composition) }
      ],
      e.scheme
    ) +
    csuSchemeInfo(e.scheme) +
    '</span>'
  );
}
/** W-34: a numeric pack format gets the digits keyboard */
function csuTaxInputMode(country) {
  var pack = csuPackOf(country),
    shape = pack && pack.tax && pack.tax.id_shape;
  return shape && shape.numeric ? ' inputmode="numeric" autocomplete="off"' : '';
}
/** ABN-HOME (Athi 16 Dec): the pack's number is a BUSINESS number kept whether or not the shop is registered (the answer's top-level tax_id_registers === false, AU's ABN) — read from the answer, never the country code */
function csuKeepsNumber() {
  return !!(CSU.p && CSU.p.tax_id_registers === false);
}
/** why the tax row is refused now: the typed number's check (kept or registered), then a registration day in the future; '' when it passes */
function csuTaxWhy(e) {
  var numberWhy = (e.registered || csuKeepsNumber()) && e.number ? csuTaxIdWhy(e.country, e.number) : '';
  return numberWhy || (e.registered ? csuRegisteredOnWhy(e.registeredOn) : '');
}
/** the tax number box; empty unless registered, or the pack keeps a business number whatever the answer */
function csuTaxNumberInput(e) {
  /* unsaved-covered-by: public/app/cap-country.js::csuGuard (this box is a row of the Country screen, whose one registration there asks on every exit, on settings.html and on app.html) */
  if (!e.registered && !csuKeepsNumber()) return '';
  return ( /* unsaved-blur-ok: country-tax */
    '<label for="cs-tax-number" data-testid="cs-tax-number-label" style="font-size:.9em">' + esc(taxIdWord(e.country)) + '</label>' + /* the pack's own word (ABN · GST/IRD number · GSTIN · TRN), never a country in code */
    '<input data-cbsid="ACC002-I06" class="inp" id="cs-tax-number" data-testid="cs-tax-number"' +
    csuTaxInputMode(e.country) +
    ' oninput="csuTaxLive(this)" placeholder="' +
    esc(csuTaxIdHint(e.country)) +
    '" value="' +
    esc(e.number) +
    '" onchange="csuSet(\'number\', this.value)">'
  );
}
/** the registered-since date box; empty unless registered */
function csuTaxSinceInput(e) {
  /* unsaved-covered-by: public/app/cap-country.js::csuGuard (this date is a row of the Country screen, whose one registration there asks on every exit, on settings.html and on app.html) */
  if (!e.registered) return '';
  return (
    '<label style="display:flex;align-items:center;gap:6px;font-size:.9em">' +
    esc(tx('Registered since')) + /* unsaved-blur-ok: country-since */
    '<input data-cbsid="ACC002-I07" class="inp" type="date" data-cbdate id="cs-tax-registered-on" data-testid="cs-tax-registered-on" max="' +
    esc(csuTodayISO()) +
    '" value="' +
    esc(e.registeredOn) +
    '" onchange="csuSet(\'registeredOn\', this.value)"></label>' +
    csuTaxSinceSkip(e)
  );
}
/** W-44: the way past the date for a shop registered before it began using the books: no day is sent (the server keeps its own); only on the first-day flow */
function csuTaxSinceSkip(e) {
  if (!e.number || e.registeredOn || !csuFirstSetup()) return '';
  return (
    '<label style="display:flex;align-items:center;gap:6px;font-size:.9em"><input type="checkbox" data-cbsid="ACC002-I32" data-testid="cs-tax-since-skip"' +
    (e.dateSkipped ? ' checked' : '') +
    ' onchange="csuSet(\'dateSkipped\', this.checked)">' +
    esc(tx('Registered before the books')) +
    '</label>'
  );
}
/** the tax number's error line; empty unless registered and one is held */
function csuTaxErrorLine(e) {
  if (!e.registered && !csuKeepsNumber()) return '';
  return '<span id="cs-tax-error" data-testid="cs-tax-error" role="alert" style="color:var(--red,#b3261e);font-size:.9em">' + esc(CSU.taxErr || '') + '</span>';
}
/** the Tax row painted: the registered pick (no default), India's scheme, and the number once registered */
function csuTaxRowHTML(e, sources, india, summary) {
  return csuRow(
    'tax',
    csuScheme(e.country),
    summary,
    sources.tax,
    '<div style="display:grid;gap:6px">' +
      csuTaxRegPick(e) +
      csuTaxSchemePick(e, india) +
      csuTaxNumberInput(e) +
      csuTaxSinceInput(e) +
      csuTaxErrorLine(e) +
      '</div>'
  );
}
/** the tax answer of the write: registered, number, scheme, and the registration day only when one is held (SET-87; an absent day leaves the stored one alone) */
function csuTaxBody(e) {
  var tax = { registered: e.registered, number: e.registered || csuKeepsNumber() ? e.number || null : null, scheme: e.registered ? e.scheme : null };
  if (e.registered && e.registeredOn) tax.registered_on = e.registeredOn;
  return tax;
}
/** SET-86: this save would take a shop the server holds as registered off its tax (registered true → not registered): the money promise asks first, naming its reach */
function csuDeregisters(e) {
  return e.registered === false && !!(CSU.p && CSU.p.tax && CSU.p.tax.registered === true);
}
/** SET-86: the one confirm for csuDeregisters — what happens (every new invoice carries no tax) and who learns when (an open till at its next refresh) */
function csuDeregisterConfirm() {
  return {
    title: tx('Stop charging tax?'),
    body: esc(tx('Every new invoice from now on carries no tax. A till that is already open keeps the old answer until it refreshes.')),
    yes: tx('Not registered'),
    danger: true
  };
}
/** SET-49: Tax is unanswered (null) yet the owner opened or touched its row — Save asks instead of sending */
function csuTaxNeedsPick(e) {
  return e.registered === null && !(csuKeepsNumber() && e.number) && !!(CSU.open.tax || CSU.answered.tax); /* a business number alone is a complete answer to the number; registration stays unknown */
}
/** one setup question's choices as the select's options: Pick one first, a choice the books cannot read yet is shown, not takeable (W-06) */
function csuAskOptions(setupAsk, current) {
  return [{ v: '', t: tx('Pick one'), off: !!current }].concat(
    setupAsk.options.map(function (choice) {
      return { v: choice.value, t: tx(choice.label) + (choice.coming ? ' (' + tx('coming') + ')' : ''), off: !!choice.coming };
    })
  );
}
/**
 * CTRY-149 (walk 17, C02): the warnings the save's answer put on its basis_ground question (asks[].warnings: AU cash basis with no stated ground, or sales over
 * a limit). A warning is a notice, never the error card: no data-cb-error-code (refusals only), its code rides as data-cb-warning-code. The ground is picked in the question's own row (csuAskRows, field ask:basis_ground), never a second control here; once a ground is picked the missing-ground line goes quiet.
 */
function csuWarningsHTML(edit) {
  var question = ((CSU.p && CSU.p.asks) || []).filter(function (ask) {
      return ask.key === 'basis_ground';
    })[0],
    picked = ((edit && edit.asked) || {}).basis_ground || '',
    lines = ((question && question.warnings) || []).filter(function (warning) {
      return !(picked && warning.code === 'cash_basis_ground_missing');
    });
  if (!lines.length) return '';
  return (
    '<div class="hint" role="status" data-testid="cs-warning-box">' +
    lines
      .map(function (warning) {
        return '<div data-testid="cs-warning" data-cb-warning-code="' + esc(warning.code) + '">' + esc(warning.words) + '</div>';
      })
      .join('') +
    '</div>' /* SET-REG-26: the pick is the question's own row (csuAskRows, ask:basis_ground), asked ONCE; this box only says what is missing */
  );
}
