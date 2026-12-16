/* app/bank-place.js — WHERE A BANK LINE'S MONEY IN WAS SUPPLIED (a state-split pack, India): the shop's own state, the person's pick, the words and the picker for it.
 * OWNS      CBBankPlace.ratedOutputKeysOf(item) (the output-tax keys of a money-in line on a pack with several tax heads, with the place; moved here from cap-bank-post.js, which may not grow past 500) · CBBankPlace.postedHtml(place) (what the api kept, said from its own answer) · CBBankPlace.warm(api) (reads the shop's state at each open, from the api's own profile answer, and loads the state table) · shopOpt() → { shop_state } for the engine's options · placeOf(picked) → the place the engine is handed
 *           ({ state, source: 'given' } for a person's pick; { state, source: 'shop', assumed: true } for the shop's own state; undefined when neither is known: the line waits) · askHtml(item) (the words of a line that waits for the shop's own state) / noteHtml(item) (the plain words and the picker).
 *           The state LIST is CBStatePick's (one list); nothing here works out a tax: the engine splits CGST + SGST or IGST, the api checks and tags the place it stores.
 * CALLED BY app/cap-bank-post.js (ratedOutputKeysOf) · app/cap-bank-sheet.js (warm, shopOpt, the controller's place option) · app/bank-preview-ui-parts.js (noteHtml) · app/bank-preview-ui-asks.js (askHtml)
 * FLOW      sheet opens → warm(api) → profile state_code kept → each line: placeOf(picked) → engine options { shop_state, place_of_supply } → the tax record echoes place_of_supply { state, source, assumed } → noteHtml says it
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BNK127
 * OWNER     cb-finance
 * RISK      money and tax: the state decides CGST + SGST or IGST
 */
