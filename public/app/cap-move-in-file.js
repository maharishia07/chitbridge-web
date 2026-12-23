/* app/cap-move-in-file.js — Move in's FILE STEP: the form that picks the file, which export, which system, the country, the list and the move date, and the reader of the file. Split out of cap-move-in.js (file size).
 * OWNS      the File step (miFileStepHTML · miFileRowHTML · miSideAskHTML · miFileGuard) · the reader of the picked file (miFile) · the list guessed from the file (miGuessSide · miGuessList) · the books' first day read once for the date hint (miKnowBooksStart)
 * CALLED BY cap-move-in.js (miRender draws the File step; miGuard asks miFileGuard; miView asks miKnowBooksStart; miSet re-guesses the list when the export changes); loaded beside it by accounts.html (the movein late group)
 * FLOW      pick a file → miFile reads it (csv text · xlsx base64) → miGuessList names customers or suppliers from the file name and its first line → the page asks only when it cannot tell
 * CARD      14-accounting/move-in-from-xero-quickbooks
 * ID        BKS024
 * OWNER     cb-accounting
 * RISK      plain
 * ⭐ A GUESS IS SAID AND CHANGEABLE: the list read from the file is shown as read ("change it if wrong"); when the file does not say, the question stays on the screen and Read the file waits for the answer.
 */
