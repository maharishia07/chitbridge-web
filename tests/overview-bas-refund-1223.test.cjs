'use strict';
// @guard
/** W-RH1-P1-10: How we are doing heads a BAS refund "Refund due" with the return's own amount (api cash.gst.net_minor), and its GST line is the signed 1A - 1B. Reads source; fails when the fix is undone. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-overview.js'), 'utf8');
assert.ok(/taxLine\.net_minor < 0 \? Math\.abs\(taxLine\.net_minor\) : null/.test(src), 'a refund is headed Refund due with the amount (ovRefundMinor feeds the tile)');
assert.ok(/typeof taxLine\.net_minor === 'number' \? taxLine\.net_minor : taxLine\.gst_minor/.test(src), 'the GST line is the signed 1A - 1B when sent');
assert.ok(/refund == null \? word : 'Refund due'/.test(src), 'the tile heads a refund Refund due');
console.log('  ok  overview BAS refund');
