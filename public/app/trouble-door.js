/* app/trouble-door.js — the small "Try trouble" button of the Bank page, on a test server in a test shop only.
 * ID        CMP096
 * OWNER     cb-structure
 * RISK      security
 * OWNS      the three locks on the trouble maker: (1) a local or SIT host name, (2) the server's own yes (GET /api/test/trouble: a test server AND a shop marked is_test),
 *           (3) the file trouble-maker.js is named here and nowhere else, so no page loads it by itself · what the Bank page tells the trouble maker
 * CALLED BY accounts.html (<script src>, after core.js)
 * FLOW      the Bank page opens ──▶ host? ──▶ the server's yes? ──▶ load trouble-maker.js ──▶ use(the bank's parts and count) ──▶ the button
 */
'use strict';
(function () {
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|([a-z0-9-]+\.)+sslip\.io)$/; /* a SIT box answers as staging.1-2-3-4.sslip.io */
  var asked = false;
  function call(path, options) {
    return fetch(CFG.API_BASE + path, Object.assign({ cache: 'no-store' }, options, { headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + SESSION.token }, actingHeaders()) }));
  }
  /** 150 made-up bank lines as a file: two parts */
  function sample() {
    var day = new Date().toISOString().slice(0, 10), rows = ['Date,Description,Amount'];
    for (var i = 1; i <= 150; i++) rows.push(day + ',Sample shop ' + String(i).padStart(3, '0') + ',-' + (10 + i) + '.00');
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    link.download = 'sample-150-lines.csv';
    link.click();
  }
  var BANK = {
    parts: ['booksEventsBatch', 'booksEventPost', 'booksPayRecord'],
    partSize: 100,
    sample: sample,
    yes: '[data-testid="bank-group-accept"], [data-testid="bank-group-yes"], [data-testid="bank-bulk-add"]',
    asked: function () { return typeof BULK !== 'undefined' && BULK.run.length ? BULK.run.length : 1; },
    said: function () {
      var found = document.querySelector('[data-testid="bank-bulk-summary"], [data-testid="bank-bulk-strip"], #toast');
      return found ? found.textContent.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    },
    count: function (refs) {
      return call('/api/test/trouble/count', { method: 'POST', body: JSON.stringify({ refs: refs }) }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; });
    }
  };
  function button() {
    var one = document.createElement('button');
    one.type = 'button';
    one.textContent = 'Try trouble';
    one.setAttribute('data-testid', 'try-trouble');
    one.setAttribute('data-cbsid', 'CMP096-B06');
    one.style.cssText = 'position:fixed;right:14px;bottom:56px;z-index:2147483000;border:1px solid #7a2e0e;background:#fff;color:#7a2e0e;border-radius:20px;padding:6px 14px';
    one.addEventListener('click', function () { window.CBTrouble.open(); });
    /* an open payments window sits above the page: the button goes with it */
    setInterval(function () {
      var onBank = /^#bank/.test(location.hash) || window.CBTrouble.armed();
      var home = document.querySelector('dialog[open]:not([id^="trouble"])') || document.body;
      if (one.parentNode !== home) home.appendChild(one);
      one.hidden = !onBank;
    }, 1000);
  }
  function load() {
    var script = document.createElement('script');
    script.src = '/app/trouble-maker.js';
    script.onload = function () {
      window.CBTrouble.use(BANK);
      button();
    };
    document.head.appendChild(script);
  }
  function knock() {
    var kept = false;
    try { kept = !!sessionStorage.getItem('cb_trouble'); } catch (failure) { kept = false; }
    if (asked || !LOCAL.test(location.hostname) || !(kept || /^#bank/.test(location.hash)) || typeof SESSION === 'undefined' || !SESSION.token) return;
    asked = true;
    call('/api/test/trouble').then(function (r) { if (r.ok) load(); }, function () { asked = false; });
  }
  window.addEventListener('hashchange', knock);
  window.addEventListener('popstate', knock);
  window.addEventListener('load', function () { setTimeout(knock, 2000); });
  document.addEventListener('click', function () { setTimeout(knock, 500); });
})();
