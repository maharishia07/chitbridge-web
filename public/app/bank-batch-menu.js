/* app/bank-batch-menu.js — BATCH UPLOAD IN THE MENU: whether it is switched on, and how many batches are running.
 * ID        BKS055
 * OWNER     cb-finance
 * RISK      ui (read only)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNS      the endpoints of batch upload · window.BBAT { on, running, show(answer), ask() } · window.bsetOn (is Bank settings on: the server's answer, for its menu entry)
 * CALLED BY accounts-page-chrome.js (navPaint draws the entry only when BBAT.on, with the count) · bank-batch-page.js (show after each read)
 * FLOW      once the page's books are on → GET /bank/batches → on/off and the count; asked again every 5 s only while something is running
 */
'use strict';
if (typeof EP !== 'undefined') Object.assign(EP, {
  booksBankBatches: { m: 'GET', p: '/api/books/bank/batches' },
  booksBankBatchStart: { m: 'POST', p: '/api/books/bank/batches', idem: 'attempt' },
  booksBankBatchState: { m: 'POST', p: '/api/books/bank/batches/:id/state', idem: true }
});
(function (root) {
  var EVERY = 5000, timer = null, tries = 0;
  var BBAT = { on: false, running: 0 };
  /** the menu drawn again, the page on show still marked */
  function repaint() {
    var marked = document.querySelector('#nav .nav-btn.active');
    if (typeof navPaint === 'function') navPaint(marked ? marked.dataset.view : '');
  }
  /** what an answer of the list says; the menu is drawn again only when it changed */
  BBAT.show = function (answer) {
    var on = !!(answer && answer.on), running = (answer && answer.running) || 0;
    if (on !== BBAT.on || running !== BBAT.running) {
      BBAT.on = on;
      BBAT.running = running;
      repaint();
    }
    clearTimeout(timer);
    if (on && running) timer = setTimeout(BBAT.ask, EVERY);
  };
  /** one read, only for the count; a refusal (this seat may not see it) leaves the menu as it was */
  BBAT.ask = async function () {
    try {
      BBAT.show(await api('booksBankBatches', { query: { limit: 1 }, fresh: true }));
    } catch (failure) {
      /* said only where a count was on show: a seat that may not see batches is not told about them */
      if (BBAT.running && typeof toast === 'function') toast(cbRefusalSaid(failure, tx('The count of running uploads could not be read.')));
      if (typeof cbQuiet === 'function') cbQuiet('accounts: the count of running batches was not read', failure);
    }
  };
  /* the first ask waits for the page: its session, its books, then the menu */
  function first() {
    if (typeof ON !== 'undefined' && ON && typeof api === 'function' && document.querySelector('#nav .nav-btn')) return askParts();
    if (++tries < 30) setTimeout(first, 1000);
  }
  /** Bank settings: the server names the key only while the part is on, never a switch of this page's own */
  root.bsetOn = () => typeof CBMay !== 'undefined' && ![CBMay.WAITING, CB_MAY_FAILED].includes(CBMay.of('POST /bank-accounts').why);
  /** the parts of the menu that are on by the server's word, asked once the page is up, on whichever page it is. A seat the page already knows the server would refuse is not asked (books-acting: a tab it does not open, a seat that only reads) */
  function askParts() {
    var seat = root.CBBooksActing || { hides: () => false, seatRefusal: () => '' };
    if (typeof CBMay !== 'undefined' && !seat.hides('banksettings')) CBMay.read('bank').then(() => root.bsetOn() && repaint());
    return seat.seatRefusal() ? undefined : BBAT.ask();
  }
  root.BBAT = BBAT;
  /** the menu entry is left out until the server says batch upload is on */
  root.bbatNavHides = (id) => id === 'bankbatch' && !BBAT.on;
  /** the count of running uploads beside the entry */
  root.bbatNavCount = (id) => (id === 'bankbatch' && BBAT.running ? '<span class="bbat-dot" data-testid="nav-bbat-count">' + BBAT.running + '</span>' : '');
  setTimeout(first, 1500);
})(window);
