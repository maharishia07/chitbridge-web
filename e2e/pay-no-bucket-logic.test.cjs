'use strict';
// @type: unit
/**
 * pay-no-bucket-logic.test.cjs - RC11 (the owner 28 Nov 2026): the Pay screen paints the SERVER's ageing sets (payables.sets, payable.buckets, payable.buckets_msme); the web holds no
 * bucket key, edge or label. Fails if cap-finance-pay.js spells a bucket key (0_30 · 31_45 · 46_60 · 60_plus · not_due · d0_30 · d31_60 · d61_90 · d90_plus), and unless the
 * toggle reads the server's titles. Undo test: put the old FP_BUCKETS table back and this goes red.
 */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-pay.js'), 'utf8');
const bad = src.split('\n').map((l, i) => [l, i + 1]).filter(([l]) => /['"`](0_30|31_45|46_60|60_plus|not_due|d0_30|d31_60|d61_90|d90_plus)['"`]/.test(l)).map(([, i]) => i);
let fail = 0;
const check = (c, m) => { console.log((c ? '  ok ' : '  FAIL ') + m); if (!c) fail++; };
check(!bad.length, 'cap-finance-pay.js spells no bucket key (lines ' + bad.join(',') + ')');
check(/PAYABLES_TAB\.sets\[which\]\.title/.test(src) && /reply\.payables\.sets/.test(src), 'the toggle titles and the sets are the server\'s');
check(/'buckets_' \+ PAYABLES_TAB\.view/.test(src) && /'bucket_' \+ PAYABLES_TAB\.view/.test(src), 'a pack set is read from the server fields buckets_<name> and bucket_<name>');
process.exit(fail ? 1 : 0);
