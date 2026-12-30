/* app/books-ledger-window-rows.js — one line of a ledger's window: what the row says, what makes it pressable, and the day it lights in the calendar (moved out of books-ledger-window.js, 27 Dec 2026).
 * OWNS      CBLedgerRows: rowHtml() · otherAccount() · lightDay()
 * CALLED BY books-ledger-window.js (the list, the groups' opened entries, a pressed line)
 * RULE      it keeps nothing: the window's view and its amount and day words are handed in; it adds no money
 * FLOW      an entry of the side shown ──▶ rowHtml() (a host's own list draws its own row) ──▶ press ──▶ CBLedgerWindow.line ──▶ lightDay() or the entry's chit
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  var wording = function (text) { return root.tx(text); };
  var escape = function (text) { return root.esc(String(text === null || text === undefined ? '' : text)); };

  /** what makes a line pressable: the key bkTPress finds it by, and its chit when it has one */
  function pressable(line) {
    return ' data-cbsid="BKS014-C36" role="button" tabindex="0" data-key="' + escape(line.entry_id || line.entry_no || line.ref) + '" data-chit="' + escape(line.source_chit_id) + '" onclick="CBLedgerWindow.line(this)" onkeydown="bkTKey(event,this)"';
  }

  /** what a row says it was: the other account and who it names, in the words of the ledger list behind the window (cap-books.js bkLgOtherWords) */
  function otherWords(line) {
    var said = typeof root.bkLgOtherWords === 'function' ? root.bkLgOtherWords(line) : [line.other && line.other.name, line.party_name].filter(Boolean).join(' · ');
    return said || line.what || '';
  }

  /** the other account alone, without the name */
  var otherAccount = function (line) { return otherWords(Object.assign({}, line, { party_name: '', what: '' })); };
  /** a row's words: who it names, and under it the other account when the lines of this side do not all say the same one */
  var namedHtml = function (view, line) {
    var who = line.party_name, under = who && view.mixed ? otherAccount(line) : '';
    return escape(who || otherWords(line)) + (under ? '<small>' + escape(under) + '</small>' : '');
  };

  /** date · the name and the other account (namedHtml) · document number · amount */
  function rowHtml(view, entry, dup, words) {
    if (view.host && view.host.rowHtml) return view.host.rowHtml(entry, dup, view.state.seen);
    var line = entry.line;
    return '<div class="lw-row' + (view.state.seen === entry.day ? ' seen' : '') + '" data-testid="ledger-window-row" data-day="' + entry.day + '" ' + pressable(line) + '><span>' + escape(words.dayWords(line.date, 'short')) + '</span><span class="lw-what" title="' + escape(line.what || otherWords(line)) + '">' + namedHtml(view, line) + '</span>' +
      '<span class="lw-ref">' + escape(line.ref || line.entry_no || '') + '</span><span class="num">' + escape(words.amount(entry.minor)) + '</span>' + (dup[entry.key] ? '<small class="lw-flag">' + escape(wording('Same day, same amount')) + '</small>' : '') + '</div>';
  }

  /** a line chosen in the list lights its day: the calendar's cell is marked and brought into view, nothing is drawn again (an opened entry stays open) */
  function lightDay(view, pickedDay, id) {
    var node = pickedDay && view && root.document.getElementById(id);
    if (!node) return;
    view.state.seen = pickedDay;
    node.querySelectorAll('.lw-row').forEach(function (one) { one.classList.toggle('seen', one.dataset.day === pickedDay); });
    var chosenCell = null;
    node.querySelectorAll('[data-cbcal-day]').forEach(function (cell) {
      var own = cell.getAttribute('data-cbcal-day') === pickedDay;
      cell.setAttribute('aria-selected', String(own));
      if (own) chosenCell = cell;
    });
    if (chosenCell && view.tie) view.tie.show(chosenCell, pickedDay.slice(0, 7));
  }

  root.CBLedgerRows = { rowHtml: rowHtml, otherAccount: otherAccount, lightDay: lightDay };
  if (typeof module !== 'undefined') module.exports = root.CBLedgerRows;
})(typeof window !== 'undefined' ? window : globalThis);
