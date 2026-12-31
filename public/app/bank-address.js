/* app/bank-address.js — THE ONE READER of the Bank's address (28 Dec 2026): '#bank…', and the '#/bank…' a firm or auditor door writes (auditAddressOf), are one address (R7-13).
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      plain
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNS      bankAddress(hash?) → { any, inside, top, home, part, add, suspense, acct: {code, tab, month when the address names one} | null, lines: {code, month} | null }. It only reads; each caller writes its own address and decodes its own code.
 * CALLED BY bank-add-page.js · bank-bulk.js · bank-flow.js · bank-hub-tabs.js · cap-bank-home.js · trouble-door.js (accounts.html: loaded before all of them)
 * FLOW      the location hash → bankAddress() → the named parts → the caller decides what to paint
 * GUARD     tests/bank-address-forms-1228.test.cjs: no other file of the Bank tests '#bank' itself
 */
(function (root) {
  'use strict';
  function bankAddress(hash) {
    var text = String(hash == null ? (root.location && root.location.hash) || '' : hash).replace(/^#\/?/, '#');
    var inside = text.indexOf('#bank/') === 0, rest = inside ? text.slice(6) : '';
    var acct = /^acct\/([^/]+)\/([a-z]+)(?:\/([^/]*))?$/.exec(rest), lines = /^([^/]+)\/(\d{4}-\d{2})$/.exec(rest);
    return {
      any: text.indexOf('#bank') === 0 /* the Bank and Bank rules alike */, inside: inside, home: text === '#bank', top: text === '#bank' || inside,
      part: rest.split('/')[0], add: rest === 'add', suspense: rest === 'suspense',
      acct: acct ? Object.assign({ code: acct[1], tab: acct[2] }, acct[3] === undefined ? null : { month: acct[3] }) : null, lines: lines ? { code: lines[1], month: lines[2] } : null
    };
  }
  root.bankAddress = bankAddress;
  if (typeof module !== 'undefined' && module.exports) module.exports = bankAddress;
})(typeof window !== 'undefined' ? window : globalThis);
