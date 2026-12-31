/**
 * books-acting.js — ACC-176b: THE ONE PLACE THAT KNOWS WHICH STORE'S BOOKS THIS SCREEN IS WORKING IN.
 *
 * OWNS      the acting context (store, currency, role) · the headers and the `store_id` every request of that store carries · the frozen "Acting for <store>, <currency>" banner with its store switch · the clearing of drafts and cached data when the store changes · the one minor-units-in-words helper of the books screens · this business's own entity
 * CALLED BY books-grant-view.js (the firm's workspace) · books-actions-view.js (the queues) · network-app.js (opens and switches the store) · accounts.html + core.js (the books page opened to act for a store: banner, headers)
 * FLOW      enter(store, role) → headers() / body() are built from THIS context only → a different store runs every registered clear (drafts, caches, open sheets) before the new one is set → leave() clears and forgets
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 *
 * Why one object: data must never mix between clients. A request is never built from two places (a header from one, a body from another); both come from the same context, and the server refuses a mismatch with STORE_MISMATCH.
 * The owner works in his own books: role 'owner', no header, his own entity as the store. The server decides who may; nothing here grants anything.
 *   CBBooksActing.confirmGrant · .openPage · .firstTab · .posts · .keepTabs · .mayCall · .guard · .enter · .leave · .current · .headers · .body · .onClear · .setCurrency · .banner · .wireBanner · .figure · .postAsk · .ownStore · .isAdviser · .prepare · .paintPrepared · .startPage · .roleOf · .clientStores · .refusals · .hides · .seatRefusal · .ownerChores · .refusedFor
 */
