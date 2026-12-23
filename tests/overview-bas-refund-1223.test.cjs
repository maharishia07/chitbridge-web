'use strict';
// @guard
/** W-RH1-P1-10: How we are doing heads a BAS refund "Refund due" with the return's own amount (api cash.gst.net_minor), and its GST line is the signed 1A - 1B. Reads source; fails when the fix is undone. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-overview.js'), 'utf8');
assert.ok(/gst\.net_minor < 0\) return ovTile\('gst', 'Refund due', Math\.abs\(gst\.net_minor\)/.test(src), 'a refund is headed Refund due with the amount');
assert.ok(/typeof gst\.net_minor === 'number' \? gst\.net_minor : gst\.gst_minor/.test(src), 'the GST line is the signed 1A - 1B when sent');
console.log('  ok  overview BAS refund');
