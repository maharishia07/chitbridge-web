/* app/phone-menu.js — FW-08 / V-07: at phone width the rail's one toggle (#toggleNav) reads "Menu" and opens/closes the area list with its words (app/phone-menu.css).
   OWNS: the phone Menu button's word and its open state (.mn-open on #side). CALLED BY: accounts.html, finance.html, crm.html. Above 760 it does nothing (the page's own rail toggle stays). */
(function () {
  var phone = window.matchMedia('(max-width:760px)');
  function side() { return document.getElementById('side'); }
  function toggle() { return document.getElementById('toggleNav'); }
  /** the toggle's word at each width: "Menu" on a phone, the page's own "Collapse" above it */
  function word() {
    var label = toggle() && toggle().querySelector('.label');
    if (!label) return;
    if (phone.matches) { label.dataset.was = label.dataset.was || label.textContent; label.textContent = typeof window.tx === 'function' ? window.tx('Menu') : 'Menu'; }
    else if (label.dataset.was) label.textContent = label.dataset.was;
  }
  function paint(open) {
    side().classList.toggle('mn-open', open);
    toggle().setAttribute('aria-expanded', String(open));
    toggle().setAttribute('aria-label', typeof window.tx === 'function' ? window.tx('Menu') : 'Menu');
  }
  document.addEventListener('click', function (event) {
    if (!phone.matches || !side() || !toggle()) return;
    if (event.target.closest('#toggleNav')) { event.stopImmediatePropagation(); paint(!side().classList.contains('mn-open')); return; }
    if (event.target.closest('#nav .nav-btn')) paint(false); /* a pick closes the menu; the page's own handler still runs */
  }, true);
  function start() { word(); if (phone.matches && toggle()) paint(false); }
  if (phone.addEventListener) phone.addEventListener('change', function () { word(); if (side()) side().classList.remove('mn-open'); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
