/* accounts-shell.js — the small shared floor under every page that shows the Ledger (app.html, accounts.html, and the
 * Ledger tile on index.html). Loaded by app.html right after core.js and BEFORE its inline script; by accounts.html
 * before cap-books.js. Nothing here was written for CB Accounts alone: each piece was already in app.html and is MOVED
 * here, so that the app and the CB Accounts page run ONE implementation, not two copies (2026-10-01, docs/design/
 * cb-accounts/CLOUD-TASK.md).
 *
 * ⚠️ CUSTOMER-DELINK (21 Nov 2026): the string door (tx · txf · txn · cbLang · CBSTR), friendlyErr, toast and CBConfirm MOVED to app/cb-words.js — the neutral floor
 * the customer pages load. This file is back-office only (endpoint maps, CB_HOMES, the Ledger switch); every page that loads it loads cb-words.js first.
 *
 * ⚠️ Declares only `var` / function names the app does not declare with let/const (EP, CFG, SESSION, UI are the host
 * page's own). ⚠️ NEVER the banned words on a screen — it is the Ledger / CB Accounts.
 * OWNS      the shared floor: tx · txf · txn · cbLang · CBSTR (strings) · friendlyErr · toast · toastHost · CBConfirm (the question box) · CBAction · CBUnsaved · CBLedger · CB_HOMES · the CB_*_EP endpoint maps · billUseChoiceHTML
 * CALLED BY every page with <script src="/app/accounts-shell.js">: public/accounts.html · app.html · authority-forms.html · catalogue.html · crm.html · employees.html · finance.html · know-your-business.html · network.html ·
 *           operations.html · settings.html · shop.html · store.html · tasks.html · ui-standard.html · index.html (repo root)
 * FLOW      loaded right after core.js → tx / friendlyErr / toast → CBAction → CBUnsaved → CBLedger → the page's own script
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/small-app-shell-page-frame-cblist-list-controls
 */
'use strict';

/* ── IX0 (2026-10-13): THE SMALL APP THAT IS HOME FOR A WORKSHOP SCREEN KEY. A utility page never sends a customer into app.html
   (H34, "Utility apps, not app.html"); `navTo(key)` on CB Accounts · CB CRM · CB Finance resolves through this ONE map, the way
   standards.html's own `HOME` does. A key with no small-app home yet opens nothing and says so — never a door into the workshop.
   The gaps and the round that builds each: docs/design/INDEX-NOT-APP.md (e2e/index-not-app.cjs keeps the list shrinking). ── */
var CB_HOMES = {
  counter: '/till.html' /* the counter IS the till (the Day book's "close the day on the counter") */,
  task: '/tasks.html',
  order: '/tasks.html' /* CB Tasks & Orders */,
  customers: '/crm.html#/parties?role=customer',
  suppliers: '/crm.html#/parties?role=supplier',
  ledger: '/accounts.html',
  catalogue: '/catalogue.html' /* the 0% lines that wait for their kind (the to-do row zero_kind_unanswered): the catalogue's rates, where the owner answers */,
  network: '/network.html',
  coassists: '/employees.html',
  profile: '/settings.html#/shop' /* the avatar's own choice for Profile: Settings › Your business (avatar.js, UX-96) */,
  shop: '/settings.html#/shop',
  country: '/settings.html#/country',
  account: '/settings.html#/account' /* Settings › Account: where a provider's redirect lands the person (app.html landedGo, N3) and the code is spent */,
  settings: '/settings.html' /* CB Settings (SET1): Your shop · Country setup */,
  integrations: '/settings.html#/connectors',
  counters: '/settings.html#/counters',
  policy: '/settings.html#/policy',
  plan: '/settings.html#/plan' /* CB Settings (T3-SETTINGS) */,
  disputes: '/tasks.html?view=disputes&chit=' /* + the chit id: Tasks › Disputes with that chit's sheet open (RAIL-86) */,
  chit: '/crm.html#/chit/' /* + the chit id: the chit PAGE in CB CRM (CRM2) — chitPageHref(id) below */
};
/* the sheet's "Open page" (chit-sheet.js `page` → openChitPage on each ledger page): the chit page in CB CRM, never the workshop */
function chitPageHref(id) {
  return CB_HOMES.chit + encodeURIComponent(id);
}
/* the sheet's Dispute button on a page with no dispute form of its own: Tasks › Disputes on that chit (chit-sheet.js act 'dispute') */
function disputePageHref(id) {
  return CB_HOMES.disputes + encodeURIComponent(id);
}
/* ── the Ledger's boot endpoints ── */
var CB_BOOKS_EP = {
  booksHealth: { m: 'GET', p: '/api/books/health', ok: 'y' }, // 404 = the Ledger is off for this shop → the door stays hidden
  /* ⭐ T3-P1-MONEY: read by BOTH the workshop's Tax band (cap-admin.js misTaxExport) and CB Finance › Returns (cap-finance-returns.js) — one name, one place */
  taxGstr: { m: 'GET', p: '/api/tax/gstr', ok: '✓' }, // ?month=YYYY-MM&form=gstr1|gstr3b → the offline-tool JSON (tax-lines gstr1 · gstr3b), downloaded by helpers.js gstrDownload
  booksStatus: { m: 'GET', p: '/api/books/status', ok: 'y' }, // owner: { migrated, enabled, walkin_grain } — answers while off
  booksEnable: { m: 'POST', p: '/api/books/enable', ok: 'y' }, // owner: the switch (Settings › Your business › Ledger)
  booksBackfill: { m: 'POST', p: '/api/books/backfill', ok: 'y' }, // owner: { start_date } moves the books' start earlier (W-05)
  booksBackfillStatus: { m: 'GET', p: '/api/books/backfill', ok: 'y' }, // owner: { enabled, start_day, before_start, words }
  bankAccounts: { m: 'GET', p: '/api/governance/bank-accounts' }, bankAccountAdd: { m: 'POST', p: '/api/governance/bank-accounts', ok: 'y' }, bankAccountChange: { m: 'PATCH', p: '/api/governance/bank-accounts/:ref', ok: 'y' },
  bankAccountRetire: { m: 'POST', p: '/api/governance/bank-accounts/:ref/retire', ok: 'y' }, bankAccountBringBack: { m: 'POST', p: '/api/governance/bank-accounts/:ref/bring-back', ok: 'y' }, bankAccountDelete: { m: 'DELETE', p: '/api/governance/bank-accounts/:ref', ok: 'y' }, // Bank settings (cap-bank-settings.js)
  booksSetting: { m: 'POST', p: '/api/books/setting', ok: 'y' }, // owner: { enabled:false } switches it off; nothing deleted
  booksDues: { m: 'GET', p: '/api/books/dues', ok: 'y' }, // every party's balance + oldest due in one read (the row chips)
  booksStatement: { m: 'GET', p: '/api/books/party/:id/statement', ok: 'y' },
  booksPartyBills: { m: 'GET', p: '/api/books/party/:id/bills', ok: 'y' }, // W15-107: one party's bills, open first, newest first, a page at a time (the row's sub-table)
  booksAttention: { m: 'GET', p: '/api/books/attention', ok: 'y' } // W15-102: the evidence counts of a range, or the entries behind one count
};
/* ── the party routes the app's Customers/Suppliers screens and CB CRM share (MOVED from app.html's EP, not copied: one name per endpoint,
   e2e/ep-aliases.cjs) — add a party, edit its fields, remove it, look someone up on ChitBridge ── */