(function (root) {
  'use strict';
  var held = { shop: '' };
  /** a sentence in the page's language */
  function wordsOf(words) {
    return typeof root.tx === 'function' ? root.tx(words) : words;
  }
  /** text made safe for an HTML attribute or body */
  function escapedText(text) {
    return String(text).replace(/[&<>"]/g, function (char) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]; });
  }
  /** load the state table once (the picker's names): the page loads it on first need, as the invoice form does */
  function tableLoaded() {
    if (root.CBProfileMap || typeof document === 'undefined' || typeof document.createElement !== 'function') return Promise.resolve();
    return new Promise(function (done) {
      var tag = document.createElement('script');
      tag.src = '/engine/profilemap.js';
      tag.onload = tag.onerror = function () { done(); };
      document.head.appendChild(tag);
    });
  }
  /** read the shop's own state (profileGet, the reader the invoices use) each time the sheet opens, so another shop in the same page never inherits it; a failed read leaves it unknown */
  async function warm(api) {
    if (!root.CBStatePick) return held.shop;
    await tableLoaded();
    try {
      held.shop = (await root.CBStatePick.shopCode(api)) || '';
    } catch (failure) {
      held.shop = '';
      if (typeof root.bkQuiet === 'function') root.bkQuiet('bank-place-shop', failure); /* the line then asks the state itself */
    }
    return held.shop;
  }
  /** the engine's options for a state-split pack: the shop's state, only when it is known */
  function shopOpt() {
    return held.shop ? { shop_state: held.shop } : {};
  }
  /** the place of supply handed to the engine for one line: the person's pick, else the shop's own state tagged assumed, else nothing (the line waits) */
  function placeOf(picked) {
    if (picked) return { state: String(picked), source: 'given' };
    return held.shop ? { state: held.shop, source: 'shop', assumed: true } : undefined;
  }
  /** the state's name for a code, '' when the table does not know it */
  function nameOf(code) {
    return (root.CBStatePick && root.CBStatePick.nameOf(code)) || '';
  }
  /** the picker: the one state list, a button to use the pick; the line's own words say why it is asked */
  function pickerHtml(item, why) {
    var options = ((root.CBStatePick && root.CBStatePick.choices()) || []).map(function (one) { return '<option value="' + escapedText(one.value) + '">' + escapedText(one.label) + '</option>'; }).join('');
    return '<span class="bd-ask" data-testid="bd-place-ask">' + escapedText(why) + '</span> <select class="bd-inp" data-cbsid="BKS017-S15" data-testid="bd-place-pick" aria-label="' + escapedText(wordsOf('State of the sale')) + '" data-act="placefield" data-key="' + escapedText(item.key) + '"><option value="">' + escapedText(wordsOf('Pick the state')) + '</option>' + options +
      '</select> <button data-cbsid="BKS017-B53" type="button" class="bd-btn" data-act="placepick" data-testid="bd-place-use" data-key="' + escapedText(item.key) + '">' + escapedText(wordsOf('Use this state')) + '</button>';
  }
  /** a line that waits because the shop's OWN state is not known: a pick would not help (the supply is the shop's state against the sale's, and the api refuses it too), so the line says what to add, with no picker */
  function askHtml(item) {
    return '<span class="bd-ask" data-testid="bd-place-ask" data-line-ask="' + escapedText(item.key) + '">' + escapedText(wordsOf('Your own state is not on file, so the tax of this sale cannot be split. Add your tax number in Settings, Country setup, then read the lines again.')) + '</span>';
  }
  /** a line that carries output tax by head says where the sale is, in words; a state only assumed (the shop's own) says so and can be changed */
  function noteHtml(item) {
    var place = item && item.tax && item.tax.door === 'supply' && item.tax.place_of_supply;
    if (!place || !place.state) return '';
    var name = nameOf(place.state) || place.state;
    if (place.assumed !== true) return '<span class="bd-note" data-testid="bd-place-said">' + escapedText(wordsOf('Sale in') + ' ' + name + '.') + '</span> ';
    return '<span class="bd-note" data-testid="bd-place-assumed">' + escapedText(wordsOf('Taken as a sale in') + ' ' + name + ' ' + wordsOf('(your own state). If the buyer is in another state, change it:')) + '</span> ' + pickerHtml(item, '').replace('<span class="bd-ask" data-testid="bd-place-ask"></span> ', '');
  }
  /** the state the api kept with a posted entry, from its own answer { state, source, assumed }: said once on the added line; '' when the answer has none */
  function postedHtml(place) {
    if (!place || !place.state) return '';
    var name = nameOf(place.state) || place.state,
      words = place.assumed === true ? wordsOf('Recorded as a sale in') + ' ' + name + ' ' + wordsOf('(your own state, taken because no other was given).') : wordsOf('Recorded as a sale in') + ' ' + name + '.';
    return '<span class="bd-note" data-testid="bd-place-posted">' + escapedText(words) + '</span>';
  }
  /** a major-unit figure of the engine in the currency's own minor units, through the one money unit */
  function minorOf(amount, currency) {
    return (root.CBMoney || (typeof require === 'function' ? require('../engine/money.js') : null)).toMinor(amount, currency);
  }
  /**
   * money in on a pack with several tax heads, as the api's door reads it (lib/books-bank-tax.js ratedOutputTaxOf): the whole tax as output_tax_minor, the engine's own heads as output_tax_heads_minor ({ cgst, sgst } or { igst }, minor units), the rate as tax_rate (a percent above 0)
   * and the place of supply (the state code) when a person or the customer's record gave it. A place the engine only ASSUMED (the shop's own state) is left out: the api stores any state it is sent as given, and fills in and tags the assumed one itself (api #1814).
   * Nothing is worked out here: the api checks that the heads fit the supply and add up.
   */
  function ratedOutputKeysOf(item) {
    var taxRecord = item.tax,
      place = taxRecord.place_of_supply,
      heads = {}, rate = Number(taxRecord.rate || (taxRecord.heads || {}).rate);
    Object.keys(taxRecord.heads || {}).forEach(function (head) {
      if (head !== 'rate') heads[head] = minorOf(taxRecord.heads[head], item.currency);
    });
    var keys = Object.assign({ output_tax_minor: taxRecord.tax_minor, output_tax_heads_minor: heads }, rate > 0 ? { tax_rate: String(rate) } : {}); /* the api checks the tax is this percent of the amount (api #1841); undefined is not sent */
    if (place && place.state && place.assumed !== true) keys.place_of_supply = String(place.state);
    return keys;
  }
  var api = { ratedOutputKeysOf: ratedOutputKeysOf, postedHtml: postedHtml, warm: warm, shopOpt: shopOpt, placeOf: placeOf, askHtml: askHtml, noteHtml: noteHtml };
  root.CBBankPlace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
