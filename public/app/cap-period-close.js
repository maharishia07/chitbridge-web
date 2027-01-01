/* app/cap-period-close.js — the RETURN's close, the two sentences the server decides: earlier open periods that close first (BAS-CLOSE-SWEEP-1) and a closed month that says what was paid (BAS-CLOSED-STATE-1).
 * OWNS      peGstAfterClose · peGstSweepAsk · peGstCloseFailed · peReturnFromRail · peReturnWhyOf · peRailWords · peGstPaintSweep · peGstSweepConfirm · peReturnClosedCard · peLinksWaitingHTML · peFoldedNotes · peBelowList · peNotesToggled
 * CALLED BY public/accounts.html (script tag, before cap-period.js, same late group); cap-period.js peGstCloseReturn and peReturnCloseSection call them at run time
 * FLOW      POST /gst/close refuses 409 BOOKS_CLOSE_ORDER | BOOKS_CLOSE_CHANGED { periods: [{ label, amount_minor }] } (an older server answered 200 { needs_confirm, periods }, still read) ──▶ peGstSweepAsk ──▶ peGstPaintSweep (the list, one button) ──▶ peGstSweepConfirm { sweep: true, through } ; GET /returns closed_state { paid_minor, paid_on, still_to_pay_minor } ──▶ peReturnClosedCard
 * CARD      14-accounting/README
 * ID        BKS016
 * OWNER     cb-accounting
 * RISK      money
 * Nothing is worked out here: every figure is the server's (the amounts come from the close's own figures). Room is left for a "Lodged on …" line (Release B).
 */
