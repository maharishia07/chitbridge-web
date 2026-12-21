/* app/country-lab-page.js — Country Lab page: the page's own code.
 * ID        CLB001
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the "this shop" rule, the pickers and the repaint, the "where ChitBridge is" block, the Labs frame, the views and the page start
 * CALLED BY country-lab.html (<script src>, same place the inline script sat; last of the page's own files: it starts the page)
 * FLOW      packs read → repaint (status · pickers · cart · rows · bill · this shop · where we are) → a picker or keystroke repaints; a signed-in shop opens on its own country
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';

/* ── this shop: the owner's rule in plain words (a shop never changes country once it has a product or a transaction), the list read off the rows that differ ── */
/** the card for a shop that can still change country: what the other pack would re-derive, read off the rows that differ */
function existingRederiveHTML(toName) {
  var changed = ROWS.filter(function (item) {
    return !verdictOf(item[0], FACTS.from, FACTS.to).same;
  }).map(function (item) {
    return item[1];
  });
  var inner;
  if (!FACTS.to) inner = '<b>' + esc(toName) + '</b> has no pack, so nothing can be re-derived: ' + esc(STATUS.to.why);
  else if (changed.length)
    inner =
      'No product or transaction yet, so the country can still be corrected. Registered in <b>' + esc(toName) + '</b> instead, the ' + esc(toName) +
      ' pack would re-derive:' + list(changed.map(esc)) + '<span class="hint">Nothing else moves: nothing is recorded yet.</span>';
  else inner = 'The two packs agree on every row — nothing would be re-derived.';
  return '<div class="card" data-testid="cl-rederive">' + inner + '</div>';
}
/** the card for a shop that has a product or a transaction: its country is final, and what to do instead */
function existingBlockedHTML(fromName, toName) {
  return (
    '<div class="card blocked" data-testid="cl-blocked"><b>Final.</b> This shop is registered in ' + esc(fromName) +
    ' and has a product or a transaction, so its country never changes.' +
    '<div style="margin-top:4px"><b>What to do:</b> register a ' + esc(toName) + ' shop as a new entity; it reads the ' + esc(toName) +
    " pack from day one. This shop's books stay as they are.</div>" +
    fold(
      'why',
      '<div>Its ledgers, its year and its tax heads were written under the ' + esc(fromName) +
        ' pack. Another pack would read them under rules they were not written to, so the server refuses — never a silent switch.</div>'
    ) +
    '</div>'
  );
}
/** the "this shop" block: final when the shop has a product or a transaction, else what the other country's pack would re-derive */
function paintExisting() {
  var target = document.getElementById('existing');
  var fromName = countryName(labState.from),
    toName = countryName(labState.to);
  target.innerHTML = labState.fixed ? existingBlockedHTML(fromName, toName) : existingRederiveHTML(toName);
}

/* ── the pickers and the repaint ───────────────────────────────────────────────────────────────────────────── */
var PACKS = { from: null, to: null },
  FACTS = { from: null, to: null },
  STATUS = { from: null, to: null };
