/* cap-crm.js — CB CRM: the parties list (home), follow-ups, Add party, and the plumbing every CRM screen shares.
 * OWNS  the Parties list and its Dues cell, follow-ups, Add party, the router and the helpers every CRM screen shares
 * CALLED BY  crm.html only; cap-crm-record.js reads its helpers
 * Loaded by crm.html only (after cap-books.js, list-ctl.js, chit-sheet.js). The record, its timeline and the Log sheet are
 * cap-crm-record.js. docs/design/crm/PLAN.md (Phases 3-4) · REQUIREMENT-home.md · REQUIREMENT-followups.md · the designer handoff,
 * where the FROZEN list standard (docs/design/list-standard, SYSTEM.md §3a) wins: every list here is a CBList mount.
 *
 * ⭐ REUSE (CLAUDE.md rule 1, named in the PR): CBList.mount for every list · partyDueChipHTML + bkMoney/bkDate (cap-books.js) for
 * the dues chip and every amount · openChitSheet (chit-sheet.js) for a chit/bill/message · api() with the EP rows (core.js) · tx/txf ·
 * custAdd / supAdd / entitySearch — the app's own add-a-party endpoints (Add party is ONE field over them, F1).
 * ⭐ ONE CALCULATION (rule 2): this file computes NO money, no "late", no segment, no on-ChitBridge. The dues a row shows are the
 * server's stored `balance_minor`, painted by the chip; "late" is `next_followup_late` / `dues_overdue` / `late` from the server.
 * ⭐ NEW PATHS (rule 4): CRM_EP (the /api/crm/* rows — no reader existed), the row → UI.custs/UI.sups mapping (cap-books.js's editor reads
 * those two lists; the CRM list is the one source and is mapped, not fetched twice), the Add-party and Follow-up sheets (no sheet of
 * either exists; each is one field over the existing endpoints).
 * ⚠️ Never the banned word for the books. A failure says what happened and offers Try again, never error.message.
 * ⭐ THE SERVER SAYS MAY/WHY (W2-CRM, CRM-MAY): GET /parties · /parties/:id · /followups · /calls carry `may { write, remove }` (api lib/access.mayWrite ·
 *   lib/owner.may). crmEdit() / crmMayRemove() read THAT; the token's hat is only the guess before the first answer lands. A refused action is greyed
 *   WITH a sentence this page words from the server's CODE (design rule 1: never the server's message) — crmViewWhy().
 * ⭐ THE SHOP'S DAY (CRM-DAY): a snooze sends a WORD ({ after: 'tomorrow' | 'week' }), the add sheet sends a bare date, and its presets count from the
 *   server's `shop_day` — nothing here turns the phone's clock into a due time.
 * ⭐ THE ONE PAGER (CRM-PAGE): follow-ups are read page by page (CBList.every over ?page=&limit=) until the server's total — never a silent cut.
 *
 * owns: the Parties list (#/parties) · the Follow-ups list (#/followups) · the Add party and Add follow-up sheets · CRM (the page's state) · the router.
 * called by: crm.html (crmRoute) · every cap-crm-*.js (CRM · crmEdit · crmViewWhy · crmGo · crmBar · crmNav · crmErrWords · crmWhen).
 * FLOW  crm.html → crmRoute() → crmHome() → crmLoad() [GET /parties → may] → crmFuJoin() [GET /followups → shop_day] → crmIndex() → CBList paints
 *       #/followups → crmFollowups() → crmFuLoad() [CBList.every GET /followups?page=] → Snooze → crmFuAct({ after }) · Add → crmFuSave({ due_at: date })
 * // CARD 11-crm-and-marketing/cap-crm
 */
'use strict';
var CB_SAID = globalThis.CB_SAID || { age: {} }; /* the shared words (day-book-kind.js); a page without that file does not throw */

/* ── the CRM API (chitbridge-api PR #15). The party routes it also calls (custAdd · supAdd · custGroup · supPatch · supDel · entitySearch
   · crmParties · booksTerms — shared with CB Finance) are CB_PARTY_EP in accounts-shell.js ── */
var CRM_EP = {
  /* crmParty → CB_PARTY_EP (app/accounts-shell.js): the Accounts page's add-party and the Bank line read it without this file */
  crmTimeline: { m: 'GET', p: '/api/crm/parties/:id/timeline', ok: 'y' }, // ?kind=&q=&before= — server-paged, 50 a page
  crmLog: { m: 'POST', p: '/api/crm/parties/:id/interactions', ok: 'y' }, // 503 "not migrated yet" before b276
  crmFollowups: { m: 'GET', p: '/api/crm/followups', ok: 'y' }, // ?scope=mine|all&done=0|1
  /* crmFollowAdd → CB_PARTY_EP (app/accounts-shell.js, T3-P1-MONEY): CB Finance › Cheques files a follow-up through the same row */
  crmFollowSet: { m: 'PATCH', p: '/api/crm/followups/:id', ok: 'y' }, // { done:true } · { due_at } · { assignee_user_id }
  crmFollowDel: { m: 'DELETE', p: '/api/crm/followups/:id', ok: 'y' },
  crmWalkIn: { m: 'POST', p: '/api/crm/walk-ins/add', ok: 'y' }, // { phone, name? } → 201 { party, points_claimed }: a phone that holds points becomes a local customer
  /* railChits (GET /api/facts/rail/chits, cap-crm-chits.js) lives in CB_SHEET_EP (accounts-shell.js) since TO1b: one name, registered once, for CRM and Tasks & Orders */
  crmLeadAdd: { m: 'POST', p: '/api/crm/leads', ok: 'y' }, // { name, phone?, stage? } → 201 { party } · 503 LEADS_NOT_MIGRATED before b297 (L1)
  crmStage: { m: 'POST', p: '/api/crm/parties/:id/stage', ok: 'y' }, // { stage } → { ok, lead } — "Move to…": a new memberships row, history kept (L1)
  crmLeadImport: { m: 'POST', p: '/api/crm/leads/import', ok: 'y' }, // { rows[≤500], dry? } → 200 the plan (dry) · 201 { added, merged, skipped[], rows[] } · 400 TOO_MANY · 503 before b297 (L3)
  crmCalls: { m: 'GET', p: '/api/crm/calls', ok: 'y' }, // ?scope=mine|all → { calls, outcomes, may, late } — today's queue + the server's outcome buttons (L2)
  crmOutcome: { m: 'POST', p: '/api/crm/parties/:id/outcome', ok: 'y' },
  /* T3-P3-CONSENT: consent (b306) and the privacy-request register (b307) — cap-crm-privacy.js; 503 PRIVACY_NOT_MIGRATED before the migrations */
  crmPrefs: { m: 'GET', p: '/api/crm/parties/:id/contact-prefs', ok: 'y' }, // { history[], may[channel][purpose] { may, code, why }, law }
  crmPrefSet: { m: 'POST', p: '/api/crm/parties/:id/contact-prefs', ok: 'y' }, // { channel, purpose, allowed } → 201 { pref } (append-only; a withdrawal is a new row)
  crmPrivFacts: { m: 'GET', p: '/api/privacy/facts', ok: 'y' }, // no sign-in needed -> { notice, contact_line, processors[{ name, role, region|null, on }], due_days } - who holds the data, where
  crmPrivReqs: { m: 'GET', p: '/api/crm/privacy-requests', ok: 'y' }, // ?open=1&page=&limit= → { requests, total, page, limit, open, late, may_answer, why }
  crmPrivReqAdd: { m: 'POST', p: '/api/crm/privacy-requests', ok: 'y' }, // { who, kind, received_at?, party_id?, country? } → 201 { request } — due_at is the law's
  crmPrivReqAnswer: { m: 'POST', p: '/api/crm/privacy-requests/:id/answer', ok: 'y' }, // owner only: { outcome, answer } → { request } — answered once   // { outcome, after?|due_at? } → 201 { interaction, followup, stage, suggest } — one transaction (L2)
  crmRemove: { m: 'DELETE', p: '/api/crm/parties/:id', ok: 'y' }, // "Remove from my parties" - owner only, 409 HAS_DUES, hides the party and deletes nothing
  /* T3-P2-CRM: segments & groups (cap-crm-groups.js) — the one segment rule counted · named groups written as a set · a send through the one gate */
  crmSegments: { m: 'GET', p: '/api/crm/segments', ok: 'y' }, // { segments[], groups[], groups_migrated, consent_migrated, channel, purpose, customers, may }
  crmGroupSet: { m: 'POST', p: '/api/crm/groups', ok: 'y' }, // { name, add[], remove[] } → 201 { name, added, removed, count } · 409 GROUPS_NOT_MIGRATED before b205
  crmGroupDel: { m: 'DELETE', p: '/api/crm/groups/:name', ok: 'y' }, // owner only → { name, removed }
  crmSegSend: { m: 'POST', p: '/api/crm/segments/:key/send', ok: 'y' } // { text, dry? } → dry: who may (by code); real: the one sender per allowed member
};
var CRM = {
  gen: 0,
  loadGen: 0,
  rows: [],
  total: null,
  byKey: {},
  alerts: {},
  currency: null,
  state: 'loading',
  err: null,
  loaded: false,
  api: null,
  fu: [],
  fuState: 'loading',
  fuErr: null,
  fuScope: null,
  fuDone: false,
  coAssists: [],
  fuApi: null,
  may: null,
  shopDay: null
};
var CRM_PAGE = 300; /* one page of follow-ups or calls asked of the server (its own max wins) */

