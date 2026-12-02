#!/usr/bin/env node
'use strict';
/**
 * tools/generated-guard.cjs — "a feature PR does not carry what a job derives from the code" (TASK-17, 30 Nov 2026; the web twin of the api's tools/generated-guard.cjs).
 * OWNS      the list of web files that ONE job writes after every merge to develop (job seams-regen in .github/workflows/ci.yml): docs/SEAMS.md and the CB_BUILD stamp line of
 *           public/app.html. A PR that carries either one conflicts with the bot's commit on the next merge (52 of 168 web PRs carried SEAMS.md and 77 touched app.html in the week
 *           24-30 Nov; 60 commits on develop moved the stamp), so this guard fails it and says the command that puts the file back.
 * CALLED BY CI job seams-drift (every pull request, regen mode only) · tools/prepush.cjs and tools/pr-ready.cjs (before a push) · the web guard test of the same name
 * FLOW      git diff --name-only <base>...HEAD ──▶ a DERIVED file touched? ──▶ the CB_BUILD line at the merge-base vs at HEAD ──▶ exit 1 with the checkout command
 * OWNER     cb-platform
 * CARD      28-platform-and-operations/api-standard
 * main and batch/* (CB_GENERATED=strict) are not judged here: there the strict checks compare the committed files to the code and the batch build stamps once.
 */
const { spawnSync } = require('child_process');
const { defaultBase } = require('./base-ref.cjs');

/** files the seams-regen job writes: a feature PR leaves them as they are on its merge-base */
const DERIVED_FILES = ['docs/SEAMS.md'];
/** the file that holds the one derived line */
const STAMP_FILE = 'public/app.html';

/** the CB_BUILD value in a text of app.html, or null (the line may sit on the next line, as in app.html) */
function stampOf(text) {
  const m = /const CB_BUILD =\s*\n?\s*'([^']+)'/.exec(text || '');
  return m ? m[1] : null;
}

/** every problem in one change: { files: names touched, baseStamp, headStamp } -> [text] */
function problemsOf({ files, baseStamp, headStamp }) {
  const problems = [];
  const touched = DERIVED_FILES.filter((name) => files.includes(name));
  if (touched.length) problems.push('derived file in this PR: ' + touched.join(', ') + '. The develop job (seams-regen) is its one writer. Put it back: git checkout $(git merge-base origin/develop HEAD) -- ' + touched.join(' '));
  if (files.includes(STAMP_FILE) && baseStamp !== headStamp) problems.push('the CB_BUILD stamp in ' + STAMP_FILE + ' changed in this PR (' + baseStamp + ' -> ' + headStamp + '). The develop job (tools/stamp-build.cjs) stamps it once after the merge; a PR never edits that line. Put the line back to ' + baseStamp + ' (keep your other edits to the file).');
  return problems;
}

/** run git, return stdout, or null when it fails */
const runGit = (args) => { const result = spawnSync('git', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 64 << 20 }); return result.status === 0 ? result.stdout : null; };

/** the command line: --base <ref>; exit code 0 = nothing derived carried */
function main(argv) {
  const baseRef = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : defaultBase();
  if (process.env.CB_GENERATED && process.env.CB_GENERATED !== 'regen') { console.log('generated-guard: CB_GENERATED=' + process.env.CB_GENERATED + ' (batch/* or main): the strict checks compare the derived files to the code; nothing to guard here'); return 0; }
  const names = runGit(['diff', '--name-only', baseRef + '...HEAD']);
  if (names === null) { console.log('generated-guard: cannot diff ' + baseRef + '...HEAD (fetch the base with full history)'); return 1; }
  const files = names.split('\n').filter(Boolean);
  const mergeBase = (runGit(['merge-base', baseRef, 'HEAD']) || '').trim();
  const problems = problemsOf({ files, baseStamp: mergeBase ? stampOf(runGit(['show', mergeBase + ':' + STAMP_FILE])) : null, headStamp: stampOf(runGit(['show', 'HEAD:' + STAMP_FILE])) });
  if (problems.length) { console.log('generated-guard: FAIL\n  ' + problems.join('\n  ')); return 1; }
  console.log('generated-guard: ok, ' + files.length + ' changed file(s), no derived file and no CB_BUILD change');
  return 0;
}

module.exports = { DERIVED_FILES, stampOf, problemsOf };
if (require.main === module) process.exit(main(process.argv.slice(2)));
