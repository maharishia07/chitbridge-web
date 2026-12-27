/**
 * books-practice-bank.js — ACC-675: a firm's first page as "All clients: bank against books": four tiles, one row per client, its accounts on opening.
 *
 * OWNER     cb-finance
 * RISK      ui (screen only, behind its own switch; computes no figure)
 * ID        BKP675
 * OWNS      the view and its own switch (bookForm('firmbank'), off unless this device chose it): the words it adds to the client list's read (bank_books=1), the tiles, the table, the search, the sort and the opened row
 * CALLED BY app/books-practice.js (read(): words(query) · draw(): draw(section, redraw)); index.html (script tag)
 * FLOW      the SAME read as the client list (GET /api/books-grants/practice) with bank_books=1 → data.bank_books.tiles and each client's bank_books → drawn here; no second read, no second list
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 *
 * Computes no figure: every balance, difference and state is the server's (lib/books-practice-bank.js). It only filters, sorts and counts the month squares.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var view = { pick: 'all', sort: 'difference', dir: -1, q: '', filt: {}, open: null, list: !!root.location && root.location.hash === '#clients' /* Network's "Client admin" lands on the work list */ };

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
    return root.CBLocale && root.CBLocale.date ? root.CBLocale.date(at, form) : at.toLocaleDateString(undefined, form);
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
  /** the clients the tile, the search and the sort leave */
  function rowsOf(data) {
    var needle = view.q.toLowerCase();
    var rows = data.clients.filter(function (c) {
      return c.bank_books && KEEP[view.pick](c.bank_books) && passes(c) && String(c.name || '').toLowerCase().indexOf(needle) >= 0;
    });
    var by = view.sort === 'name' ? function (c) { return String(c.name || '').toLowerCase(); } : function (c) { return sizeOf(c.bank_books); };
    return rows.sort(function (a, b) {
      var x = by(a), y = by(b);
      if (x === y) return String(a.name || '').localeCompare(String(b.name || ''));
      return (x > y ? 1 : -1) * view.dir;
    });
  }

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
    return escapeText(said.join(' · '));
  }
  /** the accounts of the opened client */
  function accountRows(c) {
    var accounts = (c.bank_books.accounts || []).map(function (a) {
      return '<tr><td>' + escapeText(a.label || a.name || a.code || '') + '</td><td>' + escapeText(dayText(a.statement_to)) + '</td><td class="r">' + escapeText(amountText(a.bank_minor, a.currency)) + '</td><td class="r">' + escapeText(amountText(a.books_minor, a.currency)) + '</td><td class="r">' +
        (a.bank_minus_books_minor == null ? '<span class="sub">' + escapeText(tr(STATE_WORDS[a.state] || a.state)) + '</span>' : escapeText(amountText(a.bank_minus_books_minor, a.currency))) + '</td></tr>';
    }).join('');
    return '<tr class="bpb-open"><td colspan="6"><table><tr><th>' + escapeText(tr('Account')) + '</th><th>' + escapeText(tr('Statement to')) + '</th><th class="r">' + escapeText(tr('Bank balance')) + '</th><th class="r">' + escapeText(tr('Books balance')) + '</th><th class="r">' + escapeText(tr('Bank minus books')) + '</th></tr>' + accounts +
      '</table><button data-cbsid="BKP675-B01" type="button" class="btn" data-bpb-bank="' + escapeText(c.entity_id) + '" data-testid="firmbank-open-' + escapeText(c.entity_id) + '">' + escapeText(tr('Open the bank of this client')) + '</button></td></tr>';
  }
  /** the table rows */
  function bodyHTML(rows) {
    if (!rows.length) return '<tr><td colspan="6" class="sub">' + escapeText(tr('No clients match')) + '</td></tr>';
    return rows.map(function (c) {
      var b = c.bank_books;
      var open = view.open === String(c.entity_id);
      var more = (b.accounts || []).length ? '<button data-cbsid="BKP675-B02" type="button" class="bpb-more" aria-expanded="' + open + '" aria-label="' + escapeText(tr('Show the accounts')) + '" data-bpb-more="' + escapeText(c.entity_id) + '" data-testid="firmbank-more-' + escapeText(c.entity_id) + '">' + (open ? '▾' : '▸') + '</button>' : '<span class="bpb-more"></span>';
      return '<tr class="bpb-row" tabindex="0" data-bpb-row="' + escapeText(c.entity_id) + '" data-testid="firmbank-row-' + escapeText(c.entity_id) + '"><td><span class="bpb-name">' + more + '<b title="' + escapeText(c.name) + '">' + escapeText(c.name) + '</b></span></td><td class="r">' + differenceCell(b) + '</td><td class="bpb-wide">' + squares(b) + '</td><td class="r bpb-wide">' + balanceCell(b, 'bank_minor') + '</td><td class="r bpb-wide">' +
        balanceCell(b, 'books_minor') + '</td><td class="sub bpb-wide">' + reasonText(b) + '</td></tr>' + (open && (b.accounts || []).length ? accountRows(c) : '');
    }).join('');
  }
  /** how many are shown, and the differences together */
  function countLine(rows, data) {
    var tiles = data.bank_books.tiles;
    var line = rows.length + ' ' + tr('of') + ' ' + tiles.clients + ' ' + tr('clients');
    if (tiles.difference.length) line += ' · ' + tr('differences together') + ' ' + tiles.difference.map(function (p) { return amountText(p.difference_minor, p.currency); }).join(' · ');
    if (tiles.not_shown) line += ' · ' + tiles.not_shown + ' ' + tr('not shown: costs not shared');
    return line;
  }
  /** the column heads, the sortable ones as buttons */
  /** a column's words: the difference also names the currency when all figures are in one */
  function headWords(key, words) {
    var code = key === 'difference' && rowCode ? ', ' + rowCode : '';
    var mark = key && key === view.sort ? (view.dir < 0 ? ' ↓' : ' ↑') : '';
    return escapeText(tr(words) + code) + mark;
  }
  /** one column head; the figures' columns stand to the right, all after the second leave on a phone */
  function headCell(col, n) {
    var text = headWords(col[0], col[1]);
    var figures = [1, 3, 4].indexOf(n) >= 0;
    var inner = col[0] ? '<button data-cbsid="BKP675-B03" type="button" data-bpb-sort="' + col[0] + '">' + text + '</button>' : text;
    return '<th class="' + (figures ? 'r' : '') + (n > 1 ? ' bpb-wide' : '') + '">' + inner + '</th>';
  }
  function headHTML() {
    var cols = [['name', 'Client'], ['difference', 'Difference'], ['', 'Statements, last 6 months'], ['', 'Bank balance'], ['', 'Books balance'], ['', 'Why']];
    return cols.map(headCell).join('');
  }
  /** the view's own styles, added once */
  function addStyles() {
    if (doc.getElementById('bpb_css')) return;
    var node = doc.createElement('style');
    node.id = 'bpb_css';
    node.textContent = ROW_CSS + '.bpb{flex:1 1 100%;min-width:0}.bpb-t{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:8px 0}.bpb-t button{text-align:left;font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 14px;cursor:pointer}' +
      '.bpb-t button[aria-pressed=true]{border:2px solid var(--green)}.bpb-t b{display:block;font-size:28px;line-height:1.15}.bpb-f{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0 0 8px}.bpb-f input{font:inherit;min-height:36px;padding:4px 12px;border:1px solid var(--line);border-radius:10px}.bpb-n{margin-inline-start:auto}' +
      '.bpb-wrap{overflow:auto;max-height:62vh;border:1px solid var(--line);border-radius:12px;background:var(--card)}.bpb table{border-collapse:collapse;width:100%}.bpb th{position:sticky;top:0;background:var(--card);text-align:left;font-size:13px;padding:8px 10px;white-space:nowrap}.bpb th button{all:unset;cursor:pointer}.bpb th button:focus-visible{outline:2px solid var(--blue)}' +
      '.bpb td{padding:8px 10px;border-top:1px solid var(--line)}.bpb .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.bpb-row{cursor:pointer}.bpb-x{color:var(--red-i)}.bpb-g{color:var(--green)}.bpb-sq{display:inline-grid;grid-template-columns:repeat(6,14px);gap:3px;margin-inline-end:8px;vertical-align:middle}.bpb-sq i{height:13px;border-radius:3px;background:var(--green)}.bpb-sq i.early{background:transparent}.bpb-sq i.none{background:transparent;border:1.5px dashed var(--warn)}' +
      '.bpb-name{display:flex;align-items:center}.bpb-more{all:unset;flex:none;display:inline-block;width:28px;min-height:28px;text-align:center;cursor:pointer}.bpb-more:focus-visible{outline:2px solid var(--blue)}@media(max-width:700px){.bpb>.bpb-wrap>table>thead .bpb-wide,.bpb>.bpb-wrap>table>tbody>tr>td.bpb-wide{display:none}.bpb-open table{display:block;overflow-x:auto}}' +
      '.bpb-closed{display:flex;flex-direction:column;gap:4px;padding:12px 14px;margin:8px 0;border:1px solid var(--line);border-radius:12px;background:var(--card)}' +
      '.bpb-open table{width:auto}.bpb-open th{position:static}.bpb-open td{border:0;padding:4px 12px}@media(max-width:700px){.bpb-t{grid-template-columns:repeat(2,1fr)}.bpb-t b{font-size:20px}}';
    doc.head.appendChild(node);
  }
  /** no client's figures may be shown: one sentence with the place where it is changed, then the client names; never tiles of 0 */
  function closedHTML(data, lead) {
    /* what the client shared stands in grant.can_see_costs whoever reads: shared and still not shown = this person's own sight of costs */
    var ownSight = data.clients.some(function (c) { return c.grant && c.grant.can_see_costs === true; });
    var said = ownSight ? "Your firm's owner has not opened the figures to you." : 'No client has shared costs with your practice.';
    var where = ownSight ? 'The owner opens them in CB Employees: your name, then Access.' : 'Each client opens them where it gave your practice access to its books.';
    var head = lead ? '<div class="bpb-one">' + lead + '</div>' : '<div class="bp-head"><h2>' + escapeText(tr(PAGE_TITLE)) + '</h2><button data-cbsid="BKP675-B04" type="button" class="btn" data-bpb-list="1" data-testid="firmbank-list">' + escapeText(tr('Work list')) + '</button></div>';
    return '<div class="bpb" data-testid="firmbank">' + head +
      '<div class="bpb-closed" role="status" data-testid="firmbank-closed"><b>' + escapeText(tr(said)) + '</b><span class="sub">' + escapeText(tr(where)) + '</span></div>' +
      '<div class="bpb-wrap"><table><thead><tr><th>' + escapeText(tr('Client')) + '</th></tr></thead><tbody>' +
      data.clients.map(function (c) { return '<tr><td><b>' + escapeText(c.name) + '</b></td></tr>'; }).join('') + '</tbody></table></div></div>';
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
    return '<span class="sub bpb-n" data-testid="firmbank-count" title="' + escapeText(tr('Differences are added up without their signs')) + '">' + escapeText(countLine(rows, data)) + '</span>';
  }
  function tableHTML(rows) {
    return '<div class="bpb-wrap"><table><thead><tr>' + headHTML() + '</tr></thead><tbody data-bpb-body="1">' + bodyHTML(rows) + '</tbody></table></div>';
  }
  /** the Network page's form: the view picker (lead), the four counts, the search, Filters and the page's own buttons (tail) in ONE row, the count line under the list */
  function rowHTML(data, given) {
    var rows = rowsOf(data);
    return '<div class="bpb bpb-page" data-testid="firmbank"><div class="bpb-one">' + given.lead + '<div class="bpb-t">' + tilesHTML(data.bank_books.tiles) + '</div>' + searchHTML() + filtersHTML(data) + (given.tail || '') + '</div>' + tableHTML(rows) +
      '<div class="bpb-f">' + countHTML(rows, data) + '<span class="sub">' + escapeText(tr('to') + ' ' + dayText(data.bank_books.as_at)) + '</span></div></div>';
  }
  /** the whole view; given = the Network page's row form (its view picker and buttons), none = the firm's Home */
  function html(data, given) {
    var tiles = data.bank_books.tiles;
    rowCode = given ? oneCurrency(data) : null;
    if (tiles.clients > 0 && tiles.not_shown === tiles.clients) return closedHTML(data, given && given.lead);
    if (given) return rowHTML(data, given);
    var rows = rowsOf(data);
    return '<div class="bpb" data-testid="firmbank"><div class="bp-head"><h2>' + escapeText(tr(PAGE_TITLE)) + '</h2><span class="sub">' + escapeText(tr('to') + ' ' + dayText(data.bank_books.as_at)) + '</span><button data-cbsid="BKP675-B06" type="button" class="bp-bandtab" data-bpb-list="1" data-testid="firmbank-list">' + escapeText(tr('Work list')) + '</button></div>' +
      '<div class="bpb-t">' + tilesHTML(tiles) + '</div><div class="bpb-f">' + searchHTML() + countHTML(rows, data) + '</div>' + tableHTML(rows) + '</div>';
  }
  /** open this client's bank page */
  function openBank(data, id) {
    var client = data.clients.filter(function (c) { return String(c.entity_id) === id; })[0] || {};
    root.location.href = root.CBBooksActing.auditAddressOf({ id: id }, 'bank', '', client.role);
  }
  /** open or close a client row */
  function toggle(id) {
    view.open = view.open === id ? null : id;
  }
  /* the one Escape of this view, registered once; it shuts the row open in the view drawn last */
  var rowExit = null, shutRow = null;
  /** Escape shuts the open client row, through the one helper every box uses */
  function offerEscape(shut) {
    shutRow = shut;
    if (rowExit || !root.CBSheetKeys) return;
    rowExit = root.CBSheetKeys.exit(null, {
      open: function () { return view.open !== null && !!doc.querySelector('[data-testid="firmbank"]'); },
      close: function () { shutRow(); },
      opener: function () { return null; }
    });
  }
  /** a tile picks its clients, a column head sorts (the same head again turns it round), "Work list" leaves this view */
  function chosen(at) {
    if (at.hasAttribute('data-bpb-list')) { view.list = true; return; }
    if (at.hasAttribute('data-bpb-pick')) { view.pick = at.getAttribute('data-bpb-pick'); view.open = null; return; }
    var sort = at.getAttribute('data-bpb-sort');
    var turned = sort === 'name' ? 1 : -1;
    view.dir = view.sort === sort ? -view.dir : turned;
    view.sort = sort;
  }
  /** a press: a tile, a sort, the work list, a client row or its bank */
  function pressed(event, data, redraw, repaintRows) {
    var at = event.target.closest && event.target.closest('[data-bpb-pick],[data-bpb-sort],[data-bpb-list],[data-bpb-bank],[data-bpb-more],[data-bpb-row]');
    if (!at) return;
    if (at.hasAttribute('data-bpb-bank')) return openBank(data, at.getAttribute('data-bpb-bank'));
    if (at.hasAttribute('data-bpb-more')) { toggle(at.getAttribute('data-bpb-more')); return repaintRows(); }
    if (at.hasAttribute('data-bpb-row')) return openBank(data, at.getAttribute('data-bpb-row'));
    chosen(at);
    redraw();
  }
  /** one listener set on the view; the search repaints the rows only, so the box keeps the cursor */
  function wire(box, data, redraw) {
    var body = box.querySelector('[data-bpb-body]');
    if (!body) { /* the closed view: only the way to the work list */
      var toList = box.querySelector('[data-bpb-list]');
      if (toList) toList.onclick = function () { view.list = true; redraw(); };
      return;
    }
    var repaintRows = function () {
      var rows = rowsOf(data);
      body.innerHTML = bodyHTML(rows);
      box.querySelector('[data-testid="firmbank-count"]').textContent = countLine(rows, data);
    };
    offerEscape(function () { view.open = null; repaintRows(); });
    box.onchange = function (event) {
      var key = event.target.getAttribute && event.target.getAttribute('data-bpb-filt');
      if (!key) return;
      view.filt[key] = event.target.value;
      view.open = null;
      repaintRows();
    };
    box.onclick = function (event) { pressed(event, data, redraw, repaintRows); };
    box.onkeydown = function (event) {
      var row = event.key === 'Enter' && event.target.getAttribute && event.target.getAttribute('data-bpb-row');
      if (row) openBank(data, row);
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
  var ROW_CSS = '.bpb-page{--green:var(--green-d);--warn:var(--amber-i);--card:var(--surface,Canvas)}.bpb.bpb-page .bpb-f{margin:6px 0 0}.bpb.bpb-page .bpb-sq+.sub{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}@media(min-width:1300px){.bpb.bpb-page td.sub{white-space:nowrap}}@media(min-width:701px){.bpb.bpb-page .bpb-name b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:17em}.bpb.bpb-page td,.bpb.bpb-page th{padding-inline:6px}.bpb.bpb-page td{font-size:13.5px}.bpb.bpb-page th{white-space:normal}.bpb.bpb-page td.sub{min-width:140px}.bpb.bpb-page .bpb-wrap{max-height:calc(100vh - 175px)}}' +
    '.bpb-one{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 8px}.bpb-one .bpb-t{display:flex;gap:6px;margin:0}.bpb-one .bpb-t button{display:flex;gap:4px;align-items:baseline;padding:3px 7px;font-size:12px}.bpb-one .bpb-t b{font-size:18px}.bpb-one input{font:inherit;flex:1 1 60px;min-width:0;min-height:36px;padding:4px 8px;border:1px solid var(--line);border-radius:9px}' +
    '.bpb-filters{position:relative}.bpb-filters summary,.bpb-one .nw-act{list-style:none;cursor:pointer;font:inherit;font-size:13px;line-height:20px;padding:7px 8px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:inherit;text-decoration:none}.bpb-filters>div{position:absolute;right:0;z-index:20;display:flex;flex-direction:column;gap:8px;padding:10px;min-width:220px;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px var(--line)}.bpb-filters label{display:flex;justify-content:space-between;gap:8px}' +
    '.bpb-one .nw-act[data-nwadd]{margin-inline-start:auto;background:var(--green);border-color:var(--green);color:var(--accent-ink);font-weight:600}' +
    /* 1100 to 1299 px (a small laptop, the side menu out): everything a little closer, so the row stays one line and Why stays in sight */
    '@media(min-width:1100px) and (max-width:1299px){.bpb-one{gap:4px}.bpb-one select{font-size:12.5px!important;max-width:160px}.bpb-one .bpb-t{gap:4px}.bpb-one .bpb-t button{padding:3px 5px}.bpb-one .nw-act,.bpb-filters summary{padding-inline:6px}.bpb.bpb-page .bpb-name b{max-width:14em}.bpb.bpb-page th:nth-child(3),.bpb.bpb-page th:nth-child(4),.bpb.bpb-page th:nth-child(5){width:1px}.bpb.bpb-page .bpb-sq{grid-template-columns:repeat(6,11px);gap:2px;margin:0}.bpb.bpb-page .bpb-sq i{height:11px}.bpb.bpb-page td,.bpb.bpb-page th{padding-inline:4px}.bpb.bpb-page td.sub{min-width:120px}}' +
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
    if (!given && root.CBFirmJournals && root.CBFirmJournals.offer) root.CBFirmJournals.offer(section.querySelector('.bp-head'), section, redraw, data.clients); /* the journals view's own button, after "Work list"; its file draws it only when the server has it on */
    return true;
  }

  root.CBPracticeBank = { PAGE_TITLE: PAGE_TITLE, on: on, words: words, draw: draw };
})(typeof window !== 'undefined' ? window : this);
