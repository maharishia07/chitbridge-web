/* chit-send.js — CBChitSend: THE ONE MINT of a chit in the browser (freeze the terms it cites, then the one createChit).
 * ID        LIB099
 * OWNER     cb-rail
 * OWNS      the one place a browser makes a chit: freezeTerms (the snapshot of every definition the chit cites, embedded on it) and mint (that freeze, then POST /api/chits/send with the one body shape: business_json merge, frozen terms, the caller's own key).
 *           What a SCREEN does after a send (the overlay, toasts, attachments, navigation, repaint) stays in app.html sendChit, which calls mint; a SHEET that is not a screen (the Accounts Bank sheet's customer sale) calls send and says nothing else.
 * CALLED BY app.html sendChit (every compose, suppliers, network and storefront send) · app/cap-bank-sheet.js (the bank sale, handed to cap-bank-post.js as deps.sendChit); loaded by app.html and accounts.html after core.js
 * FLOW      send(v) / mint(v) → freezeTerms(v) → api('createChit', body) → the api's reply (mint throws, send answers null and says the words through v.onError)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * RISK      money
 * The owner, 10 Sep 2026: "never ever go out of the product construct and create a different path". The api guard "nothing mints a chit except sendChit" scans cap-*.js; e2e/guard-one-mint-path.cjs runs the same scan in web CI.
 */
(function (root) {
  'use strict';
  /** the two endpoints this needs, for a page whose own table lacks them (the Accounts page): the same rows app.html declares */
  function endpoints() {
    var table = typeof EP !== 'undefined' ? EP : null; /* the page's own table (a top-level const on Accounts: not a property of window) */
    if (!table) return;
    if (!table.createChit) table.createChit = { m: 'POST', p: '/api/chits/send', ok: '✓' };
    if (!table.defFreeze) table.defFreeze = { m: 'POST', p: '/api/definitions/freeze', ok: 'y' };
  }

  /** the snapshot a freeze answer carries, or null; a missing term STOPS the send */
  function snapshotOf(reply) {
    /**
     * ⚠️ A MISSING TERM STOPS THE SEND. If a chit cites three definitions and only two resolve, sending it would
     * stamp a chit short of a term the sender believed it carried — and nobody would find out until the dispute,
     * which is the worst possible moment. Better to refuse now and say which one.
     */
    if (reply && (reply.missing || []).length) throw new Error(txf('A term this chit cites could not be read ({count}). Nothing was sent.', { count: reply.missing.length }));
    return reply && reply.frozen && reply.frozen.length ? { frozen_terms: reply.frozen, frozen_at: reply.frozen_at } : null;
  }
  async function freezeTerms(chit) {
    var ids = (chit.definition_ids || []).filter(Boolean);
    if (!ids.length || chit.isDraft) return null;
    try {
      return snapshotOf(await api('defFreeze', { body: { definition_ids: ids } }));
    } catch (e) {
      /* ⚠️ 503 = b160 not applied on this deployment. A chit that cites nothing is unaffected, so a chit that DOES
         cite something must not be silently sent without its terms — it fails, loudly, with the reason. */
      throw new Error((e && e.message) || 'Could not freeze the terms this chit cites.');
    }
  }
  /**
   * business_json, or nothing. ⚠️ business_json WINS OVER schema_values on the server — it reads `business_json || {schema_values}`, so sending both as-is would silently drop every schema field:
   * merged here, once. ⭐ The frozen terms ride in business_json, which the server copies onto EVERY party's chit — so both sides hold the same snapshot of what was agreed.
   */
  function businessJsonOf(chit, frozen) {
    if (!chit.business_json && !frozen) return {};
    var filled = Object.keys(chit.schema_values || {}).length ? { schema_values: chit.schema_values } : {};
    return { business_json: Object.assign({}, chit.business_json || {}, filled, frozen || {}) };
  }
  /** the one body a chit is created with; every pass-through is omitted unless the caller asked for it, so every existing send is byte-identical (purpose: an inbound REQUEST is an 'inquiry', not an 'order'; self_copy: 'received' = Task only; client_ref: the caller's own key, a second press answers the first; manual_subject: the typed subject) */
  function bodyOf(chit, frozen) {
    var asked = {};
    ['purpose', 'self_copy', 'client_ref', 'manual_subject'].forEach(function (name) { if (chit[name]) asked[name] = chit[name]; });
    return Object.assign({
      recipients: chit.recipients || [],
      is_draft: !!chit.isDraft,
      send_as_label: chit.send_as_label,
      subject: chit.subject,
      schema_values: chit.schema_values || {},
      line_items: chit.line_items || [],
      external_priority: chit.priority || 'normal',
      promote_draft_id: chit.promote_draft_id,
      price_ack: chit.price_ack,
      forwarded_from: chit.forwarded_from
    }, asked, businessJsonOf(chit, frozen));
  }
  /** the ONE mint: freeze the terms the chit cites, then the one createChit */
  async function mint(chit) {
    endpoints();
    return api('createChit', { body: bodyOf(chit, await freezeTerms(chit)) });
  }
  /** a SHEET's send: the same mint, no screen work; a refusal goes to chit.onError (its words) and nothing is answered, so a caller never reads a refusal as sent */
  async function send(chit) {
    try {
      return await mint(chit);
    } catch (failure) {
      if (typeof chit.onError === 'function') chit.onError((failure && failure.message) || 'Could not send.');
      return null;
    }
  }
  root.CBChitSend = { freezeTerms: freezeTerms, mint: mint, send: send };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBChitSend;
})(typeof window !== 'undefined' ? window : globalThis);
