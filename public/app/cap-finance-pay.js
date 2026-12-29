/* cap-finance-pay.js — CB Finance · Payables (round F4): what WE owe each supplier, aged, MSME day 45 and its risk (India), the supplier's early-pay offer,
 * and Pay through the ONE payment path. Loaded by finance.html after cap-finance.js. docs: C:/dev/CB-FINANCE-PLAN.md §4 F4.
 *
 * ⭐ REUSE (CLAUDE.md rule 1, named in the PR): Collections' own shape — the same read (api('booksDues'), asked side=supplier&finance=1), CBList.mount
 * (the one list: grouped, sorted, searched) · CBList.nextRow (a row's bills, the Task table's next level) · payOpen (THE one payment path — widened with the
 * server's offer, never a second pay form) · bkDuesStore / bkPartyLabel / bkMoney / bkOwes / bkDate / bkToday (cap-books.js) · finOff / finDenied (the
 * ledger-off card and the owner-only sentence) · ftNav (the tab switch).
 * ⭐ ONE CALCULATION (rule 2): this file computes NO money and no date. The bills, the ageing buckets, day 45, the risk, the group, pay_by, the offer and its
 * words are the server's (lib/books-payables.view — F3's own outgoing dues, so this tab and Cash agree). A group head adds its rows, as Collections' does.
 * ⭐ NEW PATHS (rule 4): PAYABLES_TAB (this tab's state) · fpCols / fpNext (what a supplier row shows and opens to) · fpPay (Pay with the row's offer) ·
 *   R106 (OPS-60, 2026-10-24): fpHold / fpRelease (the books' own hold, POST /parties/:id/dispute — party_status disputed / undisputed, the server's
 *   `words` painted) · fpHeld (a held bill leaves payable.bills[], so it is read from the pay sheet's one open-bills reader, POST /payments/preview,
 *   when the row opens) · fpNoteDiff (a rate difference = a DEBIT NOTE through the ＋ Entry door, cap-entry.js enOpen kind debit_note). Each is a
 *   money promise: CBAction asks first, naming the supplier and the ₹. The bill's own word (`note`, "₹250 short against their ₹2,940") is the server's.
 * ⚠️ Never error.message on a screen. Finance SUGGESTS: the only writes are the pay sheet's own (Record, Record discount), the hold and the debit
 *   note — each pressed and confirmed by the owner; the server decides and posts.
 */
/* OWNS CB Finance, Pay: what the shop owes its suppliers
 * CALLED BY finance.html (after cap-finance.js)
 * FLOW GET the payables -> PAYABLES_TAB.cur from the reply, else the books money -> bkMoney for every figure; a row opens -> its bills (+ the held ones, read once) -> Hold · Release · Note a difference ask first
 * CARD 16-finance/payables */
'use strict';
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    booksDispute: { m: 'POST', p: '/api/books/parties/:id/dispute', ok: '✓' } /* R106: "Hold this bill" / "Release" — the books' one hold (party_status), any supplier */
  });
}

var PAYABLES_TAB = { net: null, groups: null, gen: 0, rows: [], cur: null, total: null, heldMinor: 0, books: 0, unnamed: 0, state: 'loading', api: null, held: {}, note: '', sets: null, view: 'due', remount: false };
var FP_HELD_WORD = 'Held — in dispute with you'; /* the books' word for a held bill (api routes/books.js STATUS_WORDS) — the dispute answer says it; the held list paints the same */
var FP_OWNER_ONLY = 'Only the owner may see what you owe.';
/* RC11: the age buckets are the SERVER's — payables.sets { due, <the shop pack's extra sets> } each { title, keys: [{ key, label }] } and every row's payable.buckets / buckets_<name>; the web holds no key, edge or label of its own.
   PAYABLES_TAB.view is the name of the set painted: 'due' (by the due date, every shop) or a pack's (an India shop's "MSME (45-day)", from the bill date). */
function fpSet() {
  return (PAYABLES_TAB.sets && PAYABLES_TAB.sets[PAYABLES_TAB.view]) || (PAYABLES_TAB.sets && PAYABLES_TAB.sets.due) || { title: '', keys: [] };
}
/** the figures of one supplier row in the painted set */
function fpFigures(party) {
  return (party.payable && party.payable[PAYABLES_TAB.view === 'due' ? 'buckets' : 'buckets_' + PAYABLES_TAB.view]) || {};
}
/**
 * PG-1: a group head. The money is the SERVER's group figure (reply.groups, over the whole set); the browser adds nothing. While a search shows only some of the group's rows the head says the count alone.
 */
