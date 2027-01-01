/* app/cap-period-year.js — the YEAR-CLOSE CHECKS capability: the checks of a year still open (every month locked, what else stands in the way, each with the tab that fixes it), the actions under them, the evidence of a closed year and Reopen; and the PRINTED RETURN (Print beside Copy figures, SPEC-DOC-GALLERY 8.1 gap 5) with the basis line. Split out of cap-period.js, code moved verbatim; every sentence and figure is the server's.
 * OWNS      peYearFix · peYearOutsideHtml · peYearCloseButton · peYearWhy · peYearWarnLines · peYearChecksHtml · peYearActionsHtml · peYearClosedEvidence · peYearReopenHtml · peMoreSum · peReturnNeedBand · peReturnNeedSee · peReturnSeeWaiting · peReturnNoLines · peReturnPointLedgers (ACC-290 B, the BAS "0% sales name no tax kind" band) · peReturnBasisHtml (the "Basis: cash / accrual" line, ONE helper for the screen and the print) · peReturnPrintRow · peReturnPrintTop · peReturnPrintHtml · peReturnPrint (the return on paper: no sum, no new box, every figure the answer already holds in PE_RET.r)
 * CALLED BY public/accounts.html (script tag, before cap-period.js, same late group); cap-period.js peYearStatus calls it at run time, peReturnPaint calls peReturnBasisHtml and the Print button calls peReturnPrint; its functions are global
 * FLOW      peYearStatus (cap-period.js) → peYearChecksHtml (→ peYearFix, peYearWhy, peYearWarnLines) → peYearActionsHtml (→ peYearReopenHtml) · closed: peYearClosedEvidence · Print button (pr-print) → peReturnPrint → peReturnPrintHtml(PE_RET.r) → body class ret-printing + #pr_print_sheet (accounts-page.css) → window.print
 * CARD      14-accounting/README
 * ID        BKS020
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
/** the page's fix for a failing check: where to go (the check's own sentence says what is wrong) */
function peYearFix(x) {
  const s = (x.name || '') + ' ' + (x.why || '');
  if (x.code === 'PERIOD_RETURN_OPEN' || x.name === 'return_open') return { label: txf('Open {name}', { name: peReturnName() }), tab: 'gstclose' }; /* ACC-204: the server's code first */
  if (/month|lock/i.test(s)) return { label: tx('Open Month lock'), tab: 'lock' };
  if (/suspense/i.test(s)) return { label: tx('Open the Day book'), tab: 'daybook' };
  if (/balance|trial/i.test(s)) return { label: tx('Open Trial balance'), tab: 'tb' };
  return null;
}
/** F-16: the server's year-close sentence for the owner — dates as dates (bkDate), "still open: 2026-07" as month words, the raw period keys in [brackets] dropped */
function peYearWhy(text) {
  const words = String(text == null ? '' : text)
    .replace(/\s*\[\d{4}-[A-Za-z0-9]+\]/g, '')
    .replace(/(-?\d+) minor units (debit|credit)/g, (_, minor, side) => bkMoney(Math.abs(Number(minor))) + ' ' + side) /* the engine's sentence counts in minor units */
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (iso) => bkDate(iso));
  const at = words.indexOf('still open:');
  if (at < 0) return words;
  const names = monthNames('short');
  return words.slice(0, at) + words.slice(at).replace(/\b(\d{4})-(0[1-9]|1[0-2])\b/g, (_, year, month) => names[Number(month) - 1] + ' ' + year);
}
/** the checks of a year still open: every month locked, then each thing the server says stands in the way (each with the tab that fixes it), or that nothing else does */
/** YE-F-08: the server's warnings (an auditor's open query, a bank not reconciled…) in the checks, beside the ticks — named, never a gate, so a warn line and no button */
function peYearWarnLines(list) {
  return (list || []).map((w, index) => '<div class="pe-check warn" data-testid="py-warn-' + index + '"><span>⚠</span><span>' + esc(peYearWhy(w.why)) + '</span></div>').join('');
}
/** The year-end checklist HTML from the months and their refs. */
function peYearChecksHtml(year, months, refs) {
  const open = months.filter((item) => item.status === 'open').length;
  let html = '';
  const notLocked = open + Math.max(0, 12 - months.length);
  html +=
    '<div class="pe-check ' +
    (notLocked ? 'bad' : 'ok') +
    '" data-testid="py-months"><span>' +
    (notLocked ? '✗' : '✓') +
    '</span><span>' +
    esc(notLocked ? txf('{n} of 12 months are not locked yet', { n: notLocked }) : tx('Every month is locked')) +
    '</span>' +
    (notLocked
      ? '<button data-cbsid="BKS016-B07" type="button" class="pe-fix" data-testid="py-fix-months" onclick="show(\'lock\')">' + esc(tx('Open Month lock')) + '</button>'
      : '') +
    '</div>';
  html += refs
    .filter((x) => !(notLocked && x.name === 'months_open')) /* the months line above already says it, once (FABLE-1130C-23) */
    .map((x, index) => {
      const remedy = peYearFix(x);
      return (
        '<div class="pe-check bad" data-testid="py-check-' +
        index +
        '"><span>✗</span><span>' +
        esc(peYearWhy(x.why)) +
        '</span>' +
        (remedy ? '<button data-cbsid="BKS016-B08" type="button" class="pe-fix" data-testid="py-fix-' + index + '" data-tab="' + esc(remedy.tab) + '" onclick="show(this.dataset.tab)">' + esc(remedy.label) + '</button>' : '') +
        '</div>'
      );
    })
    .join('');
  html += peYearWarnLines(year && year.warnings);
  if (!refs.length) html += '<div class="pe-check ok" data-testid="py-rest"><span>✓</span><span>' + esc(tx('Nothing else stands in the way')) + '</span></div>';
  return html;
}
/** MOVEIN-PAST-YEAR-2: a year handled in the earlier system: the server's ONE sentence, no month/bank/refusal list */
const peYearOutsideWords = (yearState) => String((yearState && yearState.handled_outside) || '');
function peYearOutsideHtml(yearState) {
  return '<div class="pe-note" data-testid="py-outside">' + esc(peYearOutsideWords(yearState)) + '</div>';
}
/** the Close the year button: greyed unless the server says can_close, titled with the handled-outside sentence when that is why */
function peYearCloseButton(yearState) {
  const outside = peYearOutsideWords(yearState);
  return (
    '<div class="supacts">' +
    '<button data-cbsid="BKS016-B09" type="button" class="supact-pri" data-testid="py-close"' +
    (yearState.can_close ? '' : ' disabled') + (outside ? ' title="' + esc(outside) + '"' : '') +
    ' onclick="peYearClose(this)">' +
    esc(tx(yearState.reclosing ? 'Close the year again' : 'Close the year')) + /* ACC-380: reopened, the server says reclosing */
    '</button></div>'
  );
}
/** under the checks: the lodged tick (owner, when the server allows closing once lodged), Close the year (owner), or why a non-owner cannot */
function peYearActionsHtml(yearState) { /* unsaved-exempt: its only field is the "returns lodged outside" tick, read when Close year is pressed and asked again in that confirm; a tick alone is a choice, not typed work */
  let html = '';
  const isOwner = peOwner(); /* asked once: the one owner test (bkIsOwner) */
  if (!yearState.closed && isOwner && yearState.can_close_if_lodged) html += peYearLodgedTick();
  if (!yearState.closed && isOwner) html += peYearCloseButton(yearState);
  html += peYearReopenHtml(yearState);
  if (!yearState.closed && !isOwner) html += peNote('pe-readonly', 'Only the owner can close the year');
  return html;
}
/** YE-F-06: what the closed year shows as evidence — when and by whom, the returns declared lodged outside ChitBridge, the profit carried (the server's closed_with; a line it did not send is not drawn) */
function peYearClosedEvidence(st) {
  const w = st.closed_with;
  if (!w) return '';
  const lines = [];
  const closedDay = w.at ? (typeof CBShopTime !== 'undefined' ? CBShopTime.today(w.at) : String(w.at).slice(0, 10) /* utc-ok: the shop clock is not loaded */) : ''; /* the shop's day of the close, not the UTC day of its stamp */
  if (w.at) lines.push(w.by_name ? txf('Closed on {day} by {name}', { day: bkDate(closedDay), name: w.by_name }) : txf('Closed on {day}', { day: bkDate(closedDay) }));
  if (w.how === 'declared_lodged') lines.push(tx('Returns lodged outside ChitBridge, as you said'));
  if (w.profit_minor != null) lines.push(txf('Profit carried forward: {money}', { money: peMoney(w.profit_minor, w.currency) }));
  return lines.map((line, index) => '<div class="pe-note" data-testid="py-closed-' + index + '">' + esc(line) + '</div>').join('');
}
/** Reopen year: offered to the owner, and only on the newest closed year (from the periods list the screen holds); '' otherwise */
function peYearReopenHtml(yearState) {
  if (!yearState.closed || !peOwner()) return '';
  const newest = typeof bkLastClosedYear === 'function' ? bkLastClosedYear() : '', thisYear = yearState.fiscal_year || peVal('py_fy');
  if (newest && newest !== thisYear) return '';
  return (
    '<div class="supacts"><button data-cbsid="BKS016-B12" type="button" data-testid="py-reopen" onclick="peYearReopen(this)" title="' + esc(tx('Only the latest closed year can be reopened, with a reason; it is logged.')) + '">🔓 ' + esc(tx('Reopen year')) + '</button></div>'
  );
}
/** ACC-290 (B): the api's `needs_answer` — 0% sales that name no GST kind. The page claims no place for the amount (ACC-662): `why` is the pack's own words. Shown as the same warning band as the claim band, with the server's count, total and question; "Answer in the catalogue" opens the catalogue, where the kind is set. Nothing is added up here. */
function peReturnNeedBand(taxReturn) {
  const need = taxReturn.needs_answer;
  if (!need || !(need.count > 0)) return '';
  const words = [txf(need.count === 1 ? '1 sale at 0% names no tax kind: {amount}.' : '{n} sales at 0% name no tax kind: {amount}.', { n: String(need.count), amount: peMoney(need.total_minor, need.currency || taxReturn.currency) }), need.why, need.ask].filter(Boolean).join(' ');
  return (
    '<div class="ev-warnbox" role="status" data-testid="pr-need-kind">' +
    esc(words) +
    ' <button data-cbsid="BKS016-B14" type="button" class="optchip" data-testid="pr-need-kind-see" onclick="peReturnNeedSee()">' +
    esc(tx('Answer in the catalogue')) +
    '</button></div>'
  );
}
/** "Answer in the catalogue": the 0% kind is set on the tax rate or product there */
function peReturnNeedSee() {
  if (typeof show === 'function') show('catalogue');
}
/** net-gross #5: what "and n more" adds up to, the server's own figures (accounts_more_amount_minor, accounts_more_tax_minor), so the shown lines + this = the box; '' when the server sent none */
function peMoreSum(b, currency, taxColumns) {
  const amount = b.accounts_more_amount_minor,
    tax = b.accounts_more_tax_minor,
    said = (taxColumns ? [amount, tax] : [amount != null ? amount : tax]).filter((minor) => minor != null).map((minor) => peMoney(minor, currency));
  return said.length ? ' <span data-testid="pr-more-sum-' + esc(b.code) + '">' + esc(said.join(' · ')) + '</span>' : '';
}
/** the basis the server worked the return on (answer.tax_basis: 'cash' or 'accrual'), one note line; nothing when the answer names none (an older answer) */
function peReturnBasisHtml(answer) {
  if (!answer || (answer.tax_basis !== 'cash' && answer.tax_basis !== 'accrual')) return '';
  const cashWords = answer.tax_basis === 'cash' ? ' · ' + esc(tx("Box figures are paid-only on the cash basis; the ledger link shows every entry.")) : ''; /* the server's basis decides; no figure is read here */
  return '<div class="pe-note" data-testid="pr-tax-basis">' + esc(tx('Basis')) + ': ' + esc(tx(answer.tax_basis === 'cash' ? 'cash' : 'accrual')) + cashWords + '</div>';
}
/** one printed box row: code · label (with the engine's note) · amount · tax when the return has that column */
function peReturnPrintRow(box, hasTax, currency) {
  const amountCell = (minor) => '<td class="mono" style="text-align:right">' + (minor == null ? '—' : esc(peMoney(minor, currency))) + '</td>';
  return (
    '<tr data-testid="pr-print-box-' + esc(box.code) + '"><td class="mono"><b>' + esc(box.code) + '</b></td><td>' + esc(box.label) +
    (box.note ? ' <span class="sub">' + esc(box.note) + '</span>' : '') + '</td>' + amountCell(box.amount_minor) + (hasTax ? amountCell(box.tax_minor) : '') + '</tr>'
  );
}
/** the business and its tax number over a printed return, from the statements' own print head (books-print.js) */
function peReturnWhoHtml() {
  const owner = typeof CBBooksPrint !== 'undefined' ? CBBooksPrint.whose() : null;
  if (!owner || !owner.name) return '';
  return '<div class="pr-print-who" data-testid="pr-print-who"><b>' + esc(owner.name) + '</b>' + (owner.facts ? '<div class="pe-note">' + esc(owner.facts) + '</div>' : '') + '</div>';
}
/** the top of the printed return: the form's name, the authority, the period and its due date, then the basis */
function peReturnPrintTop(answer) {
  const period = answer.period || {};
  const due = period.due ? ' · ' + esc(tx('due')) + ' ' + esc(bkDate(period.due)) : '';
  return (
    peReturnWhoHtml() +
    '<h2 class="pr-print-title">' + esc(answer.name || answer.form) + '</h2>' +
    '<div class="pe-note">' + esc(answer.authority || '') + ' · ' + esc(period.label || period.period || '') + due + '</div>' +
    peReturnBasisHtml(answer)
  );
}
/** the headline's own amount and parts (C01) as the table's last row, so the figure stands in the Amount column */
function peReturnSumRow(answer, hasTax) {
  const total = peReturnToPay(answer, true);
  return (
    '<tbody><tr class="pr-print-sum" data-testid="pr-print-total"><td></td><td><b>' + esc(total.label) + '</b> ' + peToPayPartsHTML(answer, true) + '</td><td class="mono"><b>' +
    esc(peMoney(total.minor, answer.currency)) + '</b></td>' + (hasTax ? '<td></td>' : '') + '</tr></tbody>'
  );
}
/** PRINT: the return as the server answered it, on paper — the top, every box (code · label · amount · tax when the return has that column), the total, the engine's notes and its stage words. Reads `answer` as it stands: no sum, no new box */
function peReturnPrintHtml(answer) {
  const hasTax = (answer.columns || []).indexOf('tax') >= 0 || answer.form === 'VAT201';
  const rows = (answer.boxes || []).map((box) => peReturnPrintRow(box, hasTax, answer.currency)).join('');
  const head = '<th>' + esc(tx('Box')) + '</th><th>' + esc(tx('Label')) + '</th><th>' + esc(tx('Amount')) + '</th>' + (hasTax ? '<th>' + esc(peTaxWord()) + '</th>' : '');
  return (
    peReturnPrintTop(answer) +
    '<table class="pr-print-table" data-testid="pr-print-boxes"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody>' + peReturnSumRow(answer, hasTax) + '</table>' +
    (answer.notes || []).map((item) => '<div class="pe-note">' + esc(item) + '</div>').join('') +
    '<div class="pe-note" data-testid="pr-print-prepared"><b>' + esc(typeof peBasSays === 'function' ? peBasSays(answer) : peReturnStage(answer).word) + '</b> · ChitBridge</div>'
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
/** BKS019 N3: the Day book narrowed to Evidence = No tax invoice, from the earliest period a waiting purchase was booked in (the server's own `original_period` per item, found in the return's period table) to today: the waiting purchases are among those rows, nothing is counted here */
function peReturnSeeWaiting() {
  const answer = PE_RET.r, books = globalThis.BK; /* the Books state (cap-books.js), read off the window: this file declares none */
  if (!answer || !books) return;
  const starts = ((answer.credit_waiting && answer.credit_waiting.items) || []).map((item) => ((answer.periods || []).find((period) => period.period === item.original_period) || {}).start).filter(Boolean).sort();
  const fy = bkDbPeriod('fy');
  books.dbp = starts.length && starts[0] < fy.from ? bkDbPeriod('custom', { from: starts[0], to: fy.to }) : fy;
  books.dvPreset = { filt: { evidence: 'flag' } }; books.dvClaim = null; books.dvForm = answer.short || answer.form || '';
  if (typeof show === 'function') show('daybook');
}
if (typeof EP !== 'undefined') Object.assign(EP, { booksTaxInvoiceConfirm: { m: 'POST', p: '/api/books/tax-invoice/confirm', ok: 'y' } }); /* FW5-02: the owner (or the shop's accountant) says they hold the tax invoice of waiting purchases */
/** FW5-02: the tax word of the return's own pack (GST), the shared page word; the page's neutral 'tax' when the pack names none */
/** the confirm press is offered only while the server listed waiting purchases; the api decides who may say it, in words */
const peWaitingConfirmable = () => !!(PE_RET.r && PE_RET.r.credit_waiting && (PE_RET.r.credit_waiting.items || []).length);
/** FW5-02: the one confirm press under the waiting band (own register code BKS016-B17); '' when nothing is listed */
const peWaitingConfirmButton = () => (peWaitingConfirmable() ? '<button data-cbsid="BKS016-B17" type="button" class="optchip" data-testid="pr-credit-waiting-confirm" onclick="peReturnConfirmWaiting()">' + esc(tx('I hold these tax invoices: confirm all')) + '</button> ' : '');
/** FW5-02: "I hold these tax invoices": the entries the server listed as waiting (credit_waiting.items, each by its entry_id) are confirmed through the ONE confirm door; the api marks only those still flagged and the credit claims in the return that is still open. Then the return is read again. */
async function peReturnConfirmWaiting() {
  const waiting = PE_RET.r && PE_RET.r.credit_waiting;
  if (!waiting || !(waiting.items || []).length) return;
  try {
    const done = await api('booksTaxInvoiceConfirm', { body: { entry_ids: waiting.items.map((item) => item.entry_id) } });
    if (done && done.said && typeof toast === 'function') toast(done.said);
    const reread = await peReturnLoad();
    if (reread) peReturnPaint(reread);
  } catch (failure) {
    peBad('pr_out', failure, tx('Could not be confirmed'));
  }
}
/** FW3-03: the server's one-line note on how a box was read (W1: "from the pay runs entered in this period; check it against your payroll tool"), said once at the top of the box's opened panel; '' when the box has none */
/** FW3-03: the pay-run boxes (W1, W2) carry a 14-word how-it-was-read note that must not run on after the label; every other box's short basis (G11 "GST-exclusive ...") stays beside it */
function peNoteIsLong(boxRow) {
  return /^W\d/.test(String(boxRow.code)) && !!boxRow.note;
}
function peBoxNoteHtml(boxRow) {
  return peNoteIsLong(boxRow) ? '<div class="pe-note" data-testid="pr-box-note-' + esc(boxRow.code) + '">' + esc(boxRow.note) + '</div>' : '';
}
/** BKS019 N4: a box with no lines opens to ONE plain sentence, never to empty titles; '' when the box has lines (the table is drawn) */
function peReturnNoLines(boxRow) {
  if ((boxRow.accounts || []).length || boxRow.accounts_more_n) return '';
  const said = boxRow.accounts_n === null ? tx('The ledgers behind this box could not be listed. The amount in the box is not changed by this.') : tx('No ledger adds to this box in this period.');
  return '<div class="pe-note" data-testid="pr-ledgers-none-' + esc(boxRow.code) + '">' + esc(said) + '</div>';
}
/** the Ledgers page is pointed at the return's period and the one ledger a figure opens (null = the whole list); its Back says Back to the BAS */
function peReturnPointLedgers(returnAnswer, period, code) {
  const books = globalThis.BK;
  books.backTo = { tab: 'gstclose', label: returnAnswer.short || returnAnswer.form, code: code == null ? null : String(code) }; /* ACC-357: the Ledgers head says Back to the BAS, and Back returns here */
  books.lgp = { preset: 'custom', from: period.start, to: period.end };
  if (code == null) return;
  books.lgAcc = String(code);
  if (!books.lt) return;
  books.lt.sel = null;
  books.lt.last = { code: String(code), party: null };
  if (typeof bkLtPrefsSave === 'function') bkLtPrefsSave();
}
