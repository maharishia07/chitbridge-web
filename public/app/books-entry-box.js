/* app/books-entry-box.js — CBEntryBox: one entry on a drawn page. What stands in its open box (number, where it came from, the reversal link, its lines) and the pencil's box with what may be done to it.
 * ID        BKS049
 * OWNER     cb-reports
 * RISK      money (display, and the doors to what exists: reverse, a new entry, attach; every figure is the server's)
 * CARD      14-accounting/books
 * OWNS      CBEntryBox.read(id, day) · html(entry, currency, mine) · plain(minor, currency) · side(minor, currency) · pencil(button, one) · closePencil()
 * CALLED BY books-ledgers-drawn.js (and the drawn day book)
 * FLOW      a line opens ──▶ read(id, day) (GET /daybook?entries=) ──▶ html. The pencil ──▶ the one dropdown (CBTopRow) ──▶ Correct (books-entry-fix.js) · Reverse (enReverse) · Copy (enOpen) · Attach (bkAttachToEntry) · the bank line
 * RULE      nothing is added up here; a press the server does not allow is not drawn or is shut, and the server decides again
 */
'use strict';
(function (root) {
  var held = {};

  /** an amount in a row: grouped as the reader reads it, no currency sign (the large figure carries it) */
  function plain(minor, currency) {
    if (minor === null) return root.tx('hidden');
    return minor === undefined ? '' : root.CBUiMoney.groupedText(minor, currency);
  }

  /** a signed balance in a row: the size, then Dr or Cr */
  function side(minor, currency) {
    if (minor === null || minor === undefined) return root.tx('hidden');
    var word = minor > 0 ? ' ' + root.tx('Dr') : minor < 0 ? ' ' + root.tx('Cr') : ''; /* sum-ok: only the sign of the server's figure picks the side */
    return plain(Math.abs(minor), currency) + word;
  }

  /** one entry with its lines, read by its id on its own day and kept until the page reads again */
  function read(id, onDate) {
    if (held[id]) return Promise.resolve(held[id]);
    var on = String(onDate).slice(0, 10);
    return root.api('booksDaybook', { query: { from: on, to: on, entries: id } }).then(function (reply) {
      var entry = (reply.entries || []).filter(function (one) { return one.entry_id === id; })[0];
      if (!entry) return null;
      entry._currency = reply.currency;
      entry._canCorrect = reply.can_correct === true;
      held[id] = entry;
      return entry;
    });
  }

  /** the page reads again (something was posted): what was kept is let go */
  function forget() {
    held = {};
  }

  /** "MJ/… · from a bank line · reversed by MJ/…" */
  function metaHtml(entry, near) {
    var words = ['<span>' + root.esc(entry.entry_no) + '</span>'];
    var bank = root.bkBankLineHTML(entry);
    if (bank) words.push(bank);
    var link = root.bkRevLinkHTML(entry, { near: near || [], go: 'bkDrawnGoto', box: 'cbx-rev-' + entry.entry_no });
    if (link) words.push(link);
    if (entry.source_chit_id) words.push('<button type="button" class="cbx-chit" data-cbsid="BKS049-B01" data-testid="cbx-chit" data-chit="' + root.esc(entry.source_chit_id) + '" onclick="(window.openChit || openChitSheet)(this.dataset.chit)">' + root.esc(root.tx('Open the bill')) + '</button>');
    var by = root.bkPostedByHTML(entry);
    return '<div class="cbx-no">' + words.join(' · ') + '</div>' + by;
  }

  function lineHtml(line, currency, mine) {
    var party = line.party_name ? ' · ' + root.esc(line.party_name) : '';
    var fx = line.fx ? ' · ' + root.esc(root.bkFxText(line.fx)) : '';
    var here = mine && String(line.code) === String(mine) ? ' class="cbx-me"' : '';
    var cell = function (minor) { return '<td class="num">' + (minor || minor === null ? root.esc(plain(minor, currency)) : '') + '</td>'; };
    return '<tr' + here + '><td><span class="cbx-code">' + root.esc(line.code) + '</span> ' + root.esc(line.name) + party + fx + (line.note ? ' <span class="cbx-note sub" data-testid="cbx-note">' + root.esc(line.note) + '</span>' : '') + '</td>' + cell(line.dr_minor) + cell(line.cr_minor) + '</tr>';
  }

  function filesHtml(entry) {
    var files = (entry.evidence && entry.evidence.files) || [];
    if (!files.length) return '';
    return '<div class="cbx-files" data-testid="cbx-files">' + files.map(function (file) {
      return '<span>' + (typeof root.cbAttachClip === 'function' ? root.cbAttachClip({ count: 0, name: root.tx('Attached file') }) : '') + ' ' + root.esc(file.name || root.tx('File')) + '</span>';
    }).join('') + '</div>';
  }

  /** what stands in the open box; mine: the ledger the page is on, said in bold; near: the page's lines, for the reversal link */
  function html(entry, mine, near, head) {
    var currency = entry._currency;
    var rows = (entry.lines || []).map(function (line) { return lineHtml(line, currency, mine); }).join('');
    var words = entry.narration && !entry.no_narration ? String(entry.narration) : '';
    var repeats = head && root.dayBookBankWords(words).trim().toLowerCase() === String(head).trim().toLowerCase(); /* the row above already says it */
    var said = words && !repeats ? '<div class="cbx-said">' + root.esc(words) + '</div>' : '';
    return '<div class="cbx" data-testid="cbx-' + root.esc(entry.entry_no) + '">' + metaHtml(entry, near) + said +
      '<table class="cbx-lines"><thead><tr><th>' + root.esc(root.tx('Ledger')) + '</th><th class="num">' + root.esc(root.tx('Debit')) + '</th><th class="num">' + root.esc(root.tx('Credit')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' + filesHtml(entry) + '</div>';
  }

  var openAt = null;

  function closePencil() {
    if (!openAt) return;
    var was = openAt;
    openAt = null;
    was.host.remove();
    root.document.removeEventListener('mousedown', was.away, true);
    was.button.setAttribute('aria-expanded', 'false');
  }

  /** the box's line icons (the drawing's), one stroke like the pencil */
  function icon(paths) {
    return { draw: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>' };
  }
  var ICONS = {
    fix: icon('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'),
    rev: icon('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
    copy: icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h8"/>'),
    bank: icon('<path d="M3 10l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/>')
  };

  /** the paperclip is the one every page draws (cbAttachClip) */
  function clipIcon() {
    return typeof root.cbAttachClip === 'function' ? { draw: root.cbAttachClip({ name: root.tx('Attach a file') }) } : '';
  }


  function attachWords(entry) {
    return root.tx(entry.evidence && entry.evidence.count ? 'Attach another file' : 'Attach a file');
  }

  /** the five presses of the box, each shut or left out where it cannot be done */
  function choices(entry, row) {
    var done = !root.bkCanReverse(entry), writes = !root.bkReadOnlySeat();
    var list = [];
    if (entry._canCorrect && row.correct) list.push(['fix', root.tx('Correct'), ICONS.fix, done]);
    if (writes) list.push(['rev', root.tx('Reverse'), ICONS.rev, done || !root.bkMayReverse()], ['copy', root.tx('Copy to a new entry'), ICONS.copy]);
    if (root.bkMayWrite()) list.push(['clip', attachWords(entry), clipIcon()]);
    if (entry.bank_line && entry.bank_line.account_code) list.push(['bank', root.tx('Open the bank line'), ICONS.bank]);
    return list;
  }

  function reverse(entry, one) {
    root.enReverse(entry.entry_id, entry.entry_no, false, function () {
      forget();
      one.changed();
    });
  }

  /** the entry sheet with the same lines; a line with a customer, a supplier or a tax rate cannot be kept by that form, so it is not opened */
  async function copy(entry) {
    var more = (entry.lines || []).some(function (line) { return line.party_id || line.rate; });
    if (more) return root.toast(root.tx('This journal names a customer, a supplier or a tax rate on a line, which this form cannot keep, so it is not opened here. Nothing was changed.'));
    await root.enOpen({ kind: 'journal', v: { narration: entry.narration || '' } });
    if (!root.ENTRY_SHEET.ev || root.ENTRY_SHEET.ev.kind !== 'journal') return;
    root.ENTRY_SHEET.lines = entry.lines.map(function (line) {
      var on = line.cr_minor ? 'cr' : 'dr';
      return { code: line.code, side: on, amt: root.bkMinorText(line[on + '_minor'], entry._currency), note: line.note || undefined };
    });
    root.enPaint();
  }

  async function attach(entry, one) {
    try {
      if (!await root.bkAttachToEntry(entry)) return;
      root.toast(root.tx('File attached'));
      forget();
      one.changed();
    } catch (failure) {
      root.toast(root.cbRefusalSaid(failure, root.bkWhy(failure)));
    }
  }

  function openBank(entry) {
    var line = entry.bank_line;
    var month = String(line.date || entry.posting_date || '').slice(0, 7);
    root.location.hash = 'bank/' + encodeURIComponent(line.account_code) + '/' + month;
  }

  function carryOut(key, entry, source) {
    closePencil();
    if (key === 'fix') return source.correct(entry);
    if (key === 'rev') return reverse(entry, source);
    if (key === 'copy') return copy(entry);
    if (key === 'clip') return attach(entry, source);
    return openBank(entry);
  }

  /** why Correct and Reverse are shut, from the entry's own fields; '' when they are not */
  function whyShut(entry) {
    if (entry.reversed_by) return root.txf('Already reversed by {no}', { no: entry.reversed_by });
    if (entry.reverses_entry_id || entry.event_type === 'reversal') return root.tx('This entry is itself a reversal');
    return root.bkMayReverse() ? '' : root.tx('Only the owner can do this');
  }

  /** the box's head in two lines (who and the amount, the number under them), and on each shut press the reason */
  function dress(host, entry, one) {
    var head = host.querySelector('.cbtr-h') || root.document.querySelector('.cbl-pop .cbtr-h');
    if (head) head.innerHTML = '<span class="cbx-ph"><b>' + root.esc(one.who) + '</b><b class="num">' + root.esc(one.amount) + '</b></span><small>' + root.esc(entry.entry_no) + '</small>';
    ['fix', 'rev'].forEach(function (key) {
      var press = root.document.querySelector('[data-testid="cbx-pen-do-' + key + '"]');
      if (press && press.disabled) press.title = whyShut(entry);
    });
  }

  /** the dropdown's own button, laid over the pencil and pressed: its popup is the pencil's box, kept inside the window */
  function show(button, entry, caller) {
    var at = button.getBoundingClientRect(), doc = root.document;
    var host = doc.createElement('div');
    host.className = 'cbx-pen';
    host.style.cssText = 'position:fixed;left:' + at.left + 'px;top:' + at.top + 'px';
    var heading = [caller.who, entry.entry_no, caller.amount].filter(Boolean).join(' · ');
    host.innerHTML = root.CBTopRow.html({ testid: 'cbx-pen', menus: [{ key: 'pen', label: heading, value: '', said: ' ', heading: heading, testid: 'cbx-pen-do', plain: true, options: choices(entry, caller) }] });
    doc.body.appendChild(host);
    root.CBTopRow.bind(host, { pick: function (key, value) { carryOut(value, entry, caller); }, remove: function () {} });
    var away = function (event) { if (!host.contains(event.target)) closePencil(); };
    host.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      closePencil();
      button.focus();
    });
    doc.addEventListener('mousedown', away, true);
    openAt = { host: host, button: button, away: away };
    button.setAttribute('aria-expanded', 'true');
    root.CBTopRow.press(host);
    dress(host, entry, caller);
  }

  /** opened: { id, day, who, amount, correct(entry), changed() } */
  async function pencil(button, opened) {
    var same = openAt && openAt.button === button;
    closePencil();
    if (same) return;
    try {
      var entry = await read(opened.id, opened.day);
      if (!entry) return root.toast(root.bkNoJournalWords());
      show(button, entry, opened);
    } catch (failure) {
      root.toast(root.cbRefusalSaid(failure, root.bkWhy(failure)));
    }
  }

  /** the pencil of a line, a thin outline (the drawing's) */
  var PENCIL_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/></svg>';

  /* the reversal link's door belongs to the page on show: the page says where it leads (one name on the window, set once) */
  var goes = null;
  root.bkDrawnGoto = function (no) { if (goes) goes(no); };
  function onGoto(go) { goes = go; }

  root.CBEntryBox = { onGoto: onGoto, PEN: PENCIL_SVG, read: read, forget: forget, html: html, plain: plain, side: side, pencil: pencil, closePencil: closePencil };
})(typeof window !== 'undefined' ? window : globalThis);
