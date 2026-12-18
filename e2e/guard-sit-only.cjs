#!/usr/bin/env node
/* e2e/guard-sit-only.cjs — the SIT-only list of e2e scripts (e2e/sit-only.json) stays honest (18 Dec 2026, near100-qa-1218).
 *
 * WHY       a script that needs a live api and a seeded box cannot run in CI; it counts as KNOWN (not missing) in the test library only while it carries its reason and the line that runs it on a box.
 * RULE      every entry has a file that exists in e2e/, a reason, a run line and an owner, is listed once, and is named in no .github/workflows file and not in the run-shard EXTRA list
 *           (a file a runner runs is enrolled: delete its line here).
 * OWNS      e2e/sit-only.json (the list) · CALLED BY .github/workflows/ci.yml (step "Offline pins and guards enrolled") · CARD qa/test-library
 * @type: static
 */
'use strict';
const fs = require('fs'), path = require('path');
const E2E = __dirname, ROOT = path.join(E2E, '..'), WF = path.join(ROOT, '.github', 'workflows');
const list = JSON.parse(fs.readFileSync(path.join(E2E, 'sit-only.json'), 'utf8')).sit_only || [];
const flows = fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).map((f) => fs.readFileSync(path.join(WF, f), 'utf8')).join('\n');
const shard = fs.readFileSync(path.join(E2E, 'run-shard.cjs'), 'utf8');
const problems = [], seen = new Set();
for (const e of list) {
  const f = String(e.file || '');
  if (seen.has(f)) problems.push(f + ': listed twice');
  seen.add(f);
  for (const k of ['reason', 'run', 'owner']) if (!String(e[k] || '').trim()) problems.push(f + ': no ' + k);
  if (!fs.existsSync(path.join(E2E, f))) problems.push(f + ': not in e2e/ (the file is gone: delete the line)');
  if (flows.includes(f) || shard.includes("'" + f + "'")) problems.push(f + ': a workflow or the run-shard list runs it: delete the line');
}
console.log(list.length + ' SIT-only scripts, ' + problems.length + ' problem(s)');
problems.forEach((p) => console.log('  FAIL ' + p));
process.exit(problems.length ? 1 : 0);
