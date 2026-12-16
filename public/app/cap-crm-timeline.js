/* cap-crm-timeline.js — CB CRM: a party's whole history, answered 50 at a time by the server (the record's Timeline tab).
 * OWNS      the entry fillers (crmEntryWord · crmEntryFillers · crmFill*, moved from cap-crm-record.js for the file-size ratchet) · the When cell (crmWhenCell, crmDocDay, crmDocWord) · the ledger entry's line (crmLedgerLine) · the failed-read state (crmTimelineFailure) · the timeline's kind filter (CRM_TAB_KINDS, crmTlWant) · the paged read (crmTlLoad) · its Filters (crmTlFilters) · the CBList mount (crmTimelineView); moved out of cap-crm-record.js (2026-11-17, size ratchet; behaviour unchanged)
 * CALLED BY crm.html (<script src>, after cap-crm-record.js) · cap-crm-record.js (crmRecordPaint → crmTimelineView; the click door → crmTlLoad)
 * FLOW      crmTimelineView(party, token) → CBList mount → crmTlLoad(more) reads the next page (crmTimeline) → rows are drawn by crmEntryFrom / crmTlCols (cap-crm-record.js)
 * CARD      11-crm-and-marketing/crm-record
 * The server decides what a tab holds; nothing is added up here.
 */
'use strict';
/* the timeline's cells and lines (moved here with the list: the When cell, a document's day and name, the ledger line, the failed-read state) */
/** the timeline as the API sends it ({ entries: [{ kind, at, … }] }, kinds chit · message · dispute · ledger · interaction · followup · followup_done · change) → the page's entry grammar */
/** a sale to a customer is an Invoice, a supplier's is a Bill (the pack's words); a party that is both reads as a Bill */
function crmDocWord() {
  var roles = (CRMR.p && CRMR.p.roles) || [];
  return roles.indexOf('customer') >= 0 && roles.indexOf('supplier') < 0 ? 'Invoice' : 'Bill';
}
/** a document's own day (YYYY-MM-DD) as a label: Today / Yesterday by the SHOP's day (the server's shop_day), else the date */
function crmDocDay(day) {
  var shop = crmShopDay();
  return day === shop ? tx('Today') : day === crmDayPlus(shop, -1) ? tx('Yesterday') : bkDate(day);
}
/** the When cell: a document shows ITS date, with the day it was entered smaller beneath when that differs */
function crmWhenCell(entry) {
  if (!entry.doc_date) return esc(crmWhen(entry.at));
  var entered = entry.at ? crmLocalISO(new Date(entry.at)) : '';
  return (
    '<span data-testid="crm-docdate-' + esc(entry.id) + '">' + esc(crmDocDay(entry.doc_date)) + '</span>' +
    (entered && entered !== entry.doc_date ? '<br><span class="sub" data-testid="crm-entered-' + esc(entry.id) + '">' + esc(tx('entered')) + ' ' + esc(crmDocDay(entered)) + '</span>' : '')
  );
}
/** the document in its own words: kind (an Invoice to a customer, a Bill from a supplier) + its print number; the date is the document's, in the When column */
function crmLedgerLine(entry, kind) {
  var word = tx(entry.ledger_kind === 'bill' ? crmDocWord() : 'Payment'),
    number = cbIsRawId(entry.ref) || !entry.ref ? '' : entry.ref;
  if (kind !== 'payment') return word + (number ? ' ' + number : '');
  return word + (number ? ' · ' + number : entry.amount_minor != null ? ' ' + bkMoney(entry.amount_minor, entry.currency) : '');
}
/** R70: a history that could not be read is NOT an empty history: the list says so (the record's other sections still show) and offers Try again */
function crmTimelineFailure(rec) {
  return {
    state: function () {
      return rec.timeline_failed ? 'error' : null;
    },
    error: function () {
      return { title: tx("Couldn't load the history."), sub: tx('The record’s other sections still show.') };
    },
    onRetry: function () {
      crmRecordOpen(CRM.route);
    }
  };
}

/* ═══ THE TIMELINE — the whole history, answered 50 at a time by the server (never read all at once) ════════════════════
   A CBList mount like every list: the kind filter and the search sit in the unit's own Filters and search box (the head stays three rows);
   the page asks the server again when either changes (crmWatch), and asks for the next 50 when the rows are scrolled to the end. */
