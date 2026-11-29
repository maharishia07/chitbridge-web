'use strict';
/**
 * cb-build-guard-selftest.cjs — PROVES e2e/cb-build-guard.cjs BITES, on a scratch git repo (REL-24, 13 Nov).
 *
 * OWNS      four cases of the cache-buster rule, each built as real commits and judged by the real guard
 *           (CB_BUILD_GUARD_ROOT aims it at the scratch repo). CALLED BY .github/workflows/ci.yml (web job).
 * CARD      a guard that has only ever been green proves nothing (the guard's own header): here each case is
 *           red or green on purpose, including the one the commit-time tests wrongly passed.
 *
 *   1. a fresh cap change, no bump                         → RED
 *   2. a BACK-DATED cap commit, merged after main bumped   → RED   (the batch case: cut before, merged after)
 *   3. a cap change WITH a bump                            → GREEN
 *   4. no cap change                                       → GREEN
 *
 * Run: node e2e/cb-build-guard-selftest.cjs      exit 1 when a case does not come out as stated
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const GUARD = path.join(__dirname, 'cb-build-guard.cjs');
const D = (day) => '2026-11-' + day + 'T10:00:00';

function mk() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbg-'));
  const run = (args, date) => execFileSync('git', ['-C', dir].concat(args), {
    encoding: 'utf8',
    env: Object.assign({}, process.env, { GIT_AUTHOR_DATE: date || D('01'), GIT_COMMITTER_DATE: date || D('01'),
      GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }),
  }).trim();
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  const shell = (v) => 'const CB_BUILD =\n  \'' + v + '\'; /* stamp */\n';
  const commit = (msg, date) => { run(['add', '-A'], date); run(['commit', '-q', '-m', msg], date); };
  run(['init', '-q', '-b', 'main']);
  run(['config', 'core.autocrlf', 'false']);
  put('public/app.html', shell('A'));
  put('public/app/cap-x.js', '// x\n');
  put('README.md', 'r\n');
  commit('c0', D('01'));
  return { dir, run, put, shell, commit };
}

/** the guard's verdict in the scratch repo: exit code */
function verdict(dir, ci, mode) {
  const env = Object.assign({}, process.env, { CB_BUILD_GUARD_ROOT: dir, CI: ci ? 'true' : '', CB_GENERATED: mode || 'strict' });
  const r = spawnSync(process.execPath, [GUARD], { encoding: 'utf8', env: env });
  return { code: r.status, out: r.stdout + r.stderr };
}

let bad = 0;
function expect(name, got, wantRed) {
  const ok = wantRed ? got.code === 1 : got.code === 0;
  console.log('  ' + (ok ? 'ok  ' : 'XX  ') + name + ' → exit ' + got.code + ' (wanted ' + (wantRed ? 'red' : 'green') + ')');
  if (!ok) { bad++; console.log(got.out.split('\n').map((l) => '      ' + l).join('\n')); }
}

function pointMainAt(s, ref) { s.run(['update-ref', 'refs/remotes/origin/develop', ref]); }

{ // 1. fresh change, no bump
  const s = mk(); pointMainAt(s, 'HEAD');
  s.put('public/app/cap-x.js', '// x changed\n'); s.commit('cap change', D('05'));
  expect('1. a fresh cap-*.js change with no bump', verdict(s.dir), true);
}
{ // 1b. CIFIX (29 Nov): the same fresh change is a WARNING in regen mode (a PR does not bump; develop stamps), red in strict mode (main, batch/*)
  const s = mk(); pointMainAt(s, 'HEAD');
  s.put('public/app/cap-x.js', '// x changed\n'); s.commit('cap change', D('05'));
  expect('1b. regen mode: a cap-*.js change with no bump is a warning, not red', verdict(s.dir, false, 'regen'), false);
  expect('1c. strict mode: the same change is red', verdict(s.dir, false, 'strict'), true);
}
{ // 2. back-dated commit, main bumped after the branch was cut, merged after
  const s = mk();
  s.run(['checkout', '-q', '-b', 'feature']);
  s.put('public/app/cap-x.js', '// x changed on a branch\n'); s.commit('cap change (old date)', D('02'));
  s.run(['checkout', '-q', 'main']);
  s.put('public/app.html', s.shell('B')); s.commit('main bumps', D('04'));
  pointMainAt(s, 'main');
  s.run(['checkout', '-q', 'feature']);
  s.run(['merge', '-q', '--no-ff', '-m', 'merge main', 'main'], D('06'));
  const v = verdict(s.dir);
  // red by the NEW test (ancestry), not the time tests, which pass here: that is the gap this closes
  if (v.out.indexOf('ok  CB_BUILD was bumped after the last capability change') < 0) { bad++; console.log('  XX  2. the time test was expected to pass here'); }
  expect('2. a back-dated cap commit merged after main bumped, no bump of its own', v, true);
}
{ // 3. change with a bump
  const s = mk(); pointMainAt(s, 'HEAD');
  s.put('public/app/cap-x.js', '// x changed\n'); s.put('public/app.html', s.shell('B')); s.commit('cap change + bump', D('05'));
  expect('3. a cap-*.js change with a bump', verdict(s.dir), false);
}
{ // 4. no cap change
  const s = mk(); pointMainAt(s, 'HEAD');
  s.put('README.md', 'changed\n'); s.commit('docs only', D('05'));
  expect('4. no cap-*.js change', verdict(s.dir), false);
}

{ // 5. no origin/develop: red in CI, skipped (green) on a laptop
  const s = mk();
  expect('5a. CI=true and no origin/develop to compare with', verdict(s.dir, true), true);
  expect('5b. a local run with no origin/develop', verdict(s.dir, false), false);
}

{ // 6. a real-sized app.html (1.2 MB, over execFileSync's 1 MB default): a bump must still be read against main's
  const s = mk();
  const big = '/* ' + 'x'.repeat(1200 * 1024) + ' */\n';
  s.put('public/app.html', big + s.shell('A')); s.commit('big shell', D('02')); pointMainAt(s, 'HEAD');
  s.put('public/app/cap-x.js', '// x changed\n'); s.put('public/app.html', big + s.shell('B')); s.commit('cap change + bump on a big shell', D('05'));
  expect('6. a cap-*.js change with a bump, app.html over 1 MB', verdict(s.dir), false);
}
{ // 8. CIFIX: the one stamp writer counts a, b .. z, aa, ab and never goes back before the date already in the file
  const st = require('../tools/stamp-build.cjs');
  const shell = (v) => "const CB_BUILD =\n  '" + v + "';";
  const ok = st.nextLetter('') === 'a' && st.nextLetter('a') === 'b' && st.nextLetter('z') === 'aa' && st.nextLetter('aa') === 'ab'
    && st.nextStamp(shell('2026-11-29c'), '2026-11-29').to === '2026-11-29d' && st.nextStamp(shell('2026-11-29c'), '2026-11-30').to === '2026-11-30a'
    && st.nextStamp(shell('2026-12-03x'), '2026-11-29').to === '2026-12-03y' && st.nextStamp('no stamp here', '2026-11-29') === null;
  expect('8. tools/stamp-build.cjs: next letter, next day, never back before the file', { code: ok ? 0 : 1, out: '' }, false);
}

console.log('\n  ' + (bad ? bad + ' case(s) wrong' : 'all 10 cases come out as stated'));
process.exit(bad ? 1 : 0);
