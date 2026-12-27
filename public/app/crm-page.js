/* crm-page.js — THE CRM PAGE'S OWN CODE: the gate, the chrome, the router start.
 * ID        CRM001
 * OWNER     cb-crm
 * RISK      personal-data
 * OWNS      the page's sheet (modal · closeModal) · the side menu and the rail fit · the page frame (whoPaint) · the sign-in card (signedOut · closeFirst · crmCard) · the one-person start (start · readLedgerSwitch)
 * CALLED BY crm.html (<script src>, the page's last script: after every cap-crm*.js and cap-marketing.js)
 * FLOW      load → crmFace → start() → whoPaint (CBFrame) → crmRoute (cap-crm.js) → the view's CBList paints · a 401 → signedOut → CBSignin → start()
 * CARD      11-crm-and-marketing/cb-crm
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const (SESS · MINE · FRAME · FACE) are the page's shared lexical globals, as when they sat inline.
 */
'use strict';
/* ═══ CB CRM — the page: gate · chrome · router. The screens are cap-crm.js and cap-crm-record.js. ═════════════════ */
Object.assign(EP, CRM_EP, window.MKT_EP);

const $ = (id) => document.getElementById(id);
/* ⭐ MKT: this page is CRM, or its MARKETING FACE (`?app=marketing`, cap-marketing.js): the brand, the title, the screen id, the kural and the five tabs change; the screens are the same files. No `app` = CRM exactly as before. */
const FACE = crmFace();
if (FACE) {
  document.title = FACE.title;
  document.querySelector('.brand-name').textContent = FACE.brand;
  $('nav').setAttribute('aria-label', FACE.brand);
}
let SESS = null,
  MINE = null;

function session() {
  try {
    const parsed = JSON.parse(localStorage.getItem('cb_sess') || 'null');
    return window.CBOnePerson && CBOnePerson.who(parsed) ? parsed : null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('crm: an optional step failed, the default applies', failure); return null;
  }
}

/* the SMALL APP a screen key hands over to (CB_HOMES, accounts-shell.js) — never the workshop (IX0) */
function navTo(k) {
  var h = CB_HOMES[k];
  if (h) location.href = h;
  else toast(tx('Not built outside the workshop yet.'));
}
function openChitPage(id) {
  location.hash = chitPageHref(id).replace(/^.*#/, '#');
} /* the sheet's "Open page": the chit page HERE (#/chit/<id>, CRM2) — same tab, Back returns */
function openChit(id) {
  openChitSheet(id);
} /* every other chit link opens the sheet here: Messages and files are on it (R10) */
const confirmAsk = CBConfirm; /* the page's own confirm, as CB Accounts uses it */

/* ── a sheet: the app's modal(html) / closeModal() signature on a native <dialog>, so cap-books.js's partyEditOpen opens here unchanged ── */
function modal(html, wide, options) {
  const node = $('crm_sheet'); CBSheetPop.set(node, options); /* the {pop} option names the popup (POP217 and the rest), the sheet's own code otherwise */
  node.innerHTML = '<button data-cbsid="CMP005" class="mx" style="position:absolute;right:6px;top:6px" onclick="closeModal()" aria-label="Close" title="Close">✕</button>' + html;
  if (!node.open) {
    try {
      node.showModal();
    } catch (notModal) {
      node.setAttribute('open', '');
    }
  }
}
/** close the sheet, empty it, and go back to the screen under it when it was opened by its address */
function closeModal() {
  const node = $('crm_sheet');
  try {
    node.close();
  } catch (_) {
    node.removeAttribute('open');
  }
  node.innerHTML = '';
  /* a sheet opened by its address (#/…/add · /log · /edit) goes back to the screen under it */
  if (/\/(add|log|edit)(\?.*)?$/.test(location.hash)) {
    try {
      history.replaceState(null, '', location.hash.replace(/\/(add|log|edit)(\?.*)?$/, ''));
    } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('crm: an optional read failed, the default applies', failure); }
  }
}
$('crm_sheet').addEventListener('cancel', (e) => {
  e.preventDefault();
  closeModal();
});
$('crm_sheet').addEventListener('click', (e) => {
  if (e.target === $('crm_sheet')) closeModal();
});

