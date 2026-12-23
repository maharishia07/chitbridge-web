/* know-your-business-page.js — THE KNOW YOUR BUSINESS PAGE'S OWN CODE: the four tabs (yourself, position, risk, field), the credentials list and the CBFrame mount.
 * ID        KYP001
 * OWNER     cb-compliance
 * RISK      personal-data
 * OWNS      load · showTab · go · tabFromHash · renderYourself · addCred · renderPosition · renderRisk · renderField · runField · shell · the page's api() · paintPill
 * CALLED BY know-your-business.html (<script src>, the page's last script: after cb-offline.js and sign-in-above.js)
 * FLOW      load → CBFrame.mount → no token → signInAbove · token → load → GET /api/entities/me · /api/kyb/* → the tab's render
 * CARD      28-platform-and-operations/know-your-business
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level var/function are the page's shared globals (the html's own onclick handlers call them), exactly as when they sat inline.
 */
var API = cbApiParam(new URLSearchParams(location.search).get('api')) || (window.CBShell && CBShell.apiBase && CBShell.apiBase()) || window.CB_API;
var sessionToken = null,
  activeTab = 'yourself',
  _stage = 'email';
/** the little online/offline pill: its words and colour from the connection state */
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
function saveKyb() {
  if (window.CBOffline) CBOffline.saveDraft('kyb.cred', { title: (el('nc_title') || {}).value || '' });
}
function el(id) {
  return document.getElementById(id);
}
/** one call to the api with the session token; the answer is its status and parsed body */
async function api(httpMethod, path, body) {
  var requestHeaders = { 'Content-Type': 'application/json' };
  if (sessionToken) requestHeaders.Authorization = 'Bearer ' + sessionToken;
  var reply = await fetch(API + path, { method: httpMethod, headers: requestHeaders, body: body ? JSON.stringify(body) : undefined });
  var j = null;
  try {
    j = await reply.json();
  } catch (e) {
    cbQuiet('kyb: the reply was not JSON, status words are used', e);
  }
  var refusal = reply.ok ? null : cbRefusalError(reply, j); /* accounts-shell.js: the refusal keeps its code, hint and request id (laneRefusalShown) */
  return { status: reply.status, j: j, refusal: refusal };
}
function rungChip(r) {
  var c = r ? 'r-' + r : 'r-null';
  return '<span class="rung ' + c + '">' + esc(r || 'not held') + '</span>';
}

