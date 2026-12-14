/** fin-pay-no-terms-flag.test.cjs - ACC-412: a Payables bill with the api's no_terms flag says "No terms set" beside its date (the page reads the flag, computes no date). Fails when the line is removed. */
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-pay.js'), 'utf8');
const ok = /item\.no_terms \? fpLine\('terms', tx\('No terms set: due on the bill date'\)\)/.test(src);
console.log((ok ? 'ok   ' : 'FAIL ') + 'Payables bill row carries the no_terms line');
process.exit(ok ? 0 : 1);
