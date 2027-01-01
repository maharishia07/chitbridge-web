/* accounts-page-start.js — THE ACCOUNTS PAGE'S START: who is signed in, whether the Ledger is on, then the first tab; the storage, one-shop and hashchange listeners.
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      money
 * OWNS      strayAddress · startHealthEarly · booksHealthRead · readProfile · noteCountryOf · noteHealth · paintFrame · startFailedCard · sessionOf · ledgerProfile · offCardChecked · start() · showFirstTab · hashView · the storage / hashchange listeners · the one-person gate
 * CALLED BY accounts.html (<script src>, last; the page itself only mounts the kural footer and calls start())
 * FLOW      page loads → start(): session → acting → frame → one-shop check → /me → booksHealth → showFirstTab() or a card from accounts-page-states.js
 * CARD      16-finance/cb-accounts
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ═══ START ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
/** an address with no page for this seat (unknown, or not for it: the two are never told apart) goes to the seat's start page with one line; the entry is replaced, so Back never returns to it, and the query keeps the firm's client */
function strayAddress() {
  const asked = hashPageOf();
  if (!asked || pageRow(asked)) return false;
  history.replaceState(null, '', '#' + CBBooksActing.firstTab());
  toast(tx('There is no page at that address. This is your start page.'));
  return true;
}
/** startHealthEarly() → on a client's books whose address names the seat, the health read leaves once the grant check has said yes, never before (a refused seat reads nothing of the books) */
function startHealthEarly() {
  const acting = CBBooksActing.current();
  if (!acting || !acting.seatNamed) return;
  ACCOUNTS_PAGE.healthEarly = { of: JSON.stringify(CBBooksActing.headers()), read: api('booksHealth').then((r) => ({ r }), () => ({})) };
}
/** booksHealthRead() → the early answer, only when it was asked for the same store and seat; a failed or other one is read again, and that read's failure is painted */
async function booksHealthRead() {
  const early = ACCOUNTS_PAGE.healthEarly;
  ACCOUNTS_PAGE.healthEarly = null;
  if (early && early.of === JSON.stringify(CBBooksActing.headers())) {
    const got = await early.read;
    if (got.r) return got.r;
  }
  return api('booksHealth');
}
/** /me says whether the Ledger is on (ledger_on); a failed read is UNKNOWN, never "off" — start() falls through to the old probe, whose 404 is the only "off" */
async function readProfile() {
  try {
    const mine = await api('me');
    return (mine && mine.entity) || mine || {};
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('accounts: /me was not read, the ledger probe decides', failure);
    return {};
  }
}
/** the books' country from the ledger status (CS1): the page's shop words (SESSION.country, shopReg) and the ONE books-country reader (CBAvatar.booksCountry), named also when the ledger names none, so the viewer's own /me country is never taken for the client's (BAS-FIRM-SEAT-1) */
function noteCountryOf(reply) {
  const code = reply && reply.country && reply.country.country && reply.country.country.code;
  if (code) SESSION.country = code; /* CX0: the shop's country (CS1 status) — the pack's words on this page (shopReg) */
  if (reply && typeof CBAvatar !== 'undefined' && CBAvatar.noteBooksCountry) CBAvatar.noteBooksCountry(code);
}
/** the ledger's health answer into the page: waiting, year, currency, country (CX0) */
function noteHealth(reply) {
  const health = reply || {};
  BK.waiting = health.waiting || [];
  if (health.year) BK.year = health.year; /* the shop's year — cap-books bkFyNow / bkMonths paint it, never an April of their own */
  if (health.currency) BK.cur = health.currency; /* the ledger's money — bkCur's answer when a figure names none */
  ON = !!(reply && reply.enabled !== false);
  if (health.currency) SESSION.currency = health.currency; /* CX0: the ledger's currency (AUD · AED · INR) — Receive / Pay send it; 'INR' typed here refused an AU shop (routes/books.js:520) */
  noteCountryOf(reply);
}
/** ⭐ UI9: the WHOLE frame at once — the menu, the title and the rows' room — before anything is read; the views then fill only the rows. */
function paintFrame() {
  const f0 = hashPageOf(),
    v0 = pageRow(f0) ? f0 : CBBooksActing.firstTab();
  chrome(v0);
  if (v0 !== 'ledgers')
    $('content').innerHTML = '<div class="bk-skel" aria-busy="true" data-testid="acc-skeleton"><i></i><i></i><i></i><i></i><i></i><i></i></div>';
}
/** client books refused: the firm's own menu, each entry a fresh load of that page without the client */
function paintRefusedMenu() {
  navPaint('');
  $('nav').addEventListener('click', (event) => {
    const entry = event.target.closest('.nav-btn[data-sec]');
    if (!entry) return;
    event.stopPropagation();
    location.assign('/accounts.html#' + entry.getAttribute('data-sec'));
  }, true);
}
/** the card for a start that failed: Accounts off (404), a country not set up yet (422 with its code), else the failure itself */
function startFailedCard(e) {
  if (!MINE) return; /* signed out meanwhile: the sign-in card stays */
  if (e && e.status === 404) return offCardChecked();
  if (e && e.status === 422 && e.data && /^(NO_COUNTRY_PACK|NO_COUNTRY|COUNTRY_SETUP_PENDING)$/.test(String(e.data.code || ''))) return countryCard(e.data);
  return failedCard(e);
}
/** what this page keeps of the signed-in person: the identity fields of the stored sign-in, plus the shop they belong to */
function sessionOf(stored, person) {
  return Object.assign(
    { token: null },
    {
      entityId: person && person.ent,
      token: stored.token,
      role: stored.role,
      name: stored.name,
      entity: stored.entity,
      bridgeId: stored.bridgeId,
      duty: stored.duty,
      shop: stored.shop
    }
  );
}
/** what /me (or the avatar's memory of it) says of the Ledger: { ledger_on } or {} when nothing is said. W-10: right after a Switch on it is {} — the server is asked, the avatar's memory still says off */
async function ledgerProfile(acting) {
  const fresh = FRESH_LEDGER;
  FRESH_LEDGER = false;
  const known = acting || fresh ? null : knownLedgerOn();
  startTodoEarly(known);
  return acting || fresh ? {} : typeof known === 'boolean' ? { ledger_on: known } : await readProfile();
}
/** the off card, after the server was asked whether the country setup is still to do (W-05) */
/** is the country setup still to do? the switch's own refusal outranks the setup's done mark (sign-up stamps done while tax registration is unanswered); an unread answer stays quiet */
function setupPendingNow(answer, listed, refusal) {
  if (refusal || listed) return true;
  if (answer && answer.missing && answer.missing.length) return true; /* the server's own list of what the switch still needs */
  return !!answer && answer.done === false;
}
async function offCardChecked(refusedItems, pressed, refusal) {
  const answer = await countryRead();
  const listed = refusedItems && refusedItems.length ? refusedItems : null;
  const pending = setupPendingNow(answer, listed, refusal);
  offCard({ setupPending: pending, items: listed || (answer ? setupItems(answer) : []), why: listed ? '' : refusal }); /* a list says it already; with no list, its own sentence and the Country setup button, never silence */
  const node = $('switchOn');
  if (pressed && !pending && node) switchOnRun(node); /* the press on To do's Switch on asks the question now: the card it draws is not a second button to find */
}
/** the Ledger is off: a practice (on its own page) gets its own card (W-RH1-P1-9), every other shop the checked card */
const profileOffCard = (profile) => (profile.is_practice === true && !CBBooksActing.current() ? practiceOffCard() : offCardChecked());
/** ACCOUNTS-START-RACE-1: books-acting.js is a plain script above this one, yet a page seen with CBBooksActing present and isFirm missing (a half-loaded or stale copy) died in seatClosed on a skeleton; ready = the object AND its question */
function actingReady() { return !!(window.CBBooksActing && typeof window.CBBooksActing.isFirm === 'function'); }
/** true when books-acting is whole: at once, or once the page's load event has passed; false = said by the caller, never an uncaught error under a skeleton */
async function waitActing() {
  if (actingReady()) return true;
  if (document.readyState !== 'complete') await new Promise((go) => window.addEventListener('load', go, { once: true }));
  return actingReady();
}
/** opens the page once books-acting is whole (else says so with the shared card and its Try again, never a skeleton for ever) */
async function start() {
  return (await waitActing()) ? startWhole() : failedCard({ status: 0 });
}
/** the profile SAYS the Ledger is off; one that does not say is not "off" */
const saysOff = (profile) => typeof profile.ledger_on === 'boolean' && !profile.ledger_on;
/** reads who is signed in, whether the Ledger is on, then shows the card or the first tab */
async function startWhole() {
  SESS = session(); CBBooksActing.fromAddress(location.search); /* ACC-176b: before the first read, so every request names the store */
  if (!SESS) return signedOut('');
  MINE = CBOnePerson.who(SESS);
  SESSION = sessionOf(SESS, MINE);
  whoPaint(); await CBBooksActing.openPage(CFG.API_BASE, SESS.token, MENU_VIEWS, NAV_GROUPS); /* ACC-176b: acting enters only on a live adviser grant (else leaves); the menu keeps the /api/books tabs */
  if (moneyClosed()) return; /* accounts-start.js: the books are not for this login (UX-221) */
  startHealthEarly(); /* only here: openPage above goes on only when the grant gives this seat */
  strayAddress(); /* before paintFrame, which writes the address of the page it paints */
  const generation = ++ACCOUNTS_PAGE.gen;
  paintFrame();
  /* ⭐ ONE BROWSER, ONE SHOP: nothing is read until this browser holds no other shop's fingerprint */
  const traces = await otherShopTraces();
  if (generation !== ACCOUNTS_PAGE.gen || !MINE) return;
  if (traces.others.length) return closeFirst(traces);
  try {
    /* /me says whether the Ledger is on (ledger_on): GET /books/health answers 404 LEDGER_OFF by design, a failed request in the console on a shop with none */
    /* SPEED (batch 1128): the avatar already read /me for this page; when it has answered, its ledger_on is the answer - no second /me round trip before the ledger read */
    /* FW-02: acting for a client, the Ledger that matters is the CLIENT'S, and booksHealth (sent with the acting headers) answers for it. The avatar's switch and /me are the firm's OWN books, so an adviser whose practice keeps none was told "Accounts is not switched on" in the middle of a client's journal */
    const profile = await ledgerProfile(CBBooksActing.current());
    if (!MINE) return; /* a 401 on the way has put the sign-in card up: nothing is painted over it */
    if (saysOff(profile)) return profileOffCard(profile); /* an api that does not say (no ledger_on) is asked the old way below: 404 = off — never "off" for every shop */
    const reply = await booksHealthRead();
    noteHealth(reply);
  } catch (e) {
    return startFailedCard(e);
  }
  if (!ON) return offCardChecked();
  showFirstTab();
}
/** the ledger is on: the page the address names (else the first tab), then the client-view banner and the tab row under it */
function showFirstTab() {
  const first = hashPageOf();
  show(pageRow(first) ? first : CBBooksActing.firstTab()); CBBooksActing.startPage($, enOpen, SESSION.currency, (tab) => ((MENU_VIEWS.find((item) => item[0] === tab) || MENU_VIEWS.find((item) => item[0] === CBBooksActing.firstTab()) || [])[1]) || ''); /* ACC-176b: a page opened to act for a store: banner, then the journal sheet that PREPARES */ seatTabsPaint(BK.tab); /* the band exists now: the client view's tab row under it (P2-3) */
}

