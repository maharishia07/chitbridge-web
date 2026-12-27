/* app/dues-side.js — ONE PART WITH A SIDE for the new "who owes whom" pages: 'rcv' (Dues) and 'pay' (Payables). It keeps everything the old Dues list did (cap-books bkDues).
 * OWNS      window.CBDuesSide { open(body, page), rows(side, facts) }
 * CALLED BY app/dues-list.js · the Payables page's own file
 * PAGE      { side: 'rcv' | 'pay', query: extra read keys, tab, docKind, what, empty, facts(row) → the row's own extras, rows(rows, pressed) → rows, tiles(reply, currency) → tiles | null,
 *             head(reply, currency) → (pressed) → words, noTiles: words, title(reply, currency) → the one top line, brief: true (chips only for what the tiles do not say), group: false, quiet(reply, currency, usual) → the chips line when nobody needs you, columns(currency, oldColumnsByKey) → columns, sorts: extra sorts, search(row) → more words }
 * FLOW      GET /api/books/dues (every page, checked whole) ──▶ bkDuesStore (BK.dues / BK.duesRaw, as the six other readers expect) ──▶ chips · net line · tiles · CBList (key 'dues')
 *           A supplier paid ahead stands on the pay side, not the rcv side. NOTHING IS ADDED UP HERE.
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (it shows figures the books sent; it works none out)
 */
'use strict';
(function (root) {
  var again = null; /* the page on show, for the failure card's Try again */

  /** the side's rows: a party on both sides shows that side's half; a supplier paid ahead belongs to the pay side */
  function rows(side, facts, everyone) { /* everyone: a list of one age holds every customer with bills of that age, one paid ahead on account too */
    var cut = side === 'pay'
      ? bkDuesRows('pay').concat(bkDuesRows('rcv').filter(bkDuesAdvance))
      : bkDuesRows('rcv').filter(function (row) { return everyone || !bkDuesAdvance(row); });
    return cut.map(function (row) { return Object.assign({}, row, facts && facts[row.party_id]); });
  }
  function columnsOf(page, currency, reply) {
    var old = {};
    bkDuesCols(currency).forEach(function (column) { old[column.key] = column; });
    return page.columns ? function () { return page.columns(currency, old, reply); } : bkDuesCols(currency); /* asked at each paint: a pressed tile can add its column */
  }
  /** the CBList options of the page; a newer dues answer in the books (money taken, a bill saved) reads the page again */
  function listOptions(page, currency, facts, reply, reread) {
    return {
      key: 'dues',
      t: tx,
      rows: function (pressed) {
        if (root.BK.duesRaw !== reply) reread(); /* money was taken or a bill saved: the balances moved, so the page is read again */
        var all = rows(page.side, facts, !!pressed && page.side === 'rcv');
        return page.rows ? page.rows(all, pressed) : all;
      },
      needs: bkDuesNeeds(),
      id: function (row) { return row.party_id; },
      columns: columnsOf(page, currency, reply),
      defaultCols: page.defaultCols, /* the list shows three columns unless the page names its own */
      rowTid: function (row) { return 'dues-' + row.party_id; },
      group: page.group === false ? undefined : bkDuesGroup(currency),
      search: function (row) { return bkDuesSearchText(row, currency) + (page.search ? ' ' + page.search(row) : ''); },
      sorts: (page.sorts || []).concat(bkDuesSorts()),
      filters: bkNeedFilters(),
      next: function (row) { return bkDuesNext(row, currency); },
      empty: { title: tx(page.empty) },
      bottom: underList /* the rows stop above what stands under the list, so that line is whole */
    };
  }
  /** the height of what stands under the list (the payment pattern line) → the room the list leaves for it */
  function underList() {
    var box = document.querySelector('[data-testid="pay-pattern"]');
    return box ? box.offsetHeight + 16 : 8;
  }
  /** the frame: one line at the top with the New document door at its end (page.title), else the door and, on the customers' side, the net line · needs chips · list */
  function frame(body, page, reply, currency) {
    var door = typeof CBBooksStart !== 'undefined' ? CBBooksStart.docDoor(page.docKind, page.tab) : '';
    var said = page.title ? page.title(reply, currency) : '';
    var netLine = !page.title && page.side === 'rcv' ? bkDuesNetLine(reply, currency) : '';
    var top = page.title ? '<div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;margin-bottom:10px"><div data-testid="dues-title">' + esc(said) + '</div>' + door + '</div>' : door;
    body.innerHTML = '<div class="attn-col">' + top + '<div id="bk_needs_head"></div>' +
      (netLine ? '<div data-testid="dues-net" class="muted" style="padding:4px 12px">' + esc(netLine) + '</div>' : '') +
      '<div id="bkl_dues" data-testid="dues-list"></div></div>';
    return document.getElementById('bkl_dues');
  }
  function draw(host, page, reply, currency, options) {
    var tiles = page.tiles ? page.tiles(reply, currency) : null;
    if (tiles) {
      root.CBTileList.mount(host, { tiles: tiles, head: page.head(reply, currency), list: options });
      return;
    }
    host.innerHTML = (page.noTiles ? '<div class="muted" data-testid="dues-no-tiles">' + esc(reply.cost_hidden ? tx('The amounts are hidden for you') : tx(page.noTiles)) + '</div>' : '') + '<div></div>';
    CBList.mount(host.lastChild, Object.assign({}, options, { rows: function () { return options.rows(null); } }));
  }
  /** reads every page of the dues for this side and draws it; a failed read shows the one failure card with Try again */
  async function open(body, page) {
    again = function () { open(body, page); };
    try {
      var reply = await bkDuesPages(function (more) { return api('booksDues', { query: Object.assign({}, page.query, more) }); });
      var currency = reply && reply.currency;
      await bkDuesHeldRead(reply, page.side); /* the pay side's head says what is held in dispute, or why it could not be read */
      bkDuesStore(reply);
      root.BK.duesSide = page.side;
      var facts = {};
      (reply.parties || []).forEach(function (row) { if (page.facts) facts[row.party_id] = page.facts(row); });
      var waiting = false;
      var reread = function () {
        if (waiting) return;
        waiting = true;
        setTimeout(function () { if (body.isConnected) open(body, page); }, 0);
      };
      var host = frame(body, page, reply, currency);
      root.BK.needsQuiet = tx('Nothing late or disputed') + ''; /* the chips line when there is nothing to chip; a page may put its own facts in front */
      if (page.quiet) root.BK.needsQuiet = page.quiet(reply, currency, root.BK.needsQuiet);
      root.BK.needsBrief = page.brief ? page.side : null;
      bkNeedsHead();
      bkDuesPatternBox(page.side, body, reply); /* before the list: the list measures it */
      draw(host, page, reply, currency, listOptions(page, currency, facts, reply, reread));
    } catch (failure) {
      body.innerHTML = scrErr(failure, tx(page.what), 'duesSideAgain()'); /* the one failure card, with Try again */
    }
  }
  root.duesSideAgain = function () { if (again) again(); };
  root.CBDuesSide = { open: open, rows: rows };
})(typeof window !== 'undefined' ? window : globalThis);
