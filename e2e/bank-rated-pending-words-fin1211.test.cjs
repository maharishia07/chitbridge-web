'use strict';
// @type: unit
/**
 * bank-rated-pending-words-fin1211.test.cjs - IN circle walk run 3 (11 Dec 2026): on a bank fee line, answering "GST 18%" made the line read "No GST (gst 18)" while the line was only WAITING for the supplier's number.
 * FINDING   a rated (India) purchase line carries tax_minor 0 until the supplier's number is given and the books have split the tax; the words read that wait as "no tax".
 * OWNS      the proof that the line's tax words say WHAT IT WAITS FOR (number, then the books' split), "no credit" only after "no number", and show the tax with its kind once split (9.00 on a 59.00 fee at 18%: 59 x 18 / 118).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-rated-pending-words-fin1211.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const Parts = require(path.join(__dirname, '..', 'public', 'app', 'bank-preview-ui-parts.js'));
const ctx = { cfg: { country: 'IN' }, escapeHtml: (s) => s, amountText: (m) => (m / 100).toFixed(2) };
Parts.build(ctx);
const say = ctx.taxWordsOf;
let ran = 0;
const ok = (n) => console.log('ok  ' + n) || ran++;
const rated = { door: 'bill', kind: 'gst_18', rate: 18, tax_minor: 0, supplier_answer: null, heads: null };

assert.ok(!/No\b/.test(say(rated)), 'waiting for the number is not "No tax": ' + say(rated));
assert.ok(/18%/.test(say(rated)) && /number/.test(say(rated)), 'it says the rate and that the number is what it waits for: ' + say(rated));
ok('a rated line waiting for the number does not read "No tax (gst 18)"');

const asked = Object.assign({}, rated, { supplier_answer: 'gstin' });
assert.ok(/split/.test(say(asked)) && !/No\b/.test(say(asked)), 'number given, the books still split it: ' + say(asked));
ok('number given, split pending: says the books are splitting it');

assert.ok(/No .*credit/.test(say(Object.assign({}, rated, { supplier_answer: 'none' }))), '"no number" says no credit');
ok('"no number, no credit" says no credit');

const split = Object.assign({}, asked, { tax_minor: 900, heads: { rate: 18, cgst: 4.5, sgst: 4.5 } });
assert.strictEqual(say(split).trim(), 'tax 9.00 (gst 18).');
ok('split by the books: the tax shows with its kind (59.00 x 18/118 = 9.00)');

assert.strictEqual(say({ kind: 'nil_rated', tax_minor: 0 }).trim(), 'No tax (nil rated).');
ok('a one-head line with a real zero kind still reads "No tax (kind)" (W-13 unchanged)');
console.log(ran + ' passed');