/* ── who is looking: the SERVER's may/why (CRM.may, from the first read) decides; the session's role is the guess until it lands ── */
function crmOwner() {
  return typeof bkIsOwner === 'function' ? bkIsOwner() : SESSION.role === 'entity'; /* P-E: the books' one owner test (cap-books.js bkIsOwner) */
}
/** the server's `may` rides every CRM read (GET /parties · /parties/:id · /followups · /calls): kept once, so every screen asks the same answer */
function crmMaySet(mayAnswer) {
  if (mayAnswer && typeof mayAnswer === 'object' && (mayAnswer.write || mayAnswer.remove)) CRM.may = mayAnswer;
}
/** the `may` an answer carries (a record, a list), or nothing — one reader, so a caller never spells `answer && answer.may` */
function crmMayOf(answer) {
  return answer && answer.may;
}
/** the sentence this page says for the server's refusal CODE (design rule 1: the server's message is never rendered) */
var CRM_MAY_WORD = { read_only: 'Your login can only view', comment_only: 'Your login can only comment', OWNER_ONLY: 'Only the owner can remove a party' };
function crmViewWhy() {
  var writeMay = CRM.may && CRM.may.write;
  return tx(CRM_MAY_WORD[writeMay && writeMay.code] || CRM_MAY_WORD.read_only);
}
/** may this login remove a party? the server's `may.remove` (owner only), with the page's words for its code; before the answer: the session's role */
function crmMayRemove() {
  var remove = CRM.may && CRM.may.remove;
  if (remove) return { ok: !!remove.ok, why: remove.ok ? '' : tx(CRM_MAY_WORD[remove.code] || CRM_MAY_WORD.OWNER_ONLY) };
  return { ok: crmOwner(), why: crmOwner() ? '' : tx(CRM_MAY_WORD.OWNER_ONLY) };
}
/** the co-assist's hat rides in their signed token (lib/access.js); the session record does not keep it, so it is read from the token's own payload */
function crmHat() {
  /* the b173 ladder word (access_level: viewer · commenter · editor) is what the server enforces — read FIRST; the old hat only when no level rides (FX-L2C) */
  /* the level rides in the signed token's own payload (lib/identity-auth issueToken: access_level; pre-b173 tokens: hat / actor_hat) */
  var claims = crmTokenClaims(SESSION.token);
  return String(claims.access_level || claims.level || claims.hat || claims.actor_hat || '');
}
function crmRole() {
  if (crmOwner()) return 'owner';
  if (CRM.may && CRM.may.write) return CRM.may.write.may ? 'editor' : 'viewer'; /* the server's word, once it has spoken */
  return /^(view_only|view|viewer|audit|mis|comment|commenter)$/i.test(crmHat()) ? 'viewer' : 'editor'; /* the guess before the first read */
}
function crmEdit() {
  return crmRole() !== 'viewer';
}
/** YYYY-MM-DD + n days → YYYY-MM-DD (whole days on a calendar; no zone, no clock — the day itself is the server's shop_day) */
function crmDayPlus(dayIso, days) {
  var date = new Date(dayIso + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
/** the shop's today: the server's shop_day (GET /followups · /calls); the phone's date only before any answer landed */
function crmShopDay() {
  return CRM.shopDay || crmLocalISO(new Date());
}

/* ── small things every screen uses ── */
/* the party's link key (the URL #/party/<key>): its number when it has one, the id otherwise — a different fact from the books' dedupe key (api lib/books-opening.js keyOf: id first) */
function crmKey(party) {
  return party.party_no || party.party_id;
}
function crmDay0(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
/** Today · Yesterday · Tomorrow, else the date in the reader's locale (a label for a day, never a verdict: "late" is the server's word) */
function crmDayWord(iso) {
  var date = new Date(iso);
  if (isNaN(date)) return '';
  var n = Math.round((crmDay0(date) - crmDay0(new Date())) / 86400000);
  return n === 0 ? tx('Today') : n === -1 ? tx('Yesterday') : n === 1 ? tx('Tomorrow') : bkDate(iso);
}
function crmWhen(iso) {
  if (!iso) return '—';
  var w = crmDayWord(iso),
    date = new Date(iso),
    n = Math.round((crmDay0(date) - crmDay0(new Date())) / 86400000);
  /* a follow-up made from a DAY (the call desk's "Tomorrow", a date pick) lands at the shop's midnight: the day is the word, "12:00 am" is noise (WX-L2C) */
  var midnight = date.getHours() === 0 && date.getMinutes() === 0;
  return n >= -1 && n <= 1 && !midnight ? w + ' ' + bkTime(iso) : w;
}
function crmLocalISO(date) {
  var p = function (n) {
    return String(n).padStart(2, '0');
  };
  return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate());
}
function crmPlural(n, one, many) {
  return n + ' ' + (n === 1 ? tx(one) : tx(many));
}

var CRM_ICON = {
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  msg: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  bill: 'M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4',
  pay: 'M3 7h18v10H3zM3 11h18M7 15h3',
  flag: 'M5 21V4M5 5h12l-2 4 2 4H5',
  pin: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  wa: 'M4 20l1.5-4A8 8 0 1 1 8 18.5zM9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z',
  note: 'M5 3h10l4 4v14H5zM8 11h8M8 15h6',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
  link: 'M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1',
  house: 'M3 11l9-7 9 7M5 10v10h14V10',
  walk: 'M12 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM10 21l2-6-2-3 1-4 3 3 3 1M9 12l-3 2',
  chit: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  plus: 'M12 5v14M5 12h14',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  check: 'M5 12l5 5 9-10'
};
function crmIcon(k) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (CRM_ICON[k] || CRM_ICON.note) + '"/></svg>';
}

/** ⭐ O6 / C9: the sign-in handles of people the shop keeps (phone@<shop>.cr · name=domain@<shop>.cr · …@<shop>.br) are INTERNAL. A handle that carries an e-mail (name=domain@x.cr) gives
 *  that e-mail back; one that carries a phone or a user id has none. A real address on a country domain (…@firm.co.cr) has a dot before .cr and is left alone. Applied where the row is MAPPED, so no screen can show a handle. */
function crmRealEmail(v) {
  var s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (!/@[^@.\s]+\.(cr|br)$/i.test(s)) return s;
  var local = s.slice(0, s.lastIndexOf('@')),
    eq = local.indexOf('=');
  return eq > 0 && eq < local.length - 1 ? local.slice(0, eq) + '@' + local.slice(eq + 1) : '';
}

/** the word on a local party's chip: why it is not on the network */
function crmWhyNotWord(party, shop) { return party.why_not === 'inactive' ? tx('Account inactive') : party.why_not === 'other_population' ? tx('Test space') : shop ? tx('Shopper account') : tx('Local'); }
/* ── the chips: a status is an icon AND a word; the server's verdict (on_chitbridge · why_not · kind) decides, the page only words it ── */
function crmRailChip(party) {
  if (party.kind === 'walk-in')
    return '<span class="tag walk" title="' + esc(tx('Phone only — points at the counter')) + '">' + crmIcon('walk') + esc(tx('Walk-in')) + '</span>';
  if (party.on_chitbridge)
    return '<span class="tag on" title="' + esc(tx('Documents and messages reach them in their app')) + '">' + crmIcon('link') + esc(tx('On the network')) + '</span>';
  /* WX-L2C (2026-10-13, real stack): a MINTED party (the server's kind 'local' — every lead, every party added by name) carries a bridge_id too;
     it is Local, never a shopper account. The server's kind decides first; the bridge_id heuristic only for a party the server did not call local. */
  var shop = party.why_not === 'shopper' || (party.kind !== 'local' && !!party.bridge_id && party.why_not !== 'inactive' && party.why_not !== 'other_population');
  var whyNot = crmWhyNotWord(party, shop);
  return (
    '<span class="tag local" title="' +
    esc(shop ? tx('A shopper account on the network — they order from your shop. Documents are yours only') : tx('Not on the network — documents are yours only')) +
    '">' + crmIcon('house') + esc(whyNot) + '</span>'
  );
}
var CRM_ROLE = { customer: 'Customer', supplier: 'Supplier' };
/** a LIVE lead: the server's `is_lead` (lib/crm.js isLead: stage, open money, supplier role), READ here and never decided — the stage chip is its one word, "Customer" / "New customer" / "Settled" beside it would say three things at once (WX-L2C, W-47) */
function crmIsLead(p) {
  return !!(p && p.is_lead);
}
/** "3 orders not billed yet · A$40.00", or '' when every order is billed */
function crmUnbilledSentence(facts) {
  if (!facts.unbilled.n) return '';
  return crmPlural(facts.unbilled.n, 'order not billed yet', 'orders not billed yet') + ' · ' + crmUnbilledMoney(facts.unbilled);
}
/** the points balance with its programme, or '' when the party has none */
function crmPointsBalance(rec) {
  if (!rec.points) return '';
  return esc(String(rec.points.balance)) + (rec.points.programme ? ' · ' + esc(rec.points.programme) : '');
}
/** the customer's segment word, with "set by you" when the shop chose it ('' for a new one) */
function crmSegmentWord(cust) {
  if (!cust.segment || cust.segment === 'new') return '';
  return esc(tx(CRM_SEG[cust.segment] || cust.segment)) + (cust.segment_override ? ' · ' + esc(tx('set by you')) : '');
}
/** the customer's group tags, one chip each */
function crmGroupTags(cust) {
  return (cust.groups || [])
    .map(function (item) {
      return '<span class="tag">' + esc(item) + '</span>';
    })
    .join(' ');
}
/** W-47: the Customer section of a record, drawn only for a party that is a customer (never a live lead: crmIsLead is the ONE lead test) → html */
function crmCustomerSec(party, rec, cust, single) {
  var facts = party.billFacts || crmBillFacts([]);
  var unbilled = crmUnbilledSentence(facts);
  return crmSec(
    'customer',
    'Customer',
    esc(facts.bills ? crmPlural(facts.bills, docNounOfSide('customer'), docNounOfSide('customer', true)) : unbilled || txf('No {docs} yet', { docs: docNounOfSide('customer', true) })),
    crmKV('Invoices', esc(String(facts.bills))) + crmKV('Last invoice', facts.lastBill ? esc(bkDate(facts.lastBill)) : '') +
      crmKV('Not billed yet', unbilled ? esc(unbilled) : '') + crmKV('Customer since', cust.since ? esc(bkDate(cust.since)) : '') +
      crmKV('Added from', cust.added_via ? esc(tx(CRM_ADDED[cust.added_via] || cust.added_via)) : '') + crmKV('Segment', crmSegmentWord(cust)) +
      crmKV('Groups', crmGroupTags(cust)) + crmKV('Points', crmPointsBalance(rec)),
    single
  );
}
function crmRoleChips(p) {
  return (p.roles || [])
    .filter(function (item) {
      return !(item === 'customer' && crmIsLead(p));
    })
    .map(function (item) {
      return '<span class="tag role">' + esc(tx(CRM_ROLE[item] || item)) + '</span>';
    })
    .join('');
}
var CRM_SEG = { new: 'New customer', regular: 'Regular', inactive: 'Inactive', high_value: 'High value' };
function crmSegChip(p) {
  return p.segment && !crmIsLead(p) ? '<span class="tag seg">' + esc(tx(CRM_SEG[p.segment] || p.segment)) + '</span>' : '';
}
/** the next follow-up is ALWAYS on the row; an overdue one is red, says Late, and carries its date */
function crmFuCell(p) {
  if (!p.next_followup_at) return '<span class="sub">—</span>';
  if (p.next_followup_late)
    return (
      '<span class="late red" style="white-space:nowrap" data-testid="crm-fu-late"><span aria-hidden="true">⚠</span> ' + esc(tx('Late')) + ' · ' +
      esc(bkDate(p.next_followup_at)) + '</span>'
    ); /* one line, as the due form is (the one face wraps it otherwise) */
  return '<span style="white-space:nowrap">' + esc(crmWhen(p.next_followup_at)) + '</span>';
}
/** the party is ONE line: the name and its number — nothing stacked under it (role · connection · dues have their own columns); the name is the one shared reader, partyNameOf (helpers.js) */
function crmPartyCell(p) {
  return (
    '<span class="pcell"><span class="l1">' +
    (p.unread ? '<span class="udot" title="' + esc(crmPlural(p.unread, 'unread message', 'unread messages')) + '"></span>' : '') +
    '<span class="nm" data-testid="crm-name" title="' + esc(partyNameOf(p)) + '">' + esc(partyNameOf(p)) + '</span>' +
    (p.party_no ? '<span class="pno" data-testid="crm-no">' + esc(p.party_no) + '</span>' : '') + '</span></span>'
  );
}
/** Role, in the shop's own words: Customer / Supplier / Both / Staff — one word per party (the Group control and the heading filter say the same words) */
function crmRoleKey(p) {
  var r = p.roles || [];
  if (p.kind === 'staff' || r.indexOf('staff') >= 0 || r.indexOf('employee') >= 0) return 'staff';
  return r.length > 1 ? 'both' : r[0] || 'customer';
}
var CRM_ROLE_WORD = { customer: 'Customer', supplier: 'Supplier', both: 'Both', staff: 'Staff' };
function crmRoleWord(p) {
  return tx(CRM_ROLE_WORD[crmRoleKey(p)]);
}
/** On ChitBridge: ✓ when documents, orders and messages reach them in their app, – when they do not (a word for a screen reader, the sentence on hover) */
function crmConnected(p) {
  return !!p.on_chitbridge && p.kind !== 'walk-in';
}
var CRM_CONN_TIP = 'On the network: documents, orders and messages reach them in their app';
/** the Parties list's 'on ChitBridge' cell: whether the party is on the rail */
function crmRailCell(p) {
  return crmConnected(p)
    ? '<span class="conn on" data-testid="crm-conn-on" title="' + esc(tx(CRM_CONN_TIP)) + '"><span aria-hidden="true">✓</span><span class="sr-only">' +
        esc(tx('On the network')) + '</span></span>'
    : '<span class="conn off" data-testid="crm-conn-off" title="' +
        esc(tx('Not connected: you keep their record, they do not see it in an app')) +
        '"><span aria-hidden="true">–</span><span class="sr-only">' +
        esc(tx('Not connected')) +
        '</span></span>';
}
/** the last activity: the date, and what it was (a customer's last order · a walk-in's points at the counter) */
function crmLastCell(p) {
  if (!p.last_at) return '<span class="sub">—</span>';
  var what = p.kind === 'walk-in' ? tx('at the counter') : (p.roles || []).indexOf('customer') >= 0 ? tx('order') : '';
  return '<span style="white-space:nowrap">' + esc(crmWhen(p.last_at)) + (what ? ' <span class="sub">· ' + esc(what) + '</span>' : '') + '</span>';
}
function crmTermsCell(p) {
  var t = p.terms || {},
    side = t.customer || t.supplier;
  if (!side) return '<span class="sub">—</span>';
  var days = side.credit_days != null ? txf('{n} days', { n: side.credit_days }) : '',
    lim = side.credit_limit_minor != null ? bkMoney(side.credit_limit_minor, CRM.currency) : '';
  return days || lim ? esc([days, lim].filter(Boolean).join(' · ')) : '<span class="sub">—</span>';
}

/* ═══ THE READ — one call, one row per party ═════════════════════════════════════════════════════════════════════ */
/* ═══ THE API'S REAL SHAPES → the row this page paints (chitbridge-api lib/crm.js assemble; contract: docs/contracts/web-api.json) ═══
   The design stand-in sent a FLAT row (balance_minor · segment · groups · last_at · why_not · next_followup_*); the API sends the nested one:
   dues { balance_minor, oldest_due, side } · customer { segment, groups, txn_count … } · supplier { … } · last_activity · may_trade { ok, why }.
   Mapped HERE, once, so every painter below still reads one row. A row that already carries the flat names (the older shape) is left as it is. */
function crmPartyFrom(party) {
  if (!party || (party.dues === undefined && !party.may_trade && !party.customer && !party.supplier)) return party;
  var partyCopy = Object.assign({}, party),
    customerPart = party.customer,
    duesPart = party.dues;
  partyCopy.roles = crmRolesList(party.roles);
  partyCopy.email = crmRealEmail(party.email) || null;
  if (partyCopy.balance_minor === undefined) crmDuesFrom(partyCopy, duesPart);
  if (partyCopy.segment === undefined) partyCopy.segment = customerPart ? customerPart.segment : null;
  if (partyCopy.groups === undefined) partyCopy.groups = customerPart && Array.isArray(customerPart.groups) ? customerPart.groups : [];
  if (partyCopy.txn_count === undefined) partyCopy.txn_count = customerPart ? customerPart.txn_count : 0;
  if (partyCopy.last_at === undefined) partyCopy.last_at = party.last_activity || null;
  if (partyCopy.why_not === undefined) partyCopy.why_not = party.may_trade && party.may_trade.ok === false ? party.may_trade.why || 'local' : null;
  if (partyCopy.dues_overdue === undefined) partyCopy.dues_overdue = !!(duesPart && duesPart.overdue); // the API's own flag (dues.overdue — one late rule, the shop's day); the page does not work lateness out
  if (partyCopy.unread === undefined) partyCopy.unread = 0; // nor an unread count on the list
  if (partyCopy.next_followup_at === undefined) {
    partyCopy.next_followup_at = null;
    partyCopy.next_followup_late = false;
  } // filled from GET /followups (crmFuJoin)
  return partyCopy;
}
/** a walk-in as the API sends it ({ walk_in: true, party_id: null, kind: 'walk-in', phone, points, last_activity }) → a row with a key of its own */
function crmWalkInFrom(words) {
  if (words.party_id) return words;
  var digits = String(words.phone || '').replace(/[^0-9]/g, '');
  return {
    party_id: 'walkin-' + digits,
    party_no: null,
    display_name: 'Walk-in ' + (digits.length > 4 ? digits.slice(0, 2) + '…' + digits.slice(-2) : digits),
    kind: 'walk-in',
    roles: ['customer'],
    phone: words.phone || null,
    email: null,
    city: null,
    user_id: null,
    bridge_id: null,
    on_chitbridge: false,
    why_not: null,
    tax_ids: [],
    groups: [],
    segment: null,
    txn_count: 0,
    last_at: words.last_activity || null,
    balance_minor: null,
    oldest_due: null,
    dues_overdue: false,
    next_followup_at: null,
    next_followup_late: false,
    unread: 0,
    points: { balance: Number(words.points) || 0, programme: '' },
    nickname: null,
    legal_name: null,
    state_code: null
  };
}
/** a follow-up as the API sends it (late · today · due_day · party_listed, NO bucket) → the page's row */
/* W2-CRM: the server's `bucket` used to END this mapping (`if (f.bucket) return f`), so party_removed / assignee_left were never set against the real API
   (the walk's "No longer your party" row was red on main); only the bucket is skipped now, and an older answer without one is bucketed from the SHOP's day */
function crmFuFrom(filterSet) {
  if (!filterSet) return filterSet;
  var filterCopy = Object.assign({}, filterSet);
  if (!filterSet.bucket) {
    var today = crmShopDay(),
      weekEnd = crmDayPlus(today, 6); // This week = the next six days after today
    filterCopy.bucket = filterSet.late ? 'late' : filterSet.today ? 'today' : filterSet.due_day && filterSet.due_day <= weekEnd && filterSet.due_day > today ? 'week' : 'later';
  }
  if (filterSet.party_listed === false) filterCopy.party_removed = true;
  if (filterSet.assignee_user_id && !filterSet.assignee_name) filterCopy.assignee_left = true; // an assignee with no name on file has left the team
  return filterCopy;
}
/** every follow-up the server has, page by page (CBList.every asks ?page=&limit= until the server's total) → the first page's envelope with every row under `followups`;
 *  the server's `may` and `shop_day` ride it and are kept here, once, for every screen */
async function crmFuRead(query) {
  var head = null;
  var rows = await CBList.every(function (page) {
    return api('crmFollowups', { query: Object.assign({}, query, { page: page, limit: CRM_PAGE }) }).then(function (answer) {
      if (!head) head = answer || {};
      return answer;
    });
  }, 'followups');
  crmMaySet(head && head.may);
  if (head && head.shop_day) CRM.shopDay = head.shop_day;
  return Object.assign({}, head, { followups: rows });
}
/** the soonest open follow-up of each party, and the server's own late count, from GET /followups (the list row carries neither) */
async function crmFuJoin(rows, record) {
  if (record && record.alerts && record.alerts.followups_overdue != null) return; // the older shape sent them with the list (the API's list carries only the dues count: the follow-ups are read below)
  var foundRow;
  try {
    foundRow = await crmFuRead({ scope: crmOwner() ? 'all' : 'mine', done: '0' });
  } catch (e) {
    console.warn('CRM: the follow-ups could not be read for the Next column —', (e && e.message) || e);
    toast(cbRefusalSaid(e, tx('Could not be read'))); /* said, with the api's code; the list still stands without its Next column */
    return;
  } /* the list stands without its Next column; the Follow-ups screen says why on its own */
  var list = ((foundRow && foundRow.followups) || []).map(crmFuFrom),
    soonest = {},
    late = {};
  list.forEach(function (followup) {
    var key = String(followup.party_id),
      held = soonest[key];
    if (!held || String(followup.due_at) < String(held.due_at)) soonest[key] = followup;
    if (followup.late) late[key] = true;
  });
  rows.forEach(function (item) {
    var followup = soonest[String(item.party_id)];
    if (followup) {
      item.next_followup_at = followup.due_at;
      item.next_followup_late = !!late[String(item.party_id)];
    }
  });
  if (foundRow && foundRow.late != null) CRM.alerts = Object.assign({}, CRM.alerts, { followups_overdue: Number(foundRow.late) }); /* MSC-013: the server's late count of the WHOLE set; when it sends none the alert is left as it was, never counted from the rows */
}
/** the page's own guard on the list (the server already does both): a merged party is never a row; the same party twice is one row with both roles */
function crmNormalize(parties) {
  var by = {},
    out = [];
  (parties || []).forEach(function (item) {
    item = crmPartyFrom(item);
    if (!item || item.merged_into) return;
    item.email = crmRealEmail(item.email) || null; /* the flat (older) shape skips crmPartyFrom's mapping: the handle is dropped here too */
    var k = item.party_id,
      seen = by[k];
    item.roles = crmRolesList(item.roles);
    if (seen) {
      (item.roles || []).forEach(function (entry) {
        if (seen.roles.indexOf(entry) < 0) seen.roles.push(entry);
      });
      return;
    }
    item.roles = item.roles.slice();
    item.groups = item.groups || [];
    item.tax_ids = item.tax_ids || [];
    by[k] = item;
    out.push(item);
  });
  return out;
}
/** map the stored balances into the dues map cap-books.js's chip, label and ledger block read, and the rows into the two lists its party editor reads — once per read */
function crmIndex() {
  CRM.byKey = {};
  CRM.rows.forEach(function (item) {
    CRM.byKey[item.party_id] = item;
    if (item.party_no) CRM.byKey[item.party_no] = item;
  });
  if (typeof crmLeadsIndex === 'function') crmLeadsIndex(); /* a lead opens on the same record (cap-crm-leads.js) */
  bkDuesStore({
    currency: CRM.currency,
    parties: CRM.rows
      .filter(function (item) {
        return item.balance_minor != null;
      })
      .map(function (item) {
        return {
          party_id: item.party_id,
          party_no: item.party_no,
          name: partyNameOf(item),
          balance_minor: item.balance_minor,
          oldest_due: item.oldest_due,
          side: item.roles.length > 1 ? 'both' : item.roles[0]
        };
      })
  });
  /** the party as a link row the party editor reads: its id under the customer or supplier key, the names and tax ids, no terms yet */
  var makeLink = function (party, kind) {
    return {
      customer_identity_id: kind === 'customer' ? party.party_id : undefined,
      supplier_entity_id: kind === 'supplier' ? party.party_id : undefined,
      display_name: party.display_name,
      nickname: party.nickname,
      legal_name: party.legal_name,
      party_no: party.party_no,
      tax_ids: party.tax_ids,
      state_code: party.state_code,
      credit_days: null,
      credit_limit_minor: null
    };
  };
  UI.custs = CRM.rows
    .filter(function (item) {
      return item.roles.indexOf('customer') >= 0;
    })
    .map(function (item) {
      return makeLink(item, 'customer');
    });
  UI.sups = CRM.rows
    .filter(function (item) {
      return item.roles.indexOf('supplier') >= 0;
    })
    .map(function (item) {
      return makeLink(item, 'supplier');
    });
}
/** what a failure says; a migration answer is a state, never a stack trace (503 CRM_NOT_MIGRATED on calls and follow-ups; the list and the record answer before b276) */
function crmErrWords(e, what) {
  var st = e && e.status;
  if (st === 503) return { title: tx('Calls and follow-ups start after an update.'), sub: tx('Nothing is lost.') };
  return { title: tx("Couldn't load " + what + '.'), sub: tx('Check the connection and try again.') };
}
/* ⚠️ THE API SENDS ROLES AS AN OBJECT ({ customer: true, supplier: false }, chitbridge-api lib/crm.js); the stand-in sent a list.
   Found live 2026-10-03: .indexOf on the object threw, the load's catch showed "Couldn't load your parties". Both shapes read here. */
function crmRolesList(r) {
  if (Array.isArray(r)) return r.slice();
  if (r && typeof r === 'object')
    return ['customer', 'supplier'].filter(function (item) {
      return !!r[item];
    });
  return [];
}
/** the list's rows out of an answer: the parties (or a bare array) and the walk-ins listed beside them */
function crmRowsOf(reply) {
  return ((reply && reply.parties) || (Array.isArray(reply) ? reply : [])).concat(((reply && reply.walk_ins) || []).map(crmWalkInFrom));
}
/** the books' totals over the whole list (`heads`, or null when hidden / not read) and, when the api refused them 422, its code (headsRefused) and the refusal itself (headsWhy: its sentence reaches the head line) */
function crmKeepHeads(reply) {
  var read = reply || {};
  CRM.heads = read.heads || null;
  CRM.headsRefused = read.headsRefused || null;
  CRM.headsWhy = read.headsWhy || null;
}
/** load the party list (and the rest of the Parties screen) from the server; `quiet` repaints without the loading state */
async function crmLoad(quiet) {
  var generation = ++CRM.loadGen;
  if (!quiet || !CRM.loaded) {
    CRM.state = 'loading';
    crmRefresh();
  }
  try {
    var reply = await crmPartiesAll(api, { heads: '1' }); /* CRM-261: every page of the list, 500 at a time; the first asks for the server's head */
    crmKeepHeads(reply);
    if (generation !== CRM.loadGen) return;
    CRM.rows = crmNormalize(crmRowsOf(reply));
    crmKeepHeadlines(reply);
    CRM.currency = (CRM.rows[0] && CRM.rows[0].currency) || CRM.currency;
    crmMaySet(crmMayOf(reply));
    await crmFuJoin(CRM.rows, reply); /* the server's may/why for this login — the bar's action is painted again from it below */
    if (generation !== CRM.loadGen) return;
    crmIndex();
    CRM.state = 'ready';
    CRM.loaded = true; CRM.err = null;
  } catch (e) {
    if (generation !== CRM.loadGen) return;
    if (CRM.loaded) {
      CRM.state = 'ready';
    } else {
      CRM.state = 'error';
      CRM.err = e;
    }
  }
  crmNav(CRM.route && CRM.route.nav);
  crmBarAction();
  crmRefresh();
}
function crmRefresh() {
  var a = CRM.api;
  if (a && a.el && document.body.contains(a.el)) a.refresh();
}
/** the bar's one action, painted again once the server has said may/why (the frame drew it from the session's guess) — only for the two lists this file owns */
function crmBarAction() {
  var view = CRM.route && CRM.route.view,
    slot = document.getElementById('crm-bar-act');
  if (!slot) return;
  if (view === 'parties') slot.innerHTML = crmAddBtn();
  else if (view === 'followups') slot.innerHTML = crmAddFuBtn();
}

/* ═══ THE SHELL'S PARTS: sidebar, the bar's one action, the router ═══════════════════════════════════════════════ */
/** the Chits menu's badge: how many chits are stuck, when there are any */
function crmNavChitsBadge() {
  return typeof CHITS !== 'undefined' && CHITS.state === 'ready' && chitsStuckCount()
    ? '<span class="n" data-testid="crm-nav-n-chits" title="' + esc(tx('Stuck chits')) + '">' + chitsStuckCount() + '</span>'
    : '';
}
/** the Calls menu's badge: how many calls are listed (red when some are late) */
function crmNavCallsBadge() {
  return typeof CALLS !== 'undefined' && CALLS.loaded && CALLS.rows.length
    ? '<span class="n' + (CALLS.late ? '' : ' quiet') + '" data-testid="crm-nav-n-calls">' + CALLS.rows.length + '</span>'
    : '';
}
/** the Follow-ups menu's badge: how many are late — the server's number, the same one the alert line shows */
function crmNavFollowupsBadge() {
  var late = Number((CRM.alerts || {}).followups_overdue) || 0;
  return late ? '<span class="n" data-testid="crm-nav-n-followups" title="' + esc(crmPlural(late, 'late follow-up', 'late follow-ups')) + '">' + late + '</span>' : '';
}
/** the Privacy menu's badge: how many privacy requests are late */
function crmNavPrivacyBadge() {
  return typeof PRIV_REQUESTS !== 'undefined' && PRIV_REQUESTS.state === 'ready' && PRIV_REQUESTS.late ? '<span class="n" data-testid="crm-nav-n-privacy" title="' + esc(tx('Late privacy requests')) + '">' + PRIV_REQUESTS.late + '</span>' : '';
}
/** draw the side menu: every page of the CRM with its badge, the open one marked */
function crmNav(active) {
  var items = [
    [
      'parties',
      'Parties',
      'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 3.6-6 8-6s8 2 8 6',
      CRM.loaded ? '<span class="n quiet" data-testid="crm-nav-n-parties">' + crmPartyCount() + '</span>' : ''
    ],
    [
      'chits',
      'Chits',
      'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
      crmNavChitsBadge()
    ],
    ['leads', 'Leads', 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.4 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z', ''],
    [
      'calls',
      'Calls',
      'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
      crmNavCallsBadge()
    ],
    [
      'followups',
      'Follow-ups',
      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
      crmNavFollowupsBadge()
    ],
    [
      'groups',
      'Groups',
      'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M17 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 20c0-3 2.7-5 6-5s6 2 6 5M15 15c3 0 6 2 6 5',
      crmGroupsBadge()
    ],
    ['showcase', 'Shop window', 'M3 9l1.5-5h15L21 9M3 9h18M3 9v3a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 13v8h14v-8M10 21v-5h4v5', ''],
    [
      'privacy',
      'Privacy',
      'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4',
      crmNavPrivacyBadge()
    ]
  ];
  document.getElementById('nav').innerHTML = crmNavItems(items)
    .map(function (x) {
      return crmNavLink(x, active);
    })
    .join('');
}
/** the items this page's face shows: the Marketing face keeps its own five tabs (cap-marketing.js); CRM itself shows them all */
function crmNavItems(items) {
  return (typeof crmFaceNav === 'function' && crmFaceNav(items)) || items;
}
/** W-47: the Groups tab's count = the rows the Groups list shows (segments and named groups), '' until loaded or empty */
function crmGroupsBadge() {
  return typeof GROUPS !== 'undefined' && GROUPS.loaded && GROUPS.rows.length ? '<span class="n quiet" data-testid="crm-nav-n-groups">' + GROUPS.rows.length + '</span>' : '';
}
/** one sidebar link: [key, label, icon path, badge html] */
function crmNavLink(item, active) {
  return (
    '<a class="nav-btn' +
    (item[0] === active ? ' active' : '') +
    '" href="#/' +
    item[0] +
    '" data-testid="crm-nav-' +
    item[0] +
    '" aria-label="' +
    esc(tx(item[1])) +
    '"' +
    (item[0] === active ? ' aria-current="page"' : '') +
    '>' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    item[2] +
    '"/></svg><span class="label">' +
    esc(tx(item[1])) +
    '</span>' +
    item[3] +
    '</a>'
  );
}
/** the app's name in the bar: CRM, or the face this page was opened as (Marketing, cap-marketing.js) */
function crmAppName() {
  var face = typeof crmFace === 'function' ? crmFace() : null;
  return face ? tx(face.brand) : tx('CRM');
}
function crmBar(crumb, action, overlay) {
  var node = document.querySelector('.main');
  if (node) node.classList.toggle('overbar', !!overlay);
  document.getElementById('crumb').innerHTML = crumb || '';
  var a = document.getElementById('crm-bar-act');
  if (a) a.innerHTML = action || '';
}
/** the page action a login may not take is SHOWN, greyed, with the server's sentence — never hidden (rule: show the action, the server decides; FX-L2C) */
function crmViewOnlyBtn(testId, label, whyText) {
  return (
    '<button data-cbsid="CRM001-B03" type="button" class="act sm ghost" disabled aria-disabled="true" title="' +
    esc(whyText) +
    '" data-testid="' +
    testId +
    '">' +
    esc(label) +
    '</button><span class="why" data-testid="' +
    testId +
    '-why">' +
    esc(whyText) +
    '</span>'
  );
}
function crmAddBtn() {
  return crmEdit()
    ? '<button data-cbsid="CRM001-B04" type="button" class="act sm" data-testid="crm-add" data-crm="add">+ ' + esc(tx('Add party')) + '</button>'
    : crmViewOnlyBtn('crm-add', '+ ' + tx('Add party'), crmViewWhy());
}
function crmAddFuBtn() {
  return crmEdit()
    ? '<button data-cbsid="CRM001-B05" type="button" class="act sm" data-testid="crm-fu-add" data-crm="fuadd">+ ' + esc(tx('Add follow-up')) + '</button>'
    : crmViewOnlyBtn('crm-fu-add', '+ ' + tx('Add follow-up'), crmViewWhy());
} /* never hidden — greyed with the reason */
function crmGo(hash, replace) {
  if (replace) {
    try {
      history.replaceState(null, '', hash);
    } catch (_) { cbQuiet('crmNav.replaceState', _); }
    crmRoute();
  } else location.hash = hash;
}

/** one kural per page (kurals.json group `crm`; a face may name its own); true when the Marketing face handled this route itself (cap-marketing.js) */
function crmRoutePrelude(segments, params, frame) {
  var shown = segments[0] === 'party' && segments[1] ? 'crm-party' : segments[0] === 'followups' ? 'crm-party' : 'crm-parties';
  if (window.CBKural) CBKural.set((typeof crmFaceKural === 'function' && crmFaceKural()) || shown);
  return typeof crmFaceRoute === 'function' && crmFaceRoute(segments, params, frame);
}
/** the route in the address: its path segments (decoded) and its query parameters */
function crmHashParts() {
  var text = (location.hash || '').replace(/^#\/?/, ''),
    queryText = '',
    queryAt = text.indexOf('?');
  if (queryAt >= 0) {
    queryText = text.slice(queryAt + 1);
    text = text.slice(0, queryAt);
  }
  var pathParts = text.split('/').filter(Boolean).map(decodeURIComponent),
    params = {};
  queryText.split('&').forEach(function (item) {
    if (item) {
      var a = item.split('=');
      params[a[0]] = decodeURIComponent(a[1] || '');
    }
  });
  return { seg: pathParts, params: params };
}
/** the CRM pages that are one word in the address: how each opens (params, frame, segments); `ready` = the page's script may not be loaded, `sub` = the second word is part of the route */
var CRM_ROUTE_PAGES = {
  chits: { open: (params, frame) => chitsHome(params, frame) },
  leads: { open: (params, frame) => crmLeads(frame) },
  calls: { open: (params, frame) => crmCalls(frame) },
  /* T3-P2-CRM: Groups & segments (cap-crm-groups.js) */
  groups: { ready: () => typeof crmGroups === 'function', open: (params, frame) => crmGroups(frame) },
  /* T3-P2-CRM: the Shop window — pick · preview · share */
  showcase: { ready: () => typeof crmShowcase === 'function', open: (params, frame) => crmShowcase(frame) },
  /* T3-P3-CONSENT: the privacy-request register (cap-crm-privacy.js) */
  privacy: { open: (params, frame) => crmPrivacy(frame, params) },
  followups: {
    sub: true,
    open: (params, frame, segment) => {
      crmFollowups(frame);
      if (segment[1] === 'add' && !frame) crmFuAddOpen(params.party);
    }
  }
};
/** keepModal: the page's own boot repaint (frame drawn, ledger switch read) must not close a sheet the person opened from the already-clickable frame meanwhile; only a real route change closes it */
function crmRoute(frame, keepModal) {
  var parts = crmHashParts(),
    segment = parts.seg,
    params = parts.params;
  if (!keepModal) closeModal();
  /* one kural per page (kurals.json group `crm`); the footer is the page's, never a part of a message */
  if (crmRoutePrelude(segment, params, frame)) return; /* the kural band, then the Marketing face's own routes (#/sent · #/results · its home) */
  if (segment[0] === 'party' && segment[1]) {
    if (frame) {
      crmNav('parties');
      return;
    } /* a record reads before it can draw: only the menu is drawn first */
    CRM.route = { nav: 'parties', view: 'party', key: segment[1], sub: segment[2] || '', params: params };
    return crmRecordOpen(CRM.route);
  }
  if (segment[0] === 'chit' && segment[1]) {
    /* CRM2: the chit page — the sheet's painters full-page (cap-crm-chits.js chitPage) */
    CRM.route = { nav: 'chits', view: 'chit', key: segment[1], sub: '', params: params };
    crmNav('chits');
    chitPage(segment[1], frame);
    return;
  }
  var page = Object.prototype.hasOwnProperty.call(CRM_ROUTE_PAGES, segment[0]) ? CRM_ROUTE_PAGES[segment[0]] : null;
  if (page && (!page.ready || page.ready())) {
    CRM.route = { nav: segment[0], view: segment[0], sub: page.sub ? segment[1] || '' : '', params: params };
    crmNav(segment[0]);
    page.open(params, frame, segment);
    return;
  }
  CRM.route = { nav: 'parties', view: 'parties', sub: segment[1] || '', params: params };
  crmNav('parties');
  crmHome(frame);
  if (segment[1] === 'add' && !frame) crmAddOpen(params.q || '');
}

/* ═══ 1 · HOME — the parties list (a CBList mount: the Task table's look, one row per party) ═════════════════════ */
/** the party's tax id of the pack's kind (GSTIN · ABN · TRN), else a dash */
function crmTaxIdCell(p) {
  var g = (p.tax_ids || []).filter((item) => item.scheme === taxIdWord())[0];
  return g ? g.value : '—';
}
/** the party's segment chip and group tags, else a dash */
function crmSegCell(p) {
  return crmSegChip(p) + (p.groups || []).map((item) => '<span class="tag">' + esc(item) + '</span>').join(' ') || '<span class="sub">—</span>';
}
/** the party's credit days (customer side, else supplier side) as the sort value, empty when none */
function crmTermsValue(p) {
  var t = p.terms || {},
    s = t.customer || t.supplier;
  return s && s.credit_days != null ? s.credit_days : '';
}
/** ONE LINE PER PARTY, IN COLUMNS (Athi, 2026-10-09): Party · Role (heading filter) · On ChitBridge · Dues · Last activity · Next follow-up; the chooser adds phone · e-mail · GSTIN · segment · credit terms · city */
function crmPartyCols() {
  var cols = [
    { key: 'party', label: 'Party', prio: 1, w: 270, sort: 'name', html: true, cell: crmPartyCell, value: (p) => partyNameOf(p) },
    { key: 'role', label: 'Role', prio: 3, w: 120, sort: 'role', hfilter: 'role', cell: crmRoleWord, tid: (p) => 'crm-role-' + crmKey(p), value: (p) => crmRoleWord(p) },
    /* the width is measured at 1366x768, text size m: the label, arrow, filter and resize handle need 166 px; wider pushes the last column off the edge */
    { key: 'rail', label: 'On the network', prio: 6, w: 170, sort: 'rail', hfilter: 'rail', html: true, cell: crmRailCell, value: (p) => (crmConnected(p) ? 'a' : 'b') }
  ];
  if (CRM.ledger) cols.push({ key: 'dues', label: 'Dues', prio: 2, w: 200, sort: 'dues', html: true, cell: crmDueListCell, value: (p) => (p.balance_minor == null ? '' : p.balance_minor) });
  cols.push(
    { key: 'last', label: 'Last activity', prio: 5, w: 200, sort: 'last', html: true, cell: crmLastCell, value: (p) => p.last_at || '' },
    { key: 'next', label: 'Next follow-up', prio: 4, w: 170, sort: 'next', html: true, cell: crmFuCell, value: (p) => p.next_followup_at || '9999' },
    { key: 'phone', label: 'Phone', prio: 7, w: 160, cell: (p) => p.phone || '—' },
    { key: 'email', label: 'E-mail', prio: 8, w: 220, cell: (p) => crmRealEmail(p.email) || '—' },
    /* CX0: the pack's tax-id word (GSTIN · ABN · TRN) */
    { key: 'gstin', label: taxIdWord(), prio: 9, w: 190, mono: true, cell: crmTaxIdCell },
    { key: 'seg', label: 'Segment · groups', prio: 10, w: 190, html: true, cell: crmSegCell, value: (p) => [p.segment].concat(p.groups || []).join(' ') },
    { key: 'terms', label: 'Credit terms', prio: 11, w: 170, html: true, cell: crmTermsCell, value: crmTermsValue },
    { key: 'city', label: 'City', prio: 12, w: 140, cell: (p) => p.city || '—' }
  );
  return cols;
}
function crmGroupNames() {
  var s = {};
  CRM.rows.forEach(function (item) {
    (item.groups || []).forEach(function (entry) {
      s[entry] = 1;
    });
  });
  return Object.keys(s).sort();
}
/** the Dues filter's test: has a balance, is late, is owed to you (get) or by you (give) */
function crmDuesMatch(p, v) {
  var balance = Number(p.balance_minor || 0);
  return v === 'late' ? !!p.dues_overdue : v === 'get' ? balance > 0 : v === 'give' ? balance < 0 : !!balance;
}
/** the filter chips of the party list */
function crmFilters() {
  var list = [
    {
      key: 'role',
      label: tx('Role'),
      all: tx('All roles'),
      options: [{ v: 'customer', label: tx('Customers') }, { v: 'supplier', label: tx('Suppliers') }, { v: 'both', label: tx('Both') }],
      match: (p, v) => (v === 'both' ? p.roles.length === 2 : p.roles.indexOf(v) >= 0)
    },
    {
      key: 'rail',
      label: tx('On the network'),
      all: tx('All'),
      options: [{ v: 'on', label: tx('On the network') }, { v: 'off', label: tx('Not connected') }],
      match: (p, v) => (v === 'on' ? crmConnected(p) : !crmConnected(p))
    },
    {
      key: 'seg',
      label: tx('Segment'),
      all: tx('Any segment'),
      options: Object.keys(CRM_SEG).map((item) => ({ v: item, label: tx(CRM_SEG[item]) })),
      match: (p, v) => p.segment === v
    },
    { key: 'group', label: tx('Group'), all: tx('Any group'), options: crmGroupNames(), match: (p, v) => (p.groups || []).indexOf(v) >= 0 }
  ];
  if (CRM.ledger) {
    var duesOptions = [{ v: 'has', label: tx('Has dues') }, { v: 'late', label: tx('Dues late') }, { v: 'get', label: tx("You'll get") }, { v: 'give', label: tx("You'll give") }];
    list.push({ key: 'dues', label: tx('Dues'), all: tx('Any'), options: duesOptions, match: crmDuesMatch });
  }
  list.push({
    key: 'quiet',
    label: tx('Last contact'),
    all: tx('Any'),
    options: [{ v: '30', label: tx('None in 30 days') }],
    match: (p) => !p.last_at || Date.now() - Date.parse(p.last_at) > 30 * 86400000
  });
  list.push({
    key: 'fu',
    label: tx('Follow-up'),
    all: tx('Any'),
    options: [{ v: 'due', label: tx('Follow-up due') }, { v: 'late', label: tx('Follow-up late') }],
    match: (p, v) => (v === 'late' ? !!p.next_followup_late : !!p.next_followup_at)
  });
  return list;
}
/** the sort choices of the party list */
function crmPartySorts() {
  var by = function (f, rev) {
    return function (a, b) {
      var x = f(a),
        y = f(b);
      return rev ? (y > x ? 1 : y < x ? -1 : 0) : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
    };
  };
  return [
    { key: 'name', label: tx('Name'), cmp: by((p) => partyNameOf(p)) },
    { key: 'last', label: tx('Last activity'), cmp: by((p) => p.last_at || '', true) },
    { key: 'role', label: tx('Role'), cmp: by((p) => crmRoleWord(p)) },
    { key: 'rail', label: tx('On the network'), cmp: by((p) => (crmConnected(p) ? 'a' : 'b')) },
    { key: 'next', label: tx('Next follow-up'), cmp: by((p) => p.next_followup_at || '9999') },
    { key: 'dues', label: tx('Dues'), cmp: by((p) => crmDuesSortKey(p), true) }, // an ordering by a figure the server sent (the one the column shows), not a sum
    { key: 'newest', label: tx('Newest'), cmp: by((p) => p.party_no || '', true) }
  ];
}
/** the alert line: only failing things, each with the button that fixes it (SYSTEM rule 1). "duplicates" waits for its screen (Phase 6). */
function crmNotices() {
  var alertCounts = CRM.alerts || {},
    out = [],
    followupsOverdue = Number(alertCounts.followups_overdue) || 0,
    duesOverdue = Number(alertCounts.dues_overdue) || 0;
  if (followupsOverdue > 0)
    out.push({
      text: crmPlural(followupsOverdue, 'follow-up late', 'follow-ups late') + ' · ' + tx('Open follow-ups'),
      cls: 'warn',
      tid: 'crm-alert-followups',
      onOpen: function () {
        crmGo('#/followups');
      }
    });
  if (CRM.ledger && duesOverdue > 0)
    out.push({
      text: crmPlural(duesOverdue, 'party', 'parties') + ' ' + tx(CB_SAID.overdue) + ' · ' + tx('See dues'),
      cls: 'warn',
      tid: 'crm-alert-dues',
      onOpen: function () {
        location.href = '/accounts.html#dues';
      }
    });
  return out;
}
/* ═══ THE MINI-CARD — what ▸ opens in place, the same height and style on every row (Athi: "that has to be fantastic") ═════════════════
   Three boxes (contact · money · last chits) then the action row the list unit draws. Same pattern for Chits and Follow-ups (crmMiniBox). */
function crmMiniBox(cls, title, rows, tid) {
  return '<section class="mc-box ' + cls + '" data-testid="' + esc(tid) + '"><h5>' + esc(tx(title)) + '</h5>' + rows.join('') + '</section>';
}
/** one row of the party's mini card: an icon, then the html beside it (tid = its test id) */
function crmMiniRow(icon, html, testId) {
  return (
    '<div class="mc-r"' +
    (testId ? ' data-testid="' + esc(testId) + '"' : '') +
    '><span class="ic">' +
    (icon ? crmIcon(icon) : '') +
    '</span><span class="v">' +
    html +
    '</span></div>'
  );
}
/** one label-and-value row of the mini party card (the value is already escaped html) */
function crmMiniKV(label, html, testId) {
  return (
    '<div class="mc-r kv"' +
    (testId ? ' data-testid="' + esc(testId) + '"' : '') +
    '><span class="k">' +
    esc(tx(label)) +
    '</span><span class="v">' +
    html +
    '</span></div>'
  );
}
var CRM_MINI = { chits: {}, q: [], busy: 0 };
/** the last three chits of a party: one timeline read, only when the row is opened, at most four at a time (⇣ Expand all must not stampede the server) */
function crmMiniChits(party) {
  var k = party.party_id;
  if (CRM_MINI.chits[k]) return CRM_MINI.chits[k];
  /** read the party's latest bills, chits, payments and disputes (three at most) for the mini card; a failed read says so and gives null, the queue then moves on */
  var readTimeline = function (resolve) {
    CRM_MINI.busy++;
    api('crmTimeline', { params: { id: k }, query: { limit: 20 } })
      .then(
        function (reply) {
          var all = crmEntriesFrom(reply).filter(function (e) {
            return /^(bill|chit|payment|dispute)$/.test(e.kind);
          });
          resolve(all.slice(0, 3));
        },
        function (failure) {
          toast(cbRefusalSaid(failure, tx('Could not read their latest messages.')));
          resolve(null);
        }
      )
      .then(function () {
        CRM_MINI.busy--;
        var n = CRM_MINI.q.shift();
        if (n) n();
      });
  };
  CRM_MINI.chits[k] = new Promise(function (resolve) {
    if (CRM_MINI.busy < 4) readTimeline(resolve);
    else
      CRM_MINI.q.push(function () {
        readTimeline(resolve);
      });
  });
  return CRM_MINI.chits[k];
}
/** the chit rows shown in the mini card */
function crmMiniChitRows(list, key) {
  var rows = [];
  if (list === null) rows.push('<div class="mc-r sub">' + esc(tx("Couldn't read the chits. Open the record.")) + '</div>');
  else
    (list || []).forEach(function (e, index) {
      rows.push(
        '<div data-cbsid="CRM001-B06" class="mc-c"' +
          (e.chit_id ? ' role="button" tabindex="0" data-crm="minichit" data-id="' + esc(e.chit_id) + '"' : '') +
          ' data-testid="crm-mini-chit-' +
          esc(key) +
          '-' +
          index +
          '"><span class="d">' +
          esc(bkDate(e.at)) +
          '</span><span class="w">' +
          esc(e.line || '') +
          '</span><span class="a mono">' +
          (e.amount_minor != null ? esc(bkMoney(e.amount_minor, e.currency || CRM.currency)) : e.amount_hidden ? esc(tx('hidden')) : '') +
          '</span></div>'
      );
    });
  if (list && !list.length) rows.push('<div class="mc-r sub" data-testid="crm-mini-nochits-' + esc(key) + '">' + esc(tx('No chits yet')) + '</div>');
  return rows;
}
/** the mini card for one party in the list */
function crmMini(party, list) {
  var key = crmKey(party),
    phoneText = party.phone,
    emailText = crmRealEmail(party.email),
    terms = crmTermsCell(party);
  var contact = crmMiniBox(
    'mc-contact',
    'Contact',
    [
      crmMiniRow(
        'phone',
        phoneText ? '<a href="tel:' + esc(String(phoneText).replace(/\s+/g, '')) + '">' + esc(phoneText) + '</a>' : '<span class="sub">' + esc(tx('no phone')) + '</span>',
        'crm-mini-phone-' + key
      ),
      crmMiniRow(
        'mail',
        emailText ? '<a href="mailto:' + esc(emailText) + '">' + esc(emailText) + '</a>' : '<span class="sub">' + esc(tx('no e-mail')) + '</span>',
        'crm-mini-email-' + key
      ),
      crmMiniRow('pin', party.city ? esc(party.city) : '<span class="sub">' + esc(tx('no place')) + '</span>', 'crm-mini-city-' + key)
    ],
    'crm-mini-contact-' + key
  );
  var money = crmMiniBox(
    'mc-money',
    'Money',
    [
      '<div class="mc-big">' + (CRM.ledger && party.balance_minor != null ? crmDueListCell(party) : '<span class="sub">—</span>') + '</div>',
      crmMiniKV('Credit terms', terms, 'crm-mini-terms-' + key),
      crmMiniKV('Oldest due', party.oldest_due ? esc(bkDate(party.oldest_due)) : '<span class="sub">—</span>', 'crm-mini-oldest-' + key)
    ],
    'crm-mini-money-' + key
  );
  var rows = list === undefined ? ['<div class="mc-r sub">' + esc(tx('Reading…')) + '</div>'] : crmMiniChitRows(list, key);
  return (
    '<div class="mc" data-testid="crm-mini-' +
    esc(key) +
    '">' +
    contact +
    money +
    '<section class="mc-box mc-last" data-testid="crm-mini-last-' +
    esc(key) +
    '"><h5>' +
    esc(tx('Last chits')) +
    '</h5><div class="mc-list">' +
    rows.join('') +
    '</div></section></div>'
  );
}
/** the ▸ opens at once; the last three chits fill in when the one read returns (the unit repaints a pending answer in place) */
function crmMiniAsync(p) {
  if (p.kind === 'walk-in' || !p.party_id) return crmMini(p, []);
  return crmMiniChits(p).then(function (list) {
    return crmMini(p, list);
  });
}
/* the actions: every one SHOWN; a login that may not do one sees it greyed WITH the sentence (show-action-enable-by-role). who may is the login's role, the server refuses too. */
function crmWhyNot(party, actionName) {
  var viewer = !crmEdit(),
    walk = party.kind === 'walk-in',
    balanceMinor = Number(party.balance_minor || 0);
  if (actionName === 'call') return party.phone ? '' : tx('No phone number yet');
  if (actionName === 'message')
    return viewer
      ? crmViewWhy()
      : walk
        ? tx('Add them to your parties first')
        : crmConnected(party)
          ? ''
          : tx('Not on the network'); /* one short reason beside a greyed button (ai-eye E-14) */
  if (actionName === 'pay')
    return viewer
      ? crmViewWhy()
      : walk
        ? tx('Add them to your parties first')
        : !CRM.ledger
          ? tx('Switch on the Ledger first')
          : !balanceMinor
            ? tx('Nothing is due')
            : '';
  if (actionName === 'followup') return viewer ? crmViewWhy() : walk ? tx('Add them to your parties first') : '';
  return '';
}
/** Call from the mini card: dial their phone */
function crmMiniCall(p) {
  location.href = 'tel:' + String(p.phone || '').replace(/\s+/g, '');
}
/** Message from the mini card: open the last chit with them, else say there are none */
function crmMiniMessage(p) {
  crmMiniChits(p).then((reply) => {
    var e = (reply || []).filter((x) => x.chit_id)[0];
    if (e && typeof openChitSheet === 'function') openChitSheet(e.chit_id);
    else toast(tx('No messages with them yet.'));
  });
}
/** Pay / Receive from the mini card: the side by who owes whom (a customer unless they only supply), carrying the figure the list already shows */
function crmMiniPay(p) {
  var side = Number(p.balance_minor) > 0 || (p.roles || []).indexOf('supplier') < 0 ? 'customer' : 'supplier';
  payOpen(side, p.party_id, payOpenTotal(side, p) || undefined);
}
/** the action buttons of the mini card */
function crmMiniActions() {
  return [
    { id: 'call', label: tx('Call'), icon: '📞', tid: 'crm-mini-call', why: (p) => crmWhyNot(p, 'call'), run: crmMiniCall },
    { id: 'message', label: tx('Message'), icon: '💬', tid: 'crm-mini-message', why: (p) => crmWhyNot(p, 'message'), run: crmMiniMessage },
    { id: 'pay', label: tx('Pay / Receive'), icon: '₹', tid: 'crm-mini-pay', why: (p) => crmWhyNot(p, 'pay'), run: crmMiniPay },
    { id: 'followup', label: tx('Follow-up'), icon: '⏰', tid: 'crm-mini-followup', why: (p) => crmWhyNot(p, 'followup'), run: (p) => {
        crmFuAddOpen(p.party_id);
      }
    },
    { id: 'open', label: tx('Open record'), icon: '↗', tid: 'crm-open', run: (p) => crmGo('#/party/' + encodeURIComponent(crmKey(p))) }
  ];
}
/** the saved views: one tap sets the list's own filters */
function crmViews() {
  var list = [
    { key: 'all', label: 'All', filt: {} },
    { key: 'customers', label: 'Customers', filt: { role: 'customer' } },
    { key: 'suppliers', label: 'Suppliers', filt: { role: 'supplier' } }
  ];
  if (CRM.ledger)
    list.push(
      { key: 'owe-me', label: 'Owe me', filt: { dues: 'get' }, tip: 'Parties who owe you money' },
      { key: 'i-owe', label: 'I owe', filt: { dues: 'give' }, tip: 'Parties you owe money' }
    );
  list.push({ key: 'quiet', label: 'No contact in 30 days', filt: { quiet: '30' } });
  return { tid: 'crm-view', items: list };
}
/** the filters a link may preset: ?role= (the Home rail's doors) · ?seg= / ?group= (the Groups screen's "See all in Parties", T3-P2-CRM) — the list's own filters, nothing new */
function crmHomePreset() {
  var q = (CRM.route && CRM.route.params) || {},
    f = {};
  if (/^(customer|supplier|both)$/.test(q.role || '')) f.role = q.role;
  if (q.seg && CRM_SEG[q.seg]) f.seg = q.seg;
  if (q.group) f.group = q.group;
  return Object.keys(f).length ? { filt: f } : null;
}
/** every word of a party the list search looks through, as one string */
function crmPartySearchText(party) {
  return [
    party.display_name,
    party.nickname,
    party.legal_name,
    party.party_no,
    party.user_id,
    party.phone,
    party.email,
    (party.tax_ids || []).map((item) => item.value).join(' '),
    (party.groups || []).join(' ')
  ].join(' ');
}
/** the party list's grouping: None · Role · Connection · Segment, each group with its figure */
function crmPartyGroup() {
  /* the group of one party under a mode: its connection, its role or its segment, as [word, key] (null for None) */
  var by = function (party, mode) {
    if (mode === 'conn') {
      var on = crmConnected(party);
      return [on ? tx('On the network') : tx('Not connected'), on ? 'on' : 'off'];
    }
    if (mode === 'role') {
      var roleKey = crmRoleKey(party);
      return [tx(CRM_ROLE_WORD[roleKey]), roleKey];
    }
    if (mode === 'seg') return party.segment ? [tx(CRM_SEG[party.segment] || party.segment), party.segment] : [tx('No segment'), 'none'];
    return null;
  };
  return {
    options: [['none', 'None'], ['role', 'Role'], ['conn', 'Connection'], ['seg', 'Segment']],
    default: 'none',
    tid: 'crm-parties',
    as: 'select',
    tips: { conn: CRM_CONN_TIP },
    fig: (rows) => crmGroupFig(rows),
    by: by
  };
}
/** show the CRM home: the party list with its bar and filters */
function crmHome(frame) {
  crmBar('<strong>' + esc(crmAppName()) + '</strong>', crmAddBtn(), true);
  var node = document.getElementById('screen');
  node.className = 'screen flush';
  node.innerHTML = '<div id="crm_list" data-testid="crm-list"></div>';
  if (CRM.api && CRM.api.destroy) {
    try {
      CRM.api.destroy();
    } catch (_) { cbQuiet('crmHome.destroy', _); }
  }
  CRM.api = CBList.mount(document.getElementById('crm_list'), {
    key: 'crm-parties',
    t: tx,
    rows: () => CRM.rows,
    id: (p) => p.party_id,
    rowTid: (p) => 'crm-row-' + crmKey(p),
    columns: crmPartyCols,
    defaultCols: CRM.ledger ? ['party', 'role', 'rail', 'dues', 'last', 'next'] : ['party', 'role', 'rail', 'last', 'next'],
    cardMax: 4,
    fill: false,
    views: crmViews(),
    head: () => ({ title: tx('Parties'), reserve: true, notices: CRM.state === 'ready' ? crmNotices() : [] }),
    state: () => CRM.state,
    error: () => crmErrWords(CRM.err, 'your parties'),
    onRetry: () => crmLoad(),
    empty: { title: tx('No parties yet'), sub: tx('Customers appear when you invoice them; suppliers when you add them. Use + Add party.') },
    search: crmPartySearchText,
    searchHint: tx('Name, ID, phone, e-mail'),
    filters: crmFilters(),
    sorts: crmPartySorts(),
    preset: crmHomePreset(),
    group: crmPartyGroup(),
    onOpen: (p) => crmGo('#/party/' + encodeURIComponent(crmKey(p))),
    next: crmMiniAsync,
    nextPending: (p) => crmMini(p),
    actions: crmMiniActions()
  });
  if (frame) return; /* the frame only: the rows are asked for once the shop is known */
  crmLoad(!!CRM.loaded); /* loaded before: a quiet refresh, else the loud first read */
}

/* ═══ 2 · FOLLOW-UPS — the Task table, grouped Late · Today · This week · Later ══════════════════════════════════ */
var CRM_BUCKET = { late: 'Late', today: 'Today', week: 'This week', later: 'Later' };
function crmFuDue(f) {
  if (f.late) return '<span class="late red">⚠ ' + esc(tx('Late')) + ' · ' + esc(bkDate(f.due_at)) + '</span>';
  return esc(crmWhen(f.due_at));
}
function crmFuSrc(f) {
  return { manual: tx('Manual'), dues: tx('Dues'), interaction: tx('From a call') }[f.source] || '';
}
/** the "what" cell of one follow-up row */
function crmFuWhat(followUp) {
  var acts = followUp.party_removed
    ? '<span class="sub">' +
      esc(tx('No longer your party')) +
      '</span> <button data-cbsid="CMP011" type="button" class="crm-mini" data-crm="fudel" data-id="' +
      esc(followUp.followup_id) +
      '" data-testid="crm-fu-del-' +
      esc(followUp.followup_id) +
      '">' +
      esc(tx('Delete')) +
      '</button>'
    : crmEdit()
      ? ui.action('done', {
          mount: 'CRM003-U104',
          object: 'follow-up',
          surface: 'list',
          size: 'compact',
          testid: 'crm-fu-done-' + followUp.followup_id,
          data: { crm: 'fudone', id: followUp.followup_id }
        })
      : '';
  return (
    '<span class="fu1"><span class="fut' +
    (followUp.party_removed ? ' sub' : '') +
    '">' +
    esc(followUp.what) +
    '</span>' +
    (acts ? '<span class="fua">' + acts + '</span>' : '') +
    '</span>'
  );
}
/** the follow-up's mini-card: what · when · party, then Done · Snooze · Open party (each shown; a login that may not sees it greyed with the sentence) */
function crmFuMini(followUp) {
  var key = esc(followUp.followup_id),
    assigneeWords = followUp.assignee_left ? tx('Unassigned') : followUp.assignee_name || tx('Unassigned'),
    party = CRM.byKey[followUp.party_id] || CRM.byKey[followUp.party_no] || null;
  var late = followUp.late ? '<span class="late red">⚠ ' + esc(tx('Late')) + ' · ' + esc(bkDate(followUp.due_at)) + '</span>' : esc(crmWhen(followUp.due_at));
  return (
    '<div class="mc" data-testid="crm-fu-mini-' +
    key +
    '">' +
    crmMiniBox(
      'mc-what',
      'What',
      [crmMiniRow('note', '<span style="white-space:normal">' + esc(followUp.what) + '</span>'), crmMiniKV('From', esc(crmFuSrc(followUp) || '—'))],
      'crm-fu-mini-what-' + key
    ) +
    crmMiniBox(
      'mc-when',
      'When',
      [
        crmMiniKV('Due', late),
        crmMiniKV('Who', followUp.assignee_left ? '<span class="late red">' + esc(assigneeWords) + '</span>' : esc(assigneeWords)),
        crmMiniKV('Added', followUp.created_at ? esc(bkDate(followUp.created_at)) : '—')
      ],
      'crm-fu-mini-when-' + key
    ) +
    crmMiniBox(
      'mc-party',
      'Party',
      [
        crmMiniRow('link', '<b>' + esc(followUp.party_name || '—') + '</b> <span class="mono sub">' + esc(followUp.party_no || '') + '</span>'),
        crmMiniRow(
          'phone',
          party && party.phone
            ? '<a href="tel:' + esc(String(party.phone).replace(/\s+/g, '')) + '">' + esc(party.phone) + '</a>'
            : '<span class="sub">' + esc(tx('no phone')) + '</span>'
        ),
        crmMiniKV('Dues', party ? crmDueCell(party) : '<span class="sub">—</span>')
      ],
      'crm-fu-mini-party-' + key
    ) +
    '</div>'
  );
}
function crmFuWhyNot(f) {
  return !crmEdit() ? crmViewWhy() : f.party_removed ? tx('No longer your party') : '';
}
/** the action buttons of a follow-up row */
function crmFuActions() {
  return [
    {
      id: 'done',
      label: tx('Done'),
      icon: '✓',
      tid: 'crm-fu-mini-done',
      why: function (f) {
        return crmEdit() ? '' : crmViewWhy();
      },
      run: function (f) {
        crmFuAct(f.followup_id, { done: true });
      }
    },
    /* a snooze is a WORD the server turns into the shop's day (api crm-followups AFTER) — never an instant from this phone's clock (W2-CRM) */
    {
      id: 'snooze1',
      label: tx('Snooze') + ' · ' + tx('Tomorrow'),
      icon: '⏰',
      tid: 'crm-fu-snooze-tomorrow',
      why: crmFuWhyNot,
      run: function (f) {
        crmFuAct(f.followup_id, { after: 'tomorrow' });
      }
    },
    {
      id: 'snooze7',
      label: tx('Snooze') + ' · ' + tx('Next week'),
      icon: '⏰',
      tid: 'crm-fu-snooze-week',
      why: crmFuWhyNot,
      run: function (f) {
        crmFuAct(f.followup_id, { after: 'week' });
      }
    },
    {
      id: 'party',
      label: tx('Open party'),
      icon: '↗',
      tid: 'crm-fu-open-party',
      why: function (f) {
        return f.party_removed ? tx('No longer your party') : '';
      },
      run: function (f) {
        crmGo('#/party/' + encodeURIComponent(f.party_no || f.party_id));
      }
    }
  ];
}
/** the follow-ups' bulk actions for the verdict as it stands now; rebuilt only when the verdict changes (CBAssign.bulk mounts the picker) */
var crmFuBulkMemo = { said: null, list: [] };
function crmFuBulk() {
  var said = crmSeesUnassigned();
  if (crmFuBulkMemo.said !== said) crmFuBulkMemo = { said: said, list: window.CBAssign ? CBAssign.bulk(crmAssignOpts()) : [] };
  return crmFuBulkMemo.list;
}
/** the follow-ups page's read: the follow-ups of the chosen scope into CRM.fu; a refusal is kept in CRM.fuErr and said with its code */
async function crmFuLoad() {
  var generation = ++CRM.loadGen;
  CRM.fuState = 'loading';
  crmFuRefresh();
  try {
    var scope = CRM.fuScope || (crmOwner() ? 'all' : 'mine');
    var answer = await crmFuRead({ scope: scope, done: CRM.fuDone ? '1' : '0' }); /* every page, to the server's total */
    CRM.fu = (answer.followups || []).map(crmFuFrom);
    CRM.coAssists = answer.co_assists || CRM.coAssists;
    CRM.fuState = 'ready';
    CRM.fuErr = null;
  } catch (e) {
    CRM.fuState = e && e.status === 503 ? 'notyet' : 'error';
    CRM.fuErr = e;
    cbRefusalSaid(e, crmErrWords(e, 'follow-ups').title); /* the list's error title: the api's code rides on it */
  }
  crmBarAction();
  crmFuRefresh();
}
function crmFuRefresh() {
  var a = CRM.fuApi;
  if (a && a.el && document.body.contains(a.el)) {
    a.refresh();
  }
}
/** a list whose filters or search are answered by the SERVER: the page reads what the person chose from the events the unit's own controls raise
 *  (a filter select, its ×, Clear, the search box — nothing of the unit's internals) and asks again when it changed. onChange({ filt:{key:value}, q }) */
function crmWatch(el, onChange) {
  var currentView = { filt: {}, q: '' },
    last = JSON.stringify(currentView),
    timerId = null;
  var fire = function (ms) {
    clearTimeout(timerId);
    timerId = setTimeout(function () {
      var now = JSON.stringify(currentView);
      if (now !== last) {
        last = now;
        onChange(JSON.parse(now));
      }
    }, ms);
  };
  el.addEventListener('change', function (ev) {
    var k = ev.target.getAttribute && ev.target.getAttribute('data-filt');
    if (k) {
      if (ev.target.value) currentView.filt[k] = ev.target.value;
      else delete currentView.filt[k];
      fire(20);
    }
  });
  el.addEventListener('click', function (ev) {
    var node = ev.target.closest && ev.target.closest('[data-unfilt],[data-cbl-clearf],[data-cbl-clear]');
    if (!node) return;
    if (node.hasAttribute('data-unfilt')) delete currentView.filt[node.getAttribute('data-unfilt')];
    else {
      currentView.filt = {};
      if (node.hasAttribute('data-cbl-clear')) currentView.q = '';
    }
    fire(20);
  });
  el.addEventListener('input', function (ev) {
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-cbl-q')) {
      currentView.q = String(ev.target.value || '').trim();
      fire(300);
    }
  });
}
/** the follow-ups list's sort choices: Due · Party · Created, each a natural-order compare of the one field */
function crmFuSorts() {
  var by = function (f) { return function (a, b) { return String(f(a)).localeCompare(String(f(b)), undefined, { numeric: true, sensitivity: 'base' }); }; };
  return [
    { key: 'due', label: tx('Due'), cmp: by(function (f) { return f.due_at || ''; }) },
    { key: 'party', label: tx('Party'), cmp: by(function (f) { return f.party_name || ''; }) },
    { key: 'created', label: tx('Created'), cmp: by(function (f) { return f.created_at || ''; }) }
  ];
}
/** the Follow-ups list columns: due, what, party, held by, source, created */
/** the Held-by cell of a follow-up: the assign chip when the assign unit is loaded, else the assignee's name */
function crmFuHeldCell(f) {
  return window.CBAssign ? CBAssign.chip(Object.assign({}, f, { holders: crmFuHolders(f) }), crmAssignOpts()) : esc(f.assignee_name || '—');
}
/** the Party cell of a follow-up: the party's name and number */
function crmFuPartyCell(f) {
  return '<span class="nm">' + esc(f.party_name) + '</span> <span class="pno mono" style="font-size:12px;color:var(--muted)">' + esc(f.party_no || '') + '</span>';
}
/** the Follow-ups list columns about people and time of filing: party, held by, source, created */
function crmFuPeopleColumns() {
  return [
    { key: 'party', label: 'Party', prio: 3, w: 240, sort: 'party', html: true, cell: crmFuPartyCell, value: (f) => f.party_name },
    {
      key: 'who',
      label: 'Held by',
      prio: 4,
      w: 170,
      html: true,
      cell: crmFuHeldCell,
      value: (f) => (crmFuHolders(f).length ? crmFuHolders(f)[0].name : tx('Unassigned'))
    },
    { key: 'source', label: 'Source', prio: 5, w: 140, cell: (f) => ({ manual: tx('Manual'), dues: tx('Dues'), interaction: tx('From a call') })[f.source] || '—' },
    { key: 'created', label: 'Created', prio: 6, w: 140, sort: 'created', cell: (f) => (f.created_at ? bkDate(f.created_at) : '—'), value: (f) => f.created_at || '' }
  ];
}
/** the Follow-ups list columns: due and what, then party, held by, source, created */
function crmFuColumns() {
  return crmFuWhenColumns().concat(crmFuPeopleColumns());
}
/** the Follow-ups list columns: due and what */
function crmFuWhenColumns() {
  return [
    {
      key: 'due',
      label: 'Due',
      prio: 1,
      w: 170,
      sort: 'due',
      html: true,
      cell: crmFuDue,
      value: function (f) {
        return f.due_at;
      }
    },
    {
      key: 'what',
      label: 'What',
      prio: 2,
      w: 420,
      html: true,
      cell: crmFuWhat,
      value: function (f) {
        return f.what;
      }
    }
  ];
}
/** the Follow-ups filters: Show (Mine or Everyone), State (open or done) and Source */
function crmFuFilters(defaultScope) {
  return [
    {
      key: 'scope',
      label: tx('Show'),
      all: tx(defaultScope === 'all' ? 'Everyone' : 'Mine'),
      options: crmScopeOptions(defaultScope),
      match: function () {
        return true;
      }
    },
    {
      key: 'done',
      label: tx('State'),
      all: tx('Open'),
      options: [{ v: '1', label: tx('Done') }],
      match: function () {
        return true;
      }
    },
    {
      key: 'source',
      label: tx('Source'),
      all: tx('Any source'),
      options: [
        { v: 'manual', label: tx('Manual') },
        { v: 'dues', label: tx('Dues') },
        { v: 'interaction', label: tx('From a call') }
      ],
      match: function (f, v) {
        return f.source === v;
      }
    }
  ];
}
/** the follow-ups list's head: its title, and "Nothing due today" when there are follow-ups but none late or due today */
function crmFuHead() {
  var open = CRM.fu.filter((item) => item.bucket === 'late' || item.bucket === 'today').length;
  return {
    title: tx('Follow-ups'),
    chips: CRM.fuState === 'ready' && !CRM.fuDone && CRM.fu.length && !open ? [{ text: tx('Nothing due today'), tid: 'crm-fu-nothing-today' }] : []
  };
}
/** the follow-ups list's empty card: "start after an update" when the server has none yet, else the add-one hint */
function crmFuEmpty() {
  return CRM.fuState === 'notyet'
    ? { title: tx('Calls and follow-ups start after an update.'), sub: tx('Nothing is lost.') }
    : { title: tx('No follow-ups.'), sub: tx('Add one from a party, or when you log a call.') };
}
/** the group a follow-up sits in: its bucket (Late · Today · This week · Later) as [word, key] */
function crmFuBucket(f) {
  var b = f.bucket || 'later';
  return [tx(CRM_BUCKET[b] || b), b];
}
/** open the party a follow-up is about (not when that party was removed) */
function crmFuOpen(f) {
  if (!f.party_removed) crmGo('#/party/' + encodeURIComponent(f.party_no || f.party_id));
}
/** show the follow-ups screen */
function crmFollowups(frame) {
  crmBar('<a href="#/parties" data-testid="crm-back">‹ ' + esc(tx('Parties')) + '</a>', crmAddFuBtn(), true);
  var node = document.getElementById('screen');
  node.className = 'screen flush';
  var defaultScope = crmOwner() ? 'all' : 'mine';
  node.innerHTML = (window.CBAssign ? CBAssign.slotHTML() : '') + '<div id="crm_fu" data-testid="crm-fu-list"></div>';
  if (CRM.fuApi && CRM.fuApi.destroy) {
    try {
      CRM.fuApi.destroy();
    } catch (_) { cbQuiet('crmFollowups.destroy', _); }
  }
  var el = document.getElementById('crm_fu');
  CRM.fuApi = CBList.mount(el, {
    key: 'crm-followups',
    t: tx,
    rows: () => (CRM.fuState === 'ready' ? CRM.fu : []),
    id: (f) => f.followup_id,
    rowTid: (f) => 'crm-fu-' + f.followup_id,
    columns: crmFuColumns(),
    defaultCols: ['due', 'what', 'party', 'who'],
    cardMax: 3,
    fill: false,
    head: crmFuHead,
    state: () => (CRM.fuState === 'loading' ? 'loading' : CRM.fuState === 'error' ? 'error' : null),
    error: () => crmErrWords(CRM.fuErr, 'follow-ups'),
    onRetry: () => crmFuLoad(),
    empty: crmFuEmpty,
    search: (f) => [f.what, f.party_name, f.party_no, f.assignee_name].join(' '),
    searchHint: tx('Search follow-ups'),
    /* Mine / Everyone and Open / Done are the server's two questions (?scope= · ?done=): they sit in the unit's Filters like any other, and the page asks again when they change */
    filters: crmFuFilters(defaultScope),
    sorts: crmFuSorts(),
    group: { default: 'on', tid: 'crm-fu', order: ['late', 'today', 'week', 'later'], by: crmFuBucket },
    onOpen: crmFuOpen,
    next: crmFuMini,
    nextPending: crmFuMini,
    actions: crmFuActions(),
    /* ASSIGN-W3 L6: Assign to… · Hand over · Back to pool, on the server's verdict (CRM.may.assign). Getters, not values: the verdict (CRM.may) lands with the first read, AFTER this mount, so the list asks at every draw (ASSIGN-W3-CRM-TICKS) */
    get bulk() {
      return crmFuBulk();
    },
    get bulkAlways() {
      return crmSeesUnassigned();
    }
  });
  crmWatch(el, function (c) {
    CRM.fuScope = c.filt.scope || defaultScope;
    CRM.fuDone = c.filt.done === '1';
    crmFuLoad();
  });
  if (!frame) crmFuLoad();
}
/** send one follow-up change then run the done callback */
async function crmFuAct(id, body, done) {
  try {
    await api('crmFollowSet', { params: { id: id }, body: body });
    if (done) done();
    toast(tx('Saved'));
    CRM.fu = CRM.fu.filter(function (item) {
      return item.followup_id !== id || !body.done;
    });
    crmFuLoad();
    crmLoad(true);
  } catch (e) {
    toast(cbRefusalSaid(e, e && e.status === 503 ? tx('Calls and follow-ups start after an update. Nothing is lost.') : tx("Couldn't save that. Try again.")));
  }
}

/* ═══ 3 · ADD PARTY — the one sheet is cap-crm-add.js (CBPartyAdd); this page gives it its list, its chips and what happens after ═══════════════════════════════ */
/** crm.html's Add party: the one add sheet over this page's own parties; after the add the list loads again and the new record opens */
function crmAddOpen(query) {
  CBPartyAdd.open({
    q: query || '',
    rows: function () {
      return CRM.rows;
    },
    normalize: crmNormalize,
    icon: crmIcon,
    chips: function (item) {
      return crmRoleChips(item) + ' ' + crmRailChip(item);
    },
    onOpen: function (item) {
      return crmGo('#/party/' + encodeURIComponent(crmKey(item)));
    },
    onAdded: async function (result) {
      await crmLoad(true);
      var p = result.id && CRM.byKey[result.id];
      crmGo(p ? '#/party/' + encodeURIComponent(crmKey(p)) : '#/parties');
    }
  });
}

/* ═══ 4 · ADD FOLLOW-UP — party picker · what · when (presets write into the date) · who ═════════════════════════ */
var FUADD = { party: null, asked: false, leadsAsked: false };
/** the Add follow-up sheet's form: party, what, when with its presets, who, and the message line */
function crmFuAddBody(party, prefill) {
  return (
    '<label>' +
    esc(tx('Party')) +
    '<input data-cbsid="CRM001-I02" class="inp" id="crm_fu_pq" data-testid="crm-fu-pq" placeholder="' +
    esc(tx('Name or party no')) +
    '" autocomplete="off" value="' +
    esc(party ? partyNameOf(party) : '') +
    '"></label>' +
    '<div id="crm_fu_pres" style="display:flex;flex-direction:column;gap:6px"></div>' +
    '<label>' +
    esc(tx('What')) +
    '<input data-cbsid="CRM001-I03" class="inp" id="crm_fu_what" data-testid="crm-fu-what" placeholder="' +
    esc(tx('Call back about…')) +
    '" value="' +
    esc((prefill && prefill.what) || '') +
    '"></label>' +
    '<label>' +
    esc(tx('When')) +
    '<input data-cbsid="CRM001-I04" class="inp" id="crm_fu_due" data-testid="crm-fu-due" type="date"></label>' +
    '<div class="supacts">' +
    [
      ['today', 'Today'],
      ['tomorrow', 'Tomorrow'],
      ['week', 'Next week']
    ]
      .map(function (x) {
        return (
          '<button data-cbsid="CRM001-B12" type="button" class="crm-mini" data-crm="fupreset" data-v="' +
          x[0] +
          '" data-testid="crm-fu-preset-' +
          x[0] +
          '">' +
          esc(tx(x[1])) +
          '</button>'
        );
      })
      .join('') +
    '</div>' +
    '<label>' +
    esc(tx('Who')) +
    '<select data-cbsid="CRM001-S01" class="inp" id="crm_fu_who" data-testid="crm-fu-who"><option value="">' +
    esc(tx('Me')) +
    '</option>' +
    (CRM.coAssists || [])
      .map(function (item) {
        return '<option value="' + esc(item.user_id) + '">' + esc(item.name) + '</option>';
      })
      .join('') +
    '</select></label>' +
    '<div id="crm_fu_msg" class="hint" role="status"></div>'
  );
}
/** open the add-follow-up form, optionally for a party and with prefilled values */
function crmFuAddOpen(partyKey, then, prefill) {
  var party = partyKey && CRM.byKey[partyKey];
  FUADD.party = party || null;
  FUADD.asked = false;
  FUADD.leadsAsked = false;
  FUADD.then = then || null;
  FUADD.source = (prefill && prefill.source) || 'manual';
  ui.dialog({
    mount: 'CRM001-U202',
    pop: 'POP097',
    title: 'Add follow-up',
    testid: 'crm-fu-sheet',
    body: crmFuAddBody(party, prefill),
    actions: [
      { name: 'cancel', options: { mount: 'CRM001-U202' } },
      { name: 'save', options: { mount: 'CRM001-U202', key: 'save', effect: 'preference', testid: 'crm-fu-save', data: { crm: 'fusave' } } }
    ]
  });
  crmFuWhoFill();
  var node = document.getElementById('crm_fu_pq');
  if (node) {
    node.addEventListener('input', function () {
      FUADD.party = null;
      crmFuPicker(node.value);
    });
    if (!party) node.focus();
    else document.getElementById('crm_fu_what').focus();
  }
}
/** CRM-new-1: who a follow-up may be for = the Parties list AND the leads (a lead is a party at its stage; the Leads read keeps them beside CRM.rows, cap-crm-leads.js) — both reads, no second list */
function crmFuCandidates() {
  var leads = typeof LEADS !== 'undefined' && LEADS.rows ? LEADS.rows : [], seen = {};
  return CRM.rows.concat(leads).filter(function (item) { return !seen[item.party_id] && (seen[item.party_id] = true); });
}
/** fill the party picker of the add-follow-up form from the typed text */
function crmFuPicker(query) {
  var box = document.getElementById('crm_fu_pres');
  if (!box) return;
  query = String(query || '')
    .trim()
    .toLowerCase();
  if (!query) {
    box.innerHTML = '';
    return;
  }
  if (!CRM.loaded || (typeof LEADS !== 'undefined' && !LEADS.loaded && !FUADD.leadsAsked)) {
    crmFuPickerLoad(box);
    return;
  }
  var list = crmFuCandidates()
    .filter(function (item) {
      return [item.display_name, item.nickname, item.party_no].join(' ').toLowerCase().indexOf(query) >= 0 && item.kind !== 'walk-in';
    })
    .slice(0, 5);
  box.innerHTML = list.map(crmFuPickRow).join('') || '<span class="hint">' + esc(tx('Nobody matches.')) + '</span>';
}
/** one person in the follow-up picker: a press that picks them */
function crmFuPickRow(item) {
  return (
    '<button data-cbsid="CRM001-B13" type="button" class="result" style="text-align:left;background:var(--surface)" data-crm="fupick" data-k="' +
    esc(item.party_id) +
    '" data-testid="crm-fu-pick-' +
    esc(crmKey(item)) +
    '"><span><b>' +
    esc(partyNameOf(item)) +
    '</b> <span class="pno mono">' +
    esc(item.party_no || '') +
    '</span></span></button>'
  );
}
/**
 * R81: the picker searches the Parties list, which only the Parties page used to load - opened straight at #/followups (a bookmark, a reload)
 * it answered "Nobody matches." with nothing fetched. It now loads the list through crmLoad (the ONE loader Parties uses), once per open sheet, says
 * so while it waits, repaints with what the person typed, and says in words if the list could not be read.
 */
function crmFuPickerLoad(box) {
  var words = FUADD.asked && CRM.state === 'error' ? tx('Could not read your parties. Close this and try again.') : tx('Loading your parties…');
  box.innerHTML = '<span class="hint" role="status">' + esc(words) + '</span>';
  if (FUADD.asked) return;
  FUADD.asked = true;
  Promise.all([CRM.loaded ? null : crmLoad(true), typeof crmLeadsEnsure === 'function' ? crmLeadsEnsure() : null]).then(function () {
    FUADD.leadsAsked = true;
    var again = document.getElementById('crm_fu_pq');
    if (again) crmFuPicker(again.value);
  });
}
/** save the new follow-up from the form fields */
async function crmFuSave() {
  var node = function (id) {
      return String((document.getElementById(id) || {}).value || '').trim();
    },
    msg = document.getElementById('crm_fu_msg');
  if (!FUADD.party) {
    msg.textContent = tx('Pick a party first.');
    return;
  }
  if (!node('crm_fu_what')) {
    msg.textContent = tx('Say what to do.');
    return;
  }
  if (!node('crm_fu_due')) {
    msg.textContent = tx('Pick a day.');
    return;
  }
  var body = {
    party_id: FUADD.party.party_id,
    what: node('crm_fu_what'),
    due_at: node('crm_fu_due'),
    source: FUADD.source || 'manual'
  }; /* a bare date: the server lands it on the SHOP's day (W2-CRM) */
  if (node('crm_fu_who')) body.assignee_user_id = node('crm_fu_who');
  try {
    await api('crmFollowAdd', { body: body });
    var then = FUADD.then;
    closeModal();
    toast(tx('Follow-up added'));
    crmLoad(true);
    if (CRM.route && CRM.route.view === 'followups') crmFuLoad();
    if (then) then();
  } catch (e) {
    msg.textContent = cbRefusalSaid(e, e && e.status === 503 ? tx('Calls and follow-ups start after an update. Nothing is lost.') : tx("Couldn't save that. Try again.")); /* keeps the api's code on the line */
  }
}

/* ═══ ONE click door for every control this file draws outside a CBList cell (data-crm="…") ═════════════════════ */
/* the table of this file's own clicks (data-crm="…" → what happens); a row's args: the control, its data-id, its data-v, the event */
var CRM_CLICK = {
  add: function () {
    return crmGo('#/parties/add');
  },
  fuadd: function () {
    return crmFuAddOpen(null);
  },
  fudone: function (control, id, value, event) {
    event.stopPropagation();
    return crmFuAct(id, { done: true });
  },
  fusnooze: function (control, id, value, event) {
    event.stopPropagation();
    return crmFuAct(id, { after: control.getAttribute('data-when') === 'week' ? 'week' : 'tomorrow' });
  },
  /** the trash on a follow-up: delete it, say so, load the list again */
  fudel: function (control, id, value, event) {
    event.stopPropagation();
    return api('crmFollowDel', { params: { id: id } }).then(
      function () {
        toast(tx('Deleted'));
        crmFuLoad();
      },
      function (e) {
        toast(cbRefusalSaid(e, tx("Couldn't delete that. Try again.")));
      }
    );
  },
  fupreset: function (control, id, value) {
    document.getElementById('crm_fu_due').value = crmDayPlus(crmShopDay(), value === 'tomorrow' ? 1 : value === 'week' ? 7 : 0);
  } /* from the SHOP's day, not the phone's */,
  fupick: function (control) {
    FUADD.party = CRM.byKey[control.getAttribute('data-k')];
    document.getElementById('crm_fu_pq').value = partyNameOf(FUADD.party);
    document.getElementById('crm_fu_pres').innerHTML = '';
  },
  fusave: function () {
    return crmFuSave();
  },
  minichit: function (control, id, value, event) {
    event.stopPropagation();
    if (typeof openChitSheet === 'function') openChitSheet(id);
  }
};
document.addEventListener('click', function (clickEvent) {
  var node = clickEvent.target.closest && clickEvent.target.closest('[data-crm]');
  if (!node) return;
  var actionName = node.getAttribute('data-crm'),
    id = node.getAttribute('data-id'),
    valueWord = node.getAttribute('data-v');
  if (CRM_CLICK[actionName]) return CRM_CLICK[actionName](node, id, valueWord, clickEvent);
  if (typeof crmLeadClick === 'function' && crmLeadClick(actionName, node)) return;
  if (typeof crmCallClick === 'function' && crmCallClick(actionName, node)) return;
  if (typeof crmGroupsClick === 'function' && crmGroupsClick(actionName, node)) return;
  if (typeof crmMarketingClick === 'function' && crmMarketingClick(actionName, node)) return;
  if (typeof crmRecordClick === 'function') return crmRecordClick(actionName, node, clickEvent);
});
