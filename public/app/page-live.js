/* app/page-live.js — the ONE way a page that shows a books figure paints again when the shop's data changed, here or in another tab
   ID        CMP070
   OWNER     cb-platform
   OWNS      CBLive (attach · wrote · check) · the BroadcastChannel "cb-data-changed" · the quiet watermark watch · the one "Updated, refresh" notice
   FLOW      a saved write (core.js apiOnce) → wrote() → the channel → every OTHER tab of this shop repaints · a change from another device → the visible tab asks GET /chits/pulse → moved → repaint · a tab back in view asks once
   CARD      28-platform-and-operations/page-live
   RISK      plain
   CALLED BY accounts.html, finance.html, crm.html (one CBLive.attach line in each page's own script)
*/
'use strict';
/**
 * ⭐ FW7-01 (Fable walk 7, 23 Dec): five tabs on one shop, a sale, receipts, a bill and its payment — 0 of 20 reads moved without a refresh. The push and the 20 s poll live on app.html only
 * (core.js cbPushStart · app.html autoRefresh); accounts, finance and CRM had no listener. This is the SAME watermark (GET /chits/pulse, opaque, three indexed reads) read by every page, not a second mechanism.
 *
 * ⚠️ THE RULES
 *   · the page repaints through its OWN load function (bkTab(BK.tab), finLoad(true), crmLoad(true)), never location.reload: scroll and a half-typed form survive.
 *   · a form being edited (CBUnsaved dirty, a focused field, an open sheet) is NEVER overwritten: the notice "Updated, refresh" shows, one tap repaints.
 *   · nothing is asked while the tab is hidden or offline; one ask when it returns. The poll is the safety net for another device (60 s), one cheap read, only while the tab is visible.
 *   · a write in THIS tab already repaints itself; the channel never echoes to the sender, and its own write re-baselines the watermark.
 */
