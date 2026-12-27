/* tasks-page.js — THE TASKS PAGE'S OWN CODE: the frame, the folders and the Disputes and Assist panes, the embed hand-off with the till, and the sign-in line.
 * ID        TKP001
 * OWNER     cb-orders
 * RISK      plain
 * OWNS      pane · start · openChit · openChitPage · renderApp · CB_TASKS_ENDED · the CBFrame mount · the embed token hand-off
 * CALLED BY tasks.html (<script src>, the page's last script, after cap-assist.js and sign-in-above.js)
 * FLOW      load → CBFrame.mount (skeleton) → no token → the sign-in alone (embedded: signInAbove) · token → pane(first) → CBTasks.mount · embed → ask the host for the token
 * CARD      01-rail-core-the-chit/tasks-page
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
(function () {
  var query = new URLSearchParams(location.search),
    embed = query.get('embed') === '1',
    view = query.get('view') || '',
    openId = query.get('open') || '';
  CFG.API_BASE = cbApiParam(query.get('api')) || (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || CFG.API_BASE;
  var host = document.getElementById('tk'),
    app = null,
    frame = null;
  if (embed) document.body.classList.add('embed');
  Object.assign(EP, CB_SHEET_EP, CB_THREAD_EP, CB_WORK_EP, CB_DISPUTE_EP, CB_ASSIST_EP);
  CBDispute.sheet = true; /* the chit sheet paints the dispute section on this page (T3) */
  var ICON = {
    tasks: 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
    orders_in: 'M12 3v12M6 9l6 6 6-6M4 21h16',
    orders_out: 'M12 21V9M6 15l6-6 6 6M4 3h16',
    done: 'M20 6L9 17l-5-5',
    disputes: 'M5 21V4M5 4h11l-2 4 2 4H5',
    assist: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z'
  };
  var EXTRA = [
    { k: 'disputes', label: 'Disputes' },
    { k: 'assist', label: 'Assist' }
  ]; /* T3: the work beside the folders */
  var shownPane = null, panes = { tk: document.getElementById('tk'), dp: document.getElementById('dp'), ca: document.getElementById('ca') },
    extraOn = {};
  /** a 401 from the API: the session is no longer good (core.js api() calls go() → this) */
  window.CB_TASKS_ENDED = function () {
    if (embed) start(null);
    else CBFrame.ended();
  };
  /** the bell's row opens THAT order HERE (REQUIREMENT §6; rail-bell.js presses openChit when the page has one) — the same sheet, over whichever folder is open */
  /** the sheet's "Open page" (ORD-62): the chit PAGE in CB CRM in its own tab - this page keeps its place; without it the sheet fell back to openChit and re-opened itself under Orders in */
  window.openChitPage = function (id) {
    if (id) location.href = chitPageHref(id);
  }; /* NAV-MAP §6 item 13: the same tab, Back returns */
  window.openChit = function (id) {
    if (!id) return;
    if (embed || (app && !panes.tk.hidden)) {
      if (app) app.open(String(id));
      return;
    }
    pane(CBTasks.VIEWS[0], String(id)); /* from Disputes / CB Assist (the sheet's Open page, the bell): the order's own sheet, in its folder */
  };
  /** the address bar names the section shown (?view=), so a reload and a shared link land on it */
  function followSectionInAddress(section) {
    try {
      var address = new URL(location.href);
      address.searchParams.set('view', section);
      history.replaceState(null, '', address.pathname + address.search + address.hash);
    } catch (e) {
      if (window.cblog) cblog('warn', 'tasks: the address bar could not follow the section — ' + e.message);
    }
  }
  /** one section at a time: a folder of the work (CBTasks), Disputes (CBDispute) or CB Assist (CBAssistReview) — each mounted when first asked for */
  function pane(k, nestedOpenId) {
    var isTask = CBTasks.VIEWS.indexOf(k) >= 0;
    panes.tk.hidden = !isTask;
    panes.dp.hidden = k !== 'disputes';
    panes.ca.hidden = k !== 'assist';
    shownPane = k; if (frame && frame.skeleton) frame.skeleton.setActive(k);
    followSectionInAddress(k);
    if (!SESSION.token) return;
    if (isTask) {
      if (!app) start(SESSION.token, null, k, nestedOpenId);
      else {
        app.show(k);
        if (nestedOpenId) app.open(nestedOpenId);
      }
      return;
    }
    if (extraOn[k]) return;
    extraOn[k] = true;
    if (k === 'disputes') CBDispute.mount(panes.dp);
    else CBAssistReview.mount(panes.ca);
  }
  /** RAIL-86: ?view=disputes&chit=<id> (the sheet's Dispute button on Accounts · Finance · CRM) opens that chit's sheet here, once - the address then forgets it */
  function openDisputeChit() {
    var chit = query.get('chit');
    if (!chit || view !== 'disputes' || !window.CBDispute || !CBDispute.open) return;
    query.delete('chit'); /* once */
    CBDispute.open({ chit_id: chit, raise: true }); /* FW24-D02: they pressed Dispute, so the form is open on landing */
    try {
      var here = new URL(location.href);
      here.searchParams.delete('chit');
      history.replaceState(null, '', here.pathname + here.search + here.hash);
    } catch (e) {
      if (window.cblog) cblog('warn', 'tasks: the address bar kept the chit - ' + e.message);
    }
  }
  /* open Tasks for this session: sign-in line when there is no token, else set the session and mount the tasks app into the page */
  function start(token, api, startView, openedId) {
    if (!token) {
      if (embed) signInAbove(host, 'tk-signin', 'Sign in first'); /* inside the till there is no window of its own; a page of its own shows the sign-in alone */
      return;
    }
    SESSION.token = token;
    if (api) CFG.API_BASE = api;
    app = CBTasks.mount(host, {
      token: token,
      base: CFG.API_BASE,
      embed: embed,
      view: startView || view,
      open: openedId || openId,
      onEnded: window.CB_TASKS_ENDED,
      onView: function (nestedV) {
        if (frame && frame.skeleton) frame.skeleton.setActive(nestedV);
      }
    });
  }
  if (!embed) {
    var tabs = (window.CBWorkflow ? CBWorkflow.tabs() : []).filter(function (item) {
      return CBTasks.VIEWS.indexOf(item.id) >= 0;
    });
    var first = CBTasks.VIEWS.indexOf(view) >= 0 || view === 'disputes' || view === 'assist' ? view : 'orders_in';
    frame = CBFrame.mount({
      app: 'tasks',
      kural: 'tasks',
      work: document.getElementById('tkw'),
      skeleton: {
        name: 'Tasks & Orders',
        icon: ICON.tasks,
        active: first,
        sections: [].concat(
          tabs.map(function (item) {
            return { k: item.id, label: item.label, icon: ICON[item.id] || ICON.tasks };
          }),
          EXTRA.map(function (extra) {
            return { k: extra.k, label: tx(extra.label), icon: ICON[extra.k] };
          })
        ) /* through the catalogue (walk-locale) */,
        onSection: function (k) { /* UNSAVED-LEAVE-2: typed words ask first; Stay puts the highlight back */
          if (window.CBUnsaved && shownPane) CBUnsaved.leave(function () { pane(k); }, function () { if (frame && frame.skeleton) frame.skeleton.setActive(shownPane); }); else pane(k);
        }
      }
    });
    /* a language pack loads after the frame is drawn and calls renderApp() when it lands (strings-*.js): the sidebar's words are said again
       through the catalogue then — the folders, Disputes · CB Assist, the name and Collapse (walk-locale counted them as plain English) */
    var WORDS = {};
    tabs.forEach(function (item) {
      WORDS[item.id] = item.label;
    });
    EXTRA.forEach(function (x) {
      WORDS[x.k] = x.label;
    });
    /** put the sidebar words (nav labels, brand name, collapse label) into the reader's language; the language pack calls it again when it lands */
    window.renderApp = function () {
      var side = document.getElementById('side');
      if (!side) return;
      Array.prototype.forEach.call(side.querySelectorAll('.nav-btn[data-sec]'), function (element) {
        var en = WORDS[element.getAttribute('data-sec')],
          target = element.querySelector('.label');
        if (!en || !target) return;
        target.textContent = tx(en);
        element.setAttribute('aria-label', tx(en));
      });
      var node = side.querySelector('.brand-name');
      if (node) node.textContent = tx('Tasks & Orders');
      var toggle = document.getElementById('toggleNav'),
        label = toggle && toggle.querySelector('.label');
      if (label) label.textContent = tx('Collapse');
    };
    if (frame.session) SESSION = Object.assign({}, SESSION, frame.session);
    if (!frame.token) {
      start(null);
      return;
    }
    SESSION.token = frame.token;
    document.addEventListener('cb:me', function (e) { if (e.detail && e.detail.country) SESSION.country = SESSION.country || e.detail.country; }); /* FW24-D07: the country pack's words here too (ABN, not "Tax number"), as on Accounts */
    pane(first);
    if (SESSION.country) openDisputeChit();
    else { document.addEventListener('cb:me', openDisputeChit, { once: true }); setTimeout(openDisputeChit, 2000); } /* FW24-D07: the sheet paints once, so it waits for the country's words */
    return;
  }
  /* embed: no frame. A host page (the till, signed in under its own shop-scoped store) is asked for its person's token over postMessage -
     kept in memory only, never stored - so the frame never acts as another shop's saved login. A host that does not answer: the browser's own saved session. */
  var ownToken = (CBFrame.session() || {}).token;
  if (!window.parent || window.parent === window) {
    start(ownToken);
    return;
  }
  var done = false;
  function give(t, api) {
    if (done) return;
    done = true;
    window.removeEventListener('message', heard);
    start(t, api);
  }
  function heard(e) {
    var m = e.data;
    if (e.source === window.parent && e.origin === location.origin && m && m.cb === 'host' && m.event === 'session')
      give(m.token || null, String(m.api || '').indexOf('http') === 0 ? m.api : null);
  }
  window.addEventListener('message', heard);
  window.parent.postMessage({ cb: 'tasks', event: 'need-session' }, location.origin);
  setTimeout(function () {
    give(ownToken || null);
  }, 2500);
})();