var CB_PARTY_EP = {
  custGroup: { m: 'PATCH', p: '/api/relationships/customers/:id', ok: '✓' },
  custAdd: { m: 'POST', p: '/api/relationships/customers', ok: '✓' }, // { handle } on ChitBridge · { name, phone } a local party
  supList: { m: 'GET', p: '/api/relationships/suppliers', ok: '✓' }, // MOVED from app.html (T3-OPS): the workshop's Suppliers and CB Operations › Suppliers
  supAdd: { m: 'POST', p: '/api/relationships/suppliers', ok: '✓' }, // { supplier_bridge_id } · { name }
  supDel: { m: 'DELETE', p: '/api/relationships/suppliers/:id', ok: '✓' },
  supPatch: { m: 'PATCH', p: '/api/relationships/suppliers/:id', ok: 'y' }, // Stage B — owner-side fields (nickname/preferred/notes/category)
  entitySearch: { m: 'GET', p: '/api/entities/search', ok: '✓' }, // ?q=&where=here|<installation>|all — listed businesses by name (NET-39)
  entityPlaces: { m: 'GET', p: '/api/entities/search/places', ok: '✓' }, // the installations the Where picker offers (active only)
  custRewards: { m: 'GET', p: '/api/relationships/customers/:id/rewards', ok: '✓' }, // what this customer holds in points, and what it means — the ONE rewards pane (app/cap-rewards.js), read by the workshop's Customers pane and CB CRM's record (T3-P2-CRM; moved from app.html)
  crmParties: { m: 'GET', p: '/api/crm/parties', ok: 'y' }, // { parties:[…], alerts:{…} } — one read, no per-row fetch; terms.customer per party · read by BOTH CB CRM and CB Finance, one name, one place (the registry guard fails a second declaration)
  crmParty: { m: 'GET', p: '/api/crm/parties/:id', ok: 'y' }, // the list row + contacts · prefs · followups · timeline_head … — read by CRM, the Accounts page's add-party (cap-crm-add.js) and the chit sheet
  booksTerms: { m: 'GET', p: '/api/books/terms', ok: 'y' }, // ?party_id&side → { terms_migrated, may_set, why_not, default, party, events } — CB Finance sets, CRM reads
  booksCashflow: { m: 'GET', p: '/api/books/cashflow', ok: 'y' }, // ?days=7|30 → the cash position (lib/books-cashflow.project) · read by CB Finance › Cash and Accounts › Risk
  /* ⭐ T3-P1-MONEY: written by BOTH CB CRM (the follow-up sheet) and CB Finance › Cheques (Remind me = a follow-up due on the cheque's date) — one name, one place */
  crmFollowAdd: { m: 'POST', p: '/api/crm/followups', ok: 'y' } // { party_id, what, due_at, source: manual|dues|interaction, assignee_user_id? } → 201 { followup }
};
/** cbRefusalError(res, body, fallback) → the Error a page that calls fetch() itself throws for a refused answer (laneRefusalShown, 5 Dec): the server's own words (bodyWords, or core.js answerWords where the page has it),
   its status and body, and the register code, hint and request id, so the ONE card (scrErr below) and the ONE toast carry data-cb-error-code. Where core.js is loaded it is refusalFacts that sets them (one path); the pages
   without core.js (network, employees: no api()) set the same fields here. e2e/guard-raw-fetch.cjs holds every other screen to this. */