'use strict';
/** after POST /gst/close: a list of earlier open periods to confirm, or the finished close painted (the caller keeps its own try/catch) */
function peGstAfterClose(answer, period, picks) {
  if (answer.needs_confirm) { peGstPaintSweep(answer, period, picks); return; }
  periodState.gst = Object.assign({ period: period.period, picks }, answer);
  peGstPaintClose(answer, 'pr_close_res', 'pr_close_out');
}
/** the close refused with a list to confirm (409 BOOKS_CLOSE_ORDER, or BOOKS_CLOSE_CHANGED when the figures moved): paint the list and say true; any other failure is not ours (false) */
function peGstSweepAsk(failure, period, picks) {
  const body = failure && failure.status === 409 && failure.data;
  if (!body || (body.code !== 'BOOKS_CLOSE_ORDER' && body.code !== 'BOOKS_CLOSE_CHANGED') || !Array.isArray(body.periods)) return false;
  peGstPaintSweep(body, period, picks);
  return true;
}
/** a refused close: on the return card the list to confirm when the server asks for one, else (and on the year-and-period card, slots pg_out / pg_res) the refusal's sentence in the slot and an empty result */
function peGstCloseFailed(failure, period, picks, outId, resId) {
  if (!outId && peGstSweepAsk(failure, period, picks)) return;
  peBad(outId || 'pr_close_out', failure);
  peEl(resId || 'pr_close_res').innerHTML = '';
}
/** the pack's own word that this shop's return is read from the rail, not from the ledgers (India: pack.tax.registrationForm.railReturn, the ONE reader packRegForm); GET /returns is then not asked */
const PE_RAIL_WHY = "Your return is made from your bills, not from these books. Close and pay the month's {tax} here."; /* the shop's tax word is the pack's (packWord), never a law named here */
function peReturnFromRail() {
  const country = String((typeof CBAvatar !== 'undefined' && CBAvatar.booksCountry && CBAvatar.booksCountry()) || '').toUpperCase(); /* the BOOKS' country (CBAvatar.booksCountry), never the viewer's /me: a firm seat's /me is the firm (BAS-FIRM-SEAT-1); '' = unknown, the server decides */
  return !!country && packRegForm(country).railReturn === true;
}
/** the sentence the GST page shows above its close when GET /returns answered a shop whose return is not read from the ledgers (200 { form: null, code: RETURN_FROM_RAIL, why }) */
function peReturnWhyOf(reply) {
  return reply && reply.code === 'RETURN_FROM_RAIL' && reply.why ? reply.why : '';
}
/** G1: the sentence above the GST close for a shop whose return is read from the rail: a shop that said "not registered" has no return, so it gets the no-return words (CBTaxReg, as cap-finance-returns does); registered or unknown keeps `said` */
async function peRailWords(said) {
  const tax = packWord('taxName') || tx('tax');
  if (CBTaxReg.showsTaxWords(await CBTaxReg.read())) return said.replace('{tax}', tax);
  return txf('This shop is not registered for {tax}, so there is no return to lodge.', { tax });
}
/** BAS-CLOSE-SWEEP-1: the earlier open periods, oldest first, each with its own amount (the server's, from the close's own figures), and one button to close them all */
function peGstPaintSweep(answer, period, picks) {
  const rows = (answer.periods || []).map((item) => ['<li>', esc(item.label), ' · ', esc(peMoney(item.amount_minor, PE_RET.r && PE_RET.r.currency)), '</li>'].join('')).join('');
  const changed = answer.code === 'BOOKS_CLOSE_CHANGED' ? '<div class="pe-note" data-testid="pr-sweep-changed">' + esc(answer.words || answer.detail || answer.message || '') + '</div>' : ''; /* the server's own words: what moved since the list was shown */
  peEl('pr_close_out').innerHTML = changed + '<div class="pe-note" data-testid="pr-sweep">' + esc(tx('Earlier periods are still open. They close first, oldest first.')) + '</div><ul>' + rows + '</ul>' + peBtn('pr-sweep-confirm', 'Close them all', 'peGstSweepConfirm(this)');
  periodState.sweep = { period: period.period, picks, previewed: (answer.periods || []).map((item) => ({ period: item.period, amount_minor: item.amount_minor })) }; /* the figures THIS list showed: the server closes only at these */
}
async function peGstSweepConfirm(btn) {
  const s = periodState.sweep || {};
  await bkOnce('pe-gst-sweep', btn, async () => {
    try {
      const answer = (await api('perGstClose', { body: Object.assign({ period: s.period, sweep: true, through: s.period, previewed: s.previewed, client_ref: 'gstclose-' + s.period }, s.picks) })) || {};
      peGstAfterClose(answer, { period: s.period }, s.picks);
    } catch (e) { if (!peGstSweepAsk(e, { period: s.period }, s.picks)) peBad('pr_close_out', e); } /* a changed figure comes back as a 409 with the new list to confirm */
  });
}
/** BAS-CLOSED-STATE-1: a period closed (and paid) reads "Paid A$… on …" with no Close button; the figures above are the ones it was closed with. The numbers come from the server's closed_state, never worked out here */
function peReturnClosedCard(r) {
  const c = r.closed_state, label = r.period && r.period.label ? r.period.label : '';
  const paid = c.paid_minor > 0 ? txf('Paid {amount} on {day}', { amount: peMoney(c.paid_minor, r.currency), day: bkDate(c.paid_on) }) : tx(c.paid_minor === 0 ? 'Closed. Nothing is paid yet' : 'Closed. What was paid could not be read.'); /* sum-ok: a presence test for the sentence; null = the server could not read the payments, never 'nothing paid' */
  const stillMinor = typeof c.still_total_minor === 'number' ? c.still_total_minor : c.still_to_pay_minor; /* basowed-1224: a BAS closed and not paid still owes its PAYG withheld beside its GST (the server's still_total_minor); a return with one figure keeps still_to_pay_minor */
  const saidAbove = c.still_total_minor > 0 && !(c.paid_minor > 0); /* the headline already reads 'Still to pay' with this amount: nothing paid = not said a second time */ /* sum-ok: a presence test for the sentence, no figure is worked out */
  const left = stillMinor > 0 && !saidAbove ? txf('{amount} still to pay', { amount: peMoney(stillMinor, r.currency) }) : ''; /* room for 'Lodged on …' (Release B) as one more line in `lines` */ /* sum-ok: a presence test for the sentence */
  const inAll = c.still_all_periods_minor > 0 ? txf('{amount} still to pay for all periods', { amount: peMoney(c.still_all_periods_minor, r.currency) }) : ''; /* ACC-626: sent only when other periods are owed too; the server's own total */ /* sum-ok: a presence test for the sentence */
  return '<div class="pe-card" data-testid="pr-closed"><div class="pe-sub">' + esc(label) + '</div><div class="pe-note" data-testid="pr-closed-state">' + esc([paid, left, inAll].filter(Boolean).join(' · ')) + '</div>' +
    peClosedSinceHTML(r) + (c.close_again ? peCloseAgainHTML() : '') + '</div>';
}
/** ACC-667 and ACC-666: what was posted after the close (the boxes above are live, the figure to pay is the close's own) and how much of that figure is the period before. Server figures only */
function peClosedSinceHTML(r) {
  const c = r.closed_state, changed = c.changed_since, earlier = c.earlier_unpaid, lines = [];
  if (changed) {
    const moved = changed.tax_moved_minor, amount = peMoney(Math.abs(moved), r.currency); /* sum-ok: the dropped sign of the server's own figure; the word says which way */
    lines.push(['pr-changed-since', moved > 0 ? txf('Changed since you closed it: {amount} more {tax}', { amount, tax: peTaxWord() }) : moved < 0 ? txf('Changed since you closed it: {amount} less {tax}', { amount, tax: peTaxWord() }) : tx('Entries were added since you closed it.')]); /* sum-ok: sign tests for the sentence */
  }
  if (earlier) lines.push(['pr-earlier-unpaid', txf('Of the amount to pay, {amount} is still unpaid from {period} or before', { amount: peMoney(earlier.minor, r.currency), period: earlier.to_label })]);
  return lines.map((line) => '<div class="pe-note" data-testid="' + line[0] + '">' + esc(line[1]) + '</div>').join('');
}
/** ACC-656: a month of this closed period is open as an amendment: the same Close, said as Close again */
function peCloseAgainHTML() {
  return '<div class="supacts">' + peBtn('pr-close', tx('Close again'), 'peGstCloseReturn(this)', undefined, 'POST /gst/close', false) + '</div><div id="pr_close_out" class="pe-slot"></div><div id="pr_close_res"></div>';
}
/**
 * C01 (rehearse-1224, the coordinator's decision): what a return's headline says is to pay. A BAS owes its GST AND the PAYG withheld (the server's total_payable_minor), so the headline is that total with its parts named;
 * a period closed in the books says what is STILL to pay (closed_state.still_total_minor: a close is not a payment); a return with one figure keeps its own net (a refund below zero). Server figures only: nothing is
 * added here, and box 9 stays 1A − 1B. → { label, minor, parts: [{ word, minor }], refund? }; formOnly (Copy, Print) = always the return's own amount
 */
