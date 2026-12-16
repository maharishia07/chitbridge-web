/* cap-crm-chits.js — THE CHITS BEHIND THE HOME RAIL: In · Out · Stuck, stuck first (black-box H1 · H4 · H10).
 * Home's "24 in · 0 out · 21 stuck" must open the chits it counts. This is the smallest honest list of them: ONE read,
 * GET /api/facts/rail/chits — the SAME rows and the SAME overdue test the Home figures are counted from (lib/home-facts railScope),
 * so the stuck rows here number the stuck chip on Home. Only chits THIS shop holds a copy of are in it; a chit between two other
 * businesses cannot appear. It draws with CBList (the CRM's own list unit) and a row opens the chit sheet in place (openChitSheet);
 * the sheet's "Open page" lands on the chit PAGE below (#/chit/<id>) — the same painters, full-page (CRM2).
 * Nothing is computed here: the reason a chit is stuck is the server's sentence. A stuck row names its fix by opening the sheet,
 * whose action row offers only what this chit allows (accept · answer · close · cancel).
 * Route: CB CRM  #/chits?tab=stuck|in|out. Needs from cap-crm.js: CRM · crmNav · crmBar · crmGo · esc · tx · api · crmErrWords.
 *
 * OWNS      the chits behind the Home rail: In, Out, Stuck (chitsHome, chitPage, chitsLoad, chitsStuckCount, the CHITS state)
 * CALLED BY crm.html (<script src>, line 396) · cap-crm.js (crmRoute: chitsHome on #/chits, chitPage on #/chit/<id>; the nav badge reads CHITS and chitsStuckCount) · the doors that open the route: cap-mis.js (the Open and Stuck rows of its door table link to /crm.html#/chits and ?tab=in|out|stuck) and rail-bell.js (a bell chit opens /crm.html#/chits?open=<id>)
 * FLOW      GET /api/facts/rail/chits -> the list -> each value through fmtMoney in the row's own currency
 * CARD      03-crm-and-parties/home-rail-chits */
'use strict';

var CHITS = { items: [], state: 'loading', err: null, truncated: false, days: 7, api: null, gen: 0 };

/** the day a chit was filed, short (e.g. 05 Dec); the first ten characters as written when the locale cannot format it */
function chitsWhen(iso) {
  try {
    return (CBLocale.date(iso, { day: '2-digit', month: 'short' }) || '').trim();
  } catch (failure) {
    cbQuiet('chits: a date the locale could not format is shown as written', failure);
    return String(iso || '').slice(0, 10);
  }
}
/** the age on ONE line: "Today" / "1 d" / "12 d" (the column used to wrap "12 days old" over two lines) */
function chitsAge(chit) {
  var ageDays = Math.floor(Number(chit.age_days) || 0);
  return ageDays <= 0 ? tx('Today') : ageDays + ' ' + tx('d');
}
/** the chit's value in its own currency, escaped; a plain number when the currency cannot be formatted; '' when it has no value */
function chitsMoney(chit) {
  if (chit.value == null) return '';
  try {
    return esc(fmtMoney(Number(chit.value), chit.currency));
  } catch (failure) {
    cbQuiet('chits: a value the currency could not format is shown as a plain number', failure);
    return esc(String(chit.value));
  }
}
/** From <business> for an incoming chit, To <business> for an outgoing one (your own shop when it is self) */
function chitsWho(chit) {
  return (chit.tab === 'in' ? tx('From') : tx('To')) + ' ' + (chit.self ? tx('your own shop') : chit.who || tx('a business'));
}
/** the box body that says why a chit is stuck (the server's sentence) and what to do, or that nothing waits on the person */
function chitsWhyHtml(chit) {
  return (
    chit.stuck && chit.why
      ? '<div class="mc-r" data-testid="chits-why" style="align-items:flex-start;min-height:0"><span class="v" style="white-space:normal;color:var(--red-text,#8E3517)">' +
        esc(tx(chit.why)) +
        '</span></div><div class="mc-r sub" style="white-space:normal;min-height:0;margin-top:6px">' +
        esc(tx('Open it to answer, close or cancel it.')) +
        '</div>'
      : '<div class="mc-r sub" style="white-space:normal">' + esc(tx('Nothing is waiting on you here.')) + '</div>'
  );
}
/** the chit's mini-card (same shape as a party's): the chit · the amount · why it is stuck and what to do; then Open chit */
function chitsMini(chit) {
  var key = esc(chit.chit_id);
  return (
    '<div class="mc" data-testid="chits-mini-' +
    key +
    '">' +
    crmMiniBox(
      'mc-what',
      'Chit',
      [
        crmMiniRow('chit', '<b>' + esc(chit.subject || tx('A chit')) + '</b>'),
        crmMiniKV('Who', esc(chitsWho(chit))),
        crmMiniKV('Filed', esc(chitsWhen(chit.created_at)) + ' · ' + esc(chitsAge(chit)))
      ],
      'chits-mini-chit-' + key
    ) +
    crmMiniBox(
      'mc-money',
      'Amount',
      ['<div class="mc-big">' + (chitsMoney(chit) || '<span class="sub">—</span>') + '</div>', crmMiniKV('Direction', esc(chit.tab === 'in' ? tx('In') : tx('Out')))],
      'chits-mini-amount-' + key
    ) +
    crmMiniBox(
      'mc-last',
      chit.stuck ? 'Why it is stuck' : 'Where it stands',
      [
        chitsWhyHtml(chit)
      ],
      'chits-mini-why-' + key
    ) +
    '</div>'
  );
}
/** how many of the loaded chits are stuck (the nav badge and the notice read this) */
function chitsStuckCount() {
  return CHITS.items.filter(function (item) {
    return item.stuck;
  }).length;
}

