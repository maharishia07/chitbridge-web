/* catalogue-page.js — THE CATALOGUE PAGE'S OWN CODE: the frame, the three sections (Items, Categories, Import), the router and the shop read.
 * ID        CTG001
 * OWNER     cb-catalogue
 * RISK      plain
 * OWNS      SECTIONS · secOf · marked · paint · the CBFrame mount · the hashchange listener · the /me read that sets country and currency before CBCatalogueApp.mount
 * CALLED BY catalogue.html (<script src>, the page's last script: after cap-catalogue.js and sign-in-above.js)
 * FLOW      load → CBFrame.mount (skeleton) → no token → signInAbove · SESSION from the sign-in → api(me) → CBCatalogueApp.mount(host) · a hashchange repaints
 * CARD      storefront-and-catalogue/catalogue
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
(function () {
  var SECTIONS = [
    { k: 'items', label: 'Items', icon: 'M4 6h16M4 12h16M4 18h10' },
    { k: 'categories', label: 'Categories', icon: 'M3 7l9-4 9 4-9 4-9-4M3 12l9 4 9-4M3 17l9 4 9-4' },
    { k: 'import', label: 'Import', icon: 'M12 3v12M6 9l6 6 6-6M4 21h16' }
  ];
  /* FX-UX2: the head's CFG ran BEFORE shell.js loaded — asked again now (cb_api_base · localhost → :3000 · else CB_API — the one rule, shell.js apiBase) */
  if (window.CBShell && CBShell.apiBase) CFG.API_BASE = CBShell.apiBase() || CFG.API_BASE;
  var host = document.getElementById('cat'),
    frame = null,
    app = null;
  function secOf() {
    var h = (location.hash || '').replace(/^#\/?/, '').split(/[?&\/]/)[0];
    return SECTIONS.some(function (item) {
      return item.k === h;
    })
      ? h
      : 'items';
  }
  function marked(k) {
    if (frame && frame.skeleton) frame.skeleton.setActive(k);
    if (location.hash !== '#/' + k) {
      try {
        history.replaceState(null, '', '#/' + k);
      } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('catalogue: an optional read failed, the default applies', failure); }
    }
  }
  function paint(k) {
    if (app) app.show(k);
    else marked(k);
  }
  frame = CBFrame.mount({
    app: 'catalogue',
    kural: 'sales',
    work: host,
    skeleton: { name: 'Catalogue', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', sections: SECTIONS, active: secOf(), onSection: paint }
  });
  var sess = frame.session;
  if (!sess || !sess.token) {
    signInAbove(host, 'cat-signin'); /* sign-in-above.js: the one signed-out pane */
    return;
  }
  var person = CBOnePerson.who(sess);
  SESSION = {
    token: sess.token,
    role: sess.role,
    name: sess.name,
    entity: sess.entity,
    bridgeId: sess.bridgeId,
    entityId: person && person.ent,
    actorId: sess.role === 'actor' ? person && person.uid : null
  };
  window.addEventListener('hashchange', function () {
    paint(secOf());
  });
  /* the shop's own record first: its currency is the symbol beside every price, its country the pack whose words the form uses */
  api('me')
    .then(function (reply) {
      return (reply && reply.entity) || reply || {};
    })
    .catch(function (e) {
      cblog('warn', 'catalogue: the shop record could not be read — prices show the code, not the symbol: ' + ((e && e.message) || e));
      return {};
    })
    .then(function (shop) {
      SESSION.country = shop.country_code || shop.country || SESSION.country;
      SESSION.currency = shop.currency_code || shop.currency || SESSION.currency;
      app = CBCatalogueApp.mount(host, { me: shop, section: secOf(), onSection: marked });
    });
})();
