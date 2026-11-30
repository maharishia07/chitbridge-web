/* app/cap-line-words.js — CB ACCOUNTS: how ONE journal line reads for every seat (R6 P2-13, one read path): the party label and the rate suffix.
 * OWNS      CBLineWords.lineWords · CBLineWords.partyWords (the one party label and the one rate rule; no other file spells them)
 * CALLED BY public/app/cap-books.js (the owner's Day book entry, bkPartyLabel) · public/app/books-grant-drill.js (the auditor's entry popup) · public/accounts.html, crm.html, finance.html, tasks.html, network.html (script tag) · app.html CAP_WITH books
 * FLOW      a line the server carried (rate, party_no, party_name) → lineWords → { rate, party } → the owner's Day book and the auditor's entry popup print the same words
 * CARD      14-accounting/day-book
 * ID        CAP090
 * OWNER     cb-accounting
 * RISK      money
 * The rate is the line's own (the frozen invoice's), never worked out here; the party is the server's party_no and name, else the caller's fallback (the owner's dues list).
 */
(function (root) {
  'use strict';
  /** the ONE party label: "P-00001 · Name", else the name, else the number */
  function partyWords(no, name) {
    return no && name ? no + ' · ' + name : name || no || '';
  }
  /** the rate suffix of a line: "@" only on an income (4xxx) line; a name that already holds a % says no more; '' without a rate */
  function rateWords(line) {
    var rate = line.rate != null ? line.rate : line.rate_pct;
    if (rate == null || rate === '' || /%/.test(String(line.name))) return '';
    return (/^4/.test(String(line.code)) ? ' @' : ' ') + String(rate) + '%';
  }
  /** one line → { rate: ' @10%' | ' 10%' | '', party: 'P-00001 · Name' | 'Name' | '' } */
  function lineWords(line, fallbackParty) {
    var fallback = fallbackParty || {};
    return { rate: rateWords(line), party: partyWords(line.party_no || fallback.no || '', line.party_name || fallback.name || '') };
  }
  root.CBLineWords = { lineWords: lineWords, partyWords: partyWords };
})(typeof window !== 'undefined' ? window : globalThis);
