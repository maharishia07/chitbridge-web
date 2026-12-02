/**
 * e2e/prepush-guard.cjs — tools/prepush.cjs says red for a CRLF or broken file, and green for a clean one.
 *
 * OWNS      the unit test of the pre-push gate's first step (syntax + LF of the changed files) on a fixture git repo, and the exit codes.
 * CALLED BY .github/workflows/ci.yml (web `check` job); run by hand: node e2e/prepush-guard.cjs
 * FLOW      temp git repo ──▶ a clean, a CRLF and a broken .cjs file ──▶ spawn prepush.cjs --only LF ──▶ exit code and the named file
 * OWNER     cb-platform
 * CARD      qa/readability-guard
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const prepush = path.join(__dirname, '..', 'tools', 'prepush.cjs');
const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'prepush-'));
const git = (...gitArgs) => spawnSync('git', gitArgs, { cwd: repo, encoding: 'utf8', windowsHide: true });
const prepushOn = () => spawnSync(process.execPath, [prepush, '--root', repo, '--repo', 'api', '--base', 'HEAD', '--only', 'LF'], { encoding: 'utf8', windowsHide: true });
let failures = 0;
const check = (name, ok, detail) => { if (!ok) failures++; console.log((ok ? '  \u2713 ' : '  \u2717 ') + name + (ok ? '' : ' - ' + detail)); };
git('init', '-q'); git('config', 'user.email', 't@example.com'); git('config', 'user.name', 't');
fs.writeFileSync(path.join(repo, 'base.cjs'), 'module.exports = 1;\n'); git('add', '.'); git('commit', '-qm', 'base');
let out = prepushOn();
check('nothing changed: green', out.status === 0, out.stdout);
fs.writeFileSync(path.join(repo, 'clean.cjs'), 'module.exports = 2;\n');
out = prepushOn();
check('a clean new file: green', out.status === 0, out.stdout);
fs.writeFileSync(path.join(repo, 'crlf.cjs'), 'module.exports = 3;\r\n');
out = prepushOn();
check('a CRLF file: red and named', out.status === 1 && /crlf\.cjs \(CRLF/.test(out.stdout), out.stdout);
fs.unlinkSync(path.join(repo, 'crlf.cjs'));
fs.writeFileSync(path.join(repo, 'broken.cjs'), 'const = ;\n');
out = prepushOn();
check('a syntax error: red and named', out.status === 1 && /broken\.cjs \(syntax error/.test(out.stdout), out.stdout);
/* the draft PR body, before gh pr create (platform 1202): no §6 = red, a filled one = green */
const bodyFile = path.join(repo, 'body.md');
const bodyRun = () => spawnSync(process.execPath, [prepush, '--root', repo, '--repo', 'api', '--base', 'HEAD', '--only', 'draft PR body', '--body-file', bodyFile], { encoding: 'utf8', windowsHide: true });
fs.writeFileSync(bodyFile, 'Fixes the thing.\n');
out = bodyRun();
check('a draft body without the §6 lines: red', out.status === 1 && /draft PR body/.test(out.stdout), out.stdout);
fs.writeFileSync(bodyFile, [
  '- [x] Pass 0 · seams: `touch` → widened `touch.cjs`',
  '- [x] Pass 1 · shrink: lines 15 → 14 · complexity 15 → 11 · DB trips n/a',
  '- [x] Pass 2 · humanify: cryptic names 0 → 0 · functions with a what-line 0/0 → 0/0 · empty catches 0 → 0',
  '- [x] Pass 3 · structure: module header 2/2 → 2/2 · CARD line 2/2 · TRACE row: tests 2/2 · spec `READ-GUARD.md` · design `touch.cjs`',
  '- [x] Guard green: `readability --changed --ratchet` — 0 failures · 0 warnings'
].join('\n') + '\n');
out = bodyRun();
check('a draft body with the §6 numbers: green', out.status === 0, out.stdout);
fs.rmSync(repo, { recursive: true, force: true });
console.log(failures ? failures + ' FAILED' : 'prepush guard: all ok');
process.exit(failures ? 1 : 0);
