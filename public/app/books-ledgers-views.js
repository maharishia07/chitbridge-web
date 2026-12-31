/* app/books-ledgers-views.js — CBLedgersViews: one ledger's lines in the drawn page's five views: T account, Statement, Columns, Line, Bars.
 * ID        BKS043
 * OWNER     cb-reports
 * RISK      money (display only: each line's own amount, the server's running balance, the month bands and the T's one split, bkTSplit; nothing is added up here)
 * CARD      14-accounting/books
 * OWNS      CBLedgersViews.html(view) · ordered(lines, sort) · other(line) · name(line)
 * CALLED BY books-ledgers-drawn.js
 * FLOW      view.reply (GET /ledger/:account, or a party's statement) ──▶ the view picked ──▶ lines that open (data-key) the pencil in the open one's head
 * RULE      each line is named by who it was, then the other ledger; a press on Date, Name or Amount orders the lines
 */
'use strict';
(function (root) {
  function otherWords(line) {
    var other = line.other;
    if (!other) return '';
    if (other.code === null || other.code === undefined) return root.tx('Split') + ' (' + other.count + ')';
    return other.code + ' ' + (other.name || '');
  }

  /** who the line was: the party, else the bank's or the writer's own words, else the other ledger, else the kind of entry.
      A reversal is named after the line it reverses, when that line is held. */
  /** a reversal is named after the line it reverses, when that line is among these */
  function reversalName(line, lines, bare) {
    if (!line.reverses_entry_id) return '';
    var first = (lines || []).filter(function (one) { return one.entry_id === line.reverses_entry_id; })[0];
    if (!first) return '';
    return bare ? name(first) : root.txf('{name}, reversal', { name: name(first) });
  }
  function name(line, lines, bare) { /* bare: a narrow column, where the ↺ mark beside the name says it is a reversal */
    var undone = reversalName(line, lines, bare);
    if (undone) return undone;
    var said = line.party_name || (line.no_narration ? '' : root.dayBookBankWords(line.what || line.narration));
    return said || (line.other && line.other.name) || root.bkEntryHeadWord(line);
  }

  function otherNumber(line) {
    var other = line.other;
    if (!other) return '';
    return other.code === null || other.code === undefined ? root.tx('Split') + ' (' + other.count + ')' : String(other.code);
  }

  function amountOf(line) {
    return Number(line.dr_minor || line.cr_minor || 0); /* sum-ok: only the side the server filled; nothing is added */
  }

  /** the lines in the order pressed; the order they arrive in is oldest first */
  function ordered(lines, sort) {
    var by = {
      date: function (first, second) { return String(first.date).localeCompare(String(second.date)); },
      name: function (first, second) { return name(first).localeCompare(name(second), undefined, { numeric: true }); },
      amount: function (first, second) { return amountOf(first) - amountOf(second); } /* sum-ok: an order, no figure is made */
    }[sort.by];
    return lines.slice().sort(function (first, second) { return by(first, second) * sort.dir; });
  }

  function keyOf(line) {
    return line.entry_id || line.entry_no || line.ref || line.line_id || '';
  }

  function dayWords(date) {
    return root.bkDvFmt(String(date).slice(0, 10), { day: '2-digit', month: 'short' }); /* no-year-ok: the dates picked above the lines carry the year */
  }

  function mark(words, full) {
    return ' <span class="lgd-tag" title="' + root.esc(full) + '"><span class="lgd-tw">' + root.esc(words) + '</span><span class="lgd-tm" aria-label="' + root.esc(words) + '">↺</span></span>';
  }

  /** one word per pair: the line that was reversed says "reversed"; its reversal, when that line is among these, carries only the quiet arrow (the word stays where the other line is not held) */
  function tag(line, lines) {
    if (line.reversed_by) return mark(root.tx('reversed'), root.tx('reversed by') + ' ' + line.reversed_by);
    if (!line.reverses_entry_id) return '';
    var said = line.what || root.tx('reverses');
    if (!reversalName(line, lines, true)) return mark(root.tx('reverses'), said);
    return ' <span class="lgd-rv" title="' + root.esc(said) + '" aria-label="' + root.esc(root.tx('reverses')) + '">↺</span>';
  }

  /** everything the line's words stand for, on hover */
  function whole(line) {
    var other = otherWords(line), said = line.what || line.narration || '';
    return [line.party_name, said, other].filter(Boolean).join(' · ');
  }

  function pencil(line) {
    if (!line.entry_id) return '';
    /* the way out is the helpers': Escape closes the pencil's menu (CBEntryBox.pencil) and shuts the opened row (CBOpenBox) */
    return '<button type="button" class="lgd-pen" data-cbsid="BKS043-B01" data-lgd="pen" data-key="' + root.esc(keyOf(line)) + '" data-testid="lgd-pen-' + root.esc(line.entry_no || keyOf(line)) + '" aria-haspopup="menu" aria-expanded="false" title="' + root.esc(root.txf('Change {no}', { no: line.entry_no || line.ref || '' })) + '" aria-label="' + root.esc(root.txf('Change {no}', { no: line.entry_no || line.ref || '' })) + '">' + root.CBEntryBox.PEN + '</button>';
  }

  function heads(sort, keys) {
    return keys.map(function (one) {
      var mark = root.CBPageTop.sortMark(sort.by === one[0] ? sort.dir : 0);
      return '<button type="button" class="lgd-sort" data-cbsid="BKS043-B02" data-lgd="sort" data-by="' + one[0] + '" data-testid="lgd-sort-' + one[0] + '">' + root.esc(root.tx(one[1])) + mark + '</button>';
    }).join('');
  }

  function tLine(line, amount, currency, lines) {
    var other = otherNumber(line);
    return '<div class="lgd-ln" data-key="' + root.esc(keyOf(line)) + '"><button type="button" class="lgd-l" data-cbo-press data-cbsid="BKS043-B03" data-testid="lgd-line-' + root.esc(line.entry_no || keyOf(line)) + '">' +
      '<span class="lgd-d">' + root.esc(dayWords(line.date)) + '</span><span class="lgd-w" title="' + root.esc(line.reverses_entry_id ? name(line, lines) + ' · ' + whole(line) : whole(line)) + '"><span class="lgd-nm">' + root.esc(name(line, lines, true)) + '</span>' + tag(line, lines) +
      (other ? '<small class="lgd-oth">' + root.esc(other) + '</small>' : '') + '</span><span class="num">' + root.esc(root.CBEntryBox.plain(amount, currency)) + '</span></button></div>';
  }

  function carried(words, date, minor, currency, testid) {
    return '<div class="lgd-carry" data-testid="' + testid + '"><span class="lgd-d">' + root.esc(dayWords(date)) + '</span><span class="lgd-w">' + root.esc(root.tx(words)) + '</span><span class="num">' + root.esc(root.CBEntryBox.plain(minor, currency)) + '</span></div>';
  }

  /** one side of the T view, with its brought-down and carried-down balances */
  function tSide(view, split, which) {
    var reply = view.reply, currency = reply.currency;
    var items = split[which];
    var lines = items.map(function (item) { return item.line; });
    var shown = ordered(lines, view.sort).map(function (line) { return tLine(line, which === 'debit' ? line.dr_minor : line.cr_minor, currency, reply.lines); }).join('');
    var opening = split.opening.side === which && split.opening.minor ? carried('Balance b/d', view.range.from, split.opening.minor, currency, 'lgd-bd-' + which) : '';
    var closing = split.carriedDown.side === which && split.carriedDown.minor ? carried('Balance', view.range.to, split.carriedDown.minor, currency, 'lgd-cd-' + which) : '';
    var words = which === 'debit' ? 'Debit' : 'Credit';
    return '<div class="lgd-side" data-testid="lgd-side-' + which + '"><div class="lgd-sh"><b>' + root.esc(root.tx(words)) + '</b><div class="lgd-cols">' + heads(view.sort, [['date', 'Date'], ['name', 'Name'], ['amount', 'Amount']]) + '</div></div>' +
      opening + shown + closing + '</div>';
  }

  function tView(view) {
    var reply = Object.assign({ from: view.range.from, to: view.range.to }, view.reply);
    var split = root.bkTSplit(reply, reply.currency);
    var total = function (which) { return '<div class="lgd-tot num" data-testid="lgd-total-' + which + '">' + root.esc(root.CBEntryBox.plain(split.totals[which], reply.currency)) + '</div>'; };
    return '<div class="lgd-t">' + tSide(view, split, 'debit') + tSide(view, split, 'credit') + '</div><div class="lgd-tots">' + total('debit') + total('credit') + '</div>' +
      '<div class="lgd-count" data-testid="lgd-count">' + root.bkTCountHTML(reply, split) + '</div>' + root.bkTNotesHTML(split, reply.currency);
  }

  function stRow(view, line) {
    var currency = view.reply.currency, byDate = view.sort.by === 'date' && view.sort.dir > 0;
    var amountCell = function (minor) { return '<td class="num">' + (minor || minor === null ? root.esc(root.CBEntryBox.plain(minor, currency)) : '') + '</td>'; };
    return '<tr class="lgd-sl" data-key="' + root.esc(keyOf(line)) + '" data-testid="lgd-line-' + root.esc(line.entry_no || keyOf(line)) + '"><td>' + root.esc(dayWords(line.date)) + '</td><td title="' + root.esc(whole(line)) + '">' + root.esc(name(line, view.reply.lines)) + tag(line, view.reply.lines) + '</td><td class="lgd-oth">' + root.esc(otherWords(line)) + '</td>' +
      amountCell(line.dr_minor) + amountCell(line.cr_minor) + '<td class="num">' + (byDate ? root.esc(root.CBEntryBox.side(line.running_minor, currency)) : '') + '</td></tr>';
  }

  function stCarry(words, date, minor, currency, testid) {
    if (minor === undefined) return '';
    return '<tr class="lgd-carry" data-testid="' + testid + '"><td>' + root.esc(dayWords(date)) + '</td><td colspan="4">' + root.esc(root.tx(words)) + '</td><td class="num">' + root.esc(root.CBEntryBox.side(minor, currency)) + '</td></tr>';
  }

  /** the statement view: lines with a running balance between the two balance rows */
  function sView(view) {
    var reply = view.reply, lines = reply.lines || [];
    var th = function (words, num) { return '<th' + (num ? ' class="num"' : '') + '>' + root.esc(root.tx(words)) + '</th>'; };
    var head = '<tr><th>' + heads(view.sort, [['date', 'Date']]) + '</th><th>' + heads(view.sort, [['name', 'Name']]) + '</th>' + th('Other ledger') +
      '<th class="num">' + heads(view.sort, [['amount', 'Debit']]) + '</th>' + th('Credit', true) + th('Balance', true) + '</tr>';
    var rows = ordered(lines, view.sort).map(function (line) { return stRow(view, line); }).join('');
    var carries = view.sort.by === 'date' && view.sort.dir > 0;
    return '<table class="lgd-st" data-testid="lgd-statement"><thead>' + head + '</thead><tbody>' +
      (carries ? stCarry('Balance b/d', view.range.from, reply.opening_minor, reply.currency, 'lgd-s-bd') : '') + rows +
      (carries ? stCarry('Balance c/d', view.range.to, reply.closing_minor, reply.currency, 'lgd-s-cd') : '') + '</tbody></table>' + (reply.next ? '<p class="lgd-say" data-testid="lgd-partial">' + root.esc(root.bkLgPartialNote(reply)) + '</p>' : '');
  }

  function chart(view, kind, points, words) {
    var currency = view.reply.currency;
    var drawn = root.CBDraw.series(kind, points, { tid: 'lgd-chart', aria: words, currency: currency, fmt: function (minor) { return root.bkMoney(minor, currency); } });
    return '<h3 class="lgd-say">' + root.esc(words) + '</h3><div class="lgd-chart">' + drawn + '</div>';
  }

  /** Columns and Bars: each month's debit and credit, the server's month bands */
  function monthsView(view, kind) {
    var months = view.reply.months;
    if (!months || !months.length) return '<p class="lgd-say">' + root.esc(root.tx('No entries in these dates.')) + '</p>';
    var points = function (key) {
      return months.map(function (band) { return { key: band.month, label: root.bkDvFmt(band.month + '-01', { month: 'short', year: '2-digit' }), value: band[key] }; });
    };
    return chart(view, kind, points('debit_minor'), root.tx('Debit')) + chart(view, kind, points('credit_minor'), root.tx('Credit'));
  }

  function lineView(view) {
    var lines = view.reply.lines || [];
    var points = lines.map(function (line, at) { return { key: keyOf(line) + at, label: dayWords(line.date), value: line.running_minor }; });
    return chart(view, 'line', points, root.tx('Balance after each entry'));
  }

  function html(view) {
    if (!(view.reply.lines || []).length) return '<p class="lgd-say" data-testid="lgd-none">' + root.esc(root.txf('No entries between {from} and {to}.', { from: root.bkDate(view.range.from), to: root.bkDate(view.range.to) })) + '</p>' + (view.form === 'T' ? tView(view) : '');
    if (view.sel.party || view.form === 'S') return sView(view);
    if (view.form === 'C') return monthsView(view, 'columns');
    if (view.form === 'B') return monthsView(view, 'bars');
    return view.form === 'L' ? lineView(view) : tView(view);
  }

  root.CBLedgersViews = { pencil: pencil, html: html, ordered: ordered, name: name, other: otherWords, keyOf: keyOf };
})(typeof window !== 'undefined' ? window : globalThis);
