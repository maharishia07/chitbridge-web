/* app/bank-guess-row.js — answer a bank line IN ITS ROW on the Needs you tab (FW3-01 D, walk 22 Dec 2026; mock docs/walks/bank-answer-1222/mock)
 * OWNS      BANK_ROW (the one open row) · bgrToggle (Answer opens or closes the row) · bgrOpenHtml (the row's body) · bgrMount (the answer card painted into the row) · bgrAdd (this line only, then the next opens) · bgrOpenFirst (the title button) · bgrNextKey
 * CALLED BY bank-guess-tabs.js (bghNeedsHtml, bghAnswerPress); bank-hub-tabs.js (bankHubDrawn mounts after each paint, bankHubShow opens the first row)
 * FLOW      Answer -> bgrSheet().ctl.only(key) -> the SAME card painter the sheet and the one-line page use (bkshPageUi) mounted under the row -> Add this line = bkshPostLine(key), the ONE single-line post -> bkshAfterPost (the books and the open invoices are read again) -> the next line that needs you opens
 * ⭐ NOTHING NEW IS POSTED OR WORKED OUT: the row asks, the controller composes, bkshPostLine posts only this key (bkshAdd would post every ready line)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS021
 * OWNER     cb-finance
 * RISK      money (it presses the one post for one line)
 */
'use strict';
const BANK_ROW = { key: '', ui: null }; /** the one way another file reads it */ function bankRowNow() { return BANK_ROW; }
/** the page's shared BKSH object, read through one door (as bank-guess-tabs.js does) */
const bgrSheet = () => BKSH;
/** the body under an open line: the answer card and its two buttons */
function bgrOpenHtml() {
  return '<div class="bgr-open" data-testid="bank-row-open"><div id="bgr_host" data-testid="bank-row-host"></div><div class="bgr-foot"><button data-cbsid="BKS014-B78" type="button" class="bkp-pri" id="bgr_add" data-testid="bank-row-add" disabled onclick="bgrAdd()">' + bkstE(tx('Add this line')) + '</button><button data-cbsid="BKS014-B17" type="button" class="bks-btn" data-testid="bank-row-close" onclick="bgrToggle(BANK_ROW.key)">' + bkstE(tx('Close')) + '</button></div></div>';
}
/** the lines that still need an answer now, in the page's order, the ones asked about later left out */
function bgrNeedKeys() {
  const account = bhtAccount();
  if (!account || !bghPrimed(account)) return [];
  const later = bghLater(account);
  return [].concat(...bghGroups().needs.map((one) => one.items)).filter((item) => !later.has(item.ref)).map((item) => item.key);
}
/** the line after this one (or the first) that still needs an answer, '' when none */
function bgrNextKey(after) {
  const keys = bgrNeedKeys().filter((key) => key !== after);
  return keys[0] || '';
}
/** open this line in its row, or close it when it is the open one; the page paints again and the card is mounted */
function bgrToggle(key) {
  if (!key || !bgrSheet().ctl) return;
  BANK_ROW.key = BANK_ROW.key === key ? '' : key; BANK_ROW.self = false;
  bgrSheet().ctl.only(BANK_ROW.key);
  bankStmtPaint();
}
/** the title button on the Needs you tab: the first line opens in place */
function bgrOpenFirst() {
  if (BANK_ROW.key || !bgrSheet().ctl || (typeof bwnListOnly === 'function' && bwnListOnly())) return; /* switch bankwin: no row is opened under the list of groups */
  const first = bgrNextKey('');
  if (first) { bgrToggle(first); BANK_ROW.self = true; } /* step 2 opened it, the person has not pressed it yet */
}
/** after the page is drawn: mount the answer card under the open row (the row is gone when the line was added or the tab changed: then nothing is open) */
function bgrMount() {
  const host = document.getElementById('bgr_host');
  if (!host) { BANK_ROW.ui = null; return; }
  BANK_ROW.ui = bkshPageUi(host, bgrChanged, BANK_ROW.key, true); /* FW5-04: a stacked answer card, never the five-column table */
  bgrCard();
}
/** the card paints from the controller; Add is on only when this line is ready */
function bgrCard() {
  const addButton = document.getElementById('bgr_add');
  if (!BANK_ROW.ui || !bgrSheet().ctl) return;
  BANK_ROW.ui.paint(bgrSheet().ctl.view());
  const choosing = !!(document.querySelector && document.querySelector('#bgr_host [data-testid="bd-guess-choosing"]')); /* a choice open over a guess: the old guess is not offered for adding */
  if (addButton) bgrAddButton(addButton, choosing);
}
/** Add on the card: hidden while a choice is open, off (with the reason) until the line can be posted */
function bgrAddButton(addButton, choosing) {
  const blocker = typeof bankAddBlocker === 'function' ? bankAddBlocker() : null; /* a question about the statement is open: the press would post nothing */
  addButton.hidden = choosing;
  addButton.disabled = choosing || !bgrSheet().ctl.readyCount() || !!bgrSheet().posting || !!blocker;
  addButton.title = blocker ? blocker.words : '';
}
/** an answer chosen on the card and not yet added is work in hand: the menu, Back and reload ask first (the one unsaved question, as the ticks do) */
function bgrHeld() {
  if (typeof CBUnsaved === 'undefined') return;
  BANK_ROW.typed = BANK_ROW.key;
  CBUnsaved.form({ key: 'bank-line-card', dirty: () => typeof BK !== 'undefined' && BK.tab === 'bank' && !!BANK_ROW.key && BANK_ROW.typed === BANK_ROW.key, discard: () => { BANK_ROW.typed = ''; } });
}
/** an answer changed on the open row: the page follows the pairs, the card is painted again */
function bgrChanged() {
  bgrHeld();
  if (typeof bkshPageFollows === 'function') bkshPageFollows();
  bgrCard();
}
/** the books were read through the reader, which paints its own summary over the page: the account page is drawn again at the same tab and its address is kept (as bghReadFile does), so the answer never lands elsewhere */
function bgrBackToPage() {
  const place = bhtPlace();
  if (!place.acct) return;
  bankHomeShow();
  bhtKeepAddress();
}
/** Add this line: ONLY this line is posted, the books are read again (the open invoices with them), then the next line that needs you opens */
async function bgrAdd() {
  const key = BANK_ROW.key;
  if (!key || bgrSheet().posting) return;
  bgrSheet().posting = true;
  bgrCard();
  try {
    const done = await bkshPostLine(key);
    if (bkshNothingSent(done)) return;
    BANK_ROW.typed = '';
    await bkshAfterPost();
    await bghReadSettled(bhtAccount()); /* the reader paints in more than one step: the page is drawn again only after the last */
    bgrBackToPage();
    toast(bkshAddedWords(done));
    BANK_ROW.key = done.failed ? key : bgrNextKey(key); BANK_ROW.self = !done.failed; /* a next line opened by the page itself */
    bgrSheet().ctl.only(BANK_ROW.key);
  } catch (failure) {
    bkQuiet('bank-row-add', failure);
    bkshSayAddFailed();
  }
  bgrSheet().posting = false;
  bankStmtPaint();
}
if (typeof module !== 'undefined') module.exports = { bgrNextKey };
