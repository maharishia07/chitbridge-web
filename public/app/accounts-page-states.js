/* accounts-page-states.js — THE ACCOUNTS PAGE'S STATES BEFORE THE LEDGER: signed out, another shop still here, the Ledger off, a country with no books, a failed read.
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      money
 * OWNS      card · signedOut · signInOver / signInBack (the session ended with work in hand) · closeFirst · countryRead · the setup items · offCard · switchOnRun · switchFailed · failedCard · countryCard
 * CALLED BY accounts.html (<script src>, after accounts-page-views.js); start() in accounts-page-start.js
 * FLOW      start() reads the person and the Ledger → one of these cards paints into #content instead of a tab
 * CARD      16-finance/cb-accounts
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ═══ THE STATES BEFORE THE LEDGER: signed out · another shop still here · the Ledger off ═══════════════════════ */
function card(html, bad) {
  document.body.classList.remove('lg-on', 'lg-sel', 'bk-on');
  if ($('nav') && $('nav').querySelector('.bk-skel')) $('nav').innerHTML = ''; /* 1138: a card (a refusal, Ledger off, country setup) ends the page here: the menu's first-paint skeleton goes with it, never left shimmering beside the words */
  $('title').hidden = true;
  $('content').innerHTML = `<div class="card${bad ? ' bad' : ''}" data-testid="acc-card">${html}</div>`;
  $('summary').textContent = '';
}
/** signedOut(reason) → forgets the session and shows the sign-in with the reason */
function signedOut(reason) {
  if (window.BBAT && BBAT.forget) BBAT.forget(); /* the menu kept on this device goes with the session */
  SESS = null;
  MINE = null;
  ON = false;
  ACCOUNTS_PAGE.gen++;
  if ($('signin-over')) $('signin-over').remove();
  if (typeof enClose === 'function') enClose(); /* sign-out closes an open form */
  if (window.CBLedgerWindow) window.CBLedgerWindow.close(true); /* and every window and sheet that stands over the page */
  if (window.CBSheet) CBSheet.close();
  if (typeof closeModal === 'function') closeModal();
  whoPaint(); /* the frame stays: its avatar is the Sign in door to the card below */
  navPaint('');
  $('nav').innerHTML = '';
  /* ⭐ M14: the one sign-in window, here in the card — mobile number or e-mail, the first-time PIN step; signed in → start() */
  card(`<h2>${esc(reason || 'You are signed out')}</h2><div id="signin-host" data-testid="signin-host"></div>`);
  CBSignin.mount($('signin-host'), {
    apiBase: CFG.API_BASE,
    surface: 'accounts',
    need: 'person',
    onIn: function () {
      start();
    }
  });
}
/** who this page is working for: the login, the business, the client acted for (the acting headers) and the address. Any change = another page */
const signInWho = (who) => JSON.stringify([who && who.uid, who && who.ent, CBBooksActing.headers(), location.search]);
/** the session ended with work in hand: the same one sign-in window in a modal layer above the page and its open sheet; nothing under it is touched and nothing is sent again by itself */
function signInOver() {
  const overlay = $('signin-over');
  const raise = (box) => box.open || box.showModal(); /* the one place it is put on top */
  if (overlay) return raise(overlay);
  const heldWho = signInWho(MINE), over = document.createElement('dialog');
  over.id = 'signin-over';
  over.setAttribute('data-testid', 'signin-over');
  over.style.cssText = 'border:0;border-radius:14px;padding:16px;width:min(460px,100vw);max-height:94dvh;overflow:auto;background:var(--card,#fff);color:var(--ink,#0F2E3D)';
  over.addEventListener('cancel', (event) => event.preventDefault()); /* Escape would leave a page with no session */
  over.addEventListener('close', () => over.isConnected && raise(over)); /* a second Escape closes it all the same: it opens again until somebody is signed in */
  over.innerHTML = `<style>#signin-over::backdrop{background:var(--paper,#FAF8F4)}</style><h2>${esc(tx(cbSessionEndedWords()))}</h2><p>${esc(tx('What you typed stays here.'))}</p><div id="signin-over-host" data-testid="signin-host"></div>`;
  document.body.appendChild(over);
  raise(over); /* opened after the sheet, so it lies above it */
  CBSignin.mount($('signin-over-host'), { apiBase: CFG.API_BASE, surface: 'accounts', need: 'person', providers: false, onIn: () => signInBack(over, heldWho) }); /* another company's door would leave the page and the typed words */
}
/** signed in again from the layer: the same login, business and client → the layer goes and the words stay; anyone or anything else → the page is emptied and loaded afresh */
function signInBack(over, wasWho) {
  const stored = session(), nowWho = stored && CBOnePerson.who(stored);
  if (!nowWho || signInWho(nowWho) !== wasWho) {
    if (typeof CBUnsaved !== 'undefined') CBUnsaved.reset(); /* no "leave this page?" that could keep the other person's words on the screen */
    document.body.textContent = '';
    return location.reload();
  }
  SESS = stored;
  MINE = nowWho;
  SESSION = sessionOf(stored, nowWho);
  over.remove();
  whoPaint();
}
/* another shop still here (an app tab, its unsent drafts) → the Ledger waits; one sentence, one button each (CBOnePerson) */
function closeFirst(waiting) {
  $('nav').innerHTML = '';
  card(
    waiting.others
      .map(
        (item, index) => `<h2 data-testid="close-first">${esc(CBOnePerson.sentence(item))}</h2>
      <button data-cbsid="BKS001-B06" type="button" class="act" data-testid="close-first-go" data-i="${index}">${esc(CBOnePerson.buttonLabel(item))}</button>`
      )
      .join(''),
    true
  );
  $('content')
    .querySelectorAll('[data-testid="close-first-go"]')
    .forEach((item) => {
      item.onclick = () => {
        $('content')
          .querySelectorAll('button')
          .forEach((button) => {
            button.disabled = true;
          });
        item.textContent = 'Signing it out…';
        CBOnePerson.clearOut(waiting.others[+item.getAttribute('data-i')], MINE.name).then(start, start);
      };
    });
}
/** the country setup's answer, read up front (GET /governance/country-setup); null = not the owner's own books, or unknown — a failed read stays quiet and the switch decides */
async function countryRead() {
  if (!isOwner() || (window.CBBooksActing && CBBooksActing.current())) return null;
  try {
    return (await api('countrySetup')) || null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('accounts: country setup not read, the switch decides', failure);
    return null;
  }
}
/** the questions Country setup still asks, by the words that screen uses: Tax registration, then each question the country's pack asks (BAS period, How GST is reported …) → [{ key, label, done }] */
function setupItems(answer) {
  const held = answer || {};
  const items = [{ key: 'tax', label: tx('Tax registration'), done: !!(held.tax && typeof held.tax.registered === 'boolean') }];
  (held.asks || []).forEach((ask) => items.push({ key: 'ask_' + ask.key, label: tx(ask.label), done: !!(held.asked || {})[ask.key] }));
  if ((held.missing || []).some((item) => item.field === 'timezone')) items.push({ key: 'timezone', label: tx('Time zone'), done: false });
  return items;
}
/** the refusal's own list (422 `missing`: [{ label }]) as checklist rows, every one still to do; [] from an older api that sends none */
function itemsFromMissing(missing) {
  return (Array.isArray(missing) ? missing : []).filter((item) => item && item.label).map((item, index) => ({ key: 'm' + index, label: String(item.label).charAt(0).toUpperCase() + String(item.label).slice(1), done: false }));
}
/** the ONE Switch on button (BKS001-B07); disabled, and the reason beside it, while step 1 of the country setup is still to do */
function switchButtonHTML(greyed) {
  return `<button data-cbsid="BKS001-B07" type="button" class="act" data-testid="acc-switch-on" id="switchOn"${greyed ? ' disabled aria-describedby="acc-switch-why"' : ''}>${tx('Switch on')}</button>`;
}
/** one question of step 1: a tick or an open circle, the words as Country setup says them, and its state in words (colour is never the only sign) */
function setupItemHTML(item) {
  return `<li data-testid="acc-item-${esc(item.key)}" data-done="${item.done ? 1 : 0}"><span class="acc-mark" aria-hidden="true">${item.done ? '✓' : '○'}</span> <span>${esc(item.label)}</span> <span class="acc-state">${item.done ? tx('Done') : tx('To do')}</span></li>`;
}
/** "Before your books start": one row per step, each with its state, what is missing in plain words and ONE action; step 2's button is disabled with its reason until step 1 is done */
function stepsHTML(serverSentence, items) {
  const rows = items && items.length ? items : [{ key: 'setup', label: tx('Country setup'), done: false }];
  const todo = rows.filter((item) => !item.done).length; /* sum-ok: a count of the setup rows this card was handed, not money; the server sends no count of them */
  return (
    `<h3 class="acc-lead" id="acc-lead" data-testid="acc-lead">${tx('Before your books start')}</h3>` +
    `<ol class="acc-steps" data-testid="acc-steps" aria-labelledby="acc-lead">` +
    `<li class="acc-step" data-testid="acc-step-country" data-done="0"><div class="acc-head"><b>${tx('Country setup')}</b><span class="acc-state">${tx('To do')}</span></div>` +
    `<p>${todo ? esc(tx('Answer these in Country setup.')) : esc(tx('Save Country setup once to confirm.'))}</p>` +
    `<ul class="acc-items" data-testid="acc-items">${rows.map(setupItemHTML).join('')}</ul>` +
    `<a class="act" data-testid="acc-country-setup" href="/settings.html#/country">${tx('Open Country setup')}</a></li>` +
    `<li class="acc-step" data-testid="acc-step-switch" data-done="0"><div class="acc-head"><b>${tx('Switch on your books')}</b><span class="acc-state">${tx('Waiting')}</span></div>` +
    `<p id="acc-switch-why" data-testid="acc-switch-why">${tx('Finish Country setup first.')}</p>${switchButtonHTML(true)}</li></ol>` +
    (serverSentence && !rows.every((item) => String(serverSentence).toLowerCase().includes(String(item.label).toLowerCase())) ? `<p data-testid="acc-country-why">${esc(serverSentence)}</p>` : '') /* a sentence that only names the rows above is not said again */
  );
}
/* the Ledger is off: ONE card. The owner switches it on here (CBLedger — the same words, confirm and call as Settings and the
   index tile); anyone else is told whom to ask. opts.setupPending: the country setup is still to do, read from the server BEFORE the card
   is drawn (offCardChecked), so the checklist is up front and the button is never offered to be refused. opts.items: its questions. */
