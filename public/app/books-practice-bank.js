/**
 * books-practice-bank.js — ACC-675: a firm's first page as "All clients: bank against books": four tiles, one row per client, its accounts on opening.
 *
 * OWNER     cb-finance
 * RISK      ui (screen only, behind its own switch; computes no figure)
 * ID        BKP675
 * OWNS      the view and its own switch (bookForm('firmbank'), off unless this device chose it): the words it adds to the client list's read (bank_books=1), the tiles, the list (CBList), the search and the filters
 * CALLED BY app/books-practice.js (read(): words(query) · draw(): draw(section, redraw)); network.html (script tag)
 * FLOW      the SAME read as the client list (GET /api/books-grants/practice) with bank_books=1 → data.bank_books.tiles and each client's bank_books → drawn here; no second read, no second list
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 *
 * Computes no figure: every balance, difference and state is the server's (lib/books-practice-bank.js). It only filters, sorts and counts the month squares.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var view = { pick: 'all', q: '', filt: {}, list: !!root.location && root.location.hash === '#clients' /* Network's "Client admin" lands on the work list */ };

  /** is this view switched on, on this device */
  function on() {
    return typeof root.bookForm === 'function' && root.bookForm('firmbank');
  }
  /** the query of the client list's read, with the bank words when the view is on */
  function words(query) {
    if (!on()) return query || '';
    return (query ? query + '&' : '?') + 'bank_books=1';
  }
  var PAGE_TITLE = 'All clients: bank against books';
  /** how many lines are not in the books, in words: the count is named in the sentence, never added to it */
  function countedLines(count) {
    if (typeof root.txn === 'function') return root.txn('{n} line not in books', '{n} lines not in books', count, { n: count });
    return [count, tr('lines not in books')].join(' ');
  }
  /** the words in the person's language */
  function tr(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  /** text made safe for the page */
  function escapeText(s) {
    return root.esc(s);
  }
  /* the Network page's row form says the currency once, in the column head: the one code all the figures are in; '' = several, the code stands in each row; null = the Home form */
  var rowCode = null;
  /** → the one currency of the rows and the total, or '' when there are several (nothing is ever added over two: the server totals per currency) */
  function oneCurrency(data) {
    var seen = {};
    (data.bank_books.tiles.difference || []).forEach(function (p) { seen[p.currency] = 1; });
    data.clients.forEach(function (c) { ((c.bank_books && c.bank_books.accounts) || []).forEach(function (a) { if (a.currency) seen[a.currency] = 1; }); });
    var codes = Object.keys(seen);
    return codes.length === 1 ? codes[0] : '';
  }
  /** a figure without a symbol, in the currency's own decimals */
  function plainFigure(minor, currency) {
    var digits = root.CBMoney.decimals(currency);
    return root.CBLocale.number(root.moneyRead({ amount_minor: minor, currency: currency }).amount, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  /** a figure with its currency, or a dash */
  function amountText(minor, currency) {
    if (minor == null) return '—';
    if (rowCode === null) return root.fmtMoney({ amount_minor: minor, currency: currency }, currency);
    return (currency === rowCode ? '' : currency + ' ') + plainFigure(minor, currency);
  }
  /** a day in the shop's form */
  function dayText(value) {
    return value ? (typeof root.shopDay === 'function' ? root.shopDay(value) : String(value).slice(0, 10)) : '—';
  }
  /** a month as words, in the shop's form; `short` leaves the year out (six months never hold the same one twice) */
  function monthWord(month, short) {
    var at = new Date(month + '-01T00:00:00Z');
    var form = short ? { month: 'short', timeZone: 'UTC' } : { month: 'short', year: 'numeric', timeZone: 'UTC' };
    return root.CBLocale && root.CBLocale.date ? root.CBLocale.date(at, form) : month; /* the one date writer; without it the plain month key, never a second formatter */
  }

  var TILES = [['all', 'clients'], ['agree', 'agree'], ['differ', 'difference'], ['unchecked', 'not checked']];
  var KEEP = {
    all: function () { return true; },
    agree: function (b) { return b.state === 'agree'; },
    differ: function (b) { return b.state === 'differ'; },
    unchecked: function (b) { return b.state !== 'agree' && b.state !== 'differ' && b.state !== 'not_shown'; }
  };
  /** the word under a client's difference when there is no figure */
  var STATE_WORDS = { agree: 'agrees', statement_missing: 'statement missing', no_statement: 'no statement', no_balance: 'no balance in the file', not_comparable: 'another currency', no_bank: 'no bank account yet', not_shown: 'costs not shared' };

  /** the size a row is ordered by */
  function sizeOf(b) {
    return (b.difference || []).reduce(function (most, part) { return Math.max(most, part.difference_minor); }, 0) /* sum-ok: the largest part, only to order the rows */;
  }
  /** the clients the tile, the search and the filters leave (the list unit orders them) */
  function rowsOf(data) {
    var needle = view.q.toLowerCase();
    return data.clients.filter(function (c) {
      return c.bank_books && KEEP[view.pick](c.bank_books) && passes(c) && String(c.name || '').toLowerCase().indexOf(needle) >= 0;
    });
  }
  function byName(a, b) {
    return String(a.name || '').localeCompare(String(b.name || ''));
  }
  /** the two orders: by name, and by the size of the difference (equal ones by name, A first, when the largest is on top) */
  var SORTS = [
    { key: 'difference', label: 'Difference', cmp: function (a, b) { return sizeOf(a.bank_books) - sizeOf(b.bank_books) || byName(b, a); } },
    { key: 'name', label: 'Client', cmp: byName }
  ];

  /** one square a month, and how many have a statement */
  function squares(facts) {
    var months = facts.months || [];
    if (!months.length) return '';
    var dueMonths = months.filter(function (m) { return m.have !== null; });
    var have = months.filter(function (m) { return m.have; }).length; /* sum-ok: a count of months that have a statement, from the server's list */
    var marks = months.map(function (m) {
      if (m.have === null) return '<i class="early" title="' + escapeText(monthWord(m.month) + ' · ' + tr('before the books began')) + '"></i>';
      return '<i class="' + (m.have ? 'ok' : 'none') + '" title="' + escapeText(monthWord(m.month) + ' · ' + tr(m.have ? 'statement kept' : 'no statement')) + '"></i>';
    }).join('');
    return '<span class="bpb-sq">' + marks + '</span><span class="sub">' + have + ' ' + escapeText(tr('of')) + ' ' + dueMonths.length + '</span>';
  }
  /** one balance column of the client row: the one account's figure, or how many accounts there are */
  function balanceCell(b, key) {
    var accounts = b.accounts || [];
    if (!accounts.length) return '—';
    if (accounts.length > 1) return '<span class="sub">' + accounts.length + ' ' + escapeText(tr('accounts')) + '</span>';
    return escapeText(amountText(accounts[0][key], accounts[0].currency));
  }
  /** the difference, or the word for why there is none */
  function differenceCell(b) {
    var one = (b.accounts || []).length === 1 ? b.accounts[0] : null;
    if (b.state === 'differ') {
      var text = one ? amountText(one.bank_minus_books_minor, one.currency) : b.difference.map(function (p) { return amountText(p.difference_minor, p.currency); }).join(' · ');
      return '<b class="bpb-x">' + escapeText(text) + '</b>';
    }
    return '<span class="' + (b.state === 'agree' ? 'bpb-g' : 'sub') + '">' + escapeText(tr(STATE_WORDS[b.state] || b.state)) + '</span>';
  }
  /** what is stored about the reason */
  function missingText(facts) {
    var gone = {};
    (facts.accounts || []).forEach(function (a) { (a.missing_months || []).forEach(function (m) { gone[m] = 1; }); });
    var months = Object.keys(gone).sort();
    if (!months.length) return '';
    var shown = (facts.months || []).filter(function (m) { return m.have !== null; }).length; /* sum-ok: a count of months the server says something about */
    if (months.length === shown && shown > 1) return tr('no statement for the last') + ' ' + shown + ' ' + tr('months');
    return tr('no statement for') + ' ' + months.map(function (m) { return monthWord(m, rowCode !== null); }).join(', ');
  }
  /** the count of lines still to answer is kept when the Bank page reads a statement: a file never read is said so, never "not explained" */
  function differsText(facts, saidAlready) {
    if (facts.state !== 'differ' || facts.open_lines) return '';
    var unread = (facts.accounts || []).some(function (a) { return a.state === 'differ' && a.uncounted_statements > 0; });
    if (unread) return tr('statement not read yet');
    return saidAlready ? '' : tr('not explained by open lines');
  }
  function reasonText(facts) {
    var said = [];
    if (facts.open_lines) said.push(countedLines(facts.open_lines));
    var missing = missingText(facts);
    if (missing) said.push(missing);
    var why = differsText(facts, said.length > 0);
    if (why) said.push(why);
    (facts.accounts || []).forEach(function (a) { if (a.same_day) said.push(a.same_day.words); }); /* the server's sentence; "Open the bank of this client" lists the statements */
    return escapeText(said.join(' · '));
  }
  /** the accounts of the opened client */
  function accountsHTML(c) {
    var accounts = (c.bank_books.accounts || []).map(function (a) {
      return '<tr><td>' + escapeText(a.label || a.name || a.code || '') + '</td><td>' + escapeText(dayText(a.statement_to)) + '</td><td class="r">' + escapeText(amountText(a.bank_minor, a.currency)) + '</td><td class="r">' + escapeText(amountText(a.books_minor, a.currency)) + '</td><td class="r">' +
        (a.bank_minus_books_minor == null ? '<span class="sub">' + escapeText(tr(STATE_WORDS[a.state] || a.state)) + '</span>' : escapeText(amountText(a.bank_minus_books_minor, a.currency))) + '</td></tr>';
    }).join('');
    if (!accounts) return '<div class="bpb-open sub">' + escapeText(tr('No bank account in the books')) + '</div>';
    return '<div class="bpb-open"><table><tr><th>' + escapeText(tr('Account')) + '</th><th>' + escapeText(tr('Statement to')) + '</th><th class="r">' + escapeText(tr('Bank balance')) + '</th><th class="r">' + escapeText(tr('Books balance')) + '</th><th class="r">' + escapeText(tr('Bank minus books')) + '</th></tr>' + accounts +
      '</table><button data-cbsid="BKP675-B01" type="button" class="act quiet" data-bpb-bank="' + escapeText(c.entity_id) + '" data-testid="firmbank-open-' + escapeText(c.entity_id) + '">' + escapeText(tr('Open the bank of this client')) + '</button></div>';
  }
  function nameColumn() {
    return { key: 'name', label: tr('Client'), sort: 'name', keep: true, w: 240, minw: 158, maxw: 240, cl: 1, html: true, cell: function (c) { return '<span class="bpb-name"><b title="' + escapeText(c.name) + '">' + escapeText(c.name) + '</b></span>'; } };
  }
  /** the difference also names the currency when all figures are in one */
  function differenceColumn() {
    return { key: 'difference', label: tr('Difference') + (rowCode ? ', ' + rowCode : ''), sort: 'difference', num: true, keep: true, w: 150, maxw: 170, cl: 1, nl: true, html: true, cell: function (c) { return differenceCell(c.bank_books); } };
  }
  /** a phone shows the client and the difference; a wider screen all six (none is left out for width: squeezed instead) */
  function columnsNow() {
    var pair = [nameColumn(), differenceColumn()];
    if (root.matchMedia && root.matchMedia('(max-width:700px)').matches) return pair;
    /* the unit never draws a column narrower than its head's words (9 px a letter): short heads where six columns must share less than 1300 px */
    var room = root.innerWidth >= 1300;
    var balance = function (key, label, field) { return { key: key, label: tr(label), num: true, keep: true, w: 112, maxw: 116, html: true, cell: function (c) { return balanceCell(c.bank_books, field); } }; };
    return pair.concat([
      { key: 'months', label: tr('Statements'), keep: true, w: 132, maxw: rowCode === null ? 190 : 132, minw: rowCode === null ? 190 : 0 /* the firm's Home shows "5 of 6" beside the squares */, html: true, cell: function (c) { return squares(c.bank_books); } },
      balance('bank', room ? 'Bank balance' : 'Bank', 'bank_minor'),
      balance('books', room ? 'Books balance' : 'Books', 'books_minor'),
      { key: 'why', label: tr('Why'), keep: true, stretch: true, w: 200, html: true, cell: function (c) { return '<span class="sub">' + reasonText(c.bank_books) + '</span>'; } }
    ]);
  }
  /** what the list unit is told (CBList, app/list-ctl.js): it draws the header that stays, the columns a person can size, the order and the opened row */
  function listSpec(data) {
    return {
      key: 'firmbank-rows' /* not 'firmbank': the unit names its own count after the key, and firmbank-count is our line */, t: tr, tools: { bar: false }, hl: false, wrapCut: false, oneOpen: true, bottom: 56 /* the count line under the list may take two lines on a phone */,
      rows: function () { return rowsOf(data); }, id: function (c) { return String(c.entity_id); },
      rowClass: function () { return 'bpb-row'; }, rowTid: function (c) { return 'firmbank-row-' + c.entity_id; },
      columns: columnsNow, defaultCols: function () { return columnsNow().map(function (column) { return column.key; }); } /* every one: the unit's own default is three */, sorts: SORTS, sortDefault: { key: 'difference', dir: -1 },
      next: accountsHTML, onOpen: opener(data),
      empty: { title: tr('No clients match') }
    };
  }
  /** how many are shown */
  function countLine(rows, data) {
    var tiles = data.bank_books.tiles;
    var line = rows.length + ' ' + tr('of') + ' ' + tiles.clients + ' ' + tr('clients');
    if (tiles.not_shown) line += ' · ' + tiles.not_shown + ' ' + tr('not shown: costs not shared');
    return line;
  }
  /** the differences added up, one figure for each currency (never one across two); it stands at the right end under its own words, never beside a count */
  function sumHTML(data) {
    var parts = data.bank_books.tiles.difference.map(function (p) { return amountText(p.difference_minor, p.currency); });
    if (!parts.length) return '';
    return '<span class="sub bpb-sum" data-testid="firmbank-sum" title="' + escapeText(tr('Differences are added up without their signs')) + '">' + escapeText(tr('differences together')) + ' <b>' + escapeText(parts.join(' · ')) + '</b></span>';
  }
  /** the view's own styles, added once */
  function addStyles() {
    if (doc.getElementById('bpb_css')) return;
    var node = doc.createElement('style');
    node.id = 'bpb_css';
    node.textContent = ROW_CSS + '.bpb{flex:1 1 100%;min-width:0}.bpb-t{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:8px 0}.bpb-t button{text-align:left;font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 14px;cursor:pointer}' +
      '.bpb-t button[aria-pressed=true]{border:2px solid var(--green)}.bpb-t b{display:block;font-size:28px;line-height:1.15}.bpb-f{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0 0 8px}.bpb-f input{font:inherit;min-height:36px;padding:4px 12px;border:1px solid var(--line);border-radius:10px}.bpb-sum{margin-inline-start:auto;white-space:nowrap}' +
      '.bpb-wrap{border:1px solid var(--line);border-radius:12px;background:var(--card);overflow:hidden}.bpb-x{color:var(--red-i)}.bpb-g{color:var(--green)}.bpb-sq{display:inline-grid;grid-template-columns:repeat(6,14px);gap:3px;margin-inline-end:8px;vertical-align:middle}.bpb-sq i{height:13px;border-radius:3px;background:var(--green)}.bpb-sq i.early{background:transparent}.bpb-sq i.none{background:transparent;border:1.5px dashed var(--warn,var(--amber-i,currentColor))}' +
      '.bpb-wrap .cbl-cell .sub{font-family:var(--sans,inherit)}' +
      '.bpb-closed{display:flex;flex-direction:column;gap:4px;padding:12px 14px;margin:8px 0;border:1px solid var(--line);border-radius:12px;background:var(--card)}' +
      '.bpb-open{padding:4px 12px 8px}.bpb-open table{width:auto;border-collapse:collapse}.bpb-open th{text-align:left;font-size:13px}.bpb-open td,.bpb-open th{padding:4px 12px}.bpb-open .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}@media(max-width:700px){.bpb-open table{display:block;overflow-x:auto}.bpb-t{grid-template-columns:repeat(2,1fr)}.bpb-t b{font-size:20px}}';
    doc.head.appendChild(node);
  }
  /** the firm's Home: Add a client beside Work list (books-practice-mine.js, the one door to the Network page's form) */
  function addDoor() { var kit = root.CBPracticeKit; return kit && kit.addClientForOwner ? kit.addClientForOwner() : ''; }
  /** no client's figures may be shown: one sentence with the place where it is changed, then the client names; never tiles of 0 */
  function closedHTML(data, lead) {
    /* what the client shared stands in grant.can_see_costs whoever reads: shared and still not shown = this person's own sight of costs */
    var ownSight = data.clients.some(function (c) { return c.grant && c.grant.can_see_costs === true; });
    var said = ownSight ? "Your firm's owner has not opened the figures to you." : 'No client has shared costs with your practice.';
    var where = ownSight ? 'The owner opens them in CB Employees: your name, then Access.' : 'Each client opens them where it gave your practice access to its books.';
    var head = lead ? '<div class="bpb-one">' + lead + '</div>' : '<div class="bp-head"><h2>' + escapeText(tr(PAGE_TITLE)) + '</h2><button data-cbsid="BKP675-B04" type="button" class="bp-bandtab" data-bpb-list="1" data-testid="firmbank-list">' + escapeText(tr('Work list')) + '</button>' + addDoor() + '</div>';
    return '<div class="bpb" data-testid="firmbank">' + head +
      '<div class="bpb-closed" role="status" data-testid="firmbank-closed"><b>' + escapeText(tr(said)) + '</b><span class="sub">' + escapeText(tr(where)) + '</span></div>' +
      '<div class="bpb-wrap" data-bpb-names="1"></div></div>';
  }
  function closedSpec(data) { /* no figure to show, but each client's Bank still opens */
    return { key: 'firmbank-names', t: tr, tools: { bar: false }, hl: false, rows: data.clients, id: function (c) { return String(c.entity_id); }, rowClass: function () { return 'bpb-row'; }, columns: [nameColumn()], onOpen: opener(data) };
  }
  /** the row form's two filters, over what the client list filters today: the health word and who holds the client */
  var STATUS = [['good', 'Doing well'], ['watch', 'Watch'], ['help', 'Needs help'], ['none', 'Not enough books yet']];
  function holderNames(c) {
    return (c.holders || []).map(function (h) { return h.name || ''; });
  }
  function passes(c) {
    var status = view.filt.status, held = view.filt.held;
    if (status && !(c.health && c.health.status === status)) return false;
    if (!held) return true;
    var names = holderNames(c);
    return held === ' none' ? !names.length : names.indexOf(held) >= 0;
  }
  function selectHTML(key, label, options) {
    return '<label>' + escapeText(tr(label)) + ' <select data-cbsid="BKP675-S02" data-bpb-filt="' + key + '" data-testid="firmbank-filt-' + key + '"><option value="">' + escapeText(tr('All')) + '</option>' +
      options.map(function (o) { return '<option value="' + escapeText(o[0]) + '"' + (view.filt[key] === o[0] ? ' selected' : '') + '>' + escapeText(o[1]) + '</option>'; }).join('') + '</select></label>';
  }
  /** Held by is offered only where the server sends holders */
  function filtersHTML(data) {
    var people = {};
    data.clients.forEach(function (c) { holderNames(c).forEach(function (name) { people[name] = 1; }); });
    var held = data.clients.some(function (c) { return Array.isArray(c.holders); });
    return '<details class="bpb-filters" data-testid="firmbank-filters"><summary>' + escapeText(tr('Filters')) + '</summary><div>' + selectHTML('status', 'Status', STATUS.map(function (s) { return [s[0], tr(s[1])]; })) +
      (held ? selectHTML('held', 'Held by', [[' none', tr('Unassigned')]].concat(Object.keys(people).sort().map(function (name) { return [name, name]; }))) : '') + '</div></details>';
  }
  /** the four counts, the server's own */
  function tilesHTML(tiles) {
    var counts = { all: tiles.clients, agree: tiles.agree, differ: tiles.differ, unchecked: tiles.not_checked };
    return TILES.map(function (t) {
      return '<button data-cbsid="BKP675-B05" type="button" aria-pressed="' + (view.pick === t[0]) + '" data-bpb-pick="' + t[0] + '" data-testid="firmbank-tile-' + t[0] + '"><b>' + counts[t[0]] + '</b><span>' + escapeText(tr(t[1])) + '</span></button>';
    }).join('');
  }
  function searchHTML() {
    return '<input data-cbsid="BKP675-I01" type="search" data-bpb-q="1" data-testid="firmbank-search" value="' + escapeText(view.q) + '" placeholder="' + escapeText(tr('Find a client')) + '" aria-label="' + escapeText(tr('Find a client')) + '">';
  }
  function countHTML(rows, data) {
    return '<span class="sub" data-testid="firmbank-count">' + escapeText(countLine(rows, data)) + '</span>';
  }
  function tableHTML() {
    return '<div class="bpb-wrap" data-bpb-body="1"></div>';
  }
  /** the day the figures stand at, and what the month squares cover */
  function asAtWords(data) {
    return tr('to') + ' ' + dayText(data.bank_books.as_at) + ' · ' + tr('statements of the last 6 months');
  }
  /** the Network page's form: the view picker (lead), the four counts, the search, Filters and the page's own buttons (tail) in ONE row, the count line under the list */
  function rowHTML(data, given) {
    var rows = rowsOf(data);
    return '<div class="bpb bpb-page" data-testid="firmbank"><div class="bpb-one">' + given.lead + '<div class="bpb-t">' + tilesHTML(data.bank_books.tiles) + '</div>' + searchHTML() + filtersHTML(data) + (given.tail || '') + '</div>' + tableHTML() +
      '<div class="bpb-f">' + countHTML(rows, data) + '<span class="sub">' + escapeText(asAtWords(data)) + '</span>' + sumHTML(data) + '</div></div>';
  }
  /** the whole view; given = the Network page's row form (its view picker and buttons), none = the firm's Home */
  function html(data, given) {
    var tiles = data.bank_books.tiles;
    rowCode = given ? oneCurrency(data) : null;
    if (tiles.clients > 0 && tiles.not_shown === tiles.clients) return closedHTML(data, given && given.lead);
    if (given) return rowHTML(data, given);
    var rows = rowsOf(data);
    return '<div class="bpb" data-testid="firmbank"><div class="bp-head"><h2>' + escapeText(tr(PAGE_TITLE)) + '</h2><span class="sub">' + escapeText(asAtWords(data)) + '</span><button data-cbsid="BKP675-B06" type="button" class="bp-bandtab" data-bpb-list="1" data-testid="firmbank-list">' + escapeText(tr('Work list')) + '</button>' + addDoor() + '</div>' +
      '<div class="bpb-t">' + tilesHTML(tiles) + '</div><div class="bpb-f">' + searchHTML() + countHTML(rows, data) + sumHTML(data) + '</div>' + tableHTML() + '</div>';
  }
  /** a row's press, the same from the list and from the names alone */
  function opener(data) { return function (c) { openBank(data, String(c.entity_id)); }; }
  /** open this client's bank page */
  function openBank(data, id) {
    var client = data.clients.filter(function (c) { return String(c.entity_id) === id; })[0] || {};
    root.location.href = root.CBBooksActing.auditAddressOf({ id: id }, 'bank', '', client.role);
  }
  /** a press: a tile picks its clients, "Work list" leaves this view, the button under an opened client goes to its bank */
  function pressed(event, data, redraw) {
    var at = event.target.closest && event.target.closest('[data-bpb-pick],[data-bpb-list],[data-bpb-bank]');
    if (!at) return;
    if (at.hasAttribute('data-bpb-bank')) return openBank(data, at.getAttribute('data-bpb-bank'));
    if (at.hasAttribute('data-bpb-list')) view.list = true;
    else view.pick = at.getAttribute('data-bpb-pick');
    redraw();
  }
  /** the list unit is there on the Network page; Home loads it through the client list's own loader */
  function mountWhenReady(host, spec, then) {
    var mount = function () { then(root.CBList.mount(host, spec)); };
    if (root.CBList) return mount();
    root.CBPracticeKit.withList(mount);
  }
  /** the firm's journals button: its three files are not needed for the first row, so they come after it (books-practice's own loader) */
  var door = null; /* the latest draw, while the files are on their way */
  function journalsDoor(head, section, redraw, clients) {
    var waiting = door;
    door = [head, section, redraw, clients];
    if (waiting) return;
    var offer = function () {
      var last = door;
      door = null;
      if (last && root.CBFirmJournals && root.CBFirmJournals.offer) root.CBFirmJournals.offer(last[0], last[1], last[2], last[3]);
    };
    var shared = root.CBPracticeKit;
    if (root.CBFirmJournals || !shared || !shared.withList) return offer();
    shared.withList(offer, ['books-journal-choose', 'books-journal-actions', 'books-journals-all'], function () {
      return !!root.CBFirmJournals;
    });
  }

  /** one listener set on the view; the search and the filters repaint the rows only, so the box keeps the cursor */
  function wire(box, data, redraw) {
    box.onclick = function (event) { pressed(event, data, redraw); };
    var names = box.querySelector('[data-bpb-names]');
    if (names) return mountWhenReady(names, closedSpec(data), function () {});
    var list = null;
    var repaintRows = function () {
      if (list) list.refresh();
      box.querySelector('[data-testid="firmbank-count"]').textContent = countLine(rowsOf(data), data);
    };
    mountWhenReady(box.querySelector('[data-bpb-body]'), listSpec(data), function (mounted) { list = mounted; });
    box.onchange = function (event) {
      var key = event.target.getAttribute && event.target.getAttribute('data-bpb-filt');
      if (!key) return;
      view.filt[key] = event.target.value;
      repaintRows();
    };
    box.querySelector('[data-bpb-q]').oninput = function (event) {
      view.q = event.target.value;
      repaintRows();
    };
  }
  /** in the work list, the one button back to this view, beside the list's head */
  function offerReturn(section, redraw) {
    root.setTimeout(function () {
      var head = section.querySelector('.bp-head');
      if (!head || head.querySelector('[data-bpb-back]')) return;
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'bp-bandtab';
      button.setAttribute('data-bpb-back', '1');
      button.setAttribute('data-testid', 'firmbank-back');
      button.textContent = tr('Bank against books');
      button.onclick = function () { view.list = false; redraw(); };
      head.appendChild(button);
    }, 0);
  }
  /** the row form's styles (Network page): one line from 1100 px up; a phone shows the picker, the counts, then the search */
  var ROW_CSS = '.bpb-page{--green:var(--green-d);--warn:var(--amber-i);--card:var(--surface,Canvas)}.bpb.bpb-page .bpb-f{margin:6px 0 0}.bpb.bpb-page .bpb-sq+.sub{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.bpb.bpb-page .bpb-sq{margin:0}@media(min-width:701px){.bpb.bpb-page .bpb-name b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:17em}}' +
    '.bpb-one{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 8px}.bpb-one .bpb-t{display:flex;gap:6px;margin:0}.bpb-one .bpb-t button{display:flex;gap:4px;align-items:baseline;padding:3px 7px;font-size:12px}.bpb-one .bpb-t b{font-size:18px}.bpb-one input{font:inherit;flex:1 1 60px;min-width:0;min-height:36px;padding:4px 8px;border:1px solid var(--line);border-radius:9px}' +
    '.bpb-filters{position:relative}.bpb-filters summary,.bpb-one .nw-act,.bpb-one [data-testid="jn-door"]{list-style:none;cursor:pointer;font:inherit;font-size:13px;line-height:20px;padding:7px 8px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:inherit;text-decoration:none}.bpb-filters>div{position:absolute;right:0;z-index:20;display:flex;flex-direction:column;gap:8px;padding:10px;min-width:220px;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px var(--line)}.bpb-filters label{display:flex;justify-content:space-between;gap:8px}' +
    '.bpb-one .nw-act[data-nwadd]{order:2;margin-inline-start:auto;background:var(--green);border-color:var(--green);color:var(--accent-ink);font-weight:600}.bpb-one [data-testid="jn-door"]{order:1}' + /* Add a client stays last: top right on all three views */
    /* 1100 to 1299 px (a small laptop, the side menu out): everything a little closer, so the row stays one line and Why stays in sight */
    '@media(min-width:1100px) and (max-width:1299px){.bpb-one{gap:4px}.bpb-one select{font-size:12.5px!important;max-width:140px}.bpb-one input{flex-basis:36px}.bpb-one .bpb-t{gap:4px}.bpb-one .bpb-t button{padding:3px 5px}.bpb-one .nw-act,.bpb-filters summary,.bpb-one [data-testid="jn-door"]{padding-inline:5px;font-size:12px}.bpb.bpb-page .bpb-name b{max-width:14em}.bpb.bpb-page .bpb-sq{grid-template-columns:repeat(6,11px);gap:2px;margin:0}.bpb.bpb-page .bpb-sq i{height:11px}}' +
    '@media(max-width:700px){.bpb-one select{flex:1 1 100%}.bpb-one .bpb-t{flex:1 1 100%}.bpb-one .bpb-t button{flex:1;flex-direction:column;align-items:center;gap:0}.bpb-one input{flex:1 1 100%}}';
  /** → the answer to draw from: the Network page's own, else the practice list's while the switch is on; null = nothing this view can draw */
  function dataFor(given) {
    if (!given && !on()) return null;
    var practice = root.CBPracticeKit && root.CBPracticeKit.practiceState;
    var data = given ? given.data : practice && practice.data;
    return data && data.bank_books && Array.isArray(data.clients) ? data : null;
  }
  /** → true when this view is drawn in the section; false leaves the client list as it is (switch off, an older server, or the person chose the work list) */
  function draw(section, redraw, given) {
    var data = dataFor(given);
    if (!data) return false;
    if (view.list && !given) {
      offerReturn(section, redraw);
      return false;
    }
    addStyles();
    section.innerHTML = html(data, given);
    wire(section.querySelector('[data-testid="firmbank"]'), data, redraw);
    journalsDoor(section.querySelector('.bpb-one, .bp-head'), section, redraw, data.clients); /* the journals view's own button, fetched once the list is drawn */
    return true;
  }

  root.CBPracticeBank = { PAGE_TITLE: PAGE_TITLE, on: on, words: words, draw: draw };
})(typeof window !== 'undefined' ? window : this);
