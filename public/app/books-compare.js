/* app/books-compare.js — months, quarters, half years, years or year on year side by side, with the change between them (requirements 14-17, 27 Dec 2026).
 * ID        BKS005
 * OWNS      CBCompare: the row of choices (Compare by · Period, for year on year · How many · Ending; one Compare panel on a phone) · the leading before-books columns left out · what the read asks · a column's heading · the change cells of the columns table
 *           ONE chooser for every report (requirement 17): each report keeps its own choice (`report`: 'pl' the default, 'bs', 'tb'); away from the P&L its menu keys start "cmp_" so they cannot meet the page's own
 * CALLED BY cap-books.js (bkPlQuery, bkPL) · cap-books-plcols.js (bkPlColsPaint, plcTable through `look`) · place-plmonths.js · books-bs-page.js · books-tb-row.js · cap-books-tbline.js
 * FLOW      a pick → bkTab('pl') → GET /pl?by=&count=&last=&every= → plcTable with look → one change column beside each period after the first
 * ⭐ NO SUM HERE: every figure, change and percent is the server's. Behind the switch bookForm('compare'); off = the page as it was.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-reports
 * RISK      money
 */
'use strict';
(function (root) {
  var BY_CHOICES = [['', 'Off'], ['month', 'Months'], ['quarter', 'Quarters'], ['half', 'Half years'], ['year', 'Years'], ['yoy', 'Year on year']];
  var PERIODS = [['month', 'Month'], ['quarter', 'Quarter'], ['half', 'Half year']];
  var PHONE = '(max-width:620px)';
  var COUNTS = ['2', '3', '4', '5', '6', '8', '12'];
  var ENDINGS = 24;
  var KEY_MARK = 'cmp_';
  var REPORTS = [['pl', 'Profit and loss'], ['bs', 'Balance sheet'], ['tb', 'Trial balance']];
  var CHANGES = [['none', 'No change column'], ['amt', 'Change as an amount'], ['pct', 'Change in %']];
  var ORDERS = [['', 'Oldest first'], ['newest', 'Newest first']];
  var chosen = {};
  var shape = { change: 'pct', order: '' }; /* how the columns are shown, one for every report: nothing is asked again for it */
  var stateOf = function (report) {
    var name = report || 'pl';
    if (!chosen[name]) chosen[name] = { by: '', count: '4', every: '', ending: '' };
    return chosen[name];
  };

  var on = function () {
    return !!(root.bookForm && root.bookForm('compare') && root.CBTopRow);
  };
  var active = function (report) {
    return on() && !!stateOf(report).by;
  };
  /** the period word picked ('month' · 'quarter' · 'half' · 'year'), '' when off */
  var byOf = function (report) {
    return stateOf(report).by;
  };

  /** what the report's read is asked: the periods, never dates of the page's own. The balance sheet's read takes no `compare` word */
  function query(report) {
    var state = stateOf(report);
    var asked = { by: state.by, count: state.count };
    if (report !== 'bs') asked.compare = 'none';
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

  function menu(report, key, label, value, pairs) {
    var options = pairs.map(function (pair) { return [pair[0], root.tx(pair[1])]; });
    var marked = report && report !== 'pl' ? KEY_MARK + key : key;
    return { key: marked, label: root.tx(label), value: value, options: options, testid: 'cmp-' + key, plain: true };
  }

  /** the "Compare" box alone (the balance sheet's one day holds only this one) */
  function byMenu(report) {
    var state = stateOf(report);
    return menu(report, 'by', 'Compare', state.every ? 'yoy' : state.by, BY_CHOICES);
  }

  /** find a ledger's line in the table on screen */
  function findMenu() {
    return { key: 'find', label: root.tx('Find'), testid: 'cmp-find', panel: '<input type="search" data-cbsid="CMP035-S01" data-cmp-find data-testid="cmp-find-box" class="inp" style="margin:4px" placeholder="' + root.esc(root.tx('Find a ledger')) + '" aria-label="' + root.esc(root.tx('Find a ledger')) + '">' };
  }

  /** the one bar of every report: Report · Compare and, once picked, Period · How many · Ending · Change · Order · Find */
  function menus(report) {
    var state = stateOf(report);
    var row = [menu(report, 'report', 'Report', report || 'pl', REPORTS), byMenu(report)];
    if (!state.by) return row;
    if (state.every) row.push(menu(report, 'period', 'Period', state.by, PERIODS));
    row.push(menu(report, 'count', 'How many', state.count, COUNTS.map(function (word) { return [word, word]; })));
    var last = menu(report, 'ending', 'Ending', state.ending, []);
    last.options = endings();
    row.push(last, menu(report, 'change', 'Change', shape.change, CHANGES), menu(report, 'order', 'Order', shape.order, ORDERS), findMenu());
    return row;
  }

  /** the period columns in the order picked, each with its own change beside it */
  function arrange(list) {
    return shape.order === 'newest' ? list.slice().reverse() : list;
  }

  /** the head of a change column, nothing where no change column is shown */
  function changeHead() {
    return shape.change === 'none' ? '' : '<th class="num">' + root.esc(root.tx('Change')) + '</th>';
  }

  /** the lines whose first cell holds the words typed; the rest are put out of sight */
  function find(input) {
    var words = String(input.value).trim().toLowerCase();
    var page = root.document.getElementById('bk_body');
    [].forEach.call(page ? page.querySelectorAll('table tbody tr') : [], function (line) {
      var first = line.cells && line.cells[0];
      line.style.display = !words || (first && first.textContent.toLowerCase().indexOf(words) >= 0) ? '' : 'none';
    });
  }
  if (root.document && root.document.addEventListener) root.document.addEventListener('input', function (event) {
    if (event.target && event.target.hasAttribute && event.target.hasAttribute('data-cmp-find')) find(event.target);
  });

  var phone = function () {
    return !!(root.matchMedia && root.matchMedia(PHONE).matches);
  };

  /** on a phone the choices stand in one panel behind "Compare", so the figures start in the first screen */
  function sheet(list) {
    var fields = list.map(function (one) {
      if (one.panel) return one.panel;
      return '<label style="display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px">' + root.esc(one.label) + ' <select data-cbsid="BKS005-S01" data-cmp="' + one.key + '" data-testid="' + one.testid + '">' +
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

  /** year on year: two columns ending at the last finished period */
  function yearOnYear(state, by) {
    state.by = by;
    state.every = 'year';
    state.count = '2';
    state.ending = lastFinished(by);
  }

  /** another report picked in the bar: it opens with the same periods */
  function openReport(from, to) {
    if (to === from) return;
    var state = stateOf(from);
    chosen[to] = { by: state.by, count: state.count, every: state.every, ending: state.ending };
    root.bkTab(to);
  }

  /** a period choice kept in the report's own state → true when the word was one of the chooser's */
  function keepPeriod(state, key, value) {
    if (key === 'by' && value === 'yoy') yearOnYear(state, 'quarter');
    else if (key === 'period') yearOnYear(state, value);
    else if (!Object.prototype.hasOwnProperty.call(state, key)) return false;
    else {
      if (key === 'by' && state.every) leaveYearOnYear(state);
      state[key] = value;
    }
    return true;
  }

  /** back from year on year: the usual four periods ending today */
  function leaveYearOnYear(state) {
    state.every = '';
    state.count = '4';
    state.ending = '';
  }

  /** the chooser's own word of a menu key, null for a key that is the page's (away from the P&L only "cmp_" keys are the chooser's) */
  function ownKey(report, marked) {
    if (String(marked).indexOf(KEY_MARK) === 0) return String(marked).slice(KEY_MARK.length);
    return report === 'pl' ? marked : null;
  }

  /** a choice of the row kept for its report → true when the page is to draw its columns again */
  function choose(report, marked, value) {
    var key = ownKey(report, marked);
    if (key === null) return false; /* the balance sheet's own "period" box is not the chooser's */
    if (key === 'report') {
      openReport(report || 'pl', value);
      return false;
    }
    if (key !== 'change' && key !== 'order') return keepPeriod(stateOf(report), key, value);
    shape[key] = value;
    return true;
  }

  /** a choice on the P&L's own row: kept, and the tab drawn again */
  function pick(key, value) {
    if (choose('pl', key, value)) root.bkTab('pl');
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

  /** how many leading columns stand wholly before the books: left out on every report (a gap in the middle stays) */
  function leading(columns) {
    var from = 0;
    while (from < columns.length - 1 && columns[from].before_books) from += 1; /* sum-ok: a count of columns */
    return from;
  }

  /** the reply without the leading columns that stand wholly before the books. Nothing is added up: columns are only left out */
  function trim(reply) {
    var columns = reply.columns || [];
    var from = leading(columns);
    if (!from) return reply;
    var shorn = function (line) {
      var out = Object.assign({}, line);
      ['columns_minor', 'columns_change_minor', 'columns_change_bp'].forEach(function (name) {
        if (out[name]) out[name] = out[name].slice(from);
      });
      if (out.accounts) out.accounts = out.accounts.map(shorn);
      return out;
    };
    var lines = reply.by_line || {};
    return Object.assign({}, reply, { columns: columns.slice(from), by_line: Object.assign({}, lines, { income: (lines.income || []).map(shorn), expense: (lines.expense || []).map(shorn) }), dropped: from });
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

  /** no amount from the server: a dash, with its reason on a press */
  function noChangeCell(why) {
    return '<td class="num cmp-chg"' + (why ? ' title="' + root.esc(root.tx(why)) + '"' : '') + '>–</td>';
  }

  /** green for better, red for worse, by the sign of the server's figure; none at zero or where neither is better (`costs` null) */
  function toneOf(minor, costs) {
    if (costs === null || Number(minor) === 0) return '';
    return Number(minor) > 0 === !costs ? 'var(--green,#17694a)' : 'var(--red,#8f3a12)'; /* sum-ok: the sign only picks the colour */
  }

  /** what the cell says: the percent when "in %" is picked and the server gives one, else the amount (income and expenses inside one year have no percent, and are never left blank) */
  function changeWords(minor, bp, currency, side) {
    var sign = Number(minor) > 0 ? '+' : ''; /* sum-ok: a sign, nothing is added */
    if (shape.change === 'pct' && bp !== null && bp !== undefined) return sign + root.esc(root.bkSharePct(bp));
    return sign + root.bkFig(minor, currency) + (side && Number(minor) !== 0 ? ' ' + side : '');
  }

  /** one change cell. `costs`: more is worse (null: neither good nor bad). `side`: said after the amount (Dr, Cr) */
  function changeCell(minor, bp, currency, costs, why, side) {
    if (shape.change === 'none') return '';
    if (minor === null || minor === undefined) return noChangeCell(why);
    var colour = toneOf(minor, costs);
    return '<td class="num cmp-chg"' + (colour ? ' style="color:' + colour + '"' : '') + '>' + changeWords(minor, bp, currency, side) + '</td>';
  }

  /** what plcTable is handed when the reply answers a number of periods (reply.count) */
  function look(reply, base) {
    var reasons = (reply.columns || []).map(function (column) { return column.change_why || ''; });
    /* a row's period cells, with its change cell after every period but the first */
    var spread = function (cells, minor, bp, costs) {
      return arrange(cells.map(function (cell, at) {
        return at === 0 ? cell : cell + changeCell((minor || [])[at], (bp || [])[at], reply.currency, costs, reasons[at]);
      })).join('');
    };
    var heads = function (list) {
      return arrange(list.map(function (cell, at) { return at === 0 ? cell : cell + changeHead(); })).join('');
    };
    return Object.assign({}, base, { heading: heading, change: { spread: spread, heads: heads } });
  }

  root.CBCompare = { byMenu: byMenu, arrange: arrange, changeHead: changeHead, find: find, on: on, active: active, query: query, menus: menus, choose: choose, by: byOf, leading: leading, rowHTML: rowHTML, bind: bind, heading: heading, look: look, pick: pick, trim: trim, note: note, changeCell: changeCell, lastFinished: lastFinished, sheet: sheet, phone: phone };
})(typeof window === 'undefined' ? globalThis : window);
