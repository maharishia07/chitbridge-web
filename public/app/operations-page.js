/* operations-page.js — THE OPERATIONS PAGE'S OWN CODE: the frame, the two sections (Stock, Suppliers) and the router.
 * ID        OPS001
 * OWNER     cb-operations
 * RISK      plain
 * OWNS      SECTIONS · secOf · paint · the CBFrame mount · the hashchange and cb:me listeners
 * CALLED BY operations.html (<script src>, the last script: after cap-stock.js and cap-suppliers.js)
 * FLOW      load → CBFrame.mount (skeleton) → paint(section) → CBStock / CBSuppliers mount into #ops · a hashchange repaints
 * CARD      28-platform-and-operations/operations
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
'use strict';
(function () {
  if (window.CBShell && CBShell.apiBase) CFG.API_BASE = CBShell.apiBase() || CFG.API_BASE;
  var SECTIONS = [
    { k: 'stock', label: stockWord(), icon: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' },
    { k: 'suppliers', label: 'Suppliers', icon: 'M3 20V9l6 4V9l6 4V5h6v15zM7 17h2M12 17h2M17 17h2' }
  ];
  var host = document.getElementById('ops'),
    frame = null;
  function secOf() {
    var h = (location.hash || '').replace(/^#\/?/, '').split(/[?&]/)[0];
    return SECTIONS.some(function (item) {
      return item.k === h;
    })
      ? h
      : 'stock';
  }
  /** show section k: mark it active in the skeleton, keep the address bar on its hash, then load it */
  function paint(k) {
    if (frame && frame.skeleton) frame.skeleton.setActive(k);
    if (location.hash !== '#/' + k) {
      try {
        history.replaceState(null, '', '#/' + k);
      } catch (e) {
        if (typeof cblog === 'function') cblog('info', 'operations: hash not kept — ' + e.message);
      }
    }
    if (k === 'suppliers') CBSuppliers.mount(host);
    else CBStock.mount(host);
  }
  frame = CBFrame.mount({
    app: 'operations',
    work: host /* no kural: app/kurals.json has no operations route yet (picking one is the owner's) */,
    skeleton: {
      name: 'Operations',
      icon: 'M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
      sections: SECTIONS,
      active: secOf(),
      onSection: paint
    }
  });
  var sess = frame.session;
  if (!sess || !sess.token) {
    host.innerHTML = '<div class="empty" data-testid="ops-signin"><div class="t">Sign in above</div></div>';
    return;
  }
  SESSION = Object.assign({}, SESSION, { token: sess.token, role: sess.role, name: sess.name, entity: sess.entity, bridgeId: sess.bridgeId });
  window.addEventListener('hashchange', function () {
    paint(secOf());
  });
  /* NAMES-1: the shop's country (the one /me read) lands after the first paint — the Stock door and title become the country's word (Inventory for a US shop) */
  document.addEventListener('cb:me', function () {
    var word = stockWord(),
      btn = document.querySelector('[data-testid="skel-nav-stock"]'),
      label = btn && btn.querySelector('.label');
    if (label) {
      label.textContent = word;
      btn.setAttribute('aria-label', word);
    }
    CBStock.resay();
  });
  paint(secOf());
})();
