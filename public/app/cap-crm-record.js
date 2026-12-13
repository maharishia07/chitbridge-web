/* cap-crm-record.js — CB CRM: ONE party's record, its timeline, the Log sheet, the Next block, and the party edit.
 * FLOW  crmRecordOpen(route) → the party and timeline reads (crmParty · crmTimeline) → crmRecordPaint → the actions greyed by the server's may/why
 * CARD 11-crm-and-marketing/crm-record
 * OWNS  one party's record page and its timeline: the wire entry to page entry grammar (crmEntryFrom), the bill facts, the Log sheet, the party edit
 * CALLED BY  crm.html, through the router in cap-crm.js (crmRecordOpen)
 * Loaded by crm.html after cap-crm.js (which owns the list, the router and the shared helpers). docs/design/crm/REQUIREMENT-record.md ·
 * REQUIREMENT-timeline.md · FLOWS F3–F8 · the designer handoff, where the FROZEN list standard wins: both timeline views are CBList
 * mounts (the record's latest five, and the full server-paged history) — no entry, row or card is drawn by hand.
 *
 * ⭐ REUSE (rule 1): CBList (every list) · partyDueChipHTML / partyBooksHTML / partyStatementLoad / partyEditOpen / payOpen / bkMoney / bkDate
 * (cap-books.js — the Ledger block, the dues chip, the edit sheet, Receive/Pay) · openChitSheet (chit-sheet.js — a chit, bill or message
 * opens in place) · CBLedger.run (accounts-shell.js — the Switch on) · custPatch/supPatch/custAdd (the existing relationship routes).
 * ⭐ ONE CALCULATION (rule 2): no money, no due-ness, no step and no on-ChitBridge is worked out here. Amounts are `amount_minor` /
 * `balance_minor` / `credit_limit_minor` painted by bkMoney; "late" is the server's; a bill's step word is the server's `state.word`;
 * the place-of-supply words are mapped from the server's `supply_type`.
 * ⭐ NEW PATHS (rule 4): the identity block + Next block + entry grammar (REQUIREMENT-record §4 — nothing gathered these per party; each
 * is an arrangement of existing tokens), the Log sheet (no store or sheet for a call/visit/note existed), `crmRemove` (DELETE /api/crm/parties/:id).
 */
'use strict';
var CRMR = { tok: 0, p: null, rec: null, menu: false, tl: null, tlApi: null, headApi: null, keep: {} };

/* what a kind looks like: [icon, tone-when-the-state-gives-none, word for screen readers] */
var CRM_KIND = {
  chit: ['chit', '', 'Chit'],
  message: ['msg', 'blue', 'Message'],
  message_internal: ['msg', '', 'Internal message'],
  bill: ['bill', '', 'Bill'],
  payment: ['pay', 'green', 'Payment'],
  dispute: ['flag', 'red', 'Dispute'],
  call: ['phone', '', 'Call'],
  visit: ['pin', '', 'Visit'],
  whatsapp: ['wa', 'green', 'WhatsApp'],
  note: ['note', '', 'Note'],
  mail: ['mail', '', 'Mail'],
  followup: ['clock', 'amber', 'Follow-up'],
  change: ['pencil', '', 'Change'],
  link: ['link', 'green', 'Linked'],
  stage: ['pencil', '', 'Stage'] /* a lead's move (memberships, read by the timeline — FX-L2C F7) */
};
var CRM_TABS = [
  ['all', 'All'],
  ['messages', 'Messages'],
  ['bills', 'Bills'],
  ['notes', 'Notes & calls'],
  ['mail', 'Mail'],
  ['followups', 'Follow-ups']
];
var CRM_SUPPLY = { intra: 'Same state — CGST and SGST', inter: 'Another state — IGST' };
var CRM_ADDED = {
  counter: 'Your counter',
  storefront: 'Your online shop',
  catalogue: 'Your online shop',
  handle: 'A User ID search',
  name: 'A name you typed',
  chit: 'A chit',
  import: 'An import'
};
var CRM_CHANNEL = { catalogue: 'online shop', storefront: 'online shop', counter: 'counter' };
/** a title that repeats the entry's own date ("Order · 09 Oct") loses the date: the When column says it once (C17) */
function crmNoDate(text) {
  text = String(text || '');
  if (!text) return '';
  var u = text
    .replace(/\s*[\u00b7,(\-\u2013\u2014]*\s*\b\d{4}-\d{2}-\d{2}\b\)?\s*$/, '')
    .replace(/\s*[\u00b7,(\-\u2013\u2014]*\s*\b\d{1,2}[ /-](?:[A-Za-z]{3,9}|\d{1,2})\.?(?:[ ,/-]+\d{2,4})?\)?\s*$/, '')
    .replace(/[\s\u00b7,\-\u2013\u2014]+$/, '');
  return u || text;
}
/** bills only, and the orders that have not been billed yet - from the entries the page already holds (C18/C22). The bill COUNT and the last bill date come from the server when the record sends them (`bills` = { n, last_at } on GET /api/crm/parties/:id, the whole history, LV-17): a page of the timeline is only the newest 100 entries and would undercount a busy party. Without it (an older api), the entries decide as before. */
function crmBillFacts(entries, serverBills, serverUnbilled) {
  var chitBills = 0,
    ledBills = 0,
    lastBill = '',
    /* RC13: the unbilled figure is the API's ONE answer (work-rows.unbilledByParty, as `unbilled` on the record); never re-added from the timeline page. Absent (a truncated shop) = no figure, never a made-up one */
    unbilledFacts = serverUnbilled && typeof serverUnbilled === 'object' ? serverUnbilled : { n: 0, minor: 0, currency: null };
  (entries || []).forEach(function (e) {
    if (e.kind === 'bill') {
      if (e.src === 'ledger') ledBills++;
      else chitBills++;
      if (!lastBill || String(e.doc_date || e.at).slice(0, 10) > String(lastBill).slice(0, 10)) lastBill = e.doc_date || e.at; /* the bill's own date, not the day it was recorded (CIR-R8-15) */
    }
  });
  if (serverBills && serverBills.n != null) return { bills: Number(serverBills.n) || 0, lastBill: serverBills.last_at || '', unbilled: unbilledFacts };
  return { bills: Math.max(chitBills, ledBills), lastBill: lastBill, unbilled: unbilledFacts };
}
var CRM_CHAN = { chitbridge: 'ChitBridge', email: 'E-mail', phone: 'Phone', sms: 'SMS', whatsapp: 'WhatsApp' };

/* ═══ THE API'S REAL SHAPES (chitbridge-api routes/crm.js) → the shapes this page paints ═════════════════════════════════
   ⚠️ Found live 2026-10-03: GET /api/crm/parties/:id sends roles as an OBJECT, merged_from as { party_id, party_no }, points as
   { programme, points, worth } and NO contacts / prefs / timeline_head; the old reader spread it over the list row, crmRoleChips threw on the
   object, and the record sat on "Reading…" for good. The mapping is HERE, once, so the painter below still reads one shape. */
