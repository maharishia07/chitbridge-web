/* app/place-paylist.js — THE PAYABLES PAGE, switch word "paylist": what you owe, bill by bill, oldest due first, and what the books would hold after each.
 * OWNS      window.payListPage(body) (the view) · window.CBPayList { tiles, pressedRows, noteWords, headWords, quietWords, heldWords, shownRows, noBillsWords, columns, page }
 * CALLED BY app/books-places.js (fetched only when the word is on; CBPlaces.add('paylist', ...) below)
 * FLOW      app/dues-side.js (side 'pay') reads GET /api/books/dues?list=1 ONCE ──▶ reply.pay_list = the tiles and the bill rows, drawn above ──▶ today's supplier list stays below ("By supplier")
 *           NOTHING IS ADDED UP HERE: every amount, count and "after" figure is the server's (api lib/pay-list-read).
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (what a shop sees it owes and holds)
 */
'use strict';
(function (root) {
  var TILES = [
    ['late', 'Late'],
    ['week', 'Due in 7 days'],
    ['month', 'Due in 8 to 30 days'],
    ['later', 'Later']
  ];

  /** a date as tables say it: "02 Jan 27" */
  function tableDay(day) { return shopDay(day, 'short'); }
  function billsWord(count) { return txn('{n} bill', '{n} bills', count, { n: count }); }
  function tiles(totals, currency) {
    return TILES.map(function (tile) {
      var part = totals[tile[0]];
      return { key: tile[0], label: tx(tile[1]), amount: bkMoney(part.minor, currency), count: billsWord(part.count) };
    });
  }
  function pressedRows(rows, tile) {
    return tile ? rows.filter(function (row) { return row.tile === tile; }) : rows;
  }
  /** what to know about one row, by plain rules; never advice on whom to leave unpaid */
  function noteWords(row) {
    if (row.kind === 'cheque') return tx('Cheque written, not yet paid by the bank');
    var said = [];
    if (row.tile === 'late') said.push(txf('Late since {day}', { day: tableDay(row.due_date) }));
    if (!row.due_date) said.push(tx('No due day: owed now'));
    if (row.after_minor != null && row.after_minor < 0) said.push(tx('More than the books hold')); /* sum-ok: a sign only, the server's own figure */
    return said.join(' · ');
  }
  /** "Left after it" is drawn only when the server says the cheques already written are taken off; without them it would show more money than there is */
  function afterShown(list) { return moneyToday(list) != null && list.cheques_counted === true; }
  /** the money the bills are paid from, as the server says it: bank and drawer (money_minor); an older api sends the one figure as bank_minor */
  function moneyToday(list) { return list.money_minor != null ? list.money_minor : list.bank_minor; }
  /** the rows as they may be drawn: with no "after" figure to trust, none is carried into a cell or a note */
  function shownRows(list) {
    return afterShown(list) ? list.rows : list.rows.map(function (row) { return Object.assign({}, row, { after_minor: null }); });
  }
  /** what the figures under "Left after it" start from, and what they leave out */
  function headWords(list, currency) {
    if (moneyToday(list) == null) return tx('Bills by due day');
    var said = txf('Money today {amount}.', { amount: bkMoney(moneyToday(list), currency) }) + ' ' + (afterShown(list)
      ? tx('Left after it: cheques written and the bills above taken off; money coming in, tax and pay not counted.')
      : tx('What is left after each bill is not shown yet: cheques already written are not counted.'));
    return list.overdraft_words ? said + ' ' + list.overdraft_words : said;
  }
  /** in front of the quiet chips line: what falls due this week */
  function quietWords(list, currency, usual) {
    var week = list && list.tiles && list.tiles.week;
    if (!week || !week.count) return usual;
    return txf('{bills} due in the next 7 days, {amount}', { bills: billsWord(week.count), amount: bkMoney(week.minor, currency) }) + ' · ' + usual;
  }
  /** a bill in dispute is in no tile, so it is named */
  function heldWords(held, currency) {
    return (held || []).map(function (bill) {
      return txf('{name} {bill} {amount} is in dispute, not counted above', { name: bill.name, bill: bill.bill_no || '', amount: bkMoney(bill.amount_minor, currency) });
    });
  }
  /** why no bill list is drawn, or '' when it may be: money hidden for this seat (the reply says cost_hidden) draws no bill and no cash figure */
  function noBillsWords(reply) {
    if (reply.cost_hidden) return tx('Amounts paid to suppliers are hidden for you');
    return reply.pay_list ? '' : tx('The bill by bill list is not shown here');
  }
  function payButton(row) {
    if (row.kind === 'cheque') return '';
    var who = ' data-party="' + esc(row.party_id) + '" data-name="' + esc(row.name || '') + '"'; /* the values travel as attributes, never inside the handler's own text */
    return '<button data-cbsid="BKS001-B24" type="button" class="cbl-tbtn" data-testid="pay-bill-' + esc(row.ref) + '"' + who + ' onclick="event.stopPropagation();payOpen(\'supplier\',this.dataset.party,this.dataset.name)">' + esc(tx('Pay')) + '</button>';
  }
  function billCell(row) {
    var said = row.kind === 'cheque' ? txf('Cheque {no}', { no: row.cheque_no || '' }) : row.bill_no || '';
    return esc(said) || bkLgDash();
  }
  function moneyColumn(key, label, currency) {
    return { key: key, label: label, prio: 1, keep: true, num: true, w: 110, html: true, cell: function (row) { return row[key] == null ? bkLgDash() : esc(bkMoney(row[key], currency)); } };
  }
  /** the columns of the bill list; "Left after it" only when the server has taken the written cheques off */
  function columns(list, currency) {
    return [
      { key: 'name', label: tx('Supplier'), prio: 1, keep: true, w: 150, html: true, cell: function (row) { return esc(row.name); } },
      { key: 'bill_no', label: tx('Bill'), prio: 3, w: 90, html: true, cell: billCell },
      { key: 'due_date', label: tx('Due'), prio: 1, keep: true, w: 125, minw: 125, html: true, cell: function (row) { return row.due_date ? '<span style="white-space:nowrap">' + esc(tableDay(row.due_date)) + '</span>' : bkLgDash(); } },
      moneyColumn('amount_minor', tx('Amount'), currency),
      afterShown(list) ? moneyColumn('after_minor', tx('Left after it'), currency) : null,
      { key: 'note', label: tx('What to know'), prio: 2, keep: true, w: 170, html: true, cell: function (row) { return esc(noteWords(row)) || bkLgDash(); } },
      { key: 'act', label: ' ', prio: 1, pin: 'end', w: 70, html: true, cell: payButton }
    ].filter(Boolean);
  }
  /** the tiles, the heading line and the bill rows, with the disputed bills named above them */
  function drawBills(host, list, currency) {
    var held = heldWords(list.held, currency).map(function (words) { return '<div class="paylist-held" data-testid="pay-held">' + esc(words) + '</div>'; }).join('');
    host.innerHTML = '<div></div>' + held;
    var drawn = shownRows(list), shown = columns(list, currency);
    root.CBTileList.mount(host.firstChild, {
      tiles: tiles(list.tiles, currency),
      head: function () { return headWords(list, currency); },
      list: {
        key: 'paylist',
        t: tx,
        rows: function (pressed) { return pressedRows(drawn, pressed); },
        columns: shown,
        defaultCols: shown.map(function (column) { return column.key; }), /* without this the list draws only its first three: no due day, no bill, no word on a cheque row */
        id: function (row) { return row.ref; },
        rowTid: function (row) { return 'pay-' + row.ref; },
        search: function (row) { return row.name + ' ' + (row.bill_no || ''); },
        empty: { title: tx('You owe no bill') }
      }
    });
  }
  /** the server sends the bill rows in pages (pay_after = its own next): read the others → every row. The figures above are already over every bill */
  function restOfBills(after, got) {
    return api('booksDues', { query: { list: '1', limit: 1, pay_limit: 200, pay_after: after } }).then(function (reply) {
      var part = reply.pay_list, rows = got.concat(part.rows);
      return part.next ? restOfBills(part.next, rows) : rows;
    });
  }
  /** draws the whole list once the other pages are in; if they cannot be read, says how many of the bills are on screen */
  function drawRest(top, list, currency) {
    restOfBills(list.next, list.rows).then(function (rows) {
      if (top.isConnected) drawBills(top, Object.assign({}, list, { rows: rows }), currency);
    }, function () {
      top.insertAdjacentHTML('beforeend', '<div class="muted" data-testid="pay-more-failed">' + esc(txf('Showing {n} of {m} bills; the others could not be read', { n: list.rows.length, m: list.rows_total })) + '</div>');
    });
  }
  /** the bill rows go above, or one line says why not */
  function billsFrom(top, reply, currency) {
    var why = noBillsWords(reply);
    if (!why) {
      drawBills(top, reply.pay_list, currency);
      if (reply.pay_list.next) drawRest(top, reply.pay_list, currency);
    } else top.innerHTML = '<div class="muted" data-testid="pay-no-bills">' + esc(why) + '</div>';
    return null; /* the supplier list below keeps its own shape, with no tiles */
  }
  function page(top) {
    return {
      side: 'pay', query: { list: '1' }, tab: 'payables', docKind: 'supplier_bill',
      title: function () { return tx('By supplier'); }, /* the list's heading and its New bill door share one line */
      what: 'what you owe', empty: 'You owe nobody',
      tiles: function (reply, currency) { return billsFrom(top, reply, currency); },
      quiet: function (reply, currency, usual) { return noBillsWords(reply) ? usual : quietWords(reply.pay_list, currency, usual); }
    };
  }
  /** throws when the two shared files are not loaded: the switch table then shows the old page, never an empty one */
  function payListPage(body) {
    if (!root.CBDuesSide || !root.CBTileList) throw new Error('paylist: dues-side.js and cb-tile-list.js are not loaded');
    body.innerHTML = '<div class="paylist" data-testid="pay-list-page"><div class="paylist-bills"></div><div class="paylist-suppliers"></div></div>';
    return root.CBDuesSide.open(body.querySelector('.paylist-suppliers'), page(body.querySelector('.paylist-bills')));
  }
  root.payListPage = payListPage;
  root.CBPayList = { tiles: tiles, pressedRows: pressedRows, noteWords: noteWords, headWords: headWords, quietWords: quietWords, heldWords: heldWords, shownRows: shownRows, noBillsWords: noBillsWords, columns: columns, page: page };
  if (root.CBPlaces) root.CBPlaces.add('paylist', function (body) { return payListPage(body); });
})(typeof window !== 'undefined' ? window : globalThis);
