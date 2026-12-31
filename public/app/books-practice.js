/**
 * books-practice.js — THE FIRM'S FIRST SCREEN (l16/firm-dash): a Practice band of counts across ALL clients and the client list under it: the Network page's views "Client work" and "Returns due" (Home is the same for everyone, requirement 23).
 *
 * OWNS      one section on Home for a login that holds live received books grants: the band (each count a filter), the rule in words, the client list (CBList), the "Open books" per row; and the flag that hides the shop cards on a firm Home.
 * CALLED BY public/app.html (script tag, after books-grant-api.js and list-ctl.js) · public/app/shell.js (CBPractice.hidesShopCards)
 * FLOW      every second: a token not yet read → GET /api/books-grants/practice (one read for every client) → answer → draw the section before the areas; a login that may not read it (403) or holds no client draws nothing.
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 *
 * Decides nothing and computes nothing: every count, status, reason and date is the server's (lib/books-practice.js); the band's counts equal the filters under them because the server counts them from the same rows.
 */
(function (root) {
  'use strict';
  var practiceKit = (root.CBPracticeKit = root.CBPracticeKit || {});
  practiceKit.translate = translate; practiceKit.waitingHTML = practiceKit.waitingHTML || function () { return ''; }; practiceKit.paintWaiting = practiceKit.paintWaiting || function () {}; /* W-22: the Home strip file fills these */
  var escapeHtml = (practiceKit.escapeHtml = function (s) { return esc(s); }); /* the one esc (helpers.js) */
  practiceKit.money = minorText;
  practiceKit.dayWords = dayWords;
  practiceKit.practiceState = { token: null, data: null, drawn: false, filter: null, list: null, band: null, fl: null, flOff: false, flReady: false, flTotal: 0 };
  /* l16 n12: what a firm with no trade of its own KEEPS of the shop's Home, by id: its own Setup (the business, account, plan, policy, privacy, standards, connectors). Everything else is shop: every other card, so
     every area that would hold only those cards (the left rail), and the two shop panels named by id here: 'sides' (We lean on / Leans on us) and 'rail' (Your work). ONE list, ONE test (hidesShopCards). */
  var FIRM_KEEPS = { shop: 1, account: 1, plan: 1, governance: 1, privacy: 1, standards: 1, connectors: 1, employees: 1 }, FIRM_SETUP = { employees: 1 }; /* employees (W5, walk 19 Nov): a practice reaches People from its own Setup; FIRM_SETUP: kept cards a firm files under Setup (Running it is hidden for a firm) */
  var PRACTICE_ENDPOINT = { practice: practiceKit.listEndpoint }; /* app/books-practice-early.js holds the address: it asks first */
  function translate(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function base() {
    return root.CBApiBase ? root.CBApiBase.get() : root.CB_API || ''; /* app/api-base.js: the one reader */
  }
  function token() {
    try {
      return (JSON.parse(root.localStorage.getItem('cb_sess') || 'null') || {}).token || null;
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('practice:token', failure);
      return null;
    }
  }
  /* PRAC150: the list is the server's whole answer (no page words = every client). Should the server ever answer a page (has_more), the rest is read here, page by page at the contract's own maximum,
     so the list, the tiles' rows and the count never stop at the first page. The next page is asked at the size the server answered (page n+1 of the same limit): a page number only means something at one page size. The count and the tiles are the server's (total, band), never counted from rows. */
  var earlyReads = practiceKit.earlyReads(read, token), askEarly = earlyReads.ask, firstRead = earlyReads.first; /* app/books-practice-early.js */
  function readAll(bearer) {
    return firstRead(bearer).then(function (answer) { return restOf(answer, Number(answer && answer.page) + 1, Number(answer && answer.limit), bearer); });
  }
  function restOf(answer, page, limit, bearer) {
    return root.CBBooksGrantApi.restOfClients(answer, page, limit, function (query) { return read(undefined, query, bearer); });
  }
  function read(left, query, bearer) {
    left = left === undefined ? 3 : left; bearer = bearer || token(); /* the token the read was asked for: a slow answer is never sent on under another login's token */
    var url = base() + PRACTICE_ENDPOINT.practice.p + (root.CBPracticeBank ? root.CBPracticeBank.words(query) : query || '');
    return (practiceKit.sentFor(url, bearer) || root.fetch(url, { method: PRACTICE_ENDPOINT.practice.m, headers: { Authorization: 'Bearer ' + bearer } })).then(function (r) {
      if (r.status === 503 && left > 0) {
        return new Promise(function (go) { root.setTimeout(go, Math.min(10, Number(r.headers.get('Retry-After')) || 2) * 1000); }).then(function () { return read(left - 1, query, bearer); });
      }
      if (r.ok) return r.json(); /* l16 W5: rate-limited or failing is NOT "no practice" (the caller must not decide "a shop" from it); a firm's refusal (403, 409, 503 with its code) is said, not an empty section; any other login that may not read the practice, or a server without it: nothing is drawn (laneRefusalShown) */
      return r.status === 429 || r.status >= 500 || hintRaw() === '1' ? practiceKit.refusalOf(r).then(function (error) { return { failed: true, status: r.status, error: error }; }) : null;
    });
  }
  /* W2/W3 (private bookmarks, cap-flag.js): the firm's OWN bookmarks and notes. The call carries the token and NOTHING else: never X-Books-For, so a flag is kept in the firm's organisation, never a client's. */
  function flagCall(method, path, body) {
    return root.fetch(base() + path, { method: method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.json().catch(function (failure) { if (root.cbQuiet) root.cbQuiet('practice:flag-json', failure); return {}; }).then(function (j) {
        if (!r.ok) throw root.cbRefusalError ? root.cbRefusalError(r, j) : new Error(j.message || 'API ' + r.status);
        return j;
      });
    });
  }
  function withFlag(then) {
    if (root.CBFlag) return then();
    var tag = root.document.createElement('script');
    tag.src = '/app/cap-flag.js';
    tag.onload = then;
    root.document.head.appendChild(tag);
  }
  function flagsOn() {
    return !!practiceKit.practiceState.fl && practiceKit.practiceState.flReady && !practiceKit.practiceState.flOff;
  }
  /** the Home count: every open bookmark and note of this firm that this person may read; a press opens the work list */
  function flagButton() {
    return flagsOn() && practiceKit.practiceState.flTotal > 0 ? '<button type="button" class="bp-bandtab" data-cbsid="CMP067-B08" data-bp-flags="1" data-testid="practice-flags">' + escapeHtml(translate('Bookmarks and notes')) + ' · ' + escapeHtml(practiceKit.practiceState.flTotal) + '</button>' : '';
  }
  function clientName(id) {
    var row = ((practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || []).filter(function (r) { return String(r.entity_id) === String(id); })[0];
    return row ? row.name : '';
  }
  function openFlagList(opener) {
    root.CBFlag.workList({ call: flagCall, nameOf: clientName, opener: opener, onOpen: function (f) {
      var A = root.CBBooksActing, to = A && A.clientAddress ? A.clientAddress({ id: f.subject_entity }, f.subject_kind === 'posting' ? '&view=daybook' : '') : '';
      root.location.href = to || '/network.html?open=' + encodeURIComponent(f.subject_entity);
    } });
  }
  function wireFlagButton(scope) {
    var b = scope.querySelector('[data-bp-flags]');
    if (b) b.onclick = function () { openFlagList(b); };
  }
  /** the flags answered (or the server does not offer them): the count and the Saved column and filter appear; the list is given its new columns, never rebuilt */
  function flagsPaint() {
    var slot = root.document.querySelector('[data-bp-flagslot]');
    if (slot) { slot.innerHTML = flagButton(); wireFlagButton(slot); }
    if (practiceKit.practiceState.list && practiceKit.practiceState.list.refresh) practiceKit.practiceState.list.refresh({ columns: columns(), filters: filters(), defaultCols: colsOf((practiceKit.bandShown(practiceKit.practiceState.data) || {}).key || 'pipeline') });
  }
  function flagsStart() {
    if (practiceKit.practiceState.flStarted === practiceKit.practiceState.token) return;
    practiceKit.practiceState.flStarted = practiceKit.practiceState.token;
    withFlag(function () {
      practiceKit.practiceState.fl = root.CBFlag.use({ call: flagCall, kind: 'client' });
      practiceKit.practiceState.fl.onChange(function () {
        root.CBFlag.counts(flagCall).then(function (a) { practiceKit.practiceState.flTotal = (a && a.open) || 0; flagsPaint(); }, function (failure) { if (root.cbQuiet) root.cbQuiet('practice:flag-counts', failure); });
      });
      root.CBFlag.listAll(flagCall).then(function (a) { practiceKit.practiceState.fl.ingest(a.flags); practiceKit.practiceState.flTotal = a.total; practiceKit.practiceState.flReady = true; flagsPaint(); }, function (failure) {
        practiceKit.practiceState.flOff = root.CBFlag.gone(failure); /* not switched on, or not for this person: no chip, no count; any other failure says nothing rather than "none" */
        practiceKit.practiceState.flReady = true;
        flagsPaint();
      });
    });
  }
  /** a firm: it holds clients by live grants and has no trade of its own: the DATA says so (the server's own_trade), never a trade switch */
  function isFirm() {
    return !!(practiceKit.practiceState.data && practiceKit.practiceState.data.clients && ((practiceKit.practiceState.data.clients.length && practiceKit.practiceState.data.own_trade === false) || practiceKit.practiceState.data.practice_empty === true));
  }
  function hidesShopCards(id) {
    return isFirm() && !FIRM_KEEPS[id];
  }
  /* minor units in, the one formatter (helpers.js fmtMoney) out; a missing figure is a dash */
  function minorText(minor, currency) {
    return minor == null ? '—' : fmtMoney({ amount_minor: minor, currency: currency }, currency);
  }
  /** XC-1119: the row's own currency code beside its money (a symbol alone can be AUD or USD); nothing when the row names none */
  function currencyTag(r) {
    return r.currency ? ' <span class="sub" data-testid="practice-currency-' + escapeHtml(r.entity_id) + '">' + escapeHtml(r.currency) + '</span>' : '';
  }
  function dayWords(value) {
    return value ? (typeof root.shopDay === 'function' ? root.shopDay(value) : String(value).slice(0, 10)) : '—';
  }
  var ROLE = { adviser: 'Accountant', auditor: 'Auditor' };
  /** l16 R4-2b: the client this person worked on last (set when a client's books are entered, books-acting.js): its row is marked, in view and focused when the list comes back */
  function lastClient() {
    try { return root.sessionStorage.getItem('cb_last_client') || ''; } catch (failure) { if (root.cbQuiet) root.cbQuiet('practice:last', failure); return ''; }
  }
  function isLast(r) {
    var last = lastClient();
    return !!last && String(r.entity_id) === last;
  }
  /* REP-73 B2: the columns follow the open band, so a tile counts something its rows show: Year end shows the stage and the year's figures; On us today shows the bank, the queries, the entries to check and the months to lock (the four tiles); Advice shows the figures its rules read. The page knows which columns a band opens with; the server decides which band exists and what each tile counts. */
  var BAND_COLS = {
    pipeline: ['name', 'yend', 'checked', 'queries', 'bas'], /* Status is the group heading (Needs help · Watch · Doing well), not a word on every row */
    on_us: ['name', 'status', 'bank', 'queries', 'changed', 'tocheck', 'unlocked'],
    advisory: ['name', 'status', 'sales', 'margin', 'cash', 'profit']
  };
  function columns() {
    var num = function (key, label, w, cell, value, extra) {
      return Object.assign({ key: key, label: translate(label), prio: 2, w: w, sort: key, html: true, cell: function (r) { var html = cell(r); return html === '—' ? '' : html; /* Athi 21 Nov: no cell says "no data" twenty times; the sheet's labelled lines keep their dash */ }, value: value }, extra || {});
    };
    return [
      { key: 'name', label: translate('Client'), prio: 1, cl: 1, w: 150, minw: 360, keep: true, stretch: true, sort: 'name', html: true, cell: function (r) { return '<span class="bp-nm"><a class="bp-link" href="/network.html?open=' + escapeHtml(encodeURIComponent(r.entity_id)) + '" data-cbsid="NET001-B04" data-bp-open="' + escapeHtml(r.entity_id) + '" data-testid="practice-open-' + escapeHtml(r.entity_id) + '">' + escapeHtml(r.name || r.entity_id.slice(0, 8)) + '</a>' + (allReadOnly() ? '' : practiceKit.readOnlyChip(r, 'NET001-B09', 'practice-readonly')) + (isLast(r) ? ' <span class="bp-chip" data-cbsid="CMP033-B01" data-testid="practice-last-chip">' + escapeHtml(translate('Last opened')) + '</span>' : '') + practiceKit.whyBesideName(r) + '</span>'; }, value: function (r) { return r.name || ''; } },
      num('status', 'Status', practiceKit.bandNow() === 'pipeline' ? 150 : 260, practiceKit.statusWhy, function (r) { return r.health.words; }, { prio: 1, keep: true, minw: 130, hfilter: 'status', sort: 'urgency', cl: 1, nl: true }),
      num('held', 'Held by', 130, function (r) { return root.CBAssign ? root.CBAssign.heldCell(r, assignOpts()) : ''; }, function (r) { return root.CBAssign ? root.CBAssign.heldByText(r) : ''; }, { prio: 1, keep: true, minw: 100, hfilter: 'held' }),
      num('role', 'Role', 90, function (r) { return escapeHtml(translate(ROLE[r.role] || r.role)); }, function (r) { return r.role; }, {}),
      num('bank', 'Bank', 150, practiceKit.bankCell, function (r) { return r.bank.state; }, { hfilter: 'bank' }),
      num('queries', 'Queries', 120, practiceKit.queriesCell, function (r) { return r.queries.open; }, { keep: true /* the first tile of On us today: stays on screen beside Changed */ }),
      num('changed', 'Changed', 130, practiceKit.changedCell, function (r) { return r.changed ? r.changed.n : 0; }, { hfilter: 'changed', keep: true /* FW24-H: the On us today tile counts clients changed, so this column is never folded behind Columns +n */, cardAct: true /* on a phone card the link is the action line under the fields (the auditor's next step), not one of the capped fields */ }),
      num('bas', 'Due', 120, practiceKit.basCell, function (r) { return r.bas.due_date || ''; }, { prio: 1 } /* R6 15: the overdue return is the auditor's next step, so it is on the phone card */),
      num('yend', 'Year end', 230, practiceKit.yendCell, function (r) { return r.year_end ? r.year_end.locked : -1; }, { prio: 1, cl: 2 }),
      num('checked', practiceKit.checkedHeader(), 110, practiceKit.checkedCell, practiceKit.checkedLeft, { prio: 1, dir0: -1, cardLabel: practiceKit.checkedCardLabel() }),
      num('tocheck', 'To check (qtr)', 100, function (r) { return escapeHtml(r.to_check == null ? r.checked.of - r.checked.n : r.to_check); }, function (r) { return r.to_check == null ? r.checked.of - r.checked.n : r.to_check; }, { hfilter: 'checked', prio: 2 }),
      num('unlocked', 'Months not locked', 90, function (r) { return escapeHtml(r.months_unlocked); }, function (r) { return r.months_unlocked; }, { hfilter: 'unlocked', prio: 3 }),
      num('sales', 'Sales trend', 90, function (r) { return escapeHtml(practiceKit.trend(r)); }, function (r) { return practiceKit.trend(r); }),
      num('margin', 'Margin', 80, function (r) { return practiceKit.figureOrWhy(r, r.health.gross_margin_pct, escapeHtml(r.health.gross_margin_pct) + '%'); }, function (r) { return r.health.gross_margin_pct == null ? '' : r.health.gross_margin_pct; }, { prio: 3 }),
      num('cash', 'Cash', 110, function (r) { return practiceKit.figureOrWhy(r, r.health.cash_minor, escapeHtml(minorText(r.health.cash_minor, r.currency)) + currencyTag(r), true); }, function (r) { return r.health.cash_minor == null ? '' : r.health.cash_minor; }, { prio: 3 }),
      num('profit', 'Profit (qtr)', 110, function (r) { return practiceKit.figureOrWhy(r, r.health.profit_quarter_minor, escapeHtml(minorText(r.health.profit_quarter_minor, r.currency)) + currencyTag(r)); }, function (r) { return r.health.profit_quarter_minor == null ? '' : r.health.profit_quarter_minor; }, { prio: 3 }),
      num('ending', 'Ends', 100, function (r) { return escapeHtml(dayWords(r.grant.expires_at)); }, function (r) { return r.grant.expires_at || ''; }, { hfilter: 'ending', prio: 3 }),
      num('look', 'My last look', 100, function (r) { return escapeHtml(dayWords(r.last_look)); }, function (r) { return r.last_look || ''; }),
      num('saved', 'Saved', 80, function (r) { return flagsOn() ? practiceKit.practiceState.fl.chip(r.entity_id, r.name) : ''; }, function (r) { return flagsOn() && practiceKit.practiceState.fl.any(r.entity_id) ? 1 : 0; }, { prio: 3, keep: true }) /* CMP066: my own bookmark of this client */
    ];
  }
  /** A3P rank 1: the Year end band's work order: stage in the server's pipeline order (Books in first, Lodged last; a stage the list does not know, last), then the blocker, then the return due date, then the server's own order. */
  var BLOCKERS = ['months', 'bank', 'checked', 'queries'];
  function workOrder(a, b) {
    var stages = (((practiceKit.practiceState.data && practiceKit.practiceState.data.band) || {}).pipeline || []).map(function (x) { return x.key; });
    var at = function (list, key) { var i = list.indexOf(key); return i < 0 ? list.length : i; };
    var due = function (r) { return (r.bas && r.bas.due_date) || '9999'; };
    return at(stages, a.stage) - at(stages, b.stage) || at(BLOCKERS, a.stage_blocker) - at(BLOCKERS, b.stage_blocker) || (due(a) < due(b) ? -1 : due(a) > due(b) ? 1 : 0) || a._n - b._n;
  }
  function sorts(band) {
    var by = function (k, get, text) { return { key: k, label: translate(text), cmp: function (a, b) { var x = get(a), y = get(b); return typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : (x == null ? -1e18 : x) - (y == null ? -1e18 : y); } }; };
    /* XC-1119: an amount is never compared with an amount in another currency: group by the row's currency, then the amount (no rate exists to compare them) */
    var inCurrency = function (k, get, text) { var base = by(k, get, text), plain = base.cmp; base.cmp = function (a, b) { var ca = String(a.currency || ''), cb = String(b.currency || ''); return ca !== cb ? ca.localeCompare(cb) : plain(a, b); }; return base; };
    return (band === 'pipeline' ? [{ key: 'pipeline', label: translate('Work order'), cmp: workOrder }] : []).concat([
      by('urgency', function (r) { return r._n; }, 'Most urgent first'),
      by('name', function (r) { return r.name || ''; }, 'Client'),
      inCurrency('bank', function (r) { return r.bank.unexplained_minor || 0; }, 'Bank unexplained'),
      by('queries', function (r) { return r.queries.open; }, 'Queries open'),
      by('bas', function (r) { return r.bas.due_date || '9999'; }, 'Return due'),
      by('checked', practiceKit.checkedLeft, 'Entries left to check (year end)'),
      by('yend', function (r) { return r.year_end ? r.year_end.locked : -1; }, 'Months locked (year end)'),
      by('unlocked', function (r) { return r.months_unlocked; }, 'Months not locked'),
      by('sales', function (r) { return r.health.sales_trend_pct; }, 'Sales vs 3-month average'),
      by('margin', function (r) { return r.health.gross_margin_pct; }, 'Gross margin'),
      inCurrency('cash', function (r) { return r.health.cash_minor; }, 'Cash and bank'),
      inCurrency('profit', function (r) { return r.health.profit_quarter_minor; }, 'Profit this quarter'),
      by('ending', function (r) { return r.grant.expires_at || ''; }, 'Access ends'),
      by('changed', function (r) { return r.changed ? r.changed.n : 0; }, root.CBBooksGrantApi.changedSinceWords()),
      by('look', function (r) { return r.last_look || ''; }, 'My last look')
    ]);
  }
  function filters() {
    var filterOf = function (key, label, options, match) { return { key: key, label: translate(label), all: translate('All'), options: options.map(function (o) { return { v: o[0], label: key === 'status' ? practiceKit.moneyWords(o[0], o[1]) : translate(o[1]) }; }), match: match }; };
    return [
      filterOf('status', 'Status', [['good', 'Doing well'], ['watch', 'Watch'], ['help', 'Needs help'], ['none', 'Not enough books yet']], function (r, v) { return r.health.status === v; }),
      filterOf('stage', 'Year end', ['books_in', 'complete', 'checked', 'ready', 'lodged'].map(function (k) { return [k, practiceKit.stageWord(k)]; }), function (r, v) { return r.stage === v; }),
      filterOf('advice', 'Advice', [['cash_low', 'Cash running low'], ['sales_down', 'Sales down'], ['loss', 'Making a loss'], ['late_debtors', 'Late debtors']], function (r, v) { return !!(r.grant && r.grant.can_see_costs) && ((r.health && r.health.codes) || []).indexOf(v) >= 0; }),
      heldFilterOf(filterOf),
      filterOf('role', 'Role', [['adviser', 'Accountant'], ['auditor', 'Auditor']], function (r, v) { return r.role === v; }),
      filterOf('bank', 'Bank', [['unexplained', 'Not reconciled'], ['reconciled', 'Reconciled'], ['no_run', 'Signed, no unbroken run'], ['none', 'No statement']], function (r, v) { return r.bank.state === v; }),
      filterOf('queries', 'Queries', [['open', 'Open'], ['us', 'Waiting on us'], ['over14', 'Waiting over 14 days'], ['client', 'Waiting on the client'], ['none', 'None']], function (r, v) { return v === 'open' ? r.queries.open > 0 : v === 'us' ? r.queries.on_us > 0 : v === 'over14' ? r.queries.waiting_over_14 === true : v === 'client' ? r.queries.on_client > 0 : r.queries.open === 0; }),
      filterOf('bas', 'Return due', [['overdue', 'Overdue'], ['soon', 'Within 30 days'], ['later', 'Later'], ['none', 'No date']], function (r, v) { return v === 'overdue' ? !!r.bas.overdue : v === 'soon' ? r.bas.due_in_days != null && r.bas.due_in_days <= 30 : v === 'later' ? r.bas.due_in_days != null && r.bas.due_in_days > 30 : r.bas.due_in_days == null; }),
      filterOf('checked', 'Checked', [['behind', 'Some not checked'], ['done', 'All checked']], function (r, v) { return v === 'behind' ? r.checked.of > r.checked.n : r.checked.of <= r.checked.n; }),
      filterOf('changed', 'Changes', [['yes', root.CBBooksGrantApi.changedSinceWords()]], function (r) { return !!r.changed && r.changed.n > 0; }),
      filterOf('unlocked', 'Months not locked', [['yes', 'Some'], ['no', 'None']], function (r, v) { return v === 'yes' ? r.months_unlocked > 0 : r.months_unlocked === 0; }),
      filterOf('ending', 'Access ends', [['soon', 'Within 30 days'], ['later', 'Later']], function (r, v) { return v === 'soon' ? r.grant.ends_in_days <= 30 : r.grant.ends_in_days > 30; })
    ].concat(flagsOn() ? [filterOf('saved', 'Saved', [['bookmarked', 'Bookmarked'], ['noted', 'With a note']], function (r, v) { return v === 'noted' ? practiceKit.practiceState.fl.noted(r.entity_id) > 0 : practiceKit.practiceState.fl.bookmarked(r.entity_id); })] : []);
  }
  /* A3P rank 5: on Year end a client opens where its blocker is (the server's stage_blocker): months → Months · bank → Bank · not checked or a query → Day book, the year picked; no blocker or no year → the client as before */
  var BLOCKER_VIEW = { months: 'periods', bank: 'bank', checked: 'daybook', queries: 'daybook' };
  /* F3: a client whose blocker is entries opens the Day book already narrowed to them (the Day book's own Mark filter words, read from the address by books-grant-filters.js): not checked · queried */
  var BLOCKER_MARK = { checked: 'notchecked', queries: 'query' };
  function openBooks(id, band) {
    var r = band === 'pipeline' ? (practiceKit.practiceState.data.clients || []).filter(function (x) { return String(x.entity_id) === String(id); })[0] : null;
    var to = r && r.stage_blocker && BLOCKER_VIEW[r.stage_blocker] ? practiceKit.sheetAddress(r, BLOCKER_VIEW[r.stage_blocker]) + (BLOCKER_MARK[r.stage_blocker] ? '&dbf_mark=' + BLOCKER_MARK[r.stage_blocker] : '') : '';
    root.location.href = practiceKit.landAddress(id, to);
  }
  /** every client is a read-only (auditor) seat: said ONCE in the heading, not as a chip on every row (a row carries the chip only when it differs from the rest) */
  function allReadOnly() {
    var rows = (practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || [];
    return rows.length > 1 && rows.every(function (r) { return r.grant && r.grant.read_only === true; });
  }
  var HEALTH_HEADS = { help: 'Needs help', watch: 'Watch', good: 'Doing well', none: 'Not enough books yet' };
  /** the group a client stands under: its health status, the heading's words, the key the order and the fold read */
  function healthGroup(r) {
    var status = r.health && r.health.status;
    return status ? [practiceKit.moneyWords(status, HEALTH_HEADS[status] || status), status] : null;
  }
  function healthFig(rows) { return rows.length >= clientCount(practiceKit.practiceState.data) ? '' : rows.length + ' ' + translate(rows.length === 1 ? 'client' : 'clients'); } /* the heading's count: how many clients stand under it; nothing when that is every client, which the title has already said */
  practiceKit.withList = withList; /* the list unit is loaded when the practice has answered (Home carries no list otherwise) */
  function withList(then, files, ready) { /* the list unit by default; a view names its own units and how to know they are there */
    if (ready ? ready() : root.CBList) return then();
    var queue = files ? files.slice() : ['list-ctl-css', 'list-ctl-click', 'list-ctl-wire', 'list-ctl'];
    (function next() {
      if (!queue.length) return then();
      var tag = root.document.createElement('script');
      tag.src = '/app/' + queue.shift() + '.js';
      tag.async = false;
      tag.onload = next;
      root.document.head.appendChild(tag);
    })();
  }
  /** the columns a band opens with, and the Saved column once the firm's flags have answered and are on */
  function colsOf(bandKey) {
    var cols = (BAND_COLS[bandKey] || BAND_COLS.pipeline).slice();
    /* W4-06: a column no row has anything in is not drawn (never 149 blank cells): Year end only when some client has a year to close or a blocker; Held by only when some client is held (the tick bar still assigns) */
    var rows = (practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || [];
    if (!rows.some(practiceKit.yendSays)) cols = cols.filter(function (key) { return key !== 'yend'; });
    if (holdersOn() && rows.some(function (r) { return Array.isArray(r.holders) && r.holders.length; })) cols.splice(1, 0, 'held'); /* ASSIGN-1 · A1: the holder column appears when the server sent holders (it always does now) */
    return cols.concat(flagsOn() ? ['saved'] : []);
  }
  function holdersOn() { return !!root.CBAssign && root.CBAssign.hasHolders((practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || []); } /* ASSIGN-1: did the server send who holds each client (an answer with a `holders` list on any row) */
  function reloadAfterAssign() { /* ASSIGN-1: read the practice again after an assign, so the Held by column shows what the server now holds */
    var asked = token(); return readAll(asked).then(function (answer) { if (answer && !answer.failed && token() === asked) { /* an answer for a login that has gone is dropped */ practiceKit.practiceState.data = answer; practiceKit.practiceState.keepList = true; draw(); } });
  }
  /** ASSIGN-W2: the plug, the noun and the row facts of THIS list, read by the chip, the bar, the keys and Undo; "said" is the server's verdict (may_assign) and nothing else */
  function assignOpts() {
    return { said: !!(practiceKit.practiceState.data && practiceKit.practiceState.data.may_assign), take: !!(practiceKit.practiceState.data && practiceKit.practiceState.data.may_take), plug: 'client', noun: 'client', nameOf: function (r) { return r.name; }, staff: !!(practiceKit.practiceState.data && practiceKit.practiceState.data.may_assign === false && practiceKit.practiceState.data.may_take === true), listKey: practiceKit.practiceState.listKey, subjectOf: function (r) { return r.entity_id; }, roleOf: function (r) { return r.role; }, reload: reloadAfterAssign };
  }
  /** the ONE work-queue capability (CBAssign.queue): views Mine · Unassigned · Everyone, the tick-bar, the opening view (Mine for a seat that holds work or may not assign), ticks cleared after every assign; {} when the server sent no holders */
  function practiceQueue() { var d = practiceKit.practiceState.data; return holdersOn() ? root.CBAssign.queue(Object.assign(assignOpts(), { key: practiceKit.practiceState.listKey, rows: d.clients, everyone: d.may_assign !== false, staff: d.may_assign === false && d.may_take === true })) : {}; }
  /** the Held by filter: Unassigned · Mine · each person who holds a client (the one vocabulary and the one matcher live in CBAssign) */
  function heldFilterOf(filterOf) {
    var held = root.CBAssign.heldFilter((practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || []);
    return filterOf('held', 'Held by', held.options, held.match);
  }
  function mountList() {
    var host = root.document.getElementById('bp_list');
    if (!host) return;
    if (!root.CBList) return withList(mountList);
    dropOldList();
    var bandKey = (practiceKit.bandShown(practiceKit.practiceState.data) || {}).key || 'pipeline', listKey = practiceKit.practiceState.listKey = 'practice-clients-' + bandKey + dueOrder().tail; /* the ONE name of the mounted list: the ticks cleared after an assign must be its ticks (W11) */
    /* ASSIGN-W2 I2: after an assign the same list is drawn again with its ticks, search and filters kept, so the bar stays for the next group; any other paint starts clean */
    var kept = practiceKit.practiceState.keepList, rows = practiceKit.practiceState.data.clients.map(function (r, n) { r._n = n; return r; }), options = listOptions(rows, bandKey);
    practiceKit.practiceState.keepList = false;
    if (kept) delete options.preset; else if (root.CBList.reset) root.CBList.reset(listKey); /* the opening view is for a list just opened, never laid over the one the person chose */
    practiceKit.practiceState.list = root.CBList.mount(host, options);
    markLastClient();
    host.onclick = function (ev) {
      var button = ev.target.closest && ev.target.closest('[data-bp-open]');
      if (button) { ev.preventDefault(); openBooks(button.getAttribute('data-bp-open'), bandKey); }
    };
  }
  /** the list left from the last paint is destroyed first */
  function dropOldList() {
    if (practiceKit.practiceState.list) {
      try { practiceKit.practiceState.list.destroy(); } catch (failure) { if (root.cbQuiet) root.cbQuiet('practice:destroy', failure); }
    }
  }
  /** the first paint marks the last client the person worked on (the row to come back to) */
  function markLastClient() {
    if (!practiceKit.practiceState.marked && lastClient()) {
      practiceKit.practiceState.marked = true;
      root.setTimeout(function () { if (practiceKit.practiceState.list && practiceKit.practiceState.list.mark) practiceKit.practiceState.list.mark(lastClient()); }, 0);
    }
  }
  function dueOrder() { return practiceKit.practiceState.returns ? { tail: '-due', sort: { key: 'bas', dir: 1 }, card: 5 /* a phone card keeps the return date */ } : { tail: root.CB_PRACTICE_IN ? '-work' : '', card: 3 }; }
  function listOptions(rows, bandKey) {
    var queue = practiceQueue(); return forView({
      key: practiceKit.practiceState.listKey, sortDefault: dueOrder().sort /* Returns due: the same rows, the nearest first */, t: translate, rows: function () { return rows; }, id: function (r) { return r.entity_id; }, rowClass: function () { return 'bp-r'; } /* F-04: a dense row on a desktop screen (see .bp-r) */, rowTid: function (r) { return 'practice-row-' + r.entity_id; },
      columns: columns(), defaultCols: colsOf(bandKey), next: function (r) { return practiceKit.detailHTML(r, bandKey); }, sorts: sorts(bandKey), filters: filters(), preset: practiceKit.practiceState.filter ? { filt: practiceKit.practiceState.filter } : queue.preset || { filt: {} },
      search: function (r) { return [r.name, r.country, r.health.words, r.health.reasons.join(' ')].join(' '); },
      group: { default: 'health', tid: 'bp', order: ['help', 'watch', 'good', 'none'], by: healthGroup, fig: healthFig, folded: function (key, rows) { return key === 'good' && rows.length > 12; } }, /* Athi 21 Nov: health is the heading, with its count; Doing well folds when it is long */
      empty: { title: translate(practiceKit.practiceState.data.practice_empty ? 'Add your first client' : 'No clients match') },
      cardMax: dueOrder().card /* first-impression W9: a phone card carries the client, the status and the stage with its blocker (Year end); the rest are in the View chooser, not dropped (list-ctl noRoomKeys) */,
      rowClass: function (r) { return isLast(r) ? 'bp-last' : ''; },
      bulk: queue.bulk || [], bulkAlways: !!queue.bulkAlways, /* ASSIGN-W2: ticks always on, the bar on the first tick */
      views: queue.views, /* Mine · Unassigned · Everyone */
      emptyFor: queue.emptyFor /* H3: one empty state, "Nothing waiting for you · N unassigned · Pick up the next one" */
    });
  }
  function forView(options) { /* the Network page's views ask their own columns and headings (books-practice-views.js) */ return root.CB_PRACTICE_IN && practiceKit.viewOptions ? practiceKit.viewOptions(options, practiceKit.practiceState) : options; }
  function headData() { return practiceKit.practiceState.returns ? {} : practiceKit.practiceState.data; } /* "Returns due" asks nothing of the band's tiles */
  function practiceCss() {
    if (root.document.getElementById('bp_css')) return;
    var styleNode = root.document.createElement('style');
    styleNode.id = 'bp_css';
    styleNode.textContent =
      '#bp_practice{margin:0 0 16px}#bp_practice h2{margin:0 0 6px;font-size:18px}.bp-band{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:8px 0}' +
      '.bp-tile{display:flex;flex-direction:column;gap:2px;text-align:left;padding:8px 10px;border:1px solid var(--line,#DDD6C6);border-radius:10px;background:var(--card,#fff);color:inherit;font:inherit;cursor:pointer;min-height:44px}' +
      '.bp-tile b{font-size:20px;line-height:1.1}@media(max-width:700px){.bp-band{grid-template-columns:repeat(3,1fr);gap:6px}.bp-tile{padding:6px 8px;min-height:44px}.bp-tile b{font-size:18px}.bp-tile span{font-size:12px;line-height:1.15}}.bp-bands{display:flex;gap:6px;margin:4px 0}.bp-bandtab{border:1px solid var(--line,#DDD6C6);border-radius:999px;padding:4px 12px;background:var(--card,#fff);color:inherit;font:inherit;font-size:13px;cursor:pointer;min-height:32px}.bp-bandtab.on{background:var(--card,#fff);color:var(--ink,#1d1b16);border-color:var(--ink,#1d1b16);font-weight:600;box-shadow:inset 0 -3px 0 var(--ink,#1d1b16)}.bp-note{margin:2px 0}.bp-link{color:inherit;font-weight:600;text-decoration:underline}.bp-tile span{font-size:13px}.bp-tile i{font-style:normal;font-size:12px;color:var(--muted,#5a5646)}' +
      'a.bp-add{display:inline-flex;align-items:center;text-decoration:none}@media(max-width:700px){.cbsh .ix-door.bp-add{min-height:26px;padding:0 12px;font-size:13px}}@media(min-width:701px){.bp-nm{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 6px;min-width:0;white-space:nowrap}.bp-nm .bp-link{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}.bp-nm .bp-why{flex:1 1 14em;min-width:0;white-space:normal;overflow-wrap:anywhere}}.bp-yend{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bp-stage{display:none}@media(max-width:700px){.bp-stage{display:inline;font-weight:600}}.bp-last{background:var(--amber-t,#FDF3DC)}.bp-chip{display:inline-block;margin-inline-start:6px;padding:1px 8px;border-radius:999px;border:1px solid var(--amber-b,#EFD39A);background:var(--amber-t,#FDF3DC);color:var(--amber-i,#7A5205);font-size:12px;font-weight:600;white-space:nowrap}' +
      '@media(min-width:701px){.cbl .cbl-row.bp-r>.cbl-cell,.cbl .cbl-row.bp-r>.cbl-lead{padding-block:2px}}@media(max-width:700px){#bp_list .cbl .cbl-row>.cbl-cell:empty,#bp_list.cbl .cbl-row>.cbl-cell:empty{display:none}}' +
      '.bp-pic{display:flex;align-items:center;gap:8px;margin-inline-start:auto;flex:none;height:30px}.bp-pic svg{width:calc(var(--pw) * 1px)!important;height:30px!important;max-width:none;flex:none}.bp-pic .sub{font-size:12px;white-space:nowrap}.bp-strip{grid-column:1/-1;display:flex;flex-direction:column;gap:2px;padding:2px 0 6px}.bp-strip svg{max-width:340px}.bp-pair{grid-column:1/-1;display:flex;flex-direction:column;gap:2px;padding:2px 0 6px}.bp-pair svg{max-width:340px}.bp-cmp{grid-column:span 3;display:flex;flex-direction:column;gap:0;min-width:0;overflow:hidden}.bp-cmp .sub{font-size:11px;line-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bp-cmp-row{display:flex;gap:12px}.bp-cmp svg{flex:none;max-width:none}@media(max-width:700px){.bp-cmp{grid-column:span 2}}@media(max-width:700px){.bp-pic .sub{display:none}}.bp-tile.on{outline:2px solid var(--accent,#1b4d3e)}.bp-tile.help b{color:var(--red,#9b1c1c)}.bp-tile.watch b{color:var(--amber,#8a5a00)}.bp-tile.good b{color:var(--green,#1b5e20)}.bp-tile.held{cursor:default;opacity:.85;border-style:dashed}' +
      '.bp-said,.bp-margin{display:block}@media(min-width:701px){.bp-said{display:none}}.bp-cards{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:12px;align-items:stretch}.bp-cardrow{flex:1 1 520px;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.bp-card{border:1px solid var(--line);border-radius:10px;padding:10px 14px;display:flex;flex-direction:column;gap:4px;background:var(--card)}.bp-card span,.bp-card small{color:var(--grey)}.bp-card b{font-size:1.3em}.bp-card.warn b{color:var(--amber-i,#7A5205)}.bp-card .bp-mark{color:var(--amber-i,#7A5205);font-size:.8em}.bp-acts{display:flex;flex-direction:column;justify-content:center;gap:6px}.bp-acts a{border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--ink);font-weight:600;text-decoration:none;padding:7px 14px;text-align:center}@media(max-width:700px){.bp-acts{flex-direction:row;flex-wrap:wrap}}.bp-detail{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px 16px;padding:8px 4px}.bp-fig{display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 8px;min-width:0}.bp-fig>b,.bp-fig>a{min-width:0;overflow-wrap:anywhere}#bp_list{min-height:0}.bp-rule{margin:4px 0 8px}.bp-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:32px;margin:0 0 6px}.bp-head h2{margin:0}.bp-head>.bp-addline{margin:0;margin-inline-start:auto}' +
      /* AT-01 (Athi 25 Nov): the controls are a strip, the list is the content. Title · tabs · counts share one row; the counts are slim pills (the same buttons, the same filters); the views and the toolbar share the next (list-ctl-css) */
      '#bp_practice{display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start;gap:2px 12px;margin:0 0 8px}.bp-pic svg text{font-size:13px!important}#bp_practice>*{flex:1 1 100%;min-width:0}#bp_practice>.bp-head{margin:0}#bp_practice>.bp-bandbox{flex:0 1 auto;margin:0}#bp_practice>.bp-bandbox{flex:1 1 auto}' +
      '.bp-bandbox{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}.bp-bandbox>.bp-note{flex:1 1 100%}.bp-bandbox .bp-bands{margin:0}.bp-bandbox .bp-band{display:flex;flex-wrap:wrap;gap:6px;margin:0}' +
      '.bp-bandbox .bp-tile{flex-direction:row;align-items:baseline;gap:6px;min-height:32px;padding:3px 12px;border-radius:999px}.bp-bandbox .bp-tile b{font-size:15px}.bp-bandbox .bp-tile span{font-size:13px}' +
      '.bp-bandbox .bp-cmp{grid-column:auto;flex:1 1 280px}.bp-head>.bp-bandbox{flex:0 1 auto}.bp-head>.bp-addline{order:2;margin-inline-start:auto}' + /* the Network page: the figures share the picker's line, one row less over the list */
      '@media(max-width:700px){#bp_practice{gap:2px 8px;margin-bottom:6px}#bp_practice h2{font-size:16px;line-height:1.2}.bp-bandbox .bp-tile{min-height:32px;padding:3px 10px}.bp-bandbox .bp-tile span{font-size:12px;line-height:1.15}.bp-bandbox .bp-band{display:contents}.bp-bandbox .bp-bandtab{padding:3px 10px}#bp_practice h2 .sub{font-size:12px}.bp-head .bp-pic{margin-inline-start:0;height:24px}.bp-head .bp-pic svg{height:24px!important}}';
    root.document.head.appendChild(styleNode);
  }
  function anchor() { return root.document.querySelector(root.CB_PRACTICE_IN || '[data-testid="shell-areas"]'); } /* Home's areas, or the element a page names (Network's client work view) */
  function bankInstead(section) { return !root.CB_PRACTICE_IN && !!root.CBPracticeBank && root.CBPracticeBank.draw(section, draw); } /* Home only: the device's bank view stands in place of the list. The Network page: the Journals button stands in this head (on Home the bank view offers it) */
  function journalsHere(section) { if (root.CB_PRACTICE_IN) [].forEach.call(root.document.querySelectorAll('[data-nwwait]'), function (n) { n.parentNode.removeChild(n); }); if (root.CB_PRACTICE_IN && root.CBFirmJournals) root.CBFirmJournals.offer(section.querySelector('.bp-head'), section, draw, practiceKit.practiceState.data.clients, practiceKit.practiceState.returns ? 'Returns due' : 'Client work'); }
  function draw() {
    var areas = anchor();
    if (!areas || !practiceKit.practiceState.data) return false;
    var section = sectionIn(areas);
    dropWaiting();
    var held = root.document.activeElement, heldId = held && section.contains(held) && held.getAttribute ? held.getAttribute('data-testid') : null; /* B3: where the keyboard was, put back after the redraw */
    var door = root.document.getElementById('bcd_card');
    if (door && door.parentNode) door.parentNode.removeChild(door);
    if (bankInstead(section)) return (practiceKit.practiceState.drawn = true); section.innerHTML = sectionHTML(); /* ACC-675 */
    wireSection(section); practiceKit.paintWaiting(section); /* W-22: a business waiting to connect, with Accept */
    mountList();
    journalsHere(section);
    wireFlagButton(section);
    restoreFocus(section, heldId);
    practiceKit.practiceState.drawn = true;
    return true;
  }
  /** the practice section above the areas (made once, with its styles) */
  function sectionIn(areas) {
    var section = root.document.getElementById('bp_practice');
    if (!section) {
      practiceCss();
      section = root.document.createElement('section');
      section.id = 'bp_practice';
      section.setAttribute('data-testid', 'practice');
      areas.parentNode.insertBefore(section, areas);
    }
    return section;
  }
  function clientNoun(data) { /* the noun after the count: 'client' for exactly one, else 'clients' */
    return translate(Number(clientCount(data)) === 1 ? 'client' : 'clients');
  }
  function titleHTML() { /* the first words of the head: Home's title; on the Network page the view picker stands there (one row) with the count */
    var data = practiceKit.practiceState.data, count = escapeHtml(clientCount(practiceKit.practiceState.data)) + ' ' + escapeHtml(clientNoun(data)) + (allReadOnly() ? ' <span class="sub" data-testid="practice-readonly-all">· ' + escapeHtml(translate('Read only · auditor access')) + '</span>' : '');
    if (!root.CB_PRACTICE_IN) return '<h2>' + escapeHtml(translate('Your practice')) + ' · ' + count + '</h2>';
    return root.CBNetworkBank.picker(practiceKit.practiceState.returns ? 'due' : 'work') + '<span class="sub">' + count + '</span>';
  }
  /** the head's row: title, the band's picture (the Network page: its figures too), Show all clients, the saved flags, Add a client */
  function headRowHTML(band, inPage) {
    return '<div class="bp-head">' + titleHTML() + (band ? practiceKit.pictureHTML(band) : '') + (inPage ? practiceKit.bandHTML(headData()) : '') + (practiceKit.practiceState.filter ? '<button type="button" class="bp-bandtab bp-clear" data-cbsid="CMP014-B01" data-bp-clear="1" data-testid="practice-clear">' + escapeHtml(translate('Show all clients')) + '</button>' : '') + '<span data-bp-flagslot="1">' + flagButton() + '</span>' + (practiceKit.addClient ? practiceKit.addClient() : '') + '</div>';
  }
  function sectionHTML() { /* the section: head, band and the slot for the list, from the server's counts */
    var band = practiceKit.bandShown(headData()), inPage = !!root.CB_PRACTICE_IN;
    return (practiceKit.mineLine && !inPage ? practiceKit.mineLine() : '') + practiceKit.waitingHTML() + headRowHTML(band, inPage) + (band && band.key === 'advisory' ? practiceKit.ruleHTML(practiceKit.practiceState.data.rule) : '') + (inPage ? '' : practiceKit.bandHTML(headData())) +
      (practiceKit.practiceState.data.truncated ? '<p class="sub">' + escapeHtml(translate('Some clients are not shown.')) + '</p>' : '') + (root.CBAssign ? root.CBAssign.slotHTML() : '') + '<div id="bp_list" data-testid="practice-list"></div>';
  }
  /** the band tiles filter, the tabs switch the band, Show all clears */
  function wireSection(section) {
    [].forEach.call(section.querySelectorAll('[data-bp-filter]'), function (b) {
      b.onclick = function () {
        var f = JSON.parse(b.getAttribute('data-bp-filter'));
        practiceKit.practiceState.filter = practiceKit.practiceState.filter && JSON.stringify(practiceKit.practiceState.filter) === JSON.stringify(f) ? null : f;
        draw();
    };
    });
    [].forEach.call(section.querySelectorAll('[data-bp-band]'), function (b) {
      b.onclick = function () { practiceKit.practiceState.band = b.getAttribute('data-bp-band'); practiceKit.practiceState.filter = null; draw(); };
    });
    var clear = section.querySelector('[data-bp-clear]');
    if (clear) clear.onclick = function () { practiceKit.practiceState.filter = null; draw(); };
  }
  /** where the keyboard was is put back (B3), else on the first tile */
  function restoreFocus(section, heldId) {
    if (!heldId) return;
    var back = section.querySelector('[data-testid="' + heldId + '"]') || section.querySelector('.bp-tile.on') || section.querySelector('.bp-tile');
    if (back && back.focus) back.focus();
  }
  /* l16 firmhome: Home's card facts and the "Your clients" card ask THIS first: a firm (clients, no trade of its own) hides the shop cards and asks for only what it draws, so they wait for the one practice read (at most `ms`) and then know which Home they are on. Never rejects. */
  var settleNow = null, settledOnce = null, settleIsDone = false;
  function newSettle() { settleIsDone = false; settledOnce = new root.Promise(function (go) { settleNow = function (answer) { settleIsDone = true; go(answer); }; }); }
  newSettle(); /* one per login: another sign-in in this page waits for ITS answer (tick renews it) */
  function settle() { practiceKit.practiceState.pending = false; release(); dropWaiting(); if (settleNow) settleNow(true); }
  /* l16 R4-2: the wait is for the ANSWER, not for 3 s. A practice answer held past 3 s used to let Home decide "not a firm": the auditor saw the shop Home and the page asked 31 calls against a budget of 8. The ceiling is only a hang-guard (a read that never returns); a slow answer shows the loading frame (drawWaiting) and Home waits for it. */
  var SETTLE_CEILING = 25000;
  /* HOME-AFTER-SIGNIN-1 (R4-2 owner: the l16 firm-home lane): a login with no hint (a NEW sign-in: the hint is per token) waited for the practice answer with no end, so one slow read kept every shop card unasked. It waits this long only (8 s: past it a person thinks the page is stuck), then the shop cards are asked; a late firm answer redraws Home, no card URL twice (shell-facts once()). */
  var UNKNOWN_LOGIN_WAIT = 8000;
  function settled(ms) {
    /* l16 W5: while a known firm's practice read has failed, nothing decides "a shop": the cards keep waiting for the retry */
    if (practiceKit.practiceState.failedFirm) return settledOnce;
    return root.Promise.race([settledOnce, new root.Promise(function (go) { root.setTimeout(function () { if (hintRaw() === '1' && !practiceKit.practiceState.data) return; go(false); /* a known firm keeps waiting on the frame and its retry */ }, Math.max(0, (ms || (hintRaw() === '' ? UNKNOWN_LOGIN_WAIT : SETTLE_CEILING + 50)) - (Date.now() - (practiceKit.practiceState.since || Date.now())))); })]); /* counted from the sign-in, not from each ask */
  }
  /** what the last answer said (a firm or not) for THIS login, kept per browser only to word the loading frame and to decide whether Home holds its paint; the page never decides from it.
      Stored as "1:<token tail>" / "0:<token tail>" so another login in the same browser reads as unknown. */
  function hintRaw() {
    try {
      var v = root.localStorage.getItem('cb_practice_hint') || '', t = token() || '';
      return v.slice(1, 2) === ':' && v.slice(2) === t.slice(-12) ? v.slice(0, 1) : '';
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('practice:hint', failure);
      return '';
    }
  }
  function hint(set) {
    try { if (set !== undefined) root.localStorage.setItem('cb_practice_hint', (set ? '1' : '0') + ':' + (token() || '').slice(-12)); } catch (failure) { if (root.cbQuiet) root.cbQuiet('practice:hint', failure); }
    return hintRaw() === '1';
  }
  /** l16 R5-2: Home paints ONLY the loading frame while this login may be a firm (signed in, and the last answer for this login was not "a shop"): no shop card, no card facts, until settled() answers.
      A login known to be a shop (hint 0) paints at once as before, so an owner is never slower. */
  var holding = !root.CB_PRACTICE_IN && !!token() && hintRaw() !== '0', meSays; /* meSays: /me's is_practice (true | false), undefined until /me answers */
  function release() { if (holding) { holding = false; root.document.documentElement.classList.remove('bp-hold'); } }
  /* api #1378: /me says whether this shop is a practice, for every seat (employees too), so Home knows at once: a shop paints without waiting for the practice read */
  root.document.addEventListener('cb:me', function (ev) {
    var says = ev && ev.detail && ev.detail.is_practice;
    if (typeof says !== 'boolean' || (ev.detail.token && ev.detail.token !== token())) return; /* the answer of a login that is gone says nothing about this one (ME-FAILED-SILENT-1) */
    meSays = says; hint(says);
    if (!says) { release(); if (settleNow) settleNow(false); } /* /me said "a shop": the cards need no practice answer */
  });
  function hold() { /* Home holds its paint (the loading frame only) while this login may be a firm: at load, and at an in-page sign-in */
    if (root.CB_PRACTICE_IN) return; /* only Home waits for this answer */
    holding = true;
    root.document.documentElement.classList.add('bp-hold');
    if (!root.document.getElementById('bp_hold_style')) {
      var hideStyle = root.document.createElement('style'); hideStyle.id = 'bp_hold_style';
      hideStyle.textContent = 'html.bp-hold [data-testid="shell-areas"],html.bp-hold [data-testid="shell-sidetools"],html.bp-hold #railbox,html.bp-hold #ix2{display:none!important}html.bp-hold [data-testid="practice-loading"]{display:block!important}html.bp-hold .cbsh-nv:not([data-go="home"]){visibility:hidden}';
      (root.document.head || root.document.documentElement).appendChild(hideStyle);
    }
    var unknown = hintRaw() === '';
    root.setTimeout(function () {
      if (practiceKit.practiceState.failedFirm) return;
      if (unknown && practiceKit.practiceState.pending) { practiceKit.practiceState.gaveUp = true; dropWaiting(); } /* the wait is over: Home draws; a late answer still redraws it */
      release();
    }, (unknown ? UNKNOWN_LOGIN_WAIT : SETTLE_CEILING) + 500);
  }
  if (holding) hold();
  /* l16 n12: a firm's Home draws neither the two side buttons (We lean on / Leans on us) nor the Your work strip: one class, set from the one rule, hides them with no flash (the hold above covers the wait) */
  function markFirm() {
    root.document.documentElement.classList.toggle('bp-firm', hidesShopCards('sides'));
  }
  var fs = root.document.createElement('style');
  fs.textContent = 'html.bp-firm .cbsh-main[data-tab=home] .cbsh-inner{max-width:none}#bp_practice>p.bp-addline{flex:0 0 auto;width:auto;margin:0 0 0 auto}#bp_practice>p.bp-addline .bp-add{min-height:32px}#bp_list .cbl-row[aria-expanded]>.cbl-cell:has(>.bp-nm){display:flex;align-items:center;gap:6px}#bp_list .cbl-cell:has(>.bp-nm)>.cbl-tw{flex:0 0 auto;margin:0}' + 'html.bp-firm [data-testid="shell-sidetools"],html.bp-firm .cbsh-side,html.bp-firm #railbox,html.bp-firm .ix-sw,html.bp-firm [data-testid="till-paired"]{display:none!important}html.bp-firm:not(.bp-setup) .cbsh-main[data-tab=home] .cbsh-sec.setup{display:none!important}#bp_failed .btn{font:inherit;font-weight:700;min-height:36px;padding:6px 16px;border:1px solid currentColor;border-radius:18px;background:var(--card,#fff);color:inherit;cursor:pointer}'; /* W9: a firm's Home is its practice only: the folded "What it all stands on" holds only the cards FIRM_KEEPS names (its own Setup), so it is not drawn on Home; the Setup button reveals it (shell go) */
  (root.document.head || root.document.documentElement).appendChild(fs);
  function dropById(id) { var n = root.document.getElementById(id); if (n && n.parentNode) n.parentNode.removeChild(n); } /* one remover for the frames */
  function dropWaiting() { dropById('bp_wait'); }
  /** the practice frame while the one practice read is still out (after 0.8 s): a heading and a loading line, replaced by the practice when it answers, removed when it says there is none */
  function drawWaiting() {
    var areas = anchor();
    if (!areas || root.document.getElementById('bp_wait') || root.document.getElementById('bp_practice')) return;
    var waitingBox = root.document.createElement('section');
    [['id', 'bp_wait'], ['data-testid', 'practice-loading'], ['role', 'status'], ['aria-live', 'polite']].forEach(function (attr) { waitingBox.setAttribute(attr[0], attr[1]); });
    waitingBox.style.margin = '0 0 16px';
    waitingBox.innerHTML = (hint() ? '<h2 style="margin:0 0 6px;font-size:18px">' + escapeHtml(translate('Your practice')) + '</h2>' : '') + '<p class="sub">' + escapeHtml(translate('Still loading')) + '</p>';
    areas.parentNode.insertBefore(waitingBox, areas);
  }
  /** l16 W5: a login known to be a firm (hint 1) whose practice read failed (429 / 5xx / no answer): a calm frame with a retry, never the shop Home. An unknown login keeps hold-then-decide. */
  function drawFailed() {
    practiceKit.practiceState.paint = drawFailed; dropWaiting(); /* kept here, so it is drawn later only where it was meant to be drawn now */
    var areas = anchor();
    if (!areas || root.document.getElementById('bp_failed')) return;
    var failedBox = root.document.createElement('section');
    [['id', 'bp_failed'], ['data-testid', 'practice-failed'], ['role', 'alert']].forEach(function (attr) { failedBox.setAttribute(attr[0], attr[1]); });
    failedBox.style.margin = '0 0 16px';
    /* a login known to be a firm is titled "Your practice"; a login the page does not know yet (a fresh browser) is titled "Home": the frame never claims what it has not been told */
    var ours = hintRaw() === '1' || !!root.CB_PRACTICE_IN, title = ours ? translate('Your practice') : translate('Home');
    failedBox.innerHTML = '<h2 style="margin:0 0 6px;font-size:18px">' + escapeHtml(title) + '</h2><div data-testid="practice-failed-frame"></div>';
    areas.parentNode.insertBefore(failedBox, areas);
    root.CBShell.readFailed(failedBox.lastChild, { what: translate(ours ? 'Your practice' : 'Some of Home'), status: practiceKit.practiceState.failStatus, code: (practiceKit.practiceState.failError || {}).code, detail: (practiceKit.practiceState.failError || {}).message, next: (practiceKit.practiceState.failError || {}).hint, retry: function () {
      practiceKit.practiceState.failedFirm = false; practiceKit.practiceState.retrying = true;
      practiceKit.practiceState.token = null; /* the next tick reads again (no hold: what is drawn stays) */
      dropById('bp_failed');
      tick();
    } });
  }
  /** firm frame P0 (T1): only a login KNOWN to be a shop (hint 0) may paint shop cards when the practice read fails; a firm (hint 1) or a login not yet known (a fresh browser, no hint) stays held with the frame and its retry */
  const refusedByCode = (status, error) => !!(error && error.code && status < 500 && status !== 429); /* a refusal with its code: not a server failure, not a rate limit */
  function failedRead(status, error) {
    practiceKit.practiceState.pending = false; if (root.cbQuiet) root.cbQuiet('practice:read-failed', error || status);
    practiceKit.practiceState.failStatus = status || 0; practiceKit.practiceState.failError = error || null;
    if (refusedByCode(status, error)) { drawFailed(); return settle(); } /* a refusal with its code: the card says it above the Home, which still opens */
    if (hintRaw() === '1') { practiceKit.practiceState.failedFirm = true; drawFailed(); return; }
    if (root.CB_PRACTICE_IN || hintRaw() === '') drawFailed(); /* the Network page was asked for this list: a failure is always said there. */ /* HOME-AFTER-SIGNIN-1: a login not known yet: the shop cards are asked at once, and a line with Try again says the client list could not be read (never "no clients") */
    settle(); /* a known shop, or a login not known yet: the shop Home */
  }
  /** how many clients the firm has: the server's total (a number at least the rows in hand), else the rows */
  function clientCount(data) { var rows = data.clients.length, total = data && data.total; return typeof total === 'number' && isFinite(total) && total >= rows ? total : rows; } practiceKit.clientCount = clientCount;
  function emptyFirm(answer) { return !!answer && !!answer.clients && !answer.clients.length && (meSays === true || (meSays === undefined && hintRaw() === '1')); }
  function newLogin() { var st = practiceKit.practiceState; st.gaveUp = false; st.failedFirm = false; st.paint = null; meSays = undefined; if (settleIsDone) newSettle(); markFirm(); if (!holding && hintRaw() !== '0' && !st.retrying) hold(); st.retrying = false; } /* a token not read yet (load, or an in-page sign-in): its own settle, not the last user's firm look, the page-load hold */
  function tick() {
    var tokenNow = token();
    if (!tokenNow) return;
    if (practiceKit.practiceState.token !== tokenNow) {
      practiceKit.practiceState.token = tokenNow; practiceKit.practiceState.data = null; newLogin(); practiceKit.practiceState.drawn = false;
      practiceKit.practiceState.fl = null; practiceKit.practiceState.flReady = false; practiceKit.practiceState.flOff = false; practiceKit.practiceState.flTotal = 0; /* another login: its own flags */
      practiceKit.practiceState.pending = true; practiceKit.practiceState.since = Date.now();
      var mine = function () { return practiceKit.practiceState.token === tokenNow; }; /* an answer of a login that is no longer this page's is dropped */
      readAll(tokenNow).then(function (answer) {
        if (!mine()) return;
        if (answer && answer.failed === true) return failedRead(answer.status, answer.error);
        if (emptyFirm(answer)) answer.practice_empty = true; /* W15: a firm's employee who holds no client yet is still on the practice (its own empty screen), never the shop Home */
        if (!answer || !answer.clients || (!answer.clients.length && !answer.practice_empty)) { hint(false); return settle(); }
        practiceKit.practiceState.data = answer; practiceKit.practiceState.paint = draw;
        dropById('bp_failed'); /* an answer after the failed line: the practice replaces it */
        hint(answer.own_trade === false);
        markFirm();
        root.dispatchEvent(new root.Event('cb-practice'));
        flagsStart(); /* a firm's own bookmarks: one more read, after the practice drew */
        settle();
        tick();
      }, function (failure) { if (root.cbQuiet) root.cbQuiet('practice:read', failure); if (mine()) failedRead(0); });
      /* a read that never answers is a failed read too (the 25 s hang): the frame, not the shop Home */
      root.setTimeout(function () { if (practiceKit.practiceState.token === tokenNow && practiceKit.practiceState.pending && !practiceKit.practiceState.data && !practiceKit.practiceState.failedFirm) failedRead(0); }, SETTLE_CEILING);
    } else if (practiceKit.practiceState.paint && !root.document.getElementById('bp_practice')) practiceKit.practiceState.paint();
    else if (practiceKit.practiceState.pending && !practiceKit.practiceState.data && (holding || Date.now() - practiceKit.practiceState.since > 800) && !practiceKit.practiceState.gaveUp) drawWaiting();
  }
  function start() {
    tick();
    if (!practiceKit.practiceState.timer) practiceKit.practiceState.timer = root.setInterval(tick, 1000);
    if (holding) { var quick = root.setInterval(function () { if (!holding || practiceKit.practiceState.data) return root.clearInterval(quick); drawWaiting(); }, 60); }
  }
  if (root.document.readyState === 'loading') { askEarly(); root.document.addEventListener('DOMContentLoaded', start); }
  else start();
  practiceKit.redraw = draw; root.CBPractice = { token: token, withList: withList, settled: settled, hasData: function () { return !!practiceKit.practiceState.data; }, holding: function () { return holding; }, isFirm: isFirm, unsure: function () { return !practiceKit.practiceState.data && meSays !== false && hintRaw() !== '0'; }, hidesShopCards: hidesShopCards, movesToSetup: function (id) { return isFirm() && !!FIRM_SETUP[id]; }, start: start, checkedWords: practiceKit.checkedWords, checkedLeft: practiceKit.checkedLeft, checkedCell: practiceKit.checkedCell, checkedHeader: practiceKit.checkedHeader,
    /* the pure pieces, for e2e/practice-rep73-fable.cjs (no browser): feed an answer, read the words */
    parts: { clientCount: clientCount, healthGroup: healthGroup, healthFig: healthFig, readAll: readAll, bankWords: practiceKit.bankWords, openBooks: openBooks, use: function (d) { practiceKit.practiceState.data = d; practiceKit.practiceState.band = null; practiceKit.practiceState.filter = null; }, compareHTML: practiceKit.compareHTML, pairHTML: practiceKit.pairHTML, yendCell: practiceKit.yendCell, detailHTML: practiceKit.detailHTML, sorts: sorts, statusCell: practiceKit.statusCell, workOrder: workOrder, sheetHTML: practiceKit.sheetHTML, pictureHTML: practiceKit.pictureHTML, stripHTML: practiceKit.stripHTML, columns: columns, filters: filters, bandHTML: practiceKit.bandHTML, stageWord: practiceKit.stageWord, BAND_COLS: BAND_COLS } };
})(typeof window !== 'undefined' ? window : globalThis);