/** the picker's options: every country offered, the pack it reads (or "no pack"), the current one selected */
function optionsHTML(current) {
  return countries()
    .map(function (code) {
      var status = statusOf(code);
      var packWords = status.pack ? ' · ' + esc(status.pack) + ' pack ' + esc(status.version) : ' — no pack';
      return '<option value="' + esc(code) + '"' + (code === current ? ' selected' : '') + '>' + esc(status.name || countryName(code)) + packWords + '</option>';
    })
    .join('');
}
/** the line under a picker: the pack, its version, whether an accountant of that country verified it, its money and year (or why there is no pack) */
function statusHTML(side) {
  var status = STATUS[side],
    pack = PACKS[side];
  if (!pack) return '<span class="chip warn">no pack</span> <b>' + esc(status.name) + '</b> — ' + esc(status.why);
  return (
    '<span class="chip ok">' + esc(pack.id) + ' pack ' + esc(pack.version) + '</span> <b>' + esc(pack.name) + '</b> · ' +
    (pack.verified ? 'verified' : 'not yet verified by an accountant of that country') + ' · ' + esc(pack.currency) + ' · year from ' + esc(monthName(pack.fiscalYear.startMonth))
  );
}
/** read both sides again from the registry (status, pack, facts) */
function readBothSides() {
  ['from', 'to'].forEach(function (side) {
    STATUS[side] = statusOf(labState[side]);
    PACKS[side] = packOf(labState[side]);
  });
  /* the facts read the billed cart (the tax-invoice rule depends on the total), so the bill comes first */
  FACTS.from = factsOf(PACKS.from);
  FACTS.to = factsOf(PACKS.to);
}
/** paint the pickers, their status lines, the packs' source line and the "side by side" sentence */
function paintPickers() {
  var packs = CBRegulation.list();
  document.getElementById('from').innerHTML = optionsHTML(labState.from);
  document.getElementById('to').innerHTML = optionsHTML(labState.to);
  document.getElementById('status-from').innerHTML = statusHTML('from');
  document.getElementById('status-to').innerHTML = statusHTML('to');
  document.getElementById('src').textContent =
    'packs: ' +
    packs
      .map(function (item) {
        return item.id + ' ' + item.version;
      })
      .join(' · ');
  document.getElementById('what').innerHTML =
    'Side by side: <b>' + esc(countryName(labState.from)) + '</b> with <b>' + esc(countryName(labState.to)) + '</b>. Pick any of the ' + packs.length + ' packs on either side.';
}
/** everything on the page, painted again from the lab's state */
function repaint() {
  if (!FUEL) return;
  readBothSides();
  paintPickers();
  paintCart();
  paintRows();
  paintBill();
  paintExisting();
  paintReady();
}

/* ── CL3 · "Where ChitBridge is for <TO country>": the rows CBCountryReady gives, painted in this page's .kv look. Nothing is added up here. ── */
var READY = null;
/** one readiness row: its mark, the area and the line the reader gives, in the page's .kv look */
function readyRowHTML(row) {
  return (
    '<div class="kv" data-testid="cl-ready-row" data-state="' + esc(row.state) + '"><span><span aria-hidden="true">' + esc(row.sym) + '</span> ' +
    esc(row.area) + '</span><span>' + esc(row.line) + '</span></div>'
  );
}
/** the block's body for what the reader gave: an honest "could not read", the reader's "none", or the pack line and its rows */
function readyBodyHTML(view) {
  if (!view) return '<span class="hint" data-testid="cl-ready-none">Could not read where ChitBridge is for each country.</span>';
  if (!view.known) return '<span class="hint" data-testid="cl-ready-none">' + esc(view.none) + '</span>';
  return '<div class="hint" data-testid="cl-ready-pack" style="margin-bottom:4px">' + esc(view.pack) + '</div>' + view.rows.map(readyRowHTML).join('');
}
/** the readiness file, read once and kept (null when the reader is missing or the read fails) */
function readyData() {
  if (READY) return READY;
  READY = window.CBCountryReady
    ? CBCountryReady.load().catch(function (failure) {
        if (window.cbQuiet) window.cbQuiet('country-lab:ready', failure); /* the readiness file could not be read: the block says so */
        return null;
      })
    : Promise.resolve(null);
  return READY;
}
/** the "where ChitBridge is" block for the TO country, painted when the readiness file has been read (and the picker has not moved on meanwhile) */
function paintReady() {
  var target = document.getElementById('ready'),
    heading = document.getElementById('ready-sec'),
    code = labState.to,
    name = countryName(code);
  if (!READY) target.innerHTML = '<span class="hint">…</span>';
  readyData().then(function (data) {
    if (labState.to !== code) return;
    var view = data ? CBCountryReady.view(data, code, name) : null;
    heading.textContent = view ? view.title : 'Where ChitBridge is';
    target.innerHTML = readyBodyHTML(view);
  });
}

