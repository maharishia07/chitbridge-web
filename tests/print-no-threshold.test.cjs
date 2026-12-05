'use strict';
/* PRINT GUARD (AU document gallery gap 1, 4 Dec 2026; spec chitbridge-docs docs/specs/SPEC-DOC-GALLERY.md): the print page never holds its own money threshold,
   and never decides the buyer's identity line without asking the pack (pack.taxInvoice(...).buyer_identity). The threshold lives in the country pack only.
   Scope: public/bill-print.html's OWN inline code and public/app/bill-print-rows.js (split out of it) only. Shared scripts it loads (/app/helpers.js has "/ 1000" for ms to seconds) and /engine/ (the packs) are out.
   What counts as a threshold: a number compared (> >= < <=) with a total / amount / minor name, either way round, or a bare 82.5 / 8250 / 100000.
   BREAK TEST: a planted `total >= 100000` and the other forms are found; a buyer_identity decision with no taxInvoice call is found (doctored copies).
   Run: node tests/print-no-threshold.test.cjs */
const fs = require('fs'), assert = require('assert');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const PUB = __dirname + '/../public/';
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
const inline = (html) => (html.match(/<script>([\s\S]*?)<\/script>/g) || []).map((s) => s.replace(/^<script>|<\/script>$/g, '')).join('\n');
const NUM = '(?:[1-9]\\d[\\d,]*(?:\\.\\d+)?|[1-9]\\.\\d+)'; /* 10 or more, or a decimal: a compare with 0 or 1 is not a threshold */
const AMOUNT_NAME = '[A-Za-z_.]*(?:total|amount|minor)[A-Za-z_.]*';
const COMPARED = new RegExp('(?:' + AMOUNT_NAME + '\\s*(?:>=|<=|>|<)\\s*' + NUM + ')|(?:' + NUM + '\\s*(?:>=|<=|>|<)\\s*' + AMOUNT_NAME + ')', 'i');
const TAX_THRESHOLD = /(^|[^\w.])(82\.5|82\.50|8250|75000|100000)(?![\w.])/;

/** what is wrong in this print page's code: a money threshold, or buyer_identity decided without the pack's taxInvoice call */
function problems(code) {
  const found = [];
  const hit = code.match(COMPARED) || code.match(TAX_THRESHOLD);
  if (hit) found.push('money threshold ' + hit[0].trim());
  if (/buyer_identity/.test(code) && !/taxInvoice\s*\(/.test(code)) found.push('buyer_identity without pack.taxInvoice');
  return found;
}
const own = stripComments(inline(fs.readFileSync(PUB + 'bill-print.html', 'utf8')) + ' ' + fs.readFileSync(PUB + 'app/bill-print-rows.js', 'utf8'));
ok(problems(own).length === 0, 'bill-print.html and bill-print-rows.js are clean (' + (problems(own).join(', ') || 'no threshold, buyer_identity read through taxInvoice') + ')');
ok(/taxInvoice\s*\(/.test(own) && /buyer_identity/.test(own), 'the page decides the buyer line by pack.taxInvoice(...).buyer_identity (present)');
/* the shared helper the page loads is not scanned: its "/ 1000" (ms to seconds) is not a threshold either way */
const helpers = stripComments(fs.readFileSync(PUB + 'app/helpers.js', 'utf8'));
ok(problems(helpers).every((p) => !/money threshold/.test(p)), 'develop helpers.js raises no money-threshold finding even if scanned');
/* BREAK TEST */
['if (total >= 100000) show();', 'var big = 1000 <= sample.total;', 'if (totalMinor > 8250) x();', 'var limit = 82.5;', 'if (amount_minor >= 100000) y();'].forEach((planted) =>
  ok(problems(own + '\n' + planted).some((p) => /money threshold/.test(p)), 'break test: planted "' + planted + '" is found'));
ok(problems('var s = Date.now() / 1000; var ms = elapsed / 1000;').length === 0, 'a "/ 1000" (ms to seconds) is not a threshold');
ok(problems('function buyerRow(total) { return total ? sample.buyer_identity : ""; }').some((p) => /without pack.taxInvoice/.test(p)), 'break test: buyer_identity decided with no taxInvoice call is found');
ok(problems(stripComments('/* total >= 100000 in a comment */ var a = 1;')).length === 0, 'the guard reads code, not comments');
console.log(n + ' checks passed');
