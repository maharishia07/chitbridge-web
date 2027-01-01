/* app/cap-books-needs.js — CB ACCOUNTS · WHO NEEDS YOU, AND WHY (W15-114): the reason chips on a party row, the Needs filter of the Dues list, the header line of Receivables / Payables with a chip for each reason, and the press that opens a party on its fix. Split out of cap-books.js, code moved verbatim; nothing is counted here, every count and amount is the server's (the sums stay in cap-books.js: bkNeedsSum, bkNeedRank).
 * ALSO      bkFailedRead (a background read that failed: logged, said once on the toast with the api's code) moved here so cap-books.js does not grow (file-size ratchet); it is global and called at run time
 * OWNS      BK_NEED (word · action · rule) · BK_NEED_ORDER · bkNeedRule · bkNeedChips · bkNeedFilters · bkNeedsChip · bkNeedsChips · bkTitleMore · bkNeedsHead · bkNeedsHeadPress · bkNeedPressed · bkNeedsNarrowBills · bkNeedOpen
 *           bkFromAccountHTML(minor, currency): the words under Still owed when money on account was counted
 * CALLED BY public/accounts.html, crm.html, finance.html, tasks.html (script tag right after cap-books.js; the Dues list calls it at run time) · app.html CAP_WITH books: books-needs; its functions are global
 * FLOW      the Dues read (BK.duesRaw.needs) → bkNeedsHead (the header line, each chip a filter) → bkNeedFilters (CBList) → a row's bkNeedChips → bkNeedOpen → the party on its Needs you tab
 * CARD      16-finance/cb-finance
 * ID        BKS010
 * OWNER     cb-finance
 * RISK      plain
 */
'use strict';
var bkToldAt = {}; /* when each failed read was last said on the toast (said once in a while, never a stream) */
/** a background read that FAILED (a row's detail, a count, a start day): logged, said ONCE in a while on the one toast with the api's code (cbRefusalSaid → data-cb-error-code), and the failed answer handed back so the row says "could not read", never a blank or a guessed empty. `words` is the screen's own sentence; `shape` the empty answer the caller keeps */
function bkFailedRead(where, failure, words, shape) {
  bkQuiet(where, failure);
  if (Date.now() - (bkToldAt[where] || 0) > 15000 && typeof toast === 'function') { bkToldAt[where] = Date.now(); toast(cbRefusalSaid(failure, words)); }
  return Object.assign(shape || {}, { failed: true });
}
/**
 * ⭐ W15-114 · WHO NEEDS YOU, AND WHY — the server's reasons (api lib/books-needs), in the shopkeeper's words. Nothing is counted here: a party row carries `needs { bills, <reason>: n, overdue_minor }`
 * and the answer carries the same by side. [word of a chip, the one action it offers]. A chip is a press: it opens that party on its Needs you tab, narrowed to that reason.
 */
