/**
 * tests/generated-guard.test.cjs — a feature PR carries neither docs/SEAMS.md nor a CB_BUILD change (TASK-17, 30 Nov 2026: both conflicted with the develop bot on every merge).
 * OWNS      tools/generated-guard.cjs (the list, the stamp reader, the verdict) and the CI wiring that makes it bite: job seams-drift runs it on every PR; job seams-regen is the one writer.
 * CALLED BY .github/workflows/ci.yml (Proofs step)
 * FLOW      pure functions on strings and objects; the workflow text is read, not run
 * CARD      qa/generated-files
 */
'use strict';
const fs = require('fs');
const path = require('path');
const guard = require('../tools/generated-guard.cjs');

let fail = 0;
const t = (name, ok) => { if (!ok) fail++; console.log((ok ? '  ok  ' : '  XX  ') + name); };
console.log('\ngenerated-guard · SEAMS.md and the CB_BUILD stamp belong to develop');

const SHELL = (stamp) => 'x\nconst CB_BUILD =\n  \'' + stamp + '\';\ny';
t('stampOf reads the stamp on the next line, and on the same line', guard.stampOf(SHELL('2026-11-30bd')) === '2026-11-30bd' && guard.stampOf("const CB_BUILD = '2026-11-30a';") === '2026-11-30a' && guard.stampOf('nothing') === null);
t('a PR touching docs/SEAMS.md is refused, with the checkout command', (() => { const p = guard.problemsOf({ files: ['docs/SEAMS.md', 'public/app/x.js'], baseStamp: 'a', headStamp: 'a' }); return p.length === 1 && /git checkout/.test(p[0]) && /docs\/SEAMS\.md/.test(p[0]); })());
t('a PR that changes the CB_BUILD stamp is refused, and names both values', (() => { const p = guard.problemsOf({ files: ['public/app.html'], baseStamp: '2026-11-30bc', headStamp: '2026-11-30bd' }); return p.length === 1 && /2026-11-30bc/.test(p[0]) && /2026-11-30bd/.test(p[0]); })());
t('a PR that edits app.html but leaves the stamp is allowed', guard.problemsOf({ files: ['public/app.html', 'public/app/cap-x.js'], baseStamp: '2026-11-30bc', headStamp: '2026-11-30bc' }).length === 0);
t('a PR touching only code and tests is allowed', guard.problemsOf({ files: ['public/app/cap-x.js', 'tests/x.test.cjs', 'public/app/MODULES.md'], baseStamp: null, headStamp: null }).length === 0);

const ci = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
const job = (name) => { const at = ci.indexOf('\n  ' + name + ':\n'); if (at < 0) return ''; const rest = ci.slice(at + 1); const next = rest.slice(1).search(/\n  [a-z-]+:\n/); return next < 0 ? rest : rest.slice(0, next + 1); };
t('ci: seams-drift (every PR) runs the guard and is warn-only in regen mode', /generated-guard\.cjs/.test(job('seams-drift')) && /"\$CB_GENERATED" = "regen"/.test(job('seams-drift')));
t('ci: seams-regen (develop) is still the writer of SEAMS.md and the stamp', /seams\.cjs --write --repo web/.test(job('seams-regen')) && /stamp-build\.cjs --if-stale/.test(job('seams-regen')));
process.exit(fail ? 1 : 0);
