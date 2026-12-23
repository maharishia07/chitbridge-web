/**
 * public/app/engine-integrity.js — CBEngineIntegrity: is this page running the engines it was built with, and the ones the server now pins?
 *
 * OWNS      the verdict off | ok | stale | blocked | unknown · the small "engines n/n verified" line · refuses(ep), the one question core.js asks before a write
 * CALLED BY app.html, accounts.html and finance.html (loaded before the first engine tag); core.js apiOnce calls guardWrite(); late-scripts.js copies the tag's attributes
 * FLOW      the flag is the data-engine-lock attribute on this file's own tag (written by tools/engine-sri.cjs only when public/engine/integrity.json says sri:true; absent = off, nothing runs)
 *           · a script with data-engine that fails to load (the browser refused its bytes, integrity=) = blocked · after load the page fetches /engine/integrity.json and
 *           /engine/versions.json with no-store and compares them EQUAL (never "newer") with its tags: a different lock or version = stale · a failed or odd fetch = unknown (never blocks)
 * CARD      28-platform-and-operations/engine-integrity
 * OWNER     cb-platform
 * RISK      plain
 * ID        ENGINT1223
 * ⚠️ blocked refuses writes (not sign-in / sign-out / session) with PAGE_OUT_OF_DATE; stale only shows a strip with a Reload button, so typed work is never thrown away.
 * It proves the page and its engines belong to one build and that build is the served one; it does not stop someone who can change both.
 */
(function (root) {
  'use strict';
  var state = { verdict: 'off', stale: [], blocked: [], total: 0, lock: '' };
  var ownTag = (root.document && root.document.currentScript) || null;
  var LOCK = ownTag && ownTag.getAttribute('data-engine-lock');
  var KEEP_OPEN = /auth|sign|login|logout|session|otp/i; /* the doors a person needs to get back in */
  var CODE = 'PAGE_OUT_OF_DATE';
  var WORDS = 'This page is out of date: reload to continue.';

  function tags() {
    return Array.prototype.slice.call(root.document.querySelectorAll('script[data-engine]'));
  }
  function nameOf(tag) {
    return String(tag.getAttribute('data-engine') || '').split('@')[0];
  }
  function verdict() {
    if (state.blocked.length) return 'blocked';
    if (state.stale.length) return 'stale';
    return state.verdict;
  }
  /** a failed engine script (a refused hash or a missing file) */
  function onError(ev) {
    var node = ev && ev.target;
    if (!node || node.tagName !== 'SCRIPT' || !node.getAttribute('data-engine')) return;
    var name = nameOf(node);
    if (state.blocked.indexOf(name) < 0) state.blocked.push(name);
    if (typeof root.cblog === 'function') root.cblog('warn', CODE + ' engine ' + name + ' did not load');
    paint();
  }
  /** the strip: stale = a Reload button; blocked = the sentence */
  function paint() {
    var doc = root.document;
    if (!doc.body) return;
    var line = doc.querySelector('[data-testid="engine-about"]');
    if (!line) {
      line = doc.createElement('div');
      line.setAttribute('data-testid', 'engine-about');
      line.setAttribute('style', 'position:fixed;left:6px;bottom:2px;font:11px sans-serif;color:var(--grey);z-index:50;pointer-events:auto');
      doc.body.appendChild(line);
    }
    var now = verdict();
    var broken = now === 'blocked' || now === 'stale';
    line.setAttribute('data-engine-verdict', now);
    line.setAttribute('title', about());
    if (broken) line.setAttribute('data-cb-error-code', CODE);
    line.textContent = '';
    line.appendChild(doc.createTextNode(broken ? WORDS + ' ' : about()));
    if (broken) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Reload';
      btn.onclick = function () {
        root.location.reload();
      };
      line.appendChild(btn);
    }
  }
  function about() {
    var all = tags();
    var bad = state.blocked.length + state.stale.length;
    return 'Engines ' + (all.length - bad) + '/' + all.length + ' verified · lock ' + (LOCK || '-') + ' · ' + all.map(function (t) {
      return t.getAttribute('data-engine');
    }).join(', ');
  }
  async function read(url) {
    var res = await root.fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('status ' + res.status);
    return res.json();
  }
  /** compare the page with the served pins; any failure to read = unknown */
  async function check() {
    if (!LOCK) return 'off';
    state.total = tags().length;
    try {
      var flag = await read('/engine/integrity.json');
      var pins = (await read('/engine/versions.json')).engines || {};
      state.stale = [];
      if (flag.sri === true && flag.lock !== LOCK) state.stale.push('lock');
      tags().forEach(function (tag) {
        var want = nameOf(tag) + '@' + pins[nameOf(tag)];
        if (tag.getAttribute('data-engine') !== want) state.stale.push(nameOf(tag));
      });
      state.verdict = state.total ? 'ok' : 'unknown';
    } catch (readError) {
      if (typeof root.cbQuiet === 'function') root.cbQuiet('engineIntegrity:check', readError); /* offline or a bad answer: unknown, never a block */
      state.verdict = 'unknown';
    }
    paint();
    return verdict();
  }
  /** core.js asks before a write: true only when the engines did not load as built */
  function refuses(ep) {
    return !!LOCK && verdict() === 'blocked' && !!ep && ep.m !== 'GET' && !KEEP_OPEN.test(String(ep.p || ''));
  }

  /** core.js apiOnce calls this first: throws the one refusal (PAGE_OUT_OF_DATE, logged with a request id) when a write may not go */
  function guardWrite(ep, key) {
    if (!refuses(ep)) return ep;
    var requestId = 'e' + Date.now().toString(16);
    if (typeof root.cblog === 'function') root.cblog('warn', CODE + ' ' + ep.m + ' ' + key + ' refused [' + requestId + ']');
    throw root.refusalFacts(new Error(WORDS), { code: CODE, hint: 'Reload this page.' }, requestId);
  }

  root.CBEngineIntegrity = { check: check, guardWrite: guardWrite, verdict: verdict, refuses: refuses, about: about, state: state, CODE: CODE, WORDS: WORDS };
  if (LOCK) {
    root.addEventListener('error', onError, true);
    if (root.document.readyState === 'complete') root.setTimeout(check, 0);
    else root.addEventListener('load', function () { root.setTimeout(check, 400); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
