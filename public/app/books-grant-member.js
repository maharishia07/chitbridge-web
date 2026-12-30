/**
 * books-grant-member.js — ACC-176, THE MEMBER'S SIDE: "Who can see my books".
 *
 * OWNS      the member's screen of the books grant: the access it gave (CBList, each row with its role), Give access (the role auditor or adviser, purpose, end date, the plain-words consent of that role, a confirm that names the reach), the server's warnings, Change the end date, End access (and how many waiting actions it withdrew), who looked (CBList) and the owner's "To accept" queue (books-actions-view.js)
 * CALLED BY network-app.js (the "My books" section of the Network page)
 * FLOW      mount(host, o) → GET /api/books-grants → paint → Give access → GET /api/books-grants/consent?preset= → confirm (CBAction) → POST /api/books-grants → reload (warnings said); End access → confirm → POST …/revoke; Who looked → GET …/log; To accept → the queue as the owner
 * CARD      04-network/ACC-176-AUDITOR-GRANT · 04-network/ACC-176B-ADVISER-REQUIREMENT
 *
 * The grant is a deliberate act: nothing is sent until the owner has read the consent, ticked yes and answered the confirm that says WHO, WHICH ROLE, UNTIL WHEN and what that role may do.
 * The server decides who may (the owner of the books only) and why not; a refusal is shown in its own words. Nothing is worked out here.
 *   CBBooksGrantMember.mount(host, { call, parents, ownStore, sheet, closeSheet, mountList }) → Promise<{ reload }>
 *   call(method, path, body, headers) is the page's (token, base) · parents() → [{ id, name }] the network parents this store may open its books to · ownStore → { id, name } this business, for the owner's queue
 *
 * REUSE (named in the PR): CBList (via mountList) · CBAction.run (confirm, busy, outcome) · the page's sheet · CBBooksGrantApi (the endpoints) · CBBooksActionsView (the owner's queue) · CBBooksActing (the owner's store)
 */
