/* app/bank-batch-menu.js — BATCH UPLOAD IN THE MENU: whether it is switched on, and how many batches are running.
 * ID        BKS055
 * OWNER     cb-finance
 * RISK      ui (read only)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNS      the endpoints of batch upload · window.BBAT { on, running, show(answer), ask(), forget() } · window.bsetOn (is Bank settings on: the server's answer, for its menu entry)
 *           the server's last answer for both, kept on this device for this sign-in, shop and acting seat, so a refresh draws the whole menu at once (the owner, 1 Jan 2027)
 * CALLED BY accounts-page-chrome.js (navPaint draws the entry only when BBAT.on, with the count) · bank-batch-page.js (show after each read)
 * FLOW      the menu is drawn from the kept answer → as soon as the session and the menu stand: GET /bank/batches → on/off and the count, corrected where it differs; again every 5 s only while something is running
 *           ⭐ only the menu: the server still refuses what is not allowed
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
  var KEY = 'cb_menu_parts', heard = { batch: false, settings: false };
  /** this sign-in, this shop, this acting seat, as a short mark: the token itself is never kept twice; '' before the session stands */
  function seatMark() {
    var session = typeof SESSION !== 'undefined' && SESSION ? SESSION : {};
    if (!session.token) return '';
    var acting = root.CBBooksActing && root.CBBooksActing.current && root.CBBooksActing.current();
    var said = session.token + '>' + session.entityId + '>' + ((acting && acting.store && acting.store.id) || ''), mark = 0;
    for (var at = 0; at < said.length; at++) mark = (Math.imul(mark, 31) + said.charCodeAt(at)) | 0; /* sum-ok: a mark of a text, no money */
    return String(mark);
  }
  /** what the server last said to this very seat; {} for anyone else */
  function kept() {
    var mine = seatMark();
    var record = mine && typeof root.cbStoreRead === 'function' ? root.cbStoreRead(KEY, null, { json: true, where: 'menu-parts' }) : null;
    return record && record.who === mine ? record : {};
  }
  function keep(part, on) {
    var mine = seatMark(), record = kept();
    if (!mine || typeof root.cbStoreWrite !== 'function') return;
    record.who = mine;
    record[part] = on;
    root.cbStoreWrite(KEY, JSON.stringify(record));
  }
  BBAT.forget = function () {
    if (typeof root.cbStoreWrite === 'function') root.cbStoreWrite(KEY, null);
  };
  /** is the batch entry on show: the server's answer once heard, until then the kept one */
  var batchShown = function () { return heard.batch ? BBAT.on : kept().batch === true; };
  /** the menu drawn again, the page on show still marked */
  function repaint() {
    var marked = document.querySelector('#nav .nav-btn.active');
    if (typeof navPaint === 'function') navPaint(marked ? marked.dataset.view : '');
  }
  /** what an answer of the list says; the menu is drawn again only when it changed */
  BBAT.show = function (answer) {
    var on = !!(answer && answer.on), running = (answer && answer.running) || 0;
    var changed = on !== batchShown() || running !== BBAT.running;
    heard.batch = true;
    BBAT.on = on;
    BBAT.running = running;
    keep('batch', on);
    if (changed) repaint();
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
  /* the first ask waits only for the page: its session, its books, its menu */
  function first() {
    if (typeof ON !== 'undefined' && ON && typeof api === 'function' && document.querySelector('#nav .nav-btn')) return askParts();
    if (++tries < 300) setTimeout(first, 100);
  }
  /** the server's word on Bank settings: it names the key only while the part is on, never a switch of this page's own */
  var settingsWhy = function () { return typeof CBMay === 'undefined' ? '' : CBMay.of('POST /bank-accounts').why; };
  var settingsNamed = function () { return typeof CBMay !== 'undefined' && ![CBMay.WAITING, CB_MAY_FAILED].includes(settingsWhy()); };
  root.bsetOn = function () { return settingsNamed() || (!heard.settings && kept().settings === true); };
  /** what the read said about Bank settings, kept; a read that failed says nothing and the menu stays as it was */
  function settingsRead() {
    if (settingsWhy() === CB_MAY_FAILED) return;
    var shown = kept().settings === true, on = settingsNamed();
    heard.settings = true;
    keep('settings', on);
    if (on || shown) repaint();
  }
  /** the parts of the menu that are on by the server's word, asked once the page is up, on whichever page it is. A seat the page already knows the server would refuse is not asked (books-acting: a tab it does not open, or no books at all) */
  function askParts() {
    var seat = root.CBBooksActing || { hides: () => false, seatRefusal: () => '' };
    if (typeof CBMay !== 'undefined' && !seat.hides('banksettings')) CBMay.read('bank').then(settingsRead);
    return seat.seatRefusal() ? undefined : BBAT.ask();
  }
  root.BBAT = BBAT;
  /** the menu entry is left out until the server says batch upload is on */
  root.bbatNavHides = (id) => id === 'bankbatch' && !batchShown();
  /** the count of running uploads beside the entry */
  root.bbatNavCount = (id) => (id === 'bankbatch' && BBAT.running ? '<span class="bbat-dot" data-testid="nav-bbat-count">' + BBAT.running + '</span>' : '');
  setTimeout(first, 0);
})(window);
