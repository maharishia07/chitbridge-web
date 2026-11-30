/**
 * e2e/walks-select-guard.cjs — the PR walk selection and the balanced shards do what they say.
 *
 * OWNS      the unit test of e2e/walks-select.cjs select() (none / list / all) and of run-shard.cjs's balanced split (every walk in exactly one shard, no shard over 1.15 x the mean).
 * CALLED BY .github/workflows/ci.yml (web `check` job); run by hand: node e2e/walks-select-guard.cjs
 * FLOW      fake walk texts ──▶ select() for docs, a page, a shared file, a walk, a tool ──▶ run-shard --plan and WALKS_ONLY ──▶ counts
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const { select } = require('./walks-select.cjs');
let failures = 0;
const check = (name, ok, detail) => { if (!ok) failures++; console.log((ok ? '  \u2713 ' : '  \u2717 ') + name + (ok ? '' : ' - ' + detail)); };
const walks = ['walk-a.cjs', 'walk-b.cjs', 'walk-c.cjs'];
const texts = { 'walk-a.cjs': "goto('books.html')", 'walk-b.cjs': "goto('books.html'); goto('crm.html')", 'walk-c.cjs': "goto('till.html')" };
check('docs only: no walks', select(['docs/x.md', 'README.md'], walks, texts).mode === 'none');
check('an api-side or tool file: no walks', select(['tools/seams.cjs'], walks, texts).mode === 'none');
const pageOnly = select(['public/books.html'], walks, texts);
check('a page: the walks that name it', pageOnly.mode === 'list' && pageOnly.files.join() === 'walk-a.cjs,walk-b.cjs', JSON.stringify(pageOnly));
check('a page no walk names: all', select(['public/unknown-page.html'], walks, texts).mode === 'all');
check('a shared file: all', select(['public/app/core.js'], walks, texts).mode === 'all' && select(['e2e/lib/signin.cjs'], walks, texts).mode === 'all');
check('the workflow itself: all', select(['.github/workflows/walks.yml'], walks, texts).mode === 'all');
check('a changed walk runs itself', select(['e2e/walk-c.cjs'], walks, texts).files.join() === 'walk-c.cjs');
check('a helper under e2e that is not a walk: all', select(['e2e/something-else.cjs'], walks, texts).mode === 'all');
const plan = spawnSync(process.execPath, [path.join(__dirname, 'run-shard.cjs'), '--plan', '6'], { encoding: 'utf8', windowsHide: true }).stdout.split('\n').filter(Boolean);
const seconds = plan.map((line) => Number((line.match(/~(\d+) s/) || [])[1]));
const total = seconds.reduce((a, b) => a + b, 0);
check('six shards planned, none over 1.15 x the mean', plan.length === 6 && Math.max(...seconds) <= 1.15 * total / 6, plan.join(' | '));
const count = (shard) => Number((spawnSync(process.execPath, [path.join(__dirname, 'run-shard.cjs'), '--plan', '6'], { encoding: 'utf8', windowsHide: true }).stdout.split('\n')[shard - 1].match(/: (\d+) files/) || [])[1]);
const listed = spawnSync(process.execPath, [path.join(__dirname, 'run-shard.cjs'), '--list'], { encoding: 'utf8', windowsHide: true }).stdout.split('\n').filter(Boolean).length;
check('every walk is in exactly one shard', [1, 2, 3, 4, 5, 6].reduce((sum, shard) => sum + count(shard), 0) === listed, 'list ' + listed);
console.log(failures ? failures + ' FAILED' : 'walks-select guard: all ok');
process.exit(failures ? 1 : 0);
