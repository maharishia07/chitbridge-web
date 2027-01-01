/* app/books-daybook-drawn.js — the Day book as drawn (29 Dec, look-next.html): three figures, one table with the months as headings, a pencil per entry. The page as it was is one pick away
 * (View > Older view) and its code is not touched.
 * ID        BKS046
 * OWNER     cb-reports
 * RISK      money (display, and the doors of the pencil; every figure is the server's: total, totals, entries_by_day, drcr_by_day, each entry's total)
 * CARD      14-accounting/books
 * OWNS      the drawn page: what it reads, its head, the period, the search, the order
 * CALLED BY books-view-door.js (registered as the page 'daybook')
 * FLOW      GET /daybook, newest first, a page at a time ──▶ the table (the old page's own pager, search text and month totals) ──▶ a row opens its entry in the open box (CBOpenBox)
 */
'use strict';
(function (root) {
  var page = null;

  function fresh(body, viewMenu) {
    return { body: body, viewMenu: viewMenu, q: '', sort: { by: 'date', dir: -1 }, range: root.bkRange('db'), accounts: [], token: 0 };
  }

  function reply() {
    return root.BK.dv.r;
  }

  function entries() {
    return reply().entries || [];
  }

  /** who the entry was: the party, else the bank's or the writer's own words, else its own word. A reversal is named after the entry it reverses, when that entry is held. */
  function name(entry) {
    return nameAmong(entry, entries());
  }

  /** the same name among any list of entries (the Analytics window reads its own) */
  function nameAmong(entry, held) {
    if (entry.reverses_entry_id) {
      var first = held.filter(function (one) { return one.entry_id === entry.reverses_entry_id; })[0];
      if (first) return root.txf('{name}, reversal', { name: nameAmong(first, held) });
    }
    var said = root.bkDvParty(entry) || (entry.no_narration ? '' : root.dayBookBankWords(entry.narration));
    return said || root.dayBookRowParts(entry).head;
  }

  /** the entry's lines on one side: 'dr_minor' | 'cr_minor' */
  function linesOn(entry, key) {
    return (entry.lines || []).filter(function (line) { return line[key] > 0 || line[key] === null; }); /* sum-ok: only which side the line is on */
  }
  function firstCode(entry, key) {
    return String((linesOn(entry, key)[0] || {}).code || '');
  }

  function sideOf(entry, key) {
    var lines = linesOn(entry, key);
    if (!lines.length) return '';
    var more = lines.length > 1 ? ' <span class="lgd-oth">+' + (lines.length - 1) + '</span>' : ''; /* sum-ok: a count of lines */
    return '<span class="cbx-code">' + root.esc(lines[0].code) + '</span> ' + root.esc(lines[0].name) + more;
  }

  function mark(words, full) {
    return ' <span class="lgd-tag" title="' + root.esc(full) + '">' + root.esc(words) + '</span>';
  }

  function tags(entry) {
    var out = entry.reversed_by ? mark(root.tx('reversed'), root.tx('reversed by') + ' ' + entry.reversed_by) : '';
    var state = entry.evidence && root.CBEvidence && root.CBEvidence.stateOf(entry.evidence);
    return out + (state && state.rank < 3 ? mark(state.word, entry.evidence.flag_why || state.word) : '');
  }

  function amount(entry) {
    return root.dayBookTotal(entry);
  }

  function row(entry) {
    var currency = reply().currency, no = root.esc(entry.entry_no);
    return '<tr class="dbd-l" data-key="' + root.esc(entry.entry_id) + '" data-testid="dbd-line-' + no + '"><td class="dbd-d">' + root.esc(root.bkDvFmt(String(entry.posting_date).slice(0, 10), { day: '2-digit', month: 'short' })) + '</td>' + /* no-year-ok: the year stands in the month's heading and in the dates picked */
      '<td class="dbd-n" title="' + root.esc([root.bkDvParty(entry), entry.narration].filter(Boolean).join(' · ')) + '"><span class="dbd-w" data-cbo-acthost><span class="lgd-nm">' + root.esc(name(entry)) + '</span>' + tags(entry) + '</span></td>' +
      '<td class="dbd-s">' + sideOf(entry, 'dr_minor') + '</td><td class="dbd-s">' + sideOf(entry, 'cr_minor') + '</td><td class="num">' + root.esc(root.CBEntryBox.plain(amount(entry), currency)) + '</td></tr>';
  }

  /** the one pencil, in the open entry's head */
  function headPencil(head) {
    var key = head.getAttribute('data-key');
    var entry = entries().filter(function (one) { return String(one.entry_id) === key; })[0];
    if (!entry) return '';
    var words = root.esc(root.txf('Change {no}', { no: entry.entry_no }));
    /* the way out is the helpers': Escape closes the pencil's menu (CBEntryBox.pencil) and shuts the opened row (CBOpenBox) */
    return '<button type="button" class="lgd-pen" data-cbsid="BKS046-B01" data-dbd="pen" data-testid="dbd-pen-' + root.esc(entry.entry_no) + '" aria-haspopup="menu" aria-expanded="false" title="' + words + '" aria-label="' + words + '">' + root.CBEntryBox.PEN + '</button>';
  }

  /** a month's heading: the server's count of entries and its debit, for the whole month, however much of it is on the page */
  function monthRow(month) {
    var count = root.bkDvGroupEntries('month', month), sides = root.bkDvGroupDrCr('month', month, reply().currency);
    var words = root.bkDvFmt(month + '-01', { month: 'long', year: 'numeric' });
    return '<tr class="dbd-m" data-testid="dbd-month-' + month + '"><td colspan="4"><b>' + root.esc(words) + '</b>' + (count === null ? '' : ' <span class="lgd-oth">' + root.esc(root.txn('{count} entry', '{count} entries', count)) + '</span>') + '</td>' +
      '<td class="num"><b>' + (sides ? root.esc(root.CBEntryBox.plain(sides.dr, reply().currency)) : '') + '</b></td></tr>';
  }

  /** a link from another page (BAS: See them) opens the list narrowed; once, as the older list did (cap-books.js bkDvMount) */
  function takePreset() {
    var preset = root.BK.dvPreset;
    root.BK.dvPreset = null;
    root.BK.dvTie = preset ? root.BK.dvClaim : null; /* the returns netted off the claim are listed with the purchases */
    return (preset && preset.filt && preset.filt.evidence) || '';
  }

  /** the entries the narrowing and the search keep, in the order pressed (newest first is the order they arrive in) */
  function shown() {
    var want = page.q.trim().toLowerCase(), currency = reply().currency;
    var held = page.only ? entries().filter(function (entry) { return root.bkDvEvMatch(entry, page.only); }) : entries();
    var kept = want ? held.filter(function (entry) { return root.bkDvText(entry, currency).toLowerCase().indexOf(want) >= 0; }) : held.slice();
    if (page.sort.by === 'date' && page.sort.dir < 0) return kept;
    var ledger = function (side) { return function (first, second) { return firstCode(first, side).localeCompare(firstCode(second, side), undefined, { numeric: true }); }; };
    var by = {
      dr_minor: ledger('dr_minor'),
      cr_minor: ledger('cr_minor'),
      date: function (first, second) { return String(first.posting_date).localeCompare(String(second.posting_date)); },
      name: function (first, second) { return name(first).localeCompare(name(second), undefined, { numeric: true }); },
      amount: function (first, second) { return Number(amount(first) || 0) - Number(amount(second) || 0); } /* sum-ok: an order, no figure is made */
    }[page.sort.by];
    return kept.sort(function (first, second) { return by(first, second) * page.sort.dir; });
  }

  function head(by, words, num) {
    var mine = root.CBPageTop.sortMark(page.sort.by === by ? page.sort.dir : 0);
    return '<th' + (num ? ' class="num"' : '') + '><button type="button" class="lgd-sort" data-cbsid="BKS046-B02" data-dbd="sort" data-by="' + by + '" data-testid="dbd-sort-' + by + '">' + root.esc(root.tx(words)) + mine + '</button></th>';
  }

  /** one line that says the list is narrowed, how it adds up to the return's figure where the server said so, and the way off */
  function onlyLine() {
    if (!page.only) return '';
    var tie = root.BK.dvTie && root.CBEvidence.claimTie ? root.CBEvidence.claimTie(root.BK.dvTie, function (minor) { return root.bkMoney(minor, reply().currency); }, root.BK.dvForm) : '';
    return '<p class="lgd-say" data-testid="dbd-only">' + root.esc(root.txf('Only entries marked {mark}.', { mark: root.CBEvidence.words[page.only] })) + (tie ? ' ' + root.esc(tie) : '') +
      ' <button type="button" class="btn" data-cbsid="BKS046-B03" data-dbd="all" data-testid="dbd-only-off">' + root.esc(root.tx('Show all entries')) + '</button></p>';
  }

  /** the entries as one table, with a row for each month when sorted by date (a month's server totals are for the whole month, so none over a narrowed list) */
  function table() {
    var list = shown(), month = '', byMonth = page.sort.by === 'date' && !page.q.trim() && !page.only;
    if (!list.length) return onlyLine() + '<p class="lgd-say" data-testid="dbd-none">' + root.esc(page.q.trim() ? root.tx('No entry matches.') : root.txf('No entries between {from} and {to}.', { from: root.bkDate(page.range.from), to: root.bkDate(page.range.to) })) + '</p>';
    var rows = list.map(function (entry) {
      var key = root.bkDvKeyOf(entry.posting_date, 'month'), top = byMonth && key !== month ? monthRow(key) : '';
      month = key;
      return top + row(entry);
    }).join('');
    return onlyLine() + '<table class="dbd-t" data-testid="dbd-table"><thead><tr>' + head('date', 'Date') + head('name', 'Name') + head('dr_minor', 'Debit') + head('cr_minor', 'Credit') + head('amount', 'Amount', true) + '</tr></thead><tbody>' + rows + '</tbody></table>' +
      (reply().capped ? '<p class="lgd-say">' + root.esc(root.bkDvPartialNote(root.BK.dv)) + '</p>' : '');
  }

  function figure(value, words, testid) {
    return '<div class="dbd-fig" data-testid="' + testid + '"><b>' + root.esc(value) + '</b><span>' + root.esc(root.tx(words)) + '</span></div>';
  }

  function figures() {
    var held = reply(), totals = page.only ? null : held.totals; /* the period's count and total are not the narrowed list's */
    var count = page.only || held.total === undefined || held.total === null ? '' : figure(String(held.total), 'entries', 'dbd-count');
    var money = totals && totals.dr_minor !== null && totals.dr_minor !== undefined ? figure(root.bkMoney(totals.dr_minor, held.currency), 'debit = credit', 'dbd-total') : '';
    return count + money + '<div id="dbd_attn" data-testid="dbd-attn"></div>';
  }

  /* ── the row beside the page's title ── */
  function downloadMenu() {
    var choices = [['print', root.tx('Print')], ['pdf', root.tx('Print or save as PDF')], ['csv', root.tx('CSV file (Excel opens it)')]];
    return { key: 'get', label: root.tx('Download'), value: '', said: root.tx('Download'), options: choices, testid: 'dbd-get', plain: true };
  }

  /** a choice in the page's top row: the view, the period or the download */
  async function pickHead(key, value) {
    if (key === 'view-door') {
      if (value === 'older') root.document.body.classList.remove('lg-on'); /* the older page keeps the frame it always had */
      return root.CBViewDoor.pick('daybook', value);
    }
    if (key === 'period') {
      var next = root.CBDrawnPeriod.picked(value, root.BK.dbp, page.range);
      if (!next) return;
      root.BK.dbp = next;
      return root.bkTab('daybook');
    }
    if (key !== 'get') return; /* only Download prints: another menu's pick never reaches the printer */
    if (value !== 'csv') return root.print();
    await root.bkDvLoadAll();
    root.bkDvDownload(shown());
  }

  /* the door's own View menu, saying only which view stands ("New view"), as drawn */
  function viewMenu() {
    return Object.assign({}, page.viewMenu, { plain: true });
  }

  /** the title line of the Day book: the period, the menus, the search box and + Entry, through the one page-top helper */
  function headRow() {
    var words = root.tx('Find a name, ledger, amount');
    var phone = !!(root.matchMedia && root.matchMedia('(max-width: 620px)').matches); /* the long words are cut on a phone: the box says Find, its name stays whole */
    root.CBPageTop.head(root.bkTitleMore() || page.body.querySelector('[data-testid=dbd-headhere]'), page.body, {
      id: 'dbd', pick: pickHead, large: root.tx('Day book'),
      menus: [root.CBDrawnPeriod.menu(root.BK.dbp, page.range, 'dbd')], menusRight: [viewMenu(), downloadMenu()],
      find: { said: words, words: phone ? root.tx('Find') : words, typed: searchTyped },
      analytics: function () { return { area: 'daybook', from: page.range.from, to: page.range.to }; },
      add: root.bkReadOnlySeat() ? null : { words: root.tx('+ Entry'), testid: 'dbd-entry', press: function () { root.enOpen({ after: reload }); } }
    });
  }

  /** a search looks through every entry of the dates, so the rest is read first */
  async function searchTyped(typed) {
    page.q = typed;
    var mine = page;
    if (page.q.trim()) await root.bkDvLoadAll();
    if (page === mine) paintTable();
  }

  /* ── the table and its open box ── */
  function list() {
    return page.body.querySelector('[data-testid=dbd-body]');
  }

  function entryOf(line) {
    var id = line.getAttribute('data-key');
    return entries().filter(function (entry) { return entry.entry_id === id; })[0];
  }

  function fill(body, line) {
    var entry = entryOf(line);
    if (!entry) return;
    entry._currency = reply().currency;
    entry._canCorrect = reply().can_correct === true;
    body.innerHTML = root.CBEntryBox.html(entry, '', entries(), name(entry));
  }

  function boxOptions() {
    return { head: 'tr.dbd-l', fill: fill, single: true, act: headPencil };
  }

  /** the Amount column is as wide as its longest figure, measured on the page: an entry or a month in the millions is read whole */
  function fitAmounts(shell) {
    var need = 0;
    Array.from(shell.querySelectorAll('.dbd-t td.num')).forEach(function (cell) {
      if (cell.scrollWidth > cell.clientWidth) need = Math.max(need, cell.scrollWidth + 10); /* sum-ok: pixels */
    });
    if (need) shell.querySelector('.dbd-t th.num').style.width = need + 'px';
  }

  function paintTable() {
    var at = list().scrollTop;
    root.CBOpenBox.keep(list(), boxOptions(), function () {
      list().innerHTML = table();
      fitAmounts(list());
    });
    list().scrollTop = at;
  }

  async function more() {
    var held = reply();
    if (!held.next || root.BK.dv.busy) return;
    await root.bkDvOlder();
    if (reply() !== held) paintTable();
  }

  function reload() {
    root.CBEntryBox.forget();
    root.bkTab('daybook');
  }

  function goTo(no) {
    var line = Array.from(list().querySelectorAll('tr.dbd-l')).filter(function (one) { return (entryOf(one) || {}).entry_no === no; })[0];
    if (!line) return root.toast(root.bkNotShownWords(reply().next));
    if (!root.CBOpenBox.isOpen(line)) root.CBOpenBox.open(line, function (body) { fill(body, line); });
    line.scrollIntoView({ block: 'nearest' });
  }

  /** the pencil of a line: the entry's box of presses, with Correct opening under the line */
  function pencil(button) {
    var line = button.closest('tr.dbd-l'), entry = line && entryOf(line);
    if (!entry) return;
    root.CBEntryBox.pencil(button, {
      id: entry.entry_id, day: entry.posting_date, who: name(entry), amount: root.CBEntryBox.plain(amount(entry), reply().currency), changed: reload,
      correct: function (full) {
        var body = root.CBOpenBox.open(line, '');
        root.CBEntryFix.open(body, full, page.accounts, function (cancelled) {
          if (cancelled) root.CBOpenBox.close(line);
          else reload();
        });
      }
    });
  }

  function showAll() {
    page.only = '';
    root.BK.dvTie = null;
    page.body.querySelector('[data-testid=dbd-figs]').innerHTML = figures();
    if (root.CBAttention) root.CBAttention.mount(page.body.querySelector('#dbd_attn'), page.range, null, { nodoc: root.tx('without a receipt') });
    paintTable();
  }

  async function onClick(event) {
    var button = event.target.closest('[data-dbd]');
    if (!button) return;
    if (button.getAttribute('data-dbd') === 'pen') return pencil(button);
    if (button.getAttribute('data-dbd') === 'all') return showAll();
    var by = button.getAttribute('data-by');
    page.sort = { by: by, dir: page.sort.by === by ? -page.sort.dir : (by === 'date' ? -1 : 1) }; /* sum-ok: a direction */
    if (page.sort.by !== 'date' || page.sort.dir > 0) await root.bkDvLoadAll();
    paintTable();
  }

  function shell() {
    page.body.innerHTML = root.bkStmtCss() + '<div class="lgd-headhere" data-testid="dbd-headhere"></div><div class="dbd" data-testid="dbd"><div class="dbd-figs" data-testid="dbd-figs">' + figures() + '</div><div class="dbd-body" data-testid="dbd-body" tabindex="0"></div></div>';
    var body = list();
    body.addEventListener('click', onClick);
    body.addEventListener('scroll', function () { if (root.CBPageMore.nearEnd(body)) more(); }, { passive: true });
    root.CBOpenBox.bind(body, boxOptions());
    if (root.CBAttention) root.CBAttention.mount(page.body.querySelector('#dbd_attn'), page.range, null, { nodoc: root.tx('without a receipt') });
  }

  /** reads the period's entries and draws the page; a reply that arrives after the person left is dropped */
  async function paint(body, menu) {
    root.CBEntryBox.closePencil();
    root.BK.dbp = root.BK.dbp || root.bkDbPeriod('fy');
    page = fresh(body, menu);
    var mine = page;
    body.innerHTML = '<p class="lgd-say"><span class="spin"></span> ' + root.esc(root.tx('Reading the entries…')) + '</p>';
    try {
      var reads = await Promise.all([root.api('booksDaybook', { query: Object.assign({ limit: root.BK_PAGE, order: 'desc' }, page.range) }), root.api('booksAccounts'), root.booksDuesLoad(true)]);
      if (root.BK.tab !== 'daybook' || page !== mine) return;
      page.accounts = (reads[1] && reads[1].accounts) || [];
      root.BK.dv = { r: reads[0], range: page.range, api: null };
      page.only = takePreset();
      if (page.only) await root.bkDvLoadAll(); /* narrowed over every entry of the dates, not the first page */
      if (root.BK.tab !== 'daybook' || page !== mine) return;
      root.bkMarksIngest(reads[0]);
      root.bkEvidenceIngest(reads[0].entries);
      root.CBEntryBox.onGoto(goTo);
      root.document.body.classList.add('lg-on'); /* the Ledgers page's frame: the menu folded (its names open with the arrow) and only the table scrolls; without it the ledger names are cut at 1138 */
      shell();
      headRow();
      paintTable();
    } catch (failure) {
      body.innerHTML = root.bkErr(failure);
    }
  }

  root.CBDaybookName = nameAmong;
  root.CBViewDoor.register('daybook', paint);
})(typeof window !== 'undefined' ? window : globalThis);
