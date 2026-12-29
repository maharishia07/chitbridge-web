/* app/dues-list.js — THE DUES PAGE, switch word "dueslist": who owes, how much is late, since when, and what to do next. It takes the place of Dues and Receivables.
 * OWNS      window.duesListPage(body) (the view) · window.CBDuesList { tiles, facts, pressedRows, contactWords, nextWords } (its words, over the server's figures)
 * CALLED BY the accounts page's view table when bookForm('dueslist') is on; off, nothing here runs or reads
 * FLOW      app/dues-side.js (the part with a side) reads GET /api/books/dues?list=1 ──▶ band_totals = the tiles; a row opens to the party's bills; Receive and Remind are the old page's own
 *           buttons. NOTHING IS ADDED UP HERE: every amount and count is the server's.
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (it shows figures the books sent; it works none out)
 */
'use strict';
(function (root) {
  var BANDS = [ /* the age words the other two pages say (day-book-kind.js CB_SAID, cap-books-risk.js): a bill due today stands in 0–30 days and is not late */
    ['not_due', 'Not due yet'],
    ['d0_30', '0–30 days'],
    ['d31_60', '31–60 days'],
    ['over60', 'Over 60 days']
  ];
  var shown = null; /* the box pressed, for the list's columns */
  var labelOf = function (key) { return tx(BANDS.filter(function (one) { return one[0] === key; })[0][1]); };
  /* red words readable on cream and on dark: the theme's red moved a third of the way to its ink */
  var LATE_INK = 'color-mix(in srgb,var(--red,#a32a1f) 70%,var(--ink,#2a2418))';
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
      late_minor: own.late_minor, age_minor: own.age_minor, days_late: own.days_late, late_band: own.late_band, last_contact: own.last_contact,
      promise: own.promise, next_step: own.next_step, bill_nos: own.bill_nos, also_supplier: own.side === 'both'
    };
  }
  /** a pressed tile shows every customer with bill money of that age, so what the column says adds up to the tile */
  function pressedRows(rows, band) {
    return band ? rows.filter(function (row) { return !!row.age_minor && Number(row.age_minor[band]) > 0; }) : rows; /* sum-ok: a sign only, no figure is worked out */
  }
  /** a date as tables say it: "02 Jan 27" */
  function tableDay(day) { return shopDay(day, 'short'); }
  function contactWords(contact) {
    if (!contact) return '';
    return txf(CONTACT[contact.kind] || '{day}', { day: tableDay(contact.day) });
  }
  function nextWords(row) {
    var step = row.next_step && row.next_step.step;
    if (step === 'wait') return txf('Wait until {day}', { day: tableDay(row.next_step.day) });
    if (step === 'call') return tx('Call');
    return step === 'remind' ? tx('Remind') : '';
  }
  /** one money column: what is late; else what is owed, in grey. The word why it is not late stands under Days late, so the money column stays narrow */
  function lateCell(row, currency) {
    if (row.days_late) {
      var due = Number(row.balance_minor) > Number(row.late_minor) ? '<br>' + grey(txf('of {amount} due', { amount: bkMoney(row.balance_minor, currency) })) : ''; /* the server's balance: only when more than the late part */ /* sum-ok: two of the server's figures compared to choose whether a second line is written; nothing is added */
      return '<b>' + esc(bkMoney(row.late_minor, currency)) + '</b>' + due;
    }
    return Number(row.balance_minor) ? grey(bkMoney(Math.abs(Number(row.balance_minor)), currency)) : bkLgDash();
  }
  function daysCell(row) {
    if (!row.days_late) return Number(row.balance_minor) ? grey(bkDuesCustomerCredit(row) ? tx('paid ahead') : tx('not due')) : bkLgDash();
    return '<span' + (row.late_band === 'over60' ? ' style="color:' + LATE_INK + ';font-weight:600"' : '') + '>' + esc(String(row.days_late)) + '</span>';
  }
  function grey(words) { return '<span style="color:var(--grey)">' + esc(words) + '</span>'; }
  function promisedCell(row, currency) {
    var promise = row.promise;
    if (!promise) return bkLgDash();
    var passed = row.next_step && row.next_step.step === 'call';
    return esc(tableDay(promise.day) + ' · ' + bkMoney(promise.amount_minor, currency)) + (passed ? ' <span style="color:' + LATE_INK + '">· ' + esc(tx('not paid')) + '</span>' : '');
  }
  function oldestCell(row) {
    var age = bkDuesAge(row);
    return row.oldest_due ? esc(tableDay(row.oldest_due)) + (age ? ' <span style="color:var(--grey)">· ' + esc(tx(age)) + '</span>' : '') : bkLgDash();
  }
  /** a late row keeps the button of its next step in view (Remind, else Receive); the other buttons come when the row is pointed at */
  function actCell(row, buttons) {
    if (!row.days_late) return buttons;
    var step = row.next_step && row.next_step.step === 'remind' ? 'remind' : 'pay';
    return '<span class="dl-step" data-step="' + step + '">' + buttons + '</span>';
  }
  /** true unless the server left this key out of every row (an auditor, a firm): then its column is not drawn at all, never drawn empty */
  function sent(reply, key) {
    var parties = (reply && reply.parties) || [];
    return !parties.length || parties.some(function (row) { return key in row; });
  }
  /** the columns of the Dues list; the old list's own cells are reused where the old page had them */
  function columns(currency, old, reply) {
    var names = Object.assign({}, old.party, {
      cell: function (row) { return old.party.cell(row) + (row.also_supplier ? ' <span style="color:var(--grey)">· ' + esc(tx('also supplier')) + '</span>' : ''); }
    });
    /* the drawing's columns. The list leaves out the highest prio first when the window is narrow; needs and oldest due come back on a wide one */
    var inBox = shown && { key: 'age', label: tx('Amount'), prio: 1, keep: true, num: true, w: 130, html: true, cell: function (row) { return '<b>' + esc(bkMoney(row.age_minor[shown], currency)) + '</b>'; } };
    var late = function (row) { return shown ? (row.days_late ? esc(bkMoney(row.late_minor, currency)) : bkLgDash()) : lateCell(row, currency); };
    return [
      Object.assign({}, names, { w: 200, minw: 260 /* the name keeps room for two lines at most; the other columns give way */ }),
      inBox,
      { key: 'late', label: shown ? tx('Late in all') : tx('Amount'), prio: 1, keep: true, num: true, sort: 'late', w: 130, html: true, cell: late },
      { key: 'days', label: tx('Days late'), prio: 1, keep: true, num: true, w: 90, html: true, cell: daysCell },
      sent(reply, 'last_contact') && { key: 'contact', label: tx('Last contact'), prio: 4, w: 120, html: true, cell: function (row) { return esc(contactWords(row.last_contact)) || bkLgDash(); } },
      sent(reply, 'promise') && { key: 'promised', label: tx('Promised'), prio: 3, w: 150, html: true, cell: function (row) { return promisedCell(row, currency); } },
      sent(reply, 'next_step') && { key: 'next', label: tx('Next step'), prio: 2, keep: true, w: 90, html: true, cell: function (row) { return esc(nextWords(row)) || bkLgDash(); } },
      old.needs && Object.assign({}, old.needs, { prio: 6, w: 170 }),
      old.oldest && Object.assign({}, old.oldest, { prio: 6, w: 170, cell: oldestCell }),
      old.act && Object.assign({}, old.act, { w: 150, maxw: 200 /* two buttons are counted far wider than they draw */, cell: function (row) { return actCell(row, old.act.cell(row)); } })
    ].filter(Boolean);
  }
  /** the one line at the top: whose oldest bill groups them, what is owed and paid ahead, what is late. Every figure is the server's */
  function titleWords(reply, currency) {
    var said = [root.CBTileList.basis.oldestBill()], heads = reply.side_groups, net = bkDuesNetParts(reply, 'customer');
    var owed = heads && heads.rcv;
    if (owed && typeof owed.total_minor === 'number') said.push(txn('{amount} owed by {n} customer', '{amount} owed by {n} customers', owed.count, { amount: bkMoney(owed.total_minor, currency), n: owed.count }));
    if (net) said.push(txf('paid ahead {amount}', { amount: bkMoney(net.paid, currency) }));
    var late = reply.band_totals && reply.band_totals.late;
    if (late) said.push(txf('late {amount}', { amount: bkMoney(late.minor, currency) }));
    if (late && late.several_ages) said.push(root.cbSeveralAges(late.several_ages));
    return said.join(' · ');
  }
  /** under the tiles: nothing until one is pressed; then the age and its sum, which the list's column of that age adds up to */
  function headWords(reply, currency) {
    return function (pressed) {
      shown = pressed || null;
      return pressed ? txf('{band}: {amount}. Press the tile again to see everybody', { band: labelOf(pressed), amount: bkMoney(reply.band_totals[pressed].minor, currency) }) : '';
    };
  }
  /** what the part with a side needs to draw this page */
  function page() {
    shown = null;
    return {
      side: 'rcv', query: { list: '1', pattern: '1' }, tab: 'receivables', docKind: 'sale_invoice',
      what: 'what parties owe', empty: 'Nobody owes you money', noTiles: 'The late amounts start after an update',
      facts: facts, rows: pressedRows, columns: columns, defaultCols: ['party', 'age', 'late', 'days', 'contact', 'promised', 'next'], title: titleWords, brief: true, group: false,
      sorts: [{ key: 'late', label: tx('Amount'), desc: true, cmp: function (left, right) { return (right.late_minor || 0) - (left.late_minor || 0); } } /* most late first: the list opens on it; sum-ok: order only */],
      search: function (row) { return (row.bill_nos || []).join(' '); },
      tiles: function (reply, currency) { return reply.band_totals ? tiles(reply.band_totals, currency) : null; },
      head: headWords
    };
  }
  function duesListPage(body) { return root.CBDuesSide.open(body, page()); }
  root.duesListPage = duesListPage;
  root.CBDuesList = { tiles: tiles, facts: facts, pressedRows: pressedRows, contactWords: contactWords, nextWords: nextWords };
})(typeof window !== 'undefined' ? window : globalThis);
