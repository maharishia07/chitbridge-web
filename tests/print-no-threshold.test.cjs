'use strict';
/* PRINT GUARD (AU document gallery gap 1, 4 Dec 2026; spec chitbridge-docs docs/specs/SPEC-DOC-GALLERY.md): a print page never holds its own money threshold,
   and never decides the buyer's identity line without asking the pack (pack.taxInvoice(...).buyer_identity). The threshold lives in the country pack only.
   Scope: public/bill-print.html's own code (inline scripts) and the local scripts it loads from /app/ (not /engine/: those ARE the packs).
   BREAK TEST: a planted money literal (82.5, 8250, 100000, 1000) and a buyer_identity decision with no taxInvoice call are each found (run on doctored copies).
   Run: node tests/print-no-threshold.test.cjs */
const fs = require('fs'), assert = require('assert');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const PUB = __dirname + '/../public/';
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
const inline = (html) => (html.match(/<script>([\s\S]*?)<\/script>/g) || []).map((s) => s.replace(/^<script>|<\/script>$/g, '')).join('\n');
const MONEY_LITERAL = /(^|[^\w.])(82\.5|82\.50|8250|75000|100000|1000|1,000)(?![\w.])/;

/** what is wrong in this print page's code: a money threshold literal, or buyer_identity decided without the pack's taxInvoice call */
function problems(code) {
  const found = [];
  const hit = code.match(MONEY_LITERAL);
  if (hit) found.push('money literal ' + hit[2]);
  if (/buyer_identity/.test(code) && !/taxInvoice\s*\(/.test(code)) found.push('buyer_identity without pack.taxInvoice');
  return found;
}
const page = fs.readFileSync(PUB + 'bill-print.html', 'utf8');
const scripts = (page.match(/<script src="(\/app\/[^"]+)"/g) || []).map((s) => s.replace(/^<script src="|"$/g, ''));
const sources = [{ name: 'bill-print.html (inline)', code: stripComments(inline(page)) }].concat(scripts.map((src) => ({ name: src, code: stripComments(fs.readFileSync(PUB + src.replace(/^\//, ''), 'utf8')) })));
const own = sources[0];
ok(problems(own.code).length === 0, own.name + ' is clean (' + (problems(own.code).join(', ') || 'no literal, buyer_identity read through taxInvoice') + ')');
ok(/taxInvoice\s*\(/.test(own.code) && /buyer_identity/.test(own.code), 'the page decides the buyer line by pack.taxInvoice(...).buyer_identity (present)');
sources.slice(1).forEach((s) => ok(!MONEY_LITERAL.test(s.code), s.name + ' holds no money threshold literal'));
/* BREAK TEST */
['var limit = 82.5;', 'if (total >= 100000) show();', 'const t = 8250;', 'var big = 1000;'].forEach((planted) =>
  ok(problems(own.code + '\n' + planted).some((p) => /money literal/.test(p)), 'break test: planted "' + planted + '" is found'));
ok(problems('function buyerRow(total) { return total > 5 ? sample.buyer_identity : ""; }').some((p) => /without pack.taxInvoice/.test(p)), 'break test: buyer_identity decided with no taxInvoice call is found');
ok(problems(stripComments('/* 82.5 in a comment */ var a = 1;')).length === 0, 'the guard reads code, not comments');
console.log(n + ' checks passed');