/* AW-17 (walk 3 Dec: "1 no terms" and "1 overdue" on one bill, the rule unsaid): the third word is the RULE the server used (api lib/books-needs + books-bill-bands, ACC-412), shown on every chip's hover */
var BK_NEED = {
  disputed: [CB_SAID.disputeCount, 'Answer', 'A dispute on this bill is open'],
  query: ['open query', 'Answer', 'A question on this entry waits for an answer'],
  held: ['on hold', 'Release', 'Held: not paid or counted until it is released'],
  overridden: ['waits for the auditor', 'Accept', 'The hold was overridden: the bill waits for the auditor to accept that, or to raise the hold again'],
  no_tax_invoice: ['no tax invoice', 'Attach', 'No tax invoice is held for this purchase, so its tax cannot be claimed'],
  no_terms: ['no terms', 'Set terms', 'No payment terms: the bill is due on its own date, so it is late from the next day. Set terms to give it time'],
  overdue: ['late', 'Pay', 'Past its due date: the due date on the bill, else its date plus the terms (no terms: the bill date)']
};
/** how old an open bill is, in words: the server's own day count and flags. A bill with no terms is aged from its bill date (ACC-412), so it is said as that, never as "late"; '' days = '' */
function bkLateWords(bill) {
  const days = bill.days_overdue;
  if (!(days > 0)) return '';
  return bill.no_terms ? txn('{n} day since the bill, no terms set', '{n} days since the bill, no terms set', days, { n: days }) : txn('{n} day late', '{n} days late', days, { n: days });
}
/** the rule behind a reason, for the chip's hover (title); '' for a kind with none (the "needs you" total) */
function bkNeedRule(kind) {
  return BK_NEED[kind] && BK_NEED[kind][2] ? ' title="' + esc(tx(BK_NEED[kind][2])) + '"' : '';
}
/** FIN-193: what a dispute holds on the pay side, the SERVER's own figure (the Payables read), for the "You owe" head; asked only when a row is disputed, never added up here */
async function bkDuesHeldRead(reply, onlySide) {
  if (!reply || onlySide === 'rcv' || !(reply.parties || []).some(function (party) { return Number(party.disputed_minor); })) return;
  try {
    var answer = await api('booksDues', { query: { side: 'supplier', finance: '1', limit: '1', asOf: reply.asOf } });
    reply.held_minor = answer && answer.payables ? Number(answer.payables.held_minor) || 0 : 0;
  } catch (failure) {
    reply.held_why = bkWhy(failure, tx('The disputed part could not be read'));
  }
}
/** " · includes A$1,100.00 held in dispute", '' when nothing is held, the server's words when it was not read */
function bkDuesHeldWords(currency) {
  if (BK.duesRaw && BK.duesRaw.held_why) return ' · ' + esc(BK.duesRaw.held_why); /* a read that failed is said, never left looking like nothing held */
  var held = BK.duesRaw && BK.duesRaw.held_minor;
  return Number(held) > 0 ? ' · ' + cbHeldNote(bkMoney(held, currency)) : '';
}
var BK_NEED_ORDER = ['disputed', 'query', 'held', 'overridden', 'no_tax_invoice', 'no_terms', 'overdue'];
/** a reason the server sends and this page has no words for: it is shown as itself, never left out */
function bkNeedUnknown(needTotals) {
  return Object.keys(needTotals).filter(function (kind) {
    return !BK_NEED[kind] && ['bills', 'overdue_minor', 'parties'].indexOf(kind) < 0 && Number(needTotals[kind]) > 0;
  });
}
/** the chips of one party row: up to three reasons with their counts, then "+n"; each opens the party on its fix. Nothing wraps (one line a row). */
function bkNeedChips(party) {
  var needTotals = party.needs || {},
    kinds = BK_NEED_ORDER.filter(function (kind) {
      return Number(needTotals[kind]) > 0; /* ACC-412: the api decides each reason (a no-terms bill is due on its date: both chips), nothing is re-derived here */
    }).concat(bkNeedUnknown(needTotals));
  if (!kinds.length) return '';
  var shown = kinds.slice(0, 3).map(function (kind) {
    return (
      '<button type="button" class="cbl-nchip bk-need" data-cbsid="CMP033-B01"' + bkMountAttribute('CMP033') + ' data-b="need-' + esc(kind) + '" data-testid="need-' + esc(kind) + '-' + esc(party.party_id) + '"' + (BK_NEED[kind] ? bkNeedRule(kind) : ' title="' + esc(txf('This page has no words for this reason yet: {reason}', { reason: kind })) + '"') + ' onclick="bkNeedOpen(event,\'' + escJs(party.party_id) + "','" + escJs(kind) + '\')">' +
      '<b>' + esc(String(needTotals[kind])) + '</b> ' + esc(tx(BK_NEED[kind] ? BK_NEED[kind][0] : 'needs a look')) + '</button>'
    );
  });
  if (kinds.length > 3) shown.push('<span class="bk-need-more" data-b="need-more">+' + (kinds.length - 3) + '</span>');
  return '<span class="bk-needs" style="display:inline-flex;gap:4px;flex-wrap:wrap;max-width:100%;min-width:0">' + shown.join('') + '</span>';
}
/** the Needs filter of the Dues list: any reason, or one of them (the header line presses it) */
function bkNeedFilters() {
  return [
    {
      key: 'need',
      label: tx('Needs'),
      all: tx('Needs'),
      match: function (p, v) {
        return v === 'any' ? !!(p.needs && p.needs.bills > 0) : !!(p.needs && Number(p.needs[v]) > 0);
      },
      options: [{ v: 'any', label: tx('Needs you') }].concat(
        BK_NEED_ORDER.map(function (kind) {
          return { v: kind, label: tx(BK_NEED[kind][0]) };
        })
      )
    }
  ];
}
/** one chip of the header line: pressed when the list is narrowed to that reason */
function bkNeedsChip(kind, text, pressed, tidSuffix) {
  return '<button type="button" class="attn-chip" data-cbsid="CMP033-B01"' + bkMountAttribute('CMP033') + ' data-b="needs-head-' + kind + (tidSuffix || '') + '" data-testid="needs-head-' + kind + (tidSuffix || '') + '" aria-pressed="' + (pressed === kind) + '"' + bkNeedRule(kind) + ' onclick="bkNeedsHeadPress(\'' + kind + '\')">' + text + '</button>';
}
/** the overdue chip(s) of the header line, from the api's own overdue counts (a no-terms bill is due on its date and is in them: ACC-412) */
function bkNeedsOverdueParts(sum, currency, pressed) {
  var parts = [];
  /* FW-35: both sides on one list = two overdue figures, never one sum of what is owed to us and what we owe */
  if (sum.overdue && sum.overdue_sides && sum.overdue_sides.length > 1) {
    sum.overdue_sides.forEach(function (part) {
      parts.push(bkNeedsChip('overdue', '<b>' + (part.minor != null ? esc(bkMoney(part.minor, currency)) : part.count) + '</b> ' + esc(tx(part.key === 'customer' ? 'late from customers' : 'late to suppliers')), pressed, '-' + part.key));
    });
  } else if (sum.overdue) parts.push(bkNeedsChip('overdue', '<b>' + (sum.overdue_minor != null ? esc(bkMoney(sum.overdue_minor, currency)) : sum.overdue) + '</b> ' + esc(tx('late')), pressed));
  return parts;
}
/** the chips of the header line, the server's counts only: parties that need you, then each reason with its count (overdue says the amount) */
function bkNeedsChips(sum, side, currency, pressed, brief) {
  var words = side === 'pay' ? ['supplier', 'suppliers'] : side === 'rcv' ? ['customer', 'customers'] : ['party', 'parties'],
    parts = [];
  if (sum.parties) parts.push(bkNeedsChip('any', esc(txn('{count} ' + words[0] + ' needs you', '{count} ' + words[1] + ' need you', sum.parties)).replace(/^([0-9][0-9,.]*)/, function (n) { return '<b>' + n + '</b>'; }), pressed));
  [
    ['no_tax_invoice', tx('no tax invoice')],
    ['no_terms', tx('without terms')],
    ['disputed', tx(CB_SAID.disputeCount)],
    ['query', txn('open query', 'open queries', sum.query)] /* RW1-15: one is "1 open query", never "1 open queries" (the one plural helper) */,
    ['held', tx('on hold')],
    ['overridden', tx('waiting for the auditor')]
  ].forEach(function (reason) {
    if (sum[reason[0]]) parts.push(bkNeedsChip(reason[0], '<b>' + sum[reason[0]] + '</b> ' + esc(reason[1]), pressed));
  });
  if (brief) return parts.slice(sum.parties ? 1 : 0); /* a page whose tiles already say who is late and how much: only the other reasons */
  return parts.concat(bkNeedsOverdueParts(sum, currency, pressed));
}
/** ⚑ Needs you for the Dues list: the server's count of parties, each row's own needs, the most late first (W15-116 / W15-117) */
function bkDuesNeeds() {
  return {
    count: function () {
      return bkNeedsSum(BK.duesSide).parties;
    },
    match: function (p) {
      return !!(p.needs && p.needs.bills > 0);
    },
    rank: function (p) {
      return bkNeedRank(p);
    }
  };
}
/** A0-16 + FIN-250: the ONE reader of owed · paid ahead · net of one side: the server's own three figures (GET /dues side_net, from that side's two heads), never total_minor (which holds both sides) and never added here; null = nothing to say (an older api, figures hidden, nothing paid ahead, or no net owed) */
function bkDuesNetParts(reply, side) {
  var parts = reply && reply.side_net && reply.side_net[side === 'supplier' ? 'supplier' : 'customer'];
  return parts && parts.paid_ahead_minor > 0 && parts.net_minor > 0 ? { owed: parts.owed_minor, paid: parts.paid_ahead_minor, net: parts.net_minor } : null; /* sum-ok: sign only, the server's own figures */
}
function bkDuesNetLine(reply, c) { var p = bkDuesNetParts(reply, 'customer'); return p ? txf('To collect {owed} · paid ahead {paid} · net {net}', { owed: bkMoney(p.owed, c), paid: bkMoney(p.paid, c), net: bkMoney(p.net, c) }) : ''; }
/** THE ONE ROW HELPER: the room on the page title's own line (CB Accounts, .title-more), for any page that would otherwise spend a row under its title. Null where the page has none or its title row is not shown: then draw above the list as before */
function bkTitleMore() {
  if (document.getElementById('acting-band') && typeof location === 'object' && /^#\/?(tb|pl|bs)\b/.test(String(location.hash))) return null; /* a firm seat does not draw the title row on a statement (accounts-page.css FIRST-ROW): choices put there before the table paints would vanish */
  var host = document.getElementById('bk_title_more'), bar = host && host.closest('.titlebar');
  return bar && bar.offsetWidth > 1 && !document.getElementById('title').hidden ? host : null;
}
/** the Receivables header's net words (to collect · paid ahead · net); nothing on the Payables side or when there is none */
function bkNeedsNet(side, currency) {
  var words = side !== 'pay' && typeof bkDuesNetLine === 'function' ? bkDuesNetLine(BK.duesRaw, currency) : '';
  return words ? '<span class="muted" data-testid="dues-net">' + esc(words) + '</span>' : '';
}
/** the header line in the title row when it has the room, else at its own place */
function bkNeedsPlace(host, line) {
  var more = bkTitleMore();
  if (more) more.innerHTML = line;
  host.innerHTML = more ? '' : line;
}
/** the header line of Receivables / Payables: "12 suppliers need you · 8 no tax invoice · 3 no terms · A$4,210 overdue" — each a filter (a press again clears it) */
function bkNeedsHead() {
  var host = document.getElementById('bk_needs_head');
  if (!host) return;
  var side = BK.duesSide,
    sum = bkNeedsSum(side),
    currency = (BK.duesRaw && BK.duesRaw.currency) || bkCur(),
    list = typeof CBList !== 'undefined' && CBList.get('dues'),
    pressed = (list && list.state().filt.need) || '';
  var brief = BK.needsBrief === side;
  bkNeedsStrip(host, bkNeedsChips(sum, side, currency, pressed, brief), { brief: brief, side: side, currency: currency });
}
/** the strip: the chips or the quiet line, on the title's own line where there is room; a page that says the rest in its tiles (at.brief) shows no strip when there is no chip, and no net line */
function bkNeedsStrip(host, parts, at) {
  var more = bkTitleMore();
  if (at.brief && !parts.length) {
    host.innerHTML = '';
    if (more) more.innerHTML = '';
    return;
  }
  if (typeof CBAttention !== 'undefined' && CBAttention.styles) CBAttention.styles(); /* the one strip look (Day book, Ledgers, BAS and this line) */
  var line = '<div class="attn-strip" role="status" data-testid="needs-head">' + (parts.length ? parts.join(' · ') : '<span class="attn-ok" data-b="needs-ok">✓ ' + esc(BK.needsQuiet || tx('Nobody needs you')) + '</span>') + '</div>';
  bkNeedsPlace(host, line + (at.brief ? '' : bkNeedsNet(at.side, at.currency)));
}
/** a press on the header line: the list narrows to that reason; the same press again puts it back */
function bkNeedsHeadPress(kind) {
  var list = CBList.get('dues');
  if (!list) return;
  var next = list.state().filt.need === kind ? '' : kind;
  bkNeedsNarrowBills(next, list.state().filt.need || ''); /* before the list paints again: an open party reads its bills for the pressed reason */
  list.filter('need', next);
  bkNeedsHead();
}
/** the reason the Dues list is narrowed to right now ('' for none, and for "needs you" as a whole): a party opened while a reason chip is pressed starts on that reason (cap-books.js bkPbOf asks) */
function bkNeedPressed() {
  var list = typeof CBList !== 'undefined' && CBList.get('dues'),
    kind = (list && list.state().filt.need) || '';
  return BK_NEED[kind] ? kind : '';
}
/**
 * DISPUTED CLICK (walk 24 Dec 2026, FW24-06: "if you click the disputed, will it bring the transaction"): a pressed header chip shows exactly the matching bills, on Receivables and Payables alike.
 * Every party's bills go to the Needs you tab narrowed to that reason (the server filters: GET /party/:id/bills?why=), and the answer held is dropped so an open row reads again. A press that clears the chip, or "needs you" as a whole, takes the reason off. Nothing is filtered or counted here.
 */
function bkNeedsNarrowBills(kind, was) {
  var why = BK_NEED[kind] ? kind : '';
  Object.keys(BK.pb || {}).forEach(function (pid) {
    var state = BK.pb[pid];
    if (state.list !== 'dues' || (state.q.tab === 'needs' && state.q.why === why)) return;
    if (!why && state.q.why !== was) return; /* the chip is let go: only a party still on that chip's reason goes back to its whole Needs you tab; one the person moved to Open or All stays where they put it */
    bkPbSet(pid, { tab: 'needs', why: why, paid: false, band: '' }, false, true); /* the party pane's ONE setter; it reads when the list draws it again */
  });
}
/** a chip on a party row: that party opens on its Needs you tab, narrowed to the reason */
function bkNeedOpen(event, pid, kind) {
  event.stopPropagation();
  bkPbSet(pid, { tab: 'needs', why: kind, paid: false, band: '' });
  var list = CBList.get('dues');
  if (list) list.open(pid, true);
}
/* UX-211: Dues is the two sides together; a book holding only ONE side shows the same list under Receivables or Payables, so the menu keeps that one entry (the page's own /dues read; unknown yet = both stay; an open Dues keeps its button) */
window.cbDuesTwin = function (active) {
  if (typeof placeOn === 'function' && placeOn('duesrow')) return false; /* the one Dues page holds both sides, so the menu never folds it into one of them */
  return active !== 'dues' && !!BK.duesRaw && !bkDuesRows('rcv').length !== !bkDuesRows('pay').length;
};
window.cbDuesNavHid = false;
/** the menu paint asks whether the twin entry is hidden for this view, and the answer is kept for cbDuesNav below (the one writer of cbDuesNavHid) */
window.cbDuesNavSync = function (active) {
  window.cbDuesNavHid = window.cbDuesTwin(active);
  return window.cbDuesNavHid;
};
window.cbDuesNav = function () {
  var current = document.querySelector('#nav .nav-btn.active'),
    view = current ? current.dataset.view : '';
  if (window.cbDuesTwin(view) !== window.cbDuesNavHid && typeof navPaint === 'function' && document.getElementById('nav').innerHTML) navPaint(view);
};
/** under a bill's Still owed: the money on account the server counted against it (from_account_minor), '' when none. ONE helper for every list of a party's bills */
function bkFromAccountHTML(minor, currency) {
  return Number(minor) > 0 ? '<small class="hint" data-b="from-account" style="display:block">' + esc(txf('{amt} from money on account', { amt: bkMoney(Number(minor), currency) })) + '</small>' : '';
}