function cbRefusalError(res, body, fallback) {
  var b = body || {};
  var er = new Error(refusalSentence(res, b, fallback)), rid = refusalRequestId(res);
  er.status = res.status;
  er.data = b; er.fix = b.fix || null; /* the register's fix {action | link | none, label}: scrErr draws it when present */
  if (typeof refusalFacts === 'function') return refusalFacts(er, b, rid);
  return refusalFactsHere(er, b, rid);
}
/** the sentence a refusal carries: the rate-limit words where core.js has them, else the body's own words, else the caller's fallback, else 'API <status>' */
function refusalSentence(res, b, fallback) {
  var rate = typeof answerWords === 'function' ? answerWords(b, res.status) : '';
  return rate || bodyWords(b, fallback || 'API ' + res.status);
}
/** the request id the server stamped on its answer ('' when there is none) */
function refusalRequestId(res) { return res.headers && res.headers.get ? res.headers.get('X-Request-Id') : ''; }
/** the facts a page without core.js sets on the refusal itself: code, hint, request id, kind, time */
function refusalFactsHere(er, b, rid) {
  er.code = String(b.code || ''); er.hint = String(b.hint || ''); er.requestId = b.request_id || rid || ''; er.kind = ''; er.at = Date.now();
  /* no window.CB_LAST_REFUSAL here: one owner (core.js refusalFacts, guard-static 6); a page without core.js gets the code on its cards (scrErr), not on plain lines */
  return er;
}
/** cbRefusalRead(res, fallback) → Promise<Error>: reads a refused answer's body (JSON or not) and builds cbRefusalError from it; the one place a download or a retry path reads a refusal */
function cbRefusalRead(res, fallback) {
  return res.clone().json().catch(function (failure) { cbQuiet('refusal: the body was not JSON, its status words are used', failure); return {}; }).then(function (body) { return cbRefusalError(res, body, fallback); });
}
/** CRM-261: GET /api/crm/parties answers 500 a page ({ total, page, limit, next }); a screen that holds the whole list follows `next` until it is null, so no list is ever silently cut. `api` is the page's own caller; `query` narrows (view, q). The first page's other keys (walk_ins, alerts, may) are kept. */
async function crmPartiesAll(api, query) {
  var read = await crmPartiesFirst(api, query), first = read.first;
  var page = first,
    parties = ((first && first.parties) || []).slice(),
    guard = 0;
  while (page && page.next && guard++ < 100) {
    page = await api('crmParties', { query: Object.assign({}, query || {}, { page: page.next, heads: undefined }) }); /* the head (?heads=1) is asked once, with the first page */
    parties = parties.concat((page && page.parties) || []);
  }
  return Array.isArray(first) ? first : Object.assign({}, first, { parties: parties, headsRefused: read.headsRefused, headsWhy: read.headsWhy });
}
/** the first page of the parties, and whether its books' totals (?heads=1) were refused 422 (then the list is asked again without them, and the refusal is kept) */
async function crmPartiesFirst(api, query) {
  var read = { first: null, headsRefused: null, headsWhy: null };
  read.first = await api('crmParties', query ? { query: query } : undefined).catch(function (refusal) {
    if (!(query && query.heads && refusal && refusal.status === 422)) throw refusal;
    read.headsRefused = refusal.code || 'REFUSED'; read.headsWhy = refusal; /* the refusal itself: its sentence, code and hint reach the head line (cap-crm-dues.js) */ /* the books' totals (?heads=1) are refused 422 (COUNTRY_SET) */
    return api('crmParties');
  });
  return read;
}

/* ── the shop's policy flags (b130) — the workshop's Settings › Policy AND CB CRM's Shop window (showcase_template, T3-P2-CRM) read and write them; MOVED from app.html's EP ── */
/* ── the shop's OWN particulars — what the workshop's Profile · Country setup AND CB Settings (settings.html, SET1 2026-10-13) read and write.
   MOVED from app.html's EP (one name per endpoint, e2e/ep-aliases.cjs): the profile (PATCH /entities/profile), the vault (GET /governance/profile),
   Country setup (CS1) ── */
