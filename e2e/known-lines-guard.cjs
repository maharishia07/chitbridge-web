// @type: unit
/**
 * e2e/known-lines-guard.cjs - no undated allowlist: every entry of e2e/known-lines.json has a finding id, an owner and a review_by date not yet past.
 * OWNS      the proof that a walk allowed to stay red on a recorded finding cannot do it silently or for ever, that run-shard.cjs allows no walk without its lines,
 *           and that a walk which broke off or ran out of time is never taken for the recorded finding (known-red.cjs)
 * CALLED BY .github/workflows/ci.yml (Offline guards) · by hand: the file's own name under node · e2e/run-shard.cjs reads the same json
 * FLOW      read known-lines.json -> each entry: id in the findings file, owner, review_by a real date today or later, line printed by its walk; then every file on KNOWN in run-shard.cjs has an entry
 * CARD      n/a
 * NO BROWSER.
 */
'use strict';
const fs = require('fs'), path = require('path');
const { knownRed } = require('./known-red.cjs');
const E2E = __dirname, DOCS = path.join(E2E, '..', 'docs', 'testing');
const TODAY = process.env.KNOWN_LINES_TODAY || new Date().toISOString().slice(0, 10); // utc-ok: a review date is a calendar day, compared with the runner's own today
const list = JSON.parse(fs.readFileSync(path.join(E2E, 'known-lines.json'), 'utf8')).entries;
const findings = fs.readdirSync(DOCS).filter((f) => /^WX-.*\.md$/.test(f)).map((f) => fs.readFileSync(path.join(DOCS, f), 'utf8')).join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok   ' : '  FAIL ') + words); if (!ok) failures++; };
check(list.length > 0, 'the file holds entries');
/** the files of run-shard's KNOWN list that have no line here: such a file could fail on ANY line and the run would stay green */
function withoutLines(runner, entries) {
  const block = (runner.match(/const KNOWN = \{([\s\S]*?)\n\};/) || [])[1];
  if (block === undefined) return ['(no KNOWN list found in run-shard.cjs)'];
  return [...block.matchAll(/^\s*'([^']+)'\s*:/gm)].map((m) => m[1]).filter((file) => !entries.some((e) => e.file === file));
}
const made = "const KNOWN = {\n  'made-up.cjs': 'red for some reason',\n};";
check(withoutLines(made, []).join() === 'made-up.cjs', 'red case: a KNOWN file with no line is refused');
check(withoutLines(made, [{ file: 'made-up.cjs' }]).length === 0, 'green case: the same file with a line is allowed');
const bare = withoutLines(fs.readFileSync(path.join(E2E, 'run-shard.cjs'), 'utf8'), list);
check(!bare.length, 'every file on KNOWN in run-shard.cjs has its lines here' + (bare.length ? ': none for ' + bare.join(', ') : ''));
for (const e of list) {
  const name = e.file + ' · ' + e.line;
  check(!!e.id && new RegExp('\\|\\s*' + e.id + '\\b').test(findings), name + ': finding id ' + e.id + ' is a row in a docs/testing WX file');
  check(!!e.owner, name + ': has an owner');
  check(/^\d{4}-\d{2}-\d{2}$/.test(e.review_by || '') && e.review_by >= TODAY, name + ': review_by ' + e.review_by + ' is a date not yet past (today ' + TODAY + ')');
  const src = fs.existsSync(path.join(E2E, e.file)) ? fs.readFileSync(path.join(E2E, e.file), 'utf8') : '';
  check(src.includes(e.line), name + ': the walk still prints this line');
}
/* known-red.cjs, case by case: the recorded line alone is known; anything more than that is red */
const recorded = ['each thing is said once'], line = 'H1-once · each thing is said once · FAIL (twice)';
const ran = (stdout, more) => Object.assign({ status: 1, stdout }, more);
check(knownRed(ran(line), recorded) === true, 'only the recorded line: known');
check(!knownRed(ran(line, { status: null, signal: 'SIGTERM', error: { code: 'ETIMEDOUT' } }), recorded), 'the recorded line, then the time limit: red');
check(!knownRed(ran(line, { status: null, signal: 'SIGKILL' }), recorded), 'the recorded line, then a kill: red');
check(!knownRed(ran(line + '\nwalk home stopped: Error: boom'), recorded), 'the recorded line, then the walk breaks off: red');
check(!knownRed(ran('H1 · a door · PASS (3)'), recorded), 'exit 1 without a red line: red');
check(!knownRed(ran(line + '\nH4 · another step · FAIL (x)'), recorded), 'another red line beside it: red');
check(!knownRed(ran(line), undefined), 'a file with no recorded line: red');
check(!knownRed(ran('H1-once · each thing is said once · FAIL (it stopped: Timeout 30000ms exceeded.)'), recorded), 'the recorded step stops, its words in the line: red');
if (failures) { console.log(failures + ' failed'); process.exitCode = 1; } else console.log('all ' + list.length + ' entries dated and owned');