/* ── the chrome ── */
cbGuardNavLinks($('nav')); $('toggleNav').addEventListener('click', () => { /* the side menu asks first when typed words are unsaved (UNSAVED-LEAVE-2) */
  const open = $('side').classList.toggle('collapsed') === false;
  $('toggleNav').setAttribute('aria-expanded', String(open));
  $('toggleNav').setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
});
/* ONE frame at every width (Round U): between 761 and 1100 px the sidebar is the icon rail, so the list's tool row has the room it needs and fits one line; the toggle still opens it */
const railMq = window.matchMedia('(min-width:761px) and (max-width:1100px)');
function railFit() {
  const node = $('side'),
    t = $('toggleNav');
  node.classList.toggle('collapsed', railMq.matches);
  const open = !node.classList.contains('collapsed');
  t.setAttribute('aria-expanded', String(open));
  t.setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
}
if (railMq.addEventListener) railMq.addEventListener('change', railFit);
railFit();
/* SHELL-ONE: the frame, mounted once per session change (the shell mounts the bell and the avatar itself); signed out, the avatar's door scrolls to the sign-in card */
let FRAME = null;
/** the words after the shop's name for a login's level: nothing for the owner, else editor or view-only */
function crmLevelWords(role) {
  if (role === 'owner') return '';
  return role === 'editor' ? 'editor' : 'view-only';
}
/** the avatar's Sign in: bring the sign-in card to the middle of the screen */
function signinScrollIntoView() {
  const signinHost = $('signin-host');
  if (signinHost && signinHost.scrollIntoView) signinHost.scrollIntoView({ block: 'center' });
}
/** the page frame already shows this sign-in at this level: nothing to paint again */
function frameIsCurrent(sessionToken, level) {
  if (!FRAME) return false;
  return (FRAME.session ? FRAME.session.token : null) === sessionToken && FRAME.level === level;
}
/** put the page frame (avatar, Home, bell) on the shell once per sign-in; the same token twice changes nothing */
function whoPaint() {
  const sessionToken = SESS ? SESS.token : null,
    role = typeof crmRole === 'function' ? crmRole() : 'owner';
  /* a login's LEVEL in the server's own words (lib/access: editor · view-only), after the shop's name — never the internal word "co-assist" on screen (ai-eye E-8) */
  const level = crmLevelWords(role);
  if (frameIsCurrent(sessionToken, level)) return;
  const frameOpts = {
    host: $('shell'),
    signin: false,
    signinAlone: true,
    level,
    avatar: {
      onSignIn: signinScrollIntoView
    }
  };
  FRAME = FACE ? CBFrame.mount({ app: 'marketing', ...frameOpts }) : CBFrame.mount({ app: 'crm', ...frameOpts });
  FRAME.level = level;
  if (window.CBScreenId && !CBScreenId.current()) CBScreenId.here(FACE ? FACE.app : 'crm');
}
/** the session ended (a 401 from the api): the page paints its own sign-in card with the reason */
function signedOut(reason) {
  SESS = null;
  MINE = null;
  CRM.gen++;
  whoPaint();
  $('nav').innerHTML = '';
  $('crumb').innerHTML = ''; /* the frame stays: its avatar is the Sign in door to the card below */
  /* ⭐ M14: the one sign-in window, here in the card — mobile number or e-mail, the first-time PIN step; signed in → start() */
  /* the card's own heading only when there is a reason to give (a session that ended, another tab): the window has its title, and "You are signed out"
     stayed over the PIN step of a first sign-in (WX-L2C, 2026-10-13) */
  crmCard(`${reason ? '<h2>' + esc(reason) + '</h2>' : ''}<div id="signin-host" data-testid="signin-host"></div>`);
  CBSignin.mount($('signin-host'), {
    apiBase: CFG.API_BASE,
    surface: 'crm',
    need: 'person',
    onIn: function () {
      start();
    }
  });
}
/** Closes the first-run card and shows the nav. */
function closeFirst(traces) {
  $('nav').innerHTML = '';
  crmCard(
    traces.others
      .map(
        (item, index) => `<h2 data-testid="close-first">${esc(CBOnePerson.sentence(item))}</h2>
      <button data-cbsid="CRM001-B02" type="button" class="act" data-testid="close-first-go" data-i="${index}">${esc(CBOnePerson.buttonLabel(item))}</button>`
      )
      .join(''),
    true
  );
  $('screen')
    .querySelectorAll('[data-testid="close-first-go"]')
    .forEach((item) => {
      item.onclick = () => {
        $('screen')
          .querySelectorAll('button')
          .forEach((x) => {
            x.disabled = true;
          });
        item.textContent = 'Signing it out…';
        CBOnePerson.clearOut(traces.others[+item.getAttribute('data-i')], MINE.name).then(start, start);
      };
    });
}
function crmCard(html, bad) {
  $('screen').className = 'screen';
  $('screen').innerHTML = `<div class="card${bad ? ' bad' : ''}" data-testid="crm-card">${html}</div>`;
}