var CB_SHOP_EP = {
  me: { m: 'GET', p: '/api/entities/me', ok: '✓' }, pulse: { m: 'GET', p: '/api/chits/pulse', ok: 'y' }, /* pulse: the one watermark (app.html list refresh, CBLive page-live.js) */
  saveProfile: { m: 'PATCH', p: '/api/entities/profile', ok: '✓' }, // {gstn,address,business_status}
  profileGet: { m: 'GET', p: '/api/governance/profile', ok: 'y' },
  countrySetup: { m: 'GET', p: '/api/governance/country-setup', ok: 'y' }, // CS1: the step after registration — country · money · year · tax, each with its source; pack { books, why }
  countrySetupSave: { m: 'PUT', p: '/api/governance/country-setup', ok: 'y' }, // CS1 (owner): set once; 503 before b299; 409 a different country (a new entity)
  /* a new shop is the shop's first setup (FX-UX2): the register form (app/register-form.js) on app.html #/register and CB Settings › New shop — MOVED from app.html's EP */
  register: { m: 'POST', p: '/api/entities/register', ok: '✓' }, // OTP request (register doubles as owner login)
  ownerVerify: { m: 'POST', p: '/api/entities/verify', ok: '✓' }, // verify OTP → token
  registerFinish: { m: 'POST', p: '/api/entities/register/finish', ok: '✓' }, // step 3: setup and terms → token
  constitutions: { m: 'GET', p: '/api/entities/constitutions', ok: 'y' } // public: the verticals to choose at sign-up
};

/* ── CB SETTINGS › Counters & keys · Connectors · Policy · Plan & usage (T3-SETTINGS, 2026-10-14) — what the workshop's Settings › Integrations and the
   Profile's Usage read AND CB Settings reads (app/cap-settings.js). MOVED from cap-admin.js's EP and app.html's EP (one name per endpoint, e2e/ep-aliases.cjs).
   Who may write is the server's answer: counters writes are owner only (lib/owner.gate), GET /counters and GET /entities/policy say `may` ── */
var CB_SETTINGS_EP = {
  keysList: { m: 'GET', p: '/api/keys', ok: 'y' }, // API keys for other systems (routes/keys.js)
  keysMint: { m: 'POST', p: '/api/keys', ok: '✓' },
  keysRevoke: { m: 'DELETE', p: '/api/keys/:jti', ok: '✓' },
  /* ⭐ the shop's counters as standing identities (routes/counters.js, 2026-09-17) */
  counters: { m: 'GET', p: '/api/counters', ok: '✓' }, // { counters, free, may:{ manage } }
  counterAdd: { m: 'POST', p: '/api/counters', ok: '✓' },
  counterRename: { m: 'PATCH', p: '/api/counters/:id', ok: '✓' },
  counterOpen: { m: 'POST', p: '/api/counters/:id/open', ok: '✓' },
  counterRelease: { m: 'POST', p: '/api/counters/:id/release', ok: '✓' },
  intCatalogue: { m: 'GET', p: '/api/integrations/catalogue', ok: 'y' }, // the connectors that exist (routes/integrations.js), each with the pack's may/why
  intStatus: { m: 'GET', p: '/api/integrations/status', ok: 'y' }, // the connectors that have checked in
  intApprove: { m: 'POST', p: '/api/integrations/:id/approve', ok: '✓' }, // the owner approves a connector's PC (the handshake)
  policyGet: { m: 'GET', p: '/api/entities/policy', ok: '✓' }, // b130 — per-entity flags, on the ENTITY; + may per flag (T3-SETTINGS)
  policySet: { m: 'PATCH', p: '/api/entities/policy', ok: '✓' },
  /* The billing ledger for the CALLER's own entity — there is no entity parameter, so it cannot be asked about
     anyone else. Read on demand when the Usage section is opened, never as part of painting a profile. */
  entityUsage: { m: 'GET', p: '/api/entities/usage', ok: '✓' },
  entitlements: { m: 'GET', p: '/api/entities/entitlements', ok: 'y' }, // the plan and every quota as a STATE (unlimited · unset · capped) — reporting only (enforced:false)
  /* T3-P4-ACCOUNT: where this person is signed in (M05 sessions, routes/signin.js) — CB Settings › Account › Sessions; the first web reader of these routes */
  sessionsList: { m: 'GET', p: '/api/signin/sessions', ok: 'y' }, // { sessions:[{ jti, device_id, surface, iat, exp, current, device:{ label, kind, seen } }], legacy, may:{ devices } }
  devicesList: { m: 'GET', p: '/api/signin/devices', ok: 'y' }, // owner only (lib/owner.gate): every device of the shop with its live count
  /* SSO-1129 connect (SEC-112 P1a): a signed-in person links Google to their own account; re-proof (the PIN) rides in each write */
  signinAsk: { m: 'POST', p: '/api/signin/ask', ok: 'y' }, // { mode:'login', id } -> the blind answer; a code is mailed to that person's own address (Settings re-proof for Connect Google)
  providerLinks: { m: 'GET', p: '/api/signin/provider/links', ok: 'y' }, // { links:[{ link_id, provider, email, email_verified, linked_at, last_used_at }], providers:[{ key, label, live, accepted }] }
  providerLinkStart: { m: 'POST', p: '/api/signin/provider/link/start', ok: '✓' }, // { provider, pin, next } -> { url } the address that starts the provider round trip
  providerLinkFinish: { m: 'POST', p: '/api/signin/provider/link/finish', ok: '✓' }, // { code } the one-time #k= code -> { ok, linked }; only the session that started the link can spend it
  providerUnlink: { m: 'DELETE', p: '/api/signin/provider/links/:link_id', ok: '✓' }, // { pin }
  sessionRevoke: { m: 'POST', p: '/api/signin/sessions/revoke', ok: '✓' } // { jti } my own (the owner: anyone's) · { device_id } the owner removes a device
};

