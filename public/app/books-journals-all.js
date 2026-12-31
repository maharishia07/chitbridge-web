/**
 * books-journals-all.js — ACC-677: THE MANUAL JOURNALS OF EVERY CLIENT, in one list on a firm's own page.
 * OWNS      the view "Manual journals" and the button that opens it in the firm list's title row: the state buttons, each WAITING journal and each DRAFT whole (date, writer, comment, every line with its account, debit and credit, both totals) with Approve and Send back under it,
 *           the rows (client · journal no · date · narration · amount · who), Show more.
 * DECIDES   nothing: the rows, their states and their order are GET /api/books-grants/journals. No amount is added up: two clients may be in two currencies.
 * OWNER     cb-accounting
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 * RISK      money
 * ID        SCR022
 * ACTS      books-journal-actions.js: Change, Reverse, Attach a paper. books-journal-choose.js: client, month, the totals.
 * CALLED BY books-practice-bank.js after each draw of its view (CBFirmJournals.offer)
 * SWITCH    the server's: while it answers 404 (CB_JOURNALS off), or refuses this seat, nothing is drawn at all.
 * NEW       "+ New journal": the clients this person may write for, off the list the first page read (writable) → that client's own form (?prepare=journal&back=journals) → closing it comes back (?journals=1).
 * FLOW      offer(head, section, back, clients) → one read for the count → the button "Journals n" → a press puts this view in the section, with one way back (back()); a state button reads again; Show more reads the next page.
 * REUSE     CBList (the list) · CBBooksActing.figure (money with its currency) · shopStamp (the date) · CBApiBase · CBPractice.token · helpers esc.
 * API       CBFirmJournals = { offer(head, section, back, clients), STATES }
 */
