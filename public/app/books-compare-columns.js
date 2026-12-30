/* app/books-compare-columns.js — the columns of a comparison as they are shown: which periods stand, the quiet lines that say what was left out, and the change cells.
 * ID        BKS005
 * OWNS      CBCompare.leading · trim · note · changeCell · look: added to the chooser's own object, so a page asks one thing
 * CALLED BY the pages that draw compared columns: books-pl-drawn.js · books-bs-drawn.js · books-bs-page.js · books-tb-drawn.js · books-tb-row.js · cap-books-tbline.js · cap-books-plcols.js · place-plmonths.js · books-returns-over.js · books-bank-over.js
 * FLOW      a reply ──▶ trim (periods with nothing in the books left out) ──▶ look / changeCell (each change as the server gives it) ──▶ note
 * ⭐ NO SUM HERE: every figure, change and percent is the server's. Loaded right after books-compare.js, which holds the chooser.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-reports
 * RISK      money
 */
'use strict';
(function (root) {
  /** how many leading columns stand wholly before the books: left out on every report (a gap in the middle stays) */
  function leading(columns) {
    var from = 0;
    while (from < columns.length - 1 && columns[from].before_books) from += 1; /* sum-ok: a count of columns */
    return from;
  }

  /** which columns stand: not the leading ones before the books, not an empty one until "Show" → { kept: their places, nothing: the empty periods in words }.
   *  The newest one always stands: the large figures speak of it, and the list must speak of the same periods. */
  function standing(columns, held, from) {
    var after = columns.map(function (column, at) { return at; }).slice(from);
    var empty = after.filter(function (at) { return held[at].none; });
    if (empty.length === after.length) return { kept: after, nothing: [] };
    var newest = after[after.length - 1], hidden = empty.filter(function (at) { return at !== newest; });
    var kept = root.CBCompare.showsEmpty() ? after : after.filter(function (at) { return hidden.indexOf(at) < 0; });
    return { kept: kept, nothing: hidden.map(function (at) { return held[at].words; }) };
  }

  /** a change is shown only against a period that is on screen: the first shown, and one whose own period before is left out, carry none */
  var SIDES = ['income', 'expense', 'profit'];

  function unseen(kept) {
    return kept.map(function (at, shown) { return shown === 0 || kept[shown - 1] !== at - 1; }); /* sum-ok: the place before */
  }

  /** a column with its change and the reason for none taken off */
  function noChange(column) {
    var out = Object.assign({}, column, { change_why: '' });
    SIDES.forEach(function (side) {
      out[side + '_change_minor'] = null;
      out[side + '_change_bp'] = null;
    });
    return out;
  }

  /** a line (and its ledgers) with only the kept columns, and no change where its period before is not shown */
  function shornLine(line, kept, gone) {
    var out = Object.assign({}, line);
    ['columns_minor', 'columns_change_minor', 'columns_change_bp'].forEach(function (name) {
      if (!out[name]) return;
      out[name] = kept.map(function (at, shown) { return name !== 'columns_minor' && gone[shown] ? null : out[name][at]; });
    });
    if (out.accounts) out.accounts = out.accounts.map(function (account) { return shornLine(account, kept, gone); });
    return out;
  }

  /** the reply without the columns that have nothing in the books: the leading ones before the books, and any other empty one until "Show" is pressed. Nothing is added up: columns are only left out */
  function trim(reply) {
    var columns = reply.columns || [];
    var from = leading(columns);
    var stand = standing(columns, root.CBCompare.seenPl(reply), from);
    var kept = stand.kept, nothing = stand.nothing, gone = unseen(kept);
    var lines = reply.by_line || {};
    var shorn = function (line) { return shornLine(line, kept, gone); };
    return Object.assign({}, reply, {
      columns: kept.map(function (at, shown) { return gone[shown] ? noChange(columns[at]) : columns[at]; }),
      by_line: Object.assign({}, lines, { income: (lines.income || []).map(shorn), expense: (lines.expense || []).map(shorn) }), dropped: from, nothing: nothing
    });
  }

  /** one quiet line */
  var quiet = function (testid, words) {
    return '<div class="muted" data-testid="' + testid + '" style="font-size:12px;margin-top:4px">' + root.esc(words) + '</div>';
  };

  /** the quiet lines under the table: the columns left out, and in words why a period has no change (a dash alone says nothing, above all on a phone) */
  function note(reply, how) {
    var lines = reply.dropped && reply.books_from ? quiet('cmp-begins', root.tx('Your books begin') + ' ' + root.shopDay(reply.books_from)) : '';
    if (reply.nothing && reply.nothing.length) lines += '<div class="muted" data-testid="cmp-nothing" style="font-size:12px;margin-top:4px">' + root.esc(root.tx('Nothing in') + ' ' + reply.nothing.join(', ') + '.') +
      ' <button type="button" class="cbl-tbtn" data-cbsid="CMP035-S01" data-cmp-empty data-testid="cmp-empty">' + root.esc(root.tx(root.CBCompare.showsEmpty() ? 'Hide' : 'Show')) + '</button></div>';
    (reply.columns || []).forEach(function (column) {
      /* the drawn page leaves out the reason for the period still running: its column says "to date" */
      if (column.change_why && !(how && how.plain && column.partial)) lines += quiet('cmp-why', root.CBCompare.heading(Object.assign({}, column, { partial: false, before_books: false }), reply.by) + ': ' + root.tx('no change shown') + ', ' + root.tx(column.change_why));
    });
    return lines;
  }

  /** no amount from the server: a dash, with its reason on a press */
  function noChangeCell(why) {
    return '<td class="num cmp-chg"' + (why ? ' title="' + root.esc(root.tx(why)) + '"' : '') + '>–</td>';
  }

  /** green for better, red for worse, by the sign of the server's figure; none at zero or where neither is better (`costs` null) */
  function toneOf(minor, costs) {
    if (costs === null || Number(minor) === 0) return '';
    return Number(minor) > 0 === !costs ? 'var(--green,#17694a)' : 'var(--red,#8f3a12)'; /* sum-ok: the sign only picks the colour */
  }

  /** the change is the whole figure: there was nothing in the period before */
  function isNew(now, minor) {
    return root.CBCompare.changeKind() === 'pct' && !!now && now === minor;
  }

  /** what the cell says: the percent when "in %" is picked and the server gives one, else the amount (income and expenses inside one year have no percent, and are never left blank) */
  function changeWords(minor, bp, currency, side, now, plain) {
    var sign = Number(minor) > 0 ? '+' : ''; /* sum-ok: a sign, nothing is added */
    if (isNew(now, minor)) return root.esc(root.tx('new'));
    if (root.CBCompare.changeKind() === 'pct' && bp !== null && bp !== undefined) return sign + root.esc(root.bkSharePct(bp));
    return sign + (plain ? root.CBDrawn.figure(minor, currency) : root.bkFig(minor, currency, true)) + (side && Number(minor) !== 0 ? ' ' + side : '');
  }

  /** one change cell. `costs`: more is worse (null: neither good nor bad). `side`: said after the amount (Dr, Cr); `plain`: a drawn page, whose columns carry no money sign, so neither does this */
  function changeCell(minor, bp, currency, costs, why, side, now, plain) {
    if (root.CBCompare.changeKind() === 'none') return '';
    if (minor === null || minor === undefined) return noChangeCell(why);
    var colour = toneOf(minor, costs);
    return '<td class="num cmp-chg"' + (colour ? ' style="color:' + colour + '"' : '') + '>' + changeWords(minor, bp, currency, side, now, plain) + '</td>';
  }

  /** what plcTable is handed when the reply answers a number of periods (reply.count) */
  function look(reply, base) {
    var reasons = (reply.columns || []).map(function (column) { return column.change_why || ''; });
    /* a period with no change at all (the first one, one still running, one before the books) gets no change column; the line under the table says why */
    var shows = (reply.columns || []).map(function (column, at) {
      var figures = [column.income_change_minor, column.expense_change_minor, column.profit_change_minor];
      return figures.every(function (one) { return one === undefined; }) ? at > 0 : figures.some(function (one) { return one !== null && one !== undefined; });
    });
    /* a row's period cells, each with its change cell after it */
    var spread = function (cells, minor, bp, costs, now) {
      return root.CBCompare.arrange(cells.map(function (cell, at) {
        return !shows[at] ? cell : cell + changeCell((minor || [])[at], (bp || [])[at], reply.currency, costs, reasons[at], '', (now || [])[at]);
      })).join('');
    };
    var heads = function (list) {
      return root.CBCompare.arrange(list.map(function (cell, at) { return !shows[at] ? cell : cell + root.CBCompare.changeHead(); })).join('');
    };
    return Object.assign({}, base, { heading: root.CBCompare.heading, change: { spread: spread, heads: heads } });
  }
  Object.assign(root.CBCompare, { leading: leading, trim: trim, note: note, changeCell: changeCell, look: look });
})(typeof window === 'undefined' ? globalThis : window);
