/* client-badge.js - the client header's badge and masked tax number: what shell.js setWorking paints beside the client's name (REQ-FIRM-SEAT-WRONG-DOCUMENT A-2)
   ID        CMP033
   OWNER     cb-network
   OWNS      the colour and initial made from a client's id (the same on every device and visit) · the tax number masked to its last three · the words a screen reader says for the header
   FLOW      books-acting (enter, the grants list) remembers the client's tail and country ──▶ showWorking asks part(store) for the open client ──▶ the shell paints before/after the name; nothing else draws a client badge
   CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
   RISK      security (a person must always see whose book they are in)
   CALLED BY books-acting.js (showWorking, enterSeat, clientStores); loaded by accounts.html, network.html and index.html before books-acting.js
   The server sends only the last three characters of the number (GET /api/books-grants, grantor_tax_tail); the whole number never reaches the page. */
(function (root) {
  'use strict';
  var PATTERNS = ['solid', 'dashed', 'dotted', 'double'],
    TAX_WORD = { AU: 'ABN', IN: 'GSTIN', AE: 'TRN', NZ: 'NZBN' },
    known = {};
  /** remember what the grants list said about a client: the last three of its tax number and its country (called wherever a grant row is in hand) */
  function remember(id, grant) {
    if (id && grant) known[String(id)] = { tail: String(grant.grantor_tax_tail || ''), country: String(grant.grantor_country || '').toUpperCase() };
  }
  /** up to two letters: the first letters of the first two words of the name ('?' when there is none) */
  function initialsOf(name) {
    var words = String(name || '').trim().split(/\s+/);
    return ((words[0] || '?').charAt(0) + (words[1] || '').charAt(0)).toUpperCase();
  }
  /** the badge: an initial on a colour made from the client id. Dark ink hsl(h,60%,16%) on hsl(h,70%,86%) is above 9:1 whatever the hue, so the contrast never depends on the client; the border carries the hue too */
  function badgeOf(store) {
    var id = String(store.id), hash = 2166136261, at; /* FNV-1a: ids that differ in one character land far apart on the colour wheel */
    for (at = 0; at < id.length; at++) hash = Math.imul(hash ^ id.charCodeAt(at), 16777619) >>> 0;
    var hash2 = (hash >>> 13) % 2, pattern = PATTERNS[(hash >>> 9) % PATTERNS.length]; /* the second cue: the ring's line style, from other bits of the same hash */
    hash = hash % 360;
    return { id: id, initial: initialsOf(store.name), color: 'hsl(' + hash + ',70%,86%)', ink: 'hsl(' + hash + ',60%,16%)', pattern: pattern + (hash2 ? ' thick' : ''), edge: 'hsl(' + hash + ',55%,40%)' };
  }
  /** the tax number as the header says it: the country's word and the last three, '' when the client has none on file */
  function maskedTax(id) {
    var fact = known[String(id)];
    return fact && fact.tail ? (TAX_WORD[fact.country] || 'Tax no.') + ' ••• ' + fact.tail : '';
  }
  function escaped(text) {
    return String(text).replace(/[&<>"]/g, function (char) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]; });
  }
  /** what the shell paints for the open client (a store { id, name }): { before (badge), after (masked number), said (for the label) } */
  function part(store) {
    var badge = badgeOf(store), tax = maskedTax(store.id);
    return {
      before: '<i class="cbsh-wbadge" data-testid="shell-working-badge" data-client="' + escaped(badge.id) + '" aria-hidden="true" style="background:' + escaped(badge.color) + ';color:' + escaped(badge.ink) + ';border:' + (badge.pattern.indexOf('thick') > 0 ? 4 : 2) + 'px ' + badge.pattern.split(' ')[0] + ' ' + escaped(badge.edge) + '">' + escaped(badge.initial) + '</i>',
      after: tax ? '<small class="cbsh-wtax" data-testid="shell-working-tax">' + escaped(tax) + '</small>' : '',
      said: tax ? ', ' + tax : ''
    };
  }
  root.CBClientBadge = { remember: remember, part: part, badgeOf: badgeOf, maskedTax: maskedTax };
})(typeof window !== 'undefined' ? window : globalThis);