/* H23/H24: ONE sign-in. The shell above holds the one sign-in window; a session that ended is dropped and the window shows again (CBFrame.ended) - no second e-mail code here. */
function loginView() {
  CBFrame.ended();
}
/* draws the tab strip and the area under it, and puts the keyboard focus back on the tab that had it */
function shell() {
  var hadFocus = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('tab');
  el('app').innerHTML =
    '<div class="tabs" role="tablist" aria-label="Know your business" onkeydown="tabKey(event)">' +
    ['yourself|Yourself', 'position|Position', 'risk|Risk', 'field|Field']
      .map(function (item) {
        var k = item.split('|')[0],
          l = item.split('|')[1];
        return '<button type="button" role="tab" id="kyb_tab_' + k + '" aria-selected="' + (activeTab === k) + '" tabindex="' + (activeTab === k ? 0 : -1) + '" data-cbsid="KYB001-C01" class="tab' + (activeTab === k ? ' on' : '') + '" data-tab="' + k + '" onclick="go(this.dataset.tab)">' + l + '</button>';
      })
      .join('') +
    '</div><div id="body" role="tabpanel" aria-labelledby="kyb_tab_' + activeTab + '">' + loader('Loading…') + '</div>';
  if (hadFocus) el('kyb_tab_' + activeTab).focus(); /* the tabs are drawn again: the keyboard keeps its place */
}
/** the tab strip by keyboard: arrows move to the next or previous tab (and wrap), Home and End to the first and last; Enter and Space are the button's own */
function tabKey(event) {
  var at = TAB_NAMES.indexOf(activeTab),
    to = -1;
  if (event.key === 'ArrowRight') to = (at + 1) % TAB_NAMES.length;
  else if (event.key === 'ArrowLeft') to = (at + TAB_NAMES.length - 1) % TAB_NAMES.length;
  else if (event.key === 'Home') to = 0;
  else if (event.key === 'End') to = TAB_NAMES.length - 1;
  if (to < 0) return;
  event.preventDefault();
  goToTab(TAB_NAMES[to]);
}
var TAB_NAMES = ['yourself', 'position', 'risk', 'field'];
function hashName() {
  return (location.hash || '').replace(/^#\/?/, '');
}
/** UX-102: the tab the address names (#position); anything else is Yourself, so Back and a shared link land where they were */
function tabFromHash() {
  var named = hashName();
  return TAB_NAMES.indexOf(named) >= 0 ? named : 'yourself';
}
/** draws one tab: the strip, then that tab's own read */
function showTab(tabName) {
  activeTab = tabName;
  shell();
  load();
}
/** a tap on a tab writes the address; the hashchange below paints it, so the tap and Back take the same road */
function goToTab(tabName) {
  if (hashName() === tabName) return showTab(tabName);
  location.hash = tabName;
}
window.go = goToTab; /* the tab buttons call go('position') from their onclick */
window.addEventListener('hashchange', function () {
  if (sessionToken && tabFromHash() !== activeTab) showTab(tabFromHash());
});
async function load() {
  var node = el('body');
  node.innerHTML = loader('Computing from your data…');
  if (activeTab === 'yourself') return renderYourself(node);
  if (activeTab === 'position') return renderPosition(node);
  if (activeTab === 'risk') return renderRisk(node);
  if (activeTab === 'field') return renderField(node);
}

// ── YOURSELF ──
/** the "add a credential we don't know" card: a name box (an unsaved name is put back) and its Add button */
function addCredentialCard() {
  return (
    '<div class="card"><div class="sec" style="margin-top:0">Add a credential we don&rsquo;t know</div><div class="note" style="margin-bottom:6px">A local permit, a council licence &mdash; anything. It lands <b>declared</b>; it rises to <b>documented</b> when you attach a real owned document. The list you add IS the roadmap.</div>' +
    '<div class="row"><input data-cbsid="KYB001-I01" id="nc_title" placeholder="Credential name, e.g. Local permit" aria-label="Credential name" style="flex:1 1 260px;min-width:0" value="' +
    esc(((window.CBOffline && CBOffline.loadDraft('kyb.cred')) || {}).title || '') +
    '" oninput="saveKyb()"><button data-cbsid="KYB001-B01" class="pri" onclick="addCred()">Add</button></div><div id="nc_err" class="err"></div></div>'
  );
}
/** one credential as a row: its title, valid-until day, an expired or expiring tag, and the rung chip */
function credentialRow(credential) {
  var expiry = credential.expired
    ? '<span class="exp gone">expired</span>'
    : credential.expiring
      ? '<span class="exp soon">expires in ' + esc(String(credential.days_left)) + 'd</span>'
      : '';
  return (
    '<div class="cred"><span class="nm">' +
    esc(credential.title) +
    '</span>' +
    (credential.valid_until ? '<span class="asof">to ' + esc(String(credential.valid_until).slice(0, 10)) + '</span>' : '') +
    expiry +
    rungChip(credential.rung) +
    '</div>'
  );
}
/** K4: what applies to THIS business first; the rest folded under "Other certificates" (the server says which: `applies`) */
function credentialList(credentials) {
  var mine = credentials.filter(function (item) {
      return item.applies !== false;
    }),
    other = credentials.filter(function (item) {
      return item.applies === false;
    });
  return (
    (mine.length ? mine.map(credentialRow).join('') : emptyState('○', 'No credentials yet. Add one above.')) +
    (other.length
      ? '<details class="other" data-testid="kyb-other"><summary style="cursor:pointer;font-size:12.5px;font-weight:700;padding:9px 4px">Other certificates (' +
        other.length +
        ') &mdash; for other countries or trades</summary>' +
        other.map(credentialRow).join('') +
        '</details>'
      : '')
  );
}
/** the count line over the list: held, verified, documented, declared and (when any) expiring */
function credentialCounts(summary) {
  return (
    (summary.held || 0) +
    ' held &middot; ' +
    (summary.verified || 0) +
    ' verified &middot; ' +
    (summary.documented || 0) +
    ' documented &middot; ' +
    (summary.declared || 0) +
    ' declared' +
    (summary.expiring ? ' &middot; ' + summary.expiring + ' expiring' : '')
  );
}
/** the Yourself tab: what the shop holds, the add card, and the server's note */
async function renderYourself(node) {
  var reply = await api('GET', '/api/kyb/yourself');
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  var facts = (reply.j && reply.j.facts) || {};
  node.innerHTML =
    '<div class="card"><div class="row" style="justify-content:space-between"><b style="font-size:14px">What you hold</b><span class="note">' +
    credentialCounts(facts.summary || {}) +
    '</span></div>' +
    credentialList(facts.credentials || []) +
    '</div>' +
    addCredentialCard() +
    '<div class="note" style="padding:0 4px">' +
    esc((reply.j && reply.j.note) || '') +
    '</div>';
}
/** sends the typed credential name straight to the api (no offline queue here); repaints on success, says why on a refusal */
async function addCredDirect(title) {
  var reply = await api('POST', '/api/kyb/credential', { title: title });
  if (reply.status === 200) {
    load();
  } else {
    el('nc_err').textContent = (reply.j && reply.j.message) || 'Failed';
  }
}
/** sends the typed credential name through the offline queue: now, or kept and said so when the device is offline */
async function addCredQueued(title) {
  var res = await CBOffline.submit({ method: 'POST', path: '/api/kyb/credential', body: { title: title } });
  CBOffline.clearDraft('kyb.cred');
  if (res.queued) {
    if (el('nc_title')) el('nc_title').value = '';
    el('nc_err').innerHTML = '<span class="note">⏳ Offline — queued; it\'ll be added when you\'re back online.</span>';
  } else if (res.ok) {
    load();
  } else {
    el('nc_err').textContent = 'Failed (' + res.status + ')';
  }
}
/** add the typed credential name as a declared credential, then repaint the list (it rises to documented when an owned document is attached) */
async function addCred() {
  var title = ((el('nc_title') || {}).value || '').trim();
  if (!title) {
    el('nc_err').textContent = 'Enter a name';
    return;
  }
  return window.CBOffline ? addCredQueued(title) : addCredDirect(title);
}

// ── POSITION (directional selling avenues) ──
/** one box of the reach picture: its heading, then a pill per destination, or the words for none */
function reachBucket(kind, headingHtml, colour, pills, noneWords) {
  return (
    '<div class="bucket ' + kind + '"><div class="bh" style="color:var(' + colour + ')">' + headingHtml + '</div>' +
    (pills.length ? pills.join('') : '<span class="note">' + noneWords + '</span>') +
    '</div>'
  );
}
/** where the shop can sell, in three boxes: reachable now, one step away, structurally blocked */
function reachBuckets(reach) {
  var now = (reach.reachable_now || []).map(function (item) {
    return '<span class="pill">' + esc(item.dest) + '</span>';
  });
  var step = (reach.one_step || []).map(function (item) {
    return '<span class="pill">' + esc(item.dest) + ' <span class="note">&mdash; needs ' + esc(item.needs || '') + '</span></span>';
  });
  var blocked = (reach.structural || []).map(function (item) {
    return '<span class="pill">' + esc(item.dest) + ' <span class="note">&mdash; ' + esc((item.blocked_by || []).join(', ')) + '</span></span>';
  });
  return (
    reachBucket('now', '✓ Reachable now', '--ok', now, 'none yet') +
    reachBucket('step', '<span class=arw>→</span> One step away', '--blue', step, 'none') +
    reachBucket('struct', '■ Structural (not now)', '--wall', blocked, 'none')
  );
}
/** the gaps under one market: each one's kind, its title, and what closing it unlocks or why it is structural */
function laneGaps(lane) {
  return (lane.gaps || [])
    .map(function (entry) {
      return (
        '<div class="gap"><span class="k ' +
        entry.kind +
        '">' +
        esc(entry.kind) +
        '</span>' +
        esc(entry.title) +
        (entry.kind === 'closeable' ? ' <span class="note">(' + esc(String(entry.unlocks)) + ' market' + (entry.unlocks > 1 ? 's' : '') + ')</span>' : '') +
        (entry.kind === 'structural' ? ' <span class="note">&mdash; ' + esc(entry.note || '') + '</span>' : '') +
        '</div>'
      );
    })
    .join('');
}
/** one market: its name, the readiness bar with met of total, and its gaps */
function laneCard(lane) {
  return (
    '<div class="lane"><div class="row" style="justify-content:space-between"><b>' +
    esc(lane.dest_name) +
    '</b><span class="note">' +
    esc(String(lane.readiness_pct)) +
    '% &middot; ' +
    lane.met +
    '/' +
    lane.total +
    ' met</span></div><div class="bar"><i style="width:' +
    Math.max(2, lane.readiness_pct) +
    '%"></i></div>' +
    (laneGaps(lane) || '<span class="note">nothing missing</span>') +
    '</div>'
  );
}
/** the Position tab: where the shop can sell directionally, then each market */
async function renderPosition(node) {
  var reply = await api('GET', '/api/kyb/position'); /* CMP-1: the server's stated country and trade (readiness.laneOf), never paint / India */
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  var facts = (reply.j && reply.j.facts) || {};
  node.innerHTML =
    '<div class="card"><b style="font-size:14px">Where you can sell &mdash; directionally</b>' +
    reachBuckets(facts.reach || {}) +
    '</div><div class="card"><div class="sec" style="margin-top:0">Per market</div>' +
    ((facts.lanes || []).map(laneCard).join('') || emptyState('○', 'No lanes.')) +
    '</div><div class="note" style="padding:0 4px">' +
    esc((reply.j && reply.j.note) || '') +
    '</div>';
}

// ── RISK ──
/** one flagged exposure: the fact and its detail, marked high when the server says so */
function exposureRow(exposure) {
  return (
    '<div class="expo ' +
    (exposure.severity === 'high' ? 'high' : '') +
    '"><div class="f">' +
    esc(exposure.fact) +
    '</div><div class="d">' +
    esc(exposure.detail || '') +
    '</div></div>'
  );
}
/** the exposures list, or the words for none flagged */
function exposureList(exposures) {
  return exposures.length
    ? exposures.map(exposureRow).join('')
    : emptyState('○', 'No exposures flagged from your current data. Good — or too little history yet.');
}
/** the counterparties the business leans on, each with its share (empty when none) */
function partyRows(concentration) {
  return (concentration.parties || [])
    .map(function (item) {
      return '<div class="cred"><span class="nm">' + esc(item.counterparty) + '</span><span class="note">' + esc(String(item.pct)) + '%</span></div>';
    })
    .join('');
}
/** the Risk tab: where the exposure sits, and the business by counterparty */
async function renderRisk(node) {
  var reply = await api('GET', '/api/kyb/risk');
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  var facts = (reply.j && reply.j.facts) || {},
    concentration = facts.concentration || {};
  var parties = partyRows(concentration);
  node.innerHTML =
    '<div class="card"><b style="font-size:14px">Where your exposure sits</b><div style="margin-top:8px">' +
    exposureList(facts.exposures || []) +
    '</div><div class="disclaim">' +
    esc((reply.j && reply.j.note) || '') +
    '</div></div>' +
    (parties
      ? '<div class="card"><div class="sec" style="margin-top:0">Business by counterparty (' + (concentration.chits || 0) + ' records)</div>' + parties + '</div>'
      : '');
}

// ── FIELD (walled off) ──
/** the Field tab: a walled-off, outward-looking search that is run on request */
async function renderField(node) {
  node.innerHTML =
    '<div class="wallcard"><div class="wallbanner">⚠ Looks OUTWARD &mdash; unverified. Everything here is found on the web; verify at the source before you act. This never returns buyers to contact &mdash; only where demand is and whether you can reach it.</div>' +
    '<b style="font-size:14px">Where&rsquo;s the demand &mdash; and can you reach it?</b><div class="note" style="margin:5px 0 10px">One search, narrowed by your own profile (categories, credentials, appetite). Metered; the same profile the same day is free.</div>' +
    '<button data-cbsid="KYB001-B02" class="pri" onclick="runField()">Run field search</button><div id="fld" style="margin-top:12px"></div></div>';
}
/** runs the field search narrowed by the shop's own profile and paints each demand signal with its source (http and https links only) */
async function runField() {
  var host = el('fld');
  host.innerHTML = '<div class="note">Searching (narrowed by your profile)…</div>';
  var reply = await api('POST', '/api/kyb/field');
  if (reply.status === 401) {
    sessionToken = null;
    return loginView('Session expired');
  }
  var j = reply.j || {};
  if (j.configured === false) {
    host.innerHTML = '<div class="note" style="font-style:italic">' + esc(j.note || 'Field search not connected yet.') + '</div>';
    return;
  }
  var res = j.results || [];
  var html = res.length
    ? res
        .map(function (x) {
          return (
            '<div class="fres"><b>' +
            esc(x.market) +
            '</b> ' +
            rungChip('declared') +
            '<div class="note">' +
            esc(x.demand || '') +
            '</div>' +
            (/^https?:\/\//i.test(String(x.source_url || '').trim())
              ? '<a href="' +
                esc(String(x.source_url).trim()) + /* reviews11 GF-20 N22: http(s) only — a javascript: link survives esc() and runs on click */
                '" target="_blank" rel="noopener">source</a> <span class="asof">as of ' +
                esc(String(x.as_of).slice(0, 10)) +
                '</span>'
              : '') +
            '</div>'
          );
        })
        .join('')
    : emptyState('○', 'No demand signals returned.');
  host.innerHTML =
    html + '<div class="note" style="margin-top:8px;font-style:italic">' + esc(j.note || '') + (j.cached ? ' &middot; (cached &mdash; free)' : '') + '</div>';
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
var FRAME = CBFrame.mount({ app: 'kyb', work: document.querySelector('.wrap') });
sessionToken = FRAME.token;
if (sessionToken) {
  activeTab = tabFromHash();
  shell();
  load();
} else {
  signInAbove(el('app'), 'kyb-signin'); /* sign-in-above.js: the one signed-out pane */
}
