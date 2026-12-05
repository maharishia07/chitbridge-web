/* app/cap-period-print.js — the PRINTED RETURN capability: Print beside Copy figures on the Returns tab (SPEC-DOC-GALLERY 8.1 gap 5), and the basis line the screen and the print both show. Split out of cap-period.js (its size baseline).
 * OWNS      peReturnBasisHtml (the "Basis: cash / accrual" line, ONE helper for the screen and the print) · peReturnPrintHtml (the return on paper) · peReturnPrint (the browser's print sheet)
 * CALLED BY public/accounts.html (script tag, same late group as cap-period.js); cap-period.js peReturnPaint calls peReturnBasisHtml and the Print button calls peReturnPrint at run time; its functions are global
 * FLOW      Print button (pr-print) → peReturnPrint → peReturnPrintHtml(PE_RET.r) → document.body class ret-printing + #pr_print_sheet (cap-period-print.css) → window.print · the screen: peReturnPaint → peReturnBasisHtml
 * CARD      15-tax-and-country-packs/gst-returns-bas-vat
 * ID        BKS019
 * OWNER     cb-accounting
 * RISK      money
 * NO MONEY HERE  every figure is read from the answer the Returns screen already holds (PE_RET.r): no sum, no new box; amounts through the one money unit (peMoney) with the answer's currency
 */
'use strict';
/** the basis the server worked the return on (answer.tax_basis: 'cash' or 'accrual'), one note line; nothing when the answer names none (an older answer, a country with one basis) */
function peReturnBasisHtml(answer) {
  if (!answer || (answer.tax_basis !== 'cash' && answer.tax_basis !== 'accrual')) return '';
  return '<div class="pe-note" data-testid="pr-tax-basis">' + esc(tx('Basis')) + ': ' + esc(tx(answer.tax_basis === 'cash' ? 'cash' : 'accrual')) + '</div>';
}
/** one printed box row: code · label (with the engine's note) · amount · tax when the return has that column */
function peReturnPrintRow(box, hasTax, currency) {
  const money = (minor) => '<td class="mono" style="text-align:right">' + (minor == null ? '—' : esc(peMoney(minor, currency))) + '</td>';
  return (
    '<tr data-testid="pr-print-box-' + esc(box.code) + '"><td class="mono"><b>' + esc(box.code) + '</b></td><td>' + esc(box.label) +
    (box.note ? ' <span class="sub">' + esc(box.note) + '</span>' : '') + '</td>' + money(box.amount_minor) + (hasTax ? money(box.tax_minor) : '') + '</tr>'
  );
}
/** PRINT: the return as the server answered it, on paper — form, authority, period, due date, basis, every box, the engine's notes and its stage words. Reads `answer` as it stands: no sum, no new box */
function peReturnPrintHtml(answer) {
  const period = answer.period || {};
  const hasTax = (answer.columns || []).indexOf('tax') >= 0 || answer.form === 'VAT201';
  const rows = (answer.boxes || []).map((box) => peReturnPrintRow(box, hasTax, answer.currency)).join('');
  return (
    '<h2 class="pr-print-title">' + esc(answer.name || answer.form) + '</h2>' +
    '<div class="pe-note">' + esc(answer.authority || '') + ' · ' + esc(period.label || period.period || '') + (period.due ? ' · ' + esc(tx('due')) + ' ' + esc(period.due) : '') + '</div>' +
    peReturnBasisHtml(answer) +
    '<table class="pr-print-table" data-testid="pr-print-boxes"><thead><tr><th>' + esc(tx('Box')) + '</th><th>' + esc(tx('Label')) + '</th><th>' + esc(tx('Amount')) + '</th>' + (hasTax ? '<th>' + esc(peTaxWord()) + '</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="pe-total" data-testid="pr-print-total"><span>' + esc(answer.net_minor < 0 ? tx('Refund due') : tx('To pay')) + '</span><span class="mono">' + esc(peMoney(Math.abs(answer.net_minor || 0), answer.currency)) + '</span></div>' +
    (answer.notes || []).map((item) => '<div class="pe-note">' + esc(item) + '</div>').join('') +
    '<div class="pe-note" data-testid="pr-print-prepared"><b>' + esc(peReturnStage(answer).word) + '</b> · ChitBridge</div>'
  );
}
/** Print: the browser's own print sheet with the return alone (the print stylesheet hides the rest, as the bank statement's does); PDF is its "Save as PDF" */
function peReturnPrint() {
  const answer = PE_RET.r;
  if (!answer || !answer.boxes) return;
  const sheet = document.createElement('div');
  sheet.id = 'pr_print_sheet';
  sheet.setAttribute('data-testid', 'pr-print-sheet');
  sheet.innerHTML = peReturnPrintHtml(answer);
  document.body.appendChild(sheet);
  document.body.classList.add('ret-printing');
  const done = () => {
    document.body.classList.remove('ret-printing');
    if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