function offCard(opts) {
  ON = false;
  navPaint('');
  $('nav').innerHTML = '';
  const maySwitch = isOwner() && !(window.CBBooksActing && CBBooksActing.current()); /* FW-02: the switch is the firm's own; a client's books are switched on by its owner */
  const pending = maySwitch && opts && opts.setupPending;
  card(
    `<h2 data-testid="acc-off">${tx('Accounts is not switched on')}</h2>` +
      (pending
        ? stepsHTML(opts.why, opts.items)
        : maySwitch
          ? switchButtonHTML(false)
          : `<p data-testid="acc-ask-owner">Ask the owner to switch it on</p>`)
  );
  const node = $('switchOn');
  if (node && !pending) node.onclick = () => switchOnRun(node);
}
/** W-RH1-P1-9: a PRACTICE's own books are off (its work is People and Clients, not Accounts): its own card, the Switch on kept below for the firm's own books; never while acting for a client */
function practiceOffCard() {
  ON = false;
  navPaint('');
  $('nav').innerHTML = '';
  card(`<h2 data-testid="acc-off">${tx("Your firm's own books are not switched on")}</h2><p data-testid="acc-practice">${tx('Your clients\' books open from Clients. Add each accountant and auditor in People, then give them clients.')} <a class="act" data-testid="acc-practice-people" href="/employees.html">${tx('People')}</a> <a class="act" data-testid="acc-practice-clients" href="/network.html">${tx('Clients')}</a></p>${isOwner() ? switchButtonHTML(false) : ''}`);
  const node = $('switchOn');
  if (node) node.onclick = () => switchOnRun(node);
}
/** the owner pressed Switch on: confirm, call, then start again — asking the server, since the avatar's memory still says off (W-10) */
function switchOnRun(node) {
  CBLedger.run(true, {
    ask: confirmAsk,
    working: () => {
      node.disabled = true;
      node.textContent = 'Working…';
    },
    call: (on) => CBLedger.call({ api: api }, on),
    done: () => {
      FRESH_LEDGER = true;
      return start();
    },
    failed: (e) => switchFailed(e, node)
  });
}
/** the switch was refused (only when the setup changed after the page read it): a country setup still to do is the checklist, never a toast; anything else is said in a toast and the button comes back */
function switchFailed(e, node) {
  if (e && e.status === 422 && e.data && e.data.code === 'COUNTRY_SETUP_PENDING') return offCardChecked(itemsFromMissing(e.data.missing), false, e.message || e.data.message || tx('Answer the Country setup questions first.'));
  node.disabled = false;
  node.textContent = 'Switch on';
  toast(tx('Could not switch it on.') + ' ' + friendlyErr(e));
}
function failedCard(failure) {
  card('<div id="retry" data-testid="acc-failed"></div>', true);
  CBShell.readFailed($('retry'), { what: tx('Accounts'), status: failure && failure.status, retryAfter: failure && failure.retryAfter, detail: failure && failure.status === 403 && failure.data ? failure.data.detail || failure.data.message : '', retry: () => start() });
}
/* ⭐ CS1: the country decides whether books may open here — a country with no pack (or no country, or the setup still to do) is SAID in the
   server's own sentence (engines regulation.status, 422 with a code), never the quiet 404 and never India's rules by default. The one button
   that fixes it is the Country setup step; a co-assist is told whom to ask. Selling and the rail still work. */
function countryCard(refusal) {
  ON = false;
  navPaint('');
  $('nav').innerHTML = '';
  const pending = refusal && refusal.code === 'COUNTRY_SETUP_PENDING';
  card(
    `<h2 data-testid="acc-country">${pending ? 'Country setup first' : 'No books here yet'}</h2>
    <p data-testid="acc-country-why">${esc((refusal && refusal.message) || '')}</p>` +
      (isOwner()
        ? `<a class="act" data-testid="acc-country-setup" href="/settings.html#/country">${pending ? 'Country setup' : 'See country setup'}</a>`
        : `<p data-testid="acc-ask-owner">Ask the owner</p>`)
  );
}
