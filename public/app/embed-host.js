/**
 * embed-host.js — CBEmbed: open one of the small apps INSIDE another page, in a dialog, and hear what happened there.
 * OWNS       CBEmbed.open: the dialog + iframe for an embedded small app, its postMessage handshake and its close button
 * CALLED BY  till.html by <script src> (grep -lE 'src="/?app/embed-host.js' public/*.html); CBEmbed.open is called in till.html only (Add a person: grep -n 'CBEmbed\.open' public)
 * FLOW       a host calls open({ app, view, ... }) → dialog with /<app>.html?embed=1 → the embed posts { cb, event } → onMessage / onClose → close()
 * CARD       29-qa-test-tooling-ux-locale-and-design-system/embed-host
 * P1 (2026-10-10). Tasks & Orders will use the same helper for its own embeds; nothing here knows about employees.
 *
 *   var h = CBEmbed.open({ app: 'employees', view: 'add', title: 'Add a person',
 *                          api: function () { return base }   // where the host's token is good (default: the host's CloudHost.api) — the embed reads THERE, not at its own default
 *                          onMessage: function (m) { ... }, onClose: function () { ... } });   h.close()
 *
 * The embed page is /<app>.html?embed=1&view=<view>. It tells its host with window.parent.postMessage({ cb: <app>, event, person? }, origin).
 * Only a message from THIS iframe, from this page's own origin, with cb === app is heard; `event: 'close'` closes the dialog.
 * Same origin only. The sign-in is the browser's own saved session; a host that holds a session of its own (the till signs a PERSON in under a
 * shop-scoped store, not cb_sess) passes  session: function () { return token }  and the embed — which asks with { cb, event: 'need-session' } —
 * is answered over postMessage { cb: 'host', event: 'session', token } to THIS iframe only. The token is never put in the address or in storage.
 
 * CALLED BY (loaded by) public/employees.html, public/tasks.html, public/till.html · 1 test
 */
(function (root) {
  'use strict';
  /** the dialog, its iframe (the embedded app's page) and its close button, styled and joined, not yet on the page */
  function buildParts(options) {
    var doc = root.document,
      node = doc.createElement('dialog'),
      frame = doc.createElement('iframe'),
      button = doc.createElement('button');
    var address = '/' + options.app + '.html?embed=1' + (options.view ? '&view=' + encodeURIComponent(options.view) : '');
    node.setAttribute('data-pop', 'POP150');
    node.setAttribute('data-testid', 'embed-' + options.app);
    node.style.cssText =
      'border:1px solid var(--line,#DDD6C6);border-radius:14px;padding:0;width:min(560px,96vw);height:min(640px,90vh);background:var(--card,#fff);overflow:hidden';
    frame.src = address;
    frame.title = options.title || options.app;
    frame.setAttribute('data-testid', 'embed-frame');
    frame.style.cssText = 'border:0;width:100%;height:100%;display:block';
    button.type = 'button';
    button.textContent = '✕';
    button.setAttribute('aria-label', 'Close');
    button.title = 'Close';
    button.style.cssText = 'position:absolute;right:8px;top:8px;z-index:2;border:0;background:transparent;font-size:18px;cursor:pointer;color:inherit';
    node.appendChild(frame);
    node.appendChild(button);
    return { node: node, frame: frame, button: button };
  }
  /** a silent failure is kept in the quiet record when the page has one; the dialog carries on either way */
  function quiet(where, failure) {
    if (typeof root.cbQuiet === 'function') root.cbQuiet(where, failure);
  }
  /** one message from the page: only this iframe, this origin and this app are heard; close closes, need-session is answered, the rest goes to the host */
  function heardBy(o, f, close, e) {
    if (e.source !== f.contentWindow || e.origin !== root.location.origin) return;
    var m = e.data;
    if (!m || m.cb !== o.app) return;
    if (m.event === 'close') return close();
    if (m.event === 'need-session') return answerSession(o, f);
    if (o.onMessage) o.onMessage(m);
  }
  /** tell the embedded page the host's session token and api base, over postMessage to that iframe only */
  function answerSession(options, frame) {
    var token = options.session && options.session();
    try {
      frame.contentWindow.postMessage(
        { cb: 'host', event: 'session', token: token || null, api: (options.api ? options.api() : root.CloudHost && root.CloudHost.api) || null },
        root.location.origin
      );
    } catch (failure) {
      quiet('embed: no host window to tell (a standalone page)', failure);
    }
  }
  /** open the embedded app in a dialog; the returned close() takes it down (and calls onClose once) */
  function open(options) {
    var parts = buildParts(options),
      node = parts.node;
    root.document.body.appendChild(node);
    var closed = false,
      heard = null;
    function close() {
      if (closed) return;
      closed = true;
      root.removeEventListener('message', heard);
      try {
        node.close();
      } catch (failure) {
        quiet('embed: the dialog could not be closed, it is removed anyway', failure);
      }
      node.remove();
      if (options.onClose) options.onClose();
    }
    heard = function (e) {
      heardBy(options, parts.frame, close, e);
    };
    root.addEventListener('message', heard);
    parts.button.onclick = close;
    node.addEventListener('cancel', function (e) {
      e.preventDefault();
      close();
    });
    try {
      node.showModal();
    } catch (_) {
      node.setAttribute('open', '');
    }
    return { close: close };
  }
  root.CBEmbed = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
