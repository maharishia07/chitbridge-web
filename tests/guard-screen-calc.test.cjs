'use strict';
/* Stored test of e2e/guard-browser-sum.cjs (the screen-calculation guard, AST pass, 11 Dec 2026).
 * Red first: planted reduce / sum / round / filter().length / date window / money compare fail; sum-ok, an allowed helper, a presence check and a baselined or LOWER count pass.
 * Undo the guard (make scanJs return no hits) and this test fails. Also: the real tree is within its baseline and the CRM twin patterns hold. */
const g = require('../e2e/guard-browser-sum.cjs');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
g.selfTest();
const root = path.join(__dirname, '..');
const base = JSON.parse(fs.readFileSync(path.join(root, 'e2e', 'guard-browser-sum.baseline.json'), 'utf8'));
const res = g.scanAll(root);
assert.strictEqual(res.errors, 0, 'every public script parses');
const cmp = g.compareAll(res, base);
assert.deepStrictEqual(cmp.missing, [], 'the baseline carries all four sections (own money, not money, helper, copy)');
assert.deepStrictEqual(cmp.fresh, [], 'no file is above its baseline count in any section');
/* the split and the loophole fix: undo either and these fail */
assert.strictEqual(g.scanJs('var n = a.qty + b.qty;').hits[0].cls, 'N', 'qty-only arithmetic is NOT money');
assert.strictEqual(g.scanJs('var n = rows.filter(function (r) { return r.open; }).length;').hits[0].cls, 'N', 'a shown count is NOT money');
assert.strictEqual(g.scanJs('function fmtShare(r) { return r.total - r.paid_minor; }').hits[0].cls, 'H', 'arithmetic inside fmt* is counted, not skipped');
assert.strictEqual(g.scanJs('var l = a.qty * a.price;').hits[0].cls, 'M', 'real money arithmetic stays money');
assert.ok(g.isCopyFile('public/till.html', ''), 'the vendored till is a COPY');
assert.ok(g.proofCheck({ bare_money: 5, through_money: 1, not_money: 0, copy: 0, in_helper: 0 }, { bare_money: 3, through_money: 1, not_money: 0, copy: 0, in_helper: 0 }).length, 'a drop without a matching rise fails the codemod proof');
assert.deepStrictEqual(g.crmCheck(root).live, [], 'the CRM screens do no money arithmetic');
assert.deepStrictEqual(g.crmWeak(), [], 'the CRM twin patterns hold');
console.log('guard-screen-calc.test: ok (' + res.all.length + ' hits within baseline)');
