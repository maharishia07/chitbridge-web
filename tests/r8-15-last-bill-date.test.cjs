'use strict';
/* R8-15 (P-C): CRM "Last bill" is the bill's own date. Each check FAILS when its fix is undone. Run: node tests/r8-15-last-bill-date.test.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const cut = (src, from, to) => { const a = src.indexOf(from); assert(a >= 0, 'missing ' + from); const b = src.indexOf(to, a + from.length); assert(b > a, 'missing end ' + to); return src.slice(a, b); };

/* R8-15 (P-C): "Last bill" is the bill's own date */
const crm = read('public/app/cap-crm-record.js');
const bf = {}; vm.runInNewContext(cut(crm, 'function crmCountUnbilled', '/** bills only') + cut(crm, 'function crmBillFacts', 'var CRM_CHAN'), bf);
const facts = vm.runInNewContext(cut(crm, 'function crmCountUnbilled', '/** bills only') + cut(crm, 'function crmBillFacts', 'var CRM_CHAN') + ';crmBillFacts([{kind:"bill",src:"ledger",at:"2026-11-29T01:00:00.000Z",doc_date:"2026-10-12"}],null)', {});
ok(facts.lastBill === '2026-10-12', 'the last bill is the 12 Oct bill date, not the 29 Nov recording day');

console.log(n + ' checks passed');
