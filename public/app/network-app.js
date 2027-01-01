/**
 * network-app.js — P2: NETWORK AS A SMALL APP (member view + Design tab). Athi, 2026-10-10: *"reuse Network lab … very easy."*
 *
 * OWNS      the Network small app: the three tabs (My network, Offers, Design), the member's In / Out choice on a brand's offer, and the design dry-run check; it computes nothing
 * CALLED BY public/network.html only (script tag network.html:83, CBNetworkApp.mount at network.html:118)
 * FLOW      mount(el, o) ──▶ load() reads GET /api/network-offers and the stores ──▶ paint() draws the tabs ──▶ paintMine | paintOffers | paintDesign ──▶ a choice or a check goes to the server, then reload()
 * CARD      04-network/network-app-member-view
 *
 * ACC-176 (books grant): a fourth section MY BOOKS (the member's "Who can see my books", books-grant-member.js) and, on My network, an "Open books" button on a store that holds a live grant for
 * this business (books-grant-view.js: read only). Both screens are theirs; this file only gives them its call(), its sheet and its CBList mount, and says which stores hold a grant.
 *
 * Three tabs on one page: MY NETWORK (the networks this store sits in, who its parent is, the stores it can see — a CBList) · OFFERS
 * (what each brand released to it, and whether it takes them — a CBList; In / Out are CBAction writes) · DESIGN (the builder's canvas,
 * shown for every login and greyed with the SERVER's sentence for one that may not design: GET /api/network-offers → may_design).
 * This file decides nothing about who may do what, and computes nothing: the server says what is in, what applies, what would break.
 *
 * REUSE (named in the PR): CBList (list-ctl.js) · CBAction (accounts-shell.js, M64) · GET /api/network-offers (the member half: networks,
 * membership, offers) · GET /api/network-design/stores · GET /api/network-design (the saved draft) · POST /api/network-design/validate
 * (the dry-run — the same plan() Build runs; posts nothing) · POST /api/network-offers/:id/choice. The builder itself stays in app.html
 * (cap-network.js) — the Design tab here READS the draft and CHECKS it; "Open the builder" goes there to change it.
 *
 *   CBNetworkApp.mount(el, { token, base, onEnded }) → { reload }
 */
