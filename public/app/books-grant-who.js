/**
 * books-grant-who.js — NET-105, the "Who" box of Give access: each firm by name AND handle, and a search over them.
 *
 * OWNS      the firms the owner may give access to as one list (the page's network parents plus the ones the server named, once each, with the handle from either), the label "Name · handle", the Who options for what was typed
 * CALLED BY books-grant-member.js (giveForm, openGive, allParents)
 * FLOW      merge(own, server) → [{ id, name, handle }] → options(parents, typed, picked) → <option> lines; wire(parents, then) → the search box narrows the options
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * ID        NET004
 * OWNER     cb-network
 * RISK      plain
 *
 * One search rule: CBList.textHas (list-ctl.js), the rule every list asks. The handle is the server's (GET /api/books-grants parents[].bridge_id); nothing is worked out here.
 *   CBBooksGrantWho.merge(own, server) · .label(firm) · .options(parents, typed, picked) · .searchBox() · .wire(parents, then)
 */
(function (root) {
  'use strict';
  function escapeText(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  /** the page's firms then the server's, once each; a firm named by both keeps the handle either one has */
  function merge(own, server) {
    var seen = {};
    return (own || []).concat((server || []).map(function (p) { return { id: p.entity_id, name: p.name, handle: p.bridge_id || '' }; })).filter(function (p) {
      var id = String(p.id);
      if (!seen[id]) return (seen[id] = p);
      if (!seen[id].handle && p.handle) seen[id].handle = p.handle;
      return false;
    });
  }
  /** one firm as the box shows it: its name and beside it its handle, so two firms with alike names are told apart */
  function label(firm) {
    return firm.handle ? firm.name + ' · ' + firm.handle : firm.name;
  }
  /** the <option> lines of the firms whose label holds what was typed; the pick stays selected while it still matches */
  function options(parents, typed, picked) {
    return parents.filter(function (firm) { return root.CBList.textHas(label(firm), typed); }).map(function (firm) {
      return '<option value="' + escapeText(firm.id) + '"' + (String(firm.id) === String(picked) ? ' selected' : '') + '>' + escapeText(label(firm)) + '</option>';
    }).join('');
  }
  /** the search box and the line said when nothing matches (the list's search code, CMP045-I01) */
  function searchBox() {
    return '<input data-cbsid="CMP045-I01" id="bg_who_q" class="inp" type="search" autocomplete="off" data-testid="bg-who-search" placeholder="' + escapeText(words('Search by name or handle')) + '">' +
      '<div class="sub" id="bg_who_none" data-testid="bg-who-none" hidden>' + escapeText(words('No firm matches.')) + '</div>';
  }
  /** typing narrows the options of the Who box; `then` runs after (the consent is read again) */
  function wire(parents, then) {
    var box = root.document.getElementById('bg_who'), typed = root.document.getElementById('bg_who_q');
    typed.oninput = function () {
      box.innerHTML = options(parents, typed.value, box.value);
      root.document.getElementById('bg_who_none').hidden = !!box.options.length;
      then();
    };
  }
  root.CBBooksGrantWho = { merge: merge, label: label, options: options, searchBox: searchBox, wire: wire };
})(typeof window !== 'undefined' ? window : globalThis);
