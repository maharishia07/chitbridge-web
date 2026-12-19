/**
 * e2e/lib/press-rec.cjs — THE PRESS RECORDER: what a walk really pressed, filled and opened (MAP-new-1, the owner 14 Dec 2026).
 * OWNS      attach(context, getStep) · make(walkName) -> {attach, begin, finish, events} · the page script PAGE_SCRIPT · the one small JSON per walk (press-<walk>.json).
 * CALLED BY e2e/lib/walk.cjs (contextAt, step, finish); a walk that opens its own browser calls hookBrowser(browser, rec) once.
 * FLOW      page script (capture-phase click/change + a MutationObserver) ──▶ window.__cbPressRec (an exposed function, node side) ──▶ events[] tagged with the running step ──▶ finish() joins each step's PASS/FAIL ──▶ press-<walk>.json
 * RULES     read-only on the page: listeners are passive and capture-phase, everything sits in try/catch, nothing is thrown into the page, no timing is added (no waits) ·
 *           NEVER the typed value: a fill records that the field was filled (stamp, testid or name), nothing else ·
 *           NEVER visible words in the file (the web repo and its CI artifacts are public): an unstamped control or a popup title leaves the page as a short HASH of its normalised words (wordHash), the docs feed hashes the register's words the same way and compares; no hash match = the page and "no match", never the text; words inside a table row, list item or cell are not read at all ·
 *           a press counts for the step it happened in: end() drains the page's pending messages before the step is closed, so a press just before a page change is neither lost nor put on the next step ·
 *           a stamped control (data-cbsid="BUS005-B19") and a stamped popup (data-pop="POP114") are recorded by their CODE, the exact key the register uses ·
 *           PRESS_REC=0 switches it off. Opened is not tested (MNT-38): the feed credits a press only inside a step that PASSED.
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const OFF = process.env.PRESS_REC === '0';
/** the ONE hash of a control's words: lower case, letters and digits only (the digits are already masked in the page); the docs feed uses the same rule */
const wordHash = (w) => crypto.createHash('sha1').update(String(w || '').toLowerCase().replace(/[^a-z#]+/g, '')).digest('hex').slice(0, 10);

/** runs in the page (a plain function, serialised by addInitScript): never throws, never waits */
function PAGE_SCRIPT() {
  try {
    if (window.__cbPressRecOn) return; window.__cbPressRecOn = true;
    var send = function (o) { try { if (window.__cbPressRec) window.__cbPressRec(o); } catch (e) { /* the recorder never reaches the page */ } };
    var clean = function (s) { return String(s || '').replace(/\s+/g, ' ').trim().replace(/[0-9]/g, '#').slice(0, 40); };
    var lastPress = { at: 0, id: '' };
    var describe = function (el) {
      var sid = el.getAttribute('data-cbsid') || '', tid = el.getAttribute('data-testid') || '';
      var o = { sid: sid, testid: tid, tag: el.tagName.toLowerCase() };
      if (!sid && !el.closest('tr,li,td,th,[role=row],[role=cell],[role=listitem]')) o.words = clean(el.getAttribute('aria-label') || el.innerText || el.value || '');
      return o;
    };
    var target = function (e) { var t = e.target; return t && t.closest ? t.closest('[data-cbsid],button,a,[role=button],[role=tab],[role=menuitem],input,select,textarea,summary,[data-testid]') : null; };
    document.addEventListener('click', function (e) {
      try { var el = target(e); if (!el) return; var d = describe(el); d.k = 'press'; d.url = location.pathname + location.hash; lastPress = { at: performance.now(), id: d.sid || d.testid || d.words || '' }; send(d); } catch (x) { /* swallowed */ }
    }, { capture: true, passive: true });
    document.addEventListener('change', function (e) {
      try { var el = target(e); if (!el) return; var d = describe(el); delete d.words; d.k = 'fill'; d.name = el.getAttribute('name') || ''; d.url = location.pathname + location.hash; send(d); } catch (x) { /* swallowed */ }
    }, { capture: true, passive: true });
    var seen = new WeakSet();
    var POP = '[data-pop],[role=dialog],[aria-modal=true],dialog[open]';
    var note = function (el) {
      try {
        if (!el || seen.has(el) || !el.matches) return; if (!el.matches(POP)) return; seen.add(el);
        var h = el.querySelector && el.querySelector('h1,h2,h3,[data-testid$="title"]');
        send({ k: 'popup', pop: el.getAttribute('data-pop') || '', testid: el.getAttribute('data-testid') || '', words: clean(el.getAttribute('aria-label') || (h && h.textContent) || ''),
          opener: performance.now() - lastPress.at < 3000 ? lastPress.id : '', url: location.pathname + location.hash });
      } catch (x) { /* swallowed */ }
    };
    /* a dialog opened by the page's modal() carries data-pop="host" (not its code); its code is the text of the popup-code tag modalStamp adds a moment later (POP217, a trailing middle dot when ambiguous) */
    var coded = new WeakSet();
    var noteCode = function (n) {
      try {
        var tags = n.matches && n.matches('[data-testid="popup-code"]') ? [n] : (n.querySelectorAll ? Array.prototype.slice.call(n.querySelectorAll('[data-testid="popup-code"]')) : []);
        for (var i = 0; i < tags.length; i++) {
          var host = tags[i].closest && tags[i].closest('[data-pop="host"],[role=dialog],dialog'); var code = String(tags[i].textContent || '').replace(/[^A-Z0-9]/g, '');
          if (!host || !/^POP[0-9]+$/.test(code) || coded.has(host)) continue; coded.add(host);
          send({ k: 'popup', pop: code, testid: host.getAttribute('data-testid') || '', words: '', opener: performance.now() - lastPress.at < 3000 ? lastPress.id : '', url: location.pathname + location.hash });
        }
      } catch (x) { /* swallowed */ }
    };
    var scan = function (n) { if (!n || n.nodeType !== 1) return; note(n); noteCode(n); try { var l = n.querySelectorAll(POP); for (var i = 0; i < l.length; i++) note(l[i]); } catch (x) { /* swallowed */ } };
    var mo = new MutationObserver(function (ms) { try { for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (m.type === 'attributes') { scan(m.target); } else for (var j = 0; j < m.addedNodes.length; j++) scan(m.addedNodes[j]); } } catch (x) { /* swallowed */ } });
    var start = function () { try { mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'data-pop', 'aria-modal', 'role'] }); scan(document.documentElement); } catch (x) { /* swallowed */ } };
    if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
  } catch (x) { /* swallowed */ }
}

