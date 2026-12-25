/* app/cap-books-tree.js — CB ACCOUNTS: the Ledgers tab tree: bands, groups, ledgers and the parties under a control account. Split out of cap-books.js, code moved verbatim; nothing is added up here — every figure is the server's.
 * OWNS      the ledger tree: bkBalances · bkShort · bkLtBal · bkLtParties · bkLtPrefs* · bkLtNodes · bkLtTreeHTML · bkLtHeadHTML · bkLtShown · bkBalances · bkLtBalReload · bkLtTreePaint · bkLtFocus · bkLtPaneHTML
 * CALLED BY public/accounts.html (script tag, after cap-books.js) · app.html CAP_WITH books; its functions are global and are called by cap-books.js at run time
 * FLOW      Ledgers tab → bkLedgers (cap-books.js) → bkBalances (the ONE trial-balance read) → bkLtNodes → bkLtTreeHTML → bkLtTreePaint
 * CARD      16-finance/cb-finance
 */
'use strict';
/* bkDayBefore: the one copy is in cap-books.js, which every page that loads this file also loads */
/** one trial-balance row's two carried totals as one comparable word ("dr/cr", minor units) */
function bkTotalsWord(row) {
  return String(row.dr_minor || 0) + '/' + String(row.cr_minor || 0);
}
/** the opening read's totals by ledger code, or null when that read did not come back */
function bkOpeningTotals(opened) {
  if (!opened || !opened.rows) return null;
  var totals = {};
  opened.rows.forEach(function (row) {
    totals[String(row.code)] = bkTotalsWord(row);
  });
  return totals;
}
/**
 * ⭐ THE TREE'S FIGURES (ACC-367, W15-105/106): the trial balance AS AT the period's end gives every ledger's balance ("Balance at <date>"), and the same read AS AT the day before the period starts
 * says which ledgers MOVED in it: a ledger has activity when its Dr or Cr total is not the one it had at the opening — two carried totals compared, nothing added up here.
 * Two reads in all, never one per row. A failed opening read leaves `act` null: the tree then shows every ledger rather than hiding any.
 */
async function bkBalances(range) {
  var period = range || bkRange('lg'),
    asOf = period.to || bkToday();
  var reads = await Promise.all([
    api('booksTB', { query: { asOf: asOf } }),
    api('booksTB', { query: { asOf: bkDayBefore(period.from || asOf) } }).catch(function (failure) {
      toast(cbRefusalSaid(failure, tx('Could not be read'))); return bkQuiet('balances-opening', failure, null); /* the opening comparison is left out, and said */
    })
  ]);
  var reply = reads[0],
    before = bkOpeningTotals(reads[1]),
    map = {},
    moved = null;
  ((reply && reply.rows) || []).forEach(function (x) {
    map[String(x.code)] = CBUiMoney.wholeOp('diffWhole', x.dr_minor || 0, x.cr_minor || 0, reply.currency); /* the answer's own currency: none → no figure */
    if (before) {
      moved = moved || {};
      if (before[String(x.code)] !== bkTotalsWord(x)) moved[String(x.code)] = true;
    }
  });
  return { map: map, cur: reply && reply.currency, asOf: asOf, act: before ? moved || {} : null };
}
/** the tree's figures again for the period now chosen (a step, a preset, a Back from a return): the same two reads, then the tree repaints */
async function bkLtBalReload() {
  try {
    BK.lt.bal = await bkBalances(bkRange('lg'));
  } catch (failure) {
    bkFailedRead('balances-reload', failure, tx('Could not read the balances for this period.'), {});
  }
  bkLtTreePaint();
}
/**
 * ⭐ THE SHORT NAME (docs/design/ledgers-page README, "Anything else I'd change" #2): what a name is called where a long one would wrap.
 * The API's own `short_name` when it sends one; else the official name WITHOUT its trailing bracket ("Customers (Sundry Debtors)" → "Customers")
 * and with its legal form shortened ("Private Limited" → "Pvt Ltd"). DISPLAY ONLY — never stored, never sent; the full name is the
 * tooltip, and stays on bills and in CB CRM.
 */