(function (root) {
  'use strict';
  var context = null;
  var clears = [];
  function words(s) { return typeof root.tx === 'function' ? root.tx(s) : s; }
  /** register what must be forgotten when the store changes (a draft, a cached answer, an open sheet); returns the way to take it off */
  function onClear(fn) {
    clears.push(fn);
    return function () {
      clears = clears.filter(function (item) {
        return item !== fn;
      });
    };
  }
  function clearAll() {
    clears.slice().forEach(function (fn) {
      fn();
    });
  }
  /** work in this store's books as this role ('adviser' · 'auditor' · 'owner'); another store than the one in hand clears everything of the first, first; the header names the client being worked on (shell.js setWorking); nothing for the owner's own books */
  function showWorking() {
    var name = context && context.role !== 'owner' && context.store.name ? context.store.name : null; if (root.CBShell && root.CBShell.setWorking) root.CBShell.setWorking(name, name && root.CBClientBadge ? root.CBClientBadge.part(context.store) : null);
  }
  function enter(store, role, posting, seesCosts) {
    if (context && String(context.store.id) !== String(store.id)) clearAll();
    try { root.sessionStorage.setItem('cb_last_client', String(store.id)); } catch (failure) { if (root.cbQuiet) root.cbQuiet('acting:last', failure); }
    context = { store: { id: String(store.id), name: store.name }, role: role, posting: posting || '', seesCosts: seesCosts, currency: context && context.store.id === String(store.id) ? context.currency : '' };
    showWorking();
    return context;
  }
  function leave() {
    clearAll();
    context = null;
    showWorking();
  }
  function current() { return context; }
  /** the client's grant says costs are not shared (the server's own word; unknown = false, and the server still refuses). Asked so a page need not request what it will be refused */
  function costsHidden() { return isFirm() && context.seesCosts === false; }
  function isFirm() { return !!context && context.role !== 'owner'; } /* a firm seat (adviser or auditor) works in a client's books: the one question for a screen that shows the client's own facts read only (ACC-449) */
  /** the headers of a request into the store's books: the firm names the store and the role; the owner and nobody else sends none */
  function headers() {
    var out = {};
    if (!context || context.role === 'owner') return out;
    out[root.CBBooksGrantApi.HEADER] = context.store.id; out['X-Books-Store'] = context.store.id; /* the store this page says it is open on: the api refuses a write whose id is not the client X-Books-For names (lib/right-store) */
    if (context.role === 'adviser') out[root.CBBooksGrantApi.ROLE_HEADER] = 'adviser';
    return out;
  }
  /** the seat's own token, and nothing else (a private call, a file read that carries no store): the ONE place a books screen reads the session's token */
  function tokenHeader() {
    var token = typeof SESSION !== 'undefined' && SESSION ? SESSION.token : '';
    return token ? { Authorization: 'Bearer ' + token } : {};
  }
  /** the token plus the acting headers: every read and write into a store's books goes out with exactly these */
  function authHeaders() {
    return Object.assign(tokenHeader(), headers());
  }
  /** a write's body: `store_id` is the store this screen is open on, so a stale tab is refused by the server instead of saved */
  function body(fields) {
    return Object.assign({ store_id: context && context.store.id }, fields);
  }
  function setCurrency(code) {
    if (context && code) context.currency = code;
  }
  /** a figure the way the books screens paint it: the server's minor units as a money value that carries its OWN currency (fmtMoney reads the exponent from the code; never a guessed symbol) */
  function figure(minor, code) {
    if (minor == null || minor === '') return '—';
    return typeof root.fmtMoney === 'function' ? root.fmtMoney({ amount_minor: String(minor), currency: code }) : String(minor) + (code ? ' ' + code : '');
  }
  /** the question before an adviser POSTS straight into a client's books (adviser_posts): the amount from the preview (the server's total, in its currency), the client, "straight into", and a danger yes; owner_approves asks nothing */
  function postAsk(preview) {
    var actingTag = context ? context.store.name : '';
    var amount = preview && preview.total_dr_minor != null ? figure(preview.total_dr_minor, preview.currency) : '';
    return {
      title: words('Post') + (amount ? ' ' + amount : ' ' + words('this entry')) + ' ' + words('for') + ' ' + actingTag + '?',
      body: '<b>' + esc(words('This goes straight into')) + ' ' + esc(actingTag) + esc("'s books.") + '</b> ' + esc(words('Nobody approves it first. Every action is recorded.')),
      yes: words('Post'),
      danger: true
    };
  }
  /** this business's own entity, read from the sign-in token: the owner's own books are the store of his queue */
  function ownStore(token, name) {
    var claims = (typeof root.jwtPayload === 'function' && root.jwtPayload(token)) || {};
    return { id: claims.parent_entity_id || claims.identity_id, name: name };
  }

  /* ── acting on another page: the address carries the store, the server checks the grant on every request ── */
  /** the books page of the firm's workspace for one store (optionally straight into preparing a journal) */
  function addressOf(store, doing) {
    return '/accounts.html?acting=' + encodeURIComponent(store.id) + (doing ? '&prepare=' + doing : '') + '#/daybook';
  }
  /** W15-71: the auditor's way to the client's Bank (and Month lock) on the books page: the same page, the auditor's seat, read only; UX-223: `role` is the seat the firm HOLDS for this client ('adviser' = a grant that acts for the shop); the page enters that seat, never an auditor seat the firm has no grant for (that answered "You do not have access") */
  function auditAddressOf(store, tab, carry, role) {
    return '/accounts.html?acting=' + encodeURIComponent(store.id) + (role === 'adviser' || role === 'auditor' ? '&role=' + role : '') + (carry || '') + '#/' + (tab || 'bank'); /* walk 16 Dec row 3: no role → no &role, the grant gives the seat (a default auditor refused an Accountant grant) */
  }
  /** E10: the screen and the period the firm was reading ride the address to Bank and back (&view= and &fy= or &from=&to=), so the way back returns to the same year, not the year under review */
  function carriedOf(search) {
    var query = new root.URLSearchParams(search || ''), out = '';
    ['view', 'fy', 'from', 'to'].forEach(function (key) { if (query.get(key)) out += '&' + key + '=' + encodeURIComponent(query.get(key)); });
    return out;
  }
  /** read the store from the page address: a page opened with ?acting=<store> works in that store's books; null when it carries none.
   * &role=auditor|adviser names the seat; with no &role (a typed, pasted or deep-linked address) the seat is the one the grant gives (confirmGrant). The address never grants anything. */
  function fromAddress(search) {
    var query = new URLSearchParams(search || '');
    var id = query.get('acting'), named = query.get('role');
    var entered = id ? enter({ id: id, name: '' }, named === 'auditor' ? 'auditor' : 'adviser') : null;
    if (entered) entered.seatNamed = named === 'auditor' || named === 'adviser';
    return entered;
  }
  /** a page call(method, path, body, headers) of its own (token + base): no acting header, the grant list is the firm's own */
  function grantCall(base, token) {
    return function (method, path, payload, extra) {
      return root.fetch(base + path, { method: method, cache: 'no-store', headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, extra || {}), body: payload ? JSON.stringify(payload) : undefined }).then(function (reply) {
        return reply.json().catch(function (e) { return { message: String(e && e.message) }; }).then(function (j) {
          if (!reply.ok) throw root.cbRefusalError ? root.cbRefusalError(reply, j) : new Error(j.message || 'API ' + reply.status);
          return j;
        });
      });
    };
  }
  /** the page opened with ?acting=<id> enters only when the firm holds a LIVE ADVISER grant on that id; the banner's name and the grant's posting come from the grant row, never from the address. false: not entered (context dropped) */
  function confirmGrant(base, token) {
    if (!context) return Promise.resolve(false);
    return root.CBBooksGrantApi.heldSplit(grantCall(base, token)).then(enterSeat);
  }
  /** the grants list answered: enter the seat this login's door gives (or the one the address names), or not at all */
  function enterSeat(split) {
    if (split.unread) throw Object.assign(new Error('the grant list could not be read'), { unread: true });
    var id = context.store.id, heldBy = split.live || {}, seats = (split.seats || {})[id] || {};
    var door = root.CBBooksGrantApi.doorsFor(split, id, ''), role = seatRole(door); /* the ONE seat rule: only a door this login may use (the server's may_use) */
    var grant = door.doors.indexOf(role) >= 0 ? seats[role] : null; /* a seat the address names must be a door this login may use */
    if (!grant) {
      context = null;
      return false;
    }
    context.role = role;
    context.store.name = grant.grantor_name || root.CBBooksGrantApi.withHeld([], heldBy, words)[0].name; if (root.CBClientBadge) root.CBClientBadge.remember(id, grant); /* the client header's masked number */
    context.posting = grant.posting || ''; context.seesCosts = grant.can_see_costs;
    showWorking();
    return true;
  }
  /** the seat: the address's own when it names one, else the seat this login's door gives (the adviser's, when both are open) */
  function seatRole(door) {
    if (context.seatNamed) return context.role === 'auditor' ? 'auditor' : 'adviser';
    return door.open || (door.doors.indexOf('adviser') >= 0 ? 'adviser' : 'auditor'); /* no &role on the address: the seat this login's door gives */
  }
  /** this store's grant lets the adviser POST (the owner chose adviser_posts); anything else prepares */
  function posts() {
    return !!context && context.role === 'adviser' && context.posting === 'adviser_posts';
  }
  /** LW25-15: the one name of the journal act, for the button, the menu, the sheet's tile and its title: it is prepared where the owner must say yes, written where the post is direct */
  function journalWords() { return words(context && context.role === 'adviser' && context.posting !== 'adviser_posts' ? 'Prepare a journal' : 'Write a journal'); }
  /** LW25-13: every way back reads alike: a quiet button, dark word, the arrow in the accent colour */
  function backWords(label) { return '<span class="ba-arr" aria-hidden="true">←</span> ' + (typeof root.esc === 'function' ? root.esc(label) : label); }
  /** BB-P1-2: this store's grant is owner_approves: the firm's bank lines are PROPOSED (the server holds them for the owner), never posted; the grant row decides, the page only says it first */
  function proposes() {
    return !!context && context.role === 'adviser' && context.posting === 'owner_approves';
  }
  /** the acting page shows only what is read and written through /api/books*: the tabs that call anything else are taken out of the menu, so no request outside it carries the store's header */
  var OWNER_SENTENCE = 'Only the owner may record this.';
  var TABS = ['daybook', 'periodend', 'ledgers', 'tb', 'pl', 'bs', 'dues', 'lock', 'overview'];
  var AUDITOR_TABS = ['daybook', 'periodend', 'ledgers', 'bank', 'bankbatch', 'overview', 'lock', 'gstclose', 'tb', 'pl', 'bs']; /* what an auditor opens on the books page, read only: the Bank, the Month lock, the tax return, the owner's Day book and Ledgers (ONE READ PATH: a statement figure leads to its entries on the owner's own route; the server's grant read list decides) and tb, pl and bs screens (ONEP-2 doors) */
  /** the Bank tab opens for an acting ADVISER (reads and posts through /api/books/bank/*, /events and /payments) and for an AUDITOR (reads only: bank/log and the kept statements; W15-71, every write control is left out) */
  const tabOpen = (tab) => roleOpens(context && context.role, tab);
  /** THE ONE answer to "does this acting seat open this books tab" (R8-18, P-E): the menu above and the client page's tab buttons (books-grant-view.js) both ask it, so a tab the seat may open is never hidden by a second rule. */
  function roleOpens(role, tab) {
    if (role === 'auditor') return AUDITOR_TABS.indexOf(tab) >= 0; /* the auditor's other reads are the network's own books view; here only what needs the books page, read only: the Bank, the Month lock and the tax return (F-73: GET /returns is on the grant's read list, peGstView shows a reader the return and never the Close card) */
    if (['bankrules', 'banktransfers', 'bankbatch'].indexOf(tab) >= 0) tab = 'bank'; /* an auditor cannot read the rules: AUDITOR_TABS has no line for them */
    if (tab === 'payables' && typeof root.bookForm === 'function' && ['dueslist', 'duesrow'].some((form) => root.bookForm(form))) return true; /* the new Dues page is the money owed to us: a seat that had both sides there keeps the supplier side */
    return TABS.indexOf(tab) >= 0 || ((tab === 'bank' || tab === 'gstclose') && role === 'adviser'); /* ONEP-1: the adviser reads the return on the owner's screen too (GET /returns is on the grant's read list; the close form stays the owner's) */
  }
  /** ACC-449 (api #1834): the FIRST address below is the client's tax registration, read only (GET, the server cuts it to the country, registered, number and basis; no write is ever let through here). CON-165: a firm seat reads the client's party list and one record (exactly these GETs: the CRM list and record and the two relationships picker lists, never the prefix /api/crm); the server decides, this only keeps the other CRM tabs from sending the header to routes that are closed */
  var PARTY_READS = [/^\/api\/governance\/country-setup\/?(\?.*)?$/, /^\/api\/crm\/parties\/?(\?.*)?$/, /^\/api\/crm\/parties\/(:id|[0-9a-f-]{36})\/?(\?.*)?$/i, /^\/api\/relationships\/(customers|suppliers)\/?(\?.*)?$/];
  /** SEC-117 (P1-3): the SOURCE DOCUMENT of an entry, read only: exactly GET /api/chits/<uuid> or the sheet's own address /api/chits/:id (guard() sees the address before the id is filled in; walk AU-R5 P1-4) and its ?with=; the server decides whether this chit is one of the granted books' sources, this only keeps every other chits path from carrying the header */
  var SOURCE_READ = /^\/api\/chits\/(:id|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?(\?.*)?$/i;
  /** 14 Dec 2026 (circle P1): the Day book's mark control (CBMark, acc.audit) reads and writes through exactly /api/marks and a mark's thread (GET, POST); the server decides who may set which mark. */
  var MARK_DOORS = /^\/api\/marks(\/(:id|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/messages)?\/?(\?.*)?$/i;
  function marksDoor(path, verb) { return MARK_DOORS.test(path) && (verb === 'GET' || verb === 'POST'); }
  function readDoor(path, verb) { return verb === 'GET' && (PARTY_READS.some(function (test) { return test.test(path); }) || SOURCE_READ.test(path)); }
  function mayCall(path, method) {
    if (!context || context.role === 'owner' || path.indexOf('/api/books') === 0) return true;
    var verb = method ? String(method).toUpperCase() : 'GET';
    return marksDoor(path, verb) || readDoor(path, verb);
  }
  /** no live grant for the store the address names: one sentence where the page is, the way back, nothing read */
  function refuseInPlace(unread) {
    var host = root.document.getElementById('content');
    if (!host) return root.location.replace('/network.html');
    host.innerHTML = '<div class="en-why" data-testid="' + (unread ? 'acting-unread' : 'acting-refused') + '"></div>';
    root.CBShell.readFailed(host.firstChild, { what: words('Your client list'), status: unread ? 0 : 403, retry: unread ? function () { root.location.reload(); } : null, back: { href: '/network.html', label: words('Back to My network') } });  if (root.paintRefusedMenu) root.paintRefusedMenu(); /* the page stops here: the menu is the firm's own, not grey bars */
  }
  /** the menu entry the address names (an auditor with none lands on Bank) */
  function openingScreen(menu) {
    var asked = String(root.location.hash || '').replace(/^#\/?/, '').split(/[/?]/)[0], hit = null;
    for (var i = 0; i < menu.length; i++) if (menu[i][0] === asked) hit = menu[i];
    if (!hit && context && context.role === 'auditor') hit = ['bank', 'Bank'];
    return hit;
  }
  /** the first second of a client's books, before the grant read answers: the screen's own word as the title and the page's skeleton rows, never the bare "Accounts" frame (first-impression W8; the grant read is untouched) */
  function paintOpening(menu) {
    var doc = root.document, title = doc && doc.getElementById('title'), host = doc && doc.getElementById('content');
    if (!title || !host) return;
    var hit = openingScreen(menu);
    if (hit) title.textContent = words(hit[1]);
    host.innerHTML = '<div class="bk-skel" aria-busy="true" data-testid="acc-opening"><i></i><i></i><i></i><i></i><i></i><i></i></div>';
  }
  /** the page's way in: only on a live adviser grant, then the menu is cut to the books tabs; false = not entered */
  function openPage(base, token, menu, groups) {
    if (!context) return Promise.resolve(true);
    paintOpening(menu);
    var unread = false;
    return confirmGrant(base, token).catch(function (e) {
      unread = !!(e && e.unread);
      if (typeof root.cblog === 'function') root.cblog('error', 'acting: the grant could not be read: ' + ((e && e.message) || e));
      return false;
    }).then(function (entered) {
      if (entered) {
        keepTabs(menu, groups);
        return true;
      }
      refuseInPlace(unread);
      return new Promise(function () {}); /* the page stops here: nothing of the client's books is read or drawn */
    });
  }
  /** a call outside /api/books* is refused here, before it is sent, while the page acts for a store */
  function guard(endpoint) {
    if (!mayCall(endpoint.p, endpoint.m)) throw new Error(words('This screen shows one client books only. Nothing was sent.'));
    return endpoint;
  }
  function opensOnBank(role) { return typeof root.bookForm === 'function' && root.bookForm('bankflow') && roleOpens(role, 'bank'); } /* FIN-263: a client opens on Bank for every firm seat that may read it */
  function firstTab() {
    return context && context.role === 'auditor' ? 'bank' : context && context.role !== 'owner' ? (opensOnBank(context.role) ? 'bank' : TABS[0]) : 'todo';
  }
  function keepTabs(menu, groups) {
    if (!context || context.role === 'owner') return;
    for (var i = menu.length - 1; i >= 0; i--) if (!tabOpen(menu[i][0])) menu.splice(i, 1);
    for (var g = groups.length - 1; g >= 0; g--) {
      groups[g][1] = groups[g][1].filter(tabOpen);
      if (!groups[g][1].length) groups.splice(g, 1);
    }
  }

  /* ── the banner: frozen at the top of every screen that acts for a store ── */
  function roleWord(role) {
    return root.CBRoles ? root.CBRoles.name(role) : words(role); /* FW4-06: the ONE role word (role-names.js, the server's copy once adopted), never spelled here */
  }
  function switchBox(stores) {
    if (!stores || stores.length < 2) return '';
    return (
      '<label class="ba-sr" for="ba_switch">' + esc(words('Switch client')) + '</label><select data-cbsid="NET006-S01" id="ba_switch" class="inp" data-testid="ba-switch" title="' + esc(words('Switch client')) + '">' +
      stores.map(function (item) {
        return '<option value="' + esc(item.id) + '"' + (String(item.id) === context.store.id ? ' selected' : '') + '>' + esc(item.name) + (item.country ? ' · ' + esc(String(item.country).toUpperCase()) : '') + (item.role ? ' (' + esc(roleWord(item.role)) + ')' : '') + '</option>';
      }).join('') + '</select>'
    );
  }
  /** l16 R4-2b: the client's books page (one level above a screen of the client's books): the network page opened on that client; the practice list is Home */
  function clientAddress(store, carry) {
    return '/network.html?open=' + encodeURIComponent(store.id) + (carry || '');
  }
  /** TSK004: this client was opened from the accountant's queue */
  function queued() { return !!(root.CBQueueBack && root.CBQueueBack.on()); }
  function clientName() { return esc((context && context.store && context.store.name) || ''); } /* FW4-06: the client's name, escaped, from the ONE place; the breadcrumb is its only visible spot (the way-back button names the level) */
  /** the breadcrumb on every client screen: Clients › <client> › <screen>. Clients leaves the client (to the practice list, Home); the client name is a link on a screen of the books, plain on the client's own page */
  function crumbs(screen, onScreen) {
    var actingTag = clientName();
    return (
      '<nav class="ba-crumbs" data-testid="ba-crumbs" aria-label="' + esc(words('Clients')) + '" title="' + actingTag + (screen ? ' › ' + esc(screen) : '') + '"><a href="' + (queued() ? root.CBQueueBack.href() : root.CBBooksActing.clientList) + '" data-testid="crumb-clients">' + esc(queued() ? words('My queue') : words('Clients')) + '</a> <span aria-hidden="true">›</span> ' +
      (onScreen ? '<a href="' + esc(clientAddress(context.store, carriedOf(root.location.search))) + '" data-testid="crumb-client">' + actingTag + '</a>' : '<span data-testid="crumb-client">' + actingTag + '</span>') +
      (screen ? ' <span class="ba-sep-page" aria-hidden="true">›</span> <span id="ba_screen" aria-current="page" data-testid="crumb-screen">' + esc(screen) + '</span>' : '') + '</nav>'
    );
  }
  /** W19: the header line's empty, named slot for the period control (W14/W8 fill it); it takes the free room and pushes the way back to the right */
  function periodSlot() { return '<span class="bv-slot" id="bv_period_slot" data-testid="bv-period-slot"></span>'; }
  /** the screen's name in the breadcrumb, when the screen changes without a repaint of the band */
  function setScreen(label) {
    var node = root.document.getElementById('ba_screen');
    if (node && label) node.textContent = label; var tag = label && root.document.querySelector && root.document.querySelector('#ba_band .bv-ro'); if (tag) tag.setAttribute('data-screen', label);
  }
  /** ONE way back per page (the owner, 27 Dec): it is the breadcrumb. The button below is not shown; only the statement pages' one-line head (books-head.js), which hides the breadcrumb, shows it as its arrow. It goes up ONE level: from a screen of the books to the client's page, from the client's page to the practice list */
  function backLabel(onScreen) {
    if (!onScreen && root.CBQueueBack && root.CBQueueBack.on()) return root.CBQueueBack.label(words); /* TSK004: he came from his queue, so the one way back says so */
    return onScreen ? words('Client') : words('Clients'); /* FW4-06: the level, never the client's name a second time (the crumb carries it) */
  }
  /** the banner's markup: who this is for, in which currency, a way to another store (when the firm holds more than one), the breadcrumb and the way back one level (screen: the screen's name; onScreen: this is a screen of the books page, not the client's own page) */
  function banner(stores, screen, onScreen, extra) {
    if (!context) return '';
    headerCss();
    var actingTag = context.role === 'auditor'
      ? '<span class="tag bv-ro" data-testid="bv-readonly" data-screen="' + esc(screen || '') + '">' + esc(words('read only')) + '</span>'
      : '<b class="bv-ro ba-acting" data-screen="' + esc(screen || '') + '" data-testid="ba-acting" title="' + esc(words('Acting for') + ' ' + context.store.name + (context.currency ? ', ' + context.currency : '')) + '"><span class="ba-sr">' + esc(words('Acting for')) + ' ' + esc(context.store.name) + (context.currency ? ', ' + esc(context.currency) : '') + '</span><span aria-hidden="true">' + esc(roleWord(context.role)) + (context.currency ? ' · ' + esc(context.currency) : '') + '</span></b>';
    return (
      '<div class="bv-band ba-band" id="ba_band" role="status" data-testid="ba-band">' + crumbs(screen, onScreen) + actingTag + (extra || '') + periodSlot() +
      '<span class="ba-tools">' + switchBox(stores) + '<button data-cbsid="NET006-B01" type="button" class="act quiet" id="ba_back" data-testid="ba-back" title="← ' + esc(backLabel(onScreen)) + '"><span class="ba-back-txt" data-testid="ba-back-txt">' + backWords(backLabel(onScreen)) + '</span></button></span></div>'
    );
  }
  /** ONE header line for a firm in a client's books (T6, first data by 20% / 30%): who and where, the date, the period and the way back on a single 28 px line; a phone's second line holds the screen pick and the period. Drawn once for both pages (network.html, accounts.html). */
  function headerCss() {
    var doc = root.document;
    if (!doc || doc.getElementById('ba-hdr-css')) return;
    var style = doc.createElement('style');
    style.id = 'ba-hdr-css';
    style.textContent =
      '.ba-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
      '.bv-band.bv-band{flex-wrap:nowrap;gap:0 8px;min-height:28px}.bv-band .ba-crumbs{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.bv-band .ba-crumbs,.ba-acting .ba-crumbs{display:flex;align-items:baseline;gap:0 4px}.ba-crumbs>*{flex:none}.ba-crumbs>[data-testid=crumb-client]{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}.ba-crumbs #ba_screen{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis}' +
      '.bv-band .ba-acting{font-size:13px;white-space:nowrap}.bv-band .bv-ctx{flex:none;flex-wrap:nowrap;white-space:nowrap}.bv-band .bv-slot{flex:1 1 0;min-width:120px}.bv-band .ba-tools{flex:0 1 auto;min-width:0;max-width:100%;flex-wrap:wrap;gap:6px}' +
      '.bv-band #ba_back{display:none}.bv-band .act.quiet,#bd_back,#bd_src_back{background:transparent;border-color:var(--line-3,#d8ccb0);color:var(--ink,#2a2418)}.ba-arr{color:var(--accent-text,var(--accent,#1f5f5b));margin-inline-end:2px}' +
      '@media (min-width:701px){.bv-band .ba-tools{flex-wrap:nowrap;flex:none}.bv-band .ba-tools #ba_back{flex:none}}.bv-band .ba-tools .act{flex:0 1 auto;min-width:0;max-width:min(260px,100%);overflow:hidden;display:inline-flex;align-items:center;justify-content:flex-start}.ba-tools .ba-back-txt{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:start}.bv-band #ba_switch{max-width:min(170px,100%);min-width:0;min-height:28px}.bv-band .bv-tabsel{display:none}.bv-band .bv-lock{flex:0 1 auto;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bv-marks{min-height:28px}.bv-marks .mk-bar{margin:0}.bv-dues-side{margin:0}.bv-dues-side>h3.sub{margin:8px 0 4px}.bv-dues-nil{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.bv-dues-nil>h3.sub{margin:8px 0 4px}' +
      '@media (max-width:700px){.bv-band.bv-band{flex-wrap:wrap;gap:4px 8px}.bv-band .ba-crumbs>.ba-sep-page,.bv-band .ba-crumbs>#ba_screen{display:none}.bv-band .ba-crumbs{flex:1 1 calc(100% - 210px);order:1;flex-wrap:wrap;white-space:normal;overflow:visible}.bv-band .ba-crumbs>[data-testid=crumb-client]{flex:0 1 auto;white-space:normal;overflow:visible;overflow-wrap:anywhere}.bv-band .bv-ro,.bv-band .ba-acting{order:2}.bv-band .bv-ro[data-screen]:not([data-screen=""])::before{content:attr(data-screen) " · "}.bv-band .ba-tools{order:3}' +
      '.ba-crumbs a{display:inline-flex;align-items:center;padding:13px 2px;margin:-13px -2px}.bv-band .bv-ctx{display:none}.bv-band #ba_switch{display:none}.bv-band .bv-lock{order:6;flex:1 1 100%}.bv-band .bv-tabsel{display:block;order:4;flex:1 1 45%;min-width:0}.bv-band .bv-slot{order:5;flex:1 1 45%;min-width:0}.bv-band .bv-tabsel .cbs,.bv-band .bv-slot .cbs{margin:0}.bv-band .bv-tabsel select,.bv-band .bv-slot select{width:100%;max-width:none}}';
    doc.head.appendChild(style);
  }
  /** wire the banner just drawn in `host`: Back, and the switch (a different store is entered, which clears the first one's drafts and caches, then the page repaints) */
  function wireBanner(host, handlers) {
    var back = host.querySelector('#ba_back');
    var box = host.querySelector('#ba_switch');
    if (root.CBUnsaved && root.CBUnsaved.holdLinks && host.querySelectorAll) root.CBUnsaved.holdLinks(host.querySelectorAll('.ba-crumbs a')); /* a filled form asks before the breadcrumb leaves it */
    if (back) back.onclick = function (event) { root.CBUnsaved.leave(function () { handlers.onBack(event); }); }; /* UNSAVED-LEAVE-2: typed words in a registered form ask first; Stay puts the switch back */
    if (box)
      box.onchange = function () {
        root.CBUnsaved.leave(function () { handlers.onSwitch(box.value, box.options[box.selectedIndex].text.replace(/ \([^)]*\)$/, '')); }, function () { box.value = context.store.id; });
      };
    if (root.CBTaxReg && root.CBTaxReg.paintBand) root.CBTaxReg.paintBand(host); /* ACC-449: the client's registration, read only, in the band */
  }

  /** this page acts for a store as the adviser */
  function isAdviser() { return !!context && context.role === 'adviser'; }
  /** an adviser's Save: POST /api/books-actions { store_id, kind: 'journal', body, client_ref, working_month } through the screen's own api; the journal's date is required; under the grant's adviser_posts the server posts it at once (state accepted, with its entry), otherwise it waits for review and the owner's accept */
  async function prepareJournal(api, tx, entry, month) {
    if (entry.event !== 'journal') throw new Error(tx('An accountant prepares journals. Pick Journal.'));
    if (!entry.date) throw new Error(tx('Give the journal its date.'));
    var journal = Object.assign({}, entry, { event: undefined, client_ref: undefined }); /* both leave with JSON */
    var made = await api('booksActionPrepare', { body: body({ kind: 'journal', body: journal, client_ref: entry.client_ref, working_month: month }) });
    return Object.assign({ prepared: true, posted: made.state === 'accepted' && !!(made.entry || made.entry_no) }, made);
  }
  /** the screen after an adviser's Save: posted (adviser_posts: the answer carries its entry) or prepared and waiting */
  function paintPrepared(host, acts, saved, tell, esc2) {
    var done = '<button data-cbsid="CMP004" class="en-btn pri" data-testid="en-done" onclick="enClose()">' + esc2(tell('Done')) + '</button>';
    if (saved.posted) {
      var no = saved.entry_no || (saved.entry && (saved.entry.entry_no || saved.entry.no)) || '';
      host.innerHTML = '<h3 data-testid="en-posted"><span class="en-ok">✓</span> ' + esc2(tell('Posted')) + ' ' + esc2(no) + '</h3><div class="en-why" style="border:0;margin-top:10px">' + esc2(tell('It is now in the books of')) + ' ' + esc2(context ? context.store.name : '') + '.</div>';
      acts.innerHTML = done;
      return;
    }
    host.innerHTML =
      '<h3 data-testid="en-prepared"><span class="en-ok">✓</span> ' + esc2(tell('Prepared, waiting for review')) + '</h3><div data-testid="en-prepared-ref" class="en-chip">' + esc2(saved.client_ref || '') + '</div>' +
      '<div class="en-why" style="border:0;margin-top:10px">' + esc2(tell('A colleague reviews it, then the owner accepts. It is not posted until then.')) + '</div>';
    acts.innerHTML = done;
  }
  /** a page opened to act for a store (accounts.html): the frozen banner under the header, the way back, and, when asked (?prepare=journal), the journal sheet that PREPARES; byId is the page's element finder, openSheet its entry opener, currency the shop's */
  function startPage(byId, openSheet, currency, labelOf) {
    if (!context) return;
    setCurrency(currency);
    var shell = byId('shell');
    var band = root.document.createElement('div');
    band.id = 'acting-band';
    band.setAttribute('data-testid', 'acting-band');
    band.innerHTML = banner(undefined, labelOf ? labelOf((root.location.hash || '').replace(/^#[/]?/, '').split('/')[0]) : '', true);
    if (context.role === 'auditor') band.setAttribute('data-readonly', 'true');
    shell.parentNode.insertBefore(band, shell.nextSibling);
    wireBanner(band, { onBack: function () { root.location.assign(clientAddress(context.store, carriedOf(root.location.search))); } });
    if (/[?&]prepare=journal/.test(root.location.search)) openSheet({ kind: 'journal' });  if (/[?&]back=journals/.test(root.location.search)) root.document.addEventListener('close', function (event) { if (event.target && event.target.id === 'entrysheet') root.location.assign('/network.html?journals=1#work'); }, true); /* + New journal: closing the sheet goes back */
  }
  /** the role a held grant gives on one store: an adviser grant acts, anything else reads */
  function roleOf(held, id) {
    return (held[String(id)] || {}).preset === 'adviser' ? 'adviser' : 'auditor';
  }
  /** EVERY client a firm holds a live grant on, with its role, for the banner's switch (one client: no switch is drawn).
   *  W4-14: a test shop never shows to a firm (the server's grantor_is_test; the client open now stays, so the list never loses where you are); each name carries its country beside it; one order (by name) */
  function clientStores(stores, held, openId) {
    return stores.filter(function (s) { var g = held[String(s.entity_id)]; return g && (g.grantor_is_test !== 'true' || String(s.entity_id) === String(openId)); }).map(function (s) {
      var g = held[String(s.entity_id)]; if (typeof CBClientBadge !== 'undefined') CBClientBadge.remember(s.entity_id, g);
      return { id: s.entity_id, name: g.grantor_name || s.name, country: g.grantor_country || '', role: roleOf(held, s.entity_id) };
    }).sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); });
  }
  /** the preview's "Only the owner may record this." does not stop an acting ADVISER: Save prepares (or posts under adviser_posts) through the actions door, not through POST /events */
  function refusals(list) {
    if (!isAdviser()) return list;
    return (list || []).filter(function (item) { return String(item && item.message ? item.message : item) !== OWNER_SENTENCE; });
  }
  /** one sentence out of the catalogue with its {holes} filled */
  function fill(sentence, holes) {
    var text = words(sentence);
    Object.keys(holes).forEach(function (key) { text = text.split('{' + key + '}').join(holes[key]); });
    return text;
  }
  /**
   * R8-04: the words naming the statement line an entry names (the api's bank_line { via, file_name, line_no, date, how }): "From bank line 6" (posted from it), "On bank statement <file>, line 7 · matched by
   * the same amount and date · 30 Oct" (accepted against it). Nothing is invented for a part the api left null. ONE wording for the shop's Day book and the practice door's entry panel (dayWords = the screen's own date words).
   */
  function bankLineWords(line, dayWords) {
    var lineNo = bankLineRow(line);
    if (line.via !== 'accepted') return lineNo != null ? fill('From bank line {n}', { n: lineNo }) : words('From a bank line');
    var head = line.file_name ? fill('On bank statement {file}', { file: line.file_name }) : words('On a bank statement'),
      parts = [head + (lineNo != null ? fill(', line {n}', { n: lineNo }) : '')],
      matchedBy = matchWords(line.how);
    if (matchedBy) parts.push(fill('matched by {how}', { how: matchedBy }));
    if (line.date) parts.push(dayWords ? dayWords(line.date) : line.date);
    return parts.join(' · ');
  }
  /** W-57: the statement row a bank link names, or null. A POSTED link's line_no is the entry's place among identical lines (the ref's -n), not its row (two different lines both read "line 1"), so it counts only as `place`, the row the api sends; an ACCEPTED link's line_no is the real row (:L<n>). */
  function bankLineRow(line) {
    if (line.place != null) return line.place;
    return line.via === 'accepted' ? line.line_no : null;
  }
  /** how a line was matched, in the Bank page's own words (its table, when that page's script is loaded); '' when none is known */
  function matchWords(how) {
    var table = typeof BKB_HOW !== 'undefined' ? BKB_HOW : null;
    return how && table && table[how] ? words(table[how]) : '';
  }
  /**
   * V2-03 (DECISIONS 3 Dec, Money & tax item 4): WHO MADE AN ENTRY, said ONE way on every screen that shows an entry (Day books, the practice door's entry panel, its "Made by" filter). Read ONLY
   * from the api's posted_by { name, role, firm } (api #1682): never made_by (an owner's is the COMPANY's name), never the till's source.by (a sign-in handle). role owner | staff | adviser | system;
   * an owner made-by is never said (ACC-501), a null name says the role alone; posted_by null = a row from before V2-03: "not recorded", never guessed; no posted_by key = the reader sends no stamp: nothing is said.
   */
  /** the shop's own name as the SIGN-IN says it: the token's display_name of an entity seat (a saved session may carry only the seat handle, never the name the api writes) */
  function signedInShop() {
    var token = typeof SESSION !== 'undefined' && SESSION ? SESSION.token : '',
      claims = token && typeof jwtPayload === 'function' ? jwtPayload(token) : null;
    return claims && claims.identity_type === 'entity' && claims.display_name ? String(claims.display_name).trim() : '';
  }
  /** is this name the shop's own (the session's, the client's while acting, the signed-in token's)? Kept for the bank sign-off (cap-bank-store, bank_rec_log: V2-03 follow-up); entry made-by words never ask it */
  function isShopName(name, shopName) {
    var seen = String(name || '').trim();
    return !!seen && [shopName, context && context.store && context.store.name, signedInShop()].some(function (own) {
      return !!own && seen === String(own).trim();
    });
  }
  function booksName() { var seen = typeof SESSION !== 'undefined' && SESSION ? SESSION : {}; return isFirm() ? context.store.name : seen.entity || (seen.role === 'entity' && seen.name) || signedInShop(); } /* whose books are on screen, by name: the client a firm works in, else this shop as the session or its sign-in token says it */
  var ROLE_WORDS = { owner: 'owner', staff: 'staff', adviser: 'adviser' };
  /** the stamp an entry carries → { said: false } when the reader sent none, else { known, system, name, role, firm } (pure) */
  function makerOf(entry) {
    if (!entry || typeof entry !== 'object' || !Object.prototype.hasOwnProperty.call(entry, 'posted_by')) return { said: false };
    var stamp = entry.posted_by;
    if (!stamp || !ROLE_WORDS[stamp.role] && stamp.role !== 'system') return { said: true, known: false };
    return { said: true, known: true, system: stamp.role === 'system', name: stamp.name ? String(stamp.name).trim() : '', role: stamp.role, firm: stamp.firm ? String(stamp.firm).trim() : '' };
  }
  /** a stamped person → "Pat Lee · Bayside Bookkeeping (adviser)", or with no name the role alone: "the staff" inside a sentence (lead 'the '), "Staff" for a filter option (lead ''); "(name not recorded)" is never said (ACC-501) (pure) */
  function personWords(maker, lead) {
    var seat = words(ROLE_WORDS[maker.role]);
    if (maker.name) return fill('{name} ({role})', { name: personAtFirm(maker.name, maker.role === 'adviser' ? maker.firm : ''), role: seat }); /* W-RH1-P1-9: the person at their firm is ONE spelling (personAtFirm) */
    return lead ? words(lead) + seat : seat.charAt(0).toUpperCase() + seat.slice(1);
  }
  function personAtFirm(name, firm) { var who = String(name || '').trim(), at = String(firm || '').trim(); return !who || who === at ? at || who : at ? who + ' · ' + at : who; } /* W-RH1-P1-9: ONE spelling of a person at their firm, 'Priya Shah · Coolabah Advisers'; one name when equal (a firm's owner sign-in) (pure) */
  /** the person part, for a "Made by" filter option (ui-copy 4 Dec): "Pat Lee (adviser, Bayside Bookkeeping)" · "Owner" · "Automatic" · "Not recorded"; '' when the reader sent no stamp */
  function madeByWho(entry) {
    var maker = makerOf(entry);
    if (!maker.said) return '';
    if (!maker.known) return words('Not recorded');
    return maker.system ? words('Automatic') : personWords(maker, '');
  }
  /** the sentence: "Made by Pat Lee (adviser, Bayside Bookkeeping)" · "Made by Ravi Kumar (staff)" · "Made automatically" · "Maker not recorded"; NOTHING when the owner made it (ACC-501: the owner's own entries carry no "made by"); inside a client's books " for <client>" follows */
  function madeByWords(entry) {
    var maker = makerOf(entry);
    if (!maker.said || maker.role === 'owner') return '';
    if (!maker.known) return entry.by_rule ? '' : words('Maker not recorded'); /* a rule's entry: its comment says how it came in */
    var client = context && context.role !== 'owner' && context.store && context.store.name ? fill(' for {client}', { client: context.store.name }) : '';
    return (maker.system ? words('Made automatically') : fill('Made by {name}', { name: personWords(maker, 'the ') })) + client;
  }
  /**
   * SEAT RULE (DISCIPLINES 3b, Fable walk AU R4 P2-6/P2-7): a control the server would refuse this seat is GREYED with this sentence, never drawn live.
   * An auditor's grant reads only (the grant's route list answers every write with GRANT_ROUTE_NOT_LISTED), so every write control asks here and greys itself.
   * '' = the seat may try (the server still decides). The Month lock does the same from the server's own per-month verdict.
   */
  function seatRefusal() {
    return context && context.role === 'auditor' ? words('Read only: an auditor cannot add or change entries.') : '';
  }
  /** the owner's chores and nags (close the day, customers overdue, bills to accept) are for the owner: a seat inside a client's books is shown none, and never a link to the firm's own till */
  function ownerChores() {
    return !context || context.role === 'owner';
  }
  /** a tab this page does not offer while acting for a client (the bank for neither role now; the books-only pages for both) */
  function hides(tab) {
    return !!context && context.role !== 'owner' && !tabOpen(tab);
  }
  /** what a hidden tab shows if it is reached by an address anyway: one sentence, nothing is read or sent */
  function hiddenView(host) {
    host.innerHTML = '<div class="en-why" data-testid="acting-hidden">' + esc(words('This page is not part of the client books you work in. Nothing was sent.')) + '</div>';
  }
  /** the refusal sentence names the real role */
  function refusedFor() {
    return words(context && context.role === 'adviser' ? 'This part of the books is not open to an accountant.' : 'This part of the books is not open to an auditor.');
  }

  /** may this grant write in the client's books: an accountant's access that is not read only (the one place that says it) */
  function mayWriteFor(grant) { return !!grant && grant.role === 'adviser' && grant.read_only !== true; }
  root.CBBooksActing = { clientList: '/network.html#work', /* the one address of a firm's client list: a view of the Network page (requirement 23) */ mayWriteFor: mayWriteFor, costsHidden: costsHidden, opensOnBank: opensOnBank, isFirm: isFirm, roleOpens: roleOpens, isShopName: isShopName, booksName: booksName, madeByWords: madeByWords, madeByWho: madeByWho, personAtFirm: personAtFirm, bankLineWords: bankLineWords, carriedOf: carriedOf, clientAddress: clientAddress, setScreen: setScreen, crumbs: crumbs, periodSlot: periodSlot, css: headerCss, isAdviser: isAdviser, posts: posts, journalWords: journalWords, backWords: backWords, proposes: proposes, confirmGrant: confirmGrant, openPage: openPage, guard: guard, firstTab: firstTab, keepTabs: keepTabs, mayCall: mayCall, prepareJournal: prepareJournal, paintPrepared: paintPrepared, startPage: startPage, roleOf: roleOf, clientStores: clientStores, refusals: refusals, hides: hides, seatRefusal: seatRefusal, ownerChores: ownerChores, postedByWords: madeByWords, hiddenView: hiddenView, refusedFor: refusedFor, enter: enter, leave: leave, current: current, headers: headers, tokenHeader: tokenHeader, authHeaders: authHeaders, body: body, onClear: onClear, setCurrency: setCurrency, addressOf: addressOf, auditAddressOf: auditAddressOf, fromAddress: fromAddress, banner: banner, wireBanner: wireBanner, figure: figure, postAsk: postAsk, ownStore: ownStore, grantCall: grantCall };
})(typeof window !== 'undefined' ? window : globalThis);
