/* network-page.js — THE NETWORK PAGE'S OWN CODE: the frame with its four sections, the old shop-link redirect, and the member app's mount.
 * ID        NET001
 * OWNER     cb-network
 * RISK      plain
 * OWNS      the page start (the ?bridge= redirect to network-shop.html · the CBFrame mount with the sideSections · the renderApp word refresh · CBNetworkApp.mount)
 * CALLED BY network.html (<script src>, the page's last script: after network-books.js, network-app.js and sign-in-above.js)
 * FLOW      load → ?bridge= → redirect · CBFrame.mount (skeleton) → no token → signInAbove · CBNetworkApp.mount(host) → a section tap → app.go(k)
 * CARD      04-network/network-app-member-view
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE.
 */
'use strict';
(function () {
  var query = new URLSearchParams(location.search);
  /* the old public link (network.html?bridge=…) keeps working: the shopfront moved to network-shop.html */
  if (query.get('bridge')) {
    location.replace('/network-shop.html' + location.search);
    return;
  }
  var API = cbApiParam(query.get('api')) || (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || window.CB_API;
  var host = document.getElementById('nw');
  var sideSections = [];
  /* a language pack lands after the first paint and calls renderApp(): the menu's words go through the catalogue again (walk-locale: "Who can see my books") */
  window.renderApp = function () {
    sideSections.forEach(function (item) {
      var button = document.querySelector('.nav-btn[data-sec="' + item.k + '"]'),
        word = typeof tx === 'function' ? tx(item.label) : item.label;
      if (!button) return;
      button.setAttribute('aria-label', word);
      var span = button.querySelector('.label');
      if (span) span.textContent = word;
    });
  };
  var app,
    frame = CBFrame.mount({
      app: 'network',
      kural: 'network',
      deepLink: true, /* T3: an ended session shows the plain sign-in window, no register door */
      work: host,
      skeleton: {
        name: 'Network',
        icon: 'M12 5a2 2 0 1 0 0 .01M5 19a2 2 0 1 0 0 .01M19 19a2 2 0 1 0 0 .01M12 7v5M12 12l-6 5M12 12l6 5',
        active: /^#(books|asks|add)$/.test(location.hash) ? 'books' : 'mine' /* the Accounts door lands here (#books) */,
        sections: sideSections = [
          { k: 'mine', label: 'My network', icon: 'M12 5a2 2 0 1 0 0 .01M5 19a2 2 0 1 0 0 .01M19 19a2 2 0 1 0 0 .01M12 7v5M12 12l-6 5M12 12l6 5' },
          { k: 'offers', label: 'Offers', icon: 'M20 12l-8 8-8-8V4h8zM8.5 8.5h.01' },
          { k: 'design', label: 'Design', icon: 'M4 20l4-1 11-11-3-3L5 16zM14 7l3 3' },
          { k: 'books', label: 'Who can see my books', icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 .01' }
        ],
        onSection: function (k) {
          if (app) app.go(k);
        }
      }
    });
  if (!frame.token) {
    signInAbove(host, 'nw-signin'); /* sign-in-above.js: the one signed-out pane */
    return;
  }
  app = CBNetworkApp.mount(host, {
    token: frame.token,
    base: API,
    sidebar: true,
    view: location.hash === '#asks' ? 'asks' : location.hash === '#add' ? 'add' : undefined /* the Home card's door: the requests */,
    tab: /^#(books|asks|add)$/.test(location.hash) ? 'books' : 'mine',
    onEnded: function (said) {
      CBFrame.ended(said);
    }
  });
})();