function peReturnToPay(r, formOnly) {
  const closed = r.closed_state || {};
  if (!formOnly && closed.still_total_minor > 0) return { label: tx('Still to pay'), minor: closed.still_total_minor, parts: peToPayParts(closed.still_to_pay_minor, closed.still_payg_minor) }; /* sum-ok: a presence test: a period closed AND paid (0) shows the return's own amount again, with 'Paid … on …' on its card; formOnly = Copy and Print, which always carry the return's own amount */
  const refund = r.net_minor < 0 ? { word: txf('{tax} refund due', { tax: peTaxWord() }), minor: Math.abs(r.net_minor) } : null; /* sum-ok: the sign test and the dropped sign of the server's own net_minor (a refund is said beside the total, never taken off it) */
  if (typeof r.total_payable_minor === 'number' && (r.total_payable_minor > 0 || !refund)) return { label: tx('To pay'), minor: r.total_payable_minor, parts: peToPayParts(r.payable_minor, r.payg_payable_minor), refund: refund }; /* sum-ok: a presence test (nothing to pay and a refund = the refund headline below, as before) */
  return { label: r.net_minor < 0 ? tx('Refund due') : tx('To pay'), minor: Math.abs(r.net_minor || 0), parts: [] }; /* sum-ok: as before C01, the return's own net with its sign dropped */
}
/** the two parts of a BAS amount, each the server's own figure: the tax (the pack's word) and the PAYG withheld */
function peToPayParts(taxMinor, withheldMinor) {
  return [{ word: peTaxWord(), minor: taxMinor }, { word: tx('PAYG withheld'), minor: withheldMinor }].filter((part) => typeof part.minor === 'number');
}
/** the parts in words: "GST A$616.00 + PAYG withheld A$1,000.00", a GST refund said after them ('' for a return with one figure) */
function peToPayWords(r, money, formOnly) {
  const toPay = peReturnToPay(r, formOnly),
    refund = toPay.refund ? [toPay.refund.word + ' ' + money(toPay.refund.minor, r.currency)] : [];
  return [toPay.parts.map((part) => part.word + ' ' + money(part.minor, r.currency)).join(' + ')].concat(refund).filter(Boolean).join(' · ');
}
/** the headline's parts under the amount ('' when there are none) */
function peToPayPartsHTML(r, formOnly) {
  const words = peToPayWords(r, peMoney, formOnly);
  return words ? '<span class="pe-note" data-testid="pr-total-parts" style="margin-left:10px">' + esc(words) + '</span>' : '';
}
/** the Copy lines of the amount to pay: the headline, then one line per part */
function peToPayCopyLines(r) {
  const toPay = peReturnToPay(r, true);
  const rows = toPay.parts.concat(toPay.refund ? [toPay.refund] : []); /* a GST refund beside PAYG is said, never taken off the total */
  return [toPay.label + '\t' + bkMinorText(toPay.minor, r.currency)].concat(rows.map((part) => part.word + '\t' + bkMinorText(part.minor, r.currency)));
}
/** booksfix2-1224: the period asked for is not one of this business's (the server refused it, 422 RETURN_PERIOD_UNKNOWN) and the return was read once more without it: said ABOVE the fold in the server's own sentence, with the period now shown, never a silent switch; '' otherwise */
function peAskedHTML(r) {
  if (!r.asked_refused) return '';
  const label = r.period && (r.period.label || r.period.period);
  return '<div class="pe-card" role="status" data-testid="pr-asked-refused" data-cb-error-code="' + esc(r.asked_code || '') + '"><b>' + esc(r.asked_refused) + '</b>' + (label ? ' ' + esc(txf('This is {period}.', { period: label })) : '') + '</div>';
}
/** PLAN-ONCE-WEB-1: while the last move-in file has not come the return says so ABOVE the fold, in the server's own first note, with the way to the last file (money: the sales read as unpaid). '' when nothing waits */
function peLinksWaitingHTML(r) {
  if (!r.links_waiting || !(r.notes || []).length) return '';
  return '<div class="pe-card" role="status" data-testid="pr-links-waiting"><b>' + esc(r.notes[0]) + '</b> <a href="#movein" data-testid="pr-links-add">' + esc(tx('Add the last file')) + '</a></div>';
}
/** the notes that stay in the fold: all of them, less the waiting sentence when it was said above */
function peFoldedNotes(r) {
  return r.links_waiting ? (r.notes || []).slice(1) : r.notes || [];
}
/** what stands under the return's list (the notes, the Close card), measured off the page: the list takes what is left */
const peBelowList = (list) => {
  const host = list.closest('#pr_host'); /* the box's own bottom, never a child's: the Close card is sticky and stands at the window's edge, not where it belongs */
  return host ? Math.ceil(host.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom) + 8 : 8;
};
/** the notes opened or folded: the list is fitted again */
const peNotesToggled = () => { if (PE_RET.api) PE_RET.api.refresh(); };
/** is the new head on for this answer: the Australian return, and the 'bas' part of the one switch (books-form.js; a page without it = off) */
const peBasHeadOn = (r) => !!r && typeof r.total_payable_minor === 'number' && typeof bookForm === 'function' && bookForm('bas'); /* only the return that answers its own total to pay has this head, the fact peReturnToPay reads: no other return sends it */
/** ACC-571: with PAYG withheld, row 9 (the GST alone) reads as the amount to pay, so with the head on it is left out of a copy of the drawn answer (the list, Copy, Print, CSV and JSON read it). The headline keeps the server's total */
const peReturnShown = (r) => (peBasHeadOn(r) && r.payg_payable_minor > 0 ? Object.assign({}, r, { boxes: (r.boxes || []).filter((box) => String(box.code) !== '9') }) : r); /* sum-ok: a presence test for PAYG withheld, no figure is worked out */
/** the page title of the return; with the head on, the one sentence every period shares stands beside it, on its line (the card says only what differs). textContent first: the next page's own title clears it */
function peBasTitlePaint(node, r, word) {
  node.textContent = word;
  if (!peBasHeadOn(r)) return;
  const say = (cls, words) => Object.assign(document.createElement('span'), { className: 'pe-beside ' + cls, textContent: txf(words, { who: r.authority, portal: r.portal }) });
  node.append(say('pe-beside-long', 'Prepared here, lodged in the {who} portal ({portal})'), say('pe-beside-short', 'Prepared here, lodged in the {who} portal'));
}
/** the period the head's mark speaks of: every period that has something of its own to say (a due day, or that it is outside these books); none with the head off */
function peBasChipPeriod(r) {
  const period = peBasHeadOn(r) && r.period;
  return period && (period.due || period.handled_outside || period.before_books) ? period : null;
}
/** the mark's words, from the server's period and stage: what is particular to this period and nothing else; a running one keeps "So far" (its amount is not final) and its due day */
function peBasMarkWords(r, period) {
  if (period.handled_outside) return peOutsideLabel();
  if (period.before_books) return tx('Before your books');
  const stage = peReturnStage(r), due = period.due ? bkDate(period.due) : '';
  if (peBasPartTo(r)) return txf('{stage} · due {day}', { stage: stage.word, day: due });
  if (!stage.lodge) return stage.word; /* declared lodged: the server's own word */
  if (period.state === 'year_closed') return txf('Due {day}, closed with the year', { day: due });
  if (peBasClosed(r)) return txf('Due {day}, closed here', { day: due });
  return period.ended === false ? txf('Due {day}, not ended', { day: due }) : txf('Due {day}, not closed here', { day: due });
}
/** the day a running period's figures reach, '' for one that is not running: the server's stage, else (head on) the period's own part_to, for an api whose GET /returns sends no `stage` (before api #2144) */
const peBasPartTo = (r) => (r.stage && r.stage.code === 'part' && r.stage.to) || (peBasHeadOn(r) && r.period && r.period.ended === false && r.period.part_to) || '';
const peBasClosed = (r) => !!((r.closed_state && r.closed_state.closed) || r.period.closed);
/** what this period is called wherever it is written down (print, copy, file): the card's mark with the head on, else the return's stage word */
const peBasSays = (r) => { const period = peBasChipPeriod(r); return period ? peBasMarkWords(r, period) : peReturnStage(r).word; };
/** the one mark beside the amount; amber only when the due day has passed and it is not closed here */
function peBasDueChipHTML(r) {
  const period = peBasChipPeriod(r);
  if (!period) return '';
  const over = period.overdue && period.ended !== false && !period.handled_outside && !period.before_books && !peBasClosed(r) && peReturnStage(r).lodge;
  return '<span class="pe-due' + (over ? ' over' : '') + '" data-testid="pr-due-chip">' + esc(peBasMarkWords(r, period)) + '</span>';
}
/** the picker's chosen period reads by its own name alone when the mark beside the amount says its due day and state */
const peBasPickBare = (item) => !!PE_RET.r && !!PE_RET.r.period && item.period === PE_RET.r.period.period && !!peBasChipPeriod(PE_RET.r);
/** may this return be saved as a file: the head on, and a period of these books (never one handled or declared outside them; a running one says "So far" in the file) */
function peBasCanExport(r) {
  const period = peBasHeadOn(r) && r.period;
  if (!period || period.handled_outside || period.before_books) return false;
  return !!peBasPartTo(r) || peReturnStage(r).lodge;
}
/** the one Export box beside Copy figures and Print (the trial balance's own pattern): CSV or JSON */
const peBasExportButtonsHTML = (r) =>
  peBasCanExport(r)
    ? peSel('pr_export', [['', 'Export'], ['csv', 'CSV file (Excel opens it)'], ['json', 'JSON file']], '', ' onchange="peBasExport(this)" style="max-width:7em" aria-label="' + esc(tx('Export')) + '"')
    : '';