/* ── the rail measured (T3-P4-ACCOUNT): ONE name for GET /api/folders/mis — CB Finance › Reports (app/cap-mis.js) and the workshop's MIS
   (cap-admin.js) read the server's measurement through it; MOVED here from cap-admin.js's own EP rows (ep-aliases: one endpoint, one name) ── */
var CB_MIS_EP = {
  misMetrics: { m: 'GET', p: '/api/folders/mis', ok: 'y' }, // { overdue_days, since, truncated, all, received, sent } — lib/measure, the rail's overdue rule
  tillTrend: { m: 'GET', p: '/api/till/summary', ok: 'y' } // RPT2 ?compare=1&period=week|month|quarter|year → { period, n, currency, fy_start_month, slots } — rollup.series; Reports › Trend (app/cap-mis-trend.js)
};
/* T3-P2-CRM: the policy slice of CB_SETTINGS_EP for crm.html's Shop window — the SAME entries (ep-aliases: one endpoint, one name), never a second declaration */
var CB_POLICY_EP = { policyGet: CB_SETTINGS_EP.policyGet, policySet: CB_SETTINGS_EP.policySet };

/* ── the chit sheet's three calls (chit-sheet.js reads one chit, moves its step, says what a bill's goods are for) —
   MOVED from app.html's EP so the app and CB Accounts open the same sheet through the same endpoints ── */
var CB_SHEET_EP = {
  chit: { m: 'GET', p: '/api/chits/:id', ok: '✓' },
  status: { m: 'PUT', p: '/api/chits/:id/status', ok: '✓' },
  billUse: { m: 'PUT', p: '/api/chits/:id/use', ok: '✓' }, // a bill I received: resale · use · asset (lib/bill-use), until accepted
  /* ⭐ ONE ENDPOINT, ONE NAME (e2e/ep-aliases.cjs): a LINE's holder · state and what went out on it. MOVED here from
     cap-worklist.js (TO1c) so the Task list (app.html → cap-worklist.js) and Tasks & Orders (tasks.html → cap-tasks.js)
     register each route ONCE, under the name the worklist already had; neither page needs the other's capability loaded. */
  wlAssign: { m: 'POST', p: '/api/chits/:id/assign-lines', ok: 'y' }, // { edits: [{ line_id, assignee_actor_id|null, assignee_name, assignee_type, state }] } (lib/assign)
  wlDeliver: { m: 'POST', p: '/api/chits/:id/deliver-lines', ok: 'y' }, // { rows: [{ line_id, quantity, unit }] } (lib/deliverline — events, never a stored total)
  /* the open chits behind Home's In · Out · Stuck, with the rail's why — MOVED here from cap-crm.js (TO1b) so CRM (cap-crm-chits.js) and
     Tasks & Orders (cap-tasks.js: the Stuck mark on an order) register it ONCE; not a /api/crm route */
  railChits: { m: 'GET', p: '/api/facts/rail/chits', ok: 'y' }
};
/* ⭐ T3-DISPUTES-ASSIST: the dispute routes and CB Assist's — MOVED here from app.html's EP (aiDraft from cap-readiness.js) so the workshop and
   CB Tasks & Orders (tasks.html: cap-dispute.js CBDispute · cap-assist.js CBAssistReview) register each route ONCE, under the name it had
   (e2e/ep-aliases.cjs; core.js OUTBOX_KEYS keeps resolveDispute by name). The queue pages and answers may/why (api T3); the chit's disputes
   answer actions.raise · raise_parties and each dispute's actions.resolve. */
var CB_DISPUTE_EP = {
  dispute: { m: 'POST', p: '/api/chits/:id/disputes', ok: '✓' }, // raise { category, reason, participant_entity_ids? }
  disputes: { m: 'GET', p: '/api/chits/:id/disputes', ok: '✓' }, // the chit's disputes + roster · actions.raise · raise_parties
  disputeQueue: { m: 'GET', p: '/api/chits/disputes/queue', ok: '✓' }, // ?status=&side=&q=&sort=&page=&limit= → rows · total · counts (no page = all open, as before)
  resolveDispute: { m: 'PUT', p: '/api/chits/:id/disputes/:disputeId/resolve', ok: '✓' } // { resolution_note, target_entity_id? }
};
var CB_ASSIST_EP = {
  assistQuestions: { m: 'GET', p: '/api/assist/questions', ok: 'y' }, // DB-backed Q&A library, context-filtered (?context=screen). Single source; feeds the AI too.
  assistPublish: { m: 'POST', p: '/api/assist/publish', ok: 'y' }, // help desk publishes a Q&A to its catalogue (serves live)
  assistWhoami: { m: 'GET', p: '/api/assist/whoami', ok: 'y' }, // is_helpdesk · actions.publish (may/why)
  aiDraft: { m: 'POST', p: '/api/governance/ai-draft', ok: 'y' } // { skill_id, context } → { draft } — CB Assist proposes, a person confirms
};

