/* one-person-gone.js — the ONE sentence a page says when its tab's session went (the pages that read the storage event: crm, finance, accounts).
 * ID        ONEP-GONE
 * OWNER     cb-platform
 * RISK      low
 * OWNS      CBOnePerson.goneWords(next): "Signed out — <shop> opened in another tab." or "Signed out — you signed out in another tab."
 * CALLED BY crm-page.js · finance-page.js · accounts-page-start.js (their storage listeners); loaded right after one-person.js on those three pages
 * FLOW      storage event → the page reads CBOnePerson.stored() → goneWords(next) → the page's signed-out card says it
 * CARD      12-platform/one-browser-one-shop
 * Why a file of its own: one-person.js is at its size baseline and may not grow; app.html says this with its own tx() words and is not a caller.
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE.
 */
'use strict';
CBOnePerson.goneWords = function goneWords(next) {
  return next ? 'Signed out — ' + CBOnePerson.shopName(next) + ' opened in another tab.' : 'Signed out — you signed out in another tab.';
};
