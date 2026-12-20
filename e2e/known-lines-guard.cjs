// @type: unit
/**
 * e2e/known-lines-guard.cjs - no undated allowlist: every entry of e2e/known-lines.json has a finding id, an owner and a review_by date not yet past.
 * OWNS      the proof that a walk allowed to stay red on a recorded finding cannot do it silently or for ever
 * CALLED BY .github/workflows/ci.yml (Offline guards) · by hand: the file's own name under node · e2e/run-shard.cjs reads the same json
 * FLOW      read known-lines.json -> each entry: id in the findings file, owner, review_by a real date today or later, line printed by its walk
 * CARD      n/a
 * NO BROWSER.
 */
'use strict';
const fs = require('fs'), path = require('path');
const E2E = __dirname, DOCS = path.join(E2E, '..', 'docs', 'testing');
const TODAY = process.env.KNOWN_LINES_TODAY || new Date().toISOString().slice(0, 10); // utc-ok: a review date is a calendar day, compared with the runner's own today
const list = JSON.parse(fs.readFileSync(path.join(E2E, 'known-lines.json'), 'utf8')).entries;
const findings = fs.readdirSync(DOCS).filter((f) => /^WX-.*\.md$/.test(f)).map((f) => fs.readFileSync(path.join(DOCS, f), 'utf8')).join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok   ' : '  FAIL ') + words); if (!ok) failures++; };
check(list.length > 0, 'the file holds entries');
for (const e of list) {
  const name = e.file + ' · ' + e.line;
  check(!!e.id && new RegExp('\\|\\s*' + e.id + '\\b').test(findings), name + ': finding id ' + e.id + ' is a row in a docs/testing WX file');
  check(!!e.owner, name + ': has an owner');
  check(/^\d{4}-\d{2}-\d{2}$/.test(e.review_by || '') && e.review_by >= TODAY, name + ': review_by ' + e.review_by + ' is a date not yet past (today ' + TODAY + ')');
  const src = fs.existsSync(path.join(E2E, e.file)) ? fs.readFileSync(path.join(E2E, e.file), 'utf8') : '';
  check(src.includes(e.line), name + ': the walk still prints this line');
}
if (failures) { console.log(failures + ' failed'); process.exitCode = 1; } else console.log('all ' + list.length + ' entries dated and owned');