/* ── the chit-sheet helpers both pages share (MOVED from app.html, not copied) ── */
/** is this entity me? by id when the session knows it, else by the shop's name */
function chitIsSelf(e, n) {
  if (e && SESSION.entityId) return e === SESSION.entityId; /* both ids known: they are the whole answer, two shops with the same name are two shops */
  return !!SESSION.entity && String(n || '') === String(SESSION.entity); /* the name decides only when there is no id to compare */
}
/**
 * ⭐ WHAT THE GOODS ARE FOR — one tap before Accept (Athi, 2026-10-01). Nothing tapped: the shop's own catalogue decides
 * line by line (resale if it sells the product, else for the shop). Shown only when every chosen row is a bill received.
 * `pick` names the global the chips call with the chosen use (app.html's pickBillUse; the chit sheet's CBSheet.use).
 */
var BILL_USES = [
  ['resale', 'For resale'],
  ['use', 'For the shop'],
  ['asset', 'An asset']
];
/** the 'What is it for?' chips (resale · the shop · an asset), only when every chosen row is a bill received; '' otherwise */
function billUseChoiceHTML(rows, pick) {
  var bills = rows.length > 0 && rows.every(function (item) { return item && item.billRx; });
  if (!bills) return '';
  return (
    '<div data-testid="bill-use-choice" style="margin-top:10px"><div class="s">' + tx('What is it for?') + '</div>' +
    BILL_USES.map(function (item) {
      return '<button type="button" class="optchip" data-testid="bill-use-' + item[0] + '" data-use="' + item[0] + '" onclick="' + (pick || 'pickBillUse') + '(this.dataset.use)" data-cbsid="SCR045-B01">' + tx(item[1]) + '</button>';
    }).join(' ') +
    '<div class="s">' + tx('Not tapped: your catalogue decides') + '</div></div>'
  );
}
/** ⭐ ONE COUNTER, ONE NAME: the bill's series is the counter ("C2/26-27/0007" → C2), as the Day book says it. The popup and the Day book both read these two. */
function counterOfBill(no, till) {
  var m = /^([A-Za-z0-9]+)\//.exec(String(no || ''));
  return m ? m[1] : (till && (till.name || till.id)) || '';
}
/** the counter's name as people read it: C2 → 'Counter 2', a name stays, nothing → '' */
function counterWord(c) {
  c = String(c == null ? '' : c).trim();
  /* RW3-18: C2 reads "Counter 2", the name the till and Settings give it (the api's counters-store counterName is the same rule); the code is an id */
  if (/^C\d+$/i.test(c)) c = c.slice(1);
  return c ? (/^counter\b/i.test(c) ? c : tx('Counter') + ' ' + c) : '';
}
/** the one status a move sends: a bill's acceptance is `accepted` (the ledger posts the purchase on it), a task's Act stays in_progress */
function statusWordFor(to, row) {
  return { open: 'pending', act: row && row.billRx ? 'accepted' : 'in_progress', close: 'completed' }[to] || to;
}


/**
 * ⭐ THE LEDGER'S SWITCH (Athi, 2026-10-01: "add the switch-on control in settings"; "bring the subscribe button there
 * itself" — CB Accounts). ONE definition of what the owner is asked, what is sent, and what happens after; the three
 * places that offer the switch differ only in the box they paint and the dialog they own, so each hands those in:
 *   page.ask(title, bodyHtml, okLabel, onOk, danger)   the page's own confirm (app: confirmAsk; the others: a <dialog>)
 *   page.working()                                      paint "Working…" where the switch was
 *   page.call(on)                                       the transport: POST /api/books/enable, or /setting {enabled:false}
 *   page.done(on) / page.failed(e)                        what the page does next
 * The server refuses anyone but the owner; the pages only offer the button to the owner.
 */
var CBLedger = (function () {
  function words(on, held) {
    var what = on ? tx('From the day you pick, every bill, payment and expense is recorded. Before it, what people owed goes in as opening balances.') : tx('Nothing is deleted. Recording stops until it is switched on again.');
    return {
      title: on ? tx('Switch the books on?') : tx('Switch the books off?'),
      body: esc(what) + (on && typeof CBBooksStart !== 'undefined' ? CBBooksStart.fieldHTML(held) : ''), /* W-05: the day the books start (app/books-start.js) */
      ok: on ? tx('Switch on') : tx('Switch off')
    };
  }
  /** the one call, over the host's api() ({ api: api }): on → POST enable · off → POST setting { enabled:false } */
  function ledgerCall(host, on) {
    var start = on && typeof CBBooksStart !== 'undefined' ? CBBooksStart.take() : ''; /* W-05: a past day chosen in the dialog; none = today */
    return on ? host.api('booksEnable', { body: start ? { start_date: start } : {} }) : host.api('booksSetting', { body: { enabled: false } });
  }
  /** asks the switch question in the page's own dialog, then works, calls, and hands on; a second confirm while the first is out is dropped */
  function runSwitch(on, page, held) {
    var said = words(on, held),
      busy = false,
      typed = null;
    /* a refused start day is asked again: the sentence at the day field, what was typed still in it */
    var again = function (why) {
      runSwitch(on, page, { day: typed && typed.day, bad: typed && typed.bad, error: why });
    };
    /* what the owner's yes does: remember the start day, show working, call, hand on; one at a time */
    var confirmed = async function () {
      if (busy) return;
      if (on && typeof CBBooksStart !== 'undefined') typed = CBBooksStart.remember(); /* W-05: read before the dialog closes */
      if (typed && typed.bad) return again(tx('That is not a day. Pick one, or empty the box to start today.'));
      busy = true; /* one tap, one call — a second confirm while the first is out is dropped */
      try {
        page.working();
        await page.call(on);
        await page.done(on);
      } catch (err) {
        page.failed(err);
        if (err && err.data && err.data.code === 'BOOKS_START_DATE') again(err.message);
      } finally {
        busy = false;
      }
    };
    page.ask(said.title, said.body, said.ok, confirmed, !on);
  }
  return {
    words: words,
    call: ledgerCall,
    run: runSwitch
  }; /* a distinct inner name: e2e/screen-reads matches functions by NAME, and a bare call() matched "call(s)" in another screen's text */
})();

