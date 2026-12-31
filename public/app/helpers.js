/* app/helpers.js — generic, dependency-free helpers (module 2 of the app split). Classic script, shared global scope. Loaded by /app.html AFTER core.js and BEFORE the main inline script, so every panel can call these. HARD RULE for this file: pure leaves only — nothing here may reference app state (UI/SESSION/STORE/…) or DOM at load time. Panel-specific mappers/renderers stay in their panel module. Extracted verbatim from app.html (behaviour unchanged).
 *
 * OWNS  the generic leaves: esc · opt · money and date formatters · month words · emptyState · loader · the status words · billTotalOf (ACC-206 D1: the ONE web read of a chit's bill total; ACC-348b reads the api bill_total first) · billNoticeHTML · billChipHTML (the not-confirmed words)
 * CALLED BY  36 pages by <script src> (grep -lE 'src="/?app/helpers.js' public/*.html index.html): app.html, every small app, the labs, the shop pages. The till does NOT
 *            load it (its own esc, till.html T2-WEBPRIMS note). Callers by symbol (grep -rlw SYM public, not helpers.js): fmtMoney 47 files, monthNames 32, loader 21, emptyState 9.
 * FLOW  loaded early on each page (app.html: after core.js) → every panel and small app calls these pure functions; emptyState draws the one empty-state action button (SCR038-B01)
 * CARD  29-qa-test-tooling-ux-locale-and-design-system/helpers
 */
/* ⭐ ACC-206 D1: THE ONE WEB READ OF A CHIT'S BILL TOTAL (tax-in) from its header summary_json: money.total, else total_value, else `raw` (the detail column), else null.
   READ ONLY, never worked out: the same order as api lib/counter-bill.js standingCopy (minus the invoice arm; a list row carries none). A chit made before 2 Nov holds
   total_value = NET beside money.total = tax-in; reading money.total first shows 189, not 180. Whether two stored copies AGREE (agree:false / legacy_net) is decided by
   api pickOf alone; D2 carries bill_total.agree to the screen. Never compare or recompute here. Returns a bare number (CUR-1 slice 6 turns it into a money value);
   the caller still reads currency_code from the same summary. Only a finite number or a non-empty plain decimal string counts: never a bare Number() of ''/null/[5]/true. */
