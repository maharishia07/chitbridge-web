/* app/trouble-maker.js — THE TROUBLE MAKER: trouble tried on purpose, on a test server, in a shop marked for tests. (26 Dec 2026; the line's levels and words are the
 * till's, public/till.html NETS, design B-fine-tuning/03-the-line; a test fails if the two differ. The till reads this file in slice 2.)
 * ID        CMP096
 * OWNER     cb-structure
 * RISK      security
 * OWNS      CBTrouble: the table of troubles · the gate around one call · arm and stop · the end by itself (15 minutes) · the banner · the note of what happened
 * CALLED BY app/trouble-door.js (loads this file only after the server says yes) · core.js api() (CBTrouble.around, when this file is there)
 * FLOW      a page says use({ parts, count, asked, yes }) ──▶ the person ticks and presses Start ──▶ around() disturbs the calls named ──▶ result(): what the page
 *           said, lines in the books (read from the server) against lines asked, entered twice
 */
(function (root) {
  'use strict';
  /* the till's levels, same names, same figures */
  var LEVELS = {
    g3: { label: 'Slow · 3G', ms: 600, drop: 0, off: false },
    g2: { label: 'Very slow · 2G', ms: 2000, drop: 0, off: false },
    lossy: { label: 'Flaky · 1 in 3 fail', ms: 800, drop: 0.34, off: false },
    off: { label: 'No network', ms: 0, drop: 1, off: true }
  };
  /* what is not the line: each happens once, at the chosen part */
  var TROUBLES = {
    slow: { label: 'Internet slow: 5 s on every call' },
    offline: { label: 'No network for 20 seconds' },
    lost: { label: 'The answer is lost after the server did the work' },
    busy: { label: 'Server busy: try again in 5 s' },
    reload: { label: 'The page is reloaded' },
    closed: { label: 'Tab closed: the page is left; open it again yourself' },
    moved: { label: 'Moved to another page' },
    twice: { label: 'Yes pressed twice' },
    again: { label: 'The same part sent again, as a second browser would' },
    signout: { label: 'Signed out in the middle' }
  };
  var MINUTES = 15, OFFLINE_S = 20, SLOW_MS = 5000, BUSY_S = 5, KEY = 'cb_trouble';
  var area = null, run = load(), banner = null, ticker = null, offlineUntil = 0;

  function load() {
    var kept = root.cbStoreRead(KEY, null, { json: true, session: true, where: 'trouble-maker' });
    return kept && kept.until > Date.now() ? kept : null;
  }
  function keep() {
    try { if (run) root.sessionStorage.setItem(KEY, JSON.stringify(run)); else root.sessionStorage.removeItem(KEY); } catch (failure) { /* a full store: the run still shows */ }
  }
  function note(what) { 
    if (!run) return;
    var same = run.log.filter(function (line) { return line.what === what; })[0];
    if (same) same.times = (same.times || 1) + 1;
    else run.log.push({ at: Date.now() - run.started, what: what });
    keep();
  }
  function has(id) { return !!run && run.picked.indexOf(id) >= 0; }
  function labelOf(id) { return (LEVELS[id] || TROUBLES[id]).label; }

  /** which part is the chosen one: first · middle · last of the parts this run will send */
  function chosen(at, parts) {
    var n = Math.max(1, parts || 1);
    return at === 'last' ? n : at === 'middle' ? Math.ceil((n + 1) / 2) : 1;
  }
  function refsOf(body) {
    var list = body && (body.events || [body]);
    return (list || []).map(function (one) { return one && one.client_ref; }).filter(Boolean);
  }
  function wait(ms) { return new Promise(function (go) { root.setTimeout(go, ms); }); }
  function dropped() { var e = new Error('Failed to fetch'); e.name = 'TypeError'; return e; } /* what a real dropped fetch rejects with */
  function refusal(status, headers, body) {
    return new root.Response(JSON.stringify(body), { status: status, headers: Object.assign({ 'Content-Type': 'application/problem+json' }, headers) });
  }

  /** the troubles that happen once, at the chosen part → a Response, a rejection, or what `send` answers */
  function atPart(send) {
    if (has('offline')) {
      offlineUntil = Date.now() + OFFLINE_S * 1000;
      note('the network went away for ' + OFFLINE_S + ' s');
      return Promise.reject(dropped());
    }
    if (has('busy')) {
      note('a busy answer (503) was put in');
      return Promise.resolve(refusal(503, { 'Retry-After': String(BUSY_S) }, { code: 'SERVER_BUSY', status: 503, error: 'Busy', detail: 'The server is busy.', retry_after_seconds: BUSY_S }));
    }
    if (has('signout')) { note('this part was sent without the sign-in'); return send({ noToken: true }); }
    if (has('reload')) { note('the page was reloaded'); root.setTimeout(function () { root.location.reload(); }, 50); }
    if (has('closed')) { note('the tab was left'); root.setTimeout(function () { root.location.assign('about:blank'); }, 50); }
    if (has('moved')) { note('moved to another page'); root.setTimeout(function () { root.location.hash = 'dues'; }, 50); }
    if (has('again')) {
      note('the same part was sent a second time');
      var first = send();
      send({ second: true }).then(function (r) { note('the second send answered ' + r.status); }, function () { note('the second send got no answer'); });
      return first;
    }
    var sent = send();
    if (!has('lost')) return sent;
    return sent.then(function () { note('the server answered, and the answer was thrown away'); throw dropped(); });
  }

  /** the gate around one call of the page: send(options) makes the real request */
  function around(key, send, body) {
    if (!run || run.done || Date.now() > run.until || /^trouble/.test(key)) return send();
    var part = area && area.parts.indexOf(key) >= 0;
    if (part) {
      run.sent += 1;
      if (!run.asked) run.asked = area.asked ? area.asked() : 0;
      run.parts = Math.max(1, Math.ceil(run.asked / area.partSize));
      refsOf(body).forEach(function (ref) { if (run.refs.indexOf(ref) < 0) run.refs.push(ref); });
      keep();
    }
    var level = run.picked.map(function (id) { return LEVELS[id]; }).filter(Boolean)[0];
    var delay = (has('slow') ? SLOW_MS : 0) + (level ? level.ms : 0);
    var down = Date.now() < offlineUntil || (level && level.drop && Math.random() < level.drop);
    return wait(delay).then(function () {
      if (down) { if (part) note('a part did not get through'); throw dropped(); }
      if (part && !run.hit && run.sent === chosen(run.at, run.parts)) { run.hit = true; keep(); return atPart(send); }
      return send();
    });
  }

  /* ── arm, stop, the banner ── */
  function arm(picked, at, asked) {
    run = { picked: picked, at: at, asked: asked, sent: 0, parts: 1, refs: [], log: [], hit: false, done: false, started: Date.now(), until: Date.now() + MINUTES * 60000 };
    keep();
    paint();
  }
  function stop() {
    run = null;
    offlineUntil = 0;
    keep();
    paint();
  }
  /** the band takes its own room: the page's messages at the bottom stand above it (--cb-band in the page's css), and the last rows can be scrolled clear of it */
  function room(height) {
    var page = root.document.documentElement;
    if (page && page.style && page.style.setProperty) page.style.setProperty('--cb-band', height ? height + 'px' : '0px');
    if (root.document.body.style) root.document.body.style.paddingBottom = height ? height + 'px' : '';
  }
  function paint() {
    var doc = root.document;
    if (!doc || !doc.body) return;
    if (!banner) {
      banner = doc.createElement('div');
      banner.setAttribute('data-testid', 'trouble-banner');
      banner.setAttribute('role', 'status');
      banner.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:var(--amber-t);color:var(--amber-i);border-top:2px solid var(--amber-b);padding:8px 14px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:14px';
      doc.body.appendChild(banner);
    }
    if (ticker) { root.clearInterval(ticker); ticker = null; }
    if (!run) { banner.style.display = 'none'; banner.innerHTML = ''; room(0); return; }
    banner.style.display = 'flex';
    var draw = function () {
      if (!run) return;
      if (Date.now() > run.until) { stop(); return; }
      var mins = Math.max(0, Math.ceil((run.until - Date.now()) / 60000));
      banner.innerHTML = '<b>Pretending: ' + run.picked.map(labelOf).join(' · ') + '</b><span>tried on purpose · at the ' + run.at + ' part · ' + mins + ' min left</span>' +
        '<button type="button" class="act ghost" data-trouble="result" data-cbsid="CMP096-B01" data-testid="trouble-result">Show what happened</button><button type="button" class="act ghost" data-trouble="stop" data-cbsid="CMP096-B02" data-testid="trouble-stop">Stop now</button>';
    };
    draw();
    room(banner.offsetHeight);
    ticker = root.setInterval(draw, 30000);
  }

  /** what happened, read back from the server: { asked, books, twice, said[], seconds, parts } */
  function result() {
    if (!run) return Promise.resolve(null);
    var now = run;
    return Promise.resolve(area && area.count ? area.count(now.refs) : null).then(function (counted) {
      return { troubles: now.picked.map(labelOf), at: now.at, parts: now.parts, asked: now.asked, books: counted ? counted.books : null, twice: counted ? counted.twice : null,
        said: now.log.map(function (line) { return Math.round(line.at / 1000) + ' s · ' + line.what + (line.times ? ' (' + line.times + ' times)' : ''); }), page: area && area.said ? area.said() : '', seconds: Math.round((Date.now() - now.started) / 1000) };
    });
  }

  /* ── the two boxes: what to try, and what happened ── */
  function box(id, inner) {
    var doc = root.document, old = doc.getElementById(id);
    if (old) old.remove();
    var sheet = doc.createElement('dialog');
    sheet.id = id;
    sheet.setAttribute('data-testid', id.replace('_', '-'));
    sheet.style.cssText = 'max-width:520px;width:calc(100% - 32px);border:1px solid var(--line);border-radius:12px;padding:16px';
    sheet.innerHTML = inner + '<p style="text-align:right;margin:12px 0 0"><button type="button" class="act ghost" data-trouble="close" data-cbsid="CMP096-B03">Close</button></p>';
    doc.body.appendChild(sheet);
    sheet.showModal();
    return sheet;
  }
  function tick(id, label) {
    return '<label style="display:flex;gap:8px;padding:3px 0"><input type="checkbox" name="trouble" value="' + id + '" data-cbsid="CMP096-C01" data-testid="trouble-' + id + '"> ' + label + '</label>';
  }
  function open() {
    var sample = area && area.sample ? '<p>With up to ' + area.partSize + ' lines there is one part only: first, middle and last are the same. <button type="button" class="act ghost" data-trouble="sample" data-cbsid="CMP096-B04" data-testid="trouble-sample">Get a sample list of 150 lines</button></p>' : '';
    var all = Object.keys(LEVELS).map(function (id) { return tick(id, LEVELS[id].label); }).concat(Object.keys(TROUBLES).map(function (id) { return tick(id, TROUBLES[id].label); }));
    box('trouble_pick', '<h3 style="margin:0 0 6px">Try trouble</h3><p>On purpose, on this test server, in this test shop. Tick one or several, then Start, then add your lines.</p>' + all.join('') +
      '<p>At which part: ' + ['first', 'middle', 'last'].map(function (at, i) { return '<label style="margin-right:10px"><input type="radio" name="trouble_at" data-cbsid="CMP096-C02" value="' + at + '"' + (i ? '' : ' checked') + '> ' + at + '</label>'; }).join('') + '</p>' + sample +
      '<p><button type="button" class="act" data-trouble="start" data-cbsid="CMP096-B05" data-testid="trouble-start">Start</button></p>');
  }
  function show() {
    return result().then(function (r) {
      if (!r) return;
      var row = function (what, value) { return '<tr><th style="text-align:left;padding:3px 10px 3px 0;vertical-align:top">' + what + '</th><td data-testid="trouble-row">' + value + '</td></tr>'; };
      var safe = root.esc;
      box('trouble_report', '<h3 style="margin:0 0 6px">What happened</h3><table>' +
        row('Tried', safe(r.troubles.join(' · ') + ' · at the ' + r.at + ' part of ' + r.parts)) +
        row('What happened', r.said.map(safe).join('<br>') || 'nothing yet: no part has been sent') +
        row('The page said', safe(r.page || 'nothing')) +
        row('Lines in the books', r.books === null ? 'not read' : r.books + ' of ' + r.asked + ' asked') +
        row('Entered twice', r.twice === null ? 'not read' : String(r.twice)) +
        row('Time', r.seconds + ' s') + '</table>');
    });
  }
  function start() {
    var sheet = root.document.getElementById('trouble_pick');
    var picked = Array.prototype.map.call(sheet.querySelectorAll('input[name="trouble"]:checked'), function (one) { return one.value; });
    var at = sheet.querySelector('input[name="trouble_at"]:checked').value;
    if (!picked.length) return;
    sheet.close();
    arm(picked, at, 0);
  }

  root.CBTrouble = {
    open: open,
    show: show,
    LEVELS: LEVELS,
    TROUBLES: TROUBLES,
    MINUTES: MINUTES,
    chosen: chosen,
    /** a page says which calls are its parts and how to count the result: { parts:[keys], partSize, asked(), count(refs), said(), yes: css } */
    use: function (spec) { area = spec; if (run) paint(); },
    around: around,
    arm: arm,
    stop: stop,
    result: result,
    armed: function () { return !!run; }
  };
  if (root.document && root.document.addEventListener) {
    /* Yes pressed twice: the second press follows the person's own, on the same button, as a shaky finger does */
    root.document.addEventListener('click', function (event) {
      var yes = has('twice') && !run.pressed && area && area.yes && event.target.closest && event.target.closest(area.yes);
      if (!yes) return;
      run.pressed = true;
      note('Yes was pressed a second time');
      root.setTimeout(function () { yes.click(); }, 0);
    }, true);
    root.document.addEventListener('click', function (event) {
      var button = event.target.closest && event.target.closest('[data-trouble]');
      if (!button) return;
      var what = button.getAttribute('data-trouble');
      if (what === 'stop') stop();
      else if (what === 'result') show();
      else if (what === 'start') start();
      else if (what === 'close') button.closest('dialog').close();
      else if (what === 'sample' && area.sample) area.sample();
    });
    if (run) note('the page was opened again');
  }
})(typeof window !== 'undefined' ? window : globalThis);
