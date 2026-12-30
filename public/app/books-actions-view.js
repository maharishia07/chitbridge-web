/**
 * books-actions-view.js — ACC-176b: THE THREE QUEUES of an adviser firm's work in a store's books (the firm prepares, a colleague reviews, the OWNER accepts and it posts).
 *
 * OWNS      the queues "Prepared by my team" · "To review" · "To accept" as CBLists; per row: Details, Mark reviewed (the firm), Accept (the owner), Send back with a reason; the owner's bulk accept with its confirm that names the reach (store, count, total with currency)
 * CALLED BY books-grant-view.js (the firm's workspace, "Actions" tab) · books-grant-member.js (the owner's "To accept" view)
 * FLOW      mount(host, { call, mode }) → GET /api/books-actions?state=… (headers + store from CBBooksActing) → rows → a row action → confirm (CBAction) → POST …/review | …/return | …/accept with { store_id, body_hash (, total_minor, currency) } → the queue is read again
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 *
 * Decides nothing: who may review, accept or return, and why not, are the server's answers; a refusal code is said in a plain sentence (CBBooksGrantApi.refusalWords). The only rule kept here is which buttons each role is offered
 * (the firm reviews, the owner accepts, both send back). Every figure is the server's total_minor in the action's own currency; totals are never added across currencies. The state is read again after every write, never guessed.
 *   CBBooksActionsView.mount(host, { call, mode: 'firm' | 'owner', mountList, sheet, closeSheet }) → { destroy }
 *
 * REUSE (named in the PR): CBList (via mountList, bulk select) · CBAction.run (confirm, busy, outcome) · CBBooksActing (headers, store_id, figure, the clear on a store change) · CBBooksGrantApi (endpoints, refusal words)
 */
