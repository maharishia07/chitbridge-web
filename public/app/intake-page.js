/* intake-page.js — THE INTAKE INBOX PAGE'S OWN CODE: the sign-in form, the pending captures, simulate one, structure it, raise a chit or dismiss it.
 * ID        INK001
 * OWNER     cb-connect
 * RISK      personal-data
 * OWNS      load · capCard · draftHtml · simulate · structure · createChit · dismiss · doLogin · loginView · paintPill · the page's api() · the offline draft save and restore
 * CALLED BY intake.html (<script src>, the page's last script: after cb-offline.js)
 * FLOW      load → GET /api/capture/pending → capCard per message → structure (a draft) → POST /api/chits/send · or dismiss · or simulate one
 * CARD      22-channels-capture-and-messaging/capture-webhooks-in-pending-structure-raise-conv
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level var/function are the page's shared globals (the html's own onclick handlers call them), exactly as when they sat inline.
 */
/* CALLED BY public/app/helpers.js   [from the knowledge graph, 2026-10-18 - regenerate: node tools/graph/trace.cjs] */
var API = cbApiParam(new URLSearchParams(location.search).get('api')) || window.CB_API;
var sessionToken = null,
  signedInEntity = null;
/* paints the online / offline pill: online (with the count still syncing), or offline (with what is saved locally) */
function paintPill(status) {
  var node = el('netpill');
  if (!node) return;
  if (status.online) {
    node.className = 'netpill';
    node.textContent = status.pending ? '● Online · syncing ' + status.pending : '● Online';
  } else {
    node.className = 'netpill off';
    node.textContent = '⚠ Offline · ' + (status.pending ? status.pending + ' pending' : 'message saved locally');
  }
}
function saveIntake() {
  if (window.CBOffline) CBOffline.saveDraft('intake.sim', { ch: (el('s_ch') || {}).value, from: (el('s_from') || {}).value, text: (el('s_text') || {}).value });
}
/** puts a saved value into the box with this id, when that box is on the screen */
function fillBox(id, value) {
  var box = el(id);
  if (box) box.value = value;
}
/** puts the unsaved simulated message back into its boxes after a repaint, and says it was restored */
function restoreIntake() {
  var draft = window.CBOffline && CBOffline.loadDraft('intake.sim');
  if (!draft) return;
  if (draft.ch) fillBox('s_ch', draft.ch);
  fillBox('s_from', draft.from || '');
  fillBox('s_text', draft.text || '');
  if ((draft.text || '').trim() && el('s_err')) el('s_err').innerHTML = '<span class="ok">↩ restored your unsaved message</span>';
}
function el(id) {
  return document.getElementById(id);
}
var NET_WORDS = 'Could not reach the network. Check your connection and try again.';
// one request to the api: a network failure comes back as status 0 with the words to show, never as a thrown error
async function api(httpMethod, path, body) {
  var requestHeaders = { 'Content-Type': 'application/json' };
  if (sessionToken) requestHeaders.Authorization = 'Bearer ' + sessionToken;
  var reply;
  try {
    reply = await fetch(API + path, { method: httpMethod, headers: requestHeaders, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    return { status: 0, j: { message: NET_WORDS } };
  }
  var j = null;
  try {
    j = await reply.json();
  } catch (e) {
    cbQuiet('intake: the reply was not JSON, status words are used', e);
  }
  var refusal = reply.ok ? null : cbRefusalError(reply, j); /* accounts-shell.js: the refusal keeps its code, hint and request id (laneRefusalShown) */
  return { status: reply.status, j: j, refusal: refusal };
}

// ── login (email → OTP) ──
function loginView(msg) {
  el('app').innerHTML =
    '<div class="card"><label>Business email</label><input data-cbsid="WRK003-I01" id="lg_email" placeholder="you@company.com">' +
    '<div id="otpwrap" style="display:none"><label>OTP</label><input data-cbsid="WRK003-I02" id="lg_otp" autocomplete="one-time-code" placeholder="6-digit code"></div>' +
    '<div class="row" style="margin-top:10px"><button data-cbsid="WRK003-B01" class="pri" id="lg_btn" onclick="doLogin()">Send code</button></div>' +
    '<div class="err" id="lg_err" data-testid="lg-err">' + (msg ? esc(msg) : '') + '</div>' +
    '</div>';
}
/** the sentence a refused call gives (the RFC 9457 problem body: detail, else message, else title), or the fallback — never silence */
function problemWords(reply, fallback) {
  return bodyWords((reply && reply.j) || {}, fallback); /* cb-words.js: the answer's own words (detail, message, title), tags stripped, never a raw .message */
}
/** the line under the form: the form (and what was typed) stays where it is */
function loginSay(words) {
  if (el('lg_err')) el('lg_err').textContent = words;
}
var _stage = 'email';
/** step one of the sign-in: sends the code to the typed e-mail and opens the code box; a refusal says why and the e-mail stays */
async function sendLoginCode(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return loginSay('Type your e-mail address in full, like you@company.com.');
  var regReply = await api('POST', '/api/entities/register', { email: email });
  /* only a 2xx opens the code box: a 429 or a 500 says its own sentence and the e-mail stays to try again */
  if (regReply.status < 200 || regReply.status > 299) return loginSay(problemWords(regReply, 'We could not send the code just now. Wait a moment and try again.'));
  loginSay('');
  _stage = 'otp';
  el('otpwrap').style.display = '';
  el('lg_btn').textContent = 'Verify & open inbox';
}
/** step two of the sign-in: trades the code for the session and opens the inbox; a refusal goes back to the e-mail step */
async function verifyLoginCode(email) {
  var otpCode = ((el('lg_otp') || {}).value || '').trim();
  var reply = await api('POST', '/api/entities/verify', { email: email, otp: otpCode });
  if (reply.status === 200 && reply.j && reply.j.token) {
    sessionToken = reply.j.token;
    signedInEntity = reply.j.entity || {};
    load();
  } else {
    loginView((reply.j && bodyWords(reply.j)) || 'Login failed');
    _stage = 'email';
  }
}
/* the two-step sign-in: the e-mail first, then the code sent to it; says why in words when a step is refused */
async function doLogin() {
  var email = ((el('lg_email') || {}).value || '').trim();
  return _stage === 'email' ? sendLoginCode(email) : verifyLoginCode(email);
}

// ── inbox ──
async function load() {
  var reply = await api('GET', '/api/capture/pending');
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  if (reply.status === 0) {
    el('app').innerHTML = '<div class="card"><div class="err">' + esc(bodyWords(reply.j)) + '</div></div>';
    return;
  }
  var caps = (reply.j && reply.j.captures) || [];
  var migrationNote = reply.j && reply.j.note ? '<div class="note" style="margin-bottom:8px">⚠ ' + esc(reply.j.note) + ' — run migration b104 to enable.</div>' : '';
  var simulateCard =
    '<div class="card"><b style="font-size:13px">Simulate an inbound message</b> <span class="note">(stands in for a WhatsApp/email arriving)</span>' +
    '<div class="row" style="margin-top:6px"><select data-cbsid="WRK003-S01" id="s_ch" data-testid="cap-channel" style="width:130px" onchange="saveIntake()"><option>whatsapp</option><option>email</option><option>web</option><option>sms</option></select>' +
    '<input data-cbsid="WRK003-I03" id="s_from" data-testid="cap-from" placeholder="from (phone / email)" style="flex:1;min-width:140px" oninput="saveIntake()"></div>' +
    '<label>Message</label><textarea data-cbsid="WRK003-T01" id="s_text" data-testid="cap-text" placeholder="e.g. Hi, need 40 drums of white primer and 12 tins of hardener, deliver to our shop next week" oninput="saveIntake()"></textarea>' +
    '<div class="row" style="margin-top:8px"><button data-cbsid="WRK003-B02" class="pri" data-testid="cap-simulate" onclick="simulate()">Add to inbox</button><span id="s_err" class="err"></span></div></div>';
  var list = caps.length ? caps.map(capCard).join('') : emptyState('○', 'No pending captures. Simulate one above.');
  el('app').innerHTML = migrationNote + simulateCard + '<div id="caps">' + list + '</div>';
  restoreIntake();
}
/* one captured message as a card: where it came from, what it says, and the drafted chit when one exists */
function capCard(capture) {
  var draft = capture.structured ? draftHtml(capture.structured) : '';
  return (
    '<div class="cap" id="cap_' +
    capture.id +
    '"><div class="row"><span class="chn">' +
    esc(capture.channel) +
    '</span><span class="from">from ' +
    esc(capture.sender_ref || capture.sender_name || 'unknown') +
    '</span></div>' +
    '<div class="msg">' +
    esc(capture.raw_text) +
    '</div>' +
    '<div class="row"><button data-cbsid="WRK003-B03" class="pur" data-testid="cap-structure" onclick="structure(\'' +
    escJs(capture.id) +
    '\')">✨ Structure with AI</button>' +
    '<button data-cbsid="WRK003-B04" class="gh" onclick="dismiss(\'' +
    escJs(capture.id) +
    '\')">Dismiss</button></div>' +
    '<div id="draft_' +
    capture.id +
    '">' +
    draft +
    '</div></div>'
  );
}
/** the AI's proposal under a captured message: its subject, its line items and the button that raises the chit */
function draftHtml(structured) {
  var items = (structured.line_items || [])
    .map(function (item) {
      return (
        '<div class="li"><span>' +
        esc(item.particulars) +
        ' <span class="note">' +
        esc(item.unit || '') +
        '</span></span><span>' +
        esc(String(item.qty || 0)) +
        ' × ' +
        esc(String(item.rate || 0)) +
        '</span></div>'
      );
    })
    .join('');
  return (
    '<div class="draft"><div class="note">🤖 AI proposal — review before you create the chit</div>' +
    '<div style="font-weight:700;margin:4px 0">' +
    esc(structured.subject || 'Intake') +
    ' <span class="note">(' +
    esc(structured.intent || 'other') +
    ')</span></div>' +
    (items || '<div class="note">No line items detected.</div>') +
    (structured.notes ? '<div class="note" style="margin-top:5px">' + esc(structured.notes) + '</div>' : '') +
    '<div class="row" style="margin-top:9px"><button data-cbsid="WRK003-B05" class="pri" data-testid="cap-create-chit" onclick="createChit(this)" data-s=\'' +
    esc(encodeURIComponent(JSON.stringify(structured))) +
    '\'>✓ Create chit on the rail</button><span class="err cerr"></span></div></div>'
  );
}
/** sends a simulated message straight to the api (no offline queue on this page) and reloads the inbox when it landed */
async function simulateDirect(body) {
  var reply = await api('POST', '/api/capture/simulate', body);
  if (reply.status === 200 || reply.status === 201) {
    el('s_text').value = '';
    load();
  } else {
    el('s_err').textContent = (reply.j && bodyWords(reply.j)) || 'Failed';
  }
}
/** sends a simulated message through the offline queue: sent now, or kept and said so when the device is offline */
async function simulateQueued(body) {
  var res = await CBOffline.submit({ method: 'POST', path: '/api/capture/simulate', body: body });
  el('s_text').value = '';
  CBOffline.clearDraft('intake.sim');
  if (res.queued) {
    el('s_err').innerHTML = '<span class="ok">⏳ Offline — queued; it\'ll land in your inbox when you\'re back online.</span>';
  } else if (res.ok) {
    load();
  } else {
    el('s_err').textContent = 'Failed (' + res.status + ')';
  }
}
/** adds the typed message to the inbox as if it had arrived on a channel; an empty message says so */
async function simulate() {
  var channel = (el('s_ch') || {}).value,
    from = (el('s_from') || {}).value,
    text = (el('s_text') || {}).value;
  if (!(text || '').trim()) {
    el('s_err').textContent = 'Enter a message';
    return;
  }
  var body = { channel: channel, sender_ref: from, raw_text: text };
  return window.CBOffline ? simulateQueued(body) : simulateDirect(body);
}
/** asks the AI to draft a chit from one captured message and paints the proposal under it */
async function structure(id) {
  var host = el('draft_' + id);
  if (host) host.innerHTML = '<div class="note">✨ Structuring…</div>';
  var reply = await api('POST', '/api/capture/' + id + '/structure');
  if (reply.status === 200 && reply.j && reply.j.structured) {
    if (host) host.innerHTML = draftHtml(reply.j.structured);
  } else {
    if (host) host.innerHTML = '<div class="err">' + esc((reply.j && bodyWords(reply.j)) || 'AI structure failed (is AI connected?)') + '</div>';
  }
}
/** raises the proposed chit on the rail from the person's own click, then marks the card created (or says why it could not) */
async function createChit(button) {
  var capEl = button.closest('.cap');
  var id = capEl.id.replace('cap_', '');
  var parsed = JSON.parse(decodeURIComponent(button.getAttribute('data-s')));
  var line_items = (parsed.line_items || []).map(function (item) {
    var q = +item.qty || 0,
      p = +item.rate || 0;
    return { particulars: item.particulars || 'item', quantity: q, price: p, total: q * p };
  });
  var subj = (parsed.subject || 'Intake') + ' (from capture)';
  button.disabled = true;
  button.textContent = 'Creating…';
  // human-confirm = THIS click → the proven /api/chits/send path (to self, as an intake record on the rail)
  var send = await api('POST', '/api/chits/send', {
    recipients: [{ name: 'self', role: 'to' }],
    subject: subj,
    manual_subject: subj,
    purpose: 'general',
    line_items: line_items
  });
  var chitId = send.j && (send.j.chit_id || (send.j.chit && send.j.chit.chit_id));
  if (chitId) {
    await api('POST', '/api/capture/' + id + '/convert', { chit_id: chitId });
    capEl.innerHTML =
      '<div class="row"><span class="chn">' +
      esc(parsed.intent || 'chit') +
      '</span> <span class="badge">✓ Created chit on the rail</span></div><div class="note" style="margin-top:4px">chit ' +
      esc(chitId.slice(0, 8)) +
      ' — open it in the main app.</div>';
  } else {
    button.disabled = false;
    button.textContent = '✓ Create chit on the rail';
    capEl.querySelector('.cerr').textContent = bodyWords(send.j, 'Send failed');
  }
}
/** removes a captured message from the inbox: now, or queued when the device is offline */
async function dismiss(id) {
  if (!window.CBOffline) {
    await api('POST', '/api/capture/' + id + '/dismiss');
    load();
    return;
  }
  var res = await CBOffline.submit({ method: 'POST', path: '/api/capture/' + id + '/dismiss' });
  if (res.queued) {
    var node = el('cap_' + id);
    if (node) node.style.opacity = '0.5';
  } else load();
}

if (window.CBOffline) {
  CBOffline.configure({
    apiBase: API,
    token: function () { return sessionToken; },
    entity: function () { var held = window.CBFrame && CBFrame.session ? CBFrame.session() : null; return held ? held.actorId || held.entityId || '' : ''; }, /* EL-web-screens-20#L72: every queued write carries who queued it (SEC-140), as app.html does, so it never replays under the next person */
    onChange: paintPill
  });
  CBOffline.registerSW();
}
loginView();