(function (root) {
  'use strict';
  var panel = { host: null, o: {}, firms: [], node: null, given: [], parents: [], looks: [], view: 'given', why: null, notice: [], posted: [], seeThem: false };
  var ROLE = { auditor: 'Auditor: reads only', adviser: 'Accountant: acts for you' };
  var ROLE_NAME = { adviser: 'Accountant', auditor: 'Auditor' };
  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function $(id) {
    return root.document.getElementById(id);
  }
  /** what the outside-firms module (books-grant-firms.js) needs of this screen: its state and its helpers */
  function firmsCtx() {
    return { panel: panel, escapeHtml: esc, words: words, $: $, reload: reload, paint: paint };
  }
  function api(key, o) {
    return root.CBBooksGrantApi.run(panel.o.call, key, o);
  }
  /** who this member may give access to: the page's active network memberships plus the businesses the server named (governance, commercial or agency edge), once each */
  function allParents() {
    return root.CBBooksGrantWho.merge(panel.o.parents(), panel.parents);
  }
  function nameOf(entity) {
    var found = allParents().filter(function (item) {
      return String(item.id) === String(entity);
    })[0];
    var named = (panel.given || []).filter(function (g) { return String(g.grantee_entity) === String(entity) && g.grantee_name; })[0]; /* the name the server keeps with the grant */
    return found ? found.name : named ? named.grantee_name : words('Your firm');
  }
  var DATES = root.CBBooksGrantWords; /* the screen's days and the lines of a firm's ask, said in one place (loaded before this file) */
  function whatWords(pattern) {
    return root.CBBooksGrantWords.route(pattern);
  }
  var POSTING = { adviser_posts: 'Your accountant posts for you', owner_approves: 'You approve each post' };
  function isOpen(grant) {
    return grant.state === 'live' || grant.state === 'edge_off';
  }
  /** a firm with one open grant acts on it at once; with two (adviser and auditor) the owner says which, each grant keeping its own date and end */
  function pickOpen(group, label, run) {
    if (group.open.length === 1) run(group.open[0]);
    else root.CBBooksGrantWords.choose(panel.o.sheet, panel.o.closeSheet, group, label, run, function (p) { return words(ROLE_NAME[p] || ROLE_NAME.auditor); });
  }

  /* ── the reads ── */
  /** read the list or the log, whichever view is on; a refusal becomes the sentence shown above the list */
  function readView() {
    panel.notice = [];
    panel.seeThem = false;
    if (panel.view === 'accept' || panel.view === 'asks') return Promise.resolve(); /* the queue and the requests read themselves, as the owner */
    return mayRead().then(function () {
      var cant = CBMay.of('POST /api/books-grants');
      if (!cant.ok) { /* REQ-ACTION-GRANT (C-12): a seat that may not give access is told so; the owner's list is not read for it, so the empty-list sentence is never said for a seat that cannot see them */
        panel.why = cant.why; panel.given = []; panel.parents = []; panel.looks = []; panel.view = 'given';
        return null;
      }
      return readList();
    });
  }
  /** what this seat may do on this screen, from the server (CBMay): read once, kept for the session */
  function mayRead() {
    return CBMay.load('access', function () { return api('readMay', { query: { screen: 'access' } }); });
  }
  /** the list or the log of the owner, whichever view is on */
  function readList() {
    var read = panel.view === 'looks' ? api('grantsLog', { query: { limit: root.CBBooksGrantVisits.ASKED } }) : api('grantsList');
    return read.then(
      function (answer) {
        panel.why = null;
        if (panel.view === 'looks') root.CBBooksGrantVisits.keep(panel, answer);
        else { panel.given = (answer && answer.given) || []; panel.parents = (answer && answer.parents) || []; }
        return root.CBBooksGrantFirms.asking(firmsCtx()).then(weekly);
      },
      function (failure) {
        panel.why = failure.status === 403 || failure.status === 503 ? failure.message : null; panel.whyCode = failure.code || ''; /* the refusal's code is painted on its line (data-cb-error-code) */
        if (!panel.why) throw failure;
        panel.given = []; panel.parents = []; panel.looks = []; /* a refused read leaves no list behind: the empty state below says it was refused, never "nobody" (UX-218) */
      }
    );
  }
  /** what the adviser posted for the owner in the last 7 days: the same queue, filtered (accepted, delegated, since): a line to read, never a list to clear */
  function weekly() {
    if (panel.view !== 'given' || !(panel.given || []).some(function (g) { return g.preset === 'adviser'; })) return Promise.resolve();
    var since = DATES.dayValue(new Date(Date.now() - 7 * 864e5));
    return api('actionsList', { query: { state: 'accepted', delegated: 'true', since: since, limit: 100 } }).then(function (answer) {
      panel.posted = (answer && answer.actions) || [];
      if ((answer && answer.total) || panel.posted.length) { panel.notice = [root.CBBooksGrantWords.weekly(panel.posted, answer && answer.total, words)]; panel.seeThem = true; }
    }, function (failure) { panel.notice = [cbRefusalSaid(failure, words('Could not be read'))]; /* a failed read is said, with its code, never a quiet week */ });
  }
  /* ── the screen ── */
  /** the two view buttons, the one in use marked pressed */
  function segButtons() {
    return [
      ['given', words('Access I gave'), 'NET004-B01'],
      CBMay.of('GET /api/books-grants/log').show ? ['looks', words('Who looked'), 'NET004-B02'] : null,
      ['accept', words('Work to approve'), 'NET004-B10'],
      ['asks', words('Requests'), 'NET004-B19']
    ]
      .filter(Boolean)
      .map(function (item) {
        return (
          '<button data-cbsid="' + item[2] + '" type="button" id="bg_seg_' + item[0] + '" class="act' + (panel.view === item[0] ? '' : ' quiet') + '" data-view="' + item[0] +
          '" data-testid="bg-seg-' + item[0] + '" aria-pressed="' + (panel.view === item[0]) + '">' + esc(item[1]) + '</button>'
        );
      })
      .join('');
  }
  /** the screen: the two views, Give access, the server's sentence if the list was refused, and the list */
  function paint() {
    panel.host.innerHTML =
      backButton() + '<div class="nw-acts" data-testid="bg-head"><div class="bg-seg" role="group" aria-label="' + esc(words('Who can see my books')) + '">' + segButtons() + '</div>' +
      CBMay.button('POST /api/books-grants', '<button data-cbsid="NET004-B03" type="button" class="act quiet" id="bg_give" data-testid="bg-give">' + esc(words('Give access')) + '</button>', false) +
      CBMay.button('POST /api/books-grants', '<button data-cbsid="NET004-B18" type="button" class="act quiet" id="bg_invite" data-testid="bg-invite">' + esc(words('Invite a firm')) + '</button>', false) + '</div>' +
      (panel.view === 'given' ? root.CBBooksGrantFirms.html(firmsCtx()) : '') +
      '<div class="sub" data-testid="bg-note">' + esc(words('You choose who, in which role, and until when. Every look and every step is recorded.')) + '</div>' +
      noticeHtml() +
      (panel.why ? '<div class="nw-why" id="bg_why" role="status"' + (panel.whyCode ? ' data-cb-error-code="' + esc(panel.whyCode) + '"' : '') + ' data-testid="bg-why">' + esc(panel.why) + '</div>' : '') +
      '<div class="nw-list" id="bg_list" data-testid="bg-list"></div>';
    Array.prototype.forEach.call(panel.host.querySelectorAll('[data-view]'), function (button) {
      button.onclick = function () {
        panel.view = button.getAttribute('data-view');
        reload();
      };
    });
    if ($('bg_back')) $('bg_back').onclick = panel.o.onBack;
    greyGive();
    if (panel.why && $('bg_invite')) $('bg_invite').setAttribute('disabled', '');
    if ($('bg_give')) $('bg_give').onclick = openGive;
    if ($('bg_invite')) $('bg_invite').onclick = function () { root.CBBooksGrantFirms.invite(firmsCtx()); };
    Array.prototype.forEach.call(panel.host.querySelectorAll('[data-firm]'), function (button) { button.onclick = function () { root.CBBooksGrantFirms.answer(firmsCtx(), button); }; });
    Array.prototype.forEach.call(panel.host.querySelectorAll('[data-give]'), function (button) { button.onclick = function () { openAsked(panel.firms[Number(button.getAttribute('data-give'))].ask); }; });
    if ($('bg_seethem')) $('bg_seethem').onclick = function () { panel.view = 'posted'; panel.seeThem = false; reload(); };
    ({ looks: paintLooks, given: paintGiven, accept: paintAccept, posted: paintPosted, asks: paintAsks })[panel.view]($('bg_list'));
  }
  /** what the server said beside its answer (a warning on a new grant, the actions a revoke withdrew), kept until the next read */
  function noticeHtml() {
    return panel.notice.length ? '<div class="nw-why" id="bg_notice" role="status" data-testid="bg-notice">' + panel.notice.map(esc).join(' ') + (panel.seeThem ? ' <button data-cbsid="NET004-B13" type="button" class="act quiet" id="bg_seethem" data-testid="bg-seethem">' + esc(words('See them')) + '</button>' : '') + '</div>' : '';
  }
  /** the owner's queue: the owner works in his own books, so no header and his own entity as the store */
  function paintAccept(host) {
    root.CBBooksActing.enter(panel.o.ownStore, 'owner');
    root.CBBooksActionsView.mount(host, { call: panel.o.call, mode: 'owner', mountList: panel.o.mountList, sheet: panel.o.sheet, closeSheet: panel.o.closeSheet });
  }
  /** the requests to connect, as the owner: the asks card owns its own reads and answers */
  function paintAsks(host) {
    root.CBBooksGrantAsks.mount(host, { call: panel.o.call, sheet: panel.o.sheet, closeSheet: panel.o.closeSheet, mountList: panel.o.mountList, afterAccept: giveTo, giveAsked: openAsked });
  }
  /** what the firm posted for the owner this week: the delegated list, the same answer the weekly line read */
  function paintPosted() {
    root.CBBooksGrantWords.posted(panel.o.mountList, panel.posted, DATES.whenWords, words);
  }
  /** a way back to My network, when the page gives one */
  function backButton() {
    return panel.o.onBack ? '<div class="nw-acts"><button data-cbsid="NET004-B09" type="button" class="act quiet" id="bg_back" data-testid="bg-back">← ' + esc(words('Back to My network')) + '</button></div>' : '';
  }
  /** Give access is always shown; when the server refused the list (not the owner) it is greyed WITH that sentence */
  function greyGive() {
    var button = $('bg_give');
    if (!panel.why || !button) return;
    button.setAttribute('disabled', '');
    button.setAttribute('aria-disabled', 'true');
    button.title = panel.why;
  }
  /** one list column: how a row paints and sorts */
  function col(key, label, prio, w, text, sortValue) {
    return { key: key, label: label, prio: prio, w: w, cell: text, value: sortValue || text };
  }
  /** the access this business gave, one row each, with Change date and End access */
  function paintGiven(host) {
    panel.o.mountList(host, {
      key: 'books-grants-given',
      rows: function () {
        return root.CBBooksGrantWords.groupGiven(panel.given);
      },
      id: function (g) {
        return g.grant_id;
      },
      rowTid: function (g) {
        return 'bg-grant-' + g.grant_id;
      },
      defaultCols: 'top3', columns: [
        col('who', words('Who'), 1, 200, function (g) { return nameOf(g.grantee_entity); }),
        col('role', words('Role'), 2, 170, function (g) { return g.presets.length > 1 ? g.presets.map(function (p) { return words(ROLE_NAME[p]); }).join(' + ') : words(ROLE[g.preset] || ROLE.auditor); }),
        col('purpose', words('Why'), 2, 260, function (g) { return g.purpose || '—'; }),
        col('until', words('Until'), 2, 130, function (g) { return DATES.dayWords(g.expires_at); }, function (g) { return g.expires_at || ''; }),
        col('posting', words('Who posts'), 3, 150, function (g) { return g.preset === 'adviser' ? words(POSTING[g.posting] || 'Not chosen: you approve') : '—'; }),
        col('costs', words('Costs'), 4, 110, function (g) { return g.can_see_costs ? words('Seen') : words('Hidden'); }),
        col('state', words('State'), 1, 170, function (g) { return root.CBBooksGrantApi.stateWords(g.state); })
      ],
      actions: [
        { id: 'change', tid: 'bg-change', label: words('Change date'), when: function (g) { return isOpen(g) && CBMay.of('PATCH /api/books-grants/:id').ok; }, run: function (g) { pickOpen(g, 'Change date', openChange); } },
        { id: 'end', tid: 'bg-end', label: words('End access'), when: function (g) { return isOpen(g) && CBMay.of('POST /api/books-grants/:id/revoke').ok; }, run: function (g) { pickOpen(g, 'End access', askEnd); } }
      ],
      next: function (g) { return root.CBBooksGrantEdit.detail(g, { who: nameOf(g.grantee_entity), role: g.presets.length > 1 ? g.presets.map(function (p) { return words(ROLE_NAME[p]); }).join(' + ') : words(ROLE[g.preset] || ROLE.auditor), until: DATES.dayWords(g.expires_at), posting: g.preset === 'adviser' ? words(POSTING[g.posting] || 'Not chosen: you approve') : '' }); },
      search: function (g) {
        return [nameOf(g.grantee_entity), g.purpose].join(' ');
      },
      empty: panel.why
        ? { title: words('Only the owner sees this'), body: panel.why }
        : { title: words('Nobody can see your books yet'), body: words('Connect your bookkeeper or auditor, then give access.') }
    });
  }
  /** who looked at these books: one row per visit, newest first (the pages in the row's detail) */
  function paintLooks(host) {
    panel.o.mountList(host, root.CBBooksGrantVisits.config({ nameOf: nameOf, route: whatWords, when: DATES.whenWords, col: col, why: panel.why }, panel.looks));
    root.CBBooksGrantVisits.paintCut(host, panel.looksCut);
  }
  /* ── Give access: the consent, then a confirm that names the reach ── */
  /** the Give access form: role, who posts (adviser only: right under the role, above the long consent words, so it is never below the fold), who, why, until, costs, the consent words and the yes */
  function giveForm(parents, picked, asked) {
    return (
      '<h2 style="padding-right:48px">' + esc(asked ? DATES.askedTitle(asked) : words('Give access to your books')) + '</h2><div class="bg-form" data-testid="bg-form">' + (asked ? DATES.askedLines(asked) + '<details class="bg-fields" data-testid="bg-details"><summary>' + esc(words('Change')) + '</summary>' : '') +
      '<label class="sub" for="bg_preset">' + esc(words('Role')) + '</label><select data-cbsid="NET004-S02" id="bg_preset" class="inp" data-testid="bg-preset">' +
      Object.keys(ROLE).map(function (k) { return '<option value="' + k + '">' + esc(words(ROLE[k])) + '</option>'; }).join('') + '</select>' +
      '<div id="bg_posting" class="bg-consent" role="group" hidden data-testid="bg-posting"></div>' +
      '<label class="sub" for="bg_who_q">' + esc(words('Who')) + '</label>' + root.CBBooksGrantWho.searchBox() + '<select data-cbsid="NET004-S01" id="bg_who" class="inp" data-testid="bg-who">' +
      root.CBBooksGrantWho.options(parents, '', picked) + '</select>' +
      '<label class="sub" for="bg_purpose">' + esc(words('Why (optional)')) + '</label><input data-cbsid="NET004-I01" id="bg_purpose" class="inp" maxlength="300" data-testid="bg-purpose" autocomplete="off" placeholder="' + esc(words('For example: year-end audit')) + '">' +
      '<label class="sub" for="bg_until">' + esc(words('Until')) + '</label><input data-cbsid="NET004-I02" id="bg_until" class="inp" type="date" value="' + DATES.inAYear() + '" data-testid="bg-until">' +
      '<label class="bg-tick"><input data-cbsid="NET004-I03" id="bg_costs" type="checkbox" checked data-testid="bg-costs"> ' + esc(words('They can see my costs and margins')) + '</label>' + (asked ? '</details>' : '') +
      '<div id="bg_consent" class="bg-consent" role="status" data-testid="bg-consent"' + (asked ? ' style="max-height:40vh;overflow-y:auto"' : '') + '><span class="spin"></span></div>' +
      '<div class="bg-foot" data-testid="bg-foot"' + (asked ? '' : ' style="position:sticky;bottom:0;background:var(--card,#fff);padding-top:6px;border-top:1px solid var(--line,#DDD6C6)"') + '>' + /* W-20: the yes, the button and the refusal stay in view; on a firm's ask the words scroll in their own box and Yes is the yes */
      '<label class="bg-tick"' + (asked ? ' style="display:none"' : '') + '><input data-cbsid="NET004-I04" id="bg_yes" type="checkbox" data-testid="bg-yes"> ' + esc(words('I have read this, and I say yes')) + '</label>' +
      '<div class="nw-out" id="bg_out" data-testid="bg-out" role="status"></div>' +
      '<div class="nw-acts"><button data-cbsid="NET004-B04" type="button" class="act" id="bg_go" data-testid="bg-go" disabled aria-disabled="true" title="' + esc(words('Tick yes to go on.')) + '">' + esc(words(asked ? 'Yes' : 'Give access')) + '</button>' +
      '<button data-cbsid="NET004-B05" type="button" class="act quiet" id="bg_cancel" data-testid="bg-cancel">' + esc(words(asked ? 'Refuse' : 'Cancel')) + '</button></div></div></div>'
    );
  }
  /** the Give access page filled with what a firm asked: one yes connects and gives (POST with ask_id); the firm is the one that asked and the yes is not ticked */
  function openAsked(ask) {
    panel.o.sheet(giveForm([{ id: ask.grantee, handle: '', name: ask.name }], ask.grantee, ask));
    $('bg_who').innerHTML = '<option value="' + esc(ask.grantee) + '">' + esc(ask.name) + '</option>';
    if ($('bg_who_q')) $('bg_who_q').hidden = true;
    $('bg_preset').value = ask.access.preset;
    $('bg_until').value = DATES.dayValue(new Date(ask.access.expires_at));
    $('bg_costs').checked = ask.access.can_see_costs;
    wireGive(ask);
  }
  /** the form's controls; `ask` is the request this yes answers, if any */
  function wireGive(ask) {
    panel.asked = ask || null;
    $('bg_cancel').onclick = ask ? function () { root.CBBooksGrantAsks.refuseAsked(ask, { button: $('bg_cancel'), call: panel.o.call, onFail: sayInSheet, done: function () { panel.o.closeSheet(); reload(); } }); } : panel.o.closeSheet; /* No is the refusal the Requests list sends */
    $('bg_until').onchange = function () { var shown = panel.host.ownerDocument.querySelector('[data-testid="bg-asked-until"]'); if (shown) shown.textContent = DATES.dayWords($('bg_until').value); };
    $('bg_costs').onchange = $('bg_preset').onchange = readConsent;
    $('bg_yes').onchange = tickYes;
    $('bg_go').onclick = askGive;
    readConsent();
  }
  /** open the Give access sheet for the network parents this store may open its books to */
  function openGive(pickedHandle) {
    var parents = allParents();
    if (!parents.length) {
      noFirm();
      return;
    }
    var firm = parents.filter(function (p) { return pickedHandle && p.handle === pickedHandle; })[0]; panel.o.sheet(giveForm(parents, firm ? firm.id : ''));
    root.CBBooksGrantWho.wire(parents, readConsent);
    wireGive();
    $('bg_who').focus();
  }
  /** Accept and choose access: the firm is connected, now the Give access sheet opens at once on that firm; closed unfinished, the screen says it is connected with no access yet */
  function giveTo(firm) {
    panel.view = 'given'; return reload().then(function () { panel.notice = [words('Connected, no access yet.') + ' ' + firm.name]; paint(); openGive(firm.bridge_id); });
  }
  /** no firm is connected: say so, and the way to find one (the Requests view, its Ask to connect sheet open) */
  function noFirm() {
    panel.o.sheet('<h2>' + esc(words('Give access')) + '</h2><p data-testid="bg-noparent">' + esc(words('Connect your bookkeeper or auditor first.')) + '</p><div class="nw-acts"><button data-cbsid="NET004-B28" type="button" class="act" id="bg_findfirm" data-testid="bg-findfirm">' + esc(words('Find your firm')) + '</button></div>');
    $('bg_findfirm').onclick = function () {
      panel.o.closeSheet();
      panel.view = 'asks';
      reload().then(root.CBBooksGrantAsks.openAsk);
    };
  }
  /** Give access is held until yes is ticked */
  function tickYes() {
    var go = $('bg_go'); $('bg_out').textContent = ''; /* an earlier hint ("Say who posts, then tick yes") is stale once the form changes: sayInSheet says it AFTER this */
    var yes = $('bg_yes').checked;
    var picked = !!$('bg_who').value && ($('bg_preset').value !== 'adviser' || !!pickedPosting('bg_post'));
    go.disabled = !(yes && picked);
    go.setAttribute('aria-disabled', String(!(yes && picked)));
    go.title = !$('bg_who').value ? words('Pick a firm first.') : !picked ? words('Say who posts, then tick yes.') : yes ? '' : words('Tick yes to go on.');
  }
  /** read the consent words for the costs choice and clear the yes, so it is said again */
  function readConsent() {
    $('bg_yes').checked = false;
    tickYes();
    var tickedPosting = $('bg_preset').value === 'adviser' && (pickedPosting('bg_post') || (panel.asked && panel.asked.access.posting)); /* the words are those of the choice that is ticked */
    api('grantsConsent', { query: Object.assign({ can_see_costs: $('bg_costs').checked ? 'true' : 'false', preset: $('bg_preset').value }, tickedPosting ? { posting: tickedPosting } : {}) }).then(
      function (consent) {
        if (panel.asked) $('bg_yes').checked = true; /* the Yes button is the yes, and it opens only once the words are shown */
        $('bg_consent').innerHTML = consentHtml(consent);
        paintPosting(consent);
      },
      function (failure) {
        $('bg_consent').innerHTML = scrErr(failure, words('the words'), '', 'books-grant-api'); /* the register card: the server's sentence, its next step and data-cb-error-code */
      }
    );
  }
/** the owner's choice of who posts, drawn from the server's words, NOTHING pre-selected: the owner must pick one (the form is held until he does) */
  function postingHtml(choices, name, current) {
    return '<b>' + esc(words('Who posts?')) + '</b>' + choices.map(function (c) {
      return '<label class="bg-tick"><input id="' + esc(name) + '_' + esc(c.value) + '" data-cbsid="NET004-I06" type="radio" name="' + name + '" value="' + esc(c.value) + '" data-testid="bg-post-' + esc(c.value) + '"' + (current === c.value ? ' checked' : '') + '> ' + esc(c.words) + '</label>';
    }).join('');
  }
  /** show the choice for the adviser role only; picking one releases Give access */
  function paintPosting(consent) {
    var box = $('bg_posting');
    var choices = (consent && consent.posting_choices) || [];
    box.hidden = !choices.length;
    box.innerHTML = choices.length ? postingHtml(choices, 'bg_post', pickedPosting('bg_post') || (panel.asked && panel.asked.access.posting)) : ''; /* a costs tick re-reads the words: the pick already made stays */
    Array.prototype.forEach.call(box.querySelectorAll('input'), function (radio) { radio.onchange = readConsent; });
    tickYes();
  }
  /** the posting value picked on this form (null: none yet) */
  function pickedPosting(name) {
    var found = panel.host.ownerDocument.querySelector('input[name="' + name + '"]:checked');
    return found ? found.value : null;
  }
  /** one line of the consent: its label and the server's list, left out when the role has none (an auditor has no "can do") */
  function consentLine(label, list) {
    return list && list.length ? '<div>' + esc(words(label)) + ': ' + esc(list.join(', ')) + '.</div>' : '';
  }
  /** the consent in the server's own words, for the role chosen */
  function consentHtml(consent) {
    return '<b>' + esc(consent.headline) + '</b>' + consentLine('They can read', consent.can_read) + consentLine('They can do', consent.can_do) + consentLine('They cannot', consent.cannot) + '<div>' + esc(consent.costs) + '</div><div>' + esc(consent.rights) + '</div>';
  }
  /** what the form sends: the role, the parent, the purpose, the end day, costs, and the yes */
  function giveBody() {
    return {
      preset: $('bg_preset').value,
      ask_id: panel.asked ? panel.asked.edge_id : undefined,
      grantee: $('bg_who').value,
      purpose: $('bg_purpose').value.trim() || undefined,
      expires_at: $('bg_until').value || undefined,
      can_see_costs: $('bg_costs').checked,
      posting: $('bg_preset').value === 'adviser' ? pickedPosting('bg_post') || undefined : undefined,
      consent: $('bg_yes').checked
    };
  }
  /** the server's warnings on a new grant, each in the server's words */
  function warningsOf(answer) {
    return ((answer && answer.warnings) || []).map(function (w) { return w.words; });
  }
  /** say a refusal where the person is looking: in the open sheet, in view, and the button back to what the yes allows */
  function sayInSheet(said) {
    var out = $('bg_out');
    tickYes();
    out.textContent = said;
    out.setAttribute('data-tone', 'error');
    if (out.scrollIntoView) out.scrollIntoView({ block: 'nearest' });
  }
  /** send the grant once the owner confirms who, which role, until when and what that role may do */
  function askGive() {
    var parentBox = $('bg_who');
    var until = $('bg_until').value;
    var body = giveBody();
    var adviser = body.preset === 'adviser';
    if (!body.grantee) return sayInSheet(words('Pick a firm first.')); /* NET-105: the search can leave no firm shown */
    if (!body.consent || (adviser && !body.posting)) return sayInSheet(words(body.consent ? 'Say who posts, then tick yes.' : 'Tick yes to go on.')); /* W-20: never a confirm without the yes (CBAction puts a button back to enabled after any run) */
    root.CBAction.run(
      $('bg_go'),
      function () {
        return api('grantsGive', { body: body });
      },
      {
        key: 'bg-give',
        confirm: {
          title: words(adviser ? 'Let this firm act in your books?' : 'Give read-only access?'),
          body: root.CBBooksGrantEdit.giveQuestion(parentBox.options[parentBox.selectedIndex].text, adviser, until, body.posting, DATES.dayWords),
          yes: words('Give access')
        },
        failed: words("Couldn't give access"),
        out: 'bg_out',
        onFail: sayInSheet, /* W-20: a refusal stays in the open sheet, in view, with the server's sentence */
        outcome: function (answer) {
          panel.o.closeSheet(); if (root.CBBell && root.CBBell.refreshAll) root.CBBell.refreshAll(); /* the answered request leaves the bell */
          panel.view = 'given';
          reload().then(function () {
            panel.notice = warningsOf(answer);
            paint();
          });
        }
      }
    );
  }
  /* ── Change the end date · End access ── */
  /** the sheet that changes the end date of one open access */
  function openChange(grant) {
    panel.o.sheet(
      '<h2>' + esc(words('Change the end date')) + '</h2><div class="bg-form" data-testid="bg-change-form"><div class="sub">' + esc(nameOf(grant.grantee_entity)) + ' · ' + esc(words(ROLE_NAME[grant.preset] || ROLE_NAME.auditor)) + '</div>' + /* the change is to THIS role's grant */
        '<label class="sub" for="bg_until2">' + esc(words('Until')) + '</label><input data-cbsid="NET004-I05" id="bg_until2" class="inp" type="date" value="' + esc(DATES.dayValue(new Date(grant.expires_at))) + '" data-testid="bg-until2">' +
        root.CBBooksGrantEdit.costsBox(grant) +
        (grant.preset === 'adviser' ? '<div class="bg-consent" role="group" data-testid="bg-post2">' + postingHtml([{ value: 'adviser_posts', words: words(POSTING.adviser_posts) }, { value: 'owner_approves', words: words(POSTING.owner_approves) }], 'bg_post2', grant.posting) + '</div>' : '') +
        '<div class="nw-out" id="bg_out2" data-testid="bg-out2" role="status"></div>' +
        '<div class="nw-acts"><button data-cbsid="NET004-B06" type="button" class="act" id="bg_save" data-testid="bg-save">' + esc(words('Save')) + '</button>' +
        '<button data-cbsid="NET004-B07" type="button" class="act quiet" id="bg_cancel2" data-testid="bg-cancel2">' + esc(words('Cancel')) + '</button></div></div>'
    );
    $('bg_cancel2').onclick = panel.o.closeSheet;
    /** Save sends what moved once; a rise in costs is read back in the server's words and confirmed first */
    $('bg_save').onclick = function () {
      var ids = { until: $('bg_until2').value, posting: pickedPosting('bg_post2'), costs: $('bg_costs2').checked };
      var switching = ids.posting === 'adviser_posts' && grant.posting !== 'adviser_posts'; /* switching to "your adviser posts" removes your approval: the same question as giving it */
      if (!root.CBBooksGrantEdit.rising(grant, ids.costs)) return saveChange(grant, ids, switching ? root.CBBooksGrantEdit.giveQuestion(nameOf(grant.grantee_entity), true, ids.until, 'adviser_posts', DATES.dayWords) : '');
      api('grantsConsent', { query: { can_see_costs: 'true', preset: grant.preset, posting: ids.posting || 'adviser_posts' } }).then(
        function (consent) { saveChange(grant, ids, (switching ? root.CBBooksGrantEdit.giveQuestion(nameOf(grant.grantee_entity), true, ids.until, 'adviser_posts', DATES.dayWords) : '') + root.CBBooksGrantEdit.riseWords(consent, nameOf(grant.grantee_entity))); },
        function (failure) { $('bg_out2').innerHTML = scrErr(failure, words('the words'), '', 'books-grant-api'); }
      );
    };
  }
  /** one PATCH of the grant, after the confirm (when there is one to say) */
  function saveChange(grant, ids, confirmBody) {
    root.CBAction.run(
      $('bg_save'),
      function () {
        return api('grantsChange', { params: { id: grant.grant_id }, body: root.CBBooksGrantEdit.body(grant, ids) }).catch(function (failure) { throw root.CBBooksGrantEdit.wording(failure); });
      },
      {
        key: 'bg-change-' + grant.grant_id,
        confirm: confirmBody ? { title: words('Save this change?'), body: confirmBody, yes: words('Save') } : undefined,
        failed: words("Couldn't save the change"),
        out: 'bg_out2',
        onFail: function (said, failure) { var out = $('bg_out2'); out.textContent = root.CBBooksGrantEdit.failSaid(said, failure); out.setAttribute('data-tone', 'error'); },
        outcome: function () {
          panel.o.closeSheet();
          reload();
        }
      }
    );
  }
  /** what ending an access did to the actions still waiting under it (the server counts them) */
  function withdrawnWords(ended) {
    var n = (ended && ended.actions_withdrawn) || 0;
    return n ? [n + ' ' + words(n === 1 ? 'waiting action was withdrawn. Nothing was posted.' : 'waiting actions were withdrawn. Nothing was posted.')] : [];
  }
  /** end an access now, after a confirm that names who */
  function askEnd(grant) {
    root.CBAction.run(
      null,
      function () {
        return api('grantsRevoke', { params: { id: grant.grant_id }, body: {} });
      },
      {
        key: 'bg-end-' + grant.grant_id,
        confirm: {
          title: words('End this access now?'),
          body: '<b>' + esc(nameOf(grant.grantee_entity)) + '</b> ' + esc(words('will not be able to open your books again unless you give access again.')),
          yes: words('End access'),
          danger: true
        },
        failed: words("Couldn't end the access"),
        done: words('Access ended.'),
        outcome: function (ended) {
          reload().then(function () {
            panel.notice = withdrawnWords(ended);
            paint();
          });
        }
      }
    );
  }
  /** the list could not be read: say so and offer Try again */
  function paintFail(failure) {
    panel.host.innerHTML =
      scrErr(failure, words('who can see your books')) + /* the ONE failure card, with the api's code */
      '<button data-cbsid="NET004-B08" type="button" class="act" id="bg_retry" data-testid="bg-retry">' + esc(words('Try again')) + '</button>';
    $('bg_retry').onclick = reload;
  }
  /** read the current view from the server and paint it */
  function reload() {
    return readView().then(paint).catch(function (failure) { paintFail(failure); });
  }
  /** start the screen in the host the page gives */
  function mount(host, o) {
    panel.host = host;
    panel.o = o || {};
    panel.view = o && o.view === 'add' ? 'asks' : (o && o.view) || 'given'; /* 'add': the firm's Add a client door opens the finder at once */
    return reload().then(function (done) { if (o && o.view === 'add') root.CBBooksGrantAsks.openAsk('firm'); return done; }).then(function () {
      return { reload: reload };
    });
  }
  /** the role of one grant in the words the list says it (Accountant: acts for you · Auditor: reads only): ONE spelling, read by Delegate work too */
  function roleWords(preset) {
    return words(ROLE[preset] || ROLE.auditor);
  }
  root.CBBooksGrantMember = { mount: mount, roleWords: roleWords, giveTo: giveTo };
})(typeof window !== 'undefined' ? window : globalThis);
