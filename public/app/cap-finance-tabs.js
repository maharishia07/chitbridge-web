/* app/cap-finance-tabs.js — CB Finance: which tab loads and mounts, and the wait for the late scripts. Split out of cap-finance.js (file-size ratchet, batch 1128), code moved verbatim.
 * ALSO      the page's read helpers moved here so cap-finance.js does not grow (file-size ratchet): finRefusalSaid · finKeepDues · finKeepCurrency · finKeepReply · finKeepFailure · finShowLoading
 * OWNS      the tab dispatch of the Finance page: finLeftWhileLate · finTabLoader · finMountWhenReady · finTabMounter
 * CALLED BY public/finance.html (script tag, after cap-finance.js); finLoad and finMount in cap-finance.js call these when they run, so load order is free
 * FLOW      finLoad / finMount → finTabLoader / finTabMounter (the tab's own file) → that tab's load or mount; a late tab first waits for CBLate
 * CARD      16-finance/cb-finance
 * ID        SCR023
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
/** a read the server refused for the whole page: the Ledger is off (404, M212) or the seat may not see it (403, who may is said); true when it was said here */
function finRefusalSaid(failure, whoMay, title) {
  if (failure && failure.status === 404) finOff();
  else if (failure && failure.status === 403) finDenied(whoMay, title);
  else return false;
  return true;
}
/** keep one dues answer: the shared dues store, the currency, and the party rows (the caller carries the currency to the session) */
function finKeepDues(state, dues) {
  bkDuesStore(dues);
  state.cur = (dues && dues.currency) || bkCur();
  state.rows = finCollectRows(dues && dues.parties);
}
/** waits for the late scripts of a late tab (called only when one is late); true when the person left that tab while it waited (the load is then dropped) */
async function finLeftWhileLate() {
  var startTab = finTab();
  await window.CBLate.ready();
  return finTab() !== startTab;
}
/** the loader of the open tab when it is a tab of its own file (looked up when called, so a file not loaded yet breaks only its own tab), else null: the dues tab loads here */
function finTabLoader() {
  var loaders = {
    terms: function (quiet) { return ftLoad(quiet); }, /* the Terms tab (cap-finance-terms.js) */
    cash: function (quiet) { return fcLoad(quiet); }, /* the Cash tab (cap-finance-cash.js, F3) */
    repeat: function (quiet) { return rpLoad(quiet); }, /* the Repeat supply tab (cap-repeat.js, RI1) */
    pay: function (quiet) { return fpLoad(quiet); }, /* the Payables tab (cap-finance-pay.js, F4) */
    cheques: function (quiet) { return fqLoad(quiet); }, /* the Cheques tab (cap-finance-cheques.js, T3-P1-MONEY) */
    returns: function (quiet) { return frLoad(quiet); }, /* the Returns tab (cap-finance-returns.js, T3-P1-MONEY) */
    reports: function (quiet) { return fmLoad(quiet); }, /* the Reports tab (cap-mis.js, T3-P4-ACCOUNT) */
    unknown: function () { return undefined; } /* BF-F-07: no read for an address that names no tab */
  };
  return loaders[finTab()] || null;
}
/** a late tab mounts once its late scripts have landed, if the person is still on it */
function finMountWhenReady(frame) {
  var late = finTab();
  return window.CBLate.ready().then(function () {
    if (finTab() === late) finMount(frame);
  });
}
/** BF-F-07: an address that names no Finance tab shows the library's empty state ("not found") with a way back to Finance - never Collections by default */
function finUnknownMount() {
  var node = document.getElementById('screen');
  if (!node) return;
  ftNav();
  node.className = 'screen flush';
  node.innerHTML = emptyState('🧭', tx('This page was not found'), esc(tx('The address does not match a Finance page. Nothing was changed.')), { label: tx('Open Finance'), onclick: "location.hash='#/collections'" });
}
/** the mounter of the open tab when it is a tab of its own file (looked up when called), else null: the dues tab mounts here */
function finTabMounter() {
  var mounters = {
    terms: function (frame) { return ftMount(frame); }, /* the Terms tab (cap-finance-terms.js) */
    cash: function (frame) { return fcMount(frame); }, /* the Cash tab (cap-finance-cash.js, F3) */
    repeat: function (frame) { return rpMount(frame); }, /* the Repeat supply tab (cap-repeat.js, RI1) */
    pay: function (frame) { return fpMount(frame); }, /* the Payables tab (cap-finance-pay.js, F4) */
    cheques: function (frame) { return fqMount(frame); }, /* the Cheques tab (cap-finance-cheques.js, T3-P1-MONEY) */
    returns: function (frame) { return frMount(frame); }, /* the Returns tab (cap-finance-returns.js, T3-P1-MONEY) */
    reports: function (frame) { return fmMount(frame); }, /* the Reports tab (cap-mis.js, T3-P4-ACCOUNT) */
    unknown: function () { return finUnknownMount(); } /* BF-F-07 */
  };
  return mounters[finTab()] || null;
}
/** CX0: the ledger's currency reaches Receive / Pay (finance.html sets none) */
function finKeepCurrency(dues) {
  if (dues && dues.currency && typeof SESSION !== 'undefined' && SESSION) SESSION.currency = dues.currency;
}
/** a good dues read kept in FIN: the rows, the currency, ready */
function finKeepReply(dues) {
  finKeepDues(FIN, dues);
  finKeepCurrency(dues);
  FIN.state = 'ready';
  FIN.err = null;
  ftNav(); /* the tabs' words again, now the language pack has had the boot to land */
}
/** a failed dues read kept in FIN; true when a door answered instead of the list (the Ledger is off: M212, or the person may not read it) */
function finKeepFailure(failure) {
  if (failure && failure.status === 404) {
    finOff();
    return true;
  }
  FIN.state = failure && failure.status === 403 ? 'denied' : 'error';
  FIN.err = failure;
  if (FIN.state === 'error') cbRefusalSaid(failure, tx('Could not read who owes you.')); /* the list's error title: the api's code rides on it */
  if (FIN.state !== 'denied') return false;
  finDenied();
  return true;
}
/** the loud start of a read: the list shows its loading state */
function finShowLoading() {
  FIN.state = 'loading';
  if (FIN.api) FIN.api.refresh();
}
