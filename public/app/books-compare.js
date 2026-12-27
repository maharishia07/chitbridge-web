/* app/books-compare.js — months, quarters, half years, years or year on year side by side, with the change between them (requirements 14-17, 27 Dec 2026).
 * ID        BKS005
 * OWNS      CBCompare: the row of choices (Compare by · Period, for year on year · How many · Ending; one Compare panel on a phone) · the leading before-books columns left out · what the read asks · a column's heading · the change cells of the columns table
 * CALLED BY cap-books.js (bkPlQuery, bkPL) · cap-books-plcols.js (bkPlColsPaint, plcTable through `look`) · place-plmonths.js
 * FLOW      a pick → bkTab('pl') → GET /pl?by=&count=&last=&every= → plcTable with look → one change column beside each period after the first
 * ⭐ NO SUM HERE: every figure, change and percent is the server's. Behind the switch bookForm('compare'); off = the page as it was.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-reports
 * RISK      money
 */
'use strict';
(function (root) {
  var BYS = [['', 'Off'], ['month', 'Months'], ['quarter', 'Quarters'], ['half', 'Half years'], ['year', 'Years'], ['yoy', 'Year on year']];
  var PERIODS = [['month', 'Month'], ['quarter', 'Quarter'], ['half', 'Half year']];
  var PHONE = '(max-width:620px)';
  var COUNTS = ['2', '3', '4', '5', '6', '8', '12'];
  var ENDINGS = 24;
  var state = { by: '', count: '4', every: '', ending: '' };

  var on = function () {
    return !!(root.bookForm && root.bookForm('compare') && root.CBTopRow);
  };
  var active = function () {
    return on() && !!state.by;
  };

  /** what GET /pl is asked: the periods, never dates of the page's own */
  function query() {
    var asked = { by: state.by, count: state.count, compare: 'none' };
    if (state.ending) asked.last = state.ending;
    if (state.every && state.by !== 'year') asked.every = state.every;
    return asked;
  }

  /** the month ends a comparison can stop at, newest first, after "today" */
  function endings() {
    var today = root.bkToday(),
      list = [['', root.tx('Today')]];
    var year = Number(today.slice(0, 4)),
      month = Number(today.slice(5, 7)) - 1; /* sum-ok: a count of months, no money */
    for (var back = 1; back <= ENDINGS; back++) {
      var end = new Date(Date.UTC(year, month - back + 1, 0)).toISOString().slice(0, 10); /* sum-ok: the last day of a month, no money */
      list.push([end, root.monthNames('short')[Number(end.slice(5, 7)) - 1] + ' ' + end.slice(0, 4)]);
    }
    return list;
  }

  function menu(key, label, value, pairs) {
    var options = pairs.map(function (pair) { return [pair[0], root.tx(pair[1])]; });
    return { key: key, label: root.tx(label), value: value, options: options, testid: 'cmp-' + key, plain: true };
  }

  function menus() {
    var row = [menu('by', 'Compare by', state.every ? 'yoy' : state.by, BYS)];
    if (!state.by) return row;
    if (state.every) row.push(menu('period', 'Period', state.by, PERIODS));
    row.push(menu('count', 'How many', state.count, COUNTS.map(function (word) { return [word, word]; })));
    var last = menu('ending', 'Ending', state.ending, []);
    last.options = endings();
    row.push(last);
    return row;
  }

  var phone = function () {
    return !!(root.matchMedia && root.matchMedia(PHONE).matches);
  };

  /** on a phone the choices stand in one panel behind "Compare", so the figures start in the first screen */
  function sheet(list) {
    var fields = list.map(function (one) {
      return '<label style="display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px">' + root.esc(one.label) + ' <select data-cmp="' + one.key + '" data-testid="' + one.testid + '">' +
        one.options.map(function (option) {
          return '<option value="' + root.esc(option[0]) + '"' + (option[0] === one.value ? ' selected' : '') + '>' + root.esc(option[1]) + '</option>';
        }).join('') + '</select></label>';
    }).join('');
    return [{ key: 'sheet', label: root.tx('Compare'), panel: fields, testid: 'cmp-sheet' }];
  }

  function rowHTML() {
    return on() ? '<span data-testid="cmp-bar">' + root.CBTopRow.html({ testid: 'cmp-row', menus: phone() ? sheet(menus()) : menus() }) + '</span>' : '';
  }

  /** year on year starts at the last FINISHED month or quarter: a period still running has no change to show. A half year stands at today (its ends differ by country) */
  function lastFinished(by) {
    if (by !== 'month' && by !== 'quarter') return '';
    var today = root.bkToday();
    var month = Number(today.slice(5, 7)) - 1; /* sum-ok: a count of months, no money */
    var back = by === 'quarter' ? month - (month % 3) : month; /* sum-ok: months to the quarter's start */
    return new Date(Date.UTC(Number(today.slice(0, 4)), back, 0)).toISOString().slice(0, 10); /* sum-ok: the day before, a date */
  }

  function yearOnYear(by) {
    state.by = by;
    state.every = 'year';
    state.count = '2';
    state.ending = lastFinished(by);
  }

  function pick(key, value) {
    if (key === 'by' && value === 'yoy') yearOnYear('quarter');
    else if (key === 'period') yearOnYear(value);
    else if (!Object.prototype.hasOwnProperty.call(state, key)) return;
    else {
      if (key === 'by' && state.every) {
        state.every = '';
        state.count = '4';
        state.ending = '';
      }
      state[key] = value;
    }
    root.bkTab('pl');
  }

  /** the row's presses, bound again at each paint */
  function bind(box) {
    var bar = box && box.querySelector && box.querySelector('[data-testid=cmp-row]');
    if (!bar) return;
    root.CBTopRow.bind(bar, { pick: pick, remove: function () {} });
    bar.addEventListener('change', function (event) {
      var key = event.target.getAttribute && event.target.getAttribute('data-cmp');
      if (key) pick(key, event.target.value);
    });
  }

  /** the reply without the leading columns that stand wholly before the books (a gap in the middle stays). Nothing is added up: columns are only left out */
  function trim(reply) {
    var columns = reply.columns || [];
    var from = 0;
    while (from < columns.length - 1 && columns[from].before_books) from += 1; /* sum-ok: a count of columns */
    if (!from) return reply;
    var cut = function (line) {
      var out = Object.assign({}, line);
      ['columns_minor', 'columns_change_minor', 'columns_change_bp'].forEach(function (name) {
        if (out[name]) out[name] = out[name].slice(from);
      });
      if (out.accounts) out.accounts = out.accounts.map(cut);
      return out;
    };
    var lines = reply.by_line || {};
    return Object.assign({}, reply, { columns: columns.slice(from), by_line: Object.assign({}, lines, { income: (lines.income || []).map(cut), expense: (lines.expense || []).map(cut) }), dropped: from });
  }

  var quiet = function (testid, words) {
    return '<div class="muted" data-testid="' + testid + '" style="font-size:12px;margin-top:4px">' + root.esc(words) + '</div>';
  };

  /** the quiet lines under the table: the columns left out, and in words why a period has no change (a dash alone says nothing, above all on a phone) */
  function note(reply) {
    var lines = reply.dropped && reply.books_from ? quiet('cmp-begins', root.tx('Your books begin') + ' ' + root.shopDay(reply.books_from)) : '';
    (reply.columns || []).forEach(function (column) {
      if (column.change_why) lines += quiet('cmp-why', heading(Object.assign({}, column, { partial: false, before_books: false }), reply.by) + ': ' + root.tx('no change shown') + ', ' + root.tx(column.change_why));
    });
    return lines;
  }

  /** on a phone the table opens at its newest period */
  function newest(box) {
    var wide = phone() && box && box.querySelector && box.querySelector('[data-testid=pl-cols-table]');
    if (wide && wide.parentElement) wide.parentElement.scrollLeft = wide.parentElement.scrollWidth;
  }

  var monthOf = function (day) {
    return root.monthNames('short')[Number(day.slice(5, 7)) - 1];
  };

  /** "Sep 2026" · "Jul – Sep 2026" · "Jul 2025 – Jun 2026", and what is special about the column */
  function heading(column, by) {
    var from = String(column.from),
      to = String(column.to),
      end = monthOf(to) + ' ' + to.slice(0, 4);
    var words = end;
    if (by !== 'month') words = monthOf(from) + (from.slice(0, 4) === to.slice(0, 4) ? '' : ' ' + from.slice(0, 4)) + ' – ' + end;
    if (column.before_books) return words + ' · ' + root.tx('before your books');
    return column.partial ? words + ' · ' + root.tx('to date') : words;
  }

  /** one change cell: the server's amount and percent; where it gives none, a dash that says why. `costs`: more is worse */
  function changeCell(minor, bp, currency, costs, why) {
    if (minor === null || minor === undefined) return '<td class="num cmp-chg"' + (why ? ' title="' + root.esc(root.tx(why)) + '"' : '') + '>–</td>';
    var up = Number(minor) > 0; /* sum-ok: the sign of the server's figure picks the mark, nothing is added */
    var colour = Number(minor) === 0 ? '' : up === !costs ? 'var(--green,#17694a)' : 'var(--red,#8f3a12)'; /* sum-ok: a zero test */
    var percent = bp === null || bp === undefined ? '' : ' <small>' + root.esc(root.bkSharePct(bp)) + '</small>';
    return '<td class="num cmp-chg"' + (colour ? ' style="color:' + colour + '"' : '') + '>' + (up ? '+' : '') + root.bkFig(minor, currency) + percent + '</td>';
  }

  /** what plcTable is handed when the reply answers a number of periods (reply.count) */
  function look(reply, base) {
    var why = (reply.columns || []).map(function (column) { return column.change_why || ''; });
    /* a row's period cells, with its change cell after every period but the first */
    var spread = function (cells, minor, bp, costs) {
      return cells.map(function (cell, at) {
        return at === 0 ? cell : cell + changeCell((minor || [])[at], (bp || [])[at], reply.currency, costs, why[at]);
      }).join('');
    };
    var heads = function (list) {
      return list.map(function (cell, at) { return at === 0 ? cell : cell + '<th class="num">' + root.esc(root.tx('Change')) + '</th>'; }).join('');
    };
    return Object.assign({}, base, { heading: heading, change: { spread: spread, heads: heads } });
  }

  root.CBCompare = { on: on, active: active, query: query, rowHTML: rowHTML, bind: bind, heading: heading, look: look, pick: pick, trim: trim, note: note, newest: newest };
})(typeof window === 'undefined' ? globalThis : window);