/* ⭐ THE ONLY READER OF THE `storage` EVENT HERE: a session gone, or now another SHOP's, signs this page out and says why */
window.addEventListener('storage', (e) => {
  if (e.key !== null && e.key !== 'cb_sess') return;
  if (!MINE) return;
  const next = CBOnePerson.stored();
  if (next && next.ent === MINE.ent) return;
  signedOut(CBOnePerson.goneWords(next));
});
/* the one-shop gate, attached the way the Labs attach it (offer-lab-next.html): this tab answers the roll and leaves when
   its shop is signed out or the browser is cleaned — to the home page, which reads nothing while that runs */
CBOnePerson.attach({
  quiet: true,
  who: () => MINE,
  label: () => 'Accounts',
  onLeave: (by) => {
    location.replace('/?left=' + encodeURIComponent(by || ''));
  },
  onWipe: () => {
    location.replace('/?cleaned=1');
  }
});
/* ⭐ THE # DECIDES THE PAGE (M138): Back, Forward and a typed or shared link land on the page the address says. chrome() writes the # with replaceState, which fires nothing, so a click never loops here. */
function hashView() {
  const v = hashPageOf();
  return pageRow(v) ? v : null;
}
window.addEventListener('hashchange', () => {
  if (ON && strayAddress()) return void show(CBBooksActing.firstTab());
  const v = hashView();
  if (v && ON && v !== BK.tab) show(v);
});
CBLive.attach({ repaint: () => ON && MINE && bkTab(BK.tab, true) }); /* FW7-01: the shop's data changed in another tab or device — this tab's own load function paints it again (page-live.js) */
