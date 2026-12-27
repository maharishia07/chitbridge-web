/* employees-page.js — THE EMPLOYEES PAGE'S OWN CODE: the frame, the embed hand-off with the till, and the People screen's mount.
 * ID        EMP001
 * OWNER     cb-people
 * RISK      personal-data
 * OWNS      the page start (start) · the embed mode (a till host hands its person's token over postMessage) · the CBFrame mount with its one People section
 * CALLED BY employees.html (<script src>, the page's last script: after cap-employees.js and sign-in-above.js)
 * FLOW      load → embed? ask the host for the token : CBFrame.mount → start(token) → CBEmployees.mount(host) · no token → the sign-in alone (embedded: signInAbove)
 * CARD      28-platform-and-operations/people
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE.
 */
'use strict';
(function () {
  var query = new URLSearchParams(location.search),
    embed = query.get('embed') === '1',
    view = query.get('view') || '';
  var API = cbApiParam(query.get('api')) || (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || window.CB_API;
  var host = document.getElementById('emp');
  if (embed) document.body.classList.add('embed');
  /* embed: no frame. A host page (the till, signed in under its own shop-scoped store) is asked for its person's token over postMessage -
     kept in memory only, never stored - so the form never acts as another shop's saved login. A host that says it has none: refused politely; one that
     does not answer: the browser's own saved session, as before. */
  function start(token, api) {
    if (!token) {
      if (embed) signInAbove(host, 'emp-signin', 'Sign in first'); /* inside the till there is no window of its own; a page of its own shows the sign-in alone */
      return;
    }
    CBEmployees.mount(host, {
      token: token,
      base: api == null ? API : api,
      embed: embed,
      view: view,
      onEnded: function (said) {
        embed ? start(null) : CBFrame.ended(said);
      }
    });
  }
  if (!embed) {
    start(
      CBFrame.mount({
        app: 'employees',
        kural: 'employees',
        work: host,
        skeleton: {
          name: 'Employees',
          icon: 'M16 11a3 3 0 1 0-6 0M5 20c0-3.3 3-5 7-5s7 1.7 7 5M18 8a2.5 2.5 0 0 1 0 5',
          active: 'people',
          sections: [{ k: 'people', label: 'People', icon: 'M16 11a3 3 0 1 0-6 0M5 20c0-3.3 3-5 7-5s7 1.7 7 5' }]
        }
      }).token
    );
    return;
  }
  var ownToken = (CBFrame.session() || {}).token;
  if (!window.parent || window.parent === window) {
    start(ownToken);
    return;
  }
  var done = false;
  function give(t, api) {
    if (done) return;
    done = true;
    window.removeEventListener('message', heard);
    start(t, api);
  }
  function heard(e) {
    var m = e.data;
    if (e.source === window.parent && e.origin === location.origin && m && m.cb === 'host' && m.event === 'session')
      give(m.token || null, String(m.api || '').indexOf('http') === 0 ? m.api : null);
  }
  window.addEventListener('message', heard);
  window.parent.postMessage({ cb: 'employees', event: 'need-session' }, location.origin);
  setTimeout(function () {
    give(ownToken || null);
  }, 2500); /* a host that does not answer: the browser's own saved session, as before */
})();