function fpGroupFig(rows) {
  var group = PAYABLES_TAB.groups && PAYABLES_TAB.groups[rows.length ? rows[0].payable.group : ''];
  var words = txn('{count} supplier', '{count} suppliers', rows.length);
  return group && Number(group.count) === rows.length ? words + ' · ' + bkMoneyShown(group.total_minor, PAYABLES_TAB.cur) : words;
}
/** a bill's key in the painted set */
function fpBillKey(bill) {
  return bill[PAYABLES_TAB.view === 'due' ? 'bucket' : 'bucket_' + PAYABLES_TAB.view];
}
var FP_GROUPS = { overdue: 'Late', msme: 'MSME at risk', week: 'Due this week', later: 'Later' };

/** the two totals of a Payables read: To pay (payables) and the api's own supplier balance (BF-F-01: + = a supplier credit; worded by bkDuesWords, the same sentence Unpaid bills reads) */
function fpKeepTotals(reply) {
  var before = fpColsKey();
  PAYABLES_TAB.total = reply && reply.payables ? reply.payables.total_minor : null;
  PAYABLES_TAB.sets = (reply && reply.payables && reply.payables.sets) || null;
  if (!(PAYABLES_TAB.sets && PAYABLES_TAB.sets[PAYABLES_TAB.view])) PAYABLES_TAB.view = 'due';
  PAYABLES_TAB.remount = PAYABLES_TAB.remount || before !== fpColsKey(); /* the server's sets changed the age columns or the toggle: fpPaint draws the frame again */
  fpKeepBooks(reply);
}
/** the figures beside the list, the server's as they came: the held (disputed) bills the total leaves out (drift 8), the books' supplier balance, and what no supplier was named for */
function fpKeepBooks(reply) {
  PAYABLES_TAB.heldMinor = reply && reply.payables ? Number(reply.payables.held_minor) || 0 : 0;
  PAYABLES_TAB.books = reply ? Number(reply.total_minor) || 0 : 0;
  PAYABLES_TAB.unnamed = fpUnnamedOwed(reply);
  PAYABLES_TAB.net = bkDuesNetParts(reply, 'supplier'); /* A0-16: suppliers paid ahead and the net, the server's own heads through the ONE reader the customer line uses (null when none) */
}
/** what is owed to suppliers the old books did not name (a moved-in Trade Payables with no contact on its lines): the server's own figure (tb_control.supplier.unnamed_minor, signed like the trial balance: a credit is negative), as a positive amount owed; an advance or none is 0 */
function fpUnnamedOwed(reply) {
  var side = reply && reply.tb_control && reply.tb_control.supplier;
  var owed = side ? -(Number(side.unnamed_minor) || 0) : 0;
  return owed > 0 ? owed : 0;
}
/** the words beside that figure (shopkeeper words: what it is, and that the list above leaves it out) */
function fpUnnamedWords() {
  return tx('owed to suppliers not named in your old books');
}
/** PG-1: the group heads' figures are the server's, over the whole set (reply.groups); the browser adds nothing */
function fpKeepGroups(reply) {
  PAYABLES_TAB.groups = (reply && reply.groups) || null;
}
/** the ledger's currency: the page's own for the rows, and the session's so Pay opens in it (finance.html sets none) */
function fpKeepCurrency(reply) {
  PAYABLES_TAB.cur = (reply && reply.currency) || bkCur();
  if (reply && reply.currency && typeof SESSION !== 'undefined' && SESSION) SESSION.currency = reply.currency;
}
/** the Payables read: the suppliers' payable rows kept in PAYABLES_TAB (a late answer is dropped; Ledger-off and not-allowed are said in the page's words) */
async function fpLoad(quiet) {
  var generation = ++PAYABLES_TAB.gen;
  if (!quiet) {
    PAYABLES_TAB.state = 'loading';
    if (PAYABLES_TAB.api) PAYABLES_TAB.api.refresh();
  }
  try {
    var reply = await bkDuesPages(function (more) { return api('booksDues', { query: Object.assign({ asOf: bkToday(), side: 'supplier', finance: '1', control: '1' }, more) }); });
    if (generation !== PAYABLES_TAB.gen) return;
    bkDuesStore(reply);
    fpKeepCurrency(reply);
    PAYABLES_TAB.rows = ((reply && reply.parties) || []).filter(fpKeeps);
    PAYABLES_TAB.held = {}; /* the held bills are read again when a row opens: the hold may have moved */
    fpKeepTotals(reply);
    fpKeepGroups(reply);
    PAYABLES_TAB.state = 'ready';
  } catch (e) {
    if (generation !== PAYABLES_TAB.gen) return;
    if (finRefusalSaid(e, FP_OWNER_ONLY, 'Payables')) return; /* Ledger off (M212), or the server said who may see it */
    PAYABLES_TAB.state = 'error';
    cbRefusalSaid(e, tx('Could not read what you owe.')); /* the list's error title: the api's code rides on it */
  }
  fpPaint();
}
/** show what PAYABLES_TAB holds: the list refreshes, or the whole frame is drawn again when the sets moved */
function fpPaint() {
  if (!PAYABLES_TAB.api) return;
  if (!PAYABLES_TAB.remount) return PAYABLES_TAB.api.refresh();
  PAYABLES_TAB.remount = false;
  fpMount(true);
}
function fpRetry() {
  fpLoad();
}
/** a supplier row stays when it has a payable bill or (R106) a HELD one (the server's disputed_minor) — the hold must be releasable from here */
function fpKeeps(party) {
  return !!((party.payable && party.payable.bills && party.payable.bills.length) || Number(party.disputed_minor));
}
/** the supplier's name, its MSME tag and (R106) the held figure the server carries on the row */
function fpPartyCell(party) {
  return (
    esc(bkPartyLabel(party.party_id, party.name)) +
    (party.payable.msme ? ' <span class="tag" data-b="msme">' + esc(tx('MSME')) + '</span>' : '') +
    (Number(party.disputed_minor) ? ' <span class="tag amber" data-b="held">' + esc(tx(CB_SAID.dispute)) + ' ' + esc(bkMoney(Math.abs(Number(party.disputed_minor)), PAYABLES_TAB.cur)) + '</span>' : '')
  );
}
/** the tab's frame: the outcome line (R106: the hold's and the release's word) over the one list */
function fpFrameHTML() {
  return (
    '<div id="fp_out" data-testid="fp-out" aria-live="polite" style="font-size:var(--fs-1);padding:0 0 4px"></div>' +
    fpViewHTML() +
    '<div id="fp_list" data-testid="fp-list" style="flex:1 1 auto;min-height:0"></div>'
  );
}
/** a key of the columns' shape: the toggle and the age columns are redrawn only when this moves */
function fpColsKey() {
  return PAYABLES_TAB.sets ? fpSet().keys.map(function (item) { return item.key; }).join() + '|' + Object.keys(PAYABLES_TAB.sets).join() : '';
}
/** the toggle between the server's sets — drawn only when the server sent more than one (an India shop: "By due date" · "MSME (45-day)"); the names and titles are the server's */
function fpViewHTML() {
  if (!PAYABLES_TAB.sets || Object.keys(PAYABLES_TAB.sets).length < 2) return '';
  var pill = function (which) {
    return (
      '<button data-cbsid="FIN002-B04" type="button" class="tab" aria-pressed="' + (PAYABLES_TAB.view === which ? 'true' : 'false') + '" data-testid="fp-view-' + esc(which) + '" data-view="' + esc(which) + '" onclick="fpView(this.dataset.view)">' +
      esc(tx(PAYABLES_TAB.sets[which].title)) + '</button>'
    );
  };
  return '<div class="tabs" role="group" aria-label="' + esc(tx('How to age what you owe')) + '" style="margin:0 20px 6px">' + Object.keys(PAYABLES_TAB.sets).map(pill).join('') + '</div>';
}
/** switch the painted set: the figures are already on every row, so nothing is read again */
function fpView(which) {
  if (!(PAYABLES_TAB.sets && PAYABLES_TAB.sets[which])) return;
  PAYABLES_TAB.view = which;
  fpMount(true);
}
function fpRow(pid) {
  return (
    PAYABLES_TAB.rows.filter(function (item) {
      return item.party_id === pid;
    })[0] || null
  );
}
/** Pay: the one payment path, with the row's best offer (the server's) — the list re-reads after anything is written */
function fpPay(pid) {
  var p = fpRow(pid);
  payOpen('supplier', pid, {
    offer: p && p.payable ? p.payable.early : null,
    after: function () {
      fpLoad(true);
    }
  });
}

