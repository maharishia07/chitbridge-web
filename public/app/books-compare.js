/* app/books-compare.js — months, quarters, half years, years or year on year side by side, with the change between them (requirements 14-17, 27 Dec 2026).
 * ID        BKS005
 * OWNS      CBCompare: the row of choices (Compare by · How many · Ending · Columns) · what the read asks · a column's heading · the change cells of the columns table
 * CALLED BY cap-books.js (bkPlQuery, bkPL) · cap-books-plcols.js (bkPlColsPaint, plcTable through `look`) · place-plmonths.js
 * FLOW      a pick → bkTab('pl') → GET /pl?by=&count=&last=&every= → plcTable with look → one change column beside each period after the first
 * ⭐ NO SUM HERE: every figure, change and percent is the server's. Behind the switch bookForm('compare'); off = the page as it was.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-reports
 * RISK      money
 */
'use strict';
(function (root) {
  var BYS = [['', 'Off'], ['month', 'Months'], ['quarter', 'Quarters'], ['half', 'Half years'], ['year', 'Years']];
  var COUNTS = ['2', '3', '4', '5', '6', '8', '12'];
  var MODES = [['', 'One after another'], ['year', 'Same period each year']];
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
    var row = [menu('by', 'Compare by', state.by, BYS)];
    if (!state.by) return row;
    row.push(menu('count', 'How many', state.count, COUNTS.map(function (word) { return [word, word]; })));
    var last = menu('ending', 'Ending', state.ending, []);
    last.options = endings();
    row.push(last);
    if (state.by !== 'year') row.push(menu('every', 'Columns', state.every, MODES));
    return row;
  }

  function rowHTML() {
    return on() ? '<span data-testid="cmp-bar">' + root.CBTopRow.html({ testid: 'cmp-row', menus: menus() }) + '</span>' : '';
  }

  function pick(key, value) {
    if (!Object.prototype.hasOwnProperty.call(state, key)) return;
    state[key] = value;
    root.bkTab('pl');
  }

  /** the row's presses, bound again at each paint */
  function bind(box) {
    var bar = box && box.querySelector && box.querySelector('[data-testid=cmp-row]');
    if (bar) root.CBTopRow.bind(bar, { pick: pick, remove: function () {} });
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

  root.CBCompare = { on: on, active: active, query: query, rowHTML: rowHTML, bind: bind, heading: heading, look: look, pick: pick };
})(typeof window === 'undefined' ? globalThis : window);
