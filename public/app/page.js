/* app/page.js — CBPage: WHICH DETAIL PAGE OPENS A CHIT (N03, 2026-10-07 · decisions M-D6 / M-D7).
 *
 * Every chit names the page it was made with, on its header: business_json.page = `<kind>.<vertical>.<face>@<major.minor>`,
 * stamped once by the API at send (chitbridge-api lib/mint.js page()) and never changed. The registry of pages this install
 * has is /app/pages.json — one row per name@version, rows KEPT when a new version ships (minor = a compatible body change,
 * major = a header or action change). That file is the MASTER; the API keeps a byte copy (data/pages.json) to refuse an
 * unknown name at mint (PAGE_UNKNOWN).
 *
 *   CBPage.resolve(page)   page: 'name@v', or a chit's business_json, or nothing →
 *                          { page, script, installed, fallback, asked, note }
 *       · nothing          → the base page, no note (a chit made before N03 was made on the base page)
 *       · a registered row → that page
 *       · anything else    → the BASE page, fallback: true, note "made with X@v — page not installed". ⚠️ NEVER a refusal:
 *                            a chit always opens (M-D7); the note says what it was made with.
 *   CBPage.noteHTML(page)  the visible note, or '' when the page is installed
 *   CBPage.load()          reads /app/pages.json once (a cached promise). Until it arrives — or if it cannot be read — only
 *                          the base page is known, so anything else still opens on the base page with the note.
 *
 * A classic script with no imports: app.html and crm.html (the chit page, CRM2) load it eagerly; e2e/detail-page.cjs drives it in the real page.
 
 * CALLED BY (loaded by) public/app.html, public/crm.html · 1 test
 */
/*
 * OWNS      CBPage: which detail page opens a chit (business_json.page, the registry /app/pages.json)
 * CALLED BY <script src="/app/page.js"> at public/app.html:1581 and public/crm.html:379; used by public/app/cap-chit2.js:2177 and chit-sheet.js
 * CARD      01-rail-core-the-chit/send-mint-a-chit
 */
(function (root) {
  'use strict';
  var BUILTIN = {
    base: 'chit.base.detail@1.0',
    pages: [{ name: 'chit.base.detail', version: '1.0', script: 'crm.html' }]
  }; /* mirrors pages.json's base row: the chit page in CB CRM (CRM2) */
  var registryRead = null,
    LOADING = null;

  function currentRegistry() {
    return registryRead || BUILTIN;
  }
  function idOf(r) {
    return r.name + '@' + r.version;
  }
  function row(id) {
    var p = currentRegistry().pages;
    for (var index = 0; index < p.length; index++) if (idOf(p[index]) === id) return p[index];
    return null;
  }

  function load(url) {
    if (registryRead) return Promise.resolve(registryRead);
    if (LOADING) return LOADING;
    if (typeof fetch !== 'function') return Promise.resolve(null);
    LOADING = fetch(url || '/app/pages.json', { cache: 'no-cache' })
      .then(function (reply) {
        return reply.ok ? reply.json() : null;
      })
      .then(function (reply) {
        if (reply && Array.isArray(reply.pages) && reply.base) registryRead = reply;
        LOADING = null;
        return registryRead;
      })
      .catch(function (failure) {
        LOADING = null;
        if (typeof root.cbQuiet === 'function') root.cbQuiet('page: the pages list could not be read, the built-in base page is used', failure);
        return null;
      });
    return LOADING;
  }

  function resolve(page) {
    var asked = page && typeof page === 'object' ? page.page : page;
    var base = currentRegistry().base,
      baseRow = row(base) || { script: 'crm.html' };
    if (asked === undefined || asked === null || asked === '')
      return { page: base, script: baseRow.script, installed: true, fallback: false, asked: null, note: null };
    asked = String(asked);
    var found = row(asked);
    if (found) return { page: asked, script: found.script, installed: true, fallback: false, asked: asked, note: null };
    var note =
      typeof root.txf === 'function' ? root.txf('made with {page} — page not installed', { page: asked }) : 'made with ' + asked + ' — page not installed';
    return { page: base, script: baseRow.script, installed: false, fallback: true, asked: asked, note: note };
  }

  function noteHTML(page) {
    var resolved = resolve(page);
    if (!resolved.fallback) return '';
    return (
      '<div class="pgnote" data-testid="page-note" role="note" data-page="' +
      esc(resolved.asked) +
      '"' +
      ' style="margin:6px 12px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--neutral-tint,transparent);' +
      'color:var(--grey-2,inherit);font-size:var(--fs-1);overflow-wrap:anywhere">ℹ️ ' +
      esc(resolved.note) +
      '</div>'
    );
  }

  var api = {
    resolve: resolve,
    noteHTML: noteHTML,
    load: load,
    base: function () {
      return currentRegistry().base;
    }
  };
  root.CBPage = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') load(); /* fetch the registry early; openChit waits for it before it paints */
})(typeof window !== 'undefined' ? window : globalThis);
