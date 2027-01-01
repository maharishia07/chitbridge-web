/* client-badge.js - the client header's badge and masked tax number: and the chip shell.js setWorking shows them in, beside the client's name (REQ-FIRM-SEAT-WRONG-DOCUMENT A-2)
   ID        CMP033
   OWNER     cb-network
   OWNS      the colour and initial made from a client's id (the same on every device and visit) · the tax number masked to its last three · the words a screen reader says for the header · paint(): the one chip in the shell's bar
   FLOW      books-acting (enter, the grants list) remembers the client's tail and country ──▶ showWorking asks part(store) for the open client ──▶ shell.js asks paint() for the chip with before/after round the name; nothing else draws a client badge
   CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
   RISK      security (a person must always see whose book they are in)
   NEEDS     helpers.js `esc` and `taxIdWord` (the country pack's word for the tax number) (loaded on every page that loads this file)
   CALLED BY books-acting.js (showWorking, enterSeat, clientStores); loaded by accounts.html, network.html and index.html before books-acting.js
   The server sends only the last three characters of the number (GET /api/books-grants, grantor_tax_tail); the whole number never reaches the page. */
(function (root) {
  'use strict';
  var PATTERNS = ['solid', 'dashed', 'dotted', 'double'],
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
    return fact && fact.tail ? (typeof taxIdWord === 'function' && taxIdWord(fact.country) || 'Tax no.') + ' ••• ' + fact.tail : '';
  }
  /** what the shell paints for the open client (a store { id, name }): { before (badge), after (masked number), said (for the label) } */
  function part(store) {
    var badge = badgeOf(store), tax = maskedTax(store.id);
    return {
      before: '<i class="cbsh-wbadge" data-testid="shell-working-badge" data-client="' + esc(badge.id) + '" aria-hidden="true" style="background:' + esc(badge.color) + ';color:' + esc(badge.ink) + ';border:' + (badge.pattern.indexOf('thick') > 0 ? 4 : 2) + 'px ' + badge.pattern.split(' ')[0] + ' ' + esc(badge.edge) + '">' + esc(badge.initial) + '</i>',
      after: tax ? '<small class="cbsh-wtax" data-testid="shell-working-tax">' + esc(tax) + '</small>' : '',
      said: tax ? ', ' + tax : ''
    };
  }
  /** draws the client chip in the shell's bar (badge, name, masked number) and removes the one before it, so a switch from client A to B never leaves A's badge behind → the link, or null when no client is open */
  function paint(doc, name, painted, wayOut) {
    var bar = doc.querySelector('.cbsh-bar'),
      old = doc.querySelector('[data-testid="shell-working"]');
    if (old) old.remove();
    if (bar) bar.classList.toggle('cbsh-is-working', !!name); /* W4-15: inside a client's books the area switcher is not drawn: the client header is the frame (CSS in shell.js) */
    if (!bar || !name) return null;
    var link = doc.createElement('a');
    link.className = 'cbsh-working';
    link.href = (root.CBBooksActing && root.CBBooksActing.clientList) || '/';
    link.setAttribute('data-cbsid', 'CMP033-B01');
    link.setAttribute('data-testid', 'shell-working');
    link.setAttribute('aria-label', name + painted.said + '. ' + wayOut);
    link.title = name + painted.said + '. ' + wayOut;
    link.innerHTML = painted.before + '<b>' + esc(name) + '</b>' + painted.after + '<span aria-hidden="true">&nbsp;✕</span>';
    bar.insertBefore(link, bar.querySelector('.cbsh-grow')); /* null when there is none: the link goes last */
    return link;
  }
  root.CBClientBadge = { paint: paint, remember: remember, part: part, badgeOf: badgeOf, maskedTax: maskedTax };
})(typeof window !== 'undefined' ? window : globalThis);