function crmRecordFrom(rec, party) {
  var record = Object.assign({}, rec || {});
  record.roles = crmRolesList(record.roles);
  if (record.merged_from && typeof record.merged_from === 'object') record.merged_from = record.merged_from.party_no || record.merged_from.party_id || null;
  if (record.points && record.points.balance == null && record.points.points != null) record.points = Object.assign({}, record.points, { balance: record.points.points });
  if (!record.contacts) {
    var phoneText = record.phone || record.otp_contact || (party && party.phone) || '',
      emailText = crmRealEmail(record.email || (party && party.email) || '');
    record.contacts = { phones: phoneText ? [phoneText] : [], emails: emailText ? [emailText] : [], address: null };
  }
  /* O6 / C9: an internal sign-in handle (…@<shop>.cr) is not an e-mail, wherever it came from */
  if (record.contacts && Array.isArray(record.contacts.emails))
    record.contacts = Object.assign({}, record.contacts, { emails: record.contacts.emails.map(crmRealEmail).filter(Boolean) });
  if (record.gstn_profile === undefined) record.gstn_profile = record.gstin && record.gstin.differs ? record.gstin.theirs : null; // the API says "differs"; the page offers "Use theirs"
  /* the credit terms come in `terms`, one per side; the painter and the edit sheet read them off the side */
  ['customer', 'supplier'].forEach(function (item) {
    if (record[item] && record.terms && record.terms[item]) record[item] = Object.assign({}, record[item], record.terms[item]);
  });
  if (record.customer && record.customer.last_bill_at === undefined) record.customer = Object.assign({}, record.customer, { last_bill_at: record.customer.last_txn_at });
  if (!Array.isArray(record.followups)) record.followups = [];
  return record;
}
/** who made a change, in words; a machine's id (a shop uuid) is never a name, so it says nothing (R109) */
function crmWho(by) {
  return cbIsRawId(by) ? '' : by || '';
}
/** RAIL-146h: a chit or ledger entry whose money the server took off (a cost-blind reader: figure null + cost_hidden) is marked, so the Amount column says "hidden" and not a dash */
function crmMarkHidden(entry, wire) {
  var figure = entry.src === 'chit' ? wire.value : wire.amount_minor;
  if ((entry.src === 'chit' || entry.src === 'ledger') && figure == null && wire.cost_hidden) entry.amount_hidden = true;
  return entry;
}
/** A-F-36: a change row in the owner's words and money: "credit_limit_minor" is "Credit limit" in the shop's money, "tax_id:ABN" is "ABN" (never a field name or cents) */
function crmChangeLine(e, word) {
  var field = String(e.field || ''),
    label,
    show = function (v) {
      return v == null ? '—' : v;
    };
  if (field === 'credit_limit_minor') {
    label = tx('Credit limit');
    show = function (v) {
      return v == null ? '—' : bkMoney(Number(v), (window.CRM && window.CRM.currency) || undefined);
    };
  } else if (field.indexOf('tax_id:') === 0) label = field.slice(7).toUpperCase();
  else label = word(field);
  return label + (e.old != null || e.new != null ? ': ' + show(e.old) + ' → ' + show(e.new) : '');
}
/** a timeline entry's words: an api status or category as a sentence ("not_paid" reads "Not paid"), empty for nothing */
function crmEntryWord(text) {
  text = String(text || '').replace(/_/g, ' ');
  return text ? tx(text.charAt(0).toUpperCase() + text.slice(1)) : '';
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
  /* WHO and by which door: the party placed it ("athi · online shop"), or you did */
  var party = CRMR.p,
    whoName = party ? partyNameOf(party) : '',
    channelWords = entryRow.theirs && /order/i.test(e.purpose || '') ? CRM_CHANNEL[CRMR.added] : '';
  entryRow.by = entryRow.theirs ? whoName + (channelWords ? ' · ' + tx(channelWords) : '') : tx('You');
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
  if (/^d{4}-d{2}-d{2}$/.test(String(e.doc_date || ''))) entryRow.doc_date = e.doc_date; /* a day the wire cut short ("Thu Oct 08") is not kept: the When cell then shows the entry's own moment */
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
/** the entry the page's own grammar reads from one timeline row of the server's answer */
function crmEntryFrom(e, i) {
  if (e && e.line != null && e.id != null) return e; // already the page's grammar (the design stand-in's) — accepted as is
  var at = e.at || '',
    k = e.kind,
    key = e.interaction_id || e.followup_id || e.dispute_id || e.membership_id || e.chit_id || e.ref || e.field || '';
  /* a stable id (it is the row's test id and its key): the API's own id for the thing, plus the time where the same id can appear twice (a message, a ledger item, a change) */
  var entryRow = { at: at, kind: k, line: '', by: '', id: k + '-' + key + (/^(message|ledger|change|followup_done)$/.test(k) ? '-' + Date.parse(at) : '') };
  if (e.chit_id) entryRow.chit_id = e.chit_id;
  if (e.followup_id) entryRow.followup_id = e.followup_id;
  var fillers = crmEntryFillers(),
    fill = Object.prototype.hasOwnProperty.call(fillers, k) ? fillers[k] : null;
  if (fill) fill(entryRow, e);
  else entryRow.line = e.line || e.title || '';
  return crmMarkHidden(entryRow, e);
}
function crmEntriesFrom(r) {
  return ((r && r.entries) || []).map(crmEntryFrom);
}

/* ═══ THE TIMELINE ENTRY — one grammar for every kind: mark · line · by · time · chip (REQUIREMENT-timeline §4) ═══════ */
var CRM_LONG = 110;
/** a long call / visit / WhatsApp / note ends "…" and opens in place to its whole text (REQUIREMENT-timeline §4) */
function crmEntryLine(e) {
  var text = String(e.line || '');
  return /^(call|visit|whatsapp|note)$/.test(e.kind) && text.length > CRM_LONG ? text.slice(0, Math.max(text.lastIndexOf(' ', CRM_LONG), 40)) + '…' : text;
}
/** the "what" cell of one timeline row: kind icon, headline and state */
function crmEntryWhat(e) {
  var k = CRM_KIND[e.kind] || CRM_KIND.note,
    tone = (e.state && e.state.tone) || k[1] || '';
  var unread = e.thread && e.thread.unread;
  return (
    '<div class="entry' + (e.theirs ? ' theirs' : '') + '" data-testid="crm-entry-' + esc(e.id) + '" data-kind="' + esc(e.kind) +
    '"><span class="mk ' + esc(tone) + '" title="' + esc(tx(k[2])) + '">' + crmIcon(k[0]) + '<span class="sr-only">' + esc(tx(k[2])) +
    '</span></span>' + '<span class="tx"><span' + (unread ? ' class="unread-line"' : '') + '>' +
    (unread ? '<span class="udot" title="' + esc(tx('Unread')) + '"></span> ' : '') + esc(crmEntryLine(e)) + '</span>' +
    (e.kind === 'message_internal' ? '<span class="tagi">' + esc(tx('internal')) + '</span>' : '') +
    (e.thread && e.thread.count > 1 ? ' <span class="sub">+' + (e.thread.count - 1) + ' ' + esc(tx('more')) + '</span>' : '') + '<span class="by">' +
    (e.theirs ? '<span style="color:var(--blue-i)">↙</span> ' : '') + esc(e.by || '') +
    (e.direction ? (e.by ? ' · ' : '') + esc(tx(e.direction === 'in' ? 'incoming' : 'outgoing')) : '') + '</span></span></div>'
  ); /* never a lone "· out" (ai-eye E-16/E-20) */
}
function crmEntryState(e) {
  var h = '';
  if (e.state && e.state.word)
    h += '<span class="tag ' + esc(e.state.tone || '') + '" data-testid="crm-state-' + esc(e.id) + '">' + esc(e.state.word) + '</span>';
  if (e.fix && crmEdit())
    h += ' <button data-cbsid="CRM006-B01" type="button" class="crm-mini" data-crm="fixaddr" data-testid="crm-fix-' + esc(e.id) + '">' + esc(tx(e.fix)) + '</button>';
  return h || '<span class="sub">—</span>';
}
/** the Amount cell of a timeline entry: the figure, else "hidden" (the shop may not see it) or a dash */
function crmEntryAmount(e) {
  return e.amount_minor != null
    ? '<span class="mono" data-testid="crm-amt-' + esc(e.id) + '">' + esc(bkMoney(e.amount_minor, e.currency)) + '</span>'
    : '<span class="sub"' + (e.amount_hidden ? ' data-testid="crm-amt-hidden-' + esc(e.id) + '"' : '') + '>' + (e.amount_hidden ? esc(tx('hidden')) : '—') + '</span>';
}
/** the column set of the record timeline list */
function crmTlCols() {
  return [
    { key: 'what', label: 'What', prio: 1, w: 560, html: true, cell: crmEntryWhat, value: (e) => e.line },
    { key: 'when', label: 'When', prio: 2, w: 150, html: true, cell: crmWhenCell, value: (e) => e.doc_date || e.at },
    { key: 'amount', label: 'Amount', prio: 2, w: 120, pin: 'end', html: true, cell: crmEntryAmount, value: (e) => (e.amount_minor == null ? '' : e.amount_minor) },
    { key: 'state', label: 'State', prio: 3, w: 210, html: true, cell: crmEntryState, value: (e) => (e.state && e.state.word) || '' }
  ];
}
/** the expanded part of a timeline entry: its full text (call, visit, WhatsApp, note) and who wrote it and when */
function crmEntryNext(e) {
  var long = /^(call|visit|whatsapp|note)$/.test(e.kind);
  return (
    '<div data-testid="crm-entry-next-' +
    esc(e.id) +
    '">' +
    (long
      ? '<div style="white-space:pre-wrap;max-width:72ch;overflow-wrap:anywhere" data-testid="crm-entry-full-' + esc(e.id) + '">' + esc(e.line) + '</div>'
      : '') +
    CBList.nextRow(
      ['<span style="color:var(--muted)">' + esc(tx('By')) + '</span> ' + esc(e.by || '—') + ' · ' + esc(bkDate(e.at)) + ' ' + esc(bkTime(e.at))],
      []
    ) +
    '</div>'
  );
}
function crmEntryOpen(e) {
  if (e.chit_id) return openChitSheet(e.chit_id);
  if (e.followup_id) return crmGo('#/followups');
}
function crmDayGroup(e) {
  var date = new Date(e.at);
  return [crmDayWord(e.at), isNaN(date) ? 'x' : crmLocalISO(date)];
}

/* ═══ THE RECORD ═════════════════════════════════════════════════════════════════════════════════════════════════ */
/** the record read or paint failed: a plain line and Try again in the loading spot (or under the header, or alone), never "Reading…" for good */
function crmRecordOpenFailed(node) {
  var loadingNode = node.querySelector('.loadwrap'),
    html =
      '<div class="empty" data-testid="crm-rec-error"><div class="t">' +
      esc(tx("Couldn't open this party.")) +
      '</div><button data-cbsid="CMP009" type="button" class="act ghost" data-crm="recretry" data-testid="crm-rec-retry">' +
      esc(tx('Try again')) +
      '</button></div>';
  if (loadingNode) loadingNode.outerHTML = html;
  else {
    var recNode = node.querySelector('.rec');
    if (recNode) recNode.insertAdjacentHTML('beforeend', html);
    else node.innerHTML = '<div class="content">' + html + '</div>';
  }
}
/** the two reads behind a record: [the record, its timeline head]; a walk-in has neither; a refused timeline is said with its code and calls onTimelineFailed */
function crmRecordReads(party, onTimelineFailed) {
  if (party.kind === 'walk-in') return Promise.resolve([{}, null]);
  return Promise.all([
    api('crmParty', { params: { id: party.party_id } }),
    api('crmTimeline', { params: { id: party.party_id }, query: { limit: 100 } }).catch(function (failure) {
      cbRefusalSaid(failure, tx("Couldn't load the history.")); /* the history card says exactly this: the api's code rides on it */
      onTimelineFailed();
      return null;
    })
  ]);
}
/** the party a record route names: the CRM list is read first when it is not loaded, then the Leads when the key is a lead; null when there is no such row (or the person moved on) */
async function crmRecordParty(route, token, node) {
  if (!CRM.loaded) {
    node.className = 'screen';
    node.innerHTML = '<div class="content"><div class="loadwrap" role="status"><span class="spin"></span>' + esc(tx('Reading…')) + '</div></div>';
    await crmLoad(true);
    if (token !== CRMR.tok) return null;
  }
  var party = CRM.byKey[route.key];
  if (!party && typeof crmLeadsEnsure === 'function') {
    await crmLeadsEnsure();
    if (token !== CRMR.tok) return null;
    party = CRM.byKey[route.key];
  } /* a lead opened from a link: the Leads read first */
  return party;
}
/** the record's first paint: the header from the list row at once (no flash); the sections fill as the record read returns */
function crmRecordLoadingHTML(party) {
  return (
    '<div class="rec" data-testid="crm-record">' +
    crmHeaderHTML(party) +
    '<div class="loadwrap" role="status" data-testid="crm-rec-loading"><span class="spin"></span>' +
    esc(tx('Reading…')) +
    '</div></div>'
  );
}
/** keep the timeline on the record: the latest five are shown; the same read (up to 100) is what "bills" and "orders not billed yet" are counted from - no new route */
function crmRecordTimelineKeep(rec, head, timelineFailed) {
  rec.timeline_all = head ? crmEntriesFrom(head) : [];
  if (!rec.timeline_head) rec.timeline_head = rec.timeline_all.slice(0, 5);
  rec.timeline_failed = timelineFailed && !rec.timeline_head.length;
}
/** open the party record screen for a route, loading the CRM list first when needed */
async function crmRecordOpen(route) {
  var token = ++CRMR.tok,
    node = document.getElementById('screen');
  CRMR.menu = false;
  var party = await crmRecordParty(route, token, node);
  if (token !== CRMR.tok) return;
  if (!party) return crmRecordFold(route, token);
  crmNav(crmIsLead(party) ? 'leads' : 'parties'); /* W-47: the one lead test (cap-crm.js crmIsLead): a lead moved to Customer is on Parties */
  CRMR.p = party;
  CRMR.rec = null;
  var back =
    '<a href="#/parties" data-testid="crm-back">‹ ' +
    esc(tx('Parties')) +
    '</a>' +
    (party.party_no ? ' <span class="sub">/</span> <span class="mono">' + esc(party.party_no) + '</span>' : '');
  crmBar(back, ''); /* no page action on a record */
  if (route.sub === 'timeline') return crmTimelineView(party, token);
  node.className = 'screen';
  node.innerHTML = crmRecordLoadingHTML(party);
  var rec,
    head = null,
    tlFailed = false;
  try {
    /* a walk-in is a phone that holds points, not a party: the API has no record of it (its party_id is null) - the row is all there is */
    var reads = await crmRecordReads(party, function () {
      tlFailed = true; /* R70: a history that could not be read is NOT an empty history: the card says so and offers Try again */
    });
    rec = reads[0];
    head = reads[1];
    crmMaySet(crmMayOf(rec)); /* the server's may/why for this login rides the record (W2-CRM) */
    /* the person may have LEFT this record while the read was out (WX-L2C: a stage move re-reads the record; Leads opened meanwhile, and the
       record painted over the Leads list under the Leads bar): a read that lands on another screen paints nothing */
    if (token !== CRMR.tok || CRM.route !== route) return;
    rec = crmRecordFrom(rec, party);
    CRMR.added = (rec.customer && rec.customer.added_via) || '';
    crmRecordTimelineKeep(rec, head, tlFailed);
    CRMR.rec = rec;
    crmRecordPaint(party, CRMR.rec);
  } catch (e) {
    /* ANY failure — the read or the paint — ends the spinner: a plain line and Try again, never "Reading…" for good */
    if (token !== CRMR.tok || CRM.route !== route) return;
    crmRecordOpenFailed(node);
    return;
  }
  if (route.sub === 'log') crmLogOpen(party);
  else if (route.sub === 'edit') crmEditOpen(party);
}
/** a key that is no row: a folded party opens its keeper once with "Merged from …" (the server answers the keeper's record) */
async function crmRecordFold(route, token) {
  var node = document.getElementById('screen');
  try {
    var rec = await api('crmParty', { params: { id: route.key } });
    if (token !== CRMR.tok) return;
    crmMaySet(rec && rec.may);
    var keeper = rec && CRM.byKey[rec.party_id];
    if (keeper) {
      CRMR.mergedNote =
        (rec.merged_from && (rec.merged_from.party_no || rec.merged_from.party_id)) ||
        (typeof rec.merged_from === 'string' ? rec.merged_from : '') ||
        route.key;
      return crmGo('#/party/' + encodeURIComponent(crmKey(keeper)), true);
    }
  } catch (failure) { crmReadSaid(failure); /* a folded party that cannot be looked up: a refusal changes nothing, a failed read is said */ }
  if (token !== CRMR.tok) return;
  crmBar('<a href="#/parties">‹ ' + esc(tx('Parties')) + '</a>', '');
  node.className = 'screen';
  node.innerHTML =
    '<div class="content"><div class="empty" data-testid="crm-rec-missing"><div class="t">' +
    esc(tx("Couldn't open this party.")) +
    '</div><a class="act ghost" href="#/parties">' +
    esc(tx('Back to parties')) +
    '</a></div></div>';
}
/** a refusal (403, or 404: the ledger is off) says nothing more; a read that failed (5xx, no answer) is said, with the api code */
function crmReadSaid(failure) {
  if (!(failure && failure.status < 500)) toast(cbRefusalSaid(failure, tx('Could not be read')));
}
/** the chip on a party row: what is unbilled, what is due, or settled (the ledger figures the books send) */
function crmDueChip(party) {
  var said = crmUnbilledSaid(party.billFacts && party.billFacts.unbilled, CRM.currency);
  if (!CRM.ledger || party.balance_minor == null) return said ? '<span class="tag amber" data-testid="crm-unbilled">' + esc(said) + '</span>' : '';
  if (!Number(party.balance_minor || 0) && said)
    return (
      '<span class="due settled" data-testid="party-due-' +
      esc(party.party_id) +
      '">' +
      esc(tx('Settled')) +
      ' \u00b7 <span data-testid="crm-unbilled">' +
      esc(said) +
      '</span></span>'
    );
  return crmDueCell(party) + (said ? ' <span class="tag amber" data-testid="crm-unbilled">' + esc(said) + '</span>' : '');
}
/** the record's head: the party's one name (partyNameOf), its legal name when it differs, and the role chips */
function crmHeaderHTML(party) {
  var legal = party.legal_name && party.legal_name !== partyNameOf(party) ? '<div class="legal" data-testid="crm-legal">' + esc(party.legal_name) + '</div>' : '';
  return (
    '<div class="rhead"><h1 data-testid="crm-rec-name">' +
    esc(partyNameOf(party)) +
    '</h1>' +
    legal +
    '<div class="rchips">' +
    crmRoleChips(party) +
    crmRailChip(party) +
    (crmIsLead(party) && !Number(party.balance_minor || 0) ? '' : crmDueChip(party)) +
    crmSegChip(party) +
    crmStageChip(party.lead) +
    '</div></div>'
  ); /* a lead with nothing due is not "Settled": nothing was ever due (WX-L2C) */
}
/** one label and value cell of the identity band; a missing value shows the none-word */
function crmIdCell(k, value, none, testId) {
  return (
    '<div class="c"><div class="k">' +
    esc(tx(k)) +
    '</div><div class="v' +
    (value ? '' : ' none') +
    '" data-testid="' +
    testId +
    '">' +
    (value ? esc(value) : esc(tx(none))) +
    '</div></div>'
  );
}
/** the sentence under a party that is not on the network: why (inactive, a test space, a shopper account, or just not on it) */
function crmIdWhyText(party, on, minted) {
  var shopper =
    party.why_not === 'shopper' ||
    (!on &&
      !minted &&
      !!party.bridge_id &&
      party.why_not !== 'inactive' &&
      party.why_not !== 'other_population'); /* a minted party (kind 'local') is never a shopper account, bridge_id or not (WX-L2C) */
  if (party.why_not === 'inactive') return 'Account inactive — bills are yours only.';
  if (party.why_not === 'other_population') return 'Test space — bills are yours only.';
  return shopper ? 'A shopper account on the network — they order from your shop. Bills are yours only.' : 'Not on the network — bills are yours only.';
}
/** the identity block of a record: names, ids and where the party came from */
function crmIdentityHTML(party, rec) {
  if (party.kind === 'walk-in')
    return (
      '<div class="idblk walk" data-testid="crm-ident"><div class="verdict off">' +
      crmIcon('walk') +
      '<span>' +
      esc(tx('Walk-in — known by phone at the counter. A party number comes when you add them.')) +
      '</span></div></div>'
    );
  var on = !!party.on_chitbridge,
    minted = party.kind === 'local' || !party.bridge_id;
  var cell = crmIdCell;
  var whyText = crmIdWhyText(party, on, minted);
  return (
    '<div class="idblk' +
    (on ? '' : ' local') +
    '" data-testid="crm-ident">' +
    '<div class="cells">' +
    cell('Party no', party.party_no, '—', 'crm-id-no') +
    (!minted && party.user_id ? cell('User ID', party.user_id, '—', 'crm-id-user') : '') +
    (!minted && party.bridge_id ? cell('Network ID', party.bridge_id, '—', 'crm-id-bridge') : '') +
    '</div>' +
    (on
      ? '<div class="verdict on" data-testid="crm-verdict">' +
        crmIcon('link') +
        '<span><b>' +
        esc(tx('On the network')) +
        '</b> — ' +
        esc(tx('bills, orders and messages reach them in their app.')) +
        '</span></div>'
      : '<div class="verdict off" data-testid="crm-verdict">' + crmIcon('house') + '<span>' + esc(tx(whyText)) + '</span></div>') +
    '</div>'
  );
}
/* ── Next: only failing or due things, each with its button (SYSTEM rule 1) ── */
/** a due or late follow-up row with its Done button */
function crmNextFollowupHtml(item, btn) {
  return (
    '<div class="nx" data-testid="crm-next-followup"><span class="ic">' +
      crmIcon('clock') +
      '</span><span class="tx"><b>' +
      (item.late ? esc(tx('Late since')) + ' ' + esc(bkDate(item.due_at)) : esc(tx('Today')) + ' ' + esc(bkTime(item.due_at))) +
      '</b> · ' +
      esc(item.what) +
      '<span class="s">' +
      esc(item.assignee_name || tx('Unassigned')) +
      '</span></span>' +
      '<span class="btns">' +
      btn('rfudone', 'Done', true, ' data-id="' + esc(item.followup_id) + '"', 'crm-next-done-' + esc(item.followup_id)) +
      '</span></div>'
  );
}

/** the unread-messages row linking to the party's messages */
function crmNextUnreadHtml(party, key) {
  return (
    '<div class="nx" data-testid="crm-next-unread"><span class="ic">' +
      crmIcon('msg') +
      '</span><span class="tx"><b>' +
      esc(crmPlural(party.unread, 'unread message', 'unread messages')) +
      '</b></span><span class="btns"><a class="act sm" href="#/party/' +
      key +
      '/timeline?f=messages" data-testid="crm-next-open-msgs">' +
      esc(tx('Open')) +
      '</a></span></div>'
  );
}

/** the late-dues row (Remind and Receive payment, or Pay) */
function crmNextDuesHtml(party, owes, btn) {
  return (
    '<div class="nx" data-testid="crm-next-dues"><span class="ic">' +
      crmIcon('pay') +
      '</span><span class="tx"><b>' +
      esc(tx(owes ? 'Late dues' : 'You are late paying')) +
      '</b> · ' +
      esc(tx('oldest since')) +
      ' ' +
      esc(bkDate(party.oldest_due)) +
      '</span><span class="btns">' +
      (owes
        ? btn('rremind', 'Remind', false, '', 'crm-next-remind') + btn('rpay', 'Receive payment', true, '', 'crm-next-pay')
        : btn('rpay', 'Pay', true, '', 'crm-next-pay')) +
      '</span></div>'
  );
}

/** the GSTIN-differs row (Use theirs or Keep mine) */
function crmNextGstinHtml(rec, mine, btn) {
  return (
    '<div class="nx" data-testid="crm-next-gstin"><span class="ic">' +
      crmIcon('warn') +
      '</span><span class="tx"><b>' +
      esc(tx('GSTIN differs from their profile')) +
      '</b><span class="s mono">' +
      esc(tx('Yours')) +
      ' ' +
      esc(mine.value) +
      ' · ' +
      esc(tx('theirs')) +
      ' ' +
      esc(rec.gstn_profile) +
      '</span></span><span class="btns">' +
      btn('rgtheirs', 'Use theirs', true, '', 'crm-gstin-theirs') +
      btn('rgmine', 'Keep mine', false, '', 'crm-gstin-mine') +
      '</span></div>'
  );
}

/** the mail-bounced row with Fix address */
function crmNextBounceHtml(rec, btn) {
  return (
    '<div class="nx" data-testid="crm-next-bounce"><span class="ic">' +
      crmIcon('mail') +
      '</span><span class="tx"><b>' +
      esc(tx('Mail bounced')) +
      '</b> · ' +
      esc(rec.mail_bounced.to) +
      '<span class="s">' +
      esc(crmWhen(rec.mail_bounced.at)) +
      ' — ' +
      esc(tx('check the address')) +
      '</span></span><span class="btns">' +
      btn('fixaddr', 'Fix address', true, '', 'crm-next-fix') +
      '</span></div>'
  );
}

/** the no-phone-or-e-mail row with Add */
function crmNextNoContactHtml(btn) {
  return (
    '<div class="nx" data-testid="crm-next-nocontact"><span class="ic">' +
      crmIcon('phone') +
      '</span><span class="tx"><b>' +
      esc(tx('No phone or e-mail yet')) +
      '</b></span><span class="btns">' +
      btn('redit', 'Add', true, '', 'crm-next-add') +
      '</span></div>'
  );
}
/** the Next band: only failing or due things (late follow-ups, unread, late dues, GSTIN mismatch, bounced mail, no contact), each with its button */
function crmNextHTML(party, rec) {
  var items = [],
    editor = crmEdit(),
    key = esc(crmKey(party));
  /** a Next-row button for an editor; a viewer gets nothing (never a greyed one) */
  var btn = function (action, label, primary, extra, testId) {
    return editor
      ? '<button data-cbsid="CRM006-B02" type="button" class="act sm' +
          (primary ? '' : ' ghost') +
          '" data-crm="' +
          action +
          '"' +
          (extra || '') +
          ' data-testid="' +
          testId +
          '">' +
          esc(tx(label)) +
          '</button>'
      : '';
  };
  (rec.followups || []).forEach(function (item) {
    if (!item.late && item.today !== true && item.bucket !== 'today' && item.due_today !== true && crmDayWord(item.due_at) !== tx('Today')) return;
    items.push(crmNextFollowupHtml(item, btn));
  });
  if (party.unread)
    items.push(crmNextUnreadHtml(party, key));
  if (crmDuesBand(party)) {
    var owes = party.balance_minor > 0;
    items.push(crmNextDuesHtml(party, owes, btn));
  }
  var mine = (party.tax_ids || []).filter(function (item) {
    return item.scheme === taxIdWord();
  })[0]; /* CX0: the pack's tax-id (GSTIN · ABN · TRN) */
  if (rec.gstn_profile && mine && rec.gstn_profile !== mine.value && CRMR.keep[party.party_id + rec.gstn_profile] !== 1)
    items.push(crmNextGstinHtml(rec, mine, btn));
  if (rec.mail_bounced)
    items.push(crmNextBounceHtml(rec, btn));
  var contacts = rec.contacts || {};
  if (party.kind !== 'walk-in' && !((contacts.phones || []).length || (contacts.emails || []).length))
    items.push(crmNextNoContactHtml(btn));
  return items.length
    ? '<section class="next" aria-label="' +
        esc(tx('Next')) +
        '" data-testid="crm-next"><div class="nh">' +
        esc(tx('Next')) +
        '</div>' +
        items.join('') +
        '</section>'
    : '';
}
/* ── the actions: Message (on ChitBridge) › Call › Mail; Log · Follow-up · Edit · More. Hidden for a viewer, never disabled-and-unexplained ── */
function crmMailBlock(p, rec) {
  /* T3-P3-CONSENT: the api's one shape — contact_prefs.may (lib/privacy.mayAll); the old `prefs` array was never sent */
  var e = rec.contact_prefs && rec.contact_prefs.may && rec.contact_prefs.may.email && rec.contact_prefs.may.email.service,
    c = rec.contacts || {};
  if (e && e.may === false) return e.why || tx('They asked not to be mailed');
  if (!(c.emails || []).length) return tx('No e-mail yet');
  return '';
}
/**
 * a viewer's bar (FX-L2C): every action the record offers is SHOWN, greyed, with the server's ONE sentence — the rule "show the action, the
 * server decides" (the Calls list greys its outcomes the same way). A phone call is not a write, so Call stays live when there is a number.
 */
function crmViewerActionsHTML(party, rec) {
  var contacts = rec.contacts || {},
    phone = (contacts.phones || [])[0],
    whyText = crmViewWhy(),
    list = [];
  /** one ghost action button that sends its key to the click handler */
  var offButton = function (k, testId, label, className) {
    return (
      '<button data-cbsid="CRM006-B03" type="button" class="act ghost' +
      (className ? ' ' + className : '') +
      '" disabled aria-disabled="true" title="' +
      esc(whyText) +
      '" data-testid="' +
      testId +
      '">' +
      (k ? crmIcon(k) : '') +
      esc(tx(label)) +
      '</button>'
    );
  };
  if (phone)
    list.push(
      '<a class="act" href="tel:' +
        esc(String(phone).replace(/\s+/g, '')) +
        '" data-crm="call" data-testid="crm-act-call">' +
        crmIcon('phone') +
        esc(tx('Call')) +
        '</a>'
    );
  if (party.kind === 'walk-in') list.push(offButton('plus', 'crm-act-walkin', 'Add to my parties'));
  else {
    if (party.on_chitbridge) list.push(offButton('msg', 'crm-act-message', 'Message'));
    var balanceMinor = Number(party.balance_minor || 0);
    list.push(offButton('pay', 'crm-act-pay', balanceMinor > 0 ? 'Receive' : balanceMinor < 0 ? 'Pay' : 'Pay / Receive'));
    list.push(offButton('note', 'crm-act-log', 'Log'), offButton('clock', 'crm-act-fu', 'Follow-up', 'wide-only'), offButton('pencil', 'crm-act-edit', 'Edit', 'wide-only'));
    if (crmIsLead(party)) list.push(offButton('', 'crm-act-stage', 'Move to…'));
  }
  return (
    '<div class="actbar pin" role="toolbar" aria-label="' +
    esc(tx('Actions')) +
    '" data-testid="crm-actions" data-level="viewer">' +
    list.join('') +
    '<span class="why" data-testid="crm-actions-why">' +
    esc(whyText) +
    '</span></div>'
  );
}
/** W2-CRM: Remove is SHOWN to every login; the SERVER's may.remove greys it with its sentence (owner only), open dues grey it too */
function crmRemoveItemHTML(party, icon) {
  var mayRemove = crmMayRemove(),
    removeWhy = !mayRemove.ok ? mayRemove.why : CRM.ledger && !!party.balance_minor ? tx('dues open') : '';
  return (
    '<button data-cbsid="CRM006-B04" type="button" class="danger" data-crm="rremove" data-testid="crm-more-remove"' +
    (removeWhy ? ' disabled aria-disabled="true" title="' + esc(removeWhy) + '"' : '') +
    '>' +
    icon('warn') +
    esc(tx('Remove from my parties')) +
    (removeWhy ? '<span class="why" data-testid="crm-more-remove-why">' + esc(removeWhy) + '</span>' : '') +
    '</button>'
  );
}
/** the Next band offers Receive / Pay (and Remind) when the dues are late: the action row then leaves them out (one place per action) */
function crmDuesBand(p) {
  return !!(CRM.ledger && p.dues_overdue);
}
/** Pay / Receive on the record's action row, greyed WITH the server's sentence when the login may not */
function crmPayButton(party) {
  var wpay = crmWhyNot(party, 'pay'),
    owed = Number(party.balance_minor || 0),
    label = owed > 0 ? 'Receive' : owed < 0 ? 'Pay' : 'Pay / Receive';
  return (
      '<button data-cbsid="CRM006-B08" type="button" class="act' +
        (wpay ? ' ghost' : '') +
        '" data-crm="rpay" data-testid="crm-act-pay"' +
        (wpay ? ' disabled title="' + esc(wpay) + '"' : '') +
        '>' +
        crmIcon('pay') +
        esc(tx(label)) +
        (wpay ? '<span class="why wide-only" style="font-weight:400;font-size:12px"> \u00b7 ' + esc(wpay) + '</span>' : '') +
        '</button>'
  );
}
/** FIN-172: a customer's own page offers the ONE New sales invoice door (app/books-start.js), the form opening with this customer filled in; '' for a lead, a supplier-only party or a page without the books files */
function crmInvoiceDoor(p, rec) {
  if (!rec.customer || crmIsLead(p) || typeof CBBooksStart === 'undefined') return '';
  return CBBooksStart.docDoor('sale_invoice', 'customer', { id: p.party_id, name: p.name });
}
/** the wide-screen Follow-up and Edit buttons beside Log (none for a walk-in) */
function crmWideActions(party, icon) {
  return party.kind === 'walk-in'
      ? ''
      : '<button data-cbsid="CRM006-B14" type="button" class="act quiet wide-only" data-crm="rfu" data-testid="crm-act-fu">' +
        icon('clock') +
        esc(tx('Follow-up')) +
        '</button><button data-cbsid="CRM006-B15" type="button" class="act quiet wide-only" data-crm="redit" data-testid="crm-act-edit">' +
        icon('pencil') +
        esc(tx('Edit')) +
        '</button>';
}
/** the More menu's items (narrow-screen Follow-up and Edit, the mail line or why it is off, Also a customer or supplier, Remove) */
function crmMoreItems(party, mail, mailBlock, hasMailBtn, icon) {
  var more = [];
  if (party.kind !== 'walk-in')
    more.push(
      '<button data-cbsid="CRM006-B10" type="button" class="narrow-only" data-crm="rfu" data-testid="crm-more-fu">' + icon('clock') + esc(tx('Follow-up')) + '</button>',
      '<button data-cbsid="CRM006-B11" type="button" class="narrow-only" data-crm="redit" data-testid="crm-more-edit">' + icon('pencil') + esc(tx('Edit')) + '</button>'
    );
  if (mailBlock && party.kind !== 'walk-in')
    more.push(
      '<button data-cbsid="CRM006-B12" type="button" disabled data-testid="crm-act-mail-off" title="' +
        esc(mailBlock) +
        '">' +
        icon('mail') +
        esc(tx('Mail')) +
        '<span class="why" data-testid="crm-mail-why">' +
        esc(mailBlock) +
        '</span></button>'
    );
  if (!mailBlock && hasMailBtn)
    more.push(
      '<a class="narrow-only" style="display:flex;align-items:center;gap:8px;min-height:40px;padding:0 12px;text-decoration:none;color:var(--ink)" href="mailto:' +
        esc(mail || '') +
        '">' +
        icon('mail') +
        esc(tx('Mail')) +
        '</a>'
    );
  if (party.kind !== 'walk-in' && party.roles.length === 1)
    more.push(
      '<button data-cbsid="CRM006-B13" type="button" data-crm="alsorole" data-testid="crm-more-also">' +
        icon('plus') +
        esc(tx(party.roles[0] === 'customer' ? 'Also a supplier' : 'Also a customer')) +
        '</button>'
    );
  if (party.kind !== 'walk-in') more.push(crmRemoveItemHTML(party, icon));
  return more;
}
/** the first e-mail of a record that has not bounced (else its first e-mail at all) */
function crmRecordMail(rec) {
  var emails = (rec.contacts || {}).emails || [];
  return emails.filter((item) => !(rec.mail_bounced && rec.mail_bounced.to === item))[0] || emails[0];
}
/** the Mail link of the action row (a ghost link on wide screens) */
function crmMailLink(mail) {
  return '<a class="act ghost wide-only" href="mailto:' + esc(mail || '') + '" data-crm="mail" data-testid="crm-act-mail">' + crmIcon('mail') + esc(tx('Mail')) + '</a>';
}
/** the Call link (tel:) of the action row: a normal action when isPrimary, else a ghost link shown only on wide screens */
function crmCallLink(phone, isPrimary) {
  return (
    '<a class="act' +
    (isPrimary ? '' : ' ghost wide-only') +
    '" href="tel:' +
    esc(String(phone || '').replace(/s+/g, '')) +
    '" data-crm="call" data-testid="crm-act-call">' +
    crmIcon('phone') +
    esc(tx('Call')) +
    '</a>'
  );
}
/** the greyed Message button of a party not on ChitBridge: it carries its sentence on screen, as Pay / Receive does — not only in a tooltip (WX-L2C) */
function crmMessageOffButton(party) {
  return (
    '<button data-cbsid="CRM006-B09" type="button" class="act ghost wide-only" disabled data-testid="crm-act-message-off" title="' +
    esc(crmWhyNot(party, 'message')) +
    '">' +
    crmIcon('msg') +
    esc(tx('Message')) +
    '<span class="why wide-only" style="font-weight:400;font-size:12px"> · ' +
    esc(crmWhyNot(party, 'message')) +
    '</span></button>'
  );
}
/** the action row of a record for an editor: call, mail and the edit buttons */
function crmActionsHTML(party, rec) {
  if (!crmEdit()) return crmViewerActionsHTML(party, rec);
  var phone = ((rec.contacts || {}).phones || [])[0],
    mail = crmRecordMail(rec),
    mailBlock = crmMailBlock(party, rec),
    primary,
    inline = [];
  var icon = function (k) {
    return crmIcon(k);
  };
  var mailBtn = crmMailLink(mail);
  var callBtn = (isPrimary) => crmCallLink(phone, isPrimary);
  if (party.kind === 'walk-in')
    primary = '<button data-cbsid="CRM006-B05" type="button" class="act" data-crm="walkin" data-testid="crm-act-walkin">' + icon('plus') + esc(tx('Add to my parties')) + '</button>';
  else if (party.on_chitbridge) {
    primary = '<button data-cbsid="CRM006-B06" type="button" class="act" data-crm="message" data-testid="crm-act-message">' + icon('msg') + esc(tx('Message')) + '</button>';
    if (!mailBlock) inline.push(mailBtn);
    if (phone) inline.push(callBtn(false));
  } else if (phone) {
    primary = callBtn(true);
    if (!mailBlock) inline.push(mailBtn);
  } else if (!mailBlock) primary = mailBtn.replace('ghost wide-only', '');
  else primary = ''; /* no phone, no e-mail: the Next band's "Add" is the one place (one place per action) */
  /* the list card's actions, at the top: Pay / Receive (greyed WITH its sentence) and Message when they are not on ChitBridge */
  if (party.kind !== 'walk-in') {
    if (!crmDuesBand(party)) inline.push(crmPayButton(party));
    if (!party.on_chitbridge) inline.push(crmMessageOffButton(party));
  }
  var more = crmMoreItems(party, mail, mailBlock, inline.indexOf(mailBtn) >= 0, icon);
  return crmActionBar(party, rec, primary + inline.join(''), more, crmWideActions(party, icon), icon);
}
/** the action bar: the main action and its inline links, the invoice door, Log, the wide actions, the stage button and the More menu */
function crmActionBar(party, rec, lead, more, wide, icon) {
  return (
    '<div class="actbar pin" role="toolbar" aria-label="' +
    esc(tx('Actions')) +
    '" data-testid="crm-actions">' +
    lead +
    crmInvoiceDoor(party, rec) +
    '<button data-cbsid="CRM006-B16" type="button" class="act quiet" data-crm="rlog" data-testid="crm-act-log">' +
    icon('note') +
    esc(tx('Log')) +
    '</button>' +
    wide +
    crmStageBtn(party) +
    '<span class="more"><button data-cbsid="CRM006-B17" type="button" class="act quiet" data-crm="rmore" aria-haspopup="true" aria-expanded="' +
    CRMR.menu +
    '" data-testid="crm-act-more">' +
    icon('dots') +
    esc(tx('More')) +
    '</button>' +
    (CRMR.menu && more.length ? '<div class="menu" role="menu" data-testid="crm-more-menu">' + more.join('') + '</div>' : '') +
    '</span></div>'
  );
}
/** C25: what is missing and where to set it - never a dead end */
function crmTaxMissing(party, record, customerSide, supplierSide) {
  var gstIds = (record.tax_ids || []).filter(function (item) {
      return item.scheme === taxIdWord();
    })[0],
    miss = [],
    where = []; /* CX0: the pack's tax-id word */
  if (!gstIds) {
    miss.push(txf('no {id}', { id: taxIdWord() }));
    where.push(txf('Add their {id} with Edit.', { id: taxIdWord() }));
  }
  if (!((customerSide && customerSide.credit_days != null) || (supplierSide && supplierSide.credit_days != null))) {
    miss.push(tx('no credit terms'));
    where.push(tx('Set them in Finance, under Terms.'));
  }
  return miss.length
    ? '<div class="hint" data-testid="crm-tax-missing"><b>' + esc(miss.join(' \u00b7 ')) + '</b> \u2014 ' + esc(where.join(' ')) + '</div>'
    : '';
}
/** one collapsible section of the record with its title and one-line fact */
function crmSec(id, title, fact, body, open) {
  return (
    '<details class="rsec" data-testid="crm-sec-' +
    id +
    '"' +
    (open ? ' open' : '') +
    '><summary>' +
    esc(tx(title)) +
    '<span class="fact" data-testid="crm-sec-fact-' +
    id +
    '">' +
    (fact || '') +
    '</span></summary><div class="rbody">' +
    body +
    '</div></details>'
  );
}
function crmKV(l, v) {
  return v == null || v === '' ? '' : '<div class="kv"><b>' + esc(tx(l)) + '</b><span>' + v + '</span></div>';
}
/** the Timeline section: the entry count, a place for the latest five entries, and a See all link past five */
function crmTimelineSec(secs, party, rec) {
  /* Timeline — the latest five (a CBList mount) and See all */
  var all = (rec.counts && rec.counts.all) != null ? rec.counts.all : (rec.timeline_head || []).length;
  secs.push(
    crmSec(
      'timeline',
      'Timeline',
      all ? esc(crmPlural(all, 'entry', 'entries')) : '',
      '<div class="tl-wrap"><div id="crm_tlhead" data-testid="crm-tl-head"></div></div>' +
        (all > 5
          ? '<div style="padding-top:10px"><a class="act sm ghost" href="#/party/' +
            esc(crmKey(party)) +
            '/timeline" data-testid="crm-tl-all">' +
            esc(txf('See all {n}', { n: all })) +
            '</a></div>'
          : ''),
      true
    )
  );
}

/** the Who and contact section: legal name, phones, e-mails (a bounced one marked), address, city */
function crmWhoSec(secs, party, record, rec, contacts) {
  /* Who & contact (contact preferences moved to the Consent section — T3-P3-CONSENT, one place) */
  var whoName =
    crmKV('Legal name', record.legal_name && record.legal_name !== partyNameOf(record) ? esc(record.legal_name) : '') +
    crmKV('Phone', (contacts.phones || []).map(esc).join('<br>')) +
    crmKV(
      'E-mail',
      (contacts.emails || [])
        .map(function (item) {
          return esc(item) + (rec.mail_bounced && rec.mail_bounced.to === item ? ' <span class="tag amber">' + esc(tx('bounced')) + '</span>' : '');
        })
        .join('<br>')
    ) +
    crmKV('Address', esc(contacts.address || '')) +
    (party.city ? crmKV('City', esc(party.city)) : '') +
    (!(contacts.phones || []).length && !(contacts.emails || []).length && party.kind !== 'walk-in'
      ? '<div class="kv"><span>' + esc(tx('No phone or e-mail yet')) + '</span></div>'
      : '');
  secs.push(crmSec('who', 'Who & contact', '', whoName || '<div class="hint">' + esc(tx('Nothing more is recorded')) + '</div>', true));
}

/** the Tax and terms section: tax ids, state, the credit each side gives or gets, and the terms mount */
function crmTaxSec(secs, party, record, customerSide, supplierSide) {
  /* Tax & terms */
  var limitOf = function (x) {
      return x && x.credit_limit_minor != null ? ' · ' + esc(tx('limit')) + ' ' + esc(bkMoney(x.credit_limit_minor, party.currency)) : '';
    };
  var days = function (x) {
    return x && x.credit_days != null ? esc(txf('{n} days', { n: x.credit_days })) + limitOf(x) : '';
  };
  var gstIds = (record.tax_ids || []).filter(function (item) {
    return item.scheme === taxIdWord();
  })[0]; /* CX0: the pack's tax-id word */
  var taxIdsRow =
    crmKV(
      'Tax IDs',
      (record.tax_ids || [])
        .map(function (item) {
          return esc(item.scheme) + ' <span class="mono">' + esc(item.value) + '</span>';
        })
        .join('<br>')
    ) +
    crmKV('State', record.state_code ? esc(record.state_code) + (record.supply_type ? ' · ' + esc(tx(CRM_SUPPLY[record.supply_type] || record.supply_type)) : '') : '') +
    (customerSide ? crmKV('Credit you give', days(customerSide)) : '') +
    (supplierSide ? crmKV('Credit you get', days(supplierSide)) : '');
  secs.push(
    crmSec(
      'tax',
      'Tax & terms',
      gstIds ? '<span class="mono">' + esc(gstIds.value) + '</span>' : '',
      taxIdsRow + crmTaxMissing(party, record, customerSide, supplierSide) + '<div id="crm_terms" data-testid="crm-terms"></div>',
      false
    )
  );
}

/** the Rewards section of a customer (the points the record carries; the pane reads when the fold opens) */
function crmRewardsSec(secs, party, rec, customerSide) {
  /* T3-P2-CRM: Rewards — the engine's pane (app/cap-rewards.js, ONE copy with the workshop): the fact is the record's own points figure; the pane reads when the fold opens */
  if (customerSide && party.kind !== 'walk-in')
    secs.push(
      crmSec(
        'rewards',
        'Rewards',
        rec.points
          ? esc(String(rec.points.points != null ? rec.points.points : rec.points.balance)) +
              ' ' +
              esc(tx('points')) +
              (rec.points.programme ? ' · ' + esc(rec.points.programme) : '')
          : '',
        '<div id="crm_rw" data-testid="crm-rewards"></div>',
        false
      )
    );
}

/** the Supplier section: category, preferred, supplies, catalogue and notes */
function crmSupplierSec(secs, supplierSide, onlyOneRole) {
  if (supplierSide)
    secs.push(
      crmSec(
        'supplier',
        'Supplier',
        supplierSide.category ? esc(supplierSide.category) : '',
        crmKV('Category', esc(supplierSide.category || '')) +
          crmKV('Preferred', supplierSide.preferred ? esc(tx('Yes')) : '') +
          crmKV('Supplies', esc(tx(supplierSide.supply_kind === 'resale' ? 'For resale' : supplierSide.supply_kind === 'own_use' ? 'For the shop' : supplierSide.supply_kind || ''))) +
          crmKV('Catalogue', supplierSide.catalogue ? esc(tx('On the network')) : '') +
          (supplierSide.notes ? '<div class="kv" data-testid="crm-notes"><b>' + esc(tx('Notes')) + '</b><span>📌 ' + esc(supplierSide.notes) + '</span></div>' : ''),
        onlyOneRole
      )
    );
}

/** the Ledger section: the dues block when Accounts is on, else one line and the owner's switch */
function crmLedgerSec(secs, party) {
  /* Ledger — cap-books.js's own block; off → one line and the owner's switch */
  if (party.kind !== 'walk-in') {
    if (CRM.ledger)
      secs.push(crmSec('ledger', 'Ledger', party.balance_minor != null ? crmDueCell(party) + crmHalvesLine(party) : '', '<div id="crm_ledger" data-testid="crm-ledger"></div>', false));
    else
      secs.push(
        crmSec(
          'ledger',
          'Ledger',
          '',
          '<p style="margin:8px 0">' +
            esc(tx('Dues show when Accounts is on')) +
            '</p>' +
            (crmOwner() ? '<button data-cbsid="CRM006-B18" type="button" class="act sm" data-crm="ledgeron" data-testid="crm-ledger-on">' + esc(tx('Switch on')) + '</button>' : ''),
          false
        )
      );
  }
}

/** the History of changes section, for the owner when the record has changes */
function crmChangesSec(secs, rec) {
  if (crmOwner() && (rec.changes || []).length)
    secs.push(
      crmSec(
        'changes',
        'History of changes',
        esc(crmPlural(rec.changes.length, 'change', 'changes')),
        (rec.changes || [])
          .map(function (x) {
            return (
              '<div class="kv" data-testid="crm-change"><b>' +
              esc(bkDate(x.at)) +
              '</b><span>' +
              esc(x.line) +
              ' <span class="sub">· ' +
              esc(crmWho(x.by)) +
              '</span></span></div>'
            );
          })
          .join(''),
        false
      )
    );
}

/** mount the latest-five Timeline list into its section (the previous mount is destroyed first) */
function crmMountTimeline(rec) {
  var head = document.getElementById('crm_tlhead');
  if (head) {
    if (CRMR.headApi) {
      try {
        CRMR.headApi.destroy();
      } catch (_) { cbQuiet('crmRecordPaint.destroy', _); }
    }
    CRMR.headApi = CBList.mount(head, Object.assign({
      key: 'crm-tl-head',
      t: tx,
      fill: false,
      view: 'grid',
      tools: { search: false, csv: false, count: false },
      rows: function () {
        return rec.timeline_head || [];
      },
      id: function (e) {
        return e.id;
      } /* the section head already says "N entries" — one count (ai-eye E-18) */,
      columns: crmTlCols,
      defaultCols: ['what', 'when', 'state', 'amount'],
      rowTid: function (e) {
        return 'crm-tl-' + e.id;
      },
      onOpen: crmEntryOpen,
      next: crmEntryNext,
      empty: { title: tx('Nothing yet with this party.'), sub: tx('Use Log to record a call or note.') }
    }, crmTimelineFailure(rec)));
  }
}

/** wire the Rewards fold: the pane reads once, the first time the fold opens */
function crmMountRewards(party) {
  var rwSec = document.querySelector('[data-testid="crm-sec-rewards"]');
  if (rwSec && typeof CBRewardsPane !== 'undefined') {
    /** read the rewards pane the first time the fold is open */
    var rwOnce = function () {
      if (rwSec.open && !rwSec.getAttribute('data-read')) {
        rwSec.setAttribute('data-read', '1');
        CBRewardsPane.load('crm_rw', {
          id: party.party_id,
          api: api,
          t: tx,
          money: function (n) {
            try {
              return CBLocale.money(n, party.currency || CRM.currency);
            } catch (_) {
              return String(n);
            }
          } /* the same formatter the workshop's pane uses */
        });
      }
    };
    rwSec.addEventListener('toggle', rwOnce);
    rwOnce();
  }
}
/** paint the whole party record screen from the party and its record */
function crmRecordPaint(party, rec) {
  var record = Object.assign({}, party, rec, { billFacts: crmBillFacts(rec.timeline_all || rec.timeline_head, rec.bills, rec.unbilled) });
  record.unbilled = record.billFacts.unbilled;
  var node = document.getElementById('screen'),
    contacts = rec.contacts || {},
    onlyOneRole = record.roles.length === 1,
    editor = crmEdit();
  var merged = CRMR.mergedNote
    ? '<div class="banner" data-testid="crm-merged">' + crmIcon('link') + '<span>' + esc(txf('Merged from {no}', { no: CRMR.mergedNote })) + '</span></div>'
    : '';
  CRMR.mergedNote = null;
  var secs = [];
  crmTimelineSec(secs, party, rec);
  crmWhoSec(secs, party, record, rec, contacts);
  var customerSide = rec.customer,
    supplierSide = rec.supplier;
  crmTaxSec(secs, party, record, customerSide, supplierSide);
  /* Customer · Supplier */
  if (customerSide && !crmIsLead(record)) secs.push(crmCustomerSec(record, rec, customerSide, onlyOneRole));
  crmRewardsSec(secs, party, rec, customerSide);
  crmSupplierSec(secs, supplierSide, onlyOneRole);
  /* Consent — the record's own contact_prefs (cap-crm-privacy.js: the chip from the server's code, Yes/No greyed with the sentence) */
  if (typeof crmConsentHTML === 'function') secs.push(crmConsentHTML(party, rec));
  crmLedgerSec(secs, party);
  crmChangesSec(secs, rec);
  node.className = 'screen';
  node.innerHTML =
    '<div class="rec" data-testid="crm-record" data-party="' +
    esc(party.party_id) +
    '">' +
    merged +
    crmHeaderHTML(record) +
    crmIdentityHTML(record, rec) +
    crmNextHTML(record, rec) +
    crmActionsHTML(record, rec) +
    secs.join('') +
    '</div>';
  /* the mounts */
  crmEditPrep(party, rec);
  if (typeof crmConsentMount === 'function') crmConsentMount(party);
  crmMountTimeline(rec);
  var ledgerNode = document.getElementById('crm_ledger');
  if (ledgerNode) ledgerNode.innerHTML = partyBooksHTML(customerSide ? 'customer' : 'supplier', party.party_id, crmLedgerRow(party, rec), true);
  crmMountRewards(party);
  if (CRM.ledger) crmTermsFill(party.party_id, customerSide ? 'customer' : 'supplier');
}
/** F2: the credit terms that apply to this party, READ-ONLY (CB Finance · Terms is the one place that sets them) + the changes made to them.
 *  The server answers what applies (own, else the shop's) and who may change it; a login that may not sees the button greyed with the sentence. */
async function crmTermsFill(pid, side) {
  var el = document.getElementById('crm_terms');
  if (!el) return;
  var record;
  try {
    record = await api('booksTerms', { query: { party_id: pid, side: side } });
  } catch (failure) {
    return crmReadSaid(failure);
  } /* ledger off / no read → the record says nothing more */
  el = document.getElementById('crm_terms');
  if (!el || !(CRM.route && CRM.route.view === 'party')) return;
  var currency = CRMR.p && CRMR.p.currency,
    effective = record.party && record.party.effective,
    from = function (x) {
      return x && x.from === 'shop' ? ' <span class="hint">' + esc(tx('Shop default')) + '</span>' : '';
    };
  var rows = '';
  if (effective) {
    rows =
      (effective.credit_days.value != null ? crmKV('Credit days', esc(String(effective.credit_days.value)) + from(effective.credit_days)) : '') +
      (effective.credit_limit_minor.value != null ? crmKV('Credit limit', esc(bkMoney(effective.credit_limit_minor.value, currency)) + from(effective.credit_limit_minor)) : '') +
      (effective.interest.value ? crmKV('Interest', esc(bkTermVal('interest', effective.interest.value, currency)) + from(effective.interest)) : '') +
      (effective.early.value ? crmKV('Early pay', esc(bkTermVal('early', effective.early.value, currency)) + from(effective.early)) : '');
  }
  var mayEdit = record.may_set && record.terms_migrated,
    whyText = !record.terms_migrated ? tx('Terms arrive after the next update.') : record.may_set ? '' : record.why_not || '';
  el.innerHTML =
    rows +
    (whyText ? '<div class="hint" data-testid="crm-terms-why">' + esc(whyText) + '</div>' : '') +
    (record.events && record.events.length ? '<div data-testid="crm-terms-events">' + bkTermEvents(record.events.slice(0, 5), currency, 'crm-terms-event') + '</div>' : '') +
    '<a data-cbsid="CRM006-C01" class="act sm' +
    (mayEdit ? '' : ' disabled') +
    '" data-testid="crm-terms-go" href="' +
    (mayEdit ? '/finance.html#/terms' : '#') +
    '"' +
    (mayEdit ? '' : ' aria-disabled="true" onclick="return false"') +
    '>' +
    esc(tx('Open Terms')) +
    '</a>';
}
/** M30-1c: after a payment, the open record's Ledger (header chip, Balance, statement) repaints from what the books now say - the Day book had the payment, this block did not */
function crmLedgerRepaint(pid) {
  var party = CRMR.p,
    rec = CRMR.rec;
  if (!party || !rec || party.party_id !== pid || !(CRM.route && CRM.route.view === 'party' && !CRM.route.sub)) return;
  var duesRow = BK.dues && BK.dues[pid];
  if (duesRow && duesRow.balance_minor != null) party.balance_minor = duesRow.balance_minor; /* the same row the Parties list reads */
  /* only the three places the balance shows - never the whole record: a repaint would fold the Ledger section the person is working in */
  var record = Object.assign({}, party, rec),
    showsLedger = CRM.ledger && party.balance_minor != null,
    node = document.querySelector('[data-testid="crm-record"] .rchips');
  if (node)
    node.innerHTML =
      crmRoleChips(record) +
      crmRailChip(record) +
      (crmIsLead(record) && !Number(party.balance_minor || 0)
        ? ''
        : crmDueChip(Object.assign({}, record, { balance_minor: party.balance_minor, billFacts: crmBillFacts(rec.timeline_all || rec.timeline_head, rec.bills, rec.unbilled) }))) +
      crmSegChip(record) +
      crmStageChip(record.lead);
  var fact = document.querySelector('[data-testid="crm-sec-fact-ledger"]');
  if (fact) fact.innerHTML = showsLedger ? crmDueCell(party) + crmHalvesLine(party) : '';
  var ledgerNode = document.getElementById('crm_ledger');
  if (ledgerNode) ledgerNode.innerHTML = partyBooksHTML(rec.customer ? 'customer' : 'supplier', pid, crmLedgerRow(party, rec), true);
}
/** shape the record into the row the ledger helper expects */
function crmLedgerRow(party, rec) {
  var side = rec.customer || rec.supplier || {};
  return {
    party_no: party.party_no,
    legal_name: party.legal_name,
    nickname: party.nickname,
    tax_ids: party.tax_ids,
    credit_days: side.credit_days,
    credit_limit_minor: side.credit_limit_minor
  };
}

/* ── the party edit: cap-books.js's own sheet (partyEditOpen), fed the record's ids and terms; the CRM list is its one source ── */
function crmEditPrep(party, rec) {
  /** put the party into the editor's list of that kind (customers or suppliers) as a link row */
  var set = function (list, idKey, kind, side, listId) {
    var row = list.filter(function (item) {
      return item[idKey] === party.party_id;
    })[0];
    if (!row) return;
    Object.assign(row, {
      display_name: party.display_name,
      nickname: party.nickname,
      legal_name: party.legal_name,
      tax_ids: party.tax_ids.slice(),
      state_code: party.state_code,
      party_no: party.party_no,
      credit_days: side && side.credit_days != null ? side.credit_days : null,
      credit_limit_minor: side && side.credit_limit_minor != null ? side.credit_limit_minor : null
    });
    row[kind === 'supplier' ? 'supplier_list_id' : 'customer_list_id'] = side && side.list_id;
    var other = kind === 'supplier' ? rec.customer : rec.supplier;
    row.also = other && other.list_id ? { kind: kind === 'supplier' ? 'customer' : 'supplier', id: other.list_id } : null;
    row.contacts = party.kind === 'local' ? { phone: ((rec.contacts || {}).phones || [])[0] || '', email: ((rec.contacts || {}).emails || [])[0] || '' } : null;
  };
  set(UI.custs, 'customer_identity_id', 'customer', rec.customer);
  set(UI.sups, 'supplier_entity_id', 'supplier', rec.supplier);
}
function crmEditOpen(p) {
  var kind = CRMR.rec && CRMR.rec.customer ? 'customer' : 'supplier';
  partyEditOpen(kind, p.party_id);
}
/** cap-books.js calls this after a party edit saves: the list and the record are read again (one source) */
function crmAfterEdit(kind, partyId) {
  crmLoad(true).then(function () {
    if (CRM.route && CRM.route.view === 'party') crmRecordOpen(CRM.route);
  });
}

/* ═══ ONE click door for the record's controls (cap-crm.js hands every data-crm it does not own to this) ═══════════ */
/** the side Receive / Pay opens on: the side the record has; a party on both sides: by who owes whom */
function crmPaySide(p, rec) {
  if (rec.customer && rec.supplier) return p.balance_minor > 0 ? 'customer' : 'supplier';
  return rec.customer ? 'customer' : 'supplier';
}
/** the record's own re-read after a follow-up is added or done: open the record again from the current route */
function crmRecordReopen() {
  crmRecordOpen(CRM.route);
}
/** the call-log form's kind and direction buttons: remember the pick and press the one chosen */
function crmLogPress(attribute, value) {
  document.querySelectorAll('[data-crm="' + attribute + '"]').forEach((item) => item.setAttribute('aria-pressed', String(item.getAttribute('data-v') === value)));
}
/** the log form's "make it a follow-up" tick: show or hide the follow-up box */
function crmLogFollowTick(node) {
  LOG.fu = node.checked;
  var followupBox = document.getElementById('crm_log_fubox');
  followupBox.hidden = !node.checked;
  followupBox.style.display = node.checked ? 'flex' : 'none';
}
/** the log form's "tomorrow / next week" presets: fill the follow-up's due date */
function crmLogPreset(value) {
  var date = new Date();
  date.setDate(date.getDate() + (value === 'week' ? 7 : 1));
  document.getElementById('crm_log_fudue').value = crmLocalISO(date);
}
/** after a call or a mail link is followed, open the call log for the party the record shows (a beat later, so the link opens first) */
function crmLogAfterContact() {
  setTimeout(() => {
    if (CRMR.p) crmLogOpen(CRMR.p);
  }, 400);
}
/** Receive / Pay from the record: the side the record has (a party on both sides: by who owes whom), carrying the figure the record already shows */
function crmRecordPay(party, rec) {
  var side = crmPaySide(party, rec);
  return payOpen(side, party.party_id, payOpenTotal(side, party) || undefined);
}
/** what each data-crm action on the record screen does: (party, rec, node, value) → its work; the click router below looks the action up here */
var CRM_RECORD_CLICKS = {
  rmore: (party, rec) => {
    CRMR.menu = !CRMR.menu;
    return crmRecordPaint(party, rec);
  },
  recretry: () => crmRecordOpen(CRM.route),
  rlog: (party) => crmLogOpen(party),
  rfu: (party) => crmFuAddOpen(party.party_id, crmRecordReopen),
  redit: (party) => crmEditOpen(party),
  fixaddr: (party) => crmEditOpen(party),
  logkind: (party, rec, node, value) => {
    LOG.kind = value;
    crmLogPress('logkind', value);
    document.getElementById('crm_logdir').style.display = value === 'note' ? 'none' : '';
  },
  logdir: (party, rec, node, value) => {
    LOG.dir = value;
    crmLogPress('logdir', value);
  },
  logfu: (party, rec, node) => crmLogFollowTick(node),
  logpreset: (party, rec, node, value) => crmLogPreset(value),
  logsave: () => crmLogSave(),
  call: crmLogAfterContact,
  mail: crmLogAfterContact,
  message: (party, rec) => crmMessage(party, rec),
  rfudone: (party, rec, node) => crmFuAct(node.getAttribute('data-id'), { done: true }, () => setTimeout(crmRecordReopen, 0)),
  rremind: (party) => crmFuAddOpen(party.party_id, crmRecordReopen, { what: tx('Remind about the overdue dues'), source: 'dues' }),
  rpay: crmRecordPay,
  rgtheirs: (party, rec) => crmGstinTheirs(party, rec),
  rgmine: (party, rec) => {
    CRMR.keep[party.party_id + rec.gstn_profile] = 1;
    return crmRecordPaint(party, rec);
  },
  ledgeron: () => crmLedgerOn(),
  walkin: (party) => crmWalkin(party),
  alsorole: (party, rec) => crmAlsoRole(party, rec),
  rremove: (party, rec) => crmRemove(party, rec)
};
/** handle every click on the record screen, routing by the data-crm action */
function crmRecordClick(action, node, event) {
  if (typeof crmPrivacyClick === 'function' && crmPrivacyClick(action, node)) return; /* consent Yes/No · the register (cap-crm-privacy.js) */
  var handler = Object.prototype.hasOwnProperty.call(CRM_RECORD_CLICKS, action) ? CRM_RECORD_CLICKS[action] : null;
  if (handler) return handler(CRMR.p, CRMR.rec || {}, node, node.getAttribute('data-v'));
}
/* C3: Esc closes the More menu (as the drawers do), and the focus goes back to More */
document.addEventListener('keydown', function (ev) {
  if (ev.key !== 'Escape' || !CRMR.menu) return;
  CRMR.menu = false;
  if (CRMR.p && CRMR.rec && CRM.route && CRM.route.view === 'party' && !CRM.route.sub) {
    crmRecordPaint(CRMR.p, CRMR.rec);
    var node = document.querySelector('[data-testid="crm-act-more"]');
    if (node) node.focus();
  }
});
document.addEventListener('click', function (ev) {
  if (!CRMR.menu) return;
  if (!ev.target.closest || !ev.target.closest('.more')) {
    CRMR.menu = false;
    if (CRMR.p && CRMR.rec && CRM.route && CRM.route.view === 'party' && !CRM.route.sub) crmRecordPaint(CRMR.p, CRMR.rec);
  }
});
/** Message: the thread already open with this party, in the chit sheet — compose has no deep link yet (reported in the PR), so a new message starts in the app */
function crmMessage(p, rec) {
  var th = (rec.timeline_head || []).filter(function (e) {
    return e.chit_id && /^(message|chit)$/.test(e.kind);
  })[0];
  if (th) return openChitSheet(th.chit_id);
  toast(tx('No messages with them yet.'));
}
/** save the party GSTIN as read from their own GST profile */
async function crmGstinTheirs(party, rec) {
  var side = rec.customer || rec.supplier,
    kind = rec.customer ? 'customer' : 'supplier';
  var ids = (party.tax_ids || []).map(function (item) {
    return item.scheme === 'GSTIN' ? { scheme: 'GSTIN', value: rec.gstn_profile } : item;
  });
  try {
    await api(kind === 'supplier' ? 'supPatch' : 'custGroup', { params: { id: side.list_id }, body: { tax_ids: ids } });
    toast(tx('Saved'));
    await crmLoad(true);
    crmRecordOpen(CRM.route);
  } catch (e) {
    toast((e && e.message) || tx("Couldn't save that. Try again."));
  }
}
/** switch the ledger on for this shop through the shared ledger helper */
function crmLedgerOn() {
  CBLedger.run(true, {
    ask: confirmAsk,
    working: function () {},
    call: function (on) {
      return CBLedger.call({ api: api }, on);
    },
    done: function () {
      CRM.ledger = true;
      crmLoad(true).then(function () {
        crmRecordOpen(CRM.route);
      });
    },
    failed: function (e) {
      toast(tx('Could not switch it on.') + ' ' + friendlyErr(e));
    }
  });
}
/** turn a phone-only party into a local customer and move to its record */
async function crmWalkin(party) {
  try {
    /* the CRM's own door: the phone becomes a local customer and its points move to them (the API names them "Customer 0021" until the shop says otherwise) */
    var reply = await api('crmWalkIn', { body: { phone: party.phone } });
    var made = (reply && reply.party) || {},
      pointsClaimed = reply && reply.points_claimed != null ? reply.points_claimed : 0;
    toast(tx('Added to your parties') + (pointsClaimed ? ' — ' + txf('{n} points kept', { n: pointsClaimed }) : ''));
    await crmLoad(true);
    var newParty = made.party_id && CRM.byKey[made.party_id];
    crmGo(newParty ? '#/party/' + encodeURIComponent(crmKey(newParty)) : '#/parties');
  } catch (e) {
    toast((e && e.message) || tx("Couldn't add that. Try again."));
  }
}
/** add the other role (customer or supplier) to the same party */
async function crmAlsoRole(party, rec) {
  var toSup = party.roles[0] === 'customer';
  try {
    await api(toSup ? 'supAdd' : 'custAdd', {
      body: toSup
        ? party.on_chitbridge
          ? { supplier_bridge_id: party.bridge_id }
          : { name: partyNameOf(party) }
        : party.on_chitbridge
          ? { handle: party.user_id }
          : { name: partyNameOf(party), phone: party.phone }
    });
    CRMR.menu = false;
    toast(tx('Added'));
    await crmLoad(true);
    crmRecordOpen(CRM.route);
  } catch (e) {
    toast((e && e.message) || tx("Couldn't add that. Try again."));
  }
}
/** crmRemove(p, rec) asks once, then hides the party from both lists (nothing is deleted); a refusal says its friendlier sentence and keeps its error code (cbRefusalSaid) */
function crmRemove(party, rec) {
  confirmAsk(
    tx('Remove from my parties?'),
    esc(txf('{name} is hidden from your parties. Nothing is deleted.', { name: partyNameOf(party) })),
    tx('Remove'),
    async function () {
      try {
        await api('crmRemove', { params: { id: party.party_id } }); // ONE call hides the party from both lists; the API refuses (409 HAS_DUES) with dues open
        toast(tx('Removed'));
        await crmLoad(true);
        crmGo('#/parties');
      } catch (e) {
        toast(cbRefusalSaid(e, e && e.status === 409 ? tx('There are dues open on this party.') : tx("Couldn't remove that. Try again.")));
      }
    },
    true
  );
}
