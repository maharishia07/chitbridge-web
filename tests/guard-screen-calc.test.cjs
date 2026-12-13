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
const known = JSON.parse(fs.readFileSync(path.join(root, 'e2e', 'guard-browser-sum.baseline.json'), 'utf8')).files;
const res = g.scanAll(root);
assert.strictEqual(res.errors, 0, 'every public script parses');
assert.deepStrictEqual(g.compare(res.perFile, known).fresh, [], 'no file is above its baseline count');
assert.deepStrictEqual(g.crmCheck(root).live, [], 'the CRM screens do no money arithmetic');
assert.deepStrictEqual(g.crmWeak(), [], 'the CRM twin patterns hold');
console.log('guard-screen-calc.test: ok (' + res.all.length + ' hits within baseline)');