function billFigure(value) {
  if (typeof value === 'number') return isFinite(value) ? value : null;
  return typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value) ? Number(value) : null;
}
function billTotalOf(summary, raw, wire) {
  if (wire && typeof wire === 'object') return billFigure(wire.total); /* ACC-348b: the api's own bill_total (list row and detail) wins; a withheld null stays null */
  var header = summary && typeof summary === 'object' ? summary : {};
  var taxIn = header.money && typeof header.money === 'object' ? billFigure(header.money.total) : null;
  if (taxIn != null) return taxIn;
  var stored = billFigure(header.total_value);
  return stored != null ? stored : billFigure(raw);
}
function billCurrencyOf(wire, summary) { /* the currency a bill's amount is painted in: the api's bill_total first, else the row's own summary (never defaulted: unknown stays undefined) */
  var code = wire && wire.currency_code;
  return code || (summary && summary.currency_code);
}
/* ⭐ ACC-348b: the api's bill_total { total, agree, source, currency_code, says? } painted. Silent when the copies agree (or the key is absent: an older api); when `agree` is false the server's `says` sentence is SHOWN in full on the detail (never a tooltip alone, never composed here: silence is the bug). The web only reads the flag, it never compares. */
function billNoticeHTML(wire) {
  if (!wire || wire.agree !== false) return '';
  return (
    '<div class="billwarn" role="alert" data-testid="bill-not-confirmed" style="margin:6px 12px;padding:6px 10px;border:1px solid var(--warn,#b26a00);border-radius:8px;font-size:var(--fs-1);color:var(--on-card)">' +
    '<b>' + esc(tx('Total not confirmed')) + '</b> · ' + esc(wire.says || tx('The system did not get the right value for this figure.')) + '</div>'
  );
}
/* the list cell's short form of the same flag: plain words in the cell, the server's sentence in title and aria-label (the full sentence is on the detail) */
function billChipHTML(wire) {
  if (!wire || wire.agree !== false) return '';
  var says = esc(wire.says || '');
  return ' <span class="billwarn" data-testid="bill-not-confirmed-chip" title="' + says + '" aria-label="' + says + '" style="color:var(--warn,#b26a00);font-size:var(--fs-1);white-space:nowrap">⚠ ' + esc(tx('not confirmed')) + '</span>';
}
function onePaint(paint) { /* SET-95: paint one at a time; a call made while it runs (a removed field's change repaints inside the first innerHTML) is held and made once after it */
  var busy = false, again = false;
  return function run() {
    if (busy) return void (again = true);
    busy = true; try { paint(); } finally { busy = false; }
    if (again) { again = false; run(); }
  };
}
function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}
const NO_ANSWER_SENTENCE = 'No answer came. It may already be done: look at the list before you press again.'; /* NO ANSWER (the ONE "did this write get an answer?", tests/no-answer-1228): no status, a 5xx or the first send still running = not known; unsent (offline before sending) = known */
function noAnswer(failure) { return !!failure && !failure.unsent && (!failure.status || failure.status >= 500 || failure.code === 'IDEMPOTENCY_IN_PROGRESS'); }
function noAnswerWords() { return typeof tx === 'function' ? tx(NO_ANSWER_SENTENCE) : NO_ANSWER_SENTENCE; }
/* ⭐ T2-WEBPRIMS: THE ONE esc — every page loads this file first and calls it; 43 private copies were deleted, and they disagreed on "'" (30 escaped it, this home did not). Text and attribute safe either quote: & < > " '. e2e/prim-homes.cjs fails a second definition. */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
/* A value placed inside a JS string literal of an inline handler, onclick="fn('" + escJs(x) + "')": the browser decodes the attribute's HTML entities BEFORE the JS runs, so esc() alone lets a quote end the string (reviews5 GF-03 M8, GF-05 M10, EL-04 M14). Quote, backslash, angle, ampersand and line breaks become \uXXXX (the same characters inside the string, none able to end it), then esc for the attribute. e2e/guard-xss-handlers.cjs fails an esc( in that position. */
function partyNameOf(party, opt) { return party ? ((opt && opt.for === 'document' ? [party.name, party.display_name, party.nickname] : [party.name, party.nickname, party.display_name]).find(Boolean) || '') : ''; } /* the ONE name a party is painted with (BW-04): on a screen the shop's own name leads (API `name` = nickname first); { for: 'document' } = the registered name first, as a document that goes out */
function escJs(v) {
  return esc(String(v == null ? '' : v).replace(/[\\'"<>&\r\n\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
}
function opt(arr, sel) {
  return arr.map((item) => `<option ${item === sel ? 'selected' : ''}>${item}</option>`).join('');
}
/** errLine(testid, words) → one small line of the failure card, or '' when there are no words */
function errLine(testid, words) {
  return words ? '<div class="sub" data-testid="' + testid + '">' + esc(words) + '</div>' : '';
}
/** cardScreen(e, screen) → the screen the failure card names (data-cb-screen, ERROR ROUND p6): the error's own, else the caller's, else the screen open now (screenCode, app.html), else '' (QA-201, 14 Dec) */
function cardScreen(e, screen) { return e.screen || screen || (typeof screenCode === 'function' && screenCode()) || ''; }
/**
 * ONE SHAPE FOR "IT DID NOT LOAD" (four spellings of it were measured in the app): the failure card the ERROR ROUND reads from the api register row.
 * It shows the register sentence (e.message), the next step (e.hint), Try again when the page gives a retry call, and the code with the request id, small, for support. data-cb-error-code
 * carries the code (ERR-14); data-cb-screen (e.screen) names the screen where the action failed. e.fix = {action | link | none, label} rides on the error (core-answers.js, cbRefusalError)
 * and errFix (core-answers.js, with its cb-fix moves) draws it as ONE button or link (CMP068-B01), nothing when absent. LANGUAGE: the sentence and the fix label read tx keys err.<CODE>.why / err.<CODE>.fix (errWhy), the api's English when a key is missing; data-cb-lang names the card's language. `subject` names what failed; `retry` is a call expression; `screen` is the module's screen id (p6), e.screen wins; with neither, the register code of the screen open now (screenCode, app.html), nothing when none is open (14 Dec, QA-201: 27 of 31 callers passed no screen).
 */
function scrErr(raw, subject, retry, screen) {
  var e = raw || {}, name = subject || e.capability || '', where = cardScreen(e, screen), ref = [e.code, e.requestId && (e.status >= 500 ? tx('Quote this reference:') + ' ' : '') + e.requestId].filter(Boolean).join(' · ');
  return (
    '<div class="empty" role="alert" data-cbsid="CMP068" data-cb-lang="' + (typeof cbLang === 'function' ? cbLang() : 'en') + '" data-cb-error-code="' + esc(e.code || '') + '"' + (where ? ' data-cb-screen="' + esc(where) + '"' : '') + '><div class="big">⚠</div>' +
    '<div class="t">' + esc("Couldn't load" + (name ? ' ' + name : '')) + '</div><div>' + esc(typeof errWhy === 'function' ? errWhy(e) : e.message) + '</div>' + errLine('err-hint', e.hint) + (typeof errFix === 'function' ? errFix(e) : '') +
    (retry ? '<button data-cbsid="CMP009" class="btn" data-testid="err-retry" onclick="' + esc(retry) + '" style="margin-top:4px">' + tx('Try again') + '</button>' : '') +
    errLine('err-request-id', ref) + '</div>'
  );
}
/** apiRead(key, opts, emptyOf?, limitMs?) → Promise<{ state: 'ok' | 'empty' | 'failed', data, error }>; B7 (ERR-5): the ONE read that tells EMPTY (a 200 with nothing in it) from FAILED (a refusal, a dead network, or no answer inside limitMs, default 10 s);
   it never throws. A failed read is painted with scrErr(result.error); an empty one with the screen's own empty sentence. A 401 still goes to sign-in inside api() — it is also 'failed' here, with no card needed. */
function apiRead(key, opts, emptyOf, limitMs) {
  var limit = limitMs || 10000;
  var timer;
  var late = new Promise(function (resolve, reject) {
    timer = setTimeout(function () {
      var slow = new Error(tx('No answer yet.'));
      slow.kind = 'timeout';
      reject(slow);
    }, limit);
  });
  return Promise.race([api(key, opts), late]).then(
    function (data) {
      clearTimeout(timer);
      var empty = typeof emptyOf === 'function' ? emptyOf(data) : data == null || (Array.isArray(data) && !data.length);
      return { state: empty ? 'empty' : 'ok', data: data, error: null };
    },
    function (error) {
      clearTimeout(timer);
      return { state: 'failed', data: null, error: error };
    }
  );
}
/* ERR-8 (B5/B6): THE ONE READ OF THE OUTSIDE SERVICES (AI · mail · WhatsApp · speech). GET /api/integrations/status carries outside[] = { name|connector, state: connected | not_set_up | down, code, sentence, hint, last_failure }.
   Read once and kept 60 s (apiRead); a failed read says nothing is wrong (we never grey an action on a guess). An action that needs a service says so with outsideAttrs('ai'): it stays SHOWN, greyed WITH the api's sentence + hint
   (show-action rule); when the read lands, every [data-outside] button on the page is greyed or freed. A raw-HTML button adds outsideAttrs(name); a ui.action passes disabled: outsideReason(name). Never hide the button. */
var OUTSIDE = { at: 0, byName: {}, pending: null };
/** read the outside services once (kept 60 s) and grey the drawn buttons; resolves with the by-name map */
function outsideLoad() {
  if (OUTSIDE.pending) return OUTSIDE.pending;
  if (OUTSIDE.at && Date.now() - OUTSIDE.at < 60000) return Promise.resolve(OUTSIDE.byName);
  OUTSIDE.pending = apiRead('intStatus', undefined, function (d) {
    return !d || !Array.isArray(d.outside);
  }).then(function (read) {
    OUTSIDE.pending = null;
    if (read.state === 'ok') {
      OUTSIDE.byName = {};
      read.data.outside.forEach(function (o) {
        OUTSIDE.byName[o.connector || o.name] = o;
      });
      OUTSIDE.at = Date.now();
      outsideApply();
    }
    return OUTSIDE.byName;
  });
  return OUTSIDE.pending;
}
/** the sentence + hint when the service is not connected, else null (unknown = null) */
function outsideReason(name) {
  var o = OUTSIDE.byName[name];
  if (!o || o.state === 'connected' || !o.sentence) return null;
  return o.hint ? o.sentence + ' ' + o.hint : o.sentence;
}
/** the attributes for a raw-HTML button that needs the service; also starts the one read when it has not run */
function outsideAttrs(name) {
  outsideLoad();
  var why = outsideReason(name);
  return ' data-outside="' + name + '"' + (why ? ' disabled aria-disabled="true" data-disabled="1" title="' + esc(why) + '"' : '');
}
/** grey or free every [data-outside] button now on the page, from what was read */
function outsideApply(root) {
  if (typeof document === 'undefined') return;
  [].forEach.call((root || document).querySelectorAll('[data-outside]'), function (button) {
    var reason = outsideReason(button.getAttribute('data-outside'));
    if (reason) {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('data-disabled', '1');
      button.title = reason;
    } else if (button.getAttribute('data-disabled') === '1') {
      button.disabled = false; /* only what THIS read greyed is freed; a button its own screen keeps disabled stays so */
      button.removeAttribute('aria-disabled');
      button.removeAttribute('data-disabled');
      button.removeAttribute('title');
    }
  });
}
function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}
/* ⭐ CX0 (2026-10-13): THE SHOP'S PACK, ON EVERY PAGE — the registered pack of the shop's country (CBRegulation, bundled in engine/tax.js). One reader; a screen
   that needs the pack's word asks here, never a second `if (country === 'IN')`. `cc` (STD2): a screen that holds the shop's country itself passes it
   (CB Settings › Your shop, from /me) instead of writing the global SESSION.country. null = no registry on the page or no country known. */
function shopReg(cc) {
  try {
    var c = cc || (typeof SESSION !== 'undefined' && SESSION && SESSION.country) || '';
    return (window.CBRegulation && c && CBRegulation.packFor(String(c).toUpperCase())) || null;
  } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('shop: the pack for this country could not be read, none is used', failure); return null; }
}
/** ⭐ ACC-363: THE PACK'S REGISTRATION FORM, the one reader (pack.tax.registrationForm: partyIds · schemes · idCheck · secondIds · extraIds · hintTags · railReturn). A screen asks here what a shop of this country registers with, never a country code. No pack known → the neutral form: one regular scheme, no second id, no India-only ids, no rail return. */
var REG_FORM_NONE = { partyIds: [], schemes: ['regular'], idCheck: null, secondIds: [], extraIds: [], hintTags: [], railReturn: false };
function packRegForm(cc) {
  var pack = shopReg(cc);
  return (pack && pack.tax && pack.tax.registrationForm) || REG_FORM_NONE;
}
/* ⭐ FX-QA1 + STD2: THE PACK'S OWN WORDS for what a form asks — the tax id, the postal code, the region. ONE helper; a screen never types "GSTIN" or "PIN".
   The pack's `words` first (engines: `words: { taxId, postcode, region }` — not yet carried); then the words keyed by the pack's id here — the tax id is
   the api's profile.taxIdWordOf answer for the same pack (what GET /entities/constitutions sends as countries[].tax.id); NO pack known → NEUTRAL words,
   never India's (STD2: no India for an unstated country). English is the key: the caller passes the word through tx.
   NAMES-1 (2026-10-17, Athi): `stock` = what the shop calls the goods it holds — Inventory for a US shop, Stock elsewhere and with no country.
   A row names only the words that differ; a missing word is the neutral one. A page without the registry (Home loads no engine/tax.js) keys the
   row by the country code the caller passes — each pack's id is its country's code. */
var PACK_WORDS = {
  IN: { taxName: 'GST', taxId: 'GSTIN', postcode: 'PIN', region: 'State', bankCode: ['IFSC code', 'ifsc'], payName: ['upi_id', 'UPI id'], branch: { hint: 'an 11-character IFSC code' } },
  AU: { taxName: 'GST', taxId: 'ABN', postcode: 'Postcode', region: 'State', cash: 'Bank', bankCode: ['BSB', 'bsb'], payName: ['payid', 'PayID'], branch: { hint: 'a 6-digit BSB, for example 062-000', example: '062-000', pattern: '^[0-9]{3}-?[0-9]{3}$' } },
  AE: { taxName: 'VAT', taxId: 'TRN', postcode: 'P.O. Box', region: 'Emirate', bankCode: ['IBAN', 'iban'] },
  US: { stock: 'Inventory' }
};
var PACK_WORDS_NONE = { taxName: 'Tax', taxId: 'Tax number', postcode: 'Postcode', region: 'Region', stock: 'Stock', bankCode: ['Bank code', 'bank_code'] };
function packWord(kind, cc) {
  var p = shopReg(cc),
    own = p && ((p.words && p.words[kind]) || (kind === 'returnName' && p.returns && p.returns.short));  /* the return's name is the pack's own returns.short (BAS, VAT return), never typed here */
  if (own) return own;
  var w = PACK_WORDS[packRowKey(p, cc)] || PACK_WORDS_NONE;
  return w[kind] || PACK_WORDS_NONE[kind] || '';
}
/** the bank's own code word [label, tag] per country (IFSC · BSB · IBAN): the one table, read by the shop vault and the Bank details form. A neutral 'Bank code' when no pack is known (ACC-363: never India's) */
function bankCodeWord(cc) {
  var row = PACK_WORDS[packRowKey(shopReg(cc), cc)];
  return (row && row.bankCode) || PACK_WORDS_NONE.bankCode;
}
/** the branch-code rule of the country's bank: the pack's own (pack.bank.branchCode) first, else the table above; null = a free, neutral branch code */
function bankBranchRule(cc) {
  var pack = shopReg(cc), row = PACK_WORDS[packRowKey(pack, cc)];
  return (pack && pack.bank && pack.bank.branchCode) || (row && row.branch ? Object.assign({ word: row.bankCode[0] }, row.branch) : null);
}
/** which PACK_WORDS row: the registered pack's id, else (no registry on the page) the country code the caller passed */
function packRowKey(pack, countryCode) {
  return String((pack && pack.id) || countryCode || '').toUpperCase();
}
/** the shop's word for its goods (NAMES-1): Inventory · Stock. The page's country when it holds one; else the BOOKS' country (CBAvatar.booksCountry) */
function stockWord(countryCode) {
  var country = countryCode || (window.CBAvatar && CBAvatar.booksCountry && CBAvatar.booksCountry()) || '';
  return packWord('stock', country);
}
/** the pack's own word for a tax id: GSTIN · ABN · TRN — "Tax number" with no pack. The till reads the server's (snapshot shop.tax_id_word), never a copy */
function taxIdWord(cc) {
  return packWord('taxId', cc);
}
/** THE ONE WAY A TAX NUMBER IS SHOWN: as the country's pack writes it (ABN in groups); one the pack cannot read is shown as typed */
function taxNumberReader(cc) { var pack = shopReg(cc) || {}; return pack.abn || pack.trn || pack.gstin; }
function taxNumberShown(cc, number) {
  var typed = String(number == null ? '' : number).trim(), reader = typed ? taxNumberReader(cc) : null;
  var verdict = reader && reader.check ? reader.check(typed) : {};
  return verdict.ok && verdict.formatted ? verdict.formatted : typed;
}
/** does the shop's tax turn on the STATE (India's CGST/SGST · IGST, pack.tax.supply 'state')? false under a border pack (Australia, the UAE); N2: false too when no pack is known (neutral, never India) */
function packSplitsByState(cc) {
  var p = shopReg(cc);
  return !!p && (!p.tax || !p.tax.supply || p.tax.supply === 'state');
}
/** UPI is India's payment mode (reg-in chart.paymentModes.upi) — offered only where the shop's pack carries it; N2: false when no pack is known */
function payHasUpi() {
  var p = shopReg();
  return !!(p && p.chart && p.chart.paymentModes && p.chart.paymentModes.upi);
}
/** does the shop's pack carry India's HSN rule (reg-in tax.hsn_digits)? CX4: the "HSN" words, the exposure switch and the Rule 46 note follow it; N2: false when no pack is known */
function packHasHsn() {
  var p = shopReg();
  return !!p && (!p.tax || !!p.tax.hsn_digits);
}
function payModeOpts() {
  return payHasUpi() ? '<option value="upi">UPI</option>' : '';
}
/** CUR-1 slice 5: a row's amount cell as { amount, currency }: a money value adds under ITS OWN currency (never dropped as NaN), a bare cell has none */
function moneyCellRead(cell) {
  return cell !== null && typeof cell === 'object' ? moneyRead(cell) : { amount: Number(cell || 0), currency: null };
}
/** ⭐⭐ ONE GROUP SUM — TOTALLED PER CURRENCY, NEVER ACROSS (Athi, 2026-08-21: "a single group sum, gold standard"). ⚠️ lib/money.js THROWS on mixed currencies and _gsMoney (cap-folders) shows them side by side; the select bar once added a ₹500 chit and a $2,000 chit into one tidy total in the READER's currency. A wrong number that looks like a total gets used, so a sum never spans two currencies. ⚠️ A MISSING CURRENCY FALLS BACK TO THE READER'S (a row with none is almost always their own): grouping it under 'unknown' would split one honest total in two.
 */
function cbSumByCurrency(rows, amtKey, curKey) {
  var totals = {};
  (rows || []).forEach(function (item) {
    var cell = moneyCellRead((item || {})[amtKey || 'amt']);
    var amount = cell.amount;
    if (!amount) return;
    var code = cell.currency || (item || {})[curKey || 'currency'] || moneyCode() || '';
    totals[code] = (totals[code] || 0) + amount; /* sum-ok: the one per-currency adding helper, the same sum as on develop, only its names changed */
  });
  /* ⚠️ ORDERED BIGGEST FIRST, so the figure a reader is most likely to want is the one they read first. */
  return Object.keys(totals)
    .map((item) => ({ currency: item, total: totals[item] }))
    .sort((first, second) => second.total - first.total);
}
/**
 * Render what cbSumByCurrency returns. One currency prints as a plain amount; several print side by side with
 * the reason stated, because a reader seeing two figures will otherwise wonder which one is the answer.
 */
function cbMoneyList(list, opts) {
  opts = opts || {};
  if (!list || !list.length) return opts.empty || '—';
  var body = list
    .map((x) => fmtMoney(x.total, x.currency))
    .join('<span style="color:var(--grey)"> + </span>');
  if (list.length < 2 || opts.quiet) return body;
  return (
    body +
    '<span style="color:var(--grey);font-size:var(--fs-1)"> · ' +
    (typeof tx === 'function' ? tx('not added together') : 'not added together') +
    '</span>'
  );
}
function nm(value, fallback) {
  return esc(value || fallback || '—');
} /* R3: one name-with-fallback — esc(display_name || fallback) */
/**
 * ⚠️ THE en-IN PIN IS GONE. It was deliberate and its reason was good — "so time is deterministic across
 * browsers" for the tests — but it showed 09:15 pm to a reader in Tokyo (21:15) and Dubai (09:15 م). Keeping
 * the test honest and the product wrong is the wrong trade: determinism belongs in the TEST, by setting a locale, not in the product by denying every reader their own.
 * ⚠️ A reader who has chosen nothing gets their shop's country format, else the browser's (engines locale, XC-1119) — never a fixed country.
 */
function fmtAt(ts) {
  return CBLocale.time(ts);
}
/**
 * ONE READER FOR EVERY DATE AND TIME (walks I-F-14, L-F-01, 21 Nov): a UAE shop's format tag is ar-AE, so CBLocale.date/time put "21 نوفمبر 2026" and "01:42 م" inside
 * English sentences, two scripts on one line. The rule: the WORDS (month, weekday, am/pm) are the language the person chose (CBLocale.lang()), the order, numerals and
 * clock come from the format tag's region, the zone is CBLocale.zoned() (the chosen zone). en + ar-AE reads through "en-AE" ("21 Nov 2026", "1:42 pm");
 * a person whose language IS the format's language gets the engine's own tag untouched. Never a mix inside one sentence.
 * The engine file is adopted (DO NOT EDIT), so the one reader is installed over CBLocale.date/time/datetime here, once; every call site is covered.
 */
function cbReadTag() {
  var engine = typeof CBLocale !== 'undefined' ? CBLocale : null;
  if (!engine || typeof engine.tag !== 'function') return '';
  var format = engine.tag(),
    lang = typeof engine.lang === 'function' ? String(engine.lang() || '') : '';
  if (!lang || lang.split('-')[0].toLowerCase() === format.split('-')[0].toLowerCase()) return format;
  var unicodeExt = format.slice(format.replace(/-u-.*$/, '').length),
    region = (format.replace(/-u-.*$/, '').match(/-([A-Za-z]{2})(?:-|$)/) || [])[1],
    tries = [region ? lang + '-' + region + unicodeExt : '', lang + unicodeExt, lang];
  return firstSupportedTag(tries, format);
}
function firstSupportedTag(tries, fallback) { /* the first of the tags this browser supports, or the fallback when none (a tag it throws on is skipped) */
  for (var i = 0; i < tries.length; i++)
    try { if (tries[i] && Intl.DateTimeFormat.supportedLocalesOf([tries[i]]).length) return tries[i]; /* zone-ok: a locale support check, formats nothing */ } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('locale: a read tag was not supported, the next one is tried', failure); }
  return fallback;
}
/** cbInstallReader() → puts the reader over CBLocale.date/time/datetime once; false when the engine is absent, already done, or lacks zoned/_d */
function cbInstallReader() {
  var engine = typeof CBLocale !== 'undefined' ? CBLocale : null;
  if (!engine || engine._readerWords || typeof engine.zoned !== 'function' || typeof engine._d !== 'function') return false;
  var shapes = {
    time: ['toLocaleTimeString', { hour: '2-digit', minute: '2-digit' }],
    date: ['toLocaleDateString', { day: '2-digit', month: 'short', year: 'numeric' }],
    datetime: ['toLocaleString', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }]
  };
  Object.keys(shapes).forEach(function (name) {
    engine[name] = function (ts, opts) {
      var when = engine._d(ts);
      if (!when) return '';
      try {
        var asked = opts || shapes[name][1], shop = typeof CBShopTime !== 'undefined' && CBShopTime.plainDay ? CBShopTime : null; var out = when[shapes[name][0]](cbReadTag(), engine.zoned(shop ? shop.plainDay(asked) : asked)); return engine.ltr(shop && shop.shortWords ? shop.shortWords(out, asked) : out);
      } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('locale: a moment could not be written in the reader words, shown blank', failure); return ''; }
    };
  });
  engine._readerWords = true;
  return true;
}
try {
  cbInstallReader();
} catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('locale: the reader words were not installed, the engine keeps its own', failure); }
/* R5: connector/device health — ONE source (colour · dot · signal), was duplicated across cap-connector + cap-workforce. */
function healthColor(health) {
  return { live: 'var(--ok-3)', slow: 'var(--warn-2)', offline: 'var(--disp)' }[health] || 'var(--grey-4)';
}
function healthDot(health) {
  return '<span title="' + esc(health || '') + '" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + healthColor(health) + '"></span>';
}
function sigLabel(s) {
  if (s === 'no_signal') return '<span style="color:var(--disp);font-weight:700;font-size:var(--fs-1)">○ no signal</span>';
  if (s === 'live') return '<span style="color:var(--ok-3);font-weight:700;font-size:var(--fs-1)">● live</span>';
  if (s === 'slow') return '<span style="color:#c9962a;font-weight:700;font-size:var(--fs-1)">◐ slow</span>';
  return '<span style="color:var(--grey-4);font-weight:700;font-size:var(--fs-1)">○ silent</span>';
}
/* R6: relative time ("2m ago") — was cap-workforce._ago; a generic leaf now (reusable in folders/inbox/etc). */
function timeAgo(ts) {
  if (!ts) return '';
  var seconds = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (seconds < 0) seconds = 0;
  if (seconds < 60) return seconds + 's ago';
  var minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + 'm ago';
  var hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + 'h ago';
  return Math.floor(hours / 24) + 'd ago';
}
/**
 * R7: one empty-state + one loader — every list re-hand-rolled these. (sub may contain HTML; title is escaped.)
 *
 * ⭐ `act` — THE EMPTY STATE OFFERS THE NEXT STEP. An empty screen is the FIRST screen: it is what a new user and every prospect sees before there is any data to look at, and ours described the next step in prose
 * ("Add one with + New product") while making them go find the button. Naming the action and not offering it is the one thing an empty state must never do — it is the only moment where the app knows exactly what the
 * person should do next.
 *
 *   act = { label:'+ New product', onclick:"newProduct()" }
 */
