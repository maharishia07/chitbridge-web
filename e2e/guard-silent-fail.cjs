/**
 * guard-silent-fail.cjs — A TEST THAT PRINTS A FAIL LINE BUT EXITS 0 CAN NEVER GO RED
 * OWNS      the one rule "a result line that BEGINS with FAIL or XX while the file exits 0 is a failure" (silentFailLine), used by e2e/run-shard.cjs and by the enrolled-files step in ci.yml; its own self-test both ways.
 * CALLED BY .github/workflows/ci.yml (the enrolled step: `node e2e/guard-silent-fail.cjs <output file>` after each file that exited 0; the enrol list names the self-test), e2e/run-shard.cjs (require).
 * FLOW      output text ──▶ any line that starts with FAIL / XX ──▶ exit 1 naming the first such line (the word FAIL in the middle of a passing line, "ok  FAIL CLOSED …", stays green)
 * CARD      qa/offline-guards
 * OWNER     cb-qa
 * Why: api one-figure-gross.test.cjs printed FAIL and exited 0 for weeks (18 Dec 2026, near100-qa); the api guards runner now refuses it, this is the same rule on the web side.
 */
'use strict';
const fs = require('fs');

function silentFailLine(out) {
  const m = /^[ \t]*(FAIL|XX)(?=[ \t:]|$).*$/m.exec(String(out || ''));
  return m ? m[0].trim().slice(0, 160) : null;
}
module.exports = { silentFailLine };

if (require.main === module) {
  const arg = process.argv[2];
  if (arg && arg !== '--self') {
    const hit = silentFailLine(fs.readFileSync(arg, 'utf8'));
    if (hit) { console.log('printed a FAIL line but exited 0, so it could never go red: ' + hit + '\n(set process.exitCode = 1 on any failure)'); process.exitCode = 1; }
  } else {
    let checks = 0, bad = 0;
    const check = (name, ok) => { checks++; if (!ok) { bad++; console.log('XX  ' + name); } };
    check('a FAIL result line is found', silentFailLine('  ok  a\n   FAIL b\n     why') === 'FAIL b');
    check('a matrix row that starts with a cross is NOT a failure (rail-actions prints one)', silentFailLine('  ✗ ✓ ✓   some action') === null);
    check('an XX line is found', silentFailLine('  XX  laptop: the summary names the blocker') !== null);
    check('FAIL in the middle of a passing line stays green', silentFailLine('  ok  FAIL CLOSED: a failed read reaches the caller\nTouch rule (FAIL mode)\n3 checks') === null);
    check('a clean output stays green', silentFailLine('  ok  a\n  ok  b\n2 passed, 0 failed') === null);
    check('the empty output stays green', silentFailLine('') === null && silentFailLine(null) === null);
    console.log(checks + ' checks' + (bad ? ', ' + bad + ' FAILED' : ''));
    process.exitCode = bad ? 1 : 0;
  }
}