/**
 * ⭐⭐ CBAction — THE ACTION-STATE HELPER (M64, 2026-10-07). Every control that WRITES goes through this, so that three
 * promises hold everywhere instead of wherever somebody remembered them:
 *   1  ONE PRESS, ONE WRITE. While the action is out (or its confirm is open) the button is disabled + aria-busy, and a
 *      second press of the same action — the same `key`, even on a button a repaint replaced — is dropped.
 *   2  AN IRREVERSIBLE WRITE ASKS FIRST, in the page's own dialog (confirmAsk in the app; CBConfirm on CB Accounts / CRM /
 *      the index tile). Cancel, Escape or the backdrop sends nothing. Never the browser's confirm(): it blocks automation.
 *   3  THE OUTCOME IS SAID WHERE THE ACTION HAPPENED — `out` (an element or its id beside the control) or the toast.
 *      No silent success, no silent failure. A JavaScript error's text never reaches the person: only a server's own
 *      reason for refusing (a 4xx with words) is shown; everything else gets the caller's `failed` sentence.
 *
 *   CBAction.run(button, fn, {
 *     key,                       // the action's identity; default the button's data-testid or id
 *     confirm: { title, body, yes, danger },   // irreversible → ask first (body is HTML; escape what you put in it)
 *     busy,                      // optional words on the button while it works ("Recording…")
 *     out,                       // where to say the outcome (element or id); default the toast
 *     done,                      // the success sentence (when there is no outcome painter)
 *     outcome(value),            // paints the result where it happened — flip the ROW, never the screen
 *     failed,                    // the failure sentence when the server gave no reason
 *     onFail(words, err)         // the caller shows the failure itself (e.g. into the form)
 *   }) → Promise<{ ok, value, cancelled, skipped, error }>   — never throws
 *
 *   CBAction.once(key, button, fn) — the busy half alone, for a write whose caller already says its outcome
 *   (bkOnce in cap-books.js IS this, widened from there — one guard, not two).
 *   CBAction.words(err, fallback) — what a failure says to a person.
 *
 * The button carries data-action-state = busy · done · failed · idle, so a test (and a stylesheet) can read it.
 * Every writing control and whether it uses this: docs/ACTION-STATE-SWEEP.md (node scripts/action-state-sweep.cjs).
 */