'use strict';
var MI_SIDE_WORDS = { supplier: /supplier|vendor|payable|creditor|\bbills?\b/i, customer: /customer|client|receivable|debtor|\binvoices?\b/i };
/** the list a file is for, from its words: customer · supplier · '' when neither or both are named (never a coin toss) */
function miGuessSide(text) {
  var found = ['customer', 'supplier'].filter(function (side) {
    return MI_SIDE_WORDS[side].test(String(text || ''));
  });
  return found.length === 1 ? found[0] : '';
}
/** the file's name first, then its first line (a csv's header); the name wins when it says one list */
function miGuessList(form) {
  return miGuessSide(form.name) || miGuessSide(form.head);
}
/** fills the list from the file when the export needs one and none is picked yet; marks it as read, not chosen */
function miGuessInto(form) {
  if (!miNeedsSide(form.kind) || form.side || !(form.csv || form.xlsx)) return;
  form.side = miGuessList(form);
  form.sideRead = !!form.side;
}
/** the books' first day, read once, for the line under the move date ('' while unknown or when the books are not on) */
function miKnowBooksStart() {
  if (MOVE_IN_VIEW.booksFrom !== undefined || MOVE_IN_VIEW.askedFrom) return;
  MOVE_IN_VIEW.askedFrom = true;
  api('booksBackfillStatus').then(
    function (reply) {
      MOVE_IN_VIEW.booksFrom = (reply && reply.enabled && reply.start_day) || '';
      miRefresh();
    },
    function (failure) {
      MOVE_IN_VIEW.askedFrom = false;
      if (typeof cblog === 'function') cblog('warn', 'move-in: the books first day was not read, the date line is left out — ' + ((failure && failure.message) || 'no answer'));
    }
  );
}
/** under Which list: how it was read, or the question when the file did not say (only once a file is picked) */
function miSideAskHTML(form) {
  if (form.sideRead) return '<div data-testid="mi-side-read" style="color:var(--grey);font-size:var(--fs-1);margin-top:4px">' + esc(tx('Read from the file. Change it if it is wrong.')) + '</div>';
  if (form.side || !(form.csv || form.xlsx)) return '';
  return '<div data-testid="mi-side-ask" style="color:var(--warn-2);font-weight:600;font-size:var(--fs-1);margin-top:4px">' + esc(tx('The file does not say. Which list is it?')) + '</div>';
}
/** under the move date of a balances file: the books' first day, in words, so the owner knows which day to use */
function miDateHintHTML(form) {
  if (!MOVE_IN_VIEW.booksFrom || (form.kind !== 'trial_balance' && form.kind !== 'open_bills')) return '';
  return '<div data-testid="mi-asat-hint" style="color:var(--grey);font-size:var(--fs-1);margin-top:4px">' + esc(txf('Your books start on {day}. Use that day or later.', { day: miDayLong(MOVE_IN_VIEW.booksFrom) })) + '</div>';
}
/** the File row: the native control is hidden, one visible button and ONE name beside it ("No file chosen" until there is one) */
function miFileRowHTML(form) {
  return miRow(
    tx('File'),
    '<span class="mi-file">' +
      '<input data-cbsid="BKS024-I02" type="file" id="mi-file" data-testid="mi-file" accept=".csv,.xlsx,text/csv" onchange="miFile(this)" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden">' +
      '<label for="mi-file" data-testid="mi-file-pick" style="display:inline-block;cursor:pointer;border:1px solid var(--line);border-radius:6px;padding:6px 12px;font-size:var(--fs-1)">' +
      esc(tx(form.name ? 'Choose another file' : 'Choose a file')) +
      '</label> <span data-testid="mi-file-name" style="font-size:var(--fs-1);margin-inline-start:6px;word-break:break-word">' +
      esc(form.name || tx('No file chosen')) +
      '</span></span>',
    'mi-file'
  );
}
/** the two or three words that tell the owner what the file needs before the others: order of the exports, and for journals the contacts first */
function miOrderHintHTML(form) {
  return (
    (form.kind === 'general_ledger' ? '<div data-testid="mi-order-journals" style="color:var(--grey);font-size:var(--fs-1);margin-top:8px">' + esc(tx('Journals that name a customer or supplier need your contacts in first.')) + '</div>' : '') +
    '<div style="color:var(--grey);font-size:var(--fs-1);margin-top:8px">' +
    esc(tx('Order: chart, contacts, items, balances or journals, then the proof.')) +
    '</div>'
  );
}
/* PLAN-ONCE-WEB-1 (decision MOVEIN-PLAN-ONCE-DEFAULT): journals that come in several files link their sales to payments ONCE, at the last file; a single file sends nothing */
var MI_LINKS = [['', 'This is the only journals file'], ['later', 'More journals files follow'], ['last', 'This is my last journals file']];
var MI_LINKS_WAITING = 'Waiting for the last move-in file: sales not yet linked to payments.';
/** the assumed_links word the api reads: 'later' · 'last' for journals only; '' sends nothing */
function miLinksMode(form) {
  return form.kind === 'general_ledger' && (form.links === 'later' || form.links === 'last') ? form.links : '';
}
/** the import call carries assumed_links (the api takes it on the import only: preflight and preview refuse it); a one-file move-in sends nothing */
function miLinksBody(form) {
  return miLinksMode(form) ? { assumed_links: miLinksMode(form) } : {};
}
/** true while a `later` journals file has landed and the last one has not (the done screen offers the last file) */
function miLinksOpen() {
  return !!(MOVE_IN_VIEW.out && MOVE_IN_VIEW.f && miLinksMode(MOVE_IN_VIEW.f) === 'later');
}
/** the kind and links choice of the form that follows Another file: after a `later` file that landed, the last journals file */
function miLinksNext(last) {
  return last.links === 'later' && MOVE_IN_VIEW.out ? { kind: 'general_ledger', links: 'last' } : { links: '' };
}
/** the one row that says how many journals files there are, with what each answer means; journals only */
function miLinksRowHTML(form) {
  if (form.kind !== 'general_ledger') return '';
  var said = form.links === 'later' ? 'The links between sales and payments wait for your last file: until then the sales read as unpaid.' : form.links === 'last' ? 'This file links the sales to their payments, over every journals file.' : '';
  return miRow(tx('Journals files'), miSel('mi-links', 'links', MI_LINKS, form.links || '') + (said ? '<div data-testid="mi-links-said" style="color:var(--grey);font-size:var(--fs-1);margin-top:4px">' + esc(tx(said)) + '</div>' : ''), 'mi-links');
}
/** after a `later` file: the waiting note in words and the next step (it stays until the last file lands; nothing is guessed) */
function miLinksWaitingHTML() {
  if (!miLinksOpen()) return '';
  return '<div data-testid="mi-links-waiting" role="status" style="margin:6px 0 10px;padding:8px 10px;border-left:3px solid var(--warn-2)"><b>' + esc(tx(MI_LINKS_WAITING)) + '</b> ' + esc(tx('Until it comes these sales read as unpaid, so the figures are not ready to lodge. Press Add the last file, pick it, and keep "This is my last journals file".')) + '</div>';
}
/** step 1: the file, which export, which system, which country, the side and move date (what/why: every choice the server needs before it can read the file) */
function miFileStepHTML(form) {
  var sides =
    form.kind === 'contacts'
      ? [
          ['customer', 'Customers'],
          ['supplier', 'Suppliers']
        ]
      : [
          ['customer', 'Invoices (customers owe you)'],
          ['supplier', 'Bills (you owe suppliers)']
        ];
  return (
    '<div data-testid="mi-file-step" style="max-width:640px">' +
    miRow(tx('From'), miSel('mi-source', 'source', MI_SOURCES, form.source), 'mi-source') +
    miCountryRow() +
    miRow(tx('Which export'), miSel('mi-kind', 'kind', MI_KINDS, form.kind), 'mi-kind') +
    (miNeedsSide(form.kind) ? miRow(tx('Which list'), miSel('mi-side', 'side', [['', tx('Choose which list…'), true]].concat(sides), form.side) + miSideAskHTML(form), 'mi-side') : '') +
    (miNeedsDate(form.kind)
      ? miRow(
          tx(miDateLabel(form.kind)),
          '<input data-cbsid="BKS024-I01" class="inp" type="date" data-cbdate id="mi-asat" data-testid="mi-asat" value="' +
            esc(form.as_at) +
            '" onchange="miSet(\'as_at\', this.value)" style="width:auto">' +
            miDateHintHTML(form),
          'mi-asat'
        )
      : '') +
    miLinksRowHTML(form) +
    miFileRowHTML(form) +
    miOrderHintHTML(form) +
    (MOVE_IN_VIEW.err ? '<div class="err" data-testid="mi-err" style="color:var(--warn-2);margin-top:8px">' + esc(miSaid(MOVE_IN_VIEW.err)) + '</div>' : '') +
    '</div>'
  );
}
/** why Read the file is greyed, or null: no file, no country (a connection states its own) or no move date */
function miFileGuard(form) {
  if (!form.csv && !form.xlsx) return tx('Pick the file first');
  if (!MOVE_IN_VIEW.conn && !form.country) return tx('Pick the country these books are from');
  if (miNeedsDate(form.kind) && !form.as_at) return tx(form.kind === 'general_ledger' ? 'Pick the last day of the journals' : 'Pick the move date');
  if (miNeedsSide(form.kind) && !form.side) return tx('Pick which list this file is for'); /* W-45: no customer/supplier flag in a Xero contacts file */
  return null;
}
/** a csv's first line (its header), kept for the list guess; '' for a workbook */
function miHeadOf(text) {
  return String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)[0].slice(0, 400);
}
/** the one reader of the file: text for a .csv, base64 for an .xlsx — nothing leaves the browser until a step asks the server */
function miFile(input) {
  var file = input && input.files && input.files[0];
  if (!file) return;
  var form = MOVE_IN_VIEW.f;
  form.name = file.name;
  form.csv = null;
  form.xlsx = null;
  MOVE_IN_VIEW.pre = MOVE_IN_VIEW.out = null; /* CON-163: a new file never sits under the last run's result */
  MOVE_IN_VIEW.dec = {};
  MOVE_IN_VIEW.plan = null;
  miDropRead();
  MOVE_IN_VIEW.picks = {};
  MOVE_IN_VIEW.err = '';
  form.head = '';
  if (form.sideRead) form.side = ''; /* a list read from the last file is not this file's */
  form.sideRead = false;
  var reader = new FileReader();
  if (/\.xlsx$/i.test(file.name)) {
    reader.onload = function () {
      var bytes = new Uint8Array(reader.result),
        binary = '';
      for (var index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
      form.xlsx = btoa(binary);
      miGuessInto(form);
      miRefresh();
    };
    reader.readAsArrayBuffer(file);
  } else {
    reader.onload = function () {
      form.csv = String(reader.result || '');
      form.head = miHeadOf(form.csv);
      miGuessInto(form);
      miRefresh();
    };
    reader.readAsText(file);
  }
}
