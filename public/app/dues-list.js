/* app/dues-list.js — THE DUES PAGE, switch word "dueslist": who owes, how much is late, since when, and what to do next. It takes the place of Dues and Receivables.
 * OWNS      window.duesListPage(body) (the view) · window.CBDuesList { tiles, facts, pressedRows, contactWords, nextWords } (its words, over the server's figures)
 * CALLED BY the accounts page's view table when bookForm('dueslist') is on; off, nothing here runs or reads
 * FLOW      app/dues-side.js (the part with a side) reads GET /api/books/dues?list=1 ──▶ band_totals = the tiles; a row opens to the party's bills; Receive and Remind are the old page's own
 *           buttons. NOTHING IS ADDED UP HERE: every amount and count is the server's.
 * CARD      16-finance/collections
 */
'use strict';
(function (root) {
  var BANDS = [
    ['not_due', 'Not due yet'],
    ['d0_30', 'Late 1 to 30 days'],
    ['d31_60', 'Late 31 to 60 days'],
    ['over60', 'Late over 60 days']
  ];
  var CONTACT = { call: 'Called {day}', message: 'Message sent {day}', visit: 'Visited {day}' };

  /** the four tiles from the server's band_totals */
  function tiles(totals, currency) {
    return BANDS.map(function (band) {
      var part = totals[band[0]];
      return { key: band[0], label: tx(band[1]), amount: bkMoney(part.minor, currency), count: txn('{n} customer', '{n} customers', part.count, { n: part.count }) };
    });
  }
  /** what the list read says about one customer beside the figures the old page had */
  function facts(own) {
    return {
      late_minor: own.late_minor, days_late: own.days_late, late_band: own.late_band, last_contact: own.last_contact,
      promise: own.promise, next_step: own.next_step, bill_nos: own.bill_nos, also_supplier: own.side === 'both'
    };
  }
  /** a pressed tile shows the customers who owe in that band, and nobody else */
  function pressedRows(rows, band) {
    return band ? rows.filter(function (row) { return row.late_band === band && Number(row.balance_minor) > 0; }) : rows;
  }
  /** a date as tables say it: "02 Jan 27" */
  function tableDay(day) { return shopDay(day, 'short'); }
  function contactWords(contact) {
    if (!contact) return '';
    return txf(CONTACT[contact.kind] || '{day}', { day: tableDay(contact.day) });
  }
  function nextWords(row, currency) {
    var said = [];
    if (row.promise) said.push(txf('Promised {amount} on {day}', { amount: bkMoney(row.promise.amount_minor, currency), day: tableDay(row.promise.day) }));
    var step = row.next_step && row.next_step.step;
    if (step === 'call') said.push(tx('Call: the promised day has passed'));
    if (step === 'remind') said.push(tx('Remind'));
    return said.join(' · ');
  }
  function lateCell(row, currency) {
    if (!row.days_late) return bkLgDash();
    return '<b>' + esc(bkMoney(row.late_minor, currency)) + '</b> <span style="color:var(--grey)">· ' + esc(txn('{n} day', '{n} days', row.days_late, { n: row.days_late })) + '</span>';
  }
  function oldestCell(row) {
    var age = bkDuesAge(row);
    return row.oldest_due ? esc(tableDay(row.oldest_due)) + (age ? ' <span style="color:var(--grey)">· ' + esc(tx(age)) + '</span>' : '') : bkLgDash();
  }
  function columns(currency, old) {
    var names = Object.assign({}, old.party, {
      cell: function (row) { return old.party.cell(row) + (row.also_supplier ? ' <span style="color:var(--grey)">· ' + esc(tx('also supplier')) + '</span>' : ''); }
    });
    /* the list leaves out the highest prio first when the window is narrow: what is owed and what is late must never be the ones that go */
    return [
      names,
      Object.assign({}, old.needs, { prio: 3, w: 170 }),
      Object.assign({}, old.due, { prio: 1, keep: true }),
      { key: 'late', label: tx('Late'), prio: 1, keep: true, num: true, sort: 'late', w: 150, html: true, cell: function (row) { return lateCell(row, currency); } },
      Object.assign({}, old.oldest, { w: 170, cell: oldestCell }),
      { key: 'contact', label: tx('Last contact'), prio: 4, w: 140, html: true, cell: function (row) { return esc(contactWords(row.last_contact)) || bkLgDash(); } },
      { key: 'next', label: tx('Next'), prio: 2, w: 220, html: true, cell: function (row) { return esc(nextWords(row, currency)) || bkLgDash(); } },
      old.act
    ].filter(Boolean);
  }
  /** the line under the tiles: what is late in all, or what the pressed tile holds */
  function headWords(totals, currency) {
    return function (pressed) {
      var band = BANDS.filter(function (one) { return one[0] === pressed; })[0];
      if (!band) return txf('{basis} · late in all {amount}', { basis: root.CBTileList.basis.oldestBill(), amount: bkMoney(totals.late.minor, currency) });
      return txf('{band}: press the tile again to see everybody', { band: tx(band[1]) });
    };
  }
  function page() {
    return {
      side: 'rcv', query: { list: '1', pattern: '1' }, tab: 'receivables', docKind: 'sale_invoice',
      what: 'what parties owe', empty: 'Nobody owes you money', noTiles: 'The late amounts start after an update',
      facts: facts, rows: pressedRows, columns: columns,
      sorts: [{ key: 'late', label: tx('Late'), cmp: function (left, right) { return (right.late_minor || 0) - (left.late_minor || 0); } } /* most late first: the list opens on it */],
      search: function (row) { return (row.bill_nos || []).join(' '); },
      tiles: function (reply, currency) { return reply.band_totals ? tiles(reply.band_totals, currency) : null; },
      head: function (reply, currency) { return headWords(reply.band_totals, currency); }
    };
  }
  function duesListPage(body) { return root.CBDuesSide.open(body, page()); }
  root.duesListPage = duesListPage;
  root.CBDuesList = { tiles: tiles, facts: facts, pressedRows: pressedRows, contactWords: contactWords, nextWords: nextWords };
})(typeof window !== 'undefined' ? window : globalThis);
