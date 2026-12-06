/**
 * tests/test-files-parse.test.cjs - GUARD (6 Dec 2026, laneParse1206): every e2e/*.test.cjs and tests/*.test.cjs must PARSE.
 *
 * Why: six test files had a syntax error from the day they were written (an apostrophe inside single quotes, a newline
 * escape turned into a real line break), so they never ran and the guarantees they claim were never enforced - and
 * nothing said so. This runs a syntax check (the --check flag of node) over both globs and fails CI naming each file.
 *
 * OWNS      the proof that no test file in e2e/ or tests/ is a syntax error
 * CALLED BY .github/workflows/ci.yml (Offline guards)
 * FLOW      list the two globs -> syntax-check each -> fail naming every file that does not parse
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/walks-and-the-e2e-harness
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
/* KNOWN: fixed and wired by web PR #1085 (branch laneW116b); delete this line when that PR lands. */
const WAITING = new Set(['e2e/bank-answer-flow.test.cjs']);
const files = ['e2e', 'tests'].flatMap((dir) => fs.readdirSync(path.join(root, dir)).filter((n) => n.endsWith('.test.cjs')).map((n) => dir + '/' + n));
const bad = files.filter((f) => !WAITING.has(f)).filter((f) => spawnSync(process.execPath, ['--check', path.join(root, f)], { windowsHide: true }).status !== 0);
if (bad.length) { console.error('test files that do not parse (they would never run):\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('  ok  all ' + (files.length - WAITING.size) + ' e2e/tests *.test.cjs files parse');