/** reads the rail's chits (one call) into CHITS and repaints; a newer load makes an older answer a no-op */
async function chitsLoad() {
  var generation = ++CHITS.gen;
  CHITS.state = 'loading';
  chitsRefresh();
  try {
    var reply = await api('railChits');
    if (generation !== CHITS.gen) return;
    CHITS.items = Array.isArray(reply) ? reply : (reply && reply.items) || [];
    CHITS.truncated = !!(reply && reply.truncated);
    CHITS.days = (reply && reply.overdue_days) || 7; /* core.js unwrap() collapses a reply to its array when it carries no 'truncated' key */
    CHITS.state = 'ready';
    CHITS.err = null;
  } catch (failure) {
    if (generation !== CHITS.gen) return;
    CHITS.state = 'error';
    CHITS.err = failure;
  }
  crmNav('chits');
  chitsRefresh();
}
/** repaints the list when it is still on the page */
function chitsRefresh() {
  var listApi = CHITS.api;
  if (listApi && listApi.el && document.body.contains(listApi.el)) listApi.refresh();
}

/** the Chit column: the subject, with the Stuck tag when the chit is stuck */
function chitsColChit() {
  return {
    key: 'chit',
    label: 'Chit',
    prio: 1,
    w: 420,
    html: true,
    value: function (chit) {
      return chit.subject || chit.who || '';
    },
    cell: function (chit) {
      return (
        '<span class="pcell"><span class="nm">' +
        esc(chit.subject || tx('A chit')) +
        '</span>' +
        (chit.stuck ? ' <span class="tag late red" data-testid="chits-stuck-tag"><span aria-hidden="true">⚠</span> ' + esc(tx('Stuck')) + '</span>' : '') +
        '</span>'
      );
    }
  };
}
/** the first columns: Chit · From/To · In/Out */
function chitsColsWho() {
  return [
    chitsColChit(),
    {
      key: 'who',
      label: 'From · To',
      prio: 2,
      w: 260,
      value: function (chit) {
        return chitsWho(chit);
      },
      cell: function (chit) {
        return chitsWho(chit);
      }
    },
    {
      key: 'dir',
      label: 'In · Out',
      prio: 6,
      w: 90,
      value: function (chit) {
        return chit.tab === 'in' ? tx('In') : tx('Out');
      },
      cell: function (chit) {
        return chit.tab === 'in' ? tx('In') : tx('Out');
      }
    }
  ];
}
/** the Amount column: the chit's value in its own currency (a dash when it has none) */
function chitsColAmount() {
  return {
    key: 'val',
    label: 'Amount',
    prio: 5,
    w: 130,
    html: true,
    value: function (chit) {
      return chit.value == null ? '' : chit.value;
    },
    cell: function (chit) {
      return chitsMoney(chit) || '<span class="sub">—</span>';
    }
  };
}
/** the last columns: Age · Filed · Amount */
function chitsColsWhen() {
  return [
    {
      key: 'age',
      label: 'Age',
      prio: 3,
      w: 90,
      value: function (chit) {
        return chit.age_days;
      },
      html: true,
      cell: function (chit) {
        return '<span style="white-space:nowrap" data-testid="chits-age">' + esc(chitsAge(chit)) + '</span>';
      }
    },
    {
      key: 'when',
      label: 'Filed',
      prio: 4,
      w: 110,
      value: function (chit) {
        return chit.created_at || '';
      },
      cell: function (chit) {
        return chitsWhen(chit.created_at);
      }
    },
    chitsColAmount()
  ];
}
/** the list's columns: chit (with the Stuck tag) · From/To · In/Out · Age · Filed · Amount */
function chitsCols() {
  return chitsColsWho().concat(chitsColsWhen());
}
/** the list's filters: which tab (stuck, in, out, orders) and whose chits (the own shop's are off by default) */
function chitsFilters() {
  /* CRM is about parties: the shop's own counter sales, expenses and credit notes are off by default (a stuck one is never hidden) */
  return [
    {
      key: 'tab',
      label: tx('Show'),
      all: tx('Stuck, in and out'),
      options: [
        { v: 'stuck', label: tx('Stuck') },
        { v: 'in', label: tx('In') },
        { v: 'out', label: tx('Out') },
        { v: 'orders', label: tx('Orders') }
      ],
      match: function (chit, v) {
        return v === 'stuck' ? !!chit.stuck : v === 'orders' ? !!chit.open_order : chit.tab === v;
      }
    } /* orders = the ones Home's Orders card counts (the server flags them: the till's own list) */,
    {
      key: 'own',
      label: tx('Whose'),
      all: tx("Include your own shop's chits"),
      options: [{ v: 'party', label: tx('Only chits with another party') }],
      match: function (chit) {
        return !chit.own || !!chit.stuck;
      }
    }
  ];
}
/** the notice line above the list: too many to list, or how many are stuck (or that none is) */
function chitsNotices() {
  var stuckCount = chitsStuckCount(),
    out = [];
  if (CHITS.truncated) {
    out.push({ text: tx('This shop holds too many chits to list them here yet.'), cls: 'warn', tid: 'chits-truncated' });
    return out;
  }
  out.push({
    text: stuckCount
      ? stuckCount +
        ' ' +
        tx(stuckCount === 1 ? 'chit is stuck: open for more than' : 'chits are stuck: open for more than') +
        ' ' +
        CHITS.days +
        ' ' +
        tx('days. A chit is not a bill until it is accepted, so Dues, Waiting and Bills do not show it yet. Open one to answer, close or cancel it.')
      : tx('Nothing is stuck.'),
    cls: stuckCount ? 'warn' : '',
    tid: 'chits-note'
  });
  return out;
}

