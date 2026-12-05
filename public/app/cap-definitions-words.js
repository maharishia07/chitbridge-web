/**
 * cap-definitions-words.js — the words of the Definitions capability: what a facet, a pricing kind, an origin and an offer kind MEAN, in the words a person would use.
 *
 * ID        LIB009
 * OWNER     cb-catalogue
 * RISK      plain
 * OWNS      cbDefFacetLabel · cbDefFacetNote · cbDefPricingLabel · cbDefPricingNote · cbDefOriginLabel · cbDefOriginNote · cbDefOfferLabel: pure lookups from a code to its sentence (no state, no api)
 * CALLED BY cap-definitions.js (the forms and the shelf), which loads after it: app.html CAP_WITH.definitions loads this file first, then ensureCap('definitions') loads cap-definitions.js
 * FLOW      a facet / pricing / origin / offer code ──▶ its label or note ──▶ the form or shelf that draws it
 * CARD      06-catalogue-pim/definitions-shelf
 *
 * Split out of cap-definitions.js (file-size ratchet, PG finish 4 Dec 2026), code moved verbatim; the prose is about the model, not a second copy of it: catalogue-model.js owns what a facet does.
 */
'use strict';
/**
 * What each facet MEANS, in the words a person would use. ⚠️ Prose about the model, not a second copy of it —
 * `catalogue-model.js` owns what a facet does; if these ever disagree, it is right and this is stale.
 */
function cbDefFacetLabel(facet) {
  return (
    {
      identity: 'Identity — what it is',
      variants: 'Variants — sizes, grades, finishes',
      units: 'Units — base unit and conversions',
      standards: 'Standards — HS, GS1, cited by reference',
      media: 'Media — images and video',
      bom: 'Consists of — what it is made from',
      pricing: 'Pricing — how the price is arrived at',
      loop: 'Loop — what comes back (returns, empties)',
      feedback: 'Feedback — what buyers said'
    }[facet] || facet
  );
}
/** the one-sentence note under a facet: what it holds and what it is for */
function cbDefFacetNote(facet) {
  return (
    {
      /* ⭐ Athi's own words for it: "this item consists of the following item". */
      bom: 'A bill of materials — this item consists of these items, each with a quantity. It is what makes a finished good traceable back to what went into it, and what mass-balance reconciles across parties.',
      variants: 'One product, several purchasable lines. The variant is what distinguishes them — 1L / 4L / 10L.',
      units:
        'The base unit and the factors to convert into it. ⚠️ This is what delivery matching compares; a line with no unit cannot be matched against a delivery.',
      loop: 'The returnable half of a trade — crates, drums, pallets that come back.',
      pricing: 'Declared today; ⚠️ not yet evaluated at order time.'
    }[facet] || ''
  );
}
/** the label of one pricing kind (fixed, range, tiered, market reference, negotiated) as the picker shows it */
function cbDefPricingLabel(kind) {
  return (
    {
      fixed: 'Fixed — one declared amount',
      range: 'Range — a band, not a number',
      tiered: 'Tiered — the price changes with quantity',
      'market-ref': 'Market reference — read from a published source',
      negotiated: 'Negotiated — agreed per counterparty'
    }[kind] || kind
  );
}
/** the note under a pricing kind: what it means and what to watch for */
function cbDefPricingNote(kind) {
  return (
    {
      fixed: 'What you charge, full stop. Most prices are this, and that is fine.',
      range: '⚠️ A band is a CONSTRAINT, not a discount — a price outside it is reported as a violation, never quietly clamped to fit.',
      tiered:
        'A qualifying tier RE-PRICES the line; it is not a discount off the list price. ⚠️ Tiers are per line — 30 of one product does not earn the 30-tier on another.',
      'market-ref':
        "A published figure, with WHERE it was read and WHEN. ⚠️ Recorded, never fetched live at seal — a chit whose total depends on someone else's page being up is a chit two parties can compute differently.",
      negotiated: 'What you and one counterparty agreed. ⚠️ Frozen onto the chit at the mint, so it survives the shelf changing afterwards.'
    }[kind] || ''
  );
}
/** the label of where a market reference was read from (a web page, a publisher, an exchange, an ERP, a contract, by hand) */
function cbDefOriginLabel(origin) {
  return (
    {
      url: 'A web page',
      publisher: 'A named publisher',
      exchange: 'An exchange or index',
      system: 'An ERP or price list',
      contract: 'A signed contract',
      manual: 'Set by hand'
    }[origin] || origin
  );
}
/** the note under an origin: what to record with it (the ref, the publisher, the date read) */
function cbDefOriginNote(origin) {
  return (
    {
      url: 'A link anyone can open. ⚠️ Recorded, never fetched at seal — a chit whose total depends on a third-party page being up is a chit two parties can compute differently.',
      publisher: 'A mandi board, a trade journal, an association circular. Carries the publisher and the date read.',
      exchange: 'A traded reference — a symbol and a reading date. Without the date a market price cannot be checked against anything.',
      system: 'Your own ERP or a price-list id. The ref is the identifier there.',
      contract: 'A number you agreed. The ref is the contract number, which is what makes it findable later.',
      manual: 'You set it. Honest and unverifiable — which is fine, as long as it does not look like the others.'
    }[origin] || ''
  );
}
/** the label of one offer kind (percent off, tier price, buy X get Y, bundle …) as the picker shows it */
function cbDefOfferLabel(kind) {
  return (
    {
      percent_off: 'Percentage off',
      amount_off: 'Flat amount off',
      tier_price: 'Quantity tier — a RE-PRICE, not a discount',
      threshold: 'Spend or quantity threshold — reports the shortfall when it does not fire',
      /* ⚠️ THIS LABEL WAS DESCRIBING THE OTHER KIND. It read 'cheapest qualifying units are the free ones',
       which is mix_and_match — and the shop that read it while creating a buy_x_get_y was told the wrong rule at
       the exact moment it was choosing. Athi, 2026-09-10: 'we cannot offer for different product.' */
      buy_x_get_y: 'Buy X get Y of the SAME product — 3 of a thing earns one of that thing',
      mix_and_match: 'Mix and match — any X across the category, and the CHEAPEST one is free',
      bundle_price: 'Bundle — named items together for one price; complete sets only',
      shipping: 'Shipping — free, flat or a percentage',
      price_range: '⚠️ A declared band — reports a violation, never clamps a negotiated price'
    }[kind] || kind
  );
}
