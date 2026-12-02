'use strict';
/**
 * tests/support/seat-scan.cjs (web) — the code SHAPE of pattern P-E "a second decider behind a shared gate" (PATTERNS-2026-11-29): a screen that works out WHO the seat is with its own comparison.
 * OWNS      the scan over public/app: a direct role comparison (`SESSION.role === 'entity'`, `x.role === 'adviser' | 'auditor' | 'owner' | 'bookkeeper'`, `.seat ===`, `hat ===`).
 *           The shared sources are exempt: books-acting.js (the acting seat: isAdviser, seatRefusal, tabOpen, ownerChores), role-names.js, edition.js (the api's /me seat abilities), signin-session.js (the session itself).
 * CALLED BY tests/seat-one-decider.test.cjs · by hand: node tests/support/seat-scan.cjs
 * CARD      capability/patterns · PM/sim-year/PATTERNS-2026-11-29.md (P-E) · api twin: chitbridge-api lib/seat-abilities + its in-body seat guard
 * NOTE      a regex over lines, on purpose (the shape of #889's pattern-scan): asking a source (`CBBooksActing.isAdviser()`, `bkIsOwner()`, `bkReadOnlySeat()`) is NOT a hit.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SOURCES = /^(books-acting|role-names|edition|signin-session)\.js$/;
const SHAPE = /SESSION\.role\s*[!=]==?\s*'[a-z]+'|\.role\s*[!=]==?\s*'(owner|adviser|auditor|bookkeeper|entity)'|\.seat\s*===|\bhat\s*===/;
const isComment = (line) => /^\s*(\/\/|\*|\/\*)/.test(line);
const squeeze = (text) => text.trim().replace(/\s+/g, ' ').slice(0, 110);
function scanSeat(root) {
  const dir = path.join(root || ROOT, 'public', 'app'), out = [];
  for (const name of fs.readdirSync(dir).filter((n) => /\.js$/.test(n) && !SOURCES.test(n) && !/^strings-|\.min\./.test(n))) {
    fs.readFileSync(path.join(dir, name), 'utf8').split('\n').forEach((line, i) => {
      if (!isComment(line) && SHAPE.test(line)) out.push({ shape: 'PE', file: 'public/app/' + name, line: i + 1, text: squeeze(line) });
    });
  }
  return out;
}
const fingerprint = (hit) => hit.shape + ' ' + hit.file + ' :: ' + hit.text;
module.exports = { scanSeat, fingerprint, ROOT, SHAPE };
if (require.main === module) { const hits = scanSeat(ROOT); hits.forEach((h) => console.log(h.file + ':' + h.line + '  ' + h.text)); console.error('count', hits.length); }