/** the four ways a step may say it read a result (level 2): the popup closed · a Save read back its stored value · a refusal read by its error code · a figure compared with a known value */
const CHECK_HOW = ['closed', 'saved-read-back', 'refusal-code', 'figure-equals'];

/** one recorder per walk */
function make(walkName) {
  const events = [], steps = {}, ctxs = []; let cur = null;
  const rec = {
    on: !OFF, events,
    /** the next events belong to this step */
    begin(id) { cur = id; },
    /** LEVEL 2, "result checked" (Athi 15 Dec): the running step READ what a control or popup did. ref = the control's data-cbsid or the popup's data-pop code; how = one of CHECK_HOW.
     *  It counts only inside a PASSED step (the same rule as a press); the feed credits it only for a unit that was also pressed or opened. */
    check(how, ref) { try { if (cur && CHECK_HOW.indexOf(how) >= 0 && ref) events.push({ step: cur, k: 'check', how, ref: String(ref) }); } catch (_) { /* never */ } },
    /** the step ended: its verdict is what decides whether its presses count */
    /** the same as end() without the page drain: for the process-exit handler of hook() */
    endSync(id, ok) { steps[id] = !!ok; cur = null; },
    async end(id, ok) {
      try { await Promise.race([Promise.all(ctxs.flatMap((c) => c.pages().map((p) => p.evaluate(() => 0)))), new Promise((r) => setTimeout(r, 800))]); } catch (_) { /* a page that is gone has nothing pending */ }
      steps[id] = !!ok; cur = null;
    },
    async attach(context) {
      if (OFF) return;
      try {
        await context.exposeFunction('__cbPressRec', (o) => { try { if (o && typeof o === 'object') { const e = Object.assign({ step: cur }, o); if (e.words) e.wh = wordHash(e.words); delete e.words; events.push(e); } } catch (_) { /* never */ } });
        await context.addInitScript(PAGE_SCRIPT); ctxs.push(context);
      } catch (_) { /* a recorder that cannot attach is silent: the walk is never failed by it */ }
    },
    /** the one small JSON: every event with its step and that step's verdict (null = outside a step) */
    finish(dir, extra) {
      if (OFF) return null;
      try {
        const out = Object.assign({ schema: 'press-rec/1', walk: walkName, finished: new Date().toISOString() /* clock-ok: when the recorder wrote its file (a run stamp), never a shop date */, steps: Object.keys(steps).length,
          where: process.env.PRESS_WHERE || null, web_sha: process.env.WEB_SHA || null, api_sha: process.env.API_SHA || null,   /* a run on a server names its commits; a stand-in walk in CI leaves them null (the artifact's run has the sha) */
          events: events.map((e) => Object.assign({}, e, { ok: e.step == null ? null : steps[e.step] === undefined ? null : steps[e.step] })) }, extra || {});
        const d = dir || process.env.PRESS_REC_DIR || path.join(__dirname, '..', 'shots'); fs.mkdirSync(d, { recursive: true });
        const f = path.join(d, 'press-' + walkName + '.json'); fs.writeFileSync(f, JSON.stringify(out)); return f;
      } catch (_) { return null; }
    },
  };
  return rec;
}