(function (root) {
  'use strict';
  var N = { networks: [], notices: [], stores: [], may: { ok: false, why: null }, draft: undefined, el: null, o: {}, tab: 'mine', lists: {}, held: {}, ended: {}, seats: {}, opened: null };
  var STAND = { active: 'In', invited: 'Invited you', asked: 'You asked', requested: 'Asked', suspended: 'Paused', none: 'Not yet' };

  function T(s) { return typeof root.tx === 'function' ? root.tx(s) : s; }
  function $(id) { return root.document.getElementById(id); }

  /* ⭐ the endpoint registry — the ONE declaration shape (accounts-shell.js) the round-trip scanner reads
     (api tools/endpoint-usage.cjs): a call made any other way is invisible to the budget guard. */
  var EP = {
    nwValidate: { m: 'POST', p: '/api/network-design/validate' } // dry-run: what would break; posts nothing
  };
  function api(key, body) {
    var e = EP[key];
    return call(e.m, e.p, body);
  }
  function call(method, path, body, headers) {
    return root
      .fetch((N.o.base || '') + path, {
        method: method,
        cache: 'no-store',
        headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + N.o.token }, headers || {}),
        body: body ? JSON.stringify(body) : undefined
      })
      .then(function (reply) {
        return reply
          .json()
          .catch(function (failure) {
            if (root.cbQuiet) root.cbQuiet('network: the answer was not JSON', failure);
            return {};
          })
          .then(function (j) {
            if (reply.status === 401 && N.o.onEnded) N.o.onEnded(j);
            if (!reply.ok) {
              throw root.cbRefusalError ? root.cbRefusalError(reply, j) : new Error(j.message || 'API ' + reply.status); /* the server's words + its code and hint (books-grant-api.js may say the code in a plain sentence) */
            }
            return j;
          });
      });
  }

  /* ── the reads: the member half is ONE call (networks · offers · may_design) and the store list ONE more ── */
  function load() {
    return Promise.all([
      call('GET', '/api/network-offers'),
      call('GET', '/api/network-design/stores').catch(function () {
        return { stores: [] };
      }),
      root.CBBooksGrantApi.heldSplit(call)
    ]).then(noteLoad);
  }
  /** the three reads of load() into the page state: the store, the stores it can see, the grants it holds */
  function noteLoad(reply) {
    var grants = reply[2] || {},
      answer = reply[0] || {};
    N.held = grants.live || {};
    N.ended = grants.ended || {};
    N.seats = grants.seats || {};
    N.mine = grants.mine || null;
    N.firms = grants.firms || [];
    N.unread = !!grants.unread; /* the grant list could not be read: said as that, never as "Not in a network yet" */
    var storeBlock = answer.store || {};
    N.networks = storeBlock.networks || [];
    N.notices = storeBlock.price_notices || [];
    N.may = answer.may_design || N.may;
    N.stores = root.CBBooksGrantApi.withHeld((reply[1] && reply[1].stores) || [], Object.assign({}, N.ended, N.held), T);
  }
  function offers() {
    var out = [];
    N.networks.forEach(function (item) {
      (item.offers || []).forEach(function (o) {
        out.push(Object.assign({ brand: item.brand_name, brand_id: item.brand_id, policy: item.policy }, o));
      });
    });
    return out;
  }
  function stand(n) {
    return T(STAND[(n.membership && n.membership.state) || 'none'] || 'Not yet');
  }

  /* a firm seat (auditor / adviser, N.opened.role: the books-acting seat, no new check) reading a client's books has no use for the shop's own rail (My network, Offers, Design, Who can see my books):
     it is not drawn there, so the entry columns get the 232 px (first-impression W6); the way back is the "Clients" crumb and button in the client's own header */
  function fitRail() {
    var firm = !!(N.opened && N.opened.role && N.opened.role !== 'owner'), doc = root.document;
    if (!doc || !doc.documentElement) return;
    if (firm && !doc.getElementById('nw-rail-css')) {
      var railStyle = doc.createElement('style');
      railStyle.id = 'nw-rail-css';
      railStyle.textContent = 'html.nw-in-client #side{display:none!important}';
      doc.head.appendChild(railStyle);
    }
    doc.documentElement.classList.toggle('nw-in-client', firm);
  }
  /* ── frame of the page: the tab strip and the one place a tab draws ── */
  function tabButton(item) {
    var key = item[0];
    var on = N.tab === key;
    var state = (on ? ' on' : '') + (key === 'design' && N.may.ok === false ? ' no' : '');
    return '<button data-cbsid="NET001-B01" type="button" role="tab" class="nw-tab' + state + '" data-tab="' + key + '" data-testid="nw-tab-' + key + '" aria-selected="' + on + '">' + esc(item[1]) + '</button>';
  }
  /** → the tabs across the page; none where the side menu holds them */
  function tabStrip() {
    if (N.o.sidebar) return '';
    var tabs = [['mine', T('My network')], ['offers', T('Offers')], ['design', T('Design')], ['books', T('My books')]];
    return '<div class="nw-tabs" role="tablist" data-testid="nw-tabs">' + tabs.map(tabButton).join('') + '</div>';
  }
  function paint() {
    fitRail();
    N.el.innerHTML = tabStrip() + '<div class="nw-body" id="nw_body" data-testid="nw-body"></div><dialog class="sheet" id="nw_sheet" data-pop="POP119" data-testid="nw-sheet"></dialog>';
    Array.prototype.forEach.call(N.el.querySelectorAll('.nw-tab'), function (element) {
      element.onclick = function () {
        N.tab = element.getAttribute('data-tab');
        N.opened = null;
        paint();
      };
    });
    var node = $('nw_sheet');
    node.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeSheet();
    });
    node.addEventListener('click', function (e) {
      if (e.target === node) closeSheet();
    });
    ({ mine: paintMine, offers: paintOffers, design: paintDesign, books: paintBooks })[N.tab]($('nw_body'));
  }
  function sheet(html) {
    var node = $('nw_sheet');
    node.innerHTML = '<button data-cbsid="NET001-B02" type="button" class="mx" data-testid="nw-close" aria-label="' + esc(T('Close')) + '">✕</button>' + html;
    node.querySelector('.mx').onclick = closeSheet;
    if (!node.open) node.showModal();
  }
  function closeSheet() {
    var node = $('nw_sheet');
    try {
      node.close();
    } catch (_) { /* best effort: failing here changes nothing the user sees */ }
    node.innerHTML = ''; node.className = 'sheet';
  }
  function mountList(host, cfg) {
    if (N.lists[cfg.key]) {
      try {
        N.lists[cfg.key].destroy();
      } catch (_) { /* best effort: failing here changes nothing the user sees */ }
    }
    root.CBList.reset && root.CBList.reset(cfg.key);
    cfg.t = T;
    N.lists[cfg.key] = root.CBList.mount(host, cfg);
  }

  /* ── MY NETWORK ── */
  /** a client's books opened here, or the view "Bank against books": either takes the pane */
  function paintOther(host) {
    if (N.opened) { books.paintOpened(host); return true; }
    return !!root.CBNetworkBank && root.CBNetworkBank.paint(host, N, paint, call);
  }
  /** nothing to list: the read failed, or this shop is in no network yet */
  function paintNone(host) {
    if (N.unread) {
      host.innerHTML = '<div data-testid="nw-fail"></div>';
      return root.CBShell.readFailed(host.firstChild, { what: T('Your clients'), status: 0, retry: start });
    }
    if (firmSeat()) return paintNoClients(host);
    host.innerHTML = '<div data-testid="nw-none">' + emptyState('🤝', T('Not in a network yet'), esc(T('When a brand adds this shop to its network, it shows here.')) + firmsLine()) + '</div>' + booksDoor();
    if ($('nw_books_door')) $('nw_books_door').onclick = openBooksDoor;
  }
  /** an accounting or audit firm (the one reader, books-grant-asks firmSeat: the data says so) */
  function firmSeat() { return !!(root.CBBooksGrantAsks && root.CBBooksGrantAsks.firmSeat && root.CBBooksGrantAsks.firmSeat()); }
  /** a firm with no client yet: Add a client (only for who may: the owner; the server refuses anyone else) and what is waiting, by the strip the firm's Home already draws */
  function paintNoClients(host) {
    var kit = root.CBPracticeKit, may = kit.mayAddClient();
    var door = may
      ? root.ui.action('command', { mount: 'NET001-U01', verb: 'ADD', effect: 'none', tone: 'primary', label: '+ Add a client', testid: 'nw-add-client', onPress: function () { root.CBAddClient.open({ call: call, onSent: function () { kit.forgetWaiting(); reload(); } }); } })
      : '<div class="sub" data-testid="nw-add-owner">' + esc(T(root.CBAddClient.OWNER_ONLY)) + '</div>';
    host.innerHTML = '<div data-testid="nw-none">' + emptyState('🤝', T('No clients yet'), '') + '<div class="nw-acts">' + door + '</div>' + kit.waitingHTML() + '</div>' + booksDoor();
    kit.paintWaiting(host);
    if ($('nw_books_door')) $('nw_books_door').onclick = openBooksDoor;
  }
  function paintMine(host) {
    if (paintOther(host)) return;
    if (!N.networks.length && !N.stores.length) return paintNone(host);
    host.innerHTML = '<div class="nw-nets" data-testid="nw-nets">' + N.networks.map(netCard).join('') + '</div>' + booksDoor() + clientsHead() + root.CBBooksGrantApi.endedToggle(N.ended, N.showEnded, T) + '<div class="nw-list" id="nw_stores" data-testid="nw-stores"></div>';
    mountStores(); root.CBBooksGrantApi.wireEnded(host, N, paint);
    if ($('nw_books_door')) $('nw_books_door').onclick = openBooksDoor;
  }
  /** a shop with no network may still sit with an adviser firm: the empty page says so (Fable A12), instead of ignoring it */
  function firmsLine() {
    var names = (N.firms || []).filter(Boolean); if (!(N.firms || []).length) return '';
    var tell = names.length === 1 && typeof root.txf === 'function' ? root.txf('Your books are open to {firm}.', { firm: names[0] }) : T('Your books are open to your accountant.');
    return '<div class="sub" data-testid="nw-firms">' + esc(tell) + '</div>';
  }
  function openBooksDoor() {
    N.tab = 'books';
    paint();
  }
  /** RW3-16: a firm (it holds live received grants) heads its list with the view picker; "Who can see my books" is the owner's door */
  function clientsHead() {
    return Object.keys(N.held || {}).length ? (root.CBNetworkBank ? root.CBNetworkBank.picker('all') : '') : ''; /* the view picker is the heading */
  }
  /** the door to the member's own screen, "Who can see my books": always drawn: a shop linked to a firm only by a books grant sits in no network */
  function booksDoor() {
    return '<div class="nw-acts"><button data-cbsid="NET001-B05" type="button" class="act quiet" id="nw_books_door" data-testid="nw-books-door">' + esc(T('Who can see my books')) + '</button></div>';
  }
  /** one network this store sits in: the brand, where this store stands, who its parent is */
  function netCard(item) {
        return (
          '<div class="nw-net" data-testid="nw-net-' +
          esc(item.brand_id) +
          '"><b>' +
          esc(item.brand_name) +
          '</b> <span class="tag' +
          ((item.membership || {}).state === 'active' ? ' green' : ' amber') +
          '">' +
          esc(stand(item)) +
          '</span>' +
          '<div class="sub">' +
          esc(T('Your parent')) +
          ': ' +
          esc(item.brand_name) +
          '</div></div>'
        );
  }
  /** the store list's columns */
  function storeColumns() {
    var cols = [
      {
        key: 'name',
        label: T('Store'),
        prio: 1,
        w: 240,
        sort: 'name',
        html: true,
        value: function (s) {
          return s.name;
        },
        cell: function (s) {
          return '<b>' + esc(s.name) + '</b>' + (s.is_me ? ' <span class="tag">' + esc(T('You')) + '</span>' : '');
        }
      },
      {
        key: 'city',
        label: T('City'),
        prio: 2,
        w: 150,
        sort: 'city',
        cell: function (s) { return s.city || '—'; },
        value: function (s) { return s.city || ''; }
      },
      {
        key: 'km',
        label: T('Distance'),
        prio: 3,
        w: 110,
        sort: 'km',
        cell: function (s) { return s.km == null ? '—' : Math.round(s.km) + ' km'; },
        value: function (s) { return s.km == null ? '' : String(s.km); }
      },
      {
        key: 'purpose',
        label: T('What it does'),
        prio: 4,
        w: 240,
        cell: function (s) {
          return s.purpose || '—';
        },
        value: function (s) {
          return s.purpose || '';
        }
      },
      {
        key: 'books',
        label: T('Books'),
        prio: 1,
        w: 130,
        html: true,
        cell: books.booksCell,
        value: function (s) {
          return N.held[String(s.entity_id)] ? 'open' : '';
        }
      }
    ]; return root.CBBooksGrantApi.clientColumns(cols, N, T);
  }
  /** the store list's sort choices */
  function storeSorts() {
    return [
      {
        key: 'name',
        label: T('Name'),
        cmp: function (a, b) {
          return String(a.name).localeCompare(String(b.name));
        }
      },
      {
        key: 'city',
        label: T('City'),
        cmp: function (a, b) {
          return String(a.city || '').localeCompare(String(b.city || ''));
        }
      },
      {
        key: 'km',
        label: T('Distance'),
        cmp: function (a, b) {
          return (a.km == null ? 1e9 : a.km) - (b.km == null ? 1e9 : b.km);
        }
      }
    ];
  }
  /** the stores this login can see, as a CBList; a store that holds a live books grant gets "Open books" */
  function mountStores() {
    mountList($('nw_stores'), {
      key: 'network-stores',
      rows: function () {
        return root.CBBooksGrantApi.visible(N.stores, N.ended, N.showEnded);
      },
      id: function (s) {
        return s.entity_id;
      },
      rowTid: function (s) {
        return 'nw-store-' + s.entity_id;
      },
      defaultCols: 'top3', columns: storeColumns(),
      search: function (s) {
        return [s.name, s.city, s.purpose].join(' ');
      },
      sorts: storeSorts(),
      empty: { title: T('No stores to show') }
    });
    $('nw_stores').addEventListener('click', books.openBooksClick);
  }

  var books = root.CBNetworkBooks.create({ N: N, T: T, $: $, call: call, sheet: sheet, closeSheet: closeSheet, mountList: mountList, paint: function () { paint(); } });

  /* ── MY BOOKS: the member's "Who can see my books" ── */
  function parentsOf() {
    return N.networks
      .filter(function (item) {
        return (item.membership || {}).state === 'active';
      })
      .map(function (item) {
        return { id: item.brand_id, name: item.brand_name };
      });
  }
  function paintBooks(host) {
    root.CBBooksGrantMember.mount(host, { call: call, parents: parentsOf, ownStore: root.CBBooksActing.ownStore(N.o.token, T('Your books')), sheet: sheet, closeSheet: closeSheet, mountList: mountList, view: (function (v) { N.o.view = ''; return v; })(N.o.view) /* the Home card's door opens the requests once */, onBack: function () {
        N.tab = 'mine';
        paint();
      } });
  }

  /* ── OFFERS ── */
  function paintOffers(host) {
    host.innerHTML = '<div class="nw-list" id="nw_offers" data-testid="nw-offers"></div>';
    mountList($('nw_offers'), {
      key: 'network-offers',
      rows: offers,
      id: function (o) {
        return o.id;
      },
      rowTid: function (o) {
        return 'nw-offer-' + o.id;
      },
      defaultCols: 'top3', columns: [
        {
          key: 'name',
          label: T('Offer'),
          prio: 1,
          w: 240,
          sort: 'name',
          html: true,
          value: function (o) {
            return o.name;
          },
          cell: function (o) {
            return '<b>' + esc(o.name) + '</b>';
          }
        },
        {
          key: 'brand',
          label: T('From'),
          prio: 2,
          w: 180,
          sort: 'brand',
          cell: function (o) {
            return o.brand;
          },
          value: function (o) {
            return o.brand;
          }
        },
        {
          key: 'applies',
          label: T('At your counter'),
          prio: 3,
          w: 150,
          sort: 'applies',
          html: true,
          value: function (o) {
            return o.applies ? T('On') : T('Off');
          },
          cell: function (o) {
            return '<span class="tag' + (o.applies ? ' green' : '') + '">' + esc(o.applies ? T('On') : T('Off')) + '</span>';
          }
        },
        {
          key: 'until',
          label: T('Until'),
          prio: 4,
          w: 130,
          cell: function (o) {
            return o.until ? shopDay(o.until) : '—';
          },
          value: function (o) {
            return o.until || '';
          }
        }
      ],
      search: function (o) {
        return [o.name, o.brand].join(' ');
      },
      sorts: [
        {
          key: 'name',
          label: T('Offer'),
          cmp: function (a, b) {
            return String(a.name).localeCompare(String(b.name));
          }
        }
      ],
      onOpen: function (o) {
        openOffer(o);
      },
      empty: { title: T('No offers from your network yet') }
    });
  }
  function openOffer(o) {
    sheet(
      '<h2 data-testid="nw-offer-title">' +
        esc(o.name) +
        '</h2><div class="sub">' +
        esc(o.brand) +
        (o.live ? '' : ' · ' + esc(T('not live'))) +
        '</div>' +
        '<div class="nw-out" id="nw_out" data-testid="nw-out"></div><div class="nw-acts">' +
        '<button data-cbsid="NET002-B01" type="button" class="act" id="nw_in" data-testid="nw-offer-in">' +
        esc(T('Use this offer')) +
        '</button>' +
        '<button data-cbsid="NET002-B02" type="button" class="act quiet" id="nw_outb" data-testid="nw-offer-out">' +
        esc(T('Not for us')) +
        '</button></div>'
    );
    [
      ['nw_in', 'in', T('Now on at your counter.')],
      ['nw_outb', 'out', T('Turned off at your counter.')]
    ].forEach(function (item) {
      $(item[0]).onclick = function () {
        root.CBAction.run(
          $(item[0]),
          function () {
            return call('POST', '/api/network-offers/' + encodeURIComponent(o.id) + '/choice', { choice: item[1] });
          },
          {
            key: 'nw-choice-' + o.id,
            failed: T("Couldn't save that"),
            out: 'nw_out',
            outcome: function () {
              $('nw_out').textContent = item[2];
              load().then(function () {
                if (N.tab === 'offers') paint();
              });
            }
          }
        );
      };
    });
  }

  /* ── DESIGN: the builder's canvas, read + checked here; changed in the builder. Greyed with the server's sentence when this login may not. ── */
  function paintDesign(host) {
    var no = N.may.ok === false;
    host.innerHTML =
      '<div class="nw-design" data-testid="nw-design">' +
      (no ? '<div class="nw-why" data-testid="nw-design-why">' + esc(N.may.why || T('This login cannot design a network.')) + '</div>' : '') +
      '<div class="nw-tree" id="nw_tree" data-testid="nw-tree"><div class="loadwrap"><span class="spin"></span> ' +
      esc(T('Loading')) +
      '</div></div>' +
      '<div class="nw-out" id="nw_dout" data-testid="nw-check-out"></div><div class="nw-acts">' +
      '<button data-cbsid="NET003-B01" type="button" class="act" id="nw_check" data-testid="nw-check"' +
      (no ? ' disabled aria-disabled="true"' : '') +
      ' title="' +
      esc(no ? N.may.why || '' : T('See what would break — nothing is made')) +
      '">' +
      esc(T('Check this design')) +
      '</button>' +
      (no
        ? '<span class="act quiet" aria-disabled="true" data-testid="nw-builder">' + esc(T('Open the builder')) + '</span>'
        : '<a class="act quiet" href="/app.html#/network" data-testid="nw-builder">' + esc(T('Open the builder')) + '</a>') +
      '</div></div>';
    if (!no)
      $('nw_check').onclick = function () {
        check();
      };
    (N.draft !== undefined
      ? Promise.resolve()
      : call('GET', '/api/network-design').then(
          function (reply) {
            N.draft = reply.draft || null;
          },
          function () {
            N.draft = null;
          }
        )
    ).then(function () {
      drawTree();
    });
  }
  function drawTree() {
    var node = $('nw_tree');
    if (!node) return;
    var nodes = (N.draft && N.draft.nodes) || [];
    if (!nodes.length) {
      node.innerHTML =
        '<div class="empty"><div class="t">' +
        esc(T('No design yet')) +
        '</div><div>' +
        esc(T('Draw a network in the builder, then check it here.')) +
        '</div></div>';
      return;
    }
    function kids(key, depth) {
      return nodes
        .filter(function (item) {
          return (item.parent_key || null) === (key || null) && (key || item.root);
        })
        .map(function (item) {
          return (
            '<div class="nw-node" style="padding-inline-start:' +
            depth * 18 +
            'px" data-testid="nw-node-' +
            esc(item.key) +
            '"><b>' +
            esc(item.name || '—') +
            '</b> <span class="tag">' +
            esc(item.owned === false ? T('Partner') : T('Own')) +
            '</span></div>' +
            kids(item.key, depth + 1)
          );
        })
        .join('');
    }
    node.innerHTML =
      kids(null, 0) ||
      nodes
        .map(function (item) {
          return '<div class="nw-node"><b>' + esc(item.name || '—') + '</b></div>';
        })
        .join('');
  }
  function check() {
    root.CBAction.run(
      $('nw_check'),
      function () {
        return api('nwValidate', {});
      },
      {
        key: 'nw-check',
        failed: T("Couldn't check the design"),
        out: 'nw_dout',
        outcome: function (check) {
          var out = $('nw_dout');
          out.setAttribute('data-tone', check.ok ? 'ok' : 'error');
          out.textContent = check.says || '';
          var breakRows = (check.breaks || [])
            .map(function (x) {
              return '<li data-testid="nw-break"><b>' + esc(x.name) + '</b> — ' + esc(x.reason) + '</li>';
            })
            .join('');
          var noteRows = (check.notes || [])
            .map(function (x) {
              return '<li>' + esc(x) + '</li>';
            })
            .join('');
          if (breakRows || noteRows) out.insertAdjacentHTML('afterend', '<ul class="nw-breaks" data-testid="nw-breaks">' + breakRows + noteRows + '</ul>');
        }
      }
    );
  }

  function paintFail(failure) {
    N.el.innerHTML = '<div data-testid="nw-fail"></div>';
    root.CBShell.readFailed(N.el.firstChild, { what: T('Your network'), status: failure && failure.status, retryAfter: failure && failure.retryAfter, detail: failure && failure.status === 403 ? failure.message : '', retry: start });
  }
  function start() {
    N.el.innerHTML = '<div class="loadwrap"><span class="spin"></span> ' + esc(T('Loading')) + '</div>';
    return load().then(paint, paintFail).then(openFromLink);
  }
  /** l16 firm-dash: the practice list's "Open books" links here with ?open=<client>; a client this firm holds a live grant for opens at once (the seat chooser as ever), anything else is ignored */
  function openFromLink() {
    var id = null;
    try { id = new root.URLSearchParams(root.location.search).get('open'); } catch (failure) { if (root.cbQuiet) root.cbQuiet('network:open', failure); }
    if (!id || N.openedFromLink === id || !N.held[id]) return;
    N.openedFromLink = id;
    N.cameFromHome = true; /* fix1117 F1: opened from the practice Home's link, so "← Clients" returns there */
    N.view = new root.URLSearchParams(root.location.search).get('view') || '';
    N.period = root.CBPeriodPick.fromAddress(root.location.search);
    books.openSeat(id, N.held[id].grantor_name || T('this store'), { view: N.view, period: N.period }); /* the address already names this client and screen: no new history entry, and the seat choice never clears them */
  }
  function reload() {
    return load().then(paint, paintFail);
  }
  function go(tab) {
    if (N.tab !== tab || N.opened) {
      N.tab = tab;
      N.opened = null;
      if (N.el.querySelector('#nw_body')) paint();
    }
  } /* the page's sidebar picks the section; the in-page tab strip is for a page without one */
  function mount(el, o) {
    N.el = el;
    N.o = o || {};
    if (!N.meBound && root.document && root.document.addEventListener) { N.meBound = true; root.document.addEventListener('cb:me', function () { if (N.el.querySelector('[data-testid="nw-none"]') && firmSeat() && !N.el.querySelector('[data-testid="nw-add-client"],[data-testid="nw-add-owner"]')) paint(); }); } /* /me says "a firm" after the first paint */
    if (N.o.tab) N.tab = N.o.tab;
    if (!N.popBound && root.addEventListener) { N.popBound = true; root.addEventListener('popstate', books.onPop); }
    start();
    return { reload: reload, go: go };
  }
  root.CBNetworkApp = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
