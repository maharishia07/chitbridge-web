/* app/country-lab-page-readers.js — Country Lab readers: the page's own code.
 * ID        CLB001
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the engine check, the money / month / symbol / country-name readers, the list of countries offered and the lab's one state with its setters
 * CALLED BY country-lab.html (<script src>, same place the inline script sat; first of the page's own files)
 * FLOW      page loads → this file runs as the inline script did; the files after it read its names
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';

/* ── the engines, or an honest refusal to draw ─────────────────────────────────────────────────────────────── */
/** true when every engine the page reads is loaded; else the page says which one is missing and draws nothing */
var FUEL = (function () {
  var missing = [];
  if (!window.CBMoney) missing.push('engine/money.js');
  if (!window.CBRegulation || !window.CBTax || !window.CBTaxPacks) missing.push('engine/tax.js (the bundle: packs + regulation + tax)');
  if (!window.CBCountries) missing.push('engine/tax.js (the country reader, CBCountries)');
  if (!window.CBLocale) missing.push('engine/locale.js');
  if (!window.CBProfileMap) missing.push('engine/profilemap.js');
  if (!window.CBJurisdiction) missing.push('engine/jurisdiction.js');
  if (!missing.length) return true;
  var bar = document.getElementById('nofuel');
  bar.hidden = false;
  bar.textContent =
    'This page cannot show anything: ' + missing.join(', ') + ' did not load. Every row here is read from an engine, so there is nothing to draw.';
  return false;
})();

/** ⚠️ never a bare toFixed with a guessed symbol — locale.js already knows how each currency is written */
function moneyText(amount, currency) {
  try {
    return CBLocale.money(amount, currency);
  } catch (_) {
    return currency + ' ' + Number(amount).toFixed(2);
  }
}
/** minor units → the pack's major unit, through money.decimals (Intl's table, never ours) */
function fromMinor(minor, currency) {
  var decimals = CBMoney.decimals(currency);
  return moneyText(Number(minor) / Math.pow(10, decimals), currency);
}
/** CTRY-49: the month's name from helpers.monthNames, the ONE reader (this page kept its own Intl copy until now) */
function monthName(month) {
  return monthNames('long')[Number(month) - 1] || String(month);
}
/** the sign a BILL prints for a currency (CBLocale.moneySign: ₹ · A$ · S$ · RM), whatever this reader's locale; the code when it cannot say (CTRY-51) */
function symbolOf(code) {
  try {
    return CBLocale.moneySign(code) || code;
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('country-lab:symbol', failure); /* the reader is missing: the row shows the code, still true */
    return code;
  }
}
/** the name the Country setup step's served list gives a code, or '' when that list is silent */
function servedCountryName(code) {
  try {
    var regions = CBLocale.REGIONS;
    if (regions && regions[code] && regions[code].name) return regions[code].name;
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('country-lab:regions', failure); /* no served list yet: the browser's names answer next */
  }
  return '';
}
/** the browser's own region name for a code, or '' when it only knows the code */
function browserCountryName(code) {
  try {
    var name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
    if (name && name !== code && !/unknown/i.test(name)) return name;
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('country-lab:region-names', failure); /* an old browser: the code itself answers */
  }
  return '';
}
/** the country's name as the Country setup step reads it: the served list, else the browser's region names, else the code */
function countryName(code) {
  return servedCountryName(code) || browserCountryName(code) || code;
}

/* ── the countries offered: exactly the registered packs, then the setup step's served list, pack-less ──────── */
/** the two-letter codes offered in the pickers: every registered pack first, then each country the served list adds */
function countries() {
  var offered = [],
    seen = {};
  var addCode = function (value) {
    var code = String(value || '').toUpperCase();
    if (code && /^[A-Z]{2}$/.test(code) && !seen[code]) {
      seen[code] = 1;
      offered.push(code);
    }
  };
  if (FUEL)
    CBRegulation.list().forEach(function (item) {
      addCode(item.id);
    });
  try {
    Object.keys((window.CBLocale && CBLocale.REGIONS) || {}).forEach(addCode);
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('country-lab:served-countries', failure); /* no served list: the packs alone are offered */
  }
  return offered;
}
/** what the registry says of a code: its pack, its version, or why there is none */
function statusOf(code) {
  return CBRegulation.status(code, { name: countryName(code) });
}
/** the pack a code reads, or null when the country has none (the lab never reads another country's pack instead) */
function packOf(code) {
  var status = statusOf(code);
  return status.pack ? CBRegulation.packFor(status.pack) : null;
}

/* ── the state ─────────────────────────────────────────────────────────────────────────────────────────────── */
var labState = {
  from: 'IN',
  to: 'AU',
  lines: [
    { name: 'Rice 5 kg', qty: 2, price: 300, rate: 5, kind: 'gst_free' },
    { name: 'Cooking oil 1 L', qty: 1, price: 180, rate: 5, kind: 'taxable' },
    { name: 'Mobile charger', qty: 1, price: 499, rate: 18, kind: 'taxable' }
  ],
  buyer: 'same',
  incl: false,
  fixed: false,
  showSame: false
};

/** one picker changed: store the country on that side and repaint everything */
function setSide(which, value) {
  labState[which] = value;
  repaint();
}
/** the swap button: the two countries trade sides */
function swapSides() {
  var before = labState.from;
  labState.from = labState.to;
  labState.to = before;
  repaint();
}
/** the add-a-line button: an empty cart line at the end */
function addLine() {
  labState.lines.push({ name: '', qty: 1, price: 0, rate: 0, kind: '' });
  repaint();
}
/** the line's remove button */
function delLine(index) {
  labState.lines.splice(index, 1);
  repaint();
}
/** a keystroke repaints the ANSWER, never the form (the Conversion lab's lesson: a rebuilt input loses its caret) */
function setVal(index, field, value, num) {
  labState.lines[index][field] = num ? Number(value) : value;
  paintBill();
  paintExisting();
}