(function (root) {
  'use strict';
  var LIMIT = 100;
  var QUEUES = [
    { k: 'team', label: 'Prepared by my team', query: { state: 'all' } },
    { k: 'review', label: 'To review', query: { state: 'waiting_review' } },
    { k: 'accept', label: 'To accept', query: { state: 'waiting_accept' } }
  ];
  var KIND = { event: 'Entry', journal: 'Journal', reverse: 'Reversal', lock: 'Lock a month', unlock: 'Open a month', year_close: 'Close the year' };
  var STATE = { waiting_review: 'Waiting for review', waiting_accept: 'Waiting for the owner', open: 'Open', returned: 'Sent back', accepted: 'Posted', withdrawn: 'Withdrawn: access ended' };
  var OPEN = { waiting_review: 1, waiting_accept: 1, open: 1 };
  /** the owner accepts work that is reviewed or not (DECISIONS.md 1736; api acceptableFirst), so a row still waiting for review is offered Accept as well, with its review state in words beside it */
  var OWNER_ACCEPTS = { waiting_review: 1, waiting_accept: 1 };
  /** the ONE "may accept" test: the owner, on a row still open (reviewed or not) whose figures are shown; the row button and the bulk accept both read it, a firm person never */
  function mayAccept(owner, r) { return !!owner && !r.cost_hidden && OWNER_ACCEPTS[r.state] === 1; }
  var view = { host: null, o: {}, queue: 'team', rows: [], total: 0, why: null, unclear: null };

  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function $(id) {
    return root.document.getElementById(id);
  }
  function api(key, o) {
    return root.CBBooksGrantApi.run(view.o.call, key, Object.assign({ headers: root.CBBooksActing.headers() }, o));
  }
  function queueOf(k) {
    return QUEUES.filter(function (q) {
      return q.k === k;
    })[0];
  }
  function storeName() {
    return root.CBBooksActing.current().store.name;
  }
  /** the amount as the page says it: the figure; "hidden" when the server took the figures off this row (cost_hidden); a dash when the row has none */
  function figure(row) {
    if (row.total_minor != null) return root.CBBooksActing.figure(row.total_minor, row.currency);
    return row.cost_hidden ? words('hidden') : '—';
  }
  /** R19: a row is named by what a person would call it (the narration or reason it carries), never by the client's own reference */
  function nameOf(row) {
    var body = row.body || {};
    return withoutAmount(String(body.narration || body.reason || body.note || '').trim(), row.total_minor);
  }
  /** walk P2 row 53: a bank narration ends with its amount ("EFT TELCO TWO 330.00") and the Total column says it already: the name keeps the words only */
  function withoutAmount(text, totalMinor) {
    var tail = /\s+([\d,]+\.\d{2})$/.exec(text);
    var same = tail && totalMinor != null && Math.round(Number(tail[1].replace(/,/g, '')) * 100) === Math.abs(Number(totalMinor));
    return same ? text.slice(0, tail.index) : text;
  }
  function kindWords(row) {
    return words(KIND[row.kind] || row.kind) + (nameOf(row) ? ' · ' + nameOf(row) : '');
  }
  function stateWords(row) {
    return words(STATE[row.state] || row.state) + (row.access_ended && OPEN[row.state] ? ' (' + words('access ended') + ')' : '');
  }
  /** where the action stands and who prepared it, in one cell (the row says both without a fourth column) */
  function standsWords(row) {
    return stateWords(row) + ' · ' + (row.prepared ? personWords(row.prepared.name) : '—');
  }
  /** ACC-527: the person on a step, a stamp or a review: the name (and the firm), or the words "Name not recorded" when the answer carries none (never a dash that reads as nobody, never "null") */
  function personWords(name, firm) {
    var who = name || words('Name not recorded');
    return firm ? who + ', ' + firm : who;
  }
  /**
   * the review state in words, wherever the work is shown (Athi 19 Nov: second-person review is optional, always recorded): "Not reviewed" · "Reviewed by <name> · <date>" · "Self-reviewed by <name> · <date>".
   * The api says it (#1378): review_state not_reviewed | reviewed | self_reviewed, with reviewed_by (the name) and reviewed_at. Words only, decides nothing.
   */
  function reviewWords(row) {
    if (row.review_state !== 'reviewed' && row.review_state !== 'self_reviewed') return words('Not reviewed');
    return words(row.review_state === 'self_reviewed' ? 'Self-reviewed by' : 'Reviewed by') + ' ' + personWords(row.reviewed_by) + (row.reviewed_at ? ' · ' + dayWords(row.reviewed_at) : '');
  }
  /** the one library status chip (.bp-chip) carrying the review words; a code per place it stands; the tokens are the chip's own, so a page that does not load books-practice.js draws it the same */
  function reviewChip(row, code) {
    var done = row.review_state === 'reviewed' || row.review_state === 'self_reviewed';
    return '<span class="bp-chip" data-cbsid="' + code + '" data-testid="ba-review-' + esc(row.action_id) + '" style="display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid ' + (done ? 'var(--line,#DDD6C6);background:var(--card,#fff);color:var(--ink,#2a2418)' : 'var(--amber-b,#EFD39A);background:var(--amber-t,#FDF3DC);color:var(--amber-i,#7A5205)') + '">' + esc(reviewWords(row)) + '</span>';
  }
  function byWords(stamp) {
    return stamp ? personWords(stamp.name, stamp.firm) : '—'; /* no stamp = nobody has done this step yet */
  }
  function dayWords(value) {
    return root.shopStamp(value);
  }
  /** CUR-1 D0: one row's total added to its own currency's running sum through the money door; a row with no currency, or a figure that is not whole, is not comparable: it is left out of the sums, never added as the shop's currency and never thrown */
  function addReach(sum, row) {
    try {
      return root.CBMoney.addMinor(sum || 0, row.total_minor, row.currency);
    } catch (refusal) {
      if (root.cbQuiet) root.cbQuiet('books-actions: a total that is not comparable is left out of the reach words', refusal); /* MONEY_AMOUNT_INVALID / MONEY_CURRENCY_*: the person sees the other totals */
      return null;
    }
  }
  /** the reach of a write in words: how many actions, in which store, and the total of each currency (never one sum across currencies) */
  function reachWords(rows) {
    var sums = {};
    rows.forEach(function (row) {
      var next = row.total_minor != null && row.currency ? addReach(sums[row.currency], row) : null;
      if (next != null) sums[row.currency] = next;
    });
    var totals = Object.keys(sums).map(function (code) {
      return root.CBBooksActing.figure(sums[code], code);
    });
    return rows.length + ' ' + words(rows.length === 1 ? 'action' : 'actions') + ' ' + words('in') + ' <b>' + esc(storeName()) + '</b>' + (totals.length ? ', ' + words('total') + ' <b>' + esc(totals.join(' · ')) + '</b>' : '');
  }

  /* ── the read ── */
  /** read the queue on show, EVERY page to the server's total (REQ-1133: the bulk accept names the whole reach, so no action past page 1 is left unseen); an answer that arrives after the store changed is dropped, so one store's rows never land on another's screen */
  function readQueue() {
    var asked = root.CBBooksActing.current().store.id, head = null;
    var readPage = function (page) {
      return api('actionsList', { query: Object.assign({ limit: LIMIT, page: page }, queueOf(view.queue).query) }).then(function (answer) { head = head || answer || {}; return answer; });
    };
    return root.CBList.every(readPage, 'actions').then(
      function (rows) {
        if (root.CBBooksActing.current().store.id !== asked) return false;
        view.rows = rows || [];
        view.total = (head && head.total) || view.rows.length;
        view.why = null;
        if (view.rows[0]) root.CBBooksActing.setCurrency(view.rows[0].currency);
      },
      function (failure) {
        if (failure.status === 401) throw failure;
        view.rows = [];
        view.why = (failure.status && failure.message) || words("Couldn't read the actions. Nothing was changed."); /* no status = the browser's own words, never shown */
      }
    );
  }
  function reload() {
    return readQueue().then(function (kept) {
      if (kept !== false) paint();
    });
  }
  /** everything of the previous store goes: its rows, its open sheet (a draft reason), its screen */
  function forget() {
    view.rows = [];
    view.total = 0;
    if (view.o.closeSheet) view.o.closeSheet();
    if (view.host) view.host.innerHTML = '';
  }

  /* ── the screen ── */
  function tabs() {
    return QUEUES.map(function (q) {
      return (
        '<button data-cbsid="NET007-B01" type="button" id="ba_q_' + q.k + '" class="act' + (view.queue === q.k ? '' : ' quiet') + '" data-queue="' + q.k + '" data-testid="ba-q-' + q.k + '" aria-pressed="' + (view.queue === q.k) + '">' + esc(words(q.label)) + '</button>'
      );
    }).join('');
  }
  /** one sentence under the tabs: whose move it is in this queue (the server still decides) */
  function noteWords() {
    if (view.queue === 'accept' && view.o.mode !== 'owner') return words('The owner accepts these. You can see them here.');
    if (view.queue === 'review' && view.o.mode === 'owner') return words('The accountant\'s firm reviews these. You can accept one without a review, or send it back.');
    if (view.total > view.rows.length) return words('Showing the first') + ' ' + view.rows.length + ' ' + words('of') + ' ' + view.total + '.';
    return '';
  }
  function paint() {
    view.host.innerHTML =
      '<div class="nw-acts" data-testid="ba-tabs" role="group" aria-label="' + esc(words('Actions')) + '">' + tabs() + '</div>' +
      (view.why ? '<div class="nw-why" id="ba_why" role="status" data-testid="ba-why">' + esc(view.why) + '</div>' : '<div class="sub" data-testid="ba-note">' + esc(noteWords()) + '</div>') +
      '<div class="nw-out" id="ba_out" data-testid="ba-out" role="status"></div><div class="nw-list" id="ba_list" data-testid="ba-list"></div>';
    Array.prototype.forEach.call(view.host.querySelectorAll('[data-queue]'), function (button) {
      button.onclick = function () {
        view.queue = button.getAttribute('data-queue');
        reload().then(function () {
          $('ba_q_' + view.queue).focus();
        });
      };
    });
    if (!view.why) paintRows($('ba_list'));
  }
  function col(key, label, prio, w, text, sortValue) {
    return { key: key, label: label, prio: prio, w: w, cell: text, value: sortValue || text };
  }
  function columns() {
    return [
      col('what', words('What'), 1, 260, kindWords),
      col('total', words('Total'), 1, 140, figure, function (row) { return row.total_minor == null ? 0 : Number(row.total_minor); }),
      col('at', words('When'), 2, 150, function (row) { return dayWords(row.prepared && row.prepared.at); }, function (row) { return (row.prepared && row.prepared.at) || ''; }),
      col('state', words('Step and who'), 1, 300, standsWords),
      { key: 'review', label: words('Review'), prio: 1, w: 230, html: true, cell: function (row) { return reviewChip(row, 'NET007-B05'); }, value: reviewWords }
    ];
  }
  /** which row buttons a role is offered in a queue: the firm reviews, the owner accepts, both send back; the server still decides */
  function actionsFor() {
    var owner = view.o.mode === 'owner';
    return [
      { id: 'details', tid: 'ba-details', label: words('Details'), run: openDetails },
      { id: 'review', tid: 'ba-review', label: words('Mark reviewed'), when: function (r) { return !owner && r.state === 'waiting_review'; }, run: askReview },
      { id: 'accept', tid: 'ba-accept', label: words('Accept'), when: function (r) { return mayAccept(owner, r); }, run: function (r) { askAccept([r]); } },
      { id: 'back', tid: 'ba-back-row', label: words('Send back'), when: function (r) { return !!OPEN[r.state]; }, run: openSendBack }
    ].map(notOnHidden);
  }
  /** nothing is marked reviewed unseen: on a row whose figures the server took off (cost_hidden) Review is not offered */
  function notOnHidden(action) {
    if (action.id !== 'review') return action;
    var offered = action.when;
    return Object.assign({}, action, { when: function (r) { return !r.cost_hidden && offered(r); } });
  }
  function paintRows(host) {
    view.o.mountList(host, {
      key: 'books-actions-' + view.queue,
      rows: function () {
        return view.rows;
      },
      id: function (row) {
        return row.action_id;
      },
      rowTid: function (row) {
        return 'ba-row-' + row.action_id;
      },
      defaultCols: 'top3', columns: columns(),
      actions: actionsFor(),
      bulk: view.o.mode === 'owner' && view.queue === 'accept' ? [{ id: 'accept', label: words('Accept'), run: function (picked) { askAccept(picked.filter(function (r) { return mayAccept(view.o.mode === 'owner', r); })); } }] : undefined,
      search: function (row) {
        return [kindWords(row), byWords(row.prepared), stateWords(row)].join(' ');
      },
      empty: { title: words('Nothing waiting here'), body: words('When an action reaches this step, it is listed here.') }
    });
  }

  /* ── Details: the steps, who and when, and why it was sent back ── */
  function stepWords(step) {
    var who = personWords(step.name, step.firm); /* the api's step carries `name` and `firm` (GET /api/books-actions/:id), never actor_name / firm_name */
    return '<li data-testid="ba-step-' + esc(step.step) + '"><b>' + esc(words(STATE[step.step] || step.step)) + '</b> · ' + esc(who) + ' · ' + esc(dayWords(step.at)) + (step.reason ? ' — ' + esc(step.reason) : '') + '</li>';
  }
  function openDetails(row) {
    api('actionsGet', { params: { id: row.action_id } }).then(
      function (one) {
        view.o.sheet(
          '<h2>' + esc(kindWords(one)) + '</h2><div class="bg-form" data-testid="ba-detail"><div class="sub">' + esc(figure(one)) + ' · ' + esc(stateWords(one)) + ' · ' + reviewChip(one, 'NET007-B06') + '</div><ol class="ba-steps">' + (one.steps || []).map(stepWords).join('') + '</ol>' +
            '<pre class="ba-body" data-testid="ba-body">' + esc(JSON.stringify(one.body || {}, null, 2)) + '</pre>' +
            '<div class="nw-acts"><button data-cbsid="NET007-B02" type="button" class="act quiet" id="ba_close" data-testid="ba-close">' + esc(words('Close')) + '</button></div></div>'
        );
        $('ba_close').onclick = view.o.closeSheet;
      },
      function (failure) {
        showOutcome(failure.message || words("Couldn't open this action."), 'error');
      }
    );
  }
  function showOutcome(text, tone) {
    var el = $('ba_out');
    if (!el) return;
    el.textContent = text;
    el.setAttribute('data-tone', tone || 'ok');
  }

  /* ── the writes: each asks, each carries the store and the body it was shown, each reads the queue again ── */
  function askReview(row) {
    root.CBAction.run(
      null,
      function () {
        return api('actionsReview', { params: { id: row.action_id }, body: root.CBBooksActing.body({ body_hash: row.body_hash }) });
      },
      {
        key: 'ba-review-' + row.action_id,
        confirm: { title: words('Mark this reviewed?'), body: reachWords([row]) + '. ' + esc(words('The owner accepts it next. Nothing is posted yet.')), yes: words('Mark reviewed'), danger: false },
        failed: words("Couldn't mark it reviewed"),
        out: 'ba_out',
        outcome: reload
      }
    );
  }
  /** Send back opens a sheet for the reason; the draft is forgotten with the store */
  function openSendBack(row) {
    view.o.sheet(
      '<h2>' + esc(words('Send this back?')) + '</h2><div class="bg-form" data-testid="ba-back-form"><div class="sub">' + esc(kindWords(row)) + ' · ' + esc(figure(row)) + '</div>' +
        '<label class="sub" for="ba_reason">' + esc(words('Why (3 to 300 characters)')) + '</label><textarea data-cbsid="NET007-I01" id="ba_reason" class="inp" rows="3" maxlength="300" data-testid="ba-reason"></textarea>' +
        '<div class="nw-out" id="ba_out2" data-testid="ba-out2" role="status"></div>' +
        '<div class="nw-acts"><button data-cbsid="NET007-B03" type="button" class="act" id="ba_send" data-testid="ba-send">' + esc(words('Send back')) + '</button>' +
        '<button data-cbsid="NET007-B04" type="button" class="act quiet" id="ba_cancel" data-testid="ba-cancel">' + esc(words('Cancel')) + '</button></div></div>'
    );
    $('ba_cancel').onclick = view.o.closeSheet;
    $('ba_send').onclick = function () {
      sendBack(row);
    };
    $('ba_reason').focus();
  }
  function sendBack(row) {
    var reason = $('ba_reason').value.trim();
    root.CBAction.run(
      $('ba_send'),
      function () {
        return api('actionsReturn', { params: { id: row.action_id }, body: root.CBBooksActing.body({ body_hash: row.body_hash, reason: reason }) });
      },
      {
        key: 'ba-return-' + row.action_id,
        failed: words("Couldn't send it back"),
        out: 'ba_out2',
        outcome: function () {
          view.o.closeSheet();
          reload().then(function () {
            showOutcome(words('Sent back. Nothing was posted.'));
          });
        }
      }
    );
  }
  /** does this page carry the ONE "did this write get an answer?" (core.js)? */
  function tellsNoAnswer() {
    return typeof noAnswer === 'function';
  }
  /** ONE KEY PER ATTEMPT (not per action: the api records a 409 under its key and would replay it for ever): minted at the press, kept on the row only until an answer under 500 settles it */
  function attemptKey(row) {
    return row.accept_key || (row.accept_key = 'accept-' + row.action_id + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  }
  /** one write per action, in turn, each with the total and currency its own row carries; a refusal on one never stops the rest being tried */
  function acceptEach(rows) {
    var done = { ok: 0, failed: [], unanswered: [] };
    return rows.reduce(function (chain, row) {
      return chain.then(function () {
        return api('actionsAccept', { params: { id: row.action_id }, headers: Object.assign({ 'Idempotency-Key': attemptKey(row) }, root.CBBooksActing.headers()), body: root.CBBooksActing.body({ body_hash: row.body_hash, total_minor: row.total_minor, currency: row.currency }) }).then(
          function () {
            delete row.accept_key;
            done.ok++;
          },
          function (failure) {
            if (failure.status && failure.status < 500) delete row.accept_key; /* an answer ends the attempt; a lost answer or a 5xx keeps the key for the retry of THIS press */
            if (failure.status === 401) throw failure;
            if (!tellsNoAnswer()) { row.said = failure.status ? failure.message : ''; done.unanswered.push(row); } /* network.html has no core.js: nothing is judged here, the server is asked again */
            else if (noAnswer(failure)) done.unanswered.push(row);
            else done.failed.push(kindWords(row) + ': ' + failure.message);
          }
        );
      });
    }, Promise.resolve()).then(function () {
      return done;
    });
  }
  /** each unanswered action is asked for by itself: posted only when the server says its state is accepted. Gone from the list is not enough (it may be sent back), and a failed read stays unknown */
  function settleUnanswered(done) {
    var still = [];
    var asked = done.unanswered.map(function (row) {
      return api('actionsGet', { params: { id: row.action_id } }).then(
        function (one) {
          if (one && one.state === 'accepted') done.ok++;
          else still.push(row);
        },
        function () { still.push(row); }
      );
    });
    return Promise.all(asked).then(function () {
      done.unanswered = still;
      return done;
    });
  }
  /** the sentence for the ones still without an answer, '' when none */
  function unansweredWords(rows) {
    var count = rows.length;
    if (!count) return '';
    if (!tellsNoAnswer()) return ' ' + count + ' ' + words('unanswered, asked again.') + rows.map(function (row) { return row.said ? ' ' + kindWords(row) + ': ' + row.said : ''; }).join('');
    return ' ' + count + ' ' + words(count === 1 ? 'got no answer: it may already be posted. Look at the list before you enter it again.' : 'got no answer: they may already be posted. Look at the list before you enter them again.');
  }
  function outcomeWords(done) {
    var text = done.ok + ' ' + words(done.ok === 1 ? 'action accepted and posted.' : 'actions accepted and posted.');
    return (done.failed.length ? text + ' ' + done.failed.length + ' ' + words('not posted') + ': ' + done.failed.join(' ') : text) + unansweredWords(done.unanswered);
  }
  /** the entry the owner is about to post, from the server's own preview of the action's body (nothing written): date, narration, each line, the total; the body's own words when the preview cannot be read */
  function entryHtml(row, seen) {
    var body = row.body || {};
    var lines = ((seen && seen.lines) || []).map(function (line) {
      var debit = root.CBMoney.amountOfLoose(line.dr_minor) > 0; /* the side of a line through the one money reader (engine/money.js), never Number() > 0 */
      return '<li>' + esc((debit ? words('Dr') : words('Cr')) + ' ' + (line.ledger || line.name || '') + ' ' + root.CBBooksActing.figure(debit ? line.dr_minor : line.cr_minor, row.currency)) + '</li>';
    }).join('');
    return '<div data-testid="ba-entry"><div>' + esc([body.date, nameOf(row)].filter(Boolean).join(' · ')) + '</div>' + (lines ? '<ul class="ba-steps" data-testid="ba-entry-lines">' + lines + '</ul>' : '') + '<div><b>' + esc(words('Total')) + '</b> ' + esc(figure(row)) + '</div></div>';
  }
  /** the review state of what is about to be posted, in the ONE words reviewWords says (one row: its state; several: how many were not reviewed) */
  function reviewLine(rows) {
    var none = rows.filter(function (r) { return r.review_state !== 'reviewed' && r.review_state !== 'self_reviewed'; }).length; /* sum-ok: the count of the person's own picked rows that are not reviewed; the server cannot know a selection */
    return '<div data-testid="ba-accept-review">' + esc(rows.length === 1 ? reviewWords(rows[0]) : none + ' ' + words('of these') + ' ' + rows.length + ' ' + words('are not reviewed')) + '</div>';
  }
  /** read the entry of ONE action before the confirm; any failure leaves the body's own words (the accept still carries the total it shows) */
  function readEntry(rows) {
    if (rows.length !== 1) return Promise.resolve(null);
    return api('readPreview', { body: rows[0].body }).then(null, function () { return null; });
  }
  /** Accept (one row, or the rows picked): the confirm names the store, the count and the total with its currency, shows the entry and its review state, then each action is accepted with its own total_minor and currency */
  function askAccept(rows) {
    if (!rows.length) return;
    readEntry(rows).then(function (seen) {
      root.CBAction.run(
        null,
        function () {
          return acceptEach(rows);
        },
        {
          key: 'ba-accept-' + rows.map(function (r) { return r.action_id; }).join(','),
          confirm: { title: words('Accept and post?'), body: reachWords(rows) + '. ' + (rows.length === 1 ? entryHtml(rows[0], seen) : '') + reviewLine(rows) + esc(words('They are posted to your books now.')), yes: words('Accept and post'), danger: true },
          failed: words("Couldn't accept"),
          out: 'ba_out',
          outcome: function (done) {
            reload().then(function () {
              return settleUnanswered(done);
            }).then(function (settled) {
              showOutcome(outcomeWords(settled), settled.failed.length || settled.unanswered.length ? 'error' : 'ok');
            });
          }
        }
      );
    });
  }

  function mount(host, options) {
    if (view.unclear) view.unclear();
    view = { host: host, o: options, queue: options.mode === 'owner' ? 'accept' : 'review', rows: [], total: 0, why: null, unclear: null };
    view.unclear = root.CBBooksActing.onClear(forget);
    reload();
    return {
      destroy: function () {
        if (view.unclear) view.unclear();
        host.innerHTML = '';
      }
    };
  }
  root.CBBooksActionsView = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
