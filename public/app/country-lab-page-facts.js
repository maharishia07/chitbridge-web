/* app/country-lab-page-facts.js — Country Lab facts: the page's own code.
 * ID        CLB001
 * OWNER     cb-country
 * RISK      plain
 * OWNS      what each pack SAYS as plain data per row: the tax-id rule, the registration threshold, the pack rows and factsOf (the rows are painted from these)
 * CALLED BY country-lab.html (<script src>, same place the inline script sat; second of the page's own files)
 * FLOW      a pack → factsOf(pack) → plain facts → the cells, the verdicts and the bill read them
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';

/* ── what each pack SAYS, as plain data per row (the comparison is of these; the html is painted from them) ──── */
/** Australia's tax number: the pack's own ABN member, 11 digits with a modulus-89 checksum */
function abnTaxId(abnRule) {
  return {
    name: 'ABN',
    rule: '11 digits',
    detail: 'with a checksum (modulus 89)',
    cite: abnRule.cite,
    check: function (value) {
      var result = abnRule.check(value);
      return { ok: result.ok, why: result.why, shown: result.formatted };
    }
  };
}
/** the UAE's tax number: the pack's own TRN member; a format check only when the pack publishes no check digit */
function trnTaxId(trnRule) {
  var checkWords = trnRule.check_digit == null ? 'no check digit is published, so this is a format check only' : 'with a check digit';
  return {
    name: 'TRN',
    rule: trnRule.digits + ' digits',
    detail: 'the first ' + trnRule.tin_digits + ' are the TIN; ' + checkWords,
    cite: trnRule.cite,
    check: function (value) {
      var result = trnRule.check(value);
      return { ok: result.ok, why: result.why, shown: result.trn };
    }
  };
}
/** India's GSTIN check is the profile-map engine's: the answer in words, and the number as the engine would write it */
function gstinAnswer(value) {
  var result = CBProfileMap.gstinChecksum(value);
  var wrongShape = 'Not a GSTIN shape (15 characters, e.g. 33AAAAA0000A1Z5).';
  var wrongCheck = 'The check digit does not match — look at the last character.';
  return {
    ok: result.ok,
    why: result.ok ? null : result.reason === 'format' ? wrongShape : wrongCheck,
    shown: String(value || '')
      .trim()
      .toUpperCase()
  };
}
/** India's tax number: GSTIN, 15 characters, worded by the profile map's own field */
function gstinTaxId() {
  var field = (CBProfileMap.FIELDS || []).filter(function (item) {
    return item.key === 'gstin';
  })[0];
  return {
    name: 'GSTIN',
    rule: '15 characters',
    detail: field ? field.why : 'state, PAN, entity code, check digit',
    cite: 'profile-map engine (gstinChecksum)',
    check: gstinAnswer
  };
}
/** the tax-id rule of a pack: Australia's ABN and the UAE's TRN are the pack's own members; India's GSTIN check is the profile-map engine's */
/* rule = the one plain line; detail = what the "why" fold says (with the citation) */
function taxIdOf(pack) {
  if (!pack) return null;
  if (pack.abn && pack.abn.check) return abnTaxId(pack.abn);
  if (pack.trn && pack.trn.check) return trnTaxId(pack.trn);
  if (pack.id === 'IN') return gstinTaxId();
  return { name: 'tax number', rule: 'none in the pack', detail: null, cite: null, check: null };
}
/** the registration threshold the pack states itself, one phrase per band it names */
function packThreshold(registration, currency) {
  var words = [];
  if (registration.turnover_minor != null) words.push('register from ' + fromMinor(registration.turnover_minor, currency) + ' GST turnover');
  if (registration.nonprofit_minor != null) words.push(fromMinor(registration.nonprofit_minor, currency) + ' for a non-profit');
  if (registration.mandatory_minor != null) words.push('mandatory from ' + fromMinor(registration.mandatory_minor, currency));
  if (registration.voluntary_minor != null) words.push('voluntary from ' + fromMinor(registration.voluntary_minor, currency));
  return { words: words.join(' · '), cite: registration.cite || null, verified: true };
}
/** the registration threshold the jurisdiction engine states, with whether anybody verified it */
function jurisdictionThreshold(rule) {
  var bands = rule.bands.map(function (item) {
    return item.what + ' ' + item.words;
  });
  return {
    words: bands.join(' · ') + (rule.caveat ? ' (' + rule.caveat + ')' : ''),
    cite: rule.name + ' · ' + rule.as_of,
    verified: !!rule.verified
  };
}
/** the registration threshold: the pack's own, else the jurisdiction engine's (which says whether anybody verified it) */
function thresholdOf(pack) {
  var registration = pack && pack.tax && pack.tax.registration;
  if (registration) return packThreshold(registration, pack.currency);
  var rule = CBJurisdiction.registrationRule(pack ? pack.id : '');
  if (rule && rule.bands && rule.bands.length) return jurisdictionThreshold(rule);
  return { words: 'the pack names no registration threshold', cite: null, verified: false };
}
/** the cart's total in minor units under a pack, for the tax-invoice rule that depends on the amount */
function cartTotalMinor(pack) {
  var bill = billUnder(pack);
  if (!bill) return 0;
  return Math.round(bill.money.total * Math.pow(10, CBMoney.decimals(pack.currency)));
}
/** the engine's one reader of a country's rules (CBCountries.rulesTable): the lab paints its words for the rows below, never a second reading of the pack */
var RULES = null;
/** one rule of one country, in the engine's words (null when the pack is silent) */
function ruleText(id, key) {
  if (!RULES) RULES = CBCountries.rulesTable({ year: new Date().getFullYear() });
  var row = RULES.rules.filter(function (item) {
    return item.key === key;
  })[0];
  return row && row.values[id] != null ? row.values[id] : null;
}
/** the voucher kinds and their series, as 'Sales SV' words */
function seriesOf(series) {
  return Object.keys(series || {}).map(function (kind) {
    return kind + ' ' + series[kind];
  });
}
/** records kept, by kind: the pack's own years (standard first), a *_months kind in months */
function keptOf(pack) {
  var years = (pack.records && pack.records.years) || {};
  return Object.keys(years).map(function (kind) {
    var months = /_months$/.test(kind);
    return { kind: kind.replace(/_months$/, '').replace(/_/g, ' '), n: years[kind], unit: months ? 'months' : 'years' };
  });
}
/** CTRY-39 · the pack rows the lab did not show (records, tax heads paid, time zones, dates and numbers, voucher numbers), added to a pack's facts */
function withPackRows(pack, base) {
  var more = {
    retention: ruleText(pack.id, 'records'),
    kept: { list: keptOf(pack), cite: (pack.records && pack.records.cite) || null },
    payheads: { heads: (pack.payHeads || []).slice(), optional: (pack.optionalHeads || []).slice() },
    zones: { all: (pack.timeZones || []).slice(), words: ruleText(pack.id, 'zones') },
    formats: { tag: (pack.locale && pack.locale.format) || null, dates: ruleText(pack.id, 'date'), numbers: ruleText(pack.id, 'money') },
    voucher: { format: pack.voucherFormat || null, series: seriesOf(pack.voucherSeries) }
  };
  return Object.assign(base, more);
}
/** the pack's supply kinds as plain rows (none when the pack has no kinds: a line then reads its own slab rate) */
function kindFacts(taxRules) {
  if (!taxRules.supplyKinds) return [];
  return Object.keys(taxRules.supplyKinds).map(function (item) {
    var kind = taxRules.supplyKinds[item];
    return { id: kind.id || item, name: kind.name, rate: kind.rate, credit: kind.credit, at: kind.bas || kind.box || null, why: kind.why, cite: kind.cite || null };
  });
}
/** what the pack's tax-invoice rule says for THIS cart: the fields it must carry and the kind of invoice (both null when the pack has no rule function) */
function invoiceRuleFacts(pack) {
  if (typeof pack.taxInvoice !== 'function') return { must: null, kind: null };
  var answer = pack.taxInvoice(cartTotalMinor(pack), { buyer_registered: false });
  return {
    must: answer.must || [],
    kind: {
      required: answer.required,
      kind: answer.kind || null,
      within_days: answer.within_days,
      issue: answer.issue || null,
      buyer: answer.buyer_identity || answer.buyer_trn || false
    }
  };
}
/** the invoice facts: thresholds, the fields it must carry, the kind for this cart, the language rule and the e-invoice band */
function invoiceFacts(pack, taxRules) {
  var rule = invoiceRuleFacts(pack);
  var bands = taxRules.einvoice && taxRules.einvoice.aato_thresholds;
  return {
    thresholds: taxRules.taxInvoice || null,
    must: rule.must,
    kind: rule.kind,
    language: pack.language || null,
    einvoice: bands ? bands[bands.length - 1] : null
  };
}
/** the pack's currency facts: code, decimals (the engine's) and its two rounding rules */
function currencyFacts(pack, taxRules) {
  return { code: pack.currency, decimals: CBMoney.decimals(pack.currency), round: taxRules.invoice_round_to || null, lineRound: taxRules.line_tax_rounding || null };
}
/** the pack's tax scheme: its name, how it splits the supply, the rates on the menu and the heads */
function schemeFacts(pack, taxRules) {
  return {
    scheme: taxRules.scheme,
    supply: taxRules.supply,
    rates: taxRules.rates ? taxRules.rates.slice() : [],
    standard: taxRules.standard_rate != null ? taxRules.standard_rate : null,
    heads: (pack.taxHeads || []).slice()
  };
}
/** the pack's chart of accounts by role: code and name */
function ledgerFacts(pack) {
  var ledgers = {};
  (pack.ledgers || []).forEach(function (item) {
    if (item && item.role) ledgers[item.role] = { code: item.code, name: item.name };
  });
  return ledgers;
}
/** the words the statements use: basis, statement lines, labels and how tax is netted on the balance sheet */
function wordsFacts(pack) {
  var presentation = pack.presentation || {};
  return {
    basis: pack.basis || null,
    lines: Object.keys(pack.sch3 || {}).length,
    labels: presentation.labels || {},
    netting: (presentation.taxNetting || []).map(function (item) {
      return item.creditName + ' / ' + item.payableName;
    })
  };
}
/** what the country setup step asks, each started from the pack */
function setupFacts(pack, taxId, threshold) {
  return {
    country: countryName(pack.id),
    currency: pack.currency,
    fy: pack.fiscalYear.startMonth,
    taxid: taxId.name,
    threshold: threshold.words,
    thresholdCite: threshold.cite,
    thresholdVerified: threshold.verified
  };
}
/** every fact of one pack as plain data, in the order the rows read them (null when the country has no pack) */
function factsOf(pack) {
  if (!pack) return null;
  var taxRules = pack.tax || {};
  var taxId = taxIdOf(pack);
  var threshold = thresholdOf(pack);
  var returns = pack.returns ? { id: pack.returns.id, frequencies: pack.returns.frequencies || [], labels: pack.returns.labels || {} } : null;
  return withPackRows(pack, {
    id: pack.id,
    name: pack.name,
    version: pack.version,
    verified: !!pack.verified,
    currency: currencyFacts(pack, taxRules),
    fy: { startMonth: pack.fiscalYear.startMonth, label: pack.fiscalYear.label },
    scheme: schemeFacts(pack, taxRules),
    kinds: kindFacts(taxRules),
    invoice: invoiceFacts(pack, taxRules),
    taxid: { name: taxId.name, rule: taxId.rule, detail: taxId.detail, cite: taxId.cite },
    returns: returns,
    ledgers: ledgerFacts(pack),
    words: wordsFacts(pack),
    setup: setupFacts(pack, taxId, threshold)
  });
}