/**
 * ONE LINE for a walk that opens its own browser and has no w.step(): PR.hook(browser, '<walk name>') right after chromium.launch().
 * The whole walk is ONE step called 'walk': its verdict is the exit code (0 = every check passed), written when the process exits, so a presses-then-fails walk credits nothing.
 * Coarser than a w.step() walk on purpose: a press counts only when the whole walk passed.
 */
function hook(browser, name) {
  require('./block-fonts.cjs').onBrowser(browser);   /* the own-browser walks keep off the font hosts like walk.cjs does, recorder on or off (the same on any box) */
  if (OFF) return browser;
  try {
    const rec = make(name);
    hookBrowser(browser, rec); rec.begin('walk'); try { browser.__pressRec = rec; } catch (_) { /* a browser that refuses the property just has no checked() */ }
    process.on('exit', (code) => { try { rec.endSync('walk', code === 0); rec.finish(null, { whole_walk: true }); } catch (_) { /* never */ } });
  } catch (e) { try { console.log('press recorder off for ' + name + ': ' + String(e && e.message || e).split('\n')[0].slice(0, 120)); } catch (_) { /* never */ } }
  return browser;
}
/** a walk that opens its own browser: one line, rec = make(name); hookBrowser(browser, rec) before its first newContext; rec.finish() at the end */
function hookBrowser(browser, rec) {
  const open = browser.newContext.bind(browser);
  browser.newContext = async function () { const c = await open.apply(null, arguments); await rec.attach(c); return c; };
  return browser;
}
/** LEVEL 2 for a walk that opened its own browser and has no w.step(): PR.checked(browser, how, code). It joins the one 'walk' step, so it counts only if the whole walk passes. Never throws. */
function checked(browser, how, ref) { try { if (browser && browser.__pressRec) browser.__pressRec.check(how, ref); } catch (_) { /* never */ } }
module.exports = { CHECK_HOW, wordHash, make, hookBrowser, hook, checked, PAGE_SCRIPT };
