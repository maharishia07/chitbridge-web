/**
 * books-journals-all.js — ACC-677: THE MANUAL JOURNALS OF EVERY CLIENT, in one list on a firm's own page.
 * OWNS      the section "Manual journals" under the client list: the state buttons, each WAITING journal whole (date, writer, comment, every line with its account and Dr or Cr) with Approve under it,
 *           the rows (client · journal no · date · narration · amount · who), Show more.
 * DECIDES   nothing: the rows, their states and their order are GET /api/books-grants/journals. No amount is added up: two clients may be in two currencies.
 * OWNER     cb-accounting
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 * RISK      money
 * ID        SCR022
 * CALLED BY index.html (script tag, after books-practice.js); it draws itself under that section
 * SWITCH    the server's: while it answers 404 (CB_JOURNALS off), or refuses this seat, nothing is drawn at all.
 * FLOW      the client list section (#bp_practice, books-practice.js) appears → one read → the section after it; a state button reads again; Show more reads the next page.
 * REUSE     CBList (the list) · CBBooksActing.figure (money with its currency) · shopStamp (the date) · CBApiBase · CBPractice.token · helpers esc.
 * API       CBBooksJournalsAll = { show(afterNode), STATES }
 */
(function (root) {
  'use strict';
  var PATH = '/api/books-grants/journals';
  var STATES = [['', 'All'], ['draft', 'Drafts'], ['waiting', 'Waiting'], ['posted', 'Posted'], ['returned', 'Sent back'], ['withdrawn', 'Withdrawn']];
  var WORD = { draft: 'Draft', waiting: 'Waiting for approval', posted: 'Posted', returned: 'Sent back', withdrawn: 'Withdrawn: access ended' };
  var view = { state: '', why: null, rows: [], total: 0, page: 1, more: false, unreadable: 0, cut: 0, list: null, host: null, askedFor: null };

  function words(s) { return typeof root.tx === 'function' ? root.tx(s) : s; }
  function escapeHtml(value) { return root.esc(value); } /* the one esc (helpers.js) */
  function token() { return root.CBPractice ? root.CBPractice.token() : null; } /* the client list's own token reader: never a second one */
  function figure(row) { return row.total_minor == null ? '—' : root.CBBooksActing.figure(row.total_minor, row.currency); }
  function whoWords(row) {
    var writer = row.author_name ? words('By') + ' ' + row.author_name : '';
    var approver = row.approver_name ? words('Approved by') + ' ' + row.approver_name : '';
    return [writer, approver, row.return_reason || ''].filter(Boolean).join(' · ') || '—';
  }

  function read(page) {
    var base = root.CBApiBase ? root.CBApiBase.get() : root.CB_API || '';
    var query = '?limit=50&page=' + page + (view.state ? '&state=' + view.state : '');
    return root.fetch(base + PATH + query, { cache: 'no-store', headers: { Authorization: 'Bearer ' + token() } }).then(function (answer) {
      if (answer.status === 404 || answer.status === 403) return null; /* switched off, or not this seat's page */
      if (!answer.ok) throw new Error(words("Couldn't read the journals. Nothing was changed."));
      return answer.json();
    });
  }

  function col(key, label, prio, width, text, sortValue) { return { key: key, label: label, prio: prio, w: width, cell: text, value: sortValue || text, keep: key === 'amount' || key === 'state' }; }
  function columns() {
    return [
      col('client', words('Client'), 1, 180, function (row) { return row.client.name || '—'; }),
      col('no', words('Journal no'), 2, 110, function (row) { return row.journal_no || '—'; }),
      col('date', words('Date'), 1, 110, function (row) { return row.date ? root.shopDay(row.date) : '—'; }, function (row) { return row.date || ''; }),
      col('narration', words('Comment'), 1, 260, function (row) { return row.narration || '—'; }),
      col('amount', words('Amount'), 1, 130, figure, function (row) { return row.total_minor == null ? 0 : Number(row.total_minor); }),
      col('state', words('State'), 1, 170, function (row) { return words(WORD[row.state] || row.state); }),
      col('who', words('Who'), 2, 260, whoWords)
    ];
  }

  /** a write into one client's books: the headers name the client and the seat, the body names the store; the server decides who may */
  function write(row, method, path, body) {
    var base = root.CBApiBase ? root.CBApiBase.get() : root.CB_API || '';
    var headers = { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json', 'X-Books-For': row.client.entity_id, 'X-Books-Store': row.client.entity_id, 'X-Books-Role': 'adviser', 'Idempotency-Key': 'jn-' + (row.draft_id || row.action_id) + '-' + method };
    return root.fetch(base + '/api/books-actions' + path, { method: method, headers: headers, body: JSON.stringify(Object.assign({ store_id: row.client.entity_id }, body)) }).then(function (answer) {
      return answer.json().catch(function (failure) {
        if (root.cbQuiet) root.cbQuiet('journals: the answer carried no words; the person is told nothing was changed', failure);
        return {};
      }).then(function (said) {
        if (!answer.ok) throw new Error(said.detail || said.message || words('Nothing was changed.'));
        return said;
      });
    });
  }

  function askThen(question, run) {
    if (!root.confirm(question)) return;
    run().then(function () { load(1); }, function (failure) { view.why = failure.message; paint(); });
  }

  function actions() {
    return [
      { id: 'send', tid: 'jn-send', label: words('Send for approval'), when: function (row) { return row.state === 'draft'; }, run: function (row) {
        askThen(words('Send this journal for approval?') + ' ' + row.client.name, function () { return write(row, 'POST', '/drafts/' + row.draft_id + '/send', {}); });
      } },
      { id: 'delete', tid: 'jn-delete', label: words('Delete draft'), when: function (row) { return row.state === 'draft'; }, run: function (row) {
        askThen(words('Delete this draft?') + ' ' + row.client.name, function () { return write(row, 'DELETE', '/drafts/' + row.draft_id, {}); });
      } }
    ];
  }

  /* the approver reads the whole journal first: the button stands under the lines and only where the server sent them whole */
  function approve(row) {
    askThen(words('Approve and post into the books of') + ' ' + row.client.name + ': ' + (row.narration || '') + ' ' + figure(row) + '?', function () { return write(row, 'POST', '/' + row.action_id + '/approve', { body_hash: row.body_hash, total_minor: row.total_minor, currency: row.currency }); });
  }

  var MONEY_CELL = ' style="text-align:right;padding:2px 0 2px 32px;font-variant-numeric:tabular-nums"';

  function lineRow(line) {
    var amount = escapeHtml(root.CBBooksActing.figure(line.amount_minor, line.currency));
    return '<tr data-testid="jn-line"><td>' + escapeHtml(line.code) + ' ' + escapeHtml(line.name || '') + '</td><td' + MONEY_CELL + '>' + (line.side === 'dr' ? amount : '') + '</td><td' + MONEY_CELL + '>' + (line.side === 'cr' ? amount : '') + '</td></tr>';
  }

  function waitingCard(row) {
    var head = '<div><b>' + escapeHtml(row.client.name) + '</b> · ' + escapeHtml(row.date ? root.shopDay(row.date) : '—') + ' · ' + escapeHtml(whoWords(row)) + '</div><div>' + escapeHtml(row.narration || '—') + '</div>';
    var whole = row.lines && row.lines.length;
    var body = whole
      ? '<table style="border-collapse:collapse;margin:8px 0"><thead><tr><th style="text-align:left">' + escapeHtml(words('Account')) + '</th><th' + MONEY_CELL + '>' + escapeHtml(words('Debit')) + '</th><th' + MONEY_CELL + '>' + escapeHtml(words('Credit')) + '</th></tr></thead><tbody>' + row.lines.map(lineRow).join('') +
        '</tbody><tfoot><tr><th style="text-align:left">' + escapeHtml(words('Total')) + '</th><th' + MONEY_CELL + '>' + escapeHtml(figure(row)) + '</th><th' + MONEY_CELL + '>' + escapeHtml(figure(row)) + '</th></tr></tfoot></table>' +
        '<button type="button" class="ix-door pri" data-testid="jn-approve" data-jn-approve="' + escapeHtml(row.action_id) + '">' + escapeHtml(words('Approve and post')) + '</button>'
      : '<div class="sub" data-testid="jn-no-lines">' + escapeHtml(words('The lines could not be shown, so it cannot be approved here. Open the client\'s books.')) + '</div>';
    return '<article data-testid="jn-waiting-' + escapeHtml(row.action_id) + '" style="border:1px solid #ddd5c8;border-radius:10px;padding:12px;margin:10px 0;max-width:640px">' + head + body + '</article>';
  }

  function waitingCards() {
    return view.rows.filter(function (row) { return row.state === 'waiting'; }).map(waitingCard).join('');
  }

  function notes() {
    var said = view.why ? [view.why] : [];
    if (view.total > view.rows.length) said.push(words('Showing the first') + ' ' + view.rows.length + ' ' + words('of') + ' ' + view.total + '.');
    if (view.unreadable) said.push(view.unreadable + ' ' + words('clients could not be read.'));
    if (view.cut) said.push(view.cut + ' ' + words('clients have older journals than are listed here.'));
    return said.join(' ');
  }

  function paint() {
    var buttons = STATES.map(function (pair) {
      return '<button type="button" data-jn-state="' + pair[0] + '" data-testid="jn-state-' + (pair[0] || 'all') + '" aria-pressed="' + (view.state === pair[0]) + '">' + escapeHtml(words(pair[1])) + '</button>';
    }).join('');
    view.host.innerHTML = '<h2>' + escapeHtml(words('Manual journals')) + '</h2><div class="cbl"><div class="cbl-seg" role="group">' + buttons + '</div></div><div class="sub" data-testid="jn-note">' + escapeHtml(notes()) + '</div><div data-testid="jn-waiting">' + waitingCards() + '</div><div id="jn_list" data-testid="jn-list"></div>' +
      (view.more ? '<button type="button" class="ix-door" data-testid="jn-more">' + escapeHtml(words('Show more')) + '</button>' : '');
    [].forEach.call(view.host.querySelectorAll('[data-jn-state]'), function (button) {
      button.onclick = function () { view.state = button.getAttribute('data-jn-state'); load(1); };
    });
    [].forEach.call(view.host.querySelectorAll('[data-jn-approve]'), function (button) {
      button.onclick = function () { view.rows.filter(function (row) { return row.action_id === button.getAttribute('data-jn-approve'); }).forEach(approve); };
    });
    var more = view.host.querySelector('[data-testid="jn-more"]');
    if (more) more.onclick = function () { load(view.page + 1); };
    if (view.list) { try { view.list.destroy(); } catch (failure) { if (root.cbQuiet) root.cbQuiet('journals:destroy', failure); } }
    view.list = null;
    if (waitingCards() && view.rows.every(function (row) { return row.state === 'waiting'; })) return; /* every row is a card above: no second, empty list under them */
    view.list = root.CBList.mount(view.host.querySelector('#jn_list'), {
      key: 'books-journals-all', t: words, rows: function () { return view.rows.filter(function (row) { return row.state !== 'waiting'; }); }, /* a waiting journal is its card above, once */
      id: function (row) { return row.client.entity_id + '/' + (row.entry_id || row.action_id || row.draft_id); },
      rowTid: function (row) { return 'jn-row-' + (row.entry_id || row.action_id || row.draft_id); },
      columns: columns(),
      defaultCols: ['client', 'no', 'date', 'narration', 'amount', 'state', 'who'],
      actions: actions(),
      search: function (row) { return [row.client.name, row.journal_no, row.narration, whoWords(row)].join(' '); },
      empty: { title: words('Nothing else to list here') }
    });
  }

  function load(page) {
    return read(page).then(function (answer) {
      if (!answer) return;
      view.why = null;
      view.rows = page > 1 ? view.rows.concat(answer.rows) : answer.rows;
      view.total = answer.total; view.page = answer.page; view.more = answer.has_more; view.unreadable = answer.unreadable; view.cut = answer.cut;
      paint();
    }, function (failure) {
      view.host.innerHTML = '<h2>' + escapeHtml(words('Manual journals')) + '</h2><div role="status" data-testid="jn-why">' + escapeHtml(failure.message) + '</div>';
    });
  }

  /** draw the section after a node (the firm's client list); once per signed-in token */
  function show(afterNode) {
    var tok = token();
    if (!tok || !afterNode || !root.CBList || !root.CBBooksActing) return;
    if (view.askedFor === tok && view.host && view.host.isConnected) return;
    view.askedFor = tok;
    view.host = root.document.createElement('section');
    view.host.setAttribute('data-testid', 'journals-all');
    view.host.style.cssText = 'flex:0 1 auto;max-height:55%;min-height:0;overflow:auto'; /* the client list above keeps its room; this part scrolls by itself */
    afterNode.parentNode.insertBefore(view.host, afterNode.nextSibling);
    load(1);
  }

  if (root.document && root.setInterval) {
    root.setInterval(function () { show(root.document.getElementById('bp_practice')); }, 1000);
  }
  root.CBBooksJournalsAll = { show: show, STATES: STATES };
})(typeof window !== 'undefined' ? window : globalThis);
