/**
 * books-grant-asks.js — UX-215/216 (firm-connect 1138): THE REQUESTS TO CONNECT A FIRM AND A SHOP, the "Requests" view of "Who can see my books".
 *
 * ID        NET004
 * OWNER     cb-network
 * RISK      personal-data
 * OWNS      the asks card: requests waiting for my answer (Accept · Refuse; a firm's ask with access: Give access · Refuse), requests I made and the e-mail invitations I sent (Cancel, Take it back), a No (Close) as one grouped CBList, each with the other business's name, bridge id and country; Ask to connect (find, pick, confirm); Invite by email; every refusal in a plain sentence
 * CALLED BY books-grant-member.js (the Requests view, which gives giveAsked); network-app.js hands the sheet and the list mount · add-client.js (CBAddClient) is the firm's ask
 * FLOW      mount(host, o) → GET /api/network/asks → paint → Ask to connect → GET /api/entities/search → POST /api/network/connections; Accept / Refuse → POST …/approve | …/decline; Cancel → …/decline; Invite → POST /api/network/firm-invites; GET /api/network/firm-invites (the sent invitations, Waiting) → Cancel invitation → POST …/firm-invites/:id/cancel
 * CARD      04-network/connections-and-invitations
 *
 * The server decides who may (the owner only) and the direction (the firm is always the parent): a refusal is greyed with its sentence, never worked out here. Accepting alone gives the firm NO access: the owner gives access himself afterwards.
 *   CBBooksGrantAsks.mount(host, { call, sheet, closeSheet, mountList, onBack?, find? }) → Promise<{ reload }> · .refusal(failure)
 *
 * REUSE (named in the PR): CBList (via mountList) · CBAction.run (confirm, busy, outcome) · the page's sheet · the page's call() · GET /api/entities/search (the one finder)
 */
