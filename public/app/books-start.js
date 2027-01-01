/* app/books-start.js — THE DAY THE BOOKS START (W-05, the owner YES 5 Dec 2026: "let the books start on a past date, so October-November trading can come in").
 * LOADS     app/books-doc.js (the invoice / bill form) after itself
 * OWNS      CBBooksStart: the New sales invoice / New bill doors (docDoor · docOpen, W-17) and the "Books start on" date box asked at switch-on (fieldHTML · remember · take) and the Settings line "Your books start on <day> · Change" (paintInSettings · change)
 * CALLED BY app/accounts-shell.js CBLedger (words · run · call: the one switch used by Settings, CB Accounts and CRM) · app/cap-admin.js bizLedgerLoad (the Settings card)
 * FLOW      switch-on dialog → remember() the day → CBLedger.call sends start_date to POST /api/books/enable · Settings → GET /api/books/backfill paints the day → Change → POST /api/books/backfill
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      plain
 * ⭐ THE SERVER DECIDES: the page holds no rule. A day before the financial year the ledger opened in, or in the future, is refused by the api in words (lib/books-backfill startGate); the page says that sentence.
 *   Empty = today (nothing is sent). Bills the till recorded from the chosen day come in through the one backfill, so the dialog says not to key them again.
 */
'use strict';
var CBBooksStart = (function () {
  var chosenDay = '';
  var chosenBad = '';
  var BOX_ID = 'cbledger-start';
  /** the box's calendar limits when the Accounts page knows its year: from the start of this financial year to today (a hint for the picker; the api still decides) */
  function startLimits() {
    return typeof bkFyFrom === 'function' && typeof bkToday === 'function' ? { min: bkFyFrom(), max: bkToday() } : {};
  }
  /** ⚠️ ACC-512: both confirm dialogs REMOVE themselves before they call back, so the box cannot be read in the callback (getElementById is null: the body went out as {}). The box is read while it is alive: every input and change keeps the day, a whole ISO day or nothing. */
  var unreadIn = function (box) {
    return typeof ui !== 'undefined' && ui.field.dateUnread ? ui.field.dateUnread(box) : '';
  };
  function keepDay(day, box) {
    chosenDay = /^\d{4}-\d\d-\d\d$/.test(String(day || '')) ? String(day) : '';
    if (box) chosenBad = unreadIn(box); /* typed and not a day: never sent as "empty = today". Read as it is typed: on leaving, the box puts its last day back */
  }
  /** the one "Books start on" date box (the switch-on dialog and the Change dialog draw this same field); opening it forgets any earlier day */
  var putBack = function (again) {
    var box = document.getElementById(BOX_ID);
    if (!box) return;
    if (again.bad) ui.field.dateRetype(box, again.bad);
    else box.value = again.day;
  };
  var heldBack = null; /* a refused day, handed to the next box drawn */
  function startBoxHTML() {
    var again = heldBack || {};
    heldBack = null;
    chosenDay = again.day || '';
    chosenBad = again.bad || '';
    if ((again.day || again.bad) && typeof setTimeout === 'function') setTimeout(function () { putBack(again); }, 0); /* after the box has its face */
    return ui.field(Object.assign({ mount: 'ACC002-U04', kind: 'date', id: BOX_ID, label: 'Books start on', testid: 'ledger-start-date', onInput: keepDay, onChange: function (picked) { keepDay(picked); }, error: again.error || '' }, startLimits()));
  }
  /** the dated box and its one-line note, in the switch-on dialog (the shared date field: the shop's own date order) */
  function startFieldHTML(held) {
    heldBack = held || null;
    if (typeof ui === 'undefined' || !ui.field) return '';
    return (
      '<div style="margin-top:10px">' +
      startBoxHTML() +
      '<div style="font-size:var(--fs-1);color:var(--muted)">' +
      esc(tx('Leave it empty to start today, or pick an earlier day this financial year to bring in trading you already did. Bills your till recorded from that day come in; do not key them again. A past year from Xero or QuickBooks: use Move in, under Setup.')) +
      '</div></div>'
    );
  }
  /** the day in the dialog (blank = today): the box if it is still on the page, else the day kept while it was (keepDay) */
  function rememberChosenDay() {
    var box = document.getElementById(BOX_ID);
    if (box) {
      keepDay(box.value ? String(box.value).slice(0, 10) : '');
      chosenBad = unreadIn(box) || chosenBad; /* the leave before the press has already tidied the box: what was typed into it still counts */
    }
    return { day: chosenDay, bad: chosenBad };
  }
  /** the day kept by remember(), read once by the call */
  function takeChosenDay() {
    var day = chosenDay;
    chosenDay = '';
    return day;
  }
  /** "Your books start on <day> · Change", for a shop whose books are on (GET /api/books/backfill: the day is the server's) */
  async function paintStartLine(host, box) {
    var reply = await host.api('booksBackfillStatus');
    if (!reply || !reply.enabled || !reply.start_day) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML =
      '<span>' + esc(tx('Your books start on')) + ' <b>' + esc(reply.start_day) + '</b></span> ' +
      '<button data-cbsid="ACC002-B64" data-testid="ledger-start-change" type="button">' + esc(tx('Change')) + '</button>';
    box.querySelector('button').onclick = function () {
      askNewStartDay(host);
    };
  }
  /** Change → ask for an earlier day → POST /api/books/backfill; the server's words say how many bills came in, or why the day is refused */
  function askNewStartDay(host) {
    host.ask(
      tx('Start the books on an earlier day?'),
      esc(tx('Pick the day. It can only move earlier, and not before the start of this financial year. Bills your till recorded from that day come in; do not key them again.')) +
        '<div style="margin-top:10px">' + startBoxHTML() + '</div>',
      tx('Move the start'),
      async function (values) {
        keepDay(values && values[BOX_ID]); /* the confirm hands the typed day to onOk (cbDialogValues, key = the box id) */
        if (chosenBad) return host.failed(new Error(tx('That is not a day. Pick one.')));
        var chosenDay = takeChosenDay();
        if (!chosenDay) return host.failed(new Error(tx('Pick a day first.')));
        try {
          host.done(await host.api('booksBackfill', { body: { start_date: chosenDay } }));
        } catch (failure) {
          host.failed(failure);
        }
      },
      false
    );
  }
  /** the Settings card's line: the host is the page's own api, confirm and toast (cap-admin globals, read when called) */
  async function paintInSettings(box) {
    if (!box) return;
    var host = {
      api: api,
      ask: confirmAsk,
      done: async function (reply) {
        toast((reply && reply.words) || tx('The books start day is moved.'));
        if (typeof bizLedgerLoad === 'function') await bizLedgerLoad(); /* the old Settings card; elsewhere the line repaints itself */
        else await paintStartLine(host, box);
      },
      failed: function (failure) {
        toast(typeof friendlyErr === 'function' ? friendlyErr(failure) : tx('Could not move the start.'));
      }
    };
    try {
      await paintStartLine(host, box);
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('settings: the books start day could not be read, the line is left out', failure);
      box.innerHTML = ''; /* the start line is an extra: the switch itself still shows */
    }
  }
  var DOC_KINDS = { sale_invoice: 'New sales invoice', supplier_bill: 'New bill' }; /* W-17: the two entries keyed as documents (api lib/books-manual-invoice) */
  /** the door "New sales invoice" / "New bill" beside a list of what is owed: one button, the sheet opens at that entry (the server lists it only for a seat that may post) */
  function docDoorHTML(kind, tab, party) {
    var who = party && party.id ? ' data-party="' + esc(party.id) + '" data-party-name="' + esc(party.name || '') + '"' : ''; /* FIN-172: on a customer's page the form opens with that customer filled in */
    return '<button data-cbsid="SCR022-B90" data-testid="en-door-' + kind + '" data-kind="' + kind + '" data-tab="' + tab + '"' + who + ' type="button" class="act" onclick="CBBooksStart.docOpen(this.dataset.kind, this.dataset.tab, this.dataset.party ? { id: this.dataset.party, name: this.dataset.partyName } : null)">' + esc(tx(DOC_KINDS[kind])) + '</button>';
  }
  /** the sheet at that entry; after a save the list it was opened from reads again */
  function docOpenSheet(kind, tab, party) {
    if (typeof CBBooksDoc !== 'undefined') return CBBooksDoc.open(kind, tab, party); /* the one simple form (app/books-doc.js) */
    enOpen({ kind: kind, after: function () { return typeof bkTab === 'function' ? bkTab(tab, true) : null; } });
  }
  return { selectReady: cbSelectReady, docDoor: docDoorHTML, docOpen: docOpenSheet, fieldHTML: startFieldHTML, remember: rememberChosenDay, take: takeChosenDay, paintInSettings: paintInSettings };
})();
(function () { var tag = document.createElement('script'); tag.src = '/app/books-doc.js'; document.head.appendChild(tag); var picker = document.createElement('script'); picker.src = '/app/state-pick.js'; document.head.appendChild(picker); var lines = document.createElement('script'); lines.src = '/app/books-doc-lines.js'; document.head.appendChild(lines); var into = document.createElement('script'); into.src = '/app/books-pay-into.js'; document.head.appendChild(into); var asks = document.createElement('script'); asks.src = '/app/books-doc-save.js'; document.head.appendChild(asks); })(); /* W-17: the invoice / bill form, loaded beside the doors */
var cbSelectLoad = null;
/** FIN-168: the form draws its pick-one lists with ui.select (app/ui-select.js); a page that did not load it (Receivables, accounts.html) threw "ui.select is not a function" on New sales invoice. This is the ONE loader: it returns ONE shared promise that settles once ui.select exists (at once when the page has it), and the form waits on it before its first ui.select call. */
function cbSelectReady() {
  if (typeof ui !== 'undefined' && ui.select) return Promise.resolve();
  if (!cbSelectLoad) {
    cbSelectLoad = new Promise(function (resolve) {
      var tag = document.createElement('script');
      tag.src = '/app/ui-select.js';
      tag.onload = resolve;
      tag.onerror = function () { cbSelectLoad = null; resolve(); }; /* the form then opens and says its own refusal; the next press tries the file again */
      document.head.appendChild(tag);
    });
  }
  return cbSelectLoad;
}