/** one age column in the painted set: the server's key and label, the row's own figure */
function fpAgeCol(k, label, prio) {
  return {
    key: 'b' + k,
    label: tx(label),
    prio: prio,
    num: true,
    w: 120,
    html: true,
    cell: function (p) {
      if (fpFigures(p)[k] === null) return '<span data-b="' + k + '">' + esc(tx('hidden')) + '</span>';
      var v = Number(fpFigures(p)[k] || 0);
      return v ? '<span data-b="' + k + '">' + esc(bkMoney(v, PAYABLES_TAB.cur)) + '</span>' : '<span style="color:var(--grey)">—</span>';
    }
  };
}
var FP_DASH = '<span style="color:var(--grey)">—</span>'; /* the cell that has nothing to show */
/** the To pay cell: what is payable to this supplier */
function fpCellToPay(p) {
  return '<b data-b="topay">' + esc(bkMoneyShown(p.payable.total_minor, PAYABLES_TAB.cur)) + '</b>';
}
/** the Pay by cell: the date to pay by, with a Day 45 tag when the supplier is at MSME risk */
function fpCellPayBy(p) {
  var x = p.payable;
  return x.pay_by
    ? '<span data-b="payby">' +
        esc(bkDate(x.pay_by)) +
        '</span>' +
        (x.msme_risk ? ' <span class="tag amber" data-b="risk">⚠ ' + esc(tx('Day 45')) + '</span>' : '')
    : FP_DASH;
}
/** the Early pay cell: the early-payment offer in the server's words */
function fpCellEarly(p) {
  var f = p.payable.early;
  return f ? '<span data-b="offer">' + esc(f.words) + '</span>' : FP_DASH;
}
/** The action button cell for one party row. */
function fpCellPayButton(party) {
  return (
    '<button type="button" data-cbsid="CMP042-B01"' + bkMountAttribute('CMP042') + ' class="cbl-tbtn" data-testid="fp-pay-' + esc(party.party_id) + '" onclick="event.stopPropagation();fpPay(\'' + escJs(party.party_id) + '\')">' + esc(tx('Pay')) + '</button>'
  );
}
/* ── the columns: every figure is the server's ── */
function fpCols() {
  var cols = [
    { key: 'party', label: tx('Supplier'), prio: 1, sort: 'name', w: 220, html: true, cell: fpPartyCell },
    { key: 'due', label: tx('To pay'), prio: 2, sort: 'due', num: true, w: 140, html: true, cell: fpCellToPay },
    { key: 'payby', label: tx('Pay by'), prio: 3, sort: 'risk', w: 150, html: true, cell: fpCellPayBy },
    { key: 'offer', label: tx('Early pay'), prio: 4, w: 230, html: true, cell: fpCellEarly },
    { key: 'act', label: ' ', prio: 1, pin: 'end', w: 100, html: true, cell: fpCellPayButton }
  ];
  var ages = fpSet().keys.map(function (item, at) {
    return fpAgeCol(item.key, item.label, 5 + at);
  });
  cols.splice.apply(cols, [4, 0].concat(ages)); /* the age columns sit before the Pay button */
  return cols;
}
/** one small grey line under a bill or section: its test id, its words, and red-ish ink when it is a warning */
function fpLine(tid, t, red) {
  return '<div data-b="' + tid + '" style="font-size:var(--fs-1);padding:0 0 2px;color:' + (red ? 'var(--ink,#2a2418)' : 'var(--grey)') + '">' + esc(t) + '</div>';
}
/** a grey heading inside a supplier's next level */
function fpSection(t) {
  return '<div style="color:var(--grey);font-size:var(--fs-1);padding:4px 0 2px">' + esc(tx(t)) + '</div>';
}
/** the ages of a supplier's payable: one row per age band the server says is not zero */
function fpAgeRows(buckets, currency) {
  return fpSet()
    .keys.filter(function (item) {
      return buckets[item.key] === null || Number(buckets[item.key]) > 0;
    })
    .map(function (item) {
      return CBList.nextRow(['<span data-b="age-' + item.key + '">' + esc(tx(item.label)) + '</span>', esc(bkMoneyShown(buckets[item.key], currency))]);
    })
    .join('');
}
/** one bill under a supplier: its date | amount row, then its age, terms, note, MSME and early-payment sentences, then its actions */
function fpBillRow(party, item, currency) {
 
  var label = (fpSet().keys.filter(function (k) {
    return k.key === fpBillKey(item);
  })[0] || { label: '' }).label;
  return (
    CBList.nextRow([
      '<span data-b="bill">' + esc(bkDate(item.date)) + '</span>',
      '<span class="due give">' + esc(bkMoneyShown(item.open_minor, currency)) + '</span>'
    ]) +
    fpLine('due', tx(label) + ' · ' + (item.overdue ? tx('late since') : tx('due')) + ' ' + bkDate(item.due_date)) +
    (item.no_terms ? fpLine('terms', tx('No terms set: due on the bill date')) : '') /* ACC-412: the api's no_terms flag, said beside the date (no date or terms worked here) */ +
    (item.note ? fpLine('note', item.note, true) : '') /* R106: the bill's own word — "₹250 short against their ₹2,940" */ +
    (item.msme_words ? fpLine('msme', item.msme_words, item.msme_risk) : '') +
    (item.early ? fpLine('early', item.early.words) : '') +
    fpBillActs(party, item)
  );
}
/** what a supplier row opens to: its ages (the server's buckets), then its bills as the server listed them — the MSME sentence and the offer under the bill they belong */
function fpNext(party) {
  var currency = PAYABLES_TAB.cur,
    bills = (party.payable && party.payable.bills) || [],
    ages = fpAgeRows(fpFigures(party), currency);
  /* the bill's line is a nextRow (its date | amount — short, so a phone card stays inside the screen); its age, due day and sentences sit UNDER it on their own
     lines — a nextRow cell is one line, and a sentence must wrap, never clip */
  var rows = bills
    .map(function (item) {
      return fpBillRow(party, item, currency);
    })
    .join('');
  return (
    '<div data-testid="fp-next-' +
    esc(party.party_id) +
    '">' +
    (ages ? fpSection('Age') + '<div data-testid="fp-ages-' + esc(party.party_id) + '">' + ages + '</div>' + fpSection('Bills') : '') +
    (rows || '<div style="color:var(--grey);font-size:var(--fs-1)">' + esc(tx('Nothing to pay')) + '</div>') +
    fpHeldHTML(party, fpSection, fpLine) +
    '</div>'
  );
}
/** the empty list's words: no supplier is owed, and the supplier credit the books hold when there is one */
function fpEmptyWords() {
  if (PAYABLES_TAB.unnamed > 0) return { title: tx('No supplier is named'), sub: bkMoney(PAYABLES_TAB.unnamed, PAYABLES_TAB.cur) + ' ' + fpUnnamedWords() + '.' };
  return { title: tx('You owe no supplier'), sub: PAYABLES_TAB.books > 0 ? bkDuesWords('supplier', PAYABLES_TAB.books, PAYABLES_TAB.cur) + '.' : '' };
}
/** the To pay chip's words: 'To pay named suppliers' when some of what is owed was not named in the old books (the two chips are read apart, never added on the page) */
function fpTotalWords() {
  return tx(PAYABLES_TAB.unnamed > 0 ? 'To pay named suppliers' : 'To pay') + ' ' + bkMoney(PAYABLES_TAB.total, PAYABLES_TAB.cur);
}
/** the Payables head: the title and the chips the server's figures make (To pay · held · not named · supplier credit); no chips until the read is ready */
function fpHead() {
  var ready = PAYABLES_TAB.state === 'ready';
  var chips = [
    [PAYABLES_TAB.total != null && !(PAYABLES_TAB.unnamed > 0 && !PAYABLES_TAB.total), 'fp-total', fpTotalWords], /* walk 16 Dec row 33: no 'To pay A$0.00' beside what the old books left unnamed */
    [PAYABLES_TAB.heldMinor > 0, 'fp-held', function () { return tx('Held in dispute, not in To pay') + ' ' + bkMoney(PAYABLES_TAB.heldMinor, PAYABLES_TAB.cur); }],
    [PAYABLES_TAB.unnamed > 0, 'fp-unnamed', function () { return bkMoney(PAYABLES_TAB.unnamed, PAYABLES_TAB.cur) + ' ' + fpUnnamedWords(); }],
    [!!PAYABLES_TAB.net, 'fp-net', function () { return tx('Paid ahead') + ' ' + bkMoney(PAYABLES_TAB.net.paid, PAYABLES_TAB.cur) + ' · ' + tx('you owe') + ' ' + bkMoney(PAYABLES_TAB.net.net, PAYABLES_TAB.cur); }],
    [PAYABLES_TAB.books > 0, 'fp-credit', function () { return bkDuesWords('supplier', PAYABLES_TAB.books, PAYABLES_TAB.cur); }]
  ].filter(function (chip) { return ready && chip[0]; }).map(function (chip) { return { tid: chip[1], text: chip[2]() }; });
  return { title: tx('Payables'), chips: chips };
}
/** the parties the list shows, a row's id and test id, and the list's state */
function fpRows() {
  return PAYABLES_TAB.rows;
}
function fpRowId(p) {
  return p.party_id;
}
function fpRowTid(p) {
  return 'fp-row-' + p.party_id;
}
function fpState() {
  return PAYABLES_TAB.state;
}
/** the words on the list when the payables could not be read */
function fpErrorWords() {
  return { title: tx('Could not read what you owe.'), sub: tx('Nothing was lost. Try again.') };
}
/** what a supplier's search matches: its number, name and label */
function fpSearchText(p) {
  return [p.party_no, p.name, bkPartyLabel(p.party_id, p.name)].join(' ');
}
/** how the Payables list is grouped: overdue · MSME at risk · due this week · later */
function fpGroup() {
  return {
    default: 'risk',
    order: ['overdue', 'msme', 'week', 'later'],
    by: function (p) {
      return [tx(FP_GROUPS[p.payable.group] || 'Later'), p.payable.group];
    },
    fig: function (rows) {
      return fpGroupFig(rows);
    },
    headTid: function (k) {
      return 'fp-group-' + k;
    }
  };
}
/** the Payables list's sort choices: pay by, name, to pay */
function fpSorts() {
  var num = function (g) {
    return function (a, b) {
      return Number(g(a) || 0) - Number(g(b) || 0);
    };
  };
  return [
    {
      key: 'risk',
      label: tx('Pay by'),
      cmp: function (a, b) {
        return String(a.payable.pay_by || '9999').localeCompare(String(b.payable.pay_by || '9999'));
      }
    },
    {
      key: 'name',
      label: tx('Name'),
      cmp: function (a, b) {
        return String(a.name || '').localeCompare(String(b.name || ''));
      }
    },
    {
      key: 'due',
      label: tx('To pay'),
      cmp: num(function (p) {
        return p.payable.total_minor;
      })
    }
  ];
}
/** the Payables list's one filter: MSME or early pay */
function fpFilters() {
  return [
    {
      key: 'flag',
      label: tx('Show'),
      all: tx('Every supplier'),
      options: [
        { v: 'msme', label: tx('MSME') },
        { v: 'early', label: tx('Early pay') }
      ],
      match: function (p, v) {
        return v === 'msme' ? !!p.payable.msme : !!p.payable.early;
      }
    }
  ];
}
/** the Payables screen: its frame and the list of suppliers with what is payable to each */
function fpMount(frame) {
  var node = document.getElementById('screen');
  if (!node) return;
  ftNav();
  node.className = 'screen flush';
  node.innerHTML = fpFrameHTML();
  PAYABLES_TAB.api = CBList.mount(document.getElementById('fp_list'), {
    key: 'fin-pay',
    t: tx,
    rows: fpRows,
    id: fpRowId,
    rowTid: fpRowTid,
    columns: fpCols(),
    defaultCols: ['party', 'due', 'payby', 'offer'],
    cardMax: 4,
    fill: false /* the four age columns are in the ⚙ chooser; a row opens to its ages and bills */,
    head: fpHead,
    state: fpState,
    error: fpErrorWords,
    onRetry: fpRetry,
    empty: fpEmptyWords,
    group: fpGroup(),
    search: fpSearchText,
    sorts: fpSorts(),
    filters: fpFilters(),
    next: fpNext
  });
  if (!frame) fpLoad(PAYABLES_TAB.rows.length > 0);
}