/** which entry kinds each tab of the timeline shows */
var CRM_TAB_KINDS = {
  messages: ['message', 'message_internal'],
  bills: ['bill', 'payment', 'chit', 'dispute'],
  notes: ['call', 'visit', 'whatsapp', 'note'],
  mail: ['mail'],
  followups: ['followup']
};
/** is the entry's kind one the open tab shows? ('all' or no tab shows every kind) */
function crmTlKindWanted(timeline, entry) {
  if (!timeline.kind || timeline.kind === 'all') return true;
  return (CRM_TAB_KINDS[timeline.kind] || []).indexOf(entry.kind) >= 0;
}
/** does the entry's line contain the search text (any case)? an empty search matches all */
function crmTlTextWanted(timeline, entry) {
  if (!timeline.q) return true;
  return String(entry.line || '').toLowerCase().indexOf(String(timeline.q).toLowerCase()) >= 0;
}
/** does this entry belong on the open tab (its kind) and match the search box (its line)? */
function crmTlWant(timeline, entry) {
  return crmTlKindWanted(timeline, entry) && crmTlTextWanted(timeline, entry);
}
/** Reads pages of 50 from `next` (a time cursor) until a screenful of wanted entries or the end of the history: { list, next, reply } — or null when a newer load took over. */
async function crmTlReadPages(timeline, generation, next) {
  var list = [],
    pages = 0,
    reply;
  do {
    reply = await api('crmTimeline', { params: { id: timeline.p.party_id }, query: { before: next || '', limit: 50 } });
    if (generation !== timeline.gen) return null;
    list = list.concat(
      crmEntriesFrom(reply).filter(function (entry) {
        return crmTlWant(timeline, entry);
      })
    );
    next = (reply && reply.next_before) || null;
    pages++;
  } while (next && list.length < 30 && pages < 8);
  return { list: list, next: next, reply: reply };
}
/** Marks the timeline as loading a first page (more = false: the entries are cleared and the list shows its loading state) or a further one. */
function crmTlBegin(timeline, more) {
  timeline.busy = !!more;
  if (more) return;
  timeline.state = 'loading';
  timeline.entries = [];
  if (CRMR.tlApi) CRMR.tlApi.refresh();
}
/** keeps one read page on the timeline: its entries (after the earlier ones when more), the next cursor, the per-kind counts */
function crmTlApply(timeline, more, pageRead) {
  timeline.entries = (more ? timeline.entries : []).concat(pageRead.list);
  timeline.next = pageRead.next;
  timeline.counts = (pageRead.reply && pageRead.reply.counts) || timeline.counts || {};
  timeline.state = 'ready';
}
/** Loads the timeline's first page (more = false) or the next one (more = true) and repaints the list; a failed read leaves the 'error' state with Try again. */
async function crmTlLoad(more) {
  var timeline = CRMR.tl;
  if (!timeline || (more && (timeline.busy || !timeline.next))) return;
  var generation = ++timeline.gen;
  crmTlBegin(timeline, more);
  try {
    /* the API pages by time only (?before=<iso>&limit=<n>): it has no kind or text filter and sends no per-kind counts. The page keeps the entries that fit
       the tab and the search, and asks for the next page until it has a screenful or the history ends. */
    var pageRead = await crmTlReadPages(timeline, generation, more ? timeline.next : '');
    if (!pageRead) return;
    crmTlApply(timeline, more, pageRead);
  } catch (failure) {
    if (generation !== timeline.gen) return;
    timeline.state = 'error';
    timeline.err = failure;
  }
  timeline.busy = false;
  if (CRMR.tlApi) CRMR.tlApi.refresh({ filters: crmTlFilters(timeline) });
}
/** the one Filters entry of the timeline: the kind picker, each option with its count (a kind with none is left out). */
function crmTlFilters(timeline) {
  return [
    {
      key: 'kind',
      label: tx('Show'),
      all: tx('All') + (timeline.counts.all != null ? ' (' + timeline.counts.all + ')' : ''),
      match: function () {
        return true;
      },
      options: CRM_TABS.filter(function (item) {
        return item[0] !== 'all' && (timeline.counts[item[0]] == null || timeline.counts[item[0]] > 0);
      }).map(function (item) {
        return { v: item[0], label: tx(item[1]) + (timeline.counts[item[0]] != null ? ' (' + timeline.counts[item[0]] + ')' : '') };
      })
    }
  ];
}
/** The page bar of the timeline: back to the record, and the Log button (or why it is view-only). */
function crmTlBar(party) {
  crmBar(
    '<a href="#/party/' + esc(crmKey(party)) + '" data-testid="crm-back">‹ ' + esc(party.display_name) + '</a>',
    crmEdit()
      ? '<button data-cbsid="CRM006-B19" type="button" class="act sm" data-crm="rlog" data-testid="crm-act-log">+ ' + esc(tx('Log a call or note')) + '</button>'
      : crmViewOnlyBtn('crm-act-log', '+ ' + tx('Log a call or note'), crmViewWhy()),
    true
  );
}
/** The list head: the title and, once ready and counted, "n of total" for the open tab. */
function crmTlHead(timeline, party) {
  return {
    title: tx('Timeline') + ' · ' + party.display_name,
    chips: timeline.state === 'ready' && timeline.counts[timeline.kind] != null ? [{ text: timeline.entries.length + ' ' + tx('of') + ' ' + timeline.counts[timeline.kind], tid: 'crm-tl-of' }] : []
  };
}
/** The list's state word for the CBList: loading, error, or null when it can show rows. */
function crmTlListState(timeline) {
  return timeline.state === 'loading' ? 'loading' : timeline.state === 'error' ? 'error' : null;
}
/** The timeline list's states and words for the CBList: the head, loading/error state with Try again, the empty message, the search box. */
function crmTlListStates(timeline, party) {
  return {
    head: function () {
      return crmTlHead(timeline, party);
    },
    state: function () {
      return crmTlListState(timeline);
    },
    error: function () {
      return { title: tx("Couldn't load the history."), sub: tx('The record’s other sections still show.') };
    },
    onRetry: function () {
      crmTlLoad(false);
    },
    empty: { title: tx('Nothing yet with this party.'), sub: tx('Use Log a call or note.') },
    search: function () {
      var element = document.getElementById('crm_tl').querySelector('[data-cbl-q]');
      return element ? element.value : '';
    },
    searchHint: tx('Search this history')
  };
}
/** The CBList options of the timeline: rows, columns, filters, day groups, scroll-to-load, and what a row opens (its states and words come from crmTlListStates). */
function crmTlListOptions(timeline, party) {
  return Object.assign(crmTlListStates(timeline, party), {
    key: 'crm-timeline',
    t: tx,
    rows: function () {
      return timeline.state === 'ready' ? timeline.entries : [];
    },
    id: function (entry) {
      return entry.id;
    },
    rowTid: function (entry) {
      return 'crm-tl-' + entry.id;
    },
    columns: crmTlCols,
    defaultCols: ['what', 'when', 'state', 'amount'],
    view: 'grid',
    filters: crmTlFilters(timeline),
    group: { default: 'on', tid: 'crm-tl', by: crmDayGroup },
    onScroll: function (box) {
      if (timeline.next && box.scrollTop + box.clientHeight >= box.scrollHeight - 160) crmTlLoad(true);
    },
    onOpen: crmEntryOpen,
    next: crmEntryNext
  });
}
/** Mounts the timeline page for party `p`: the bar, a CBList (kind filter, search, day groups, scroll-to-load) and the first read. `token` is the router's token (unused here). */
function crmTimelineView(party, token) {
  var node = document.getElementById('screen');
  var timeline = (CRMR.tl = { p: party, kind: 'all', q: '', entries: [], next: null, counts: {}, state: 'loading', gen: 0, err: null, busy: false });
  crmTlBar(party);
  node.className = 'screen flush';
  node.innerHTML = '<div id="crm_tl" data-testid="crm-timeline"></div>';
  if (CRMR.tlApi) {
    try {
      CRMR.tlApi.destroy();
    } catch (failure) {
      cbQuiet('crm timeline: the old list was not torn down, the new one mounts anyway', failure);
    }
  }
  var host = document.getElementById('crm_tl');
  CRMR.tlApi = CBList.mount(host, crmTlListOptions(timeline, party));
  crmWatch(host, function (change) {
    timeline.kind = change.filt.kind || 'all';
    timeline.q = change.q;
    crmTlLoad(false);
  });
  crmTlLoad(false);
}
/** a timeline entry's words: an api status or category as a sentence ("not_paid" reads "Not paid"), empty for nothing */
function crmEntryWord(text) {
  text = String(text || '').replace(/_/g, ' ');
  return text ? tx(text.charAt(0).toUpperCase() + text.slice(1)) : '';
}
/** WHO and by which door: the party placed it ("athi · online shop"), or you did */
function crmChitBy(entryRow, e) {
  var party = CRMR.p,
    whoName = party ? partyNameOf(party) : '',
    channelWords = entryRow.theirs && /order/i.test(e.purpose || '') ? CRM_CHANNEL[CRMR.added] : '';
  return entryRow.theirs ? whoName + (channelWords ? ' · ' + tx(channelWords) : '') : tx('You');
}
/** a chit row: its title or bill number, status, value (major units) and who placed it */
function crmFillChit(entryRow, e) {
  var word = crmEntryWord;
  entryRow.kind = e.doc_kind === 'bill' ? 'bill' : 'chit';
  entryRow.src = 'chit';
  entryRow.purpose = e.purpose || '';
  entryRow.line = crmNoDate(e.title) || e.bill_no || word(e.purpose) || tx('Chit');
  if (e.status) entryRow.state = { word: word(e.status) };
  if (e.value != null) {
    entryRow.amount_minor = bkToMinor(e.value, e.currency);
    entryRow.currency = e.currency;
  } // summary_json total_value is in MAJOR units, not minor
  entryRow.theirs = e.direction === 'in';
  entryRow.by = crmChitBy(entryRow, e);
}
/** a message row: its text and who sent it */
function crmFillMessage(entryRow, e) {
  entryRow.line = e.text || '';
  entryRow.by = e.who || '';
}
/** a dispute row: its category and status */
function crmFillDispute(entryRow, e) {
  entryRow.line = tx('Dispute') + (e.category ? ' · ' + crmEntryWord(e.category) : '');
  if (e.status) entryRow.state = { word: crmEntryWord(e.status), tone: 'red' };
}
/** a ledger row: bill or payment, its amount and day, and the ledger line words */
function crmFillLedger(entryRow, e) {
  entryRow.kind = e.ledger_kind === 'bill' ? 'bill' : 'payment';
  entryRow.src = 'ledger';
  entryRow.amount_minor = e.amount_minor;
  entryRow.currency = e.currency;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(e.doc_date || ''))) entryRow.doc_date = e.doc_date; /* a day the wire cut short ("Thu Oct 08") is not kept: the When cell then shows the entry's own moment */
  entryRow.line = crmLedgerLine(e, entryRow.kind);
}
/** a call, visit, WhatsApp or note: its body and direction */
function crmFillInteraction(entryRow, e) {
  var interactionKind = e.interaction_kind;
  entryRow.kind = interactionKind === 'message' ? 'whatsapp' : CRM_KIND[interactionKind] ? interactionKind : 'note';
  entryRow.line = e.body || '';
  entryRow.direction = e.direction || '';
}
/** a follow-up row: what it is about */
function crmFillFollowup(entryRow, e) {
  entryRow.line = e.what || '';
}
/** a done follow-up row: "Done" and what it was about */
function crmFillFollowupDone(entryRow, e) {
  entryRow.kind = 'followup';
  entryRow.line = tx('Done') + ' · ' + (e.what || '');
}
/** a change row: the change's words and who made it */
function crmFillChange(entryRow, e) {
  entryRow.line = crmChangeLine(e, crmEntryWord);
  entryRow.by = crmWho(e.by); /* R109: a change row never says who by a shop id */
}
/** a stage move: who · when · from → to (the server's memberships row; the words are the Leads module's CRM_STAGE) */
function crmFillStage(entryRow, e) {
  var stageWords = typeof CRM_STAGE === 'object' ? CRM_STAGE : {},
    to = tx(stageWords[e.stage] || e.stage || '');
  entryRow.line = e.from ? txf('Moved to {to} · from {from}', { to: to, from: tx(stageWords[e.from] || e.from) }) : txf('Added as {to}', { to: to });
  entryRow.by = crmWho(e.by);
}
/** how each kind of timeline row fills the page's entry (kind · line · by · state · amount): kind → the function that changes the entry in place */
function crmEntryFillers() {
  return {
    chit: crmFillChit,
    message: crmFillMessage,
    dispute: crmFillDispute,
    ledger: crmFillLedger,
    interaction: crmFillInteraction,
    followup: crmFillFollowup,
    followup_done: crmFillFollowupDone,
    change: crmFillChange,
    stage: crmFillStage
  };
}
