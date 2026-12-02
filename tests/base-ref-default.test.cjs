'use strict';
// @type: unit
/* tests/base-ref-default.test.cjs — the base a tool diffs against defaults to the PR's base branch, else develop; never a literal main (main is frozen).
   (1) tools/base-ref.cjs: no env -> origin/develop; GITHUB_BASE_REF wins, then CB_BASE_BRANCH.
   (2) the tools that judge a change against a base each read it from base-ref.cjs (one place).
   (3) no .cjs line under tools/ (outside comments) names origin/main as a ref.
   Undo the fix (put DEFAULT_BASE = 'origin/main' back in readability.cjs, or drop the require) and (2) or (3) fails by file. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); };

const { defaultBase, baseBranch } = require('../tools/base-ref.cjs');
ok(defaultBase({}) === 'origin/develop', 'no env: origin/develop');
ok(defaultBase({ CB_BASE_BRANCH: 'batch/x' }) === 'origin/batch/x', 'CB_BASE_BRANCH is used');
ok(defaultBase({ GITHUB_BASE_REF: 'batch/y', CB_BASE_BRANCH: 'batch/x' }) === 'origin/batch/y', 'the PR base (GITHUB_BASE_REF) wins');
ok(baseBranch({}) !== 'main', 'the fallback is never main');

const USERS = ['tools/readability.cjs', 'tools/readability/filesize.cjs', 'tools/prepush.cjs', 'tools/pr-ready.cjs', 'tools/generated-guard.cjs'];
for (const f of USERS) ok(/require\((['"])\.{1,2}\/base-ref\.cjs\1\)/.test(fs.readFileSync(path.join(root, f), 'utf8')), f + ' reads its default base from tools/base-ref.cjs');

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === 'fixture' || e.name === 'vendor' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.cjs$/.test(e.name) ? [path.join(d, e.name)] : []));
let hits = 0;
for (const f of walk(path.join(root, 'tools'))) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, at) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (/['"`]origin\/main\b/.test(line)) { hits++; console.log('✗ ' + path.relative(root, f) + ':' + (at + 1) + ' names origin/main as a ref: use defaultBase() from tools/base-ref.cjs'); }
  });
}
ok(hits === 0, 'no tool names origin/main as a ref (' + hits + ')');
console.log(bad ? '' : '✓ base-ref default holds');
process.exitCode = bad ? 1 : 0;
