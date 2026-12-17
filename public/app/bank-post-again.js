/* app/bank-post-again.js — a bank line whose entry was UNDONE is posted again under a derived reference (bank P1, 17 Dec 2026)
 * OWNS      derivedRef (the line's reference with its place + 1000) · again(send, body) (send the body; while the api answers `reversed`, send it again under the next derived reference)
 * CALLED BY cap-bank-post.js (postEntry, adapter.many); tests e2e/bank-p1-1217.test.cjs
 * FLOW      POST /events answers duplicate + reversed (one entry per reference, ever: journal_entry_src_uq; lib/books-duplicate.js) ──▶ the same body under bank:<fp>-<place+1000> ──▶ a FRESH entry. The api reads the place modulo 1000 (lib/bank-source-ref.js RETRY_STEP), so it is still the one line.
 * RULE      a reversed entry never counts as "added": a reply that stays reversed is returned as it is and the caller says it was not added.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS029
 * OWNER     cb-finance
 * RISK      money (posts an entry again, only after the owner pressed Add on a line whose entry was undone)
 */
(function (root) {
  'use strict';
  var MAX_REPOSTS = 5;
  /** the reference again, one try later: bank:<24 hex>-<place> → place + 1000; null for any other shape or past 9999 */
  function derivedRef(ref) {
    var found = /^(bank:[0-9a-f]{24}-)(\d{1,4})$/.exec(String(ref || ''));
    return found && Number(found[2]) + 1000 <= 9999 ? found[1] + (Number(found[2]) + 1000) : null;
  }
  /** send(body) → reply; sent again under the derived reference while the reply says reversed; the last reply */
  async function again(send, body) {
    var reply = await send(body);
    for (var tries = 0; reply && reply.reversed === true && tries < MAX_REPOSTS; tries++) {
      var next = derivedRef(body.client_ref);
      if (!next) break;
      body = Object.assign({}, body, { client_ref: next });
      reply = await send(body);
    }
    return reply;
  }
  root.CBBankPostAgain = { derivedRef: derivedRef, again: again };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPostAgain;
})(typeof globalThis !== 'undefined' ? globalThis : this);