var CBAction = (function () {
  var RUNNING = {};
  function actKey(btn, o) {
    return (o && o.key) || (btn && (btn.getAttribute('data-testid') || btn.id)) || null;
  }
  function actMark(btn, state) {
    if (!btn || !btn.setAttribute) return;
    btn.setAttribute('data-action-state', state);
    if (state === 'busy') {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      return;
    }
    btn.removeAttribute('aria-busy');
    if (btn.isConnected) btn.disabled = false;
  }
  function actTake(key, btn) {
    if (key && RUNNING[key]) return false;
    if (btn && btn.getAttribute && btn.getAttribute('aria-busy') === 'true') return false;
    if (key) RUNNING[key] = true;
    actMark(btn, 'busy');
    return true;
  }
  function actFree(key, btn, st) {
    if (key) delete RUNNING[key];
    actMark(btn, st);
  }
  /** the page's own dialog → true (yes) / false (cancel). No dialog on the page = no irreversible write (never confirm()). */
  function actAsk(dialog) {
    return new Promise(function (res) {
      var askDialog = typeof confirmAsk === 'function' ? confirmAsk : typeof CBConfirm === 'function' ? CBConfirm : null;
      if (!askDialog) {
        if (typeof cblog === 'function') cblog('error', 'CBAction: no confirm dialog on this page — nothing sent');
        res(false);
        return;
      }
      askDialog(dialog.title, dialog.body || '', dialog.yes || tx('Confirm'), function () { res(true); }, dialog.danger !== false, function () { res(false); });
    });
  }
  function actWords(failure, fallback) {
    var words = failureText(failure);
    if (/Already working/i.test(words)) return tx('Still finishing the last one — one moment');
    if (/session expired|sign in again/i.test(words)) return tx('Your session expired — please sign in again');
    if (typeof isKeptKeyWords === 'function' && isKeptKeyWords(words)) return words; /* core.js: a 5xx or a 90 s abort on a kept key says check first; never "nothing was sent" */
    var lineGone = /offline|Failed to fetch|network|No answer from the server/i.test(words);
    if (sendUnknown(failure, lineGone)) return noAnswerWords(); /* core.js: never "nothing was sent" without knowing */
    if (lineGone) return tx('No connection — nothing was sent. Try again');
    return refusalWords(failure, words) || fallback || tx('That did not go through — try again');
  }
  const failureText = (failure) => String((failure && failure.message) || '');
  /** whether the write may have reached the server: the line went, or the same key is still being worked on */
  const sendUnknown = (failure, lineGone) => !!failure && !failure.unsent && (lineGone || failure.code === 'IDEMPOTENCY_IN_PROGRESS') && typeof noAnswerWords === 'function';
  /** what a failure SAYS: a server's own refusal (a 4xx with words, a 404 too, e2e/reports-words-1216.test.cjs) is meant for people, a thrown error's text is not; '' for a bare "API 404 GET /path", a 5xx or no answer */
  function refusalWords(failure, words) {
    return failure && failure.status >= 400 && failure.status < 500 && words && !/^API \d/.test(words) ? words : '';
  }
  function actSay(o, msg, lvl) {
    var el = o.out && (typeof o.out === 'string' ? document.getElementById(o.out) : o.out);
    if (el) {
      el.textContent = msg;
      el.setAttribute('data-tone', lvl || 'ok');
      if (typeof cblog === 'function') cblog(lvl === 'error' ? 'error' : 'info', msg);
      return;
    }
    if (typeof toast === 'function') toast(msg);
  }
  async function actOnce(key, btn, fn) {
    var k = key || actKey(btn);
    if (!actTake(k, btn)) return;
    var state = 'failed';
    try {
      var value = await fn();
      state = 'done';
      return value;
    } finally {
      actFree(k, btn, state);
    }
  }
  async function actRun(btn, fn, options) {
    var opts = options || {};
    var k = actKey(btn, opts),
      result = { ok: false };
    if (!actTake(k, btn)) {
      result.skipped = true;
      return result;
    }
    var label = null;
    try {
      if (opts.confirm && !(await actAsk(opts.confirm))) {
        result.cancelled = true;
        return result;
      }
      label = actShowBusy(btn, opts);
      var value = await fn();
      result.ok = true;
      result.value = value;
      actReport(opts, k, value);
    } catch (failure) {
      result.error = failure;
      actFailed(opts, k, failure);
    } finally {
      actRestore(btn, label);
      actFree(k, btn, actStateOf(result));
    }
    return result;
  }
  /** the busy words on the button while it works; returns the label to put back, or null when nothing was changed */
  function actShowBusy(btn, opts) {
    if (!(opts.busy && btn && btn.isConnected)) return null;
    var label = btn.innerHTML; btn.textContent = opts.busy; return label;
  }
  /** puts the button's own label back after the busy words */
  function actRestore(btn, label) { if (label != null && btn && btn.isConnected) btn.innerHTML = label; }
  /** the state the button ends in: done, failed, or idle (cancelled or nothing happened) */
  function actStateOf(result) { return result.ok ? 'done' : result.error ? 'failed' : 'idle'; }
  /** says the outcome of a write that landed: queued offline (a warning), the caller's painter, or the done sentence */
  function actReport(opts, k, value) {
    if (value && value.queued) actSay(opts, tx('Saved offline — it is sent when the connection is back'), 'warn');
    else if (typeof opts.outcome === 'function') actPaint(opts, k, value);
    else actSay(opts, opts.done || tx('Done'), 'ok');
  }
  /** the write HAS landed: a painter that throws must not turn it into a reported failure */
  function actPaint(opts, k, value) {
    try {
      opts.outcome(value);
    } catch (paintFailure) {
      if (typeof cblog === 'function') cblog('error', 'action ' + (k || '?') + ' outcome painter: ' + ((paintFailure && paintFailure.message) || paintFailure));
      actSay(opts, opts.done || tx('Done'), 'ok');
    }
  }
  /** says what a failed write cost, in words: the caller's own onFail, else where the outcome is said */
  function actFailed(opts, k, failure) {
    if (typeof cblog === 'function') cblog('error', 'action ' + (k || '?') + ' failed: ' + ((failure && failure.message) || failure));
    var words = actWords(failure, opts.failed);
    if (typeof opts.onFail === 'function') opts.onFail(words, failure);
    else actSay(opts, words, 'error');
  }
  return { run: actRun, once: actOnce, words: actWords, ask: actAsk };
})();
/** a small app's side menu of #/ links (finance.html, crm.html): a press while typed words are unsaved asks first (Save · Discard · Stay), then goes; nothing moved = the link works as it always did (UNSAVED-LEAVE-2) */
function cbGuardNavLinks(nav) { if (nav) nav.addEventListener('click', function (event) { var link = event.target.closest && event.target.closest('a[href^="#/"]'); if (!link || !window.CBUnsaved || !CBUnsaved.isDirty()) return; event.preventDefault(); CBUnsaved.leave(function () { location.hash = link.getAttribute('href'); }); }); }
(function () { var tag = document.createElement('script'); tag.src = '/app/books-start.js'; document.head.appendChild(tag); })(); /* W-05: the books-start day box and Settings line (app/books-start.js), loaded beside the shell on every page that uses the switch */