function emptyState(icon, title, sub, node) {
  return (
    '<div class="empty"><div class="big">' + (icon || '✨') + '</div><div class="t">' + esc(title) + '</div>' +
    (sub ? '<div>' + sub + '</div>' : '') +
    (node && node.label
      ? '<button data-cbsid="SCR038-B01" class="btn pri" data-testid="empty-act" onclick="' + esc(node.onclick || '') + '" style="margin-top:4px">' + esc(node.label) + '</button>'
      : '') +
    '</div>'
  );
}
function loader(label) {
  return (
    '<div style="padding:40px 16px;text-align:center;color:var(--grey)"><span class="spin" style="display:inline-block;margin-bottom:10px"></span><div>' + esc(label || 'Loading…') + '</div></div>'
  );
}
/**
 * ⚠️⚠️ CCY_LOCALE IS GONE, AND ITS REMOVAL IS THE POINT. It mapped a CURRENCY to a LOCALE — INR→en-IN,
 * USD→en-US — and then formatted money with the locale of the MONEY instead of the locale of the READER.
 * Measured: every viewer of a USD price saw $123,456.50 (US grouping) and every viewer of an INR price saw
 * ₹1,23,456.50 (Indian lakh grouping), whoever they were. A French reader got lakh grouping. An Indian reader
 * got US grouping. Both wrong, and wrong for everyone except the one reader the mapping happened to suit.
 *
 * The currency decides the SYMBOL. The reader decides the FORMAT. They are independent.
 */