(function (root) {
  'use strict';
  var PATH = '/api/books-grants/journals';
  var STATES = [['', 'All'], ['waiting', 'Waiting'], ['draft', 'Drafts'], ['returned', 'Sent back'], ['posted', 'Posted'], ['withdrawn', 'Withdrawn'], ['moved_in', 'Moved in']]; /* the server's order: what waits on top; move-in entries are their own tab */
  var WORD = { draft: 'Draft', waiting: 'Waiting for approval', posted: 'Posted', returned: 'Sent back', withdrawn: 'Withdrawn: access ended', moved_in: 'Moved in' };
  var view = { state: '', why: null, rows: [], total: 0, counts: {}, held: 0, page: 1, more: false, unreadable: 0, cut: 0, list: null, host: null, clients: [], sending: null, gen: 0 };

  function words(s) { return typeof root.tx === 'function' ? root.tx(s) : s; }
  function token() { return root.CBPractice ? root.CBPractice.token() : null; } /* the client list's own token reader: never a second one */
  function figure(row) { return row.total_minor == null ? '—' : root.CBBooksActing.figure(row.total_minor, row.currency); }
  /** the reason stands under the name of whoever sent it back, never under the writer's */
  function sentBackWords(row) {
    if (!row.return_reason) return '';
    return words('Sent back') + (row.returned_by ? ' ' + words('by') + ' ' + row.returned_by : '') + ': ' + row.return_reason;
  }
  function whoWords(row) {
    var writer = row.author_name ? words('By') + ' ' + row.author_name : row.by_client && row.state === 'posted' ? words('By the client') : '';
    var approver = row.approver_name ? words('Approved by') + ' ' + row.approver_name : '';
    return [writer, approver, sentBackWords(row)].filter(Boolean).join(' · '); /* nothing known, an empty cell: a dash would mean nothing */
  }

  function read(page, limit) {
    var base = root.CBApiBase ? root.CBApiBase.get() : root.CB_API || '';
    var query = '?limit=' + (limit || 50) + '&page=' + page + (view.state && !limit ? '&state=' + view.state : '');
    return root.fetch(base + PATH + query, { cache: 'no-store', headers: { Authorization: 'Bearer ' + token() } }).then(function (answer) {
      if (limit && (answer.status === 404 || answer.status === 403)) return null; /* the door's count: switched off, or not this seat's page, so no button. The open view says the refusal instead */
      if (answer.ok) return answer.json();
      return root.cbRefusalRead(answer, words("Couldn't read the journals. Nothing was changed.")).then(function (refusal) { throw refusal; });
    });
  }

  /** a total is of the rows read: with more to read, or a client's journals missing, it says so */
  function totalWords() { return words(view.more || view.cut || view.unreadable ? 'Total of those shown' : 'Total'); }

  function col(key, label, prio, width, text, sortValue) { return { key: key, label: label, prio: prio, w: width, cell: text, value: sortValue || text, keep: key === 'debit' || key === 'credit' || key === 'state' }; }
  function sideColumn(key, label, side) {
    var made = col(key, label, 1, 120, function (row) { return side(row) == null ? '—' : root.CBBooksActing.figure(side(row), row.currency); }, function (row) { return Number(side(row) || 0); });
    made.money = true; /* the list's own money column: figures sit right, under each other */
    return made;
  }
  /** a narration as shown: one "Correction of <no>" however often it was corrected, the first words, dates as the shop writes them. The stored words stay; the card opens them */
  function shortWords(text) {
    var stored = String(text || ''), corrected = /^Correction of (\S+) \(reversed by /.exec(stored);
    var told = typeof root.dayBookBankWords === 'function' && corrected ? words('Correction of') + ' ' + corrected[1] + ': ' + root.dayBookBankWords(stored) : stored;
    return told.replace(/\b\d{4}-\d{2}-\d{2}\b/g, function (day) { return root.shopDay(day); });
  }
  function toldHTML(text) {
    var short = shortWords(text);
    if (short === String(text || '')) return root.esc(short || '—');
    return '<details data-testid="jn-words"><summary>' + root.esc(short) + '</summary>' + root.esc(text) + '</details>';
  }
  function columns() {
    var choose = root.CBJournalChoose;
    /* eight columns at 1366: the narration takes what is left, the two names have a ceiling; on a narrower screen Who goes first and the rest are squeezed, never left out */
    var all = [
      col('no', words('Journal no'), 1, 110, function (row) { return row._total ? '' : row.journal_no || '—'; }),
      col('date', words('Date'), 1, 110, function (row) { return row._total ? '' : row.date ? root.shopDay(row.date) : '—'; }, function (row) { return row.date || ''; }),
      col('client', words('Client'), 1, 180, function (row) { return row._total ? totalWords() : row.client.name || '—'; }),
      col('narration', words('Narration'), 1, 260, function (row) { return row._total ? '' : shortWords(row.narration) || '—'; }),
      sideColumn('debit', words('Debit'), choose.debit),
      sideColumn('credit', words('Credit'), choose.credit),
      col('state', words('State'), 1, 170, function (row) { return row._total ? '' : words(WORD[row.state] || row.state); }),
      col('who', words('Who'), 2, 260, function (row) { return row._total ? '' : whoWords(row); })
    ];
    var more = { no: { minw: 206 }, client: { maxw: 170 }, narration: { stretch: true }, who: { maxw: 165 } }; /* a journal number is never broken */
    var wide = root.innerWidth >= 1280; /* beside the Network page's rail a laptop still keeps Who: the sent-back reason stands in the row */
    return all.map(function (column) { return Object.assign(column, more[column.key], { keep: column.key !== 'who' || wide }); });
  }

  /** a write into one client's books: the headers name the client and the seat; an action door's body also names the store, the books' own doors (/api/...) take exactly their fields. The server decides who may */
  function write(row, method, path, body, key) {
    var base = root.CBApiBase ? root.CBApiBase.get() : root.CB_API || '';
    var id = row.draft_id || row.action_id, once = key || (id ? 'jn-' + id + '-' + method : ''); /* the once-only key: the server does a request carrying it at most once */
    var headers = { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json', 'X-Books-For': row.client.entity_id, 'X-Books-Store': row.client.entity_id, 'X-Books-Role': 'adviser' };
    if (once) headers['Idempotency-Key'] = once;
    var booksDoor = path.indexOf('/api/') === 0;
    var unsent = !!root.navigator && root.navigator.onLine === false;
    var send = function () { return root.fetch(base + (booksDoor ? path : '/api/books-actions' + path), { method: method, headers: headers, body: JSON.stringify(booksDoor ? body : Object.assign({ store_id: row.client.entity_id }, body)) }); };
    var first = send();
    if (once && !unsent) first = first.catch(send); /* the line dropped: once more with the same key, so the server answers the first send or does it once; no key, no second send */
    return first.then(function (answer) {
      return answer.json().catch(function (failure) {
        if (root.cbQuiet) root.cbQuiet('journals: the answer carried no words; the person is told nothing was changed', failure);
        return {};
      }).then(function (said) {
        if (!answer.ok) throw root.cbRefusalError(answer, said, words('Nothing was changed.'));
        return said;
      });
    }).catch(function (failure) {
      if (unsent) failure.message = root.CBAction.words({ message: 'offline', unsent: true }) /* the one writer of that sentence: accounts-shell.js actWords */;
      else if (root.noAnswer && root.noAnswer(failure)) failure.message = root.noAnswerWords(); /* core.js: no answer is never "nothing was changed" */
      throw failure;
    });
  }

  /* every act asks in the product's own box first: the client, the comment, the amount; the coloured button names the act */
  function askThen(title, row, act, run, danger) {
    var body = '<p style="margin:0"><b>' + root.esc(row.client.name) + '</b><br>' + root.esc(shortWords(row.narration) || '—') + '<br><b data-testid="jn-ask-amount">' + root.esc(figure(row)) + '</b></p>';
    root.CBConfirm(words(title), body, words(act), function () {
      run().then(function () { load(1); }, function (failure) { view.why = failure.message; paint(); });
    }, danger);
  }

  function sendDraft(row) {
    askThen('Send this journal for approval?', row, 'Send for approval', function () { return write(row, 'POST', '/drafts/' + row.draft_id + '/send', {}); });
  }
  function deleteDraft(row) {
    askThen('Delete this draft?', row, 'Delete draft', function () { return write(row, 'DELETE', '/drafts/' + row.draft_id, {}); }, true);
  }

  /* the approver reads the whole journal first: the button stands under the lines and only where the server sent them whole */
  function approve(row) {
    askThen('Approve and post this journal?', row, 'Approve and post', function () { return write(row, 'POST', '/' + row.action_id + '/approve', { body_hash: row.body_hash, total_minor: row.total_minor, currency: row.currency }); });
  }

  /** what books-journal-actions.js is given: this page's write and words */
  function actionPage() {
    return {
      write: write, figure: figure, formAddress: formAddress,
      mayWrite: function (row) { return view.clients.some(function (client) { return client.entity_id === row.client.entity_id && writable(client); }); },
      done: function (sentence) { load(1).then(function () { if (view.host.querySelector('[data-testid="jn-why"]')) return; view.why = sentence; paint(); }); }, /* a failed re-read keeps its own frame */
      refused: function (sentence) { view.why = sentence; paint(); }
    };
  }

  var MONEY_CELL = ' style="text-align:right;padding:2px 0 2px 32px;font-variant-numeric:tabular-nums"';

  function lineRow(line) {
    var amount = root.esc(root.CBBooksActing.figure(line.amount_minor, line.currency));
    return '<tr data-testid="jn-line"><td>' + root.esc(line.code) + ' ' + root.esc(line.name || '') + (line.note ? ' <span class="sub">' + root.esc(line.note) + '</span>' : '') + '</td><td' + MONEY_CELL + '>' + (line.side === 'dr' ? amount : '') + '</td><td' + MONEY_CELL + '>' + (line.side === 'cr' ? amount : '') + '</td></tr>';
  }

  /** a journal that still needs a person stands as a card: a waiting one, and a draft */
  function carded(row) { return row.state === 'waiting' || row.state === 'draft'; }

  /** account, debit, credit and both totals; the totals are the server's own (a waiting journal balances, a draft may not yet) */
  function linesHTML(row) {
    var totalCell = function (minor) { return '<th' + MONEY_CELL + '>' + root.esc(minor == null ? '—' : root.CBBooksActing.figure(minor, row.currency)) + '</th>'; };
    return '<table style="border-collapse:collapse;margin:8px 0"><thead><tr><th style="text-align:left">' + root.esc(words('Account')) + '</th><th' + MONEY_CELL + '>' + root.esc(words('Debit')) + '</th><th' + MONEY_CELL + '>' + root.esc(words('Credit')) + '</th></tr></thead><tbody>' + row.lines.map(lineRow).join('') +
      '</tbody><tfoot><tr><th style="text-align:left">' + root.esc(words('Total')) + '</th>' + totalCell(row.total_minor) + totalCell(row.state === 'draft' ? row.credit_minor : row.total_minor) + '</tr></tfoot></table>';
  }

  /** why a card has no lines, said on it */
  function noLinesHTML(draft) {
    var none = draft ? 'No lines typed yet.' : 'The lines could not be shown, so it cannot be approved here. Open the client\'s books.';
    return '<div class="sub" data-testid="jn-no-lines">' + root.esc(words(none)) + '</div>';
  }
  function cardHTML(row) {
    var draft = row.state === 'draft', key = draft ? row.draft_id : row.action_id;
    var head = '<div><b>' + root.esc(row.client.name) + '</b> · ' + root.esc(row.date ? root.shopDay(row.date) : '—') + (whoWords(row) ? ' · ' + root.esc(whoWords(row)) : '') + (draft ? ' · ' + root.esc(words('Draft')) : '') + '</div><div>' + toldHTML(row.narration) + '</div>';
    var whole = !!(row.lines && row.lines.length), body = whole ? linesHTML(row) : noLinesHTML(draft);
    return '<article data-testid="jn-' + (draft ? 'draft-' : 'waiting-') + root.esc(key) + '" style="border:1px solid var(--line);border-radius:10px;padding:12px;flex:1 1 360px;min-width:0;max-width:640px">' + head + body + (draft ? draftButtons(row) : decide(row, whole)) + '</article>';
  }

  /* sent only with its lines in front of the person */
  function draftButtons(row) {
    var id = root.esc(row.draft_id);
    var send = row.lines && row.lines.length ? '<button data-cbsid="SCR022-B91" type="button" class="ix-door pri" data-testid="jn-send" data-jn-send="' + id + '">' + root.esc(words('Send for approval')) + '</button> ' : '';
    send += '<button data-cbsid="SCR022-U01-B05" type="button" class="ix-door" data-testid="jn-change-draft" data-jn-change="' + id + '">' + root.esc(words('Change')) + '</button> ';
    return '<div>' + send + '<button data-cbsid="SCR022-B92" type="button" class="ix-door" data-testid="jn-delete" data-jn-delete="' + id + '">' + root.esc(words('Delete draft')) + '</button></div>';
  }

  /* what the reader may do with a waiting journal: nothing on their own; else Approve (only with the lines in front of them) and Send back with a reason */
  function decide(row, whole) {
    if (row.mine) return '<div class="sub" data-testid="jn-mine">' + root.esc(words('You wrote it. Another person approves it.')) + '</div>';
    var id = root.esc(row.action_id);
    var approveButton = whole ? '<button data-cbsid="SCR022-B93" type="button" class="ix-door pri" data-testid="jn-approve" data-jn-approve="' + id + '">' + root.esc(words('Approve and post')) + '</button> ' : '';
    if (view.sending !== row.action_id) return '<div>' + approveButton + '<button data-cbsid="SCR022-B94" type="button" class="ix-door" data-testid="jn-back" data-jn-back="' + id + '">' + root.esc(words('Send back')) + '</button></div>';
    return '<div><label class="sub">' + root.esc(words('Why is it sent back?')) + ' <input data-cbsid="SCR022-I10" type="text" maxlength="300" data-testid="jn-reason" value="' + root.esc(view.reason || '') + '" style="' + root.CBJournalChoose.FIELD + ';width:100%;margin:4px 0 8px"></label>' +
      '<button data-cbsid="SCR022-B95" type="button" class="ix-door pri" data-testid="jn-back-send" data-jn-return="' + id + '">' + root.esc(words('Send back')) + '</button> <button data-cbsid="SCR022-B96" type="button" class="ix-door" data-testid="jn-back-no" data-jn-back="">' + root.esc(words('Cancel')) + '</button></div>';
  }

  function sendBack(row) {
    var reason = view.host.querySelector('[data-testid="jn-reason"]').value.trim();
    view.reason = reason; /* a refusal repaints: what was typed stays in the box */
    write(row, 'POST', '/' + row.action_id + '/return', { body_hash: row.body_hash, reason: reason }).then(function () { view.sending = null; view.reason = ''; load(1); }, function (failure) { view.why = failure.message; paint(); });
  }

  function cards() {
    return root.CBJournalChoose.chosen(view.rows).filter(carded).map(cardHTML).join('');
  }

  function notes() {
    var said = view.why ? [view.why] : [];
    if (view.held) said.push(root.txn('{count} client not shown: costs not shared with you', '{count} clients not shown: costs not shared with you', view.held, {}) + '.'); /* held_back counts clients: not shared with the firm, or not opened to this person */
    if (view.total > view.rows.length) said.push(words('Showing the first') + ' ' + view.rows.length + ' ' + words('of') + ' ' + view.total + '.');
    if (view.unreadable) said.push(view.unreadable + ' ' + words('clients could not be read.'));
    if (view.cut) said.push(view.cut + ' ' + words('clients have older journals than are listed here.'));
    return said.join(' ');
  }

  function paint() {
    var buttons = STATES.filter(function (pair) { return pair[0] !== 'moved_in' || view.counts.moved_in > 0; }).map(function (pair) {
      var count = pair[0] && view.counts[pair[0]] != null ? ' ' + view.counts[pair[0]] : ''; /* the server's own count, so nobody searches */
      return '<button data-cbsid="SCR022-B97" type="button" data-jn-state="' + pair[0] + '" data-testid="jn-state-' + (pair[0] || 'all') + '" aria-pressed="' + (view.state === pair[0]) + '">' + root.esc(words(pair[1]) + count) + '</button>';
    }).join('');
    view.host.innerHTML = titleHTML() + '<div class="cbl"><div class="cbl-seg" role="group" style="flex-wrap:wrap">' + buttons + '</div></div><div class="sub" role="status" data-testid="jn-note">' + root.esc(notes()) + '</div>' + root.CBJournalChoose.html(view.rows) + '<div data-testid="jn-waiting" style="display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px;margin:10px 0">' + cards() + '</div><div id="jn_list" data-testid="jn-list"></div>' +
      (view.more ? '<button data-cbsid="SCR022-B98" type="button" class="ix-door" data-testid="jn-more">' + root.esc(words('Show more')) + '</button>' : '');
    wire();
    drawList();
  }

  /** the two presses on a draft's card */
  function wireDrafts() {
    [['data-jn-send', sendDraft], ['data-jn-delete', deleteDraft], ['data-jn-change', function (row) { root.CBJournalActions.change(row, actionPage()); }]].forEach(function (pair) {
      [].forEach.call(view.host.querySelectorAll('[' + pair[0] + ']'), function (button) {
        button.onclick = function () { view.rows.filter(function (row) { return row.draft_id === button.getAttribute(pair[0]); }).forEach(pair[1]); };
      });
    });
  }

  /** the presses of what paint() drew */
  function wire() {
    wireBack();
    root.CBJournalChoose.wire(view.host, paint);
    wireDrafts();
    [].forEach.call(view.host.querySelectorAll('[data-jn-back]'), function (button) {
      button.onclick = function () { view.sending = button.getAttribute('data-jn-back') || null; view.why = null; paint(); };
    });
    [].forEach.call(view.host.querySelectorAll('[data-jn-return]'), function (button) {
      button.onclick = function () { view.rows.filter(function (row) { return row.action_id === button.getAttribute('data-jn-return'); }).forEach(sendBack); };
    });
    [].forEach.call(view.host.querySelectorAll('[data-jn-state]'), function (button) {
      button.onclick = function () { view.state = button.getAttribute('data-jn-state'); load(1); };
    });
    [].forEach.call(view.host.querySelectorAll('[data-jn-approve]'), function (button) {
      button.onclick = function () { view.rows.filter(function (row) { return row.action_id === button.getAttribute('data-jn-approve'); }).forEach(approve); };
    });
    var more = view.host.querySelector('[data-testid="jn-more"]');
    if (more) more.onclick = function () { load(view.page + 1); };
  }

  /** the rows under the waiting cards, or the sentence in their place */
  function drawList() {
    if (view.list) { try { view.list.destroy(); } catch (failure) { if (root.cbQuiet) root.cbQuiet('journals:destroy', failure); } }
    view.list = null;
    var listed = root.CBJournalChoose.chosen(view.rows).filter(function (row) { return !carded(row); }); /* a waiting journal or a draft is its card above, once */
    if (!listed.length) { /* no table without a row */
      /* the tabs wear the list's own style, which the list unit writes on its first mount: mounted once off the page, so no tab is a raw browser button */
      root.CBList.mount(root.document.createElement('div'), { key: 'books-journals-look', t: words, rows: function () { return []; }, id: function () { return ''; }, defaultCols: 'top3', columns: columns(), empty: { title: '' } }).destroy();
      if (!root.CBJournalChoose.chosen(view.rows).length && !view.held) view.host.querySelector('#jn_list').innerHTML = '<p class="sub" data-testid="jn-none">' + root.esc(words('No journals here.')) + '</p>'; /* held back is not "none": the note says it */
      return;
    }
    view.list = root.CBList.mount(view.host.querySelector('#jn_list'), {
      key: 'books-journals-all', t: words, rows: function () { return listed.concat(root.CBJournalChoose.totals(listed)); },
      id: function (row) { return row.client.entity_id + '/' + (row._total ? row.currency : row.entry_id || row.action_id || row.draft_id); },
      rowTid: function (row) { return row._total ? 'jn-total-' + row.currency : 'jn-row-' + (row.entry_id || row.action_id || row.draft_id); },
      columns: columns(),
      actions: root.CBJournalActions.rowActions(actionPage()),
      defaultCols: ['no', 'date', 'client', 'narration', 'debit', 'credit', 'state', 'who'],
      search: function (row) { return row._total ? '' : [row.client.name, row.journal_no, row.narration, whoWords(row)].concat((row.lines || []).map(function (line) { return line.code + ' ' + (line.name || ''); })).join(' '); },
      empty: { title: words('No journals match') }
    });
  }

  /** nothing on the page says it is being read: the note does under the tabs, or the title alone does on the first read */
  function reading() {
    var note = view.host.querySelector('[data-testid="jn-note"]');
    if (note) { note.textContent = words('Reading…'); return; }
    view.host.innerHTML = titleHTML() + '<div class="sub" role="status" data-testid="jn-reading">' + root.esc(words('Reading…')) + '</div>';
    wireBack();
  }

  /** a read that failed or was refused: the product's one frame (CBShell.readFailed), with Try again where asking again can help */
  function unread(failure, page) {
    view.host.innerHTML = titleHTML() + '<div data-testid="jn-why"></div>';
    wireBack();
    root.CBShell.readFailed(view.host.querySelector('[data-testid="jn-why"]'), { what: words('Manual journals'), status: failure.status, code: failure.code, detail: failure.message, retry: function () { load(page); } });
  }

  function load(page) {
    var asked = ++view.gen; /* two quick presses: only the last one asked is painted, however late an older answer comes */
    reading();
    return read(page).then(function (answer) {
      if (asked !== view.gen) return;
      view.why = null;
      view.rows = page > 1 ? view.rows.concat(answer.rows) : answer.rows;
      view.total = answer.total; view.counts = answer.counts || {}; view.held = answer.held_back || 0;view.page = answer.page; view.more = answer.has_more; view.unreadable = answer.unreadable; view.cut = answer.cut;
      paint();
    }, function (failure) {
      if (asked === view.gen) unread(failure, page);
    });
  }

  /** the way back says where it goes, in the product's one wording ("Back to <page>"), and stands on the title's first line */
  function titleHTML() {
    var page = words(view.from || root.CBPracticeBank.PAGE_TITLE); /* the view it was opened from; else the bank page's own name, held where that page is drawn */
    var back = typeof root.txf === 'function' ? root.txf('Back to {page}', { page: page }) : 'Back to ' + page;
    return '<div class="bp-head"><div style="flex:0 0 100%"><button data-cbsid="SCR022-B99" type="button" class="bp-bandtab" data-testid="jn-clients">‹ ' + root.esc(back) + '</button></div><h2>' + root.esc(words('Manual journals')) + '</h2><button data-cbsid="SCR022-U01-B01" type="button" class="act" style="margin-inline-start:auto" data-testid="jn-new">+ ' + root.esc(words('New journal')) + '</button></div>';
  }

  /** the clients in whose books this person may write: the server's own two words on the list the first page read (an adviser's access, and this seat not read only) */
  function writable(client) { return root.CBBooksActing.mayWriteFor(client.grant); }

  /** the client's own journal form, with the way back to this page */
  function formAddress(id) { return root.CBBooksActing.auditAddressOf({ id: id }, 'bank', '&prepare=journal&back=journals', 'adviser'); }

  /** one small window: find a client by name, one press opens the form there; Enter takes the first found, Escape closes */
  function pickClient() {
    var able = view.clients.filter(writable).sort(function (one, two) { return String(one.name).localeCompare(String(two.name)); });
    var box = root.document.createElement('dialog');
    box.setAttribute('data-testid', 'jn-pick'); box.setAttribute('data-pop', 'POP235');
    box.setAttribute('aria-label', words('New journal'));
    box.style.cssText = 'border:1px solid var(--line,#DDD6C6);border-radius:14px;padding:16px;width:min(420px,92vw);background:var(--card,#fff);color:var(--ink,#1D1B16)';
    box.innerHTML = pickHTML(able);
    root.document.body.appendChild(box);
    wirePick(box);
    box.showModal();
  }

  function pickHTML(able) {
    var rows = able.map(function (client) {
      return '<button data-cbsid="SCR022-U01-B02" type="button" data-jn-client="' + root.esc(client.entity_id) + '" style="display:block;width:100%;min-height:44px;text-align:left;font:inherit;color:inherit;background:transparent;border:0;border-top:1px solid var(--line,#DDD6C6);cursor:pointer">' + root.esc(client.name) + '</button>';
    }).join('');
    var find = '<input data-cbsid="SCR022-I11" type="search" data-testid="jn-pick-find" placeholder="' + root.esc(words('Find a client')) + '" aria-label="' + root.esc(words('Find a client')) + '" style="box-sizing:border-box;width:100%;min-height:44px;padding:0 12px;font:inherit;margin-bottom:8px">';
    var none = '<p data-testid="jn-pick-none">' + root.esc(words('No client has given you an access that lets you write a journal.')) + '</p>';
    return '<h3 style="margin:0 0 10px">' + root.esc(words('New journal: which client?')) + '</h3>' + (able.length ? find + '<div style="max-height:50vh;overflow:auto">' + rows + '</div>' : none) +
      '<div style="text-align:right;margin-top:10px"><button data-cbsid="SCR022-U01-B03" type="button" class="bp-bandtab" style="min-height:44px;padding:0 18px" data-testid="jn-pick-no">' + root.esc(words('Cancel')) + '</button></div>';
  }

  function wirePick(box) {
    var found = [].slice.call(box.querySelectorAll('[data-jn-client]'));
    var find = box.querySelector('[data-testid="jn-pick-find"]');
    box.addEventListener('close', function () { box.remove(); });
    box.querySelector('[data-testid="jn-pick-no"]').onclick = function () { box.close(); };
    found.forEach(function (button) { button.onclick = function () { root.location.assign(formAddress(button.getAttribute('data-jn-client'))); }; });
    if (!find) return;
    find.oninput = function () {
      var typed = find.value.trim().toLowerCase();
      found.forEach(function (button) { button.style.display = button.textContent.toLowerCase().indexOf(typed) >= 0 ? 'block' : 'none'; });
    };
    find.onkeydown = function (event) {
      if (event.key !== 'Enter') return;
      var first = found.filter(function (button) { return button.style.display !== 'none'; })[0];
      if (first) first.click();
    };
  }
  function wireBack() {
    view.host.querySelector('[data-testid="jn-clients"]').onclick = view.back;
    view.host.querySelector('[data-testid="jn-new"]').onclick = pickClient;
  }

  /** back from a client's form (?journals=1): the page opens again, once; the word leaves the address */
  function returned() {
    var query = new root.URLSearchParams(root.location.search);
    if (query.get('journals') !== '1') return false;
    query.delete('journals');
    var rest = String(query);
    root.history.replaceState(root.history.state, '', root.location.pathname + (rest ? '?' + rest : '') + root.location.hash);
    return true;
  }

  function open(section, back) {
    if (view.list) { try { view.list.destroy(); } catch (failure) { if (root.cbQuiet) root.cbQuiet('journals:destroy', failure); } view.list = null; }
    view.state = ''; view.why = null; view.sending = null; view.back = back; root.CBJournalChoose.reset();
    view.host = root.document.createElement('div');
    view.host.setAttribute('data-testid', 'journals-all');
    view.host.style.cssText = '--card:var(--page,#FCFAF5);--zebra:var(--panel,#F3EFE6)'; /* the cream form of Accounts, not grey on white */
    section.innerHTML = '';
    section.appendChild(view.host);
    var papers = function () { return !!(root.CBEvidence && root.cbAttachChoose && root.CBUiMoney); }; /* "Attach a paper" and the totals' adder: loaded with this view and not with Home */
    root.CBPractice.withList(function () { root.CBPractice.withList(function () { load(1); }, ['attach-pick', 'cap-evidence', 'ui-money'], papers); }); /* the list unit is loaded by whoever first draws a list; this view may be the first */
  }

  /** the button after what stands in the title row: "Journals 2" with the number another person waits on this reader for, "Journals" at none; nothing while the server has the journals off */
  function offer(head, section, back, clients, from) {
    if (!head || !token() || !root.CBBooksActing) return;
    read(1, 1).then(function (answer) {
      if (!answer || !head.isConnected || head.querySelector('[data-testid="jn-door"]')) return;
      var button = root.document.createElement('button');
      button.type = 'button';
      button.className = 'bp-bandtab';
      button.setAttribute('data-testid', 'jn-door');
      button.textContent = words('Journals') + (answer.waiting_for_me > 0 ? ' ' + answer.waiting_for_me : '');
      button.onclick = function () { open(section, back); };
      head.appendChild(button);
      view.clients = clients || [];
      view.from = from || ''; /* the view the person pressed Journals on: the way back names it */
      if (returned()) open(section, back);
    }, function (failure) { if (root.cbQuiet) root.cbQuiet('journals:count', failure); });
  }
  root.CBFirmJournals = { offer: offer, STATES: STATES };
})(typeof window !== 'undefined' ? window : globalThis);