(function (root) {
  'use strict';
  /* ⭐ the endpoint registry: the same names app.html and accounts-shell.js give these routes (ep-aliases), plus the two new reads */
  var ENDPOINTS = {
    netAsks: { m: 'GET', p: '/api/network/asks' } /* { to_me[], by_me[] }: edge_id · kind · i_am · name · bridge_id · country · asked_at */,
    netConnect: { m: 'POST', p: '/api/network/connections' } /* the shop asks its firm { parentHandle, type } or the firm asks a shop { childBridgeId, type } */,
    netApprove: { m: 'POST', p: '/api/network/connections/:id/approve' },
    netDecline: { m: 'POST', p: '/api/network/connections/:id/decline' } /* Refuse, and Cancel of my own request */,
    netClose: { m: 'POST', p: '/api/network/connections/:id/close' } /* a request of mine that was refused comes off my list */,
    netDisconnect: { m: 'POST', p: '/api/network/connections/:id/disconnect' } /* Undo a connection that runs the wrong way round (either end may end it) */,
    netInvite: { m: 'POST', p: '/api/network/firm-invites' } /* { email } → { sent, delivered, message, invite_id } */,
    netInvites: { m: 'GET', p: '/api/network/firm-invites' } /* { invites[] }: invite_id · hint (masked address) · sent_at */,
    netInviteCancel: { m: 'POST', p: '/api/network/firm-invites/:id/cancel' } /* the row stays on the server and still counts toward the caps */,
    entitySearch: { m: 'GET', p: '/api/entities/search' }
  };
  /** every refusal of the ask doors in a plain sentence (what happened · what it means · what to do); a code not listed keeps the server's own words */
  var WORDS = {
    EXISTS: 'Already asked or connected. Nothing was sent.',
    FIRM_DIRECTION: 'You are already connected the other way round. Nothing was sent. Press Undo on that row, then ask again.',
    ASK_LIMIT: 'Too many requests. Nothing was sent. Try again tomorrow.',
    ASK_COOLING_OFF: 'They refused a short while ago. Ask again in an hour.',
    INVITE_LIMIT: 'Too many invitations, or already invited this week. Nothing was sent.',
    INVITE_NOT_FOUND: 'That invitation is not waiting any more.',
    INVITE_NOT_MIGRATED: 'Invitations by email are not ready yet. Tell them your sign-in name yourself.',
    OWNER_ONLY: 'Only the owner sends and answers requests. Ask your owner.',
    CHILD_NOT_FOUND: 'Business not found. Check the name or bridge id.',
    PARENT_NOT_FOUND: 'Business not found. Check the name or bridge id.',
    SELF: 'That is your own business. Nothing was sent.'
  };
  var panel = { host: null, o: {}, to_me: [], by_me: [], reversed: [], invites: [], invitesFailed: false, why: null };

  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function $(id) {
    return root.document.getElementById(id);
  }
  /** one call from the registry: { params, query, body } */
  function callEndpoint(key, o) {
    o = o || {};
    var path = ENDPOINTS[key].p.replace(':id', encodeURIComponent((o.params || {}).id));
    var query = Object.keys(o.query || {}).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o.query[k]); }).join('&');
    return panel.o.call(ENDPOINTS[key].m, path + (query ? '?' + query : ''), o.body).catch(function (failure) {
      throw refusal(failure);
    });
  }
  /** the failure with its message said in words when its code is known */
  function refusal(failure) {
    if (failure && WORDS[failure.code]) failure.message = words(WORDS[failure.code]);
    return failure;
  }
  /** the other business as a line: name · bridge id · country */
  function whoLine(request) {
    return [request.name, request.bridge_id, request.country].filter(Boolean).join(' · ');
  }
  function dayWords(value) {
    return root.shopDay ? root.shopDay(value) : String(value || '').slice(0, 10);
  }
  function col(key, label, prio, w, text, sortValue) {
    return { key: key, label: label, prio: prio, w: w, cell: text, value: sortValue || text, keep: prio === 1 };
  }
  /** the two groups, the one waiting for me first */
  var GROUP = { me: 'Waiting for your answer', them: 'Waiting for their answer', no: 'The answer was no', wrong: 'Connected the wrong way round' };
  function rows() {
    return panel.to_me.map(function (a) { return Object.assign({ g: 'me' }, a); }).concat(panel.by_me.map(function (a) { return Object.assign({ g: 'them' }, a); })).concat(panel.invites.map(inviteRow)).concat((panel.refused || []).map(function (a) { return Object.assign({ g: 'no' }, a); })).concat(panel.reversed.map(function (a) { return Object.assign({ g: 'wrong' }, a); }));
  }
  /** a sent e-mail invitation as a row of the same list: the masked address in the name column, no bridge id yet (they are not on ChitBridge), Waiting for their answer */
  function inviteRow(invite) {
    return { g: 'them', kind: 'invite', edge_id: invite.invite_id, name: invite.hint, bridge_id: null, country: null, asked_at: invite.sent_at };
  }
  function isInvite(a) {
    return a.kind === 'invite';
  }

  /* ── the reads ── */
  function read() {
    panel.invitesFailed = false;
    var sent = callEndpoint('netInvites').then(
      function (reply) { return (reply && reply.invites) || []; },
      function () { panel.invitesFailed = true; return []; } /* the list says so in words; the requests still show */
    );
    return callEndpoint('netAsks').then(
      function (answer) {
        panel.why = null;
        panel.to_me = (answer && answer.to_me) || [];
        panel.by_me = (answer && answer.by_me) || [];
        panel.reversed = (answer && answer.reversed) || [];
        panel.refused = (answer && answer.refused) || [];
      },
      function (failure) {
        if (failure.status !== 403) throw failure;
        panel.why = failure.message; /* a staff seat: the owner's screen, greyed with the server's sentence */
        panel.to_me = [];
        panel.by_me = [];
        panel.reversed = [];
        panel.refused = [];
      }
    ).then(function () { return sent; }).then(function (invites) { panel.invites = panel.why ? [] : invites; });
  }
  function paint() {
    panel.host.innerHTML =
      (panel.o.onBack ? '<div class="nw-acts"><button data-cbsid="NET004-B09" type="button" class="act quiet" id="ba_back" data-testid="ba-back">← ' + esc(words('Back to My network')) + '</button></div>' : '') +
      '<div class="nw-acts" data-testid="ba-head"><button data-cbsid="NET004-B20" type="button" class="act" id="ba_ask" data-testid="ba-ask">' + esc(words(firmSeat() ? 'Add a client' : 'Ask to connect')) + '</button>' +
      (firmSeat() ? '' : '<button data-cbsid="NET004-B21" type="button" class="act quiet" id="ba_invite" data-testid="ba-invite">' + esc(words('Invite by email')) + '</button>') + '</div>' +
      '<div class="sub" data-testid="ba-note">' + esc(noteWords()) + '</div>' +
      (panel.invitesFailed && !panel.why ? '<div class="nw-why" id="ba_iwhy" role="status" data-testid="ba-iwhy">' + esc(words("Couldn't read your sent invitations.")) + '</div>' : '') +
      (panel.why ? '<div class="nw-why" id="ba_why" role="status" data-testid="ba-why">' + esc(panel.why) + '</div>' : '') +
      '<div class="nw-list" id="ba_list" data-testid="ba-list"></div>';
    if ($('ba_back')) $('ba_back').onclick = panel.o.onBack;
    grey($('ba_ask'));
    $('ba_ask').onclick = function () { openAsk(firmSeat() ? 'firm' : 'shop'); }; /* a firm seat asks a SHOP (the server also puts the firm first, lib/firm-direction) */
    if ($('ba_invite')) { grey($('ba_invite')); $('ba_invite').onclick = openInvite; } /* a firm sends its client the sign-up address from Add a client instead */
    paintList($('ba_list'));
  }
  /** the line under the button: a yes to a request that says its access gives it. A firm never gives access, and Add a client always says it; only a plain request made before does not */
  function noteWords() {
    var asked = function (a) { return !!a.access; };
    if (firmSeat()) return panel.by_me.length && !panel.by_me.some(asked) ? words('Connecting gives no access. They give access later.') : words('Their yes connects you and gives the access you ask for.');
    return panel.to_me.some(asked) ? words('Give access shows you first what they get. Your yes connects you both and gives it.') : words('Connecting gives no access. You give access later.');
  }
  /** this seat is a firm (the one reader the screens share: CBPractice.isFirm, the data says so) */
  var meSaysFirm = false; /* /api/entities/me is_practice (avatar.js announces it): the Network page has no practice list, and a firm with no client yet has none either */
  if (root.document && root.document.addEventListener) root.document.addEventListener('cb:me', function (ev) { meSaysFirm = !!(ev && ev.detail && ev.detail.is_practice === true); });
  function firmSeat() { return meSaysFirm || !!(root.CBPractice && typeof root.CBPractice.isFirm === 'function' && root.CBPractice.isFirm()); }
  /** a control the server refused this seat is greyed WITH the server's sentence */
  function grey(button) {
    if (!panel.why) return;
    button.setAttribute('disabled', '');
    button.setAttribute('aria-disabled', 'true');
    button.title = panel.why;
  }
  function paintList(host) {
    panel.o.mountList(host, {
      key: 'books-asks',
      rows: rows,
      id: function (a) { return a.edge_id; },
      rowTid: function (a) { return isInvite(a) ? 'ba-invite-row' : 'ba-ask-' + a.g; },
      group: { default: 'on', tid: 'ba', order: ['me', 'them', 'no', 'wrong'], by: function (a) { return [words(GROUP[a.g]), a.g]; } },
      defaultCols: ['name', 'bridge', 'country', 'may', 'asked'], columns: [
        Object.assign(col('name', words('Business'), 1, 230, function (a) { return a.name; }), { stretch: true, minw: 200 }) /* the name takes the free width: it never drops under the row's arrow */,
        col('bridge', words('Bridge id'), 1, 150, function (a) { return a.user_id || a.bridge_id || '—'; }),
        col('country', words('Country'), 2, 110, function (a) { return a.country || '—'; }),
        col('may', words('Asks for'), 2, 230, function (a) { return a.access && root.CBAddClient ? words(root.CBAddClient.MAY[a.access.may]) : '—'; }),
        col('asked', words('Asked'), 2, 130, function (a) { return dayWords(a.asked_at); }, function (a) { return a.asked_at || ''; })
      ],
      actions: [
        { id: 'give', tid: 'ba-give', label: words('Give access'), when: forAccess, run: function (a) { panel.o.giveAsked(a); } },
        { id: 'accept', tid: 'ba-accept', label: words('Accept'), when: function (a) { return forMe(a) && !forAccess(a); }, run: askAccept },
        { id: 'refuse', tid: 'ba-refuse', label: words('Refuse'), when: forMe, run: askRefuse },
        { id: 'cancel', tid: 'ba-cancel', label: words('Cancel request'), when: function (a) { return a.g === 'them' && !isInvite(a) && !a.access; }, run: askCancel },
        { id: 'take-back', tid: 'ba-take-back', label: words('Take it back'), when: function (a) { return a.g === 'them' && !!a.access; }, run: askTakeBack },
        { id: 'close', tid: 'ba-close-no', label: words('Close'), when: function (a) { return a.g === 'no'; }, run: closeNo },
        { id: 'undo', tid: 'ba-undo', label: words('Undo'), when: function (a) { return a.g === 'wrong' && !panel.why; }, run: askUndo },
        { id: 'cancel-invite', tid: 'ba-cancel-invite', label: words('Cancel invitation'), when: isInvite, run: inviteCancel }
      ],
      search: whoLine,
      empty: { title: words('No requests'), body: firmSeat() ? words('Add a client: the owner says yes.') : words('Ask to connect, then give access.') }
    });
    openWaiting(root.CBList.get('books-asks')); /* a request waiting for my answer shows its Accept and Refuse without Expand all */
  }
  /** open the rows waiting for my answer once, as the list is drawn (the list's own open(id, true)); a row the person closes stays closed until the next read */
  function openWaiting(list) {
    if (!list || typeof list.open !== 'function') return;
    rows().filter(forMe).forEach(function (a) { list.open(a.edge_id, true); });
  }
  function forMe(a) {
    return a.g === 'me' && !panel.why;
  }
  /** a firm's ask that says what it wants: the owner's yes is the Give access page filled with it (an Accept would give nothing) */
  function forAccess(a) {
    return forMe(a) && !!a.access && !!panel.o.giveAsked;
  }
  /** from the bell or the Home card (#asks) with one such ask waiting, the filled page opens at once, one time */
  function openFilled() {
    var asks = panel.to_me.filter(function (a) { return a.access; });
    if (panel.opened || !panel.o.giveAsked || !root.location || root.location.hash !== '#asks' || asks.length !== 1) return;
    panel.opened = true;
    panel.o.giveAsked(asks[0]);
  }

  /* ── Accept · Refuse · Cancel ── */
  /** one answer to one request: a confirm that names who, then the write, then the list is read again */
  function answer(request, key, text) {
    root.CBAction.run(
      null,
      function () { return callEndpoint(key, { params: { id: request.edge_id }, body: {} }); },
      {
        key: 'ba-' + key + '-' + request.edge_id,
        confirm: { title: words(text.title), body: '<b>' + esc(whoLine(request)) + '</b><br>' + esc(words(answerBody(text, request))), yes: words(text.yes), danger: !!text.danger },
        failed: words(text.failed),
        done: words(text.done),
        outcome: function () {
          var handOver = key === 'netApprove' && request.i_am === 'shop' && panel.o.afterAccept; /* Accept and choose access: one yes, then the Give access sheet on this firm */
          if (!handOver) reload();
          if (root.CBBell && root.CBBell.refreshAll) root.CBBell.refreshAll(); /* the dot reads the waiting count again */
          if (handOver) panel.o.afterAccept(request);
        }
      }
    );
  }
  /** the words of the two answers, the ONE set: this view and the practice Home strip (the Home "Waiting for you" strip) both read it */
  var ANSWER_TEXT = {
    netApprove: { title: 'Accept?', body: 'You are connected. Next you choose what they may see.', /* shop end: the Give access sheet opens at once; the firm's end below says it waits */ bodyFirm: 'You are connected. You cannot see their books until they give access.', yes: 'Accept', failed: "Couldn't accept", done: 'Connected.' },
    netDecline: { title: 'Refuse?', body: 'Nothing is connected. They can ask again after an hour.', yes: 'Refuse', failed: "Couldn't refuse", done: 'Request refused.', danger: true }
  };
  /** the sentence of an answer for the end the reader is on: the server says i_am ('firm' = the parent, the one waiting to see books); the shop end keeps `body` */
  function answerBody(text, request) { return request && request.i_am === 'firm' && text.bodyFirm ? text.bodyFirm : text.body; }
  function askAccept(request) { answer(request, 'netApprove', ANSWER_TEXT.netApprove); }
  function askRefuse(request) { answer(request, 'netDecline', ANSWER_TEXT.netDecline); }
  /** No on the answer page: the same refusal, with the same words; o = { button, call, onFail, done } (the page's own, so it works before this list is drawn) */
  function refuseAsked(ask, o) {
    var text = ANSWER_TEXT.netDecline;
    root.CBAction.run(o.button, function () {
      return o.call(ENDPOINTS.netDecline.m, ENDPOINTS.netDecline.p.replace(':id', encodeURIComponent(ask.edge_id)), {}).catch(function (failure) { throw refusal(failure); });
    }, { key: 'bg-no-' + ask.edge_id, confirm: { title: words(text.title), body: esc(words(text.body)), yes: words(text.yes), danger: true }, failed: words(text.failed), done: words(text.done), out: 'bg_out', onFail: o.onFail,
      outcome: function () { o.done(); if (root.CBBell && root.CBBell.refreshAll) root.CBBell.refreshAll(); } });
  }
  /** a connection that runs the wrong way round (this business is the parent of its firm): one yes ends it, then the firm is asked again the right way */
  function askUndo(request) {
    answer(request, 'netDisconnect', { title: 'Undo this connection?', body: 'You are connected the wrong way round: your firm must be the one that looks after the books. Undo it, then ask your firm again (or ask to be asked).', yes: 'Undo', failed: "Couldn't undo", done: 'Undone. Now ask again.', danger: true });
  }
  function askTakeBack(request) {
    answer(request, 'netDecline', { title: 'Take it back?', body: 'You can ask again.', yes: 'Take it back', failed: "Couldn't take it back", done: 'Taken back.', danger: true });
  }
  /** a No that was read comes off the list; the record stays */
  function closeNo(request) {
    root.CBAction.run(null, function () { return callEndpoint('netClose', { params: { id: request.edge_id }, body: {} }); }, { key: 'ba-close-' + request.edge_id, failed: words("Couldn't close it"), outcome: reload });
  }
  function askCancel(request) {
    answer(request, 'netDecline', { title: 'Cancel request?', body: 'You can ask again.', yes: 'Cancel request', failed: "Couldn't cancel", done: 'Request cancelled.', danger: true });
  }

  /** take a sent invitation off the list: the e-mail already went out and the address stays counted for the week, said before the yes */
  function inviteCancel(request) {
    answer(request, 'netInviteCancel', { title: 'Cancel invitation?', body: 'The email already went out. That address cannot be invited again this week.', yes: 'Cancel invitation', failed: "Couldn't cancel", done: 'Invitation cancelled.', danger: true });
  }

  /* ── Ask to connect: say who asks, find the business, pick it, confirm ── */
  var found = [], direction = 'shop'; /* who asks: a shop asks its firm (the firm is the parent), a firm asks a shop; the page that opens the sheet says which */
  /** the sheet: I am a shop (ask my firm) or a firm (ask a shop); a name, sign-in name or bridge id; the matches to pick; the confirm */
  function askForm() {
    return (
      '<h2>' + esc(words('Ask to connect')) + '</h2><div class="bg-form" data-testid="ba-form">' +
      '<label class="sub" for="ba_q">' + esc(words(direction === 'firm' ? 'The shop: name, sign-in or bridge id' : 'The firm: name, sign-in or bridge id')) + '</label><div class="nw-acts"><input data-cbsid="NET004-I08" id="ba_q" class="inp" maxlength="80" autocomplete="off" data-testid="ba-q">' +
      '<button data-cbsid="NET004-B22" type="button" class="act quiet" id="ba_find" data-testid="ba-find">' + esc(words('Find')) + '</button></div>' +
      '<div class="bg-consent" id="ba_found" role="group" data-testid="ba-found" hidden></div>' +
      '<div class="sub" data-testid="ba-must">' + esc(words(direction === 'firm' ? 'The shop must accept.' : 'The firm must accept. No books are shared yet.')) + '</div>' +
      '<div class="nw-out" id="ba_out" data-testid="ba-out" role="status"></div>' +
      '<div class="nw-acts"><button data-cbsid="NET004-B23" type="button" class="act" id="ba_send" data-testid="ba-send" disabled aria-disabled="true" title="' + esc(words('Pick a business first.')) + '">' + esc(words('Send request')) + '</button>' +
      '<button data-cbsid="NET004-B24" type="button" class="act quiet" id="ba_cancel" data-testid="ba-cancel">' + esc(words('Cancel')) + '</button></div></div>'
    );
  }
  /** open the sheet; `who` is 'firm' on the firm's Add a client, else the owner's own ask of its firm */
  function openAsk(asker) {
    if (asker === 'firm' && root.CBAddClient) return root.CBAddClient.open({ call: panel.o.call, sheet: panel.o.sheet, closeSheet: panel.o.closeSheet, onSent: function () { reload(); if (panel.o.onSent) panel.o.onSent(); } });
    direction = asker === 'firm' ? 'firm' : 'shop';
    found = [];
    panel.o.sheet(askForm());
    $('ba_cancel').onclick = panel.o.closeSheet;
    $('ba_find').onclick = findBusiness;
    $('ba_q').onkeydown = function (e) { if (e.key === 'Enter') findBusiness(); };
    $('ba_send').onclick = askSend;
    $('ba_q').focus();
  }
  /** a person has not pressed Find yet, or the matches were drawn: the radio per match, and Send is held until one is picked */
  function paintFound(list) {
    var box = $('ba_found');
    found = list;
    box.hidden = !list.length;
    box.innerHTML = list.map(function (b, i) {
      return '<label class="bg-tick"><input data-cbsid="NET004-I09" type="radio" name="ba_pick" value="' + i + '" data-testid="ba-pick"> ' + esc([b.display_name, b.bridge_id, b.country].filter(Boolean).join(' · ')) + '</label>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('input'), function (radio) { radio.onchange = tickPick; });
    tickPick();
  }
  function picked() {
    var radio = panel.host.ownerDocument.querySelector('input[name="ba_pick"]:checked');
    return radio ? found[Number(radio.value)] : null;
  }
  function tickPick() {
    var go = $('ba_send'), on = !!picked();
    go.disabled = !on;
    go.setAttribute('aria-disabled', String(!on));
    go.title = on ? '' : words('Pick a business first.');
  }
  function findBusiness() {
    var text = $('ba_q').value.trim();
    $('ba_out').textContent = '';
    if (text.length < 2) { $('ba_out').textContent = words('Type at least two letters.'); return; }
    callEndpoint('entitySearch', { query: { q: text, limit: 8 } }).then(
      function (reply) {
        var list = ((reply && reply.results) || []).filter(function (b) { return !!b.bridge_id; });
        paintFound(list);
        if (!list.length) $('ba_out').textContent = words('Nobody found.');
      },
      function (failure) { $('ba_out').textContent = failure.message || words("Couldn't search. Try again."); }
    );
  }
  /** the shop asks its firm (the firm is the parent) or the firm asks the shop: the only difference is which end the picked business is */
  function askBody(pick, direction) {
    return direction === 'firm' ? { childBridgeId: pick.bridge_id, type: 'agency' } : { parentHandle: pick.user_id || pick.bridge_id, type: 'agency' };
  }
  function askSend() {
    var pick = picked();
    root.CBAction.run(
      $('ba_send'),
      function () { return callEndpoint('netConnect', { body: askBody(pick, direction) }); },
      {
        key: 'ba-ask',
        failed: words("Couldn't send the request"),
        out: 'ba_out',
        outcome: function () { panel.o.closeSheet(); reload(); if (panel.o.onSent) panel.o.onSent(); }
      }
    );
  }

  /* ── Invite by email: one address; nothing connects ── */
  function openInvite() {
    panel.o.sheet(
      '<h2>' + esc(words(firmSeat() ? 'Invite a client by email' : 'Invite your firm by email')) + '</h2><div class="bg-form" data-testid="ba-invite-form">' +
      '<div class="sub">' + esc(words('They get an email to join. Nothing connects until they sign up and you ask.')) + '</div>' +
      '<label class="sub" for="ba_email">' + esc(words('Email address')) + '</label><input data-cbsid="NET004-I10" id="ba_email" class="inp" type="email" maxlength="120" autocomplete="off" data-testid="ba-email">' +
      '<div class="nw-out" id="ba_iout" data-testid="ba-iout" role="status"></div>' +
      '<div class="nw-acts"><button data-cbsid="NET004-B25" type="button" class="act" id="ba_isend" data-testid="ba-isend">' + esc(words('Send invitation')) + '</button>' +
      '<button data-cbsid="NET004-B26" type="button" class="act quiet" id="ba_icancel" data-testid="ba-icancel">' + esc(words('Cancel')) + '</button></div></div>'
    );
    $('ba_icancel').onclick = panel.o.closeSheet;
    $('ba_isend').onclick = sendInvite;
    $('ba_email').focus();
  }
  /** the server says whether it was sent: when it was NOT, the screen says so in those words and keeps the sheet open */
  function inviteSaid(reply) {
    var text = (reply && reply.message) || '';
    return reply && reply.sent === false ? words('Not sent.') + ' ' + text : text || words('Invitation sent.');
  }
  function sendInvite() {
    var email = $('ba_email').value.trim();
    if (!email) { $('ba_iout').textContent = words('Type an email address.'); return; }
    root.CBAction.run(
      $('ba_isend'),
      function () { return callEndpoint('netInvite', { body: { email: email } }); },
      {
        key: 'ba-invite',
        failed: words("Couldn't send the invitation"),
        out: 'ba_iout',
        outcome: function (reply) {
          $('ba_iout').textContent = inviteSaid(reply);
          $('ba_iout').setAttribute('data-tone', reply && reply.sent === false ? 'error' : 'ok');
          if (reply && reply.sent !== false) reload(); /* the invitation appears as Waiting behind the sheet */
        }
      }
    );
  }

  function reload() {
    return read().then(paint, function () {
      panel.host.innerHTML = '<div class="nw-why" role="status" data-testid="ba-fail">' + esc(words("Couldn't read requests.")) + '</div><button data-cbsid="NET004-B27" type="button" class="act" id="ba_retry" data-testid="ba-retry">' + esc(words('Try again')) + '</button>';
      $('ba_retry').onclick = reload;
    });
  }
  /** start the view in the host the page gives */
  function mount(host, o) {
    panel.host = host;
    panel.o = o || {};
    return reload().then(function () {
      openFilled();
      return { reload: reload };
    });
  }
  root.CBBooksGrantAsks = { answerText: ANSWER_TEXT, answerBody: answerBody, refuseAsked: refuseAsked, WORDS: WORDS, mount: mount, refusal: refusal, openAsk: openAsk, askBody: askBody, firmSeat: firmSeat };
})(typeof window !== 'undefined' ? window : globalThis);
