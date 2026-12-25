/* authority-forms-page.js — THE AUTHORITY FORMS PAGE'S OWN CODE: sign-in, the order picker, the form's boxes as the server reads them, issue · sign · attach.
 * ID        AUF001
 * OWNER     cb-finance
 * RISK      money
 * OWNS      boot · render · pick · resolve · drawForm · issue · loadInstance · drawDoc · sign · attach · ordersLoad · orderSelect · paintPill · the page's api() · the CBFrame mount
 * CALLED BY authority-forms.html (<script src>, the page's last script: after cb-offline.js and sign-in-above.js)
 * FLOW      load → CBFrame.mount → no token → signInAbove · token → boot → GET /api/forms → render → a card → resolve → drawForm → issue → drawDoc → sign · attach
 * CARD      16-finance/authority-forms
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level var/function are the page's shared globals (the html's own onclick handlers call them), exactly as when they sat inline.
 */
var API = cbApiParam(new URLSearchParams(location.search).get('api')) || (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || window.CB_API;
var sessionToken = null,
  _stage = 'email',
  FORMS = [],
  chosenForm = null,
  CTX = '',
  MANUAL = {},
  RESOLVED = null,
  ISSUED = null,
  _restored = false,
  ORDERS = null;
/* K3: nobody knows a chit id - the shop's own recent orders (the existing chits reads: orders that came in, orders that went out) are PICKED, not typed. */
/** the other side of an order: who sent it, else the second recipient (empty when neither is named) */
function orderParty(chit) {
  var second = Array.isArray(chit.all_recipients) ? chit.all_recipients[1] : null;
  return chit.sender_entity_display_name || (second ? second.display_name || second.name : '') || '';
}
/** an order's total in its own currency, written by the one money helper (fmtMoney); empty when it has no total, and empty (never a guessed format) when the order states no currency code */
function orderMoney(summary) {
  var code = summary.currency_code;
  if (!/^[A-Z]{3}$/.test(code || '')) return ''; /* web #1376: a missing currency code refuses, it never falls back to a plain figure */
  return fmtMoney(billTotalOf(summary), code, ''); /* ACC-206 D1: helpers.js, money.total first */
}
/** one line that names an order in the picker: subject, the other side, the total, the day */
function orderLabel(chit) {
  var summary = chit.summary_json || {};
  var createdDay = String(chit.created_at || '').slice(0, 10),
    subject = chit.manual_subject || chit.auto_subject || 'Order';
  return [subject, orderParty(chit), orderMoney(summary), createdDay].filter(Boolean).join(' · ');
}
/** Loads the orders once and keeps them. */
async function ordersLoad() {
  if (ORDERS) return ORDERS;
  var replies = await Promise.all(
    ['inbox', 'sent'].map(function (item) {
      return api('GET', '/api/chits/' + item + '?limit=20')
        .then(function (reply) {
          return (reply.status === 200 && reply.j && reply.j.chits) || [];
        })
        .catch(function (failure) {
          cbQuiet('forms: the ' + item + ' orders could not be read, none are listed', failure);
          return [];
        });
    })
  );
  var seen = {};
  ORDERS = replies[0]
    .concat(replies[1])
    .filter(function (item) {
      if (!item || !item.chit_id || seen[item.chit_id] || !/order/i.test(item.purpose || '')) return false;
      seen[item.chit_id] = 1;
      return true;
    })
    .sort(function (first, second) {
      return String(second.created_at || '').localeCompare(String(first.created_at || ''));
    })
    .slice(0, 20);
  return ORDERS;
}
/** A dropdown of orders with the current one chosen. */
function orderSelect(id, current, none) {
  var list = ORDERS || [],
    found =
      !current ||
      list.some(function (item) {
        return item.chit_id === current;
      });
  return (
    '<select data-cbsid="DOC001-S01" id="' + id + '" data-testid="' + id + '"><option value="">' + esc(none) + '</option>' +
    (found ? '' : '<option value="' + esc(current) + '" selected>The order it was drawn from</option>') + list
      .map(function (item) {
        return '<option value="' + esc(item.chit_id) + '"' + (item.chit_id === current ? ' selected' : '') + '>' + esc(orderLabel(item)) + '</option>';
      })
      .join('') +
    '</select>' +
    (ORDERS && !list.length
      ? '<div class="note" style="margin-top:4px" data-testid="orders-none">No recent orders yet. The form is filled from your own data.</div>'
      : '')
  );
}
/** Paints the network status pill. */
function paintPill(status) {
  var node = el('netpill');
  if (!node) return;
  if (status.online) {
    node.className = 'netpill';
    node.textContent = status.pending ? '● Online · syncing ' + status.pending : '● Online';
  } else {
    node.className = 'netpill off';
    node.textContent = '⚠ Offline · ' + (status.pending ? status.pending + ' pending' : 'work saved locally');
  }
}
function saveAF() {
  if (window.CBOffline && chosenForm) CBOffline.saveDraft('af.' + chosenForm, { ctx: CTX, manual: MANUAL });
}
function el(id) {
  return document.getElementById(id);
}
/** One call to the api with the session token; the answer is its status and parsed body. */
async function api(httpMethod, path, body) {
  var requestHeaders = { 'Content-Type': 'application/json' };
  if (sessionToken) requestHeaders.Authorization = 'Bearer ' + sessionToken;
  var reply = await fetch(API + path, { method: httpMethod, headers: requestHeaders, body: body ? JSON.stringify(body) : undefined });
  var parsed = null;
  try {
    parsed = await reply.json();
  } catch (failure) { cbQuiet('forms: the reply was not JSON, status words are used', failure); }
  var refusal = reply.ok ? null : cbRefusalError(reply, parsed); /* accounts-shell.js: the refusal keeps its code, hint and request id (laneRefusalShown) */
  return { status: reply.status, j: parsed, refusal: refusal };
}
function rungChip(s) {
  var c = { documented: 'c-documented', declared: 'c-declared', derived: 'c-derived' }[s] || 'c-none';
  return '<span class="chip ' + c + '">' + esc(s || 'missing') + '</span>';
}
function srcChip(s) {
  if (!s) return '';
  var c = s === 'order' ? 'c-order' : 'c-declared';
  return '<span class="chip ' + c + '">' + esc(s) + '</span>';
}

/* H23/H24: ONE sign-in. The shell above holds the one sign-in window; a session that ended is dropped and the window shows again (CBFrame.ended) - no second e-mail code here. */
function loginView() {
  CBFrame.ended();
}
/** Starts the page: loads the forms or asks to sign in. */
async function boot() {
  var reply = await api('GET', '/api/forms');
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  FORMS = (reply.j && reply.j.forms) || [];
  render();
  ordersLoad()
    .then(function () {
      var node = el('ctx');
      if (node) {
        CTX = (node.value || CTX || '').trim();
        var holder = node.parentNode;
        node.outerHTML = orderSelect('ctx', CTX, 'No order — fill from my data');
        node = el('ctx');
        if (node)
          node.onchange = function () {
            if (chosenForm) resolve();
          };
      }
    })
    .catch(function (failure) { cbQuiet('forms: the order pickers were not filled, they stay as drawn', failure); });
}
/** Paints the whole page. */
function render() {
  var picker =
    '<div class="card noprint"><div class="note" style="margin-bottom:7px;font-weight:700">Pick a form</div>' +
    FORMS.map(function (item) {
      return (
        '<div data-cbsid="DOC001-C01" class="formcard' +
        (chosenForm === item.key ? ' on' : '') +
        '" role="button" tabindex="0" aria-pressed="' + (chosenForm === item.key ? 'true' : 'false') + '" data-key="' +
        esc(item.key) + '"><div class="t">' +
        esc(item.title) +
        '</div><div class="a">' +
        esc(item.authority || '') +
        ' &middot; ' +
        item.field_count +
        ' fields</div></div>'
      );
    }).join('') +
    '<label for="ctx">Draw from one of your orders (optional)</label>' +
    orderSelect('ctx', CTX, 'No order — fill from my data') +
    '<div class="note" style="margin-top:4px">Pick an order to fill the buyer, invoice and value from it.</div>' + '</div>';
  el('app').innerHTML = picker + '<div id="work"></div>';
  if (chosenForm) resolve();
  var node = el('ctx');
  if (node)
    node.onchange = function () {
      if (chosenForm) resolve();
    };
}
/* WCAG 2.1.1 (L-ux-web-screens-27#L41): a form card is a button: Tab reaches it, Enter or Space picks it; one delegated listener reads data-key, so no key is built into an inline handler. */
const cardOf = (ev) => (ev.target && ev.target.closest ? ev.target.closest('.formcard[data-key]') : null);
document.addEventListener('click', function (ev) { var card = cardOf(ev); if (card) pick(card.getAttribute('data-key')); });
document.addEventListener('keydown', function (ev) {
  var card = cardOf(ev), on;
  if (!card || (ev.key !== 'Enter' && ev.key !== ' ')) return;
  ev.preventDefault(); pick(card.getAttribute('data-key')); on = document.querySelector('.formcard.on'); if (on) on.focus();
});
/** Chooses a form and clears the issued one. */
function pick(k) {
  chosenForm = k;
  ISSUED = null;
  _restored = false;
  var draft = window.CBOffline && CBOffline.loadDraft('af.' + k);
  if (draft && (draft.ctx || (draft.manual && Object.keys(draft.manual).length))) {
    MANUAL = draft.manual || {};
    CTX = draft.ctx || '';
    _restored = true;
  } else {
    MANUAL = {};
    CTX = ((el('ctx') || {}).value || '').trim();
  }
  render();
}
/** Resolves the typed context for the chosen form. */
async function resolve() {
  CTX = ((el('ctx') || {}).value || CTX || '').trim();
  saveAF();
  var node = el('work');
  node.innerHTML = loader('Filling from your data…');
  var reply = await api('POST', '/api/forms/' + chosenForm + '/resolve', { context_ref: CTX || undefined, manual: MANUAL });
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  RESOLVED = reply.j;
  drawForm();
}
/** the banner over the form: ready to issue, or the required boxes still empty */
function formBanner(resolved) {
  if (resolved.ready) return '<div class="banner ready">✓ Ready to issue &mdash; every required field is filled.</div>';
  var missingLabels = (resolved.unresolved_required || []).map(function (item) {
    return esc(item.label);
  });
  return '<div class="banner notready">Missing required: ' + (missingLabels.join(', ') || '—') + '</div>';
}
/** the form's boxes, one input each; a required box with no value is marked */
function formRows(fields) {
  return fields
    .map(function (item) {
      var missing = item.required && (item.value == null || item.value === '');
      return (
        '<div class="fld"><div class="lb">' +
        esc(item.label) +
        (item.required ? ' <span class="req">*</span>' : '') +
        ' ' +
        srcChip(item.source) +
        rungChip(item.rung) +
        '</div>' + '<input data-cbsid="DOC001-I01" class="' +
        (missing ? 'miss' : '') +
        '" data-fid="' +
        esc(item.id) +
        '" value="' +
        esc(item.value) +
        '" placeholder="' +
        (missing ? 'required — type it' : '—') +
        '" onchange="edit(this)"></div>'
      );
    })
    .join('');
}
/** the provenance line: how many boxes came from each source, and how full the form is (empty when the server sent none) */
function formProvenance(resolved) {
  if (!resolved.provenance) return '';
  return (
    '<div class="prov">Provenance: ' +
    Object.keys(resolved.provenance)
      .map(function (item) {
        return resolved.provenance[item] + ' ' + esc(item);
      })
      .join(' &middot; ') +
    ' &middot; ' +
    ((resolved.completeness || {}).pct || 0) +
    '% filled</div>'
  );
}
/** Paints the chosen form's fields and the issue button. */
function drawForm() {
  var resolved = RESOLVED || {};
  var restoredNote = _restored ? '<div class="restored">↩ Restored your unsaved draft &mdash; nothing was lost.</div>' : '';
  _restored = false;
  el('work').innerHTML =
    '<div class="card noprint"><div class="row" style="justify-content:space-between"><b style="font-size:14px">' +
    esc(resolved.title || chosenForm) +
    '</b><span class="note">' +
    esc(resolved.authority || '') +
    '</span></div>' +
    restoredNote +
    formBanner(resolved) +
    formRows(resolved.fields || []) +
    formProvenance(resolved) +
    '<div class="row" style="margin-top:12px"><button data-cbsid="DOC001-B01" class="ok" id="issueBtn" ' +
    (resolved.ready ? '' : 'disabled') +
    ' onclick="issue()">Issue &amp; freeze</button>' + '<button data-cbsid="DOC001-B02" class="gh" onclick="resolve()">Re-fill</button></div>' + '<div class="note" style="margin-top:8px">' +
    esc(resolved.note || '') +
    '</div><div id="issueErr" class="err"></div></div>';
}
function edit(node) {
  var id = node.getAttribute('data-fid');
  var typed = node.value.trim();
  if (typed) MANUAL[id] = typed;
  else delete MANUAL[id];
  resolve();
}
/** Issues the form, unless offline. */
async function issue() {
  if (window.CBOffline && !CBOffline.online()) {
    el('issueErr').innerHTML =
      '<span class="note" style="color:var(--warn)">⏳ You&rsquo;re offline &mdash; your filled form is saved as a draft. Issue it when you&rsquo;re back online (issuing needs the server to freeze &amp; number it).</span>';
    return;
  }
  el('issueBtn').disabled = true;
  var reply = await api('POST', '/api/forms/' + chosenForm + '/issue', { context_ref: CTX || undefined, manual: MANUAL });
  if (reply.status === 200) {
    ISSUED = reply.j;
    if (window.CBOffline) CBOffline.clearDraft('af.' + chosenForm);
    loadInstance(reply.j.form_id);
  } else {
    el('issueErr').textContent = (reply.j && (reply.j.message || reply.j.error)) || 'Issue failed (' + reply.status + ')';
    el('issueBtn').disabled = false;
  }
}
async function loadInstance(id) {
  var reply = await api('GET', '/api/forms/instances/' + id);
  if (reply.status !== 200) {
    el('issueErr').textContent = 'Loaded, but could not fetch the frozen form.';
    return;
  }
  drawDoc(reply.j);
}
/** the buttons over an issued document: sign, print, a new form, and filing it on a chit of the rail */
function docControls(inst) {
  return (
    '<div class="card noprint"><div class="banner ready">✓ Issued &amp; frozen' +
    (inst.signed_at ? ' &amp; signed' : '') +
    '.</div><div class="row">' +
    (inst.signed_at ? '' : '<button data-cbsid="DOC001-B03" class="pri" data-form-id="' + esc(inst.form_id) + '" onclick="sign(this.dataset.formId)">Sign (authorised signatory)</button>') +
    '<button data-cbsid="DOC001-B04" class="gh" onclick="window.print()">Print / Save PDF</button>' + '<button data-cbsid="DOC001-B05" class="gh" onclick="pick(\'' +
    escJs(chosenForm) +
    '\')">New form</button></div><div id="signErr" class="err"></div>' + '<label style="margin-top:12px">Transfer on the rail — file onto a chit (per-copy)</label>' +
    '<div class="row"><div style="flex:1;min-width:150px">' +
    orderSelect('attach_chit', CTX, 'Pick the order to file it on') +
    '</div>' + '<button data-cbsid="DOC001-B06" class="ok" onclick="attach(\'' +
    escJs(inst.form_id) +
    '\')">File on rail</button></div>' + '<div id="attachMsg" style="margin-top:6px"></div>' +
    '<div class="note" style="margin-top:4px">Files the frozen form as an attachment on that chit — every participant gets their own copy to view, verify at source, or dispute.</div></div>'
  );
}
/** Paints the issued document. */
function drawDoc(inst) {
  var fields = inst.fields || [];
  var body = fields
    .filter(function (item) {
      return item.value != null && item.value !== '';
    })
    .map(function (item) {
      return '<div class="drow"><div class="dk">' + esc(item.label) + '</div><div class="dv">' + esc(item.value) + '</div></div>';
    })
    .join('');
  var signatoryText = inst.signatory
    ? '<div class="sigline">' +
      esc(inst.signatory.name) +
      (inst.signatory.designation ? '<br><span class="sigdesc">' + esc(inst.signatory.designation) + '</span>' : '') +
      '</div>'
    : '<div class="sigline signblank">Signature</div>';
  var doc =
    '<div class="doc"><h2>' +
    esc(inst.title) +
    '</h2><div class="auth">' +
    esc((RESOLVED && RESOLVED.authority) || '') +
    '</div>' +
    body +
    '<div class="sig"><div>' +
    (inst.signed_at ? '<div class="note" style="color:var(--ok);font-weight:700">Signed ' + esc(String(inst.signed_at).slice(0, 10)) + '</div>' : '') +
    '</div>' +
    signatoryText +
    '</div>' + '<div class="meta">Issued via Chit &amp; Bridge &middot; content hash ' +
    esc(String(inst.content_hash || '').slice(0, 24)) +
    '… &middot; This is a self-prepared submission; verify at the issuing authority.</div></div>';
  el('work').innerHTML = docControls(inst) + doc;
}
async function sign(id) {
  var reply = await api('POST', '/api/forms/instances/' + id + '/sign', {});
  if (reply.status === 200) {
    loadInstance(id);
  } else {
    el('signErr').textContent = (reply.j && (reply.j.message || reply.j.error)) || 'Sign failed (' + reply.status + ')';
  }
}
/** Attaches the issued form to a chit. */
async function attach(id) {
  var chitId = ((el('attach_chit') || {}).value || '').trim();
  if (!chitId) {
    el('attachMsg').innerHTML = '<span class="err">Pick the order to file it on.</span>';
    return;
  }
  el('attachMsg').innerHTML = '<span class="note">Filing on the rail…</span>';
  var reply = await api('POST', '/api/forms/instances/' + id + '/attach', { chit_id: chitId });
  if (reply.status === 200) {
    el('attachMsg').innerHTML =
      '<span class="note" style="color:var(--ok);font-weight:700">✓ Filed on the rail &mdash; attachment ' +
      esc(String(reply.j.attachment_id).slice(0, 8)) +
      '… delivered to ' +
      (reply.j.participants || 1) +
      ' participant copy(ies).</span>';
  } else {
    el('attachMsg').innerHTML =
      '<span class="err">' + esc((reply.j && (reply.j.message || reply.j.error)) || 'Attach failed (' + reply.status + ')') + '</span>';
  }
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
var FRAME = CBFrame.mount({ app: 'documents', work: document.querySelector('.wrap') });
sessionToken = FRAME.token;
if (sessionToken) {
  boot();
} else {
  signInAbove(el('app'), 'forms-signin'); /* sign-in-above.js: the one signed-out pane */
}
