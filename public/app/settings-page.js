/* settings-page.js — THE SETTINGS PAGE'S OWN CODE (moved out of settings.html's inline script, 20 Dec 2026)
 * ID        SET001
 * OWNER     cb-settings
 * RISK      settings
 * OWNS      THE SETTINGS PAGE'S OWN CODE: the section menu (Country · Your business · Your identity · Print · Counters · Connectors · Policy · Plan · Account · New shop), the address-bar section, the unsaved-work guard on a section change, the frame mount and the session read
 * CALLED BY settings.html (<script src>, after cap-print.js, the page's last script)
 * FLOW      load → the page boots → CBFrame.mount → the section paints through the cap files below it: CBCountry · CBShop · CBPrint · CBSettings · CBRegistration
 * CARD      28-platform-and-operations/settings
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: it runs once, at load, exactly as when it sat inline (an IIFE: nothing else calls it).
 */
'use strict';
(function () {
  /* SET-WALK1 · W28(a): Country setup is the FIRST Settings screen (and the landing one) — money, year, tax, time zone before anything else */
  var SECTIONS = [
    { k: 'country', label: 'Country', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18' },
    { k: 'shop', label: 'Your business', icon: 'M3 10l9-6 9 6M5 10v10h14V10M9 20v-6h6v6' },
    /* SET-96: "Your identity" (legal name, ABN, address) is named in the menu, as Xero's Organisation details is: the same page as Your business, opened on that block */
    { k: 'identity', label: 'Your identity', icon: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0' },
    /* W27: what prints on the bill — the bill's signature, previewed live by the one renderer (app/cap-print.js) */
    { k: 'print', label: 'Print setup', icon: 'M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z' },
    /* T3-SETTINGS: the workshop's Integrations, Business rules and Usage, as CBList sections (app/cap-settings.js) */
    { k: 'counters', label: 'Counters', icon: 'M8 15a4 4 0 1 1 3.9-5H21v3h-2v2h-3v-2h-4.1A4 4 0 0 1 8 15' },
    { k: 'connectors', label: 'Connectors', icon: 'M4 8h14l-3-3M20 16H6l3 3' },
    { k: 'policy', label: 'Policy', icon: 'M5 21V4h12l-2 4 2 4H5' },
    { k: 'plan', label: 'Plan & usage', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 3' },
    /* T3-P4-ACCOUNT: where you are signed in · keys for other systems (a door to the one list) · the papers the shop keeps (the vault, every section) */
    { k: 'account', label: 'Account', icon: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0' }
  ];
  /* ⭐ New shop (SET3 · FX-UX2): the sign-in window's "New shop? Register" opens HERE — a customer never enters the workshop (INDEX-NOT-APP.md).
     A public section: no sign-in window over it (signin:false; the avatar's Sign in goes to Home's), the only section in the sidebar, and
     the SAME form app.html #/register paints (app/register-form.js). Verified → the session is kept as the sign-in window keeps it → Home. */
  /* ⚠️ FX-UX2: the head's CFG ran BEFORE shell.js loaded, so CBShell.apiBase was never asked and a local stack's page wrote to the deploy's api.
     Asked again here, now that the shell is loaded (cb_api_base · localhost → :3000 · else CB_API — the one rule, shell.js apiBase). */
  if (window.CBShell && CBShell.apiBase) CFG.API_BASE = CBShell.apiBase() || CFG.API_BASE;
  var NEW = { k: 'new', label: 'New shop', icon: 'M12 5v14M5 12h14' };
  var isNew = /^#\/?new\b/.test(location.hash || '');
  if (isNew) {
    SECTIONS = [NEW];
    document.title = window.tx ? tx('Register your business') : 'Register your business'; /* W-45 */
  }
  var host = document.getElementById('set'),
    frame = null;
  /** the section named by the address bar, or 'country' (the landing section) when the name is not one of ours */
  function secOf() {
    var h = (location.hash || '').replace(/^#\/?/, '').split(/[?&]/)[0];
    return SECTIONS.some(function (item) {
      return item.k === h;
    })
      ? h
      : 'country';
  }
  /** the verify answer → the apps' session (cb_sess, CBSignin.sessionOf — the one reading), claimed for this browser (CBOnePerson) → Home */
  function registered(r) {
    /* STD2: kept by the sign-in window's own writer (CBSignin.keepSession — cb_sess with `duty`, then CBOnePerson.claim), never a second copy here */
    CBSignin.keepSession({}, CBSignin.sessionOf(r));
    location.href = afterRegister();
  }
  /** where a new shop goes: Home; one that came through the workshop goes on as before (a paired device to its till, else Country setup) */
  function afterRegister() {
    if (!/[?&]from=workshop/.test(location.search)) return '/';
    var paired = false;
    try { paired = !!String(localStorage.getItem('cb_till_key') || '').trim(); } catch (failure) {
      if (window.cbQuiet) cbQuiet('settings:till', failure);
    }
    return paired ? '/app.html#/app' : '/app.html#/country';
  }
  var shown = null;
  /** set the address bar to a section (no history entry); a browser that refuses is logged — the screen still shows the right section */
  function setAddress(section) {
    try {
      history.replaceState(null, '', '#/' + section);
    } catch (err) {
      if (window.cbQuiet) cbQuiet('settings:setAddress', err);
    }
  }
  /* W24: a move between sections asks first when something typed is not saved (CBUnsaved, accounts-shell.js) — Stay puts the address back */
  function paint(k) {
    if (shown && shown !== k && window.CBUnsaved)
      return CBUnsaved.leave(
        function () {
          paintNow(k);
        },
        function () {
          if (frame && frame.skeleton) frame.skeleton.setActive(shown);
          setAddress(shown);
        }
      );
    paintNow(k);
  }
  /* mount the named section into the host: the register form, a Settings list section, Country, Print, or Your business */
  function mountSection(section) {
    if (section === 'new') CBRegistration.mount(host, registered);
    else if (CBSettings.SECTIONS.indexOf(section) >= 0) CBSettings.mount(host, section);
    else if (section === 'country')
      CBCountry.mount(host, function () {
        location.hash = '#/shop';
      });
    else if (section === 'print') CBPrint.mount(host);
    else CBShop.mount(host, { focus: section === 'identity' ? 'identity' : '' });
  }
  /* paint the named section into the page now: reset the unsaved guard, set the address and the side bar, then mount the section */
  function paintNow(section) {
    shown = section;
    if (window.CBUnsaved) CBUnsaved.reset();
    if (frame && frame.skeleton) frame.skeleton.setActive(section);
    if (location.hash !== '#/' + section) setAddress(section);
    host.innerHTML = '';
    host.classList.toggle('wide', CBSettings.SECTIONS.indexOf(section) >= 0 || section === 'print');
    host.classList.toggle('reg', section === 'new');
    mountSection(section);
  }
  /* requirement 23: a visitor registering who is not signed in sees the form, no side menu */
  var visitor = isNew && !CBFrame.session();
  frame = CBFrame.mount({
    app: 'settings',
    kural: 'settings',
    deepLink: true, /* T3: an ended session shows the plain sign-in window, no register door */
    work: host,
    signin: isNew ? false : undefined,
    /* W-45: a visitor registering is not in Settings — the page, the bar's name and the side's name say "Register" (an empty manifest: the settings entry would name it again) */
    title: isNew ? { icon: '＋', name: 'Register' } : undefined,
    manifest: isNew ? { entries: [] } : undefined,
    skeleton: {
      off: visitor /* no side menu for a visitor */,
      name: isNew ? 'Register' : 'Settings',
      icon: 'M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3a1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8a1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1',
      sections: SECTIONS,
      active: secOf(),
      onSection: paint
    }
  });
  if (isNew) return paint('new');
  var sess = frame.session;
  if (!sess || !sess.token) return; /* the shell's one sign-in window is the screen (page-frame.js takes the menu and the work away) */
  var signedIn = CBOnePerson.who(sess);
  SESSION = {
    token: sess.token,
    role: sess.role,
    name: sess.name,
    entity: sess.entity,
    bridgeId: sess.bridgeId,
    entityId: signedIn && signedIn.ent,
    actorId: sess.role === 'actor' ? signedIn && signedIn.uid : null,
    jti: sess.jti || null,
    device_id: sess.device_id || null,
    surface: sess.surface || null,
    exp: sess.exp || null
  }; /* W18: this device's own sign-in, painted when the server's list is older than it */
  window.addEventListener('hashchange', function () {
    paint(secOf());
  });
  paint(secOf());
})();
