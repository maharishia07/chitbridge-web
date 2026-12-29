/* finance-page.js — THE FINANCE PAGE'S OWN CODE: the gate, the chrome, the router start.
 * ID        FIN001
 * OWNER     cb-finance
 * RISK      money
 * OWNS      the page's sheet (modal · closeModal) · the side menu and the rail fit · the page frame (whoPaint) · the sign-in card (signedOut · closeFirst) · the one-person start (start)
 * CALLED BY finance.html (<script src>, the page's last script: after cap-finance.js and the late tab scripts)
 * FLOW      load → start() → whoPaint (CBFrame) → finMount → finLoad (cap-finance.js) → the list paints · a 401 → signedOut → CBSignin → start()
 * CARD      16-finance/cb-finance
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: the top-level let/const are the page's shared lexical globals, exactly as when they sat inline.
 */
'use strict';
/* ═══ CB Finance — the page: gate · chrome. The screen is cap-finance.js. (The frame is crm.html's / accounts.html's.) ═════════════ */
const $ = (id) => document.getElementById(id);
let SESS = null,
  MINE = null;

function session() {
  try {
    const parsed = JSON.parse(localStorage.getItem('cb_sess') || 'null');
    return window.CBOnePerson && CBOnePerson.who(parsed) ? parsed : null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('finance: an optional step failed, the default applies', failure); return null;
  }
}
/* the SMALL APP a screen key hands over to (CB_HOMES, accounts-shell.js) — never the workshop (IX0) */
function navTo(k) {
  var h = CB_HOMES[k];
  if (h) location.href = h;
  else toast(tx('Not built outside the workshop yet.'));
}
function openChitPage(id) {
  location.href = chitPageHref(id);
} /* the sheet's "Open page": the chit page in CB CRM (CRM2), the same tab - Back returns (NAV-MAP 13) */
function openChit(id) {
  openChitSheet(id);
}
const confirmAsk = CBConfirm;
/* ── a sheet: the app's modal(html) / closeModal() signature on a native <dialog> (payOpen and Remind open here unchanged) ── */
function modal(html, wide, options) {
  const node = $('fin_sheet'); CBSheetPop.set(node, options); /* the {pop} option names the popup (POP217 and the rest), the sheet's own code otherwise */
  node.innerHTML = '<button data-cbsid="CMP005" class="mx" style="position:absolute;right:6px;top:6px" onclick="closeModal()" aria-label="Close" title="Close">✕</button>' + html;
  if (!node.open) {
    try {
      node.showModal();
    } catch (notModal) {
      node.setAttribute('open', '');
    }
  }
}
/** close the open sheet (the sheet host the Dues pieces draw into) */
function closeModal() {
  const node = $('fin_sheet');
  try {
    node.close();
  } catch (_) {
    node.removeAttribute('open');
  }
  node.innerHTML = '';
  const paid = typeof PAY_FORM !== 'undefined' && PAY_FORM && PAY_FORM.id; /* a receipt was recorded: the list reads again, quietly */
  if (paid) {
    PAY_FORM = null;
    finLoad(true);
  }
  if (FIN.back) {
    const backPath = FIN.back;
    FIN.back = null;
    setTimeout(backPath, 0);
  }
}
$('fin_sheet').addEventListener('cancel', (e) => {
  e.preventDefault();
  closeModal();
});
$('fin_sheet').addEventListener('click', (e) => {
  if (e.target === $('fin_sheet')) closeModal();
});

/* ── the chrome ── */
cbGuardNavLinks($('nav')); $('toggleNav').addEventListener('click', () => { /* the side menu asks first when typed words are unsaved (UNSAVED-LEAVE-2) */
  const open = $('side').classList.toggle('collapsed') === false;
  $('toggleNav').setAttribute('aria-expanded', String(open));
  $('toggleNav').setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
});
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
/** put the page frame (avatar, Home, bell, kural band) on the shell once per sign-in; a second call with the same token changes nothing */
function whoPaint() {
  const sessionToken = SESS ? SESS.token : null;
  if (FRAME && (FRAME.session ? FRAME.session.token : null) === sessionToken) return;
  FRAME = CBFrame.mount({
    app: 'finance',
    host: $('shell'),
    signin: false,
    signinAlone: true,
    avatar: {
      onSignIn: () => {
        const signinHost = $('signin-host');
        if (signinHost && signinHost.scrollIntoView) signinHost.scrollIntoView({ block: 'center' });
      }
    }
  });
  if (window.CBScreenId && !CBScreenId.current()) CBScreenId.here('finance');
}
function finCard(html, bad) {
  $('screen').className = 'screen';
  $('screen').innerHTML = `<div class="card${bad ? ' bad' : ''}" data-testid="fin-card">${html}</div>`;
}
/** Clears the session and shows the signed-out screen. */
function signedOut(reason) {
  SESS = null;
  MINE = null;
  FIN.gen++;
  whoPaint();
  $('crumb').innerHTML = ''; /* the frame stays: its avatar is the Sign in door to the card below */
  finCard(`<h2>${esc(reason || 'You are signed out')}</h2><div id="signin-host" data-testid="signin-host"></div>`);
  CBSignin.mount($('signin-host'), {
    apiBase: CFG.API_BASE,
    surface: 'finance',
    need: 'person',
    onIn: function () {
      start();
    }
  });
}
/** Closes the first-run card. */
function closeFirst(traces) {
  finCard(
    traces.others
      .map(
        (item, index) => `<h2 data-testid="close-first">${esc(CBOnePerson.sentence(item))}</h2>
      <button data-cbsid="FIN001-B02" type="button" class="act" data-testid="close-first-go" data-i="${index}">${esc(CBOnePerson.buttonLabel(item))}</button>`
      )
      .join(''),
    true
  );
  $('screen').querySelectorAll('[data-testid="close-first-go"]').forEach((item) => {
    item.onclick = () => {
      $('screen')
        .querySelectorAll('button')
        .forEach((shown) => {
          shown.disabled = true;
        });
      item.textContent = 'Signing it out…';
      CBOnePerson.clearOut(traces.others[+item.getAttribute('data-i')], MINE.name).then(start, start);
    };
  });
}

/* ═══ START ═══ */
async function start() {
  SESS = session();
  if (!SESS) return signedOut('');
  MINE = CBOnePerson.who(SESS);
  SESSION = Object.assign(
    { token: null },
    {
      entityId: MINE && MINE.ent,
      token: SESS.token,
      role: SESS.role,
      name: SESS.name,
      entity: SESS.entity,
      bridgeId: SESS.bridgeId,
      duty: SESS.duty,
      hat: SESS.hat,
      shop: SESS.shop
    }
  );
  const generation = ++FIN.gen;
  whoPaint();
  finMount(true); /* the whole frame at once; only the rows change when the data arrives */
  let traces;
  try {
    traces = await CBOnePerson.traces(MINE);
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('finance: an optional step failed, the default applies', failure); traces = { others: [] };
  }
  if (generation !== FIN.gen || !MINE) return;
  if (traces.others.length) return closeFirst(traces);
  if (window.CBKural) CBKural.set('accounts');
  finLoad();
}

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
  label: () => 'Finance',
  onLeave: (by) => {
    location.replace('/?left=' + encodeURIComponent(by || ''));
  },
  onWipe: () => {
    location.replace('/?cleaned=1');
  }
});
if (window.CBKural) CBKural.mount();
CBLive.attach({ repaint: () => finLoad(true) }); /* FW7-01: page-live.js */
start();