/* ONE money formatter, and it now asks the localisation layer. See the note above CCY_LOCALE's removal. */
/* T2-WEBPRIMS (widened, additive): `empty` — what a MISSING amount reads as ('' · '—'); left out, a missing amount formats as zero, as before.
   A page without the locale engine (a lab, a kit page) still gets the currency's own format from Intl — never a hard-coded ₹. */
/** N1 (NEUTRAL-CORE, 2026-10-17): THE ONE "WHICH MONEY" READER - a row's own 3-letter code, else the shop's (myCur), else null. Never a currency by name; null prints the bare amount (fmtMoney) */
function moneyCode(code) {
  var ownCode = String(code == null ? '' : code)
    .trim()
    .toUpperCase();
  if (/^[A-Z]{3}$/.test(ownCode)) return ownCode;
  var shop = typeof myCur === 'function' ? myCur() : null;
  return shop ? String(shop).toUpperCase() : null;
}
/**
 * CUR-1 slice 5: THE ONE WEB READER OF A MONEY SLOT, tolerant of every shape the api will send while slices 6 and 7 move it.
 * Reads `{ amount_minor, currency }` (the new wire shape, plan 0.4), `{ amount, currency }`, `{ amount }`, a bare number and a numeric string.
 * Returns null for ABSENT (price on request is a state, never 0), else `{ amount, currency, amount_minor?, assumed?, unreadable? }`:
 *  - `amount` is the MAJOR number a formatter paints (minor / 10^exponent, the exponent from the vendored CBMoney.decimals), null when unreadable;
 *  - `currency` is the value's OWN code. It is NEVER taken from the shop or the session. With none, `opts.assume` (the caller names where it
 *    came from: the chit header's currency_code) fills it and the result carries `assumed: true`; with neither it stays null (never INR, never the shop's);
 *  - `unreadable` names what is wrong ('amount' | 'currency') so a screen shows a dash, not a false 0.00.
 * Reads only: the Money type itself (strict make/read, the ISO 4217 list) is engines slice 1, and this adopts it when it lands.
 */
