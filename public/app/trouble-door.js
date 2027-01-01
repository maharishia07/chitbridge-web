/* app/trouble-door.js — the small "Try trouble" button of the Bank page, on a test server in a test shop only.
 * ID        CMP096
 * OWNER     cb-structure
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/walks-and-the-e2e-harness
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
  /* the two server routes, called as every route is (api()); the trouble maker never disturbs a key that starts "trouble" */
  if (typeof EP !== 'undefined') Object.assign(EP, { troubleDoor: { m: 'GET', p: '/api/test/trouble' }, troubleCount: { m: 'POST', p: '/api/test/trouble/count' } });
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
    yes: '#cb_confirm [data-testid="confirm-ok"], [data-testid="bank-group-yes"]',
    asked: function () { return typeof BULK !== 'undefined' && BULK.run.length ? BULK.run.length : 1; },
    said: function () {
      var words = ['[data-testid="bank-bulk-summary"]', '[data-testid="bank-bulk-strip"]', '#toast'].map(function (where) { var found = document.querySelector(where); return found ? found.textContent.replace(/\s+/g, ' ').trim() : ''; });
      return words.filter(Boolean).join(' · ').slice(0, 300);
    },
    count: function (refs) {
      return api('troubleCount', { body: { refs: refs } }).catch(function (failure) {
        if (window.cbQuiet) window.cbQuiet('trouble:count', failure); /* shown as "not read" */
        return null;
      });
    }
  };
  /** the "Try trouble" button: shown on the Bank page, or while a run is on */
  function button() {
    var control = document.createElement('button');
    control.type = 'button';
    control.textContent = 'Try trouble';
    control.setAttribute('data-testid', 'try-trouble');
    control.setAttribute('data-cbsid', 'CMP096-B06');
    control.style.cssText = 'position:fixed;right:14px;bottom:56px;z-index:2147483000;border:1px solid var(--amber-i);background:var(--card);color:var(--amber-i);border-radius:20px;padding:6px 14px';
    control.addEventListener('click', function () { window.CBTrouble.open(); });
    /* an open payments window sits above the page: the button goes with it, bottom left, never over its presses.
       Only the window that holds the payment's own confirm press (BANK.yes): in any other window the button stays behind, on the page, where it covers nothing (it covered a rule's Save, 1 Jan 2027) */
    setInterval(function () {
      var onBank = bankAddress().any || window.CBTrouble.armed();
      var confirm = document.querySelector(BANK.yes), pay = confirm && confirm.closest('dialog[open]');
      var home = pay || document.body;
      control.style.left = pay ? '14px' : 'auto';
      control.style.right = pay ? 'auto' : '14px';
      if (control.parentNode !== home) home.appendChild(control);
      control.hidden = !onBank;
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
    kept = !!cbStoreRead('cb_trouble', null, { session: true, where: 'trouble-door' });
    if (asked || !LOCAL.test(location.hostname) || !(kept || bankAddress().any) || typeof SESSION === 'undefined' || !SESSION.token) return;
    asked = true;
    api('troubleDoor').then(load, function (failure) { if (!failure || !failure.status) asked = false; }); /* no answer at all: ask again */
  }
  window.addEventListener('hashchange', knock);
  window.addEventListener('popstate', knock);
  window.addEventListener('load', function () { setTimeout(knock, 2000); });
  document.addEventListener('click', function () { setTimeout(knock, 500); });
})();