function bkShort(source, name) {
  var shortName = source && (source.short_name || source.short);
  if (shortName) return String(shortName);
  var text = String(name == null ? '' : name).trim();
  var trimmed = text
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\bPrivate Limited\b/i, 'Pvt Ltd')
    .replace(/\bLimited\b/i, 'Ltd')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return trimmed || text;
}
/** a ledger's figure in the tree: "₹12,400.00 Dr" — from the ONE trial-balance read; "—" when the trial balance does not list it, never a made-up nil */
function bkLtBal(code) {
  var list = BK.lt.bal;
  if (!list) return '';
  var v = list.map[code];
  if (v === undefined || v === null) return '<span class="am nil" data-testid="bal-' + esc(code) + '" title="' + esc(tx('Not on the trial balance')) + '">—</span>';
  var over = v < 0 && BK_CASHBANK.test(String(code)); /* a bank or cash ledger on the credit side is overdrawn: said in words, never left as "Cr" (W15-104) */
  return '<span class="am' + (v ? '' : ' nil') + (over ? ' over' : '') + '" data-testid="bal-' + esc(code) + '"' + (over ? ' title="' + esc(tx('Overdrawn: more has gone out than came in')) + '"' : '') + '>' + (v ? esc(bkDrCr(v, list.cur)) + (over ? ' ' + esc(tx('overdrawn')) : '') : '—') + '</span>';
}
/** the parties of a control account, from the one /dues read, ordered by party no (the ledger's key on screen) */
function bkLtParties(ctrl) {
  return Object.keys(BK.dues || {})
    .map(function (item) {
      return BK.dues[item];
    })
    .filter(function (item) {
      return bkDuesSide(item) === BK_CTRL[ctrl].side;
    })
    .sort(function (first, second) {
      return String(first.party_no || '').localeCompare(String(second.party_no || ''), undefined, { numeric: true });
    });
}
function bkPartyShort(id, fallback) {
  var d = id && BK.dues && BK.dues[id];
  return bkShort(d, (d && d.name) || fallback || '');
}
/** the last month end both sides agreed (the API sends it per party when the monthly agreement runs); nothing is drawn without it */
function bkAgreedTo(o) {
  var v = o && (o.agreed_to || o.agreedTo);
  return v ? String(v).slice(0, 10) : '';
}

/* ── what a person chose here is remembered on this device, per person: the tree's width, what is folded, the last ledger ──
   (the API has no `ledgers` preference kind yet — CBPrefs would carry it across devices; listed in the PR) */
function bkLtPrefKey() {
  var s = (typeof SESSION !== 'undefined' && SESSION) || {};
  return 'cb_lt.' + (s.entityId || s.entity || '') + '.' + (s.bridgeId || s.name || '');
}
/* apply a saved preferences object to the tree's state, keeping only well-formed parts */
function bkLtPrefsApply(saved) {
  if (saved.open && typeof saved.open === 'object') BK.lt.open = saved.open;
  if (typeof saved.w === 'number') BK.lt.w = Math.max(240, Math.min(520, saved.w));
  if (typeof saved.folded === 'boolean') BK.lt.folded = saved.folded;
  if (saved.last && saved.last.code) BK.lt.last = saved.last;
}
/* read the ledger tree's saved preferences once from localStorage */
function bkLtPrefsRead() {
  if (BK.lt.prefs) return;
  BK.lt.prefs = true;
  var saved = typeof cbStoreRead === 'function' ? cbStoreRead(bkLtPrefKey(), null, { json: true, where: 'ledger-prefs' }) : null;
  bkLtPrefsApply(saved || {});
}
/** remembers on this device which ledger groups are open, the column widths, the folded groups and the last ledger picked */
function bkLtPrefsSave() {
  var picked = BK.lt.sel;
  try {
    localStorage.setItem(
      bkLtPrefKey(),
      JSON.stringify({ open: BK.lt.open, w: BK.lt.w, folded: BK.lt.folded, last: picked ? { code: picked.code, party: picked.party || null } : BK.lt.last || null })
    );
  } catch (failure) {
    bkQuiet('ledger-prefs-write', failure);
  }
}
function bkLtFolded() {
  if (BK.lt.over) return false;
  return BK.lt.folded == null ? typeof window !== 'undefined' && window.innerWidth <= 1200 : !!BK.lt.folded;
}
/** on a narrow laptop (pane ≤ 1100 px) the tree comes back OVER the list for one pick, never beside it: the list keeps the width its tools row needs, so the head stays within 20% */
function bkLtOverlay() {
  var e = document.getElementById('bk_lt');
  return !!e && e.clientWidth > 620 && e.clientWidth <= 1100;
}
function bkLtNarrow() {
  var e = document.getElementById('bk_lt');
  return !!e && e.clientWidth > 0 && e.clientWidth <= 620;
}