function moneyRead(value, opts) {
  if (value == null || value === '') return null;
  if (Array.isArray(value)) return { amount: null, currency: null, unreadable: 'amount' };
  var boxed = typeof value === 'object' ? value : {};
  var ownCode = isoCodeOf(boxed.currency);
  if (boxed.amount_minor != null) return moneyReadMinor(String(boxed.amount_minor).trim(), ownCode);
  return moneyReadMajor(value, ownCode, isoCodeOf(opts && opts.assume));
}
/** the major-amount half of moneyRead: a number, a numeric string or { amount }; the header's code is only ever ASSUMED, and says so */
function moneyReadMajor(value, ownCode, headerCode) {
  var major = typeof CBMoney !== 'undefined' && CBMoney.priceOf ? CBMoney.priceOf(value) : Number(typeof value === 'object' ? value.amount : value);
  var assumed = ownCode ? '' : headerCode;
  var shown = ownCode || assumed || null;
  if (major === null || !isFinite(major)) return { amount: null, currency: shown, unreadable: 'amount' };
  return assumed ? { amount: major, currency: shown, assumed: true } : { amount: major, currency: shown };
}
/** a 3-letter ISO code in capitals, or '' - the one shape test of a currency code on this page */
function isoCodeOf(code) {
  var upper = String(code == null ? '' : code).trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : '';
}
/** the `amount_minor` half of moneyRead: a safe integer (bigint arrives as a string, never a fraction) and ITS OWN code, which gives the exponent; never assumed */
function moneyReadMinor(minorText, ownCode) {
  var minor = /^[+-]?[0-9]+$/.test(minorText) ? Number(minorText) : NaN;
  if (!Number.isSafeInteger(minor)) return { amount: null, currency: ownCode || null, unreadable: 'amount' };
  if (!ownCode) return { amount: null, currency: null, unreadable: 'currency' };
  var digits = typeof CBMoney !== 'undefined' && CBMoney.decimals ? CBMoney.decimals(ownCode) : NaN;
  if (!Number.isInteger(digits)) return { amount: null, currency: ownCode, unreadable: 'amount' };
  return { amount: minor / Math.pow(10, digits), amount_minor: minor, currency: ownCode };
}
/** an amount with no currency: two decimals, plain grouping, no symbol (N1: an unstated shop is not India's) */
function bareAmount(amount) {
  var seen = amount !== null && typeof amount === 'object' ? moneyRead(amount) : null;
  var figure = seen ? (seen.amount === null ? NaN : seen.amount) : typeof CBMoney !== 'undefined' && CBMoney.amountOfLoose ? CBMoney.amountOfLoose(amount) : Number(amount);
  return (isFinite(figure) ? figure : 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
/**
 * UX-122 (walk 2026-10-25 W15): ONE mapping from a status CODE to the words a person reads. The timeline printed "Status → In_progress" and "changed from pending to
 * in_progress"; the code is for the machine. statusWord('in_progress') -> "In progress"; plainStatuses('changed from pending to in_progress') -> "changed from Pending to In progress".
 * An unknown code is spaced and capitalised, never shown with its underscore.
 */
var STATUS_WORDS = {
  pending: 'Pending',
  delivered: 'Delivered',
  read: 'Read',
  accepted: 'Accepted',
  in_progress: 'In progress',
  partial: 'Part done',
  completed: 'Done',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
  on_hold: 'On hold',
  disputed: 'Disputed',
  draft: 'Draft'
};
/** RAIL-117: a chit is a quotation when the server stamped a jurisdiction (another installation) or the buyer asked for a quote (deal_type rfq). ONE predicate (F10) */
function chitIsQuote(chit) {
  var business = (chit && (chit.business_json || (chit.header && chit.header.business_json))) || {};
  return !!(business.jurisdiction || business.deal_type === 'rfq');
}
/** a status code as the words a person reads: in_progress -> "In progress" */
function statusWord(code) {
  var trimmed = String(code == null ? '' : code).trim();
  if (!trimmed) return '';
  var key = trimmed.toLowerCase();
  var words = STATUS_WORDS[key] || key.replace(/_/g, ' ');
  words = words.charAt(0).toUpperCase() + words.slice(1);
  return typeof tx === 'function' ? tx(words) : words;
}
/** the status codes inside a sentence turned into words (see statusWord) */
function plainStatuses(text) {
  /* only a code that follows "from", "to" or an arrow is a status — ordinary prose ("already read") is left alone */
  return String(text == null ? '' : text).replace(/(\bfrom|\bto|→)\s+(pending|delivered|read|accepted|in_progress|partial|completed|cancelled|rejected|on_hold|disputed|draft)\b/gi, function (all, lead, code) {
    return lead + ' ' + statusWord(code);
  });
}
/**
 * UX-123 (walk 2026-10-25 W20): a time the way the SHOP reads it. A Sydney shop opened on a laptop in India showed its messages in India's hours.
 * The shop's zone is the entity's own (/me timezone -> window.CB_SHOP_TZ); with none stated the person's own zone stays (CBLocale), so nothing is guessed.
 */
function shopDateTime(ts, opts) {
  return typeof CBShopTime !== 'undefined' ? CBShopTime.datetime(ts, opts || { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : String(ts || '').replace('T', ' ').slice(0, 16); /* the one formatter: shop-time.js (shop zone, UI language, country order) */
}
/**
 * WALK-E E-F-06 (21 Nov): THE SHOP'S CLOCK IS THE SHOP'S ZONE ON EVERY SCREEN. CBLocale (adopted engine) defaults to the DEVICE zone, so an AU shop
 * read on a laptop in India showed "Today 02:14 pm" at 19:44 Sydney. One rule here, not one per screen: with no zone chosen by the person (cb_tz) the
 * shop's own zone (window.CB_SHOP_TZ, from the one /me read: avatar.js, app.html sessionFromMe) answers CBLocale.timezone(), so CBLocale.time / datetime /
 * date and shopDateTime all agree. The person's explicit choice still wins; no shop zone stated -> the device, as before (nothing is guessed).
 */
function shopZoneInstall() {
  var localeEngine = typeof CBLocale !== 'undefined' ? CBLocale : null;
  if (!localeEngine || typeof localeEngine.timezone !== 'function' || localeEngine.timezone.shopZone) return false;
  var ownTimezone = localeEngine.timezone, zoneOk = {}; /* a zone is asked of Intl once: every date on every screen reads it (a Day book froze the tab, 25 Dec) */
  localeEngine.timezone = function () {
    var chosen = '';
    try { chosen = localStorage.getItem('cb_tz'); } catch (failure) { chosen = ''; if (typeof cbQuiet === 'function') cbQuiet('locale: the chosen time zone could not be read, the shop zone is used', failure); }
    var shop = typeof window !== 'undefined' && window.CB_SHOP_TZ ? String(window.CB_SHOP_TZ) : '';
    if (!chosen && shop) {
      try { zoneOk[shop] = zoneOk[shop] || new Intl.DateTimeFormat('en', { timeZone: shop }); return shop; /* zone-ok: a zone validity check, formats nothing */ } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('locale: the shop time zone is unknown, the device zone is used', failure); }
    }
    return ownTimezone.call(localeEngine);
  };
  localeEngine.timezone.shopZone = true;
  return true;
}
/** ⭐ THE ONE OWNER of window.CB_SHOP_TZ (red1128: avatar.js and core.js both assigned it; whichever loaded last won). core.js (api('me')) and avatar.js (its own /me read) call this; a blank zone changes nothing. */
function shopZoneSet(zone, restoring) { /* restoring: the Books door (RW3-11) hands the viewer's own zone back when the client's books close, a blank included */
  if ((zone || restoring === true) && typeof window !== 'undefined') window.CB_SHOP_TZ = String(zone || '');
}
shopZoneInstall();
/**
 * l16 polish (R09): THE ONE way a screen writes a day or a moment for a person: the shop's locale (AU: 15 Nov 2026, 1:36 pm), never an ISO string and never the browser's own order.
 * A bare day (YYYY-MM-DD) is a calendar day, read in UTC so no zone moves it; a moment goes through shopDateTime with the year. Unreadable -> the dash.
 */
function shopDay(value) {
  var text = String(value == null ? '' : value);
  if (!text) return '—';
  var bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  var when = bare ? Date.UTC(+bare[1], +bare[2] - 1, +bare[3], 12) : value;
  var opts = { day: 'numeric', month: 'short', year: 'numeric' };
  if (bare) opts.timeZone = 'UTC';
  var written = typeof CBLocale !== 'undefined' && !isNaN(new Date(when).getTime()) ? CBLocale.date(when, opts) : '';
  return written || (isNaN(new Date(when).getTime()) ? text : text.slice(0, 10));
}
function shopStamp(value) {
  if (!value || isNaN(new Date(value).getTime())) return value ? String(value) : '—';
  return shopDateTime(value, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
/** CUR-1 slice 5: a money VALUE (an object) carries its own currency, which outranks the caller's code; returns { amount, code }, or { text } (a dash or the caller's empty word) when it cannot be read */
function moneyValueFor(value, code, empty) {
  var seen = value !== null && typeof value === 'object' && !Array.isArray(value) ? moneyRead(value, { assume: code }) : null;
  if (!seen) return { amount: value, code: code };
  if (seen.amount === null) return { text: empty === undefined ? '—' : empty };
  return { amount: seen.amount, code: seen.currency && !seen.assumed ? seen.currency : code };
}
/** fmtMoney(amount, code, empty) → the amount written with its currency as Intl writes it for that code; a missing amount gives `empty` (default —) */
function fmtMoney(amount, code, empty) {
  var painted = moneyValueFor(amount, code, empty);
  if (painted.text !== undefined) return painted.text;
  amount = painted.amount;
  code = painted.code;
  if (empty !== undefined && (amount == null || amount === '' || (typeof amount !== 'object' && !isFinite(Number(amount))))) return empty;
  var given = String(code == null ? '' : code).trim(),
    shown = given ? code : moneyCode();
  if (!shown) return bareAmount(amount); /* N1: no money stated anywhere -> the amount alone, no symbol, no lakh grouping */
  if (typeof CBLocale !== 'undefined' && CBLocale.money) return CBLocale.money(amount, shown);
  var figure = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: shown }).format(figure);
  } catch (e) {
    return shown + ' ' + figure.toFixed(2);
  } /* a code Intl does not know: the code and the figure, never a guessed symbol */
}
/** fmtMoneyWhole(amount, code, empty) → fmtMoney, but a whole figure drops its .00 (₹40, not ₹40.00); 12.5 keeps its paise. For a price LIST, never a bill or a ledger. */
function fmtMoneyWhole(amount, code, empty) {
  var text = fmtMoney(amount, code, empty);
  var seen = amount !== null && typeof amount === 'object' ? moneyRead(amount) : null;
  if (seen) amount = seen.amount;
  var whole = amount !== null && amount !== '' && isFinite(Number(amount)) && Number(amount) % 1 === 0;
  return whole && typeof text === 'string' ? text.replace(/[.,]00(?=\D*$)/, '') : text;
}
/* ⭐ T2-WEBPRIMS: THE TWELVE MONTH WORDS in the reader's language (CBLocale's own date words) — 'short' Jan… · 'long' January…. Three files typed
   their own English Jan…Dec; a list built here follows the reader. Index 0 = January; a fiscal year rotates it at the caller. */
/* month WORDS in the screen's language (WALK-REG R49, 16 Oct: a UAE shop read Arabic months on an English screen) — the ORDER of a date is the
   country's; the WORD is the reader's. One helper: Country setup, Books, Returns, Register all read it. */
function monthNames(form) {
  var out = [];
  for (var index = 0; index < 12; index++) out.push(CBShopTime.month(index, form));
  return out;
}
/* ⭐ W-46 (Athi, 3 Dec): ONE SAMPLE OF "HOW MONEY AND DATES LOOK", for every screen that shows it. Register step 2 and Country setup each wrote their own
   (one without the symbol, a different amount, the date on the money's line). The money is CBLocale.money (the symbol as the bill writes it, the currency's
   grouping and decimals); the date is CBShopTime.sampleDay in the pack's order. → { money, date }; '' for a part the engines cannot write. */
var FORMAT_SAMPLE_AMOUNT = 1234567890.89;
/** formatSample(currency, locale) → { money, date }: the one sample both Register step 2 and Country setup show */
function formatSample(currency, locale) {
  function written(part, write) {
    try {
      return write();
    } catch (failure) {
      if (typeof cblog === 'function') cblog('error', 'format sample ' + part + ': ' + ((failure && failure.message) || failure));
      return '';
    }
  }
  return { money: written('money', () => CBLocale.money(FORMAT_SAMPLE_AMOUNT, currency)), date: written('date', () => (locale ? CBShopTime.sampleDay(locale) : '')) };
}
/* ⭐ T3-P1-MONEY: THE ONE GSTR DOWNLOAD — the offline-tool JSON GET /api/tax/gstr builds (tax-lines gstr1 · gstr3b, the one builder), saved as a file
   named gstr1-YYYY-MM.json / gstr3b-YYYY-MM.json. The workshop's Tax band (cap-admin.js misTaxExport) and CB Finance › Returns (cap-finance-returns.js)
   both call this; neither builds a second. → Promise<filename>; a failure rejects with api()'s error — the caller says its own sentence. */
function gstrDownload(month, form, onReply) {
  return api('taxGstr', { query: { month: month, form: form } }).then(function (reply) {
    if (typeof onReply === 'function') onReply(reply); /* the screen reads the return's _cb notes from the same answer — never a second request */
    var name = form + '-' + month + '.json',
      url = URL.createObjectURL(new Blob([JSON.stringify(reply, null, 2)], { type: 'application/json' }));
    var node = document.createElement('a');
    node.href = url;
    node.download = name;
    document.body.appendChild(node);
    node.click();
    node.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 60000);
    return name;
  });
}
/** ⭐ WALK M M-F-03/M-F-08: is this login VIEW-ONLY (level viewer, not the owner)? The ONE reading of the claim — Accounts greys its menu with it, Returns greys its file buttons; a firm seat is decided by its grant (accounts.html adds that). The api refuses a viewer the money in words (books money gate); this only greys what would be refused */
function viewOnlyLogin() {
  var login = typeof SESSION !== 'undefined' && SESSION ? SESSION : null;
  var claims = (login && jwtPayload(login.token)) || {};
  return !!login && login.role !== 'entity' && String(claims.access_level || claims.level || '') === 'viewer';
}
/** the reason a view-only login is shown beside a greyed money door (one sentence for Accounts and Returns) */
function viewOnlyMoneyWhy() {
  return (typeof CBRoles !== 'undefined' ? CBRoles.refusal('books') : '');
}
function jwtPayload(t) {
  try {
    const text = String(t || '').split('.')[1];
    if (!text) return null;
    return JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('sign-in: the login token body could not be decoded, no claims are read', failure); return null;
  }
}