var CBLive = (function () {
  var CHANNEL = 'cb-data-changed';
  var POLL_MS = 60 * 1000;
  var BACK_MS = 15 * 1000; /* coming back into view asks only when the last ask is older than this */
  var DEBOUNCE_MS = 700; /* a burst of writes (a bill and its payment) is ONE repaint */
  var QUIET_KEYS = { eventsTicket: 1, pulse: 1 }; /* writes that are not shop data */
  var state = { cfg: null, chan: null, timer: null, mark: null, lastAsk: 0, stale: false };
  /** an optional step failed: logged, and the person sees nothing different (the next change tries again) */
  function quiet(where, failure) {
    if (typeof cbQuiet === 'function') cbQuiet('live: ' + where, failure);
  }
  function shop() {
    try {
      var held = window.CBOnePerson && CBOnePerson.stored && CBOnePerson.stored();
      return (held && held.ent) || '';
    } catch (failure) {
      quiet('the shop of this tab is unknown', failure);
      return '';
    }
  }
  function channel() {
    if (state.chan || typeof BroadcastChannel === 'undefined') return state.chan;
    try {
      state.chan = new BroadcastChannel(CHANNEL);
      state.chan.onmessage = function (event) {
        var heard = (event && event.data) || {};
        if (heard.ent && shop() && heard.ent !== shop()) return; /* another shop in this browser: not mine */
        changed();
      };
    } catch (failure) {
      quiet('no channel in this browser', failure);
      state.chan = null;
    }
    return state.chan;
  }
  /** a write was SAVED in this tab (core.js apiOnce): tell the shop's other tabs; this tab repaints itself the way it always did */
  function wrote(key, reply) {
    if (QUIET_KEYS[key] || (reply && reply.queued)) return; /* not shop data, or only queued offline: nothing was saved yet */
    state.mark = null; /* this tab's own write moves the watermark: re-baseline, no echo repaint */
    var line = channel();
    if (!line) return;
    try {
      line.postMessage({ ent: shop(), key: String(key || ''), at: Date.now() });
    } catch (failure) {
      quiet('the other tabs could not be told', failure);
    }
  }
  /** something changed (the channel, the watermark, coming back): paint when the tab is in view and idle, else wait */
  function changed() {
    state.stale = true;
    if (!state.cfg || document.hidden) return; /* a hidden tab repaints when it returns */
    clearTimeout(state.timer);
    state.timer = setTimeout(settle, DEBOUNCE_MS);
  }
  /** is something being edited here? A form that moved, a field with focus, an open sheet — none is ever repainted over */
  function busy() {
    try {
      if (window.CBUnsaved && CBUnsaved.isDirty && CBUnsaved.isDirty()) return true;
      var held = document.activeElement;
      if (held && /^(INPUT|TEXTAREA|SELECT)$/.test(held.tagName)) return true;
      return !!document.querySelector('dialog[open], #modalhost:not(:empty)');
    } catch (failure) {
      quiet('could not tell whether a form is open', failure);
      return false;
    }
  }
  function settle() {
    if (!state.stale || !state.cfg || document.hidden) return;
    if (busy()) return notice();
    paint();
  }
  /** repaint through the page's own load function, keeping the scroll */
  function paint() {
    state.stale = false;
    clearNotice();
    var page = document.scrollingElement ? document.scrollingElement.scrollTop : 0;
    var box = document.getElementById('content');
    var inner = box ? box.scrollTop : 0;
    var keep = function () {
      if (box) box.scrollTop = inner;
      if (document.scrollingElement) document.scrollingElement.scrollTop = page;
    };
    try {
      var done = state.cfg.repaint();
      if (done && done.then) done.then(keep, keep);
      else setTimeout(keep, 0);
    } catch (failure) {
      quiet('the repaint failed', failure);
    }
  }
  function clearNotice() {
    var node = document.getElementById('cb_live_notice');
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }
  /** THE one notice: data moved while something was being edited; one tap paints it */
  function notice() {
    if (document.getElementById('cb_live_notice')) return;
    var node = document.createElement('div');
    node.id = 'cb_live_notice';
    node.setAttribute('role', 'status');
    node.setAttribute('data-testid', 'live-notice');
    node.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;background:var(--ink,#222);color:var(--bg,#fff);padding:8px 14px;border-radius:8px;font-size:14px;display:flex;gap:12px;align-items:center';
    var words = document.createElement('span');
    words.textContent = typeof tx === 'function' ? tx('Updated, refresh') : 'Updated, refresh';
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = typeof tx === 'function' ? tx('Refresh') : 'Refresh';
    button.setAttribute('data-testid', 'live-refresh');
    button.onclick = paint;
    node.appendChild(words);
    node.appendChild(button);
    document.body.appendChild(node);
  }
  /** may this tab ask the server now? signed in, in view, online */
  function canAsk() {
    if (!state.cfg || document.hidden || !window.api) return false;
    if (typeof SESSION === 'undefined' || !SESSION || !SESSION.token) return false;
    return !(window.CBOffline && window.CBOffline.online && !window.CBOffline.online());
  }
  /** one cheap ask: has the shop's watermark moved? (the existing GET /chits/pulse; null = cannot tell = no repaint, the next tick tries again) */
  async function check(force) {
    if (!canAsk()) return;
    if (!force && Date.now() - state.lastAsk < BACK_MS) return;
    state.lastAsk = Date.now();
    try {
      var reply = await api('pulse');
      var watermark = reply && reply.w;
      if (!watermark) return;
      if (state.mark !== null && state.mark !== watermark) changed();
      state.mark = watermark;
    } catch (failure) {
      quiet('the watermark could not be read', failure);
    }
  }
  function onVisible() {
    if (document.hidden) return;
    if (state.stale) settle();
    check(false);
  }
  /** a page names ITS OWN existing load function: CBLive.attach({ repaint: () => finLoad(true) }) */
  function attach(options) {
    if (state.cfg) return;
    state.cfg = options;
    channel();
    document.addEventListener('visibilitychange', onVisible);
    setInterval(function () {
      check(true);
    }, POLL_MS);
    setTimeout(function () {
      check(true); /* the first reading (once the page has signed in): nothing to compare yet */
    }, 5000);
  }
  return { attach: attach, wrote: wrote, check: check };
})();
if (typeof window !== 'undefined') window.CBLive = CBLive;