/* ── the tree: bands → groups → ledgers → parties, ONE line per node, the figure in one aligned column ── */
function bkLtOpenNow(id, def) {
  if (String(BK.lt.tq || '').trim()) return true;
  var kept = BK.lt.open[id];
  return kept === undefined ? def : !!kept;
}
function bkLtSet(id, open) {
  BK.lt.open[id] = !!open;
  bkLtPrefsSave();
}
function bkLtLedgerNode(acct, parties) {
  return { t: 'ledger', id: 'L:' + acct.code, code: acct.code, name: acct.short || bkShort(null, acct.name), full: acct.name, ctrl: !!BK_CTRL[acct.code], parties: parties || [] };
}
/** the find box's test: true when no text is typed or the joined words contain it */
function bkLtHit(query) {
  return function () {
    return !query || Array.prototype.slice.call(arguments).join(' ').toLowerCase().indexOf(query) >= 0;
  };
}
/** one control ledger's party nodes */
function bkLtPartyNodes(entry, list) {
  return list.map(function (element) {
    return {
      t: 'party',
      id: 'P:' + element.party_id,
      party: element.party_id,
      ctrl: entry.code,
      name: bkShort(element, element.name),
      full: bkPartyLabel(element.party_id, element.name),
      fig: Number(element.balance_minor || 0),
      ok: !!bkAgreedTo(element)
    };
  });
}
/** the ONE search rule for a ledger: its number's beginning, or any part of its name (the tree's find box and the title's switch box) */
function bkLtLedgerHit(entry, query, matches) {
  return String(entry.code).indexOf(query) === 0 || matches(entry.name, bkShort(entry, entry.name));
}
/** a band's control ledgers (always listed, with their parties) that the find box keeps */
function bkLtCtrlKids(item, query, matches) {
  var kids = [];
  item.ctrl.forEach(function (entry) {
    var all = bkLtParties(entry.code),
      self = !query || bkLtLedgerHit(entry, query, matches);
    var matched = all.filter(function (element) {
      return matches(element.party_no, element.name, bkShort(element, element.name));
    });
    if (query && !self && !matched.length) return;
    kids.push(bkLtLedgerNode(entry, bkLtPartyNodes(entry, self && !matched.length ? all : matched)));
  });
  return kids;
}
/** a band's ledger groups that the find box and the activity switch keep */
function bkLtGroupKids(item, query, matches) {
  var kids = [];
  item.groups.forEach(function (group, groupIndex) {
    var list = group.accts.filter(function (entry) {
      if (query) return bkLtLedgerHit(entry, query, matches); /* a search finds a hidden ledger too (W15-106) */
      return bkLtShown(entry.code);
    });
    if (!list.length) return;
    kids.push({
      t: 'grp',
      id: 'G:' + item.id + '/' + groupIndex,
      name: tx(group.title),
      tid: 'lt-group-' + group.title,
      kids: list.map(function (entry) {
        return bkLtLedgerNode(entry);
      })
    });
  });
  return kids;
}
/** the nodes the person sees — the find box filters them as they type (a code finds its ledger: "6010" finds Rent; a name finds a ledger or a party) */
function bkLtNodes() {
  var query = String(BK.lt.tq || '')
      .trim()
      .toLowerCase(),
    out = [],
    matches = bkLtHit(query);
  (BK.lt.model || []).forEach(function (item) {
    var kids = bkLtCtrlKids(item, query, matches).concat(bkLtGroupKids(item, query, matches));
    if (kids.length) out.push({ t: 'band', id: 'B:' + item.id, name: tx(item.title), tid: 'lt-band-' + item.id, kids: kids });
  });
  return out;
}
/** the "With activity" switch: a ledger that moved in the period shows, one that did not hides until "All ledgers"; the open one always shows; without the opening read nothing hides */
function bkLtShown(code) {
  return BK.lt.all || bkLtActive(code);
}
/** did the ledger move in the period shown; with no opening read every ledger counts */
function bkLtMoved(code) {
  var balances = BK.lt.bal;
  return !balances || !balances.act || !!balances.act[String(code)];
}
/** the ONE 'with activity' rule (the tree and its count both ask it): moved in the period, or the open ledger */
function bkLtActive(code) {
  var sel = BK.lt.sel;
  return bkLtMoved(code) || !!(sel && !sel.party && sel.code === String(code));
}
/** the two counts of the switch: NOPR9 R5#17 one count, read from the SAME ledgers bkLtNodes lists: the control accounts (always listed, with their parties) count as ledgers, and 'with activity' asks bkLtShown, the rule the tree itself uses (so the open ledger counts too; before, '14' stood over 16 listed) */
function bkLtCounts() {
  var total = 0,
    active = 0;
  (BK.lt.model || []).forEach(function (band) {
    total += band.ctrl.length; /* sum-ok: a count of control accounts, no money */
    active += band.ctrl.length;
    band.groups.forEach(function (g) {
      g.accts.forEach(function (a) {
        total++;
        if (bkLtActive(a.code)) active++;
      });
    });
  });
  return { total: total, active: active };
}
/** the head of the tree: what its figures are ("Balance at 18 Nov 2026") and the switch "With activity · n | All ledgers · n" */
function bkLtHeadHTML() {
  var figures = BK.lt.bal;
  if (!figures) return '';
  var counts = bkLtCounts(),
    on = !BK.lt.all && !!figures.act,
    segment = function (id, word, count, pressed, cbsid) {
      return (
        '<button data-cbsid="' + cbsid + '"' + bkMountAttribute('CMP042') + ' type="button" class="lt-seg' + (pressed ? ' on' : '') + '" data-lt="' + id + '" data-testid="lt-' + id + '" aria-pressed="' + pressed + '">' +
        esc(tx(word)) + ' · ' + count + '</button>'
      );
    };
  return (
    '<div class="lt-asof" data-testid="lt-asof">' + esc(txf('Balance at {date}', { date: bkDate(figures.asOf) })) + '</div>' +
    (figures.act
      ? '<div class="lt-segs" role="group" aria-label="' + esc(tx('Which ledgers')) + '" data-testid="lt-segs">' +
        segment('act-on', 'With activity', counts.active, on, 'CMP042-B26') +
        segment('act-all', 'All ledgers', counts.total, !on, 'CMP042-B27') +
        '</div>'
      : '')
  );
}
function bkLtMark(s) {
  var text = String(BK.lt.tq || '').trim();
  if (!text) return esc(s);
  var i = String(s).toLowerCase().indexOf(text.toLowerCase());
  if (i < 0) return esc(s);
  return esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + text.length)) + '</mark>' + esc(s.slice(i + text.length));
}
/* the balance text on the right of one tree row (ctx.widest follows the widest figure) */
function bkLtAmt(node, ctx) {
  if (node.t === 'band' || node.t === 'grp') return ''; /* no counts on a folder: it said three things at once (W15-105) */
  /* FABLE-1130-11: the open ledger keeps its balance in the tree like every other row (it used to go blank on a wide screen, the title row's Closing is another figure: the period's end, not the balance at the date) */
  if (node.t === 'party') {
    var text = node.fig ? bkDrCr(node.fig, BK.duesCur) : '—';
    ctx.widest = Math.max(ctx.widest, text.length);
    return (
      '<span class="am' + (node.fig ? '' : ' nil') + '">' +
      (node.ok ? '<span class="ck" aria-label="' + esc(tx('agreed')) + '" title="' + esc(tx('Agreed at the last month end')) + '">✓</span>' : '') +
      esc(text) + '</span>'
    );
  }
  var balance = bkLtBal(node.code);
  var figure = /<span[^>]*>([^<]*)<\/span>/.exec(balance);
  if (figure) ctx.widest = Math.max(ctx.widest, figure[1].length);
  return balance;
}
/* the test id of one tree node */
function bkLtNodeTid(node) {
  return node.tid || (node.t === 'ledger' ? 'lg-acc-' + node.code : node.t === 'party' ? 'lg-party-' + node.party : '');
}
/* the button of one tree node: its level, open state, selection and balance */
function bkLtNodeHTML(node, level, kids, open, ctx) {
  return (
    '<button data-cbsid="CMP043-K02"' + bkMountAttribute('CMP043') + ' type="button" class="tn ltn ' + node.t + (node.id === ctx.selId ? ' on' : '') +
    '" role="treeitem" data-tn="' + esc(node.id) + '"' +
    (node.t === 'party' ? ' data-ctrl="' + esc(node.ctrl) + '"' : '') +
    ' aria-level="' + (level + 1) + '"' +
    (kids ? ' aria-expanded="' + open + '"' : '') +
    (node.t === 'ledger' || node.t === 'party' ? ' aria-selected="' + (node.id === ctx.selId) + '"' : '') +
    ' tabindex="-1" data-testid="' + esc(bkLtNodeTid(node)) + '"' +
    ' title="' + esc(node.full || node.name) + '"' +
    ' style="--lvl:' + level + '"><span class="tw" aria-hidden="true">' + (kids ? (open ? '▾' : '▸') : '') + '</span><span class="nm">' + bkLtMark(node.name) + '</span>' +
    bkLtAmt(node, ctx) + '</button>'
  );
}
/* write one tree node into ctx.html and, when it is open, its children */
function bkLtWalk(node, level, ctx) {
  var kids = node.t === 'ledger' ? node.parties.length : (node.kids || []).length,
    open = kids ? bkLtOpenNow(node.id, node.t === 'ledger' ? false : true) : false;
  ctx.html += bkLtNodeHTML(node, level, kids, open, ctx);
  if (kids && open)
    (node.t === 'ledger' ? node.parties : node.kids).forEach(function (item) {
      bkLtWalk(item, level + 1, ctx);
    });
}
/** what the tree says when no node shows: no match for the find text (with a Clear button), or no ledgers yet */
function bkLtEmptyHTML() {
  var typed = String(BK.lt.tq || '').trim();
  return (
    '<div class="lt-empty">' + esc(typed ? txf('No ledger or party called “{q}”.', { q: String(BK.lt.tq).trim() }) : tx('No ledgers yet')) +
    (typed ? '<br><button data-cbsid="CMP014-B01"' + bkMountAttribute('CMP014') + ' type="button" class="lt-btn" data-lt="clear" data-testid="lt-clear">' + esc(tx('Clear')) + '</button>' : '') +
    '</div>'
  );
}
/* the HTML of the ledger tree: bands, ledgers and parties with their balances */
function bkLtTreeHTML() {
  var sel = BK.lt.sel;
  var ctx = { html: '', widest: 6, selId: sel ? (sel.party ? 'P:' + sel.party : 'L:' + sel.code) : '' };
  bkLtNodes().forEach(function (item) {
    bkLtWalk(item, 0, ctx);
  });
  BK.lt.amW = ctx.widest + 1;
  return ctx.html || bkLtEmptyHTML();
}
/* the tree row that keeps the keyboard focus: the asked one, else the row that holds it now */
function bkLtKeepId(node, focusId) {
  var active = document.activeElement;
  return focusId || (active && node.contains(active) && active.getAttribute && active.getAttribute('data-tn'));
}
/* repaint the ledger tree and put the keyboard focus back where it was */
function bkLtTreePaint(focusId) {
  var node = document.getElementById('lt_tree');
  if (!node) return;
  var keep = bkLtKeepId(node, focusId);
  node.innerHTML = bkLtTreeHTML();
  var head = document.getElementById('lt_head');
  if (head) head.innerHTML = bkLtHeadHTML(); /* outside the role=tree list: only tree items sit in it */
  node.style.setProperty('--am-w', (BK.lt.amW || 12) + 'ch');
  var all = node.querySelectorAll('.tn'),
    target = (keep && node.querySelector('[data-tn="' + keep.replace(/"/g, '') + '"]')) || node.querySelector('.tn[aria-selected="true"]') || all[0];
  if (target) target.tabIndex = 0;
  if (focusId && target) target.focus();
}
/* move the keyboard focus to one tree row (roving tabindex) */
function bkLtFocus(id) {
  var node = document.getElementById('lt_tree');
  if (!node) return;
  var all = node.querySelectorAll('.tn');
  Array.prototype.forEach.call(all, function (x) {
    x.tabIndex = -1;
  });
  var row = node.querySelector('[data-tn="' + id + '"]');
  if (row) {
    row.tabIndex = 0;
    row.focus();
  }
}
function bkLtTitle() {
  var s = BK.lt.sel;
  if (!s) return '';
  if (s.party) return bkPartyShort(s.party, ((BK.lt.r && BK.lt.r.party) || {}).name);
  var a = bkLtAcct(s.code);
  return a ? a.short || bkShort(null, a.name) : s.code;
}
function bkLtPaneHTML() {
  var sel = BK.lt.sel;
  if (!sel) return emptyState('📒', tx('Pick a ledger'), esc(tx('Open a group on the left, then a ledger, to see its entries.')));
  var withView = !sel.party && typeof window.bkTApply === 'function'; /* a page that did not load the T-account file shows the statement alone */
  if (withView) setTimeout(window.bkTApply, 0); /* the T-account view, when this person chose it: painted once this pane is in the page (cap-books-taccount.js) */
  return (withView ? '<div class="tac-sw">' + window.bkTSlotHTML() + '</div>' : '') + '<div id="lg_out" data-testid="lg_out"></div><div id="lg_pager" data-testid="lg-pager"></div>' + (withView ? '<div class="tac-sw2">' + window.bkTSlotHTML() + '</div>' : '') + '<div id="lg_t" class="tac-wrap" data-testid="lg-t" hidden><div id="lg_t0" class="tac-titlerow"></div><div id="lg_t1" class="tac-one"></div></div>';
}
/** R8-10: a ledger line names its entry — the number the Day book and the party ledger show (vouching a line to its voucher); '' when the line carries none */
function bkDrillEntryNo(line) {
  return line && (line.entry_no || line.ref) ? '<span class="mono" data-testid="drill-entry-no">' + esc(line.entry_no || line.ref) + '</span> · ' : '';
}
