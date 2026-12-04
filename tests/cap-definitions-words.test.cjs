/* tests/cap-definitions-words.test.cjs: the Definitions words (public/app/cap-definitions-words.js) answer one plain sentence for every code the forms and the shelf draw, and fall back in words for a code they do not know.
 * CARD      06-catalogue-pim/definitions-shelf
 * HAND CASES: every facet, pricing kind, origin and offer kind the forms offer has a non-empty label; a pricing kind and an origin also have a note; a code the words do not know is shown as itself (a label)
 * or as nothing (a note), never as "undefined"; no sentence carries markup (the caller puts the words through the string layer, T(), and escapes them); the words are the ones cap-definitions.js had before the split.
 * Runs the real public/app/cap-definitions-words.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let fail = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-definitions-words.js'), 'utf8'), ctx, { filename: 'cap-definitions-words.js' });
const call = (name, code) => vm.runInContext(name + '(' + JSON.stringify(code) + ')', ctx);
const FACETS = ['identity', 'variants', 'units', 'standards', 'media', 'bom', 'pricing', 'loop'];
const PRICING = ['fixed', 'range', 'tiered', 'market-ref', 'negotiated'];
const ORIGINS = ['url', 'publisher', 'exchange', 'system', 'contract', 'manual'];
const OFFERS = ['percent_off', 'amount_off', 'tier_price', 'threshold', 'buy_x_get_y', 'mix_and_match', 'bundle_price', 'shipping', 'price_range'];
t('every facet, pricing kind, origin and offer kind has a label', () => {
  for (const [fn, codes] of [['cbDefFacetLabel', FACETS], ['cbDefPricingLabel', PRICING], ['cbDefOriginLabel', ORIGINS], ['cbDefOfferLabel', OFFERS]]) {
    for (const code of codes) { const words = call(fn, code); assert.ok(typeof words === 'string' && words.length > 3 && words !== code, fn + ' ' + code); }
  }
});
t('a pricing kind and an origin also have a note', () => {
  for (const code of PRICING) assert.ok(call('cbDefPricingNote', code).length > 10, 'pricing note ' + code);
  for (const code of ORIGINS) assert.ok(call('cbDefOriginNote', code).length > 10, 'origin note ' + code);
});
t('a code the words do not know falls back in words: the label shows the code, the note shows nothing', () => {
  for (const fn of ['cbDefPricingLabel', 'cbDefOriginLabel', 'cbDefOfferLabel', 'cbDefFacetLabel']) assert.strictEqual(call(fn, 'no-such-code'), 'no-such-code', fn);
  for (const fn of ['cbDefPricingNote', 'cbDefOriginNote', 'cbDefFacetNote']) assert.strictEqual(call(fn, 'no-such-code'), '', fn);
});
t('no sentence carries markup or the word undefined (the caller escapes and translates them)', () => {
  const all = [];
  for (const [fn, codes] of [['cbDefFacetLabel', FACETS], ['cbDefFacetNote', FACETS], ['cbDefPricingLabel', PRICING], ['cbDefPricingNote', PRICING], ['cbDefOriginLabel', ORIGINS], ['cbDefOriginNote', ORIGINS], ['cbDefOfferLabel', OFFERS]]) for (const code of codes) all.push(call(fn, code));
  for (const words of all) assert.ok(!/[<>]|undefined/.test(words), words);
});
t('cap-definitions.js no longer defines the words and loads after them (CAP_WITH.definitions)', () => {
  const caps = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-definitions.js'), 'utf8');
  assert.ok(!/^function cbDef(Facet|Pricing|Origin|Offer)(Label|Note)\(/m.test(caps), 'the words are defined once');
  const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.html'), 'utf8');
  assert.ok(/definitions: \['definitions-words'\]/.test(app), 'CAP_WITH loads the words first');
});
console.log(fail ? fail + ' failed' : 'all ok'); process.exitCode = fail ? 1 : 0;
