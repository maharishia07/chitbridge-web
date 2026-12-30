/* app/books-returns-over.js — BAS / GST / VAT RETURNS SIDE BY SIDE (requirement 17): the last returns ending at the one on the page, box by box, with the change from each to the next.
 * ID        BKS040
 * OWNS      CBReturnsOver.mount(host, answer) — the reports' own chooser on the return page and, once picked, the table · CBReturnsOver.menus(answer) · CBReturnsOver.tableHTML(columns, currency)
 * CALLED BY app/cap-period.js (peReturnPaint), once the return is drawn
 * FLOW      a pick → GET /api/books/returns?period=&count= → by_period.columns → one column each, one row per box, a change column beside each after the first
 * ⭐ ONE CHOOSER: app/books-compare.js (CBCompare, the profit and loss's own). A return fixes two of its choices and says so in the list: the step is the return's own period, and "Ending" is the return picked.
 * ⭐ NO SUM HERE: every figure and change is the server's. A lodged return shows the net its close stored; its boxes only where the server says they agree with it, else empty, with the reason under the table.
 *   Behind the switch bookForm('compare'); off = the page as it was.
 * CARD      14-accounting/books
 * OWNER     cb-reports
 * RISK      money
 */
'use strict';
(function (root) {
  var STEP_WORDS = { month: 'Months', quarter: 'Quarters' };
  var turn = 0; /* a slower earlier answer never paints over a later pick */

  var cellOf = function (minor, currency) {
    return minor === null || minor === undefined ? '–' : root.esc(root.bkMoney(minor, currency));
  };

  /** the step of the comparison is the return's own: three months is a quarter, anything shorter counts in months */
  function stepOf(period) {
    var at = function (day) { return Number(String(day).slice(0, 4)) * 12 + Number(String(day).slice(5, 7)); }; /* sum-ok: a count of months, no money */
    return at(period.end) - at(period.start) === 2 ? 'quarter' : 'month'; /* sum-ok: months between, no money */
  }

  /** how many years the server's own period table holds for the return on the page (those that began on the same day) */
  function yearsHeld(answer) {
    var day = String(answer.period.start).slice(5);
    return (answer.periods || []).filter(function (item) { return String(item.start).slice(5) === day && item.end <= answer.period.end; }).length; /* sum-ok: a count of years held, no money */
  }

  /** the reports' chooser with what a return fixes said in its own lists: the step, and the return the comparison ends at */
  function menus(answer) {
    var step = stepOf(answer.period);
    var yearOnYear = yearsHeld(answer) > 1 ? ['yoy', root.tx('Year on year')] : ['one-year', root.tx('Year on year: only one year is held')];
    var by = [['', root.tx('Off')], [step, root.tx(STEP_WORDS[step]) + ' · ' + root.tx('your return periods')], yearOnYear];
    var endings = (answer.periods || [answer.period]).slice().sort(function (one, two) { return one.end < two.end ? 1 : -1; }).map(function (item) { return [item.period, item.label || item.period]; });
    return root.CBCompare.menus('bas').filter(function (menu) { return menu.key !== 'cmp_period'; }).map(function (menu) {
      if (menu.key === 'cmp_by') return Object.assign({}, menu, { options: by, value: menu.value === 'yoy' || !menu.value ? menu.value : step });
      if (menu.key === 'cmp_ending') return Object.assign({}, menu, { options: endings, value: answer.period.period });
      return menu;
    });
  }

  /** every box of any column, in the order first met */
  function boxList(columns) {
    var seen = {},
      list = [];
    columns.forEach(function (column) {
      (column.boxes || []).forEach(function (box) {
        if (seen[box.code]) return;
        seen[box.code] = true;
        list.push({ code: String(box.code), label: box.label || '' });
      });
    });
    return list;
  }

  var amountOf = function (column, code) {
    var box = (column.boxes || []).filter(function (one) { return String(one.code) === code; })[0];
    return box ? box.amount_minor : null;
  };

  /** the period's words, "before your books" where it is, and under them "Lodged 21 Oct 2025" where the return was closed */
  function headOf(column) {
    var lodged = column.lodged ? '<div class="muted" style="font-weight:400">' + root.esc(root.tx('Lodged') + ' ' + root.shopDay(String(column.lodged.closed_at).slice(0, 10))) + '</div>' : '';
    var words = (column.label || column.period) + (column.before_books ? ' · ' + root.tx('before your books') : '');
    return '<th class="num">' + root.esc(words) + lodged + '</th>';
  }

  /** why a lodged column reads as it does, in words; '' for an open one */
  function reason(column, currency) {
    if (column.boxes_note === 'agreed') return root.tx('boxes from the books, they agree with what was lodged');
    if (column.boxes_note === 'changed') return root.tx('the books changed after lodging');
    if (column.boxes_note !== 'not_kept') return '';
    if (column.net_minor === null || column.net_minor === undefined) return root.tx('The boxes of this return were not kept.');
    return root.txf('Lodged net {amount}. The boxes of this return were not kept.', { amount: root.bkMoney(column.net_minor, currency) });
  }

  /** one line: its figure in each column and, after every column but the first, the change the server sent for it */
  function lineHTML(columns, currency, line) {
    var cells = columns.map(function (column, at) {
      var figure = '<td class="num">' + cellOf(line.figure(column), currency) + '</td>';
      if (!at) return figure;
      var move = line.move(column) || {};
      return figure + root.CBCompare.changeCell(move.change_minor, move.change_bp, currency, line.costs, column.change_why);
    });
    return '<tr data-testid="' + line.testid + '"' + (line.total ? ' style="font-weight:700"' : '') + '><td>' + line.words + '</td>' + root.CBCompare.arrange(cells).join('') + '</tr>';
  }

  /** the lines of the table: the boxes, then what is to pay (more tax to pay is the worse way; a box by itself is neither) */
  function linesOf(columns) {
    var lines = boxList(columns).map(function (box) {
      return { testid: 'rov-box-' + root.esc(box.code), words: '<b class="mono">' + root.esc(box.code) + '</b> ' + root.esc(box.label), costs: null,
        figure: function (column) { return amountOf(column, box.code); }, move: function (column) { return (column.box_changes || {})[box.code]; } };
    });
    var word = (typeof root.packTaxWord === 'function' && typeof root.shopReg === 'function' && root.packTaxWord(root.shopReg())) || root.tx('Tax'); /* the pack's own word */
    lines.push({ testid: 'rov-net', words: root.esc(root.txf('{tax} to pay', { tax: word })) + ' <small class="muted">' + root.esc(root.tx('a minus is a refund')) + '</small>', costs: true, total: true,
      figure: function (column) { return column.net_minor; }, move: function (column) { return { change_minor: column.net_change_minor, change_bp: column.net_change_bp }; } });
    return lines;
  }

  function headRow(columns) {
    var cells = columns.map(function (column, at) { return headOf(column) + (at ? root.CBCompare.changeHead() : ''); });
    return '<tr><th>' + root.esc(root.tx('Box')) + '</th>' + root.CBCompare.arrange(cells).join('') + '</tr>';
  }

  /** a column a return, a row a box, what is to pay under them, and why a lodged one shows no boxes */
  function tableHTML(columns, currency) {
    var across = columns.length * 2; /* sum-ok: a count of cells, no money */
    var body = '<tr><td colspan="' + across + '" class="muted">' + root.esc(root.tx('For the period')) + '</td></tr>' +
      linesOf(columns).map(function (line) { return lineHTML(columns, currency, line); }).join('');
    var notes = columns.map(function (column) {
      var words = reason(column, currency);
      return words ? '<div class="muted" data-testid="rov-why" style="font-size:12px">' + root.esc((column.label || column.period) + ': ' + words) + '</div>' : '';
    }).join('');
    var spans = columns.map(function (column) { return { from: column.start, to: column.end, change_why: column.change_why }; });
    var step = columns.length ? stepOf({ start: columns[0].start, end: columns[0].end }) : 'quarter';
    return '<div style="overflow-x:auto"><table class="bktab" style="width:100%;border-collapse:collapse;font-size:var(--fs-1)" data-testid="rov-table"><thead>' + headRow(columns) + '</thead><tbody>' + body + '</tbody></table></div>' + notes + root.CBCompare.note({ columns: spans, by: step });
  }

  /** a comparison is the page: what stands for one return under it (CSS .rov-on ~ *) is away until "Compare: off"; coming back, the list measures its room again */
  function only(box, comparing) {
    var was = box.classList.contains('rov-on');
    box.classList.toggle('rov-on', comparing);
    if (was && !comparing) root.dispatchEvent(new root.Event('resize'));
  }

  /** reads the returns picked and paints their table; nothing while the comparison is off */
  async function fill(box, answer) {
    var place = box.querySelector('[data-rov-table]');
    var mine = ++turn;
    only(box, root.CBCompare.active('bas'));
    if (!root.CBCompare.active('bas')) {
      place.innerHTML = '';
      return;
    }
    try {
      var asked = root.CBCompare.query('bas'), query = Object.assign(root.peReturnQuery(), { period: answer.period.period, count: asked.count });
      if (asked.hide) query.hide = asked.hide;
      if (asked.every) query.every = asked.every;
      var reply = await root.api('perReturn', { query: query });
      var columns = (reply.by_period && reply.by_period.columns) || [];
      if (mine !== turn) return;
      place.innerHTML = tableHTML(columns, reply.currency);
      root.CBCompare.seen('bas', columns);
      bar(box, answer);
    } catch (failure) {
      if (mine === turn) place.innerHTML = '<div class="pe-bad">' + root.bkErr(failure) + '</div>';
    }
  }

  /** the chooser and the table */
  function paint(box, answer) {
    box.innerHTML = '<div data-rov-bar></div><div data-rov-table></div>';
    bar(box, answer);
    fill(box, answer);
  }

  /** the chooser's row; drawn again once the columns are read, for its "Show" ticks */
  function bar(box, answer) {
    var row = box.querySelector('[data-rov-bar]');
    row.innerHTML = root.CBCompare.barHTML(menus(answer));
    root.CBCompare.bind(row, function (key, value) {
      if (key === 'cmp_ending') root.peReturnPick('period', value); /* the return picked IS the page's period */
      else if (value === 'one-year' || root.CBCompare.choose('bas', key, value)) paint(box, answer); /* one year held: said in the list, nothing changes */
    });
  }

  /** put at the top of the return; nothing where the chooser is off or no period is shown */
  function mount(host, answer) {
    if (!host || !answer || !answer.period || !root.CBCompare || !root.CBCompare.on()) return;
    var box = root.document.createElement('div');
    box.setAttribute('data-testid', 'rov');
    host.insertBefore(box, host.firstChild);
    paint(box, answer);
  }

  root.CBReturnsOver = { mount: mount, menus: menus, tableHTML: tableHTML };
})(typeof window !== 'undefined' ? window : globalThis);
