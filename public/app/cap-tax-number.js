/* app/cap-tax-number.js — is this GSTIN right, and if not why, in words: the one check of a typed number (moved word for word from cap-country-tax.js).
 * ID        LIB104
 * OWNS      csuGstinWhy (a wrong last character, a wrong shape and a wrong holder letter each said apart)
 * CALLED BY cap-country-tax.js csuTaxIdWhy (Country setup, the tax row) · bank-one-tax.js bnoSupplierTyped (the supplier's number on a Bank line)
 * DEPENDS ON at call time only: window.CBProfileMap (/engine/profilemap.js; without it the answer is '' and the server refuses) · taxIdWord · txf
 * FLOW      a typed number ──▶ CBProfileMap.gstinChecksum ──▶ '' when right, else the reason in the words of the tax number of the shop
 * CARD      28-platform-and-operations/country-setup
 * OWNER     cb-accounting
 * RISK      money (the supplier's number decides whether the tax on a bill is claimed)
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
