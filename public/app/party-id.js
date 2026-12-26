/* party-id.js — THE ONE READING OF A PARTY'S ID FROM A DOOR'S ANSWER (BW-04 follow-up; one fact, one helper).
 * OWNS      CBPartyId.of(reply): the id of the party an add / party door answered with, whichever shape that door uses ({ supplier } · { customer } · the party itself); null when it sent none
 * CALLED BY cap-crm-add.js (idOf) · cap-bank-post.js (idOfParty). accounts.html and crm.html load it before them. No dom, no api.
 * FLOW      door answer ──▶ the party object ──▶ supplier_entity_id · customer_identity_id · customer_entity_id · identity_id · id (first present)
 * CARD      11-crm-and-marketing/crm-parties
 * ID        CRM001
 * OWNER     cb-crm
 * RISK      plain
 */
(function (root) {
  'use strict';
  /** the party's id from a door's answer: one order for every caller (the API answers customer_identity_id; customer_entity_id is the older name) */
  function of(reply) {
    var one = (reply && (reply.supplier || reply.customer)) || reply || {};
    return one.supplier_entity_id || one.customer_identity_id || one.customer_entity_id || one.identity_id || one.id || null;
  }
  /** a party the books already know: the engine's proposal names it by id in event.party when the line carries no party record (a taught rule or a name found in the narration) */
  function named(event) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(event.party || '')) ? event.party : null; }
  root.CBPartyId = { of: of, named: named };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBPartyId;
})(typeof globalThis !== 'undefined' ? globalThis : this);