/* ═══ START ═══ */
/** the Ledger's one read: /me says ledger_on (GET /books/health answers 404 LEDGER_OFF by design for a shop with none: a red failed request on the first screen).
    on → the Dues column and the dues alert exist; off → neither is drawn, no blank column */
async function readLedgerSwitch() {
  try {
    CRM.meRead = api('me'); /* RW3-15: the Shop window link reads this same answer (the handle: user_id), never a second /me */
    const reply = await CRM.meRead;
    const shop = (reply && reply.entity) || reply || {};
    if (typeof shop.ledger_on === 'boolean') CRM.ledger = shop.ledger_on;
    else CRM.ledger = await api('booksHealth').then(() => true, () => false); /* an api that does not say (no ledger_on): the old probe, 404 = off */
    if (reply && reply.country) SESSION.country = reply.country;
    if (shop.currency_code) SESSION.currency = shop.currency_code; /* the shop's own money (/me, as app.html does): the Pay popup, its ask and its band print the symbol through bkMoney; none stated -> no symbol (N1) */
  } catch (failure) {
    /* /me failed: UNKNOWN, never "off" — the old probe decides (404 = off); CX0 country is just not set */
    CRM.ledger = await api('booksHealth').then(() => true, () => false);
  }
}
/** the page's SESSION object from the stored sign-in and the one-person check */
function crmSessionOf(stored, mine) {
  return Object.assign(
    { token: null },
    {
      entityId: mine && mine.ent,
      token: stored.token,
      role: stored.role,
      name: stored.name,
      entity: stored.entity,
      bridgeId: stored.bridgeId,
      duty: stored.duty,
      hat: stored.hat,
      shop: stored.shop
    }
  );
}
/** Starts the page: session, one-person check, then the first read. */
async function start() {
  SESS = session();
  if (!SESS) return signedOut('');
  MINE = CBOnePerson.who(SESS);
  SESSION = crmSessionOf(SESS, MINE);
  const generation = ++CRM.gen;
  whoPaint();
  /* ⭐ UI9: the WHOLE frame at once — menu, title, toolbar, header and skeleton rows, the kural's room — and nothing is read yet; only the rows change when the data arrives.
     The Ledger's Dues column is drawn if this shop had it last time (the answer below confirms it), so the header does not change under the person. */
  try {
    CRM.ledger = localStorage.getItem('cb_crm_ledger') !== '0';
  } catch (failure) {
    cbQuiet('crm: the saved ledger switch could not be read, it stays on', failure);
    CRM.ledger = true;
  }
  const guess = CRM.ledger;
  crmRoute(true);
  /* ⭐ ONE BROWSER, ONE SHOP: nothing is read until this browser holds no other shop's fingerprint */
  let found;
  try {
    found = await CBOnePerson.traces(MINE);
  } catch (failure) {
    cbQuiet('crm: the other shops on this browser could not be read, none are shown', failure);
    found = { others: [] };
  }
  if (generation !== CRM.gen || !MINE) return;
  if (found.others.length) return closeFirst(found);
  await readLedgerSwitch();
  try {
    localStorage.setItem('cb_crm_ledger', CRM.ledger ? '1' : '0');
  } catch (failure) {
    cbQuiet('crm: the ledger switch could not be saved on this browser', failure);
  }
  if (generation !== CRM.gen) return;
  whoPaint();
  crmRoute(false, true); /* the boot repaint keeps a sheet opened from the frame while the ledger switch was read */
}
window.addEventListener('hashchange', () => {
  if (MINE) crmRoute();
});

/* ⭐ THE ONLY READER OF THE `storage` EVENT HERE: a session gone, or now another SHOP's, signs this page out and says why */
window.addEventListener('storage', (e) => {
  if (e.key !== null && e.key !== 'cb_sess') return;
  if (!MINE) return;
  const next = CBOnePerson.stored();
  if (next && next.ent === MINE.ent) return;
  signedOut(CBOnePerson.goneWords(next));
});
CBOnePerson.attach({
  quiet: true,
  who: () => MINE,
  label: () => (FACE ? FACE.brand : 'CRM'),
  onLeave: (by) => {
    location.replace('/?left=' + encodeURIComponent(by || ''));
  },
  onWipe: () => {
    location.replace('/?cleaned=1');
  }
});
if (window.CBKural) CBKural.mount();
/** FW7-01: the list reads again, and an open party record (#/party/<key>) paints through its own loader too */
function crmLivePaint() {
  return crmLoad(true).then(() => (CRM.route && CRM.route.view === 'party' && !CRM.route.sub ? crmRecordOpen(CRM.route) : null));
}
CBLive.attach({ repaint: crmLivePaint }); /* page-live.js */
start();