/** the chits list's head with notices, its loading/error state with Try again, and its empty message */
function chitsListStates() {
  return {
    head: function () {
      return { title: tx('Chits'), notices: CHITS.state === 'ready' ? chitsNotices() : [] };
    },
    state: function () {
      return CHITS.state;
    },
    error: function () {
      return crmErrWords(CHITS.err, 'your chits');
    },
    onRetry: function () {
      chitsLoad();
    },
    empty: { title: tx('Nothing open'), sub: tx('Every chit you hold has been answered or closed.') }
  };
}
/** the row action: Open chit (opens the chit sheet in place) */
function chitsRowActions() {
  return [
    {
      id: 'open',
      label: tx('Open chit'),
      icon: '↗',
      tid: 'chits-open',
      run: function (chit) {
        if (typeof openChitSheet === 'function') openChitSheet(chit.chit_id);
      }
    }
  ];
}
/** the CBList options of the chits list: rows, columns, search, filters (preset to `openTab`), what a row opens; its states come from chitsListStates */
function chitsListOptions(openTab) {
  return Object.assign(chitsListStates(), {
    key: 'rail-chits',
    t: tx,
    rows: function () {
      return CHITS.items;
    },
    id: function (chit) {
      return chit.chit_id;
    },
    rowTid: function (chit) {
      return 'chits-row-' + chit.chit_id;
    },
    columns: chitsCols,
    defaultCols: ['chit', 'who', 'age', 'val'],
    cardMax: 3,
    fill: false,
    search: function (chit) {
      return [chit.subject, chit.who].join(' ');
    },
    searchHint: tx('Subject or business'),
    filters: chitsFilters(),
    preset: { filt: openTab ? { tab: openTab, own: 'party' } : { own: 'party' } },
    onOpen: function (chit) {
      if (typeof openChitSheet === 'function') openChitSheet(chit.chit_id);
    },
    next: chitsMini,
    nextPending: chitsMini,
    actions: chitsRowActions()
  });
}
/** tear down the list a previous visit mounted; a failed teardown is recorded and the new list mounts anyway */
function chitsDestroyOld() {
  if (!(CHITS.api && CHITS.api.destroy)) return;
  try {
    CHITS.api.destroy();
  } catch (failure) {
    cbQuiet('chits: the old list was not torn down, the new one mounts anyway', failure);
  }
}
/** the tab a link asks for (stuck, in, out, orders), or null for the list's own default */
function chitsTabOf(params) {
  return params && /^(stuck|in|out|orders)$/.test(params.tab || '') ? params.tab : null;
}
/** O4: the Home bell sends a pressed row here (crm.html#/chits?open=<chit>) - the order opens to act on, over the list */
function chitsOpenFromLink(params) {
  if (params && /^[0-9a-f-]{36}$/i.test(params.open || '') && typeof openChitSheet === 'function') openChitSheet(params.open);
}
/** the #/chits screen: mounts the list (preset to the tab in the link) and loads it; ?open=<id> opens that chit's sheet over it */
function chitsHome(params, frame) {
  crmBar('<strong>' + esc(tx('Chits')) + '</strong>', '', true);
  var node = document.getElementById('screen');
  node.className = 'screen flush';
  node.innerHTML = '<div id="chits_list" data-testid="chits-list"></div>';
  chitsDestroyOld();
  CHITS.api = CBList.mount(document.getElementById('chits_list'), chitsListOptions(chitsTabOf(params)));
  if (frame) return;
  chitsLoad();
  chitsOpenFromLink(params);
}

/* ═══ THE CHIT PAGE (CRM2, 2026-10-13) — crm.html#/chit/<id>: where the sheet's "Open page" lands, never the workshop (docs/design/INDEX-NOT-APP.md).
   It is the chit sheet's own painters mounted full-page (CBSheet.mount, app/chit-sheet.js): header · lines · GST · total · tender · messages and
   files · history — no second painter, no money worked out here. The crumb leads back to Chits. O2C step 5 · invoice. */
/** the full-page chit (#/chit/<id>): the chit sheet's own painters, mounted in the page */
function chitPage(id, frame) {
  crmBar('<a href="#/chits" data-testid="chit-page-back">' + esc(tx('Chits')) + '</a> › <strong>' + esc(tx('Chit')) + '</strong>', '', false);
  var node = document.getElementById('screen');
  node.className = 'screen';
  node.innerHTML = '<div class="content"><div id="chit_page"></div></div>';
  if (frame || !window.CBSheet) return;
  CBSheet.mount(document.getElementById('chit_page'), id);
}
