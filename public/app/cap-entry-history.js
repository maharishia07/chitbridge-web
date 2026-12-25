/**
 * cap-entry-history.js — "History of this entry": ONE timeline on the entry sheet, oldest first, from what the entry read already carries.
 *
 * ID        CMP090
 * OWNER     cb-accounting
 * RISK      none (display only: nothing is computed, no extra read; a time the read does not carry is simply not shown)
 * OWNS      CBEntryHistory.items(entry, mark, said) → [{ at, who, what }] · CBEntryHistory.html(entry, mark, said) → the sheet block ('' when there is nothing to say)
 * CALLED BY books-grant-drill.js (openEntry, the auditor's entry sheet)
 * FLOW      entry (posted_by, recorded_at, entry_no, reversed_by, reverses_entry_id) + the mark's own row (by_name, at, note) → items sorted by time, undated ones after → one list
 * CARD      14-accounting/ACC-358-AUDIT-MARKERS-REQUIREMENT
 * ⭐ ONE SENTENCE FOR WHO: CBBooksActing.madeByWords / madeByWho (the Day book's own); the day and time is shopStamp.
 */
(function (root) {
  'use strict';
  function words(text) { return typeof root.tx === 'function' ? root.tx(text) : text; }
  function escapeText(text) { return typeof root.esc === 'function' ? root.esc(text) : String(text); }
  function stamp(iso) { return iso && typeof root.shopStamp === 'function' ? root.shopStamp(iso) : ''; }
  /** the entry's own times: the ledger's recorded_at (a bill's source carries it, a typed entry has it on the entry) */
  function recordedAt(entry) {
    var source = entry.source || {};
    return source.recorded_at || entry.recorded_at || null;
  }
  /** who made it, never blank. madeByWords is '' for the owner too (ACC-501: lists stay silent), so the timeline then asks madeByWho ("Owner"); "maker not recorded" only when the read carries no stamp (a bank-line entry) */
  function makerWords(entry) {
    var acting = root.CBBooksActing || {};
    return (acting.madeByWords && acting.madeByWords(entry)) || (acting.madeByWho && acting.madeByWho(entry)) || words('maker not recorded');
  }
  /** the mark's line: who asked or checked and when; the note is quoted */
  function markItem(mark) {
    if (!mark || !mark.at) return null;
    return { at: mark.at, who: mark.by_name || '', what: mark.note ? words('Asked:') + ' "' + mark.note + '"' : words('Marked') };
  }
  /** the entry's story, oldest first; undated steps (a reversal the read names without a time) come last, in the order told */
  function items(entry, mark) {
    var rec = recordedAt(entry), made = makerWords(entry);
    var out = [];
    if (entry.reverses_entry_id) out.push({ at: rec, who: made, what: words('Reverses an earlier entry.') });
    else out.push({ at: rec, who: made, what: (entry.bank_line ? words('Added from the bank statement.') + ' ' : '') + (entry.narration ? words('Added:') + ' ' + entry.narration : words('Added.')) });
    if (entry.entry_no) out.push({ at: rec, who: words('the books'), what: words('Sealed. Entry number') + ' ' + entry.entry_no + '.' });
    var marked = markItem(mark);
    if (marked) out.push(marked);
    if (entry.reversed_by) out.push({ at: null, who: '', what: words('Reversed by') + ' ' + entry.reversed_by + '.' });
    return out
      .map(function (item, order) { return { item: item, order: order }; })
      .sort(function (a, b) {
        var left = a.item.at ? String(a.item.at) : '', right = b.item.at ? String(b.item.at) : '';
        if (left && right && left !== right) return left < right ? -1 : 1;
        if (!left !== !right) return left ? -1 : 1;
        return a.order - b.order;
      })
      .map(function (pair) { return pair.item; });
  }
  /** the block under the entry's facts */
  function html(entry, mark) {
    var list = items(entry, mark);
    if (!list.length) return '';
    return '<div class="bd-history" data-testid="bd-history"><h3>' + escapeText(words('History of this entry')) + '</h3><p class="sub">' + escapeText(words('An entry is never edited. A change is a reversal and a new entry, both listed here.')) + '</p><ol style="list-style:none;margin:0;padding:0">' +
      list.map(function (item, n) {
        var head = [stamp(item.at), item.who].filter(Boolean).join(' · ');
        return '<li data-testid="bd-history-' + n + '" style="padding:4px 0">' + (head ? '<b>' + escapeText(head) + '</b><br>' : '') + escapeText(item.what) + '</li>';
      }).join('') + '</ol></div>';
  }
  /** P1-3: the Checked / Query chip of an entry opened from a ledger line (so also from a Trial balance figure), with its words: the same chip and the same marks as the Day book (ONE mark control, ingested with the ledger's lines); nothing when the seat reads no marks */
  function markLine(control, line) {
    if (!control || !control.state().may || !line.entry_id) return '';
    var may = control.mayCheck(line.entry_id); /* LW25-10: the words are said only to a seat that may mark; the chip stays where there is a mark (the owner answers through it) */
    if (!may && !control.row(line.entry_id)) return '';
    return '<div class="nw-acts" data-testid="lg-mark-' + escapeText(String(line._ix)) + '">' + (may ? '<span class="sub">' + escapeText(words('Mark checked, or ask a question')) + '</span> ' : '') + control.chip(line.entry_id) + '</div>';
  }
  /** P1-3: the entry opened from a ledger line carries its mark chip: the page's own opened-entry painter (bkLgNext, cap-books.js) is asked first and the chip goes above its result; loaded after cap-books.js, once */
  function addMarksToLedgerEntry() {
    if (typeof root.bkLgNext !== 'function' || root.bkLgNext.withMarks) return;
    var plain = root.bkLgNext;
    root.bkLgNext = function (line, currency) { return markLine(root.BK && root.BK.mk, line) + plain(line, currency); };
    root.bkLgNext.withMarks = true;
  }
  addMarksToLedgerEntry();
  root.CBEntryHistory = { items: items, html: html, markLine: markLine };
})(typeof window !== 'undefined' ? window : globalThis);
