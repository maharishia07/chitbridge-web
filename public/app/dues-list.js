/* app/dues-list.js — THE DUES PAGE, switch word "dueslist": who owes, how much is late, since when, and what to do next. It takes the place of Dues and Receivables.
 * OWNS      window.duesListPage(body) (the view) · window.CBDuesList { tiles, joined, pressedRows, contactWords, nextWords } (its words, over the server's figures)
 * CALLED BY the accounts page's view table when bookForm('dueslist') is on; off, nothing here runs or reads
 * FLOW      GET /api/books/dues?list=1 (every page, checked whole) ──▶ band_totals = the tiles ──▶ CBTileList ──▶ CBList; a row opens to the party's bills (cap-books bkDuesNext);
 *           Receive and Remind are the old page's own buttons (bkDuesActs). After money is taken the page reads again, so no late figure stays old.
 *           NOTHING IS ADDED UP HERE: every amount and count is the server's.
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
  /** the page's rows (the customer side, as the old page cut it) with the list's own facts beside them */
  function joined(rows, facts) {
    return rows.map(function (row) {
      var own = facts[row.party_id] || {};
      return Object.assign({}, row, {
        late_minor: own.late_minor, days_late: own.days_late, late_band: own.late_band, last_contact: own.last_contact,
        promise: own.promise, next_step: own.next_step, bill_nos: own.bill_nos, also_supplier: own.side === 'both'
      });
    });
  }
  /** a pressed tile shows the customers who owe in that band, and nobody else */
  function pressedRows(rows, band) {
    return band ? rows.filter(function (row) { return row.late_band === band && Number(row.balance_minor) > 0; }) : rows;
  }
  function contactWords(contact) {
    if (!contact) return '';
    return txf(CONTACT[contact.kind] || '{day}', { day: bkDate(contact.day) });
  }
  function nextWords(row, currency) {
    var said = [];
    if (row.promise) said.push(txf('Promised {amount} on {day}', { amount: bkMoney(row.promise.amount_minor, currency), day: bkDate(row.promise.day) }));
    var step = row.next_step && row.next_step.step;
    if (step === 'call') said.push(tx('Call: the promised day has passed'));
    if (step === 'remind') said.push(tx('Remind'));
    return said.join(' · ');
  }
  function lateCell(row, currency) {
    if (!row.days_late) return bkLgDash();
    return '<b>' + esc(bkMoney(row.late_minor, currency)) + '</b> <span style="color:var(--grey)">· ' + esc(txn('{n} day', '{n} days', row.days_late, { n: row.days_late })) + '</span>';
  }
  function columns(currency) {
    var old = {};
    bkDuesCols(currency).forEach(function (column) { old[column.key] = column; });
    var names = Object.assign({}, old.party, {
      cell: function (row) { return old.party.cell(row) + (row.also_supplier ? ' <span style="color:var(--grey)">· ' + esc(tx('also supplier')) + '</span>' : ''); }
    });
    return [
      names,
      { key: 'due', label: tx('Owes'), prio: 1, num: true, sort: 'due', w: 130, html: true, cell: function (row) { return bkDuesDueCell(row, currency); } },
      { key: 'late', label: tx('Late'), prio: 1, num: true, sort: 'late', w: 150, html: true, cell: function (row) { return lateCell(row, currency); } },
      { key: 'oldest', label: tx('Oldest due'), prio: 3, sort: 'oldest', w: 150, html: true, cell: bkDuesOldestCell },
      { key: 'contact', label: tx('Last contact'), prio: 4, w: 140, html: true, cell: function (row) { return esc(contactWords(row.last_contact)) || bkLgDash(); } },
      { key: 'next', label: tx('Next'), prio: 2, w: 220, html: true, cell: function (row) { return esc(nextWords(row, currency)) || bkLgDash(); } },
      { key: 'act', label: ' ', prio: 1, pin: 'end', w: 170, html: true, cell: bkDuesActs }
    ];
  }
  function sorts() {
    return [{ key: 'late', label: tx('Late'), cmp: bkSortBy(function (row) { return row.late_minor || 0; }, true) }].concat(bkDuesSorts());
  }
  /** the line under the tiles: what is late in all, or what the pressed tile holds */
  function headWords(totals, currency) {
    return function (pressed) {
      var band = BANDS.filter(function (one) { return one[0] === pressed; })[0];
      if (!band) return txf('Customers by their oldest late bill · late in all {amount}', { amount: bkMoney(totals.late.minor, currency) });
      return txf('{band}: press the tile again to see everybody', { band: tx(band[1]) });
    };
  }
  function listOptions(state, currency) {
    return {
      key: 'dues',
      t: tx,
      rows: function (pressed) {
        if (BK.duesRaw !== state.reply) { state.again(); } /* money was taken: the balances moved, so the late figures are read again */
        return pressedRows(joined(bkDuesRows('rcv'), state.facts), pressed);
      },
      needs: bkDuesNeeds(),
      id: function (row) { return row.party_id; },
      columns: columns(currency),
      rowTid: function (row) { return 'dues-' + row.party_id; },
      group: bkDuesGroup(currency),
      search: function (row) { return bkDuesSearchText(row, currency) + ' ' + (row.bill_nos || []).join(' '); },
      sorts: sorts(),
      filters: bkNeedFilters(),
      next: function (row) { return bkDuesNext(row, currency); },
      empty: { title: tx('Nobody owes you money') }
    };
  }
  function frame(body) {
    var door = typeof CBBooksStart !== 'undefined' ? CBBooksStart.docDoor('sale_invoice', 'receivables') : '';
    body.innerHTML = '<div class="attn-col">' + door + '<div id="bk_needs_head"></div><div id="bkl_dues" data-testid="dues-list"></div></div>';
    return document.getElementById('bkl_dues');
  }
  var shownIn = null; /* where the page stands, for the failure card's Try again */
  async function duesListPage(body) {
    shownIn = body;
    try {
      var reply = await bkDuesPages(function (more) { return api('booksDues', { query: Object.assign({ list: '1', pattern: '1' }, more) }); });
      var currency = reply && reply.currency;
      bkDuesStore(reply);
      BK.duesSide = 'rcv';
      var facts = {};
      (reply.parties || []).forEach(function (row) { facts[row.party_id] = row; });
      var waiting = false;
      var state = { reply: reply, facts: facts, again: function () { if (!waiting) { waiting = true; setTimeout(function () { if (body.isConnected) duesListPage(body); }, 0); } } };
      var host = frame(body);
      bkNeedsHead();
      var options = listOptions(state, currency);
      if (reply.band_totals) {
        root.CBTileList.mount(host, { tiles: tiles(reply.band_totals, currency), head: headWords(reply.band_totals, currency), list: options });
      } else {
        host.innerHTML = '<div class="muted" data-testid="dues-no-tiles">' + esc(tx('The late amounts start after an update')) + '</div><div></div>';
        CBList.mount(host.lastChild, Object.assign({}, options, { rows: function () { return options.rows(null); } }));
      }
      bkDuesPatternBox('rcv', body, reply);
      var netLine = bkDuesNetLine(reply, currency);
      if (netLine) host.insertAdjacentHTML('beforebegin', '<div data-testid="dues-net" class="muted" style="padding:4px 12px">' + esc(netLine) + '</div>');
    } catch (failure) {
      body.innerHTML = scrErr(failure, tx('what parties owe'), 'duesListAgain()'); /* the one failure card, with Try again */
    }
  }
  root.duesListPage = duesListPage;
  root.duesListAgain = function () { if (shownIn) duesListPage(shownIn); };
  root.CBDuesList = { tiles: tiles, joined: joined, pressedRows: pressedRows, contactWords: contactWords, nextWords: nextWords };
})(typeof window !== 'undefined' ? window : globalThis);
