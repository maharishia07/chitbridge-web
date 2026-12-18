/* app/bank-frame.js — the Bank PAGE FRAME: the title row's one primary button, the skeleton that holds every region's space, the one quiet line (bank-redesign-1217 steps 1-2, 17 Dec 2026)
 * OWNS      bkstPrimaryPaint · bkstPrimaryButton (Add a statement in the title row, accounts.html #title_act) · bkstSkeletonHtml · bkstFrameStart / bkstFrameEnd (the page's first paint) · bkstLineHtml
 * CALLED BY cap-bank.js bankView (bkstFrameStart / bkstFrameEnd) · cap-bank-statements.js bankStmtMount (skeleton), bankStmtPaint, bkstHomeHtml; tests e2e/bank-redesign-1217-shots.cjs, tests/acc509-bank-home-screen.test.cjs
 * FLOW      menu Bank → bankView → bkstFrameStart (skeleton at once) → accounts read → bankStmtMount (skeleton with one card per bank account) → the box read → bankStmtPaint draws the cards in place of the skeleton (same heights: bank-hub.css --bhc-h, --bkc-h)
 * RULE      nothing moves after first paint (docs/walks/bank-design-1217/DESIGN-REVIEW.md rule 13): the frame, the title-row slot and a skeleton of the SAME height are drawn at once; data replaces the skeleton in place. No box inside a box, no scroll bar of its own.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      layout only (no figure, no money)
 */
'use strict';
/**
 * bank-redesign-1217 steps 1-2 · the Bank home is a FRAME: the title row's ONE primary button, one quiet line, the cards, the chart, then the rest. No box, no Hide, no inner scroll bar.
 * bkstPrimaryPaint(state, open): the title row's slot (accounts.html #title_act). 'wait' = a skeleton of the button's own size (nothing moves when it arrives); 'ready' = Add a statement
 * (the press that opens the form below the title; BKS014-B41, testid bank-stmts-toggle) or, for a seat the SERVER refuses, the same button greyed with the server's sentence as its title; 'none' = empty.
 */
function bkstPrimaryPaint(state, open) {
  const slot = document.getElementById('title_act');
  if (!slot) return;
  if (state === 'wait') slot.innerHTML = '<span class="bkh-sk bkp-sk" aria-hidden="true" data-testid="bank-primary-wait"></span>';
  else if (state === 'ready' && (bankHomeMayAdd() || bkbSeatNo('write'))) slot.innerHTML = bkstPrimaryButton(open);
  else slot.innerHTML = typeof bankSummaryPrimaryHtml === 'function' ? bankSummaryPrimaryHtml() : ''; /* over a statement's summary, its own primary takes the slot (cap-bank-opening.js) */
}
/** BKS014-B41, the ONE definition of the title-row button: live (an onclick, aria-expanded), or, FIN-129, greyed for the seat the server refuses (disabled, the server's sentence as its title, no press) */
function bkstPrimaryButton(open) {
  const live = bankHomeMayAdd();
  return '<button data-cbsid="BKS014-B41" type="button" class="bkp-pri" data-testid="bank-stmts-toggle' + (live ? '' : '-no') + '" title="' + bkstE(live ? bkstSummary() : bkbSeatNo('write')) + '"' + (live ? ' onclick="bankAddOpen()"' : ' disabled aria-disabled="true"') + '>' + bkstE(tx('Add a statement')) + '</button>';
}
/** the frame before the box has answered: the quiet line, one skeleton card per bank account and one skeleton chart (heights = the loaded ones, bank-hub.css --bhc-h / --bkc-h) */
function bkstSkeletonHtml(count) {
  const card = '<div class="bhc bhc-sk" aria-hidden="true"><span class="bkh-sk" style="height:20px;width:38%"></span><span class="bkh-sk" style="height:36px;width:30%;align-self:flex-end"></span><span class="bkh-sk" style="height:32px"></span></div>';
  return '<div class="bkh-line"><span class="bks-sum" data-testid="bank-stmts-sum"></span></div>' + card.repeat(Math.max(1, count)) + '<div class="bkh-sk bkc-sk" aria-hidden="true"></div>'.repeat(Math.max(1, count));
}
/** the Bank page's first paint (before the accounts are read): the frame with one skeleton card, and the title-row button's skeleton */
function bkstFrameStart(body) {
  body.innerHTML = '<div class="pe-bank bk-wait"><div class="pe-card bks">' + bkstSkeletonHtml(Number(bkbLoad('bank-count', 1)) || 1) + '</div></div>'; /* the count of bank accounts this device saw last time, else one */
  bkstPrimaryPaint('wait', false);
}
/** the page ends with a card instead of the frame (a refusal, no bank ledger): the title row's skeleton goes with it */
function bkstFrameEnd(body, html) {
  body.innerHTML = html;
  bkstPrimaryPaint('none', false);
}
/** nothing kept yet (and the person may add): the quiet line and ONE centred sentence, the title row's button is the one door (#bank/add), no account cards, no chart (mock 01, third state); '' when something is kept */
function bkstStartHtml(ready) {
  const empty = ready && bankHomeMayAdd() && !bhtBankState().fileTotal && !(bhtBankState().data && bhtBankState().data.older);
  return empty ? '<div class="bkh-start" data-testid="bank-start"><p class="bka-q">' + bkstE(tx('No statement yet.')) + '</p><p class="pe-note">' + bkstE(tx('Add your first one: we read it and guess what each line is.')) + '</p></div><div id="bks_out" class="pe-slot" data-testid="bank-stmts-out"></div>' : '';
}
/** the kept / missing sentence is said by the month chips already: it stays for a screen reader and shows only when something is wrong (a refusal, a blind seat, nothing kept) */
const bkstQuietSum = (ready) => ready && BKST.mode === 'server' && !!BKST.fileTotal && !bkstFailedLine();
/** the one quiet line under the title: what the box holds (the gap to fix); for a seat the server refuses, its sentence */
function bkstLineHtml(ready) {
  return '<div class="bkh-line"><span class="bks-sum' + (bkstQuietSum(ready) ? ' sr-only' : '') + '" data-testid="bank-stmts-sum">' + bkstE(bkstSummary()) + '</span>' + (ready && !bankHomeMayAdd() && bkbSeatNo('write') ? '<span class="pe-note" data-testid="bank-stmts-why">' + bkstE(bkbSeatNo('write')) + '</span>' : '') + '</div>';
}
/** FIN-169: Escape leaves the Add statement page through the one helper (CBSheetKeys.exitWhen), by the same bankAddLeave the "← Bank" button runs; open = the page (#bank/add) is on screen */
if (typeof CBSheetKeys !== 'undefined') CBSheetKeys.exitWhen('bk_stmts', function () { bankAddLeave(); }, function () { return typeof BANK_ADD !== 'undefined' && BANK_ADD.on; });
