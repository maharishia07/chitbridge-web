/* app/bank-bal-typed.js — the closing balance a person types when the statement does not carry one: the amount and whether the account was in credit or overdrawn.
 * ID        BKS014
 * OWNS      bankBalBox (the money box with its "In credit / Overdrawn" choice) · bankBalShow (take what was typed and show the reconciliation). The minus of an overdraft is put on HERE and nowhere else.
 * CALLED BY cap-bank.js (the Statement tab's box) · cap-bank-opening.js (the box in the band)
 * FLOW      box drawn → the person types and chooses the side → bankBalShow → BANK_PAGE keeps the signed text → the reconciliation painted again
 * ⭐ NOTHING IS WORKED OUT: the typed text is kept as typed, with a leading minus when overdrawn; bkbBankClosing reads it as it always has.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the sign of the bank's balance)
 */
'use strict';
/** the box and, beside it, the two words the balance sheet uses for a bank (books-bs-form.js) */
function bankBalBox(id) {
  const held = String(BANK_PAGE.bal || ''), over = held.charAt(0) === '-';
  return peAmt(id, over ? held.slice(1) : held) + ' <select data-cbsid="CMP005" class="inp" id="' + id + '_side" data-testid="' + id.replace(/_/g, '-') + '-side" aria-label="' + bkbE(tx('In credit or overdrawn')) + '">' +
    '<option value="credit"' + (over ? '' : ' selected') + '>' + bkbE(tx('In credit')) + '</option><option value="overdrawn"' + (over ? ' selected' : '') + '>' + bkbE(tx('Overdrawn')) + '</option></select>';
}
/** a press: a typed minus is left to the box, which says so; else the figure is taken with its side and the page is drawn again */
function bankBalShow(id) {
  const typed = peVal(id);
  if (typed.charAt(0) === '-') return;
  BANK_PAGE.bal = typed && peVal(id + '_side') === 'overdrawn' ? '-' + typed : typed;
  bankBrs();
  bankPaint();
}