/* ── the frame, the views and the page start ─────────────────────────────────────────────────────────────── */
/** a Labs-frame section was pressed: show its view (the side-by-side tool for any but Countries and All countries) and scroll "Where we are" into view */
function showSection(section) {
  showView(section === 'countries' || section === 'all' ? section : 'compare');
  var heading = section === 'ready' ? document.getElementById('ready-sec') : null;
  if (heading && heading.scrollIntoView) heading.scrollIntoView({ block: 'start' });
}
/** CL3 · the standard frame around the lab: header + avatar (Sign in when signed out) + skeleton + kural. Public: no sign-in window. */
var FRAME = window.CBFrame
  ? CBFrame.lab({
      app: 'country-lab',
      name: 'Country Lab',
      icon: '§',
      kural: 'planning',
      work: document.getElementById('cl'),
      svg: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
      active: labView(),
      sections: [
        { k: 'countries', label: 'Countries', icon: 'M4 5h16M4 12h16M4 19h16' },
        { k: 'all', label: 'All countries', icon: 'M3 5h18v14H3zM3 10h18M9 5v14' },
        { k: 'compare', label: 'Side by side', icon: 'M4 5h7v14H4zM13 5h7v14h-7z' },
        { k: 'ready', label: 'Where we are', icon: 'M5 12l4 4 10-10' }
      ],
      onSection: showSection
    })
  : null;
/** R6: which view the address asks for — #/compare (the side-by-side tool) or the Countries view (default; #/countries/<CC> picks one) */
function labView() {
  return /^#\/compare/.test(location.hash) ? 'compare' : /^#\/all/.test(location.hash) ? 'all' : 'countries';
}
/** put the view in the address (without a history entry) unless it is there already */
function writeViewHash(view) {
  if (new RegExp('^#/' + view).test(location.hash)) return;
  try {
    history.replaceState(null, '', '#/' + view);
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('country-lab:hash', failure);
  }
}
/** show one of the three views and keep the address in step for the two that have one */
function showView(view) {
  document.getElementById('cp').hidden = view !== 'countries';
  document.getElementById('cpall').hidden = view !== 'all';
  document.getElementById('cmpview').hidden = view !== 'compare';
  if (view === 'all' || view === 'compare') writeViewHash(view);
}
if (window.CBCountryProfiles && CBCountryProfiles.mountAll) CBCountryProfiles.mountAll(document.getElementById('cpall'));
if (window.CBCountryProfiles) CBCountryProfiles.mount(document.getElementById('cp'), (/^#\/countries\/([A-Za-z]{2})/.exec(location.hash) || [])[1]);
showView(labView());
repaint();

/* H-F-06 (batch 1128): a signed-in shop opens the Compare on ITS OWN country, not India's. The other side is the first pack that is not the shop's. */
/** the signed-in session's token (null when signed out or the saved session cannot be read) */
function savedToken() {
  try {
    return (JSON.parse(localStorage.getItem('cb_sess') || 'null') || {}).token || null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('country-lab: the saved session could not be read', failure);
    return null;
  }
}
/** the two-letter country of the entity the api returned ('' when it names none) */
function entityCountry(body) {
  var entity = (body && body.data) || body || {};
  entity = entity.entity || entity;
  return String(entity.country_code || entity.country || '').toUpperCase();
}
/** move the lab to the shop's own country on the FROM side, and to the first other pack on the TO side */
function adoptShopCountry(code) {
  if (!/^[A-Z]{2}$/.test(code) || code === labState.from) return;
  labState.from = code;
  labState.to = CBRegulation.list()
    .map(function (item) {
      return item.id;
    })
    .filter(function (other) {
      return other !== code;
    })[0];
  repaint();
}
/** a signed-in shop reads its own entity once and opens the compare on that country */
function openOnShopCountry() {
  var token = savedToken();
  if (!token || !window.CB_API) return;
  fetch(window.CB_API + '/api/entities/me', { headers: { Authorization: 'Bearer ' + token } })
    .then(function (reply) {
      return reply.ok ? reply.json() : null;
    })
    .then(function (body) {
      adoptShopCountry(entityCountry(body));
    })
    .catch(function (failure) {
      if (window.cbQuiet) window.cbQuiet('country-lab:shop-country', failure);
    });
}
openOnShopCountry();
