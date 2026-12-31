/* app/books-compare.js — months, quarters, half years, years or year on year side by side, with the change between them (requirements 14-17, 27 Dec 2026).
 * THE FORM  one button, "Compare: 4 months, up to today", and its panel: compare by · how many · up to · what will be seen · change · order (drawing ACCEPTED-pl-simple-1229.html).
 * ID        BKS005
 * OWNS      CBCompare: the one Compare button and its panel · what the read asks · a column's heading (the columns themselves: books-compare-columns.js)
 *           ONE chooser for every report (requirement 17): each report keeps its own choice (`report`: 'pl' the default, 'bs', 'tb'); away from the P&L its menu keys start "cmp_" so they cannot meet the page's own
 * CALLED BY books-returns-over.js · books-bank-over.js · cap-books.js (bkPlQuery, bkPL) · cap-books-plcols.js (bkPlColsPaint, plcTable through `look`) · place-plmonths.js · books-bs-page.js · books-tb-row.js · cap-books-tbline.js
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
  var SPOKEN = { month: 'months', quarter: 'quarters', half: 'half years', year: 'years' };
  var PHONE = '(max-width:620px)';
  var COUNTS = ['2', '3', '4', '5', '6', '8', '12']; /* "How many" on the rows of separate lists (the tax return, bank money) */
  var LEAST = 2, MOST = 12;
  var ENDINGS = 24;
  var KEY_MARK = 'cmp_';
  var REPORTS = [['pl', 'Profit and loss'], ['bs', 'Balance sheet'], ['tb', 'Trial balance'], ['bas', 'Tax return'], ['bank', 'Bank, money in and out']];
  var CHANGES = [['none', 'None'], ['amt', 'Amount'], ['pct', '%']];
  var ROW_CHANGES = [['none', 'No change column'], ['amt', 'Change as an amount'], ['pct', 'Change in %']]; /* the same three, as a button of its own says them */
  var OWN_ROW = { bas: true, bank: true }; /* the reports whose pages stand on a row of separate lists (books-returns-over, books-bank-over); the statements have the one Compare button */
  var STATEMENTS = { pl: true, bs: true, tb: true };
  var ORDERS = [['', 'Oldest first'], ['newest', 'Newest first']];
  var chosen = {};
  var shape = { change: '', order: '', empty: false }; /* how the columns are shown, one for every report: nothing is asked again for it */
  var seenBy = {}; /* per report: the periods of its last read, for "You will see" */
  var stayOpen = false; /* a press inside the panel: the row is drawn again with the panel still open */
  var stateOf = function (report) {
    var name = report || 'pl';
    if (!chosen[name]) chosen[name] = { by: name === 'bank' ? 'month' : '', count: '4', every: '', ending: '', known: {}, hide: [] }; /* the bank's page is a comparison only */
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
    if (report !== 'bs' && report !== 'bank') asked.compare = 'none';
    if (state.ending) asked.last = state.ending;
    if (state.every && state.by !== 'year') asked.every = state.every;
    if (state.hide.length) asked.hide = state.hide.join(',');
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

  /** the chooser's key as the page's row hands it back: its own on the P&L, marked elsewhere so it cannot meet the page's own */
  function keyOf(report, key) {
    return report && report !== 'pl' ? KEY_MARK + key : key;
  }

  /** one separate list of a row of its own (OWN_ROW, and "Show") */
  function menu(report, key, label, value, pairs) {
    var options = pairs.map(function (pair) { return [pair[0], root.tx(pair[1])]; });
    return { key: keyOf(report, key), label: root.tx(label), value: value, options: options, testid: 'cmp-' + key, plain: true };
  }

  /** one choice of the panel: a press is the row's own pick, drawn by the row's one button */
  function choice(report, one) {
    return root.CBTopRow.pickButton({ key: keyOf(report, one.key), value: one.value, words: one.words, chosen: one.chosen === undefined ? null : one.chosen,
      testid: 'cmp-' + (one.tid || one.key + '-' + (one.value || 'none')), off: one.off, hidden: one.hidden, label: one.label && root.tx(one.label) });
  }

  /** choices joined side by side, the chosen one raised */
  function joined(report, key, pairs, value) {
    return '<div class="cmp-seg" role="group">' + pairs.map(function (pair) { return choice(report, { key: key, value: pair[0], words: root.tx(pair[1]), chosen: pair[0] === value }); }).join('') + '</div>';
  }

  function part(title, body, wide) {
    return '<div' + (wide ? ' class="cmp-wide"' : '') + '><h3>' + root.esc(root.tx(title)) + '</h3>' + body + '</div>';
  }

  /** − n + between 2 and 12; year on year holds this year and the last */
  function howMany(report, state) {
    if (state.every) return '<div class="cmp-step"><b>' + root.esc(root.tx('2, this year and last')) + '</b></div>';
    var now = Number(state.count);
    return '<div class="cmp-step">' + choice(report, { key: 'count', value: String(now - 1), words: '−', tid: 'count-down', label: 'One fewer', off: now <= LEAST }) + /* sum-ok: a count of columns */
      '<b data-testid="cmp-count">' + root.esc(state.count) + '</b>' + choice(report, { key: 'count', value: String(now + 1), words: '+', tid: 'count-up', label: 'One more', off: now >= MOST }) + '</div>'; /* sum-ok: a count of columns */
  }

  /** "Up to": the month ends, in the one dropdown (CBTopRow), searched by name */
  function upTo(report, state) {
    var options = endings().map(function (pair) {
      return [pair[0], pair[0] ? pair[1] : root.tx('today')];
    });
    var chosenEnd = options.filter(function (option) { return option[0] === state.ending; })[0] || options[0];
    return root.CBTopRow.dropHtml({ key: keyOf(report, 'ending'), label: root.tx('Up to'), value: state.ending, options: options, testid: 'cmp-ending', plain: true, said: chosenEnd[1] });
  }

  /** the periods the last read answered, a dashed one where the books hold nothing */
  function preview(report) {
    var list = arrange(seenBy[report || 'pl'] || []);
    if (!list.length) return '';
    return part('You will see', '<div class="cmp-pre" data-testid="cmp-pre">' + list.map(function (one) {
      var title = one.none ? one.words + ': ' + root.tx('nothing in the books') : one.words;
      return '<i' + (one.none ? ' class="cmp-none"' : '') + ' title="' + root.esc(title) + '">' + root.esc(one.words) + '</i>';
    }).join('') + '</div>', true);
  }

  var PANEL_CSS = '.cmp-pop{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px;width:min(520px,calc(100vw - 32px));padding:8px}.cmp-pop .cmp-wide{grid-column:1/-1}.cmp-pop h3{margin:0 0 6px;font-size:13px;font-weight:600;color:var(--grey)}' +
    '.cmp-seg{display:flex;flex-wrap:wrap;gap:2px;background:var(--line);border-radius:10px;padding:3px}#bk_body .cmp-seg button,.cmp-seg button{flex:1;min-height:36px;border:0;background:none;border-radius:8px;padding:4px 6px;white-space:nowrap}#bk_body .cmp-seg button[aria-checked=true],.cmp-seg button[aria-checked=true]{background:var(--card,#fff);font-weight:700;color:var(--green-d)}' +
    '.cmp-step{display:flex;align-items:center;background:var(--line);border-radius:10px;padding:3px;min-height:42px}.cmp-step button{width:44px;min-height:36px}.cmp-step b{flex:1;text-align:center}.cmp-pop .cbl-anchor>button{width:100%;min-height:42px;text-align:start}' +
    '.cmp-pre{display:flex;gap:5px;overflow:hidden}.cmp-pre i{flex:1;min-width:0;font-style:normal;font-size:12px;text-align:center;padding:6px 2px;border-radius:7px;background:var(--green-t);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cmp-pre i.cmp-none{background:none;border:1px dashed var(--line-3,#bbb);color:var(--grey)}' +
    '@media(max-width:620px){.cbl.cbtr:not(#_) .cbtr-panel:has(.cmp-pop){position:fixed;inset-inline:8px;top:auto;bottom:8px;width:auto;max-width:none;max-height:70vh;overflow:auto}.cmp-pop{width:auto}.titlebar:has(.cmp-pop){backdrop-filter:none}}'; /* the blur of the page's title line would hold the sheet inside that line, out of reach above the screen */

  /** true where the report's page is the drawn one, not the older view */
  function drawn(report) {
    return !!(root.CB_BOOKS_DRAWN && root.CBViewDoor && !root.CBViewDoor.isOlder(report || 'pl'));
  }

  /** what the panel holds: only "Compare by" while nothing is compared */
  function panelHTML(report) {
    var state = stateOf(report), body = part('Compare by', joined(report, 'by', BY_CHOICES, state.every ? 'yoy' : state.by), true);
    if (state.every) body += part('Of which', joined(report, 'period', PERIODS, state.by), true);
    if (state.by) body += part('How many', howMany(report, state)) + part('Up to', upTo(report, state)) + preview(report) +
      part('Change between them', joined(report, 'change', CHANGES, changeKind())) + part('Order', joined(report, 'order', ORDERS, shape.order));
    /* the older view keeps its two other reports here; the drawn pages have them where they belong (the Bank page, Period end) */
    var others = drawn(report) ? [] : reportChoices().filter(function (pair) { return OWN_ROW[pair[0]]; });
    if (others.length) body += part('Report', '<div class="cmp-seg">' + others.map(function (pair) { return choice(report, { key: 'report', value: pair[0], words: root.tx(pair[1]) }); }).join('') + '</div>', true);
    return '<style>' + PANEL_CSS + '</style><div class="cmp-pop" data-testid="cmp-panel">' + body + '</div>';
  }

  /** the button's words: "Compare: 4 months, up to today" */
  function saying(report) {
    var state = stateOf(report);
    if (!state.by) return root.tx('Compare') + ': ' + root.tx('off');
    var what = state.every ? root.tx('year on year') : state.count + ' ' + root.tx(SPOKEN[state.by]);
    var listed = endings().filter(function (pair) { return pair[0] && pair[0] === state.ending; })[0]; /* the words of the "Up to" list itself */
    var until = listed ? listed[1] : root.tx('today');
    return root.tx('Compare') + ': ' + what + ', ' + root.tx('up to') + ' ' + until;
  }

  /** the one Compare button of a report's row */
  function byMenu(report) {
    return { key: keyOf(report, 'panel'), label: saying(report), panel: panelHTML(report), testid: 'cmp-by', open: stayOpen };
  }

  /** find a ledger's line in the table on screen */
  function findMenu() {
    return { key: 'find', label: root.tx('Find'), testid: 'cmp-find', panel: '<input type="search" data-cbsid="CMP035-S01" data-cmp-find data-testid="cmp-find-box" class="inp" style="margin:4px" placeholder="' + root.esc(root.tx('Find a ledger')) + '" aria-label="' + root.esc(root.tx('Find a ledger')) + '">' };
  }

  /** "Show": a tick a period. An unticked one is not read, so each change is from the period shown before it, and the box says so */
  function showMenu(report, state) {
    var all = Object.keys(state.known).sort();
    var off = all.filter(function (from) { return state.hide.indexOf(from) >= 0; }).length; /* sum-ok: a count of ticks, no money */
    var said = off ? root.txf('{shown} of {all} shown · change from the one shown before', { shown: all.length - off, all: all.length }) : 'all shown'; /* sum-ok: a count of periods, no money */
    return menu(report, 'hide', 'Show', '', [['', said]].concat(all.map(function (from) { return [from, (state.hide.indexOf(from) >= 0 ? '' : '✓ ') + state.known[from]]; })));
  }

  /** a period ticked or unticked */
  function tick(state, from) {
    var at = state.hide.indexOf(from);
    if (at >= 0) state.hide.splice(at, 1);
    else if (from) state.hide.push(from);
    return !!from;
  }

  /** the rows of separate lists (tax return, bank money): Compare and, once picked, Period (year on year) · How many · Ending · Show. Compare is a plain list here: the one box would show these choices twice */
  function periodMenus(report) {
    var state = stateOf(report);
    var row = [menu(report, 'by', 'Compare', state.every ? 'yoy' : state.by, BY_CHOICES)];
    if (!state.by) return row;
    if (state.every) row.push(menu(report, 'period', 'Period', state.by, PERIODS));
    row.push(menu(report, 'count', 'How many', state.count, COUNTS.map(function (word) { return [word, word]; })));
    var last = menu(report, 'ending', 'Ending', state.ending, []);
    last.options = endings();
    row.push(last);
    if (Object.keys(state.known).length > 1) row.push(showMenu(report, state));
    return row;
  }

  /** the return's line in the Report list, in the pack's words: the tax "for the" return, or the return's own name where it already says the tax */
  function returnLabel() {
    var name = typeof root.returnWordNow === 'function' ? root.returnWordNow() : '';
    var tax = typeof root.packTaxWord === 'function' && typeof root.shopReg === 'function' ? root.packTaxWord(root.shopReg()) : '';
    if (!name) return 'Tax return';
    return tax && name.indexOf(tax) < 0 ? root.txf('{tax} for the {name}', { tax: tax, name: name }) : name;
  }

  /** the reports the list offers: the tax return is left out where it is not read from the books */
  function reportChoices() {
    var none = (root.CBTaxReg && root.CBTaxReg.known() === false) || (typeof root.peReturnFromRail === 'function' && root.peReturnFromRail());
    return REPORTS.filter(function (pair) { return !(pair[0] === 'bas' && none); }).map(function (pair) { return pair[0] === 'bas' ? ['bas', returnLabel()] : pair; });
  }

  /** the one bar of a report: for the statements the Compare button and, once picked, Find; for the tax return and bank money the row their pages stand on */
  function menus(report) {
    if (!OWN_ROW[report]) {
      var one = [byMenu(report)];
      if (stateOf(report).by && !drawn(report)) one.push(findMenu()); /* a drawn page has Find on its line, always */
      return one;
    }
    var row = [menu(report, 'report', 'Report', report, reportChoices())].concat(periodMenus(report));
    if (stateOf(report).by) row.push(menu(report, 'change', 'Change', changeKind(), ROW_CHANGES), menu(report, 'order', 'Order', shape.order, ORDERS), findMenu());
    return row;
  }

  /** the periods of a report's read, kept for the panel: `none(column, at)` says the books hold nothing there */
  function seen(report, columns, by, none) {
    var state = stateOf(report);
    (columns || []).forEach(function (column) {
      var from = column.from || column.start;
      if (from) state.known[from] = column.label || heading({ from: from, to: column.to || column.as_at || column.end }, by || state.by);
    });
    seenBy[report] = (columns || []).map(function (column, at) {
      var words = column.words || column.label || heading(Object.assign({}, column, { partial: false, before_books: false }), by);
      return { words: words, none: !!(column.before_books || (none && none(column, at))) };
    });
  }

  /** the P&L's: a column no ledger has a figure in */
  function seenPl(reply) {
    var lines = reply.by_line || {};
    var accounts = [].concat.apply([], [].concat(lines.income || [], lines.expense || []).map(function (line) { return line.accounts || []; }));
    seen('pl', reply.columns, reply.by, function (column, at) {
      return accounts.length > 0 && !accounts.some(function (account) { return (account.columns_minor || [])[at]; });
    });
    return seenBy.pl;
  }

  /** how a change is said: as picked; not picked, the amount on a drawn page (no percent has a base in a first year) and the percent on the older view */
  function changeKind() {
    if (shape.change) return shape.change;
    return root.BK && STATEMENTS[root.BK.tab] && drawn(root.BK.tab) ? 'amt' : 'pct';
  }

  /** the period columns in the order picked, each with its own change beside it */
  function arrange(list) {
    return shape.order === 'newest' ? list.slice().reverse() : list;
  }

  /** the head of a change column, nothing where no change column is shown */
  function changeHead() {
    return changeKind() === 'none' ? '' : '<th class="num">' + root.esc(root.tx('Change')) + '</th>';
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

  /** a row of the chooser's menus, one panel on a phone */
  function barHTML(list) {
    return '<span data-testid="cmp-bar">' + root.CBTopRow.html({ testid: 'cmp-row', menus: phone() ? sheet(list) : list }) + '</span>';
  }

  function rowHTML() {
    return on() ? barHTML(menus()) : '';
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
    stayOpen = false; /* the press was inside the box: the page that opens has it closed */
    var state = stateOf(from);
    chosen[to] = { by: state.by || (to === 'bank' ? 'month' : ''), count: state.count, every: state.every, ending: state.ending, known: {}, hide: [] }; /* the bank's page is a comparison only: it opens on months */
    if (to === 'bank') root.CBBankOver.open();
    else root.bkTab(to === 'bas' ? 'gstclose' : to);
  }

  /** a period choice kept in the report's own state → true when the word was one of the chooser's */
  function keepPeriod(state, key, value) {
    if (key === 'hide') return tick(state, value);
    if (Object.prototype.hasOwnProperty.call(state, key) || key === 'period') { state.known = {}; state.hide = []; } /* other periods: the ticks start again */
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
    if (key === 'report') { openReport(report || 'pl', value); return false; }
    if (key !== 'change' && key !== 'order') return keepPeriod(stateOf(report), key, value);
    shape[key] = value;
    return true;
  }

  /** a choice on the P&L's own row: kept, and the tab drawn again */
  function pick(key, value) {
    if (choose('pl', key, value)) root.bkTab('pl');
  }

  /** the row's presses, bound again at each paint; `picked(key, value)` for a page that is not the profit and loss */
  function bind(box, picked) {
    var onPick = picked || pick;
    var bar = box && box.querySelector && box.querySelector('[data-testid=cmp-row]');
    if (!bar) return;
    root.CBTopRow.bind(bar, { pick: onPick, remove: function () {} });
    bar.addEventListener('change', function (event) {
      var key = event.target.getAttribute && event.target.getAttribute('data-cmp');
      if (key) onPick(key, event.target.value);
    });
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
    if (by !== 'month' && from.slice(0, 7) !== to.slice(0, 7)) words = monthOf(from) + (from.slice(0, 4) === to.slice(0, 4) ? '' : ' ' + from.slice(0, 4)) + ' – ' + end; /* a column of one month is said as that month */
    if (column.before_books) return words + ' · ' + root.tx('before your books');
    return column.partial ? words + ' · ' + root.tx('to date') : words;
  }

  /** inside the panel the row stays open over a redraw; "Show" brings the empty columns back */
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('click', function (event) {
      var at = event.target && event.target.closest ? event.target : null;
      if (!at) return;
      stayOpen = !!at.closest('.cmp-pop');
      if (!at.closest('[data-cmp-empty]')) return;
      shape.empty = !shape.empty;
      root.bkTab('pl');
    }, true);
    root.document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') stayOpen = false;
    }, true);
  }

  root.CBCompare = { seen: seen, periodMenus: periodMenus, barHTML: barHTML, seenPl: seenPl, byMenu: byMenu, arrange: arrange, changeHead: changeHead, find: find, on: on, active: active, query: query, menus: menus, choose: choose, by: byOf, rowHTML: rowHTML, bind: bind, heading: heading, pick: pick, changeKind: changeKind, showsEmpty: function () { return shape.empty; }, lastFinished: lastFinished, phone: phone, sheet: sheet };
})(typeof window === 'undefined' ? globalThis : window);
