'use strict';
/* e2e/bank-opening-worked.test.cjs — AU4-01: an OFX opening that WORKS OUT TO (opening_worked_minor) is said so in the band, never as "the file states", and is set against the books.
 * Hand figures: worked-out opening 0.00 (the closing 20,824.00 less lines +20,824.00); books 21,000.00 -> differs. Books 0.00 -> agrees. No books -> not compared. A file with neither key -> "does not state".
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
const assert = require('assert');
const Band = require('../public/app/bank-band.js');
const fmt = (minor) => 'A$' + (minor / 100).toFixed(2);
const opening = (parsed, booksOpening) => Band.rightAccount({ parsed, check: null, fmt, booksOpening_minor: booksOpening, currency: 'AUD' }).filter((one) => one.id === 'opening')[0];
const worked = { opening_worked_minor: 0, lines: [], warnings: [] };
const differs = opening(worked, 2100000);
assert.strictEqual(differs.state, 'bad');
assert.ok(/Opening works out to A\$0\.00/.test(differs.text) && /differs from your books \(A\$21000\.00\)/.test(differs.text), differs.text);
assert.strictEqual(opening(worked, 0).state, 'ok');
assert.ok(/works out to/.test(opening(worked, 0).text));
assert.strictEqual(opening(worked, null).state, 'none');
assert.ok(/does not state its opening/.test(opening({ lines: [], warnings: [] }, 0).text));
assert.ok(/^Opening A\$5\.00/.test(opening({ opening_minor: 500, lines: [], warnings: [] }, 500).text), 'a stated opening is worded as before');
console.log('bank-opening-worked ok');
