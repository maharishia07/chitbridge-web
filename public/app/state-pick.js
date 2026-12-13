/* app/state-pick.js — THE ONE PLACE THAT NAMES A STATE FOR A SALE: the picker's list, the shop's own state, and whether a code is on the list.
 * OWNS      CBStatePick.choices() → [{ value: '29', label: '29 Karnataka' }] from the ONE state table (CBProfileMap.STATE_NAMES, loaded here when the page has not); [] when the table is not there ·
 *           CBStatePick.shopCode() → the shop's own state code from its profile (invoice_party.state_code), '' when none · CBStatePick.listed(list, code) · CBStatePick.nameOf(code).
 *           The KEY is the state CODE ('33'), never a name: an engine answer that carries a name is looked up by nameOf's reverse (codeOf) before it reaches a picker.
 * CALLED BY app/books-doc.js (the invoice form's state ask, bd_state_ask) · app/bank-preview-ui-parts.js (the place-of-supply line on a bank income row)
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ LIFTED from books-doc.js stateChoices / shopStateCode / stateListed (ACC-524) so two screens never keep two copies; the page decides no tax: the engine settles the place of supply.
 */
(function (root) {
  'use strict';
  /** the state table, loading the adopted profilemap script once when the page has not */
  async function table() {
    if (typeof root.CBProfileMap === 'undefined' && root.document && typeof root.document.createElement === 'function') {
      await new Promise(function (done) { var tag = root.document.createElement('script'); tag.src = '/engine/profilemap.js'; tag.onload = done; tag.onerror = done; root.document.head.appendChild(tag); });
    }
    return (root.CBProfileMap && root.CBProfileMap.STATE_NAMES) || {};
  }
  /** the states a customer can be in: [{ value: '29', label: '29 Karnataka' }]; [] when the table is not there */
  async function choices() {
    var names = await table();
    return Object.keys(names).sort().map(function (code) { return { value: code, label: code + ' ' + names[code] }; });
  }
  /** the shop's own state code from its profile (invoice_party.state_code), '' when the profile holds none; api is the page's own api() */
  async function shopCode(api) {
    var profile = (await api('profileGet')) || {};
    return (profile.invoice_party && profile.invoice_party.state_code) || '';
  }
  /** is this code one of the picker's states */
  function listed(list, code) {
    return (list || []).some(function (item) { return item.value === code; });
  }
  /** the state's name for a code ('33' → 'Tamil Nadu'), '' when unknown; a name the engine sent is handed back unchanged */
  function nameOf(code) {
    var names = (root.CBProfileMap && root.CBProfileMap.STATE_NAMES) || {};
    return names[code] || (Object.keys(names).some(function (key) { return names[key] === code; }) ? code : '');
  }
  /** the code for a state sent as a code or a name; '' when neither */
  function codeOf(state) {
    var names = (root.CBProfileMap && root.CBProfileMap.STATE_NAMES) || {};
    if (names[state]) return String(state);
    return Object.keys(names).filter(function (key) { return names[key] === state; })[0] || '';
  }
  var api = { choices: choices, shopCode: shopCode, listed: listed, nameOf: nameOf, codeOf: codeOf };
  root.CBStatePick = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
