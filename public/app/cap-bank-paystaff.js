/* app/cap-bank-paystaff.js — "Pay staff (wages / super)" on a Bank line: the line is booked as a staff_payment (PPL-54, 21 Dec 2026)
 * ID        BKS014
 * OWNER     cb-people
 * RISK      money (a payment that settles Wages payable or Super payable; the amount judged, owed and refused by the api, never here)
 * OWNS      bankPayStaff (the dialog: who is paid, Pay) · bankPayStaffSend (ONE POST /events kind staff_payment) · bankPayStaffSaid (the server's words under the buttons)
 * CALLED BY public/app/cap-bank-rows.js bkbBookActions (the row action `paystaff`, run: bankPayStaff, also under "Something else…" in the answer flow via bkbFlowOwns)
 * FLOW      press ──▶ dialog (net wages or super; the line's day and amount) ──▶ POST /events {kind staff_payment, pays, amount_minor, date, paid_from, client_ref} ──▶ posted: dialog closed, the bank read again
 *           ──▶ refused (409 STAFF_PAYMENT_*): the server's words with data-cb-error-code ──▶ STAFF_PAYMENT_NEEDS_PART: "Part of what's owed?" and one button that sends the same body with part:true
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * Host globals: api · ui · tx · txf · esc · BANK_PAGE · bkbE · bkbFig · bkDate · bkshModeOf · toast · closeModal
 */
'use strict';
const PAYS_WORDS = [['net_wages', 'Net wages'], ['super', 'Super']];
const PART_CODE = 'STAFF_PAYMENT_NEEDS_PART';
/** the line's own reference as the Add sheet sends it (a second press answers the first entry), else one made from the line's key */
function bankPayStaffRef(row) {
  const item = typeof bkshItemOf === 'function' ? bkshItemOf(row) : null;
  return (item && item.ref) || 'bank:staff:' + row.key;
}
/** the body of POST /events for this line: the statement's own ledger as the account it left from; `part` only when the person said so */
function bankPayStaffBody(row, pays, part) {
  const body = typeof bkshModeOf === 'function' ? bkshModeOf({ paid_from: 'bank' }) : { paid_from: 'bank' };
  return Object.assign({ kind: 'staff_payment', pays, amount_minor: row.amount_minor, date: row.date, client_ref: bankPayStaffRef(row) }, { paid_from: body.paid_from }, part ? { part: true } : {});
}
/** the server's words under the dialog: a refusal says its code (data-cb-error-code); a part payment asks first, with its one button */
function bankPayStaffSaid(failure, row) {
  const saidBox = document.getElementById('bk_staff_say');
  if (!saidBox) return;
  const code = String((failure && failure.code) || ''), owed = failure && failure.data && failure.data.owed_minor;
  saidBox.setAttribute('data-cb-error-code', code);
  saidBox.innerHTML = bkbE(String((failure && failure.message) || tx('Could not add this payment.'))) +
    (code === PART_CODE
      ? '<p>' + bkbE(tx("Part of what's owed?")) + (owed != null ? ' ' + bkbE(tx('Owed') + ': ' + bkbFig(owed)) : '') + '</p>' +
        '<button data-cbsid="BKS014-B88" type="button" class="pri" data-testid="bank-paystaff-part" onclick="bankPayStaffSend(\'' + escJs(row.id) + '\', true)">' + bkbE(tx('Yes, this is a part payment')) + '</button>'
      : '');
}
/** one POST /events; posted → the dialog closes and the bank is read again, refused → the server's words */
async function bankPayStaffSend(id, part) {
  const row = BANK_PAGE.rows.filter((one) => one.id === id)[0],
    pays = (document.getElementById('bk_staff_pays') || {}).value;
  if (!row || !pays) return;
  try {
    await api('booksEventPost', { body: bankPayStaffBody(row, pays, part) });
  } catch (failure) {
    return bankPayStaffSaid(failure, row);
  }
  closeModal();
  toast(tx('Payment added to your books.'));
  if (typeof BK !== 'undefined' && BK.onEntrySaved) BK.onEntrySaved();
}
/** the dialog: who is paid, the line's day and amount, one Pay button */
function bankPayStaff(row) {
  const options = PAYS_WORDS.map((one) => '<option value="' + one[0] + '">' + bkbE(tx(one[1])) + '</option>').join('');
  ui.dialog({
    mount: 'BKS014-U07', pop: 'POP092',
    titleText: tx('Pay staff (wages / super)'),
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: '<div class="pe-note">' + bkbE(bkDate(row.date) + ' · ' + tx('Out') + ' ' + bkbFig(row.amount_minor)) + '</div>' +
      '<label for="bk_staff_pays">' + bkbE(tx('What is being paid?')) + '</label>' +
      '<select data-cbsid="BKS014-S04" class="inp" id="bk_staff_pays" data-testid="bank-paystaff-pays">' + options + '</select>' +
      '<div class="pe-note" id="bk_staff_say" role="alert" data-testid="bank-paystaff-say"></div>',
    footerHtml: '<button data-cbsid="BKS014-B89" type="button" onclick="closeModal()">' + bkbE(tx('Cancel')) + '</button>' +
      '<button data-cbsid="BKS014-B87" type="button" class="pri" data-testid="bank-paystaff-go" onclick="bankPayStaffSend(\'' + escJs(row.id) + '\', false)">' + bkbE(tx('Pay')) + '</button>'
  });
}