/** whose return it is, from what the page already holds (no read): the client a firm works for, else the shop; its tax number when the registration was read */
function peBasWhose() {
  return { business: window.CBBooksActing ? window.CBBooksActing.booksName() : '', abn: (window.CBTaxReg && CBTaxReg.knownNumber()) || '' };
}
/** what both files hold, from the answer the page drew (no sum of its own): whose and which period, each label with its amount, then the return's own amount with its parts, as Copy and Print say it. The entries behind a label are not on this page, so none are written */
function peBasFile(answer) {
  const amount = (minor) => (minor == null ? '' : bkPlainMinor(minor, answer.currency));
  const line = (label, minor) => ({ label, amount: amount(minor) });
  const toPay = peReturnToPay(answer, true); /* the return's own amount: never "Still to pay" of a part-paid quarter */
  return {
    return: answer.form,
    ...peBasWhose(),
    status: 'prepared here, not lodged from here',
    figures: peBasSays(answer), /* the same words as the card's mark */
    period: answer.period.label || answer.period.period,
    due: answer.period.due || '',
    currency: answer.currency,
    labels: (answer.boxes || []).map((box) => ({ code: box.code, label: box.label, amount: amount(box.amount_minor), tax: amount(box.tax_minor) })),
    total: line(toPay.label, toPay.minor),
    parts: toPay.parts.map((part) => line(part.word, part.minor)),
    refund: toPay.refund ? line(toPay.refund.word, toPay.refund.minor) : null
  };
}
/** the same file as CSV: the head lines, one line per label, then the amount to pay, its parts and a refund said beside it */
function peBasCsv(file) {
  const head = ['return', 'business', 'abn', 'status', 'figures', 'period', 'due', 'currency'].filter((key) => file[key]).map((key) => [key, file[key]]);
  const amounts = [file.total].concat(file.parts || [], file.refund ? [file.refund] : []).map((row) => ['', row.label, row.amount, '']);
  const lines = head.concat([['code', 'label', 'amount', 'tax']], file.labels.map((row) => [row.code, row.label, row.amount, row.tax]), amounts);
  return lines.map((cells) => cells.map(bkCsvCell).join(',')).join('\r\n') + '\r\n';
}
/** a name as part of a file name: letters and digits only */
const peBasSafe = (text) => String(text || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
/** the Export box's pick: the drawn return as a CSV or a JSON file on this device; the box goes back to "Export" */
function peBasExport(pick) {
  const kind = pick.value, answer = PE_RET.r;
  pick.value = '';
  if (!kind || !answer || !peBasCanExport(answer)) return;
  const file = peBasFile(answer);
  const name = ['bas', peBasSafe(file.business), peBasSafe(answer.period.period || answer.period.label)].filter(Boolean).join('-') + '.' + kind;
  if (kind === 'csv') return bkSaveCsv(name, peBasCsv(file));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
/** the period a link names (?period=, a late return on Risk & Compliance), or nothing */
function peLinkedPeriod() {
  return typeof location !== 'undefined' && /[?&]period=/.test(location.search) ? { period: new URLSearchParams(location.search).get('period') } : null;
}
