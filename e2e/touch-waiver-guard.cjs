#!/usr/bin/env node
/**
 * e2e/touch-waiver-guard.cjs — THE TOUCH RULE FINDING WAIVER, BOTH WAYS (ATHI-DECISIONS 13, 18 Dec 2026). Offline: a throw-away git repo, no browser, no server.
 *
 * OWNS      the proof that a PR body naming the finding it fixes (FW-/W-/AW-<n>, "FINDINGS row <n>", SEC-<n>, "cb-security finding", ACC-<n> since Athi, 25 Dec 2026, 10:53) lets an EXISTING file stay at its
 *           score, and nothing else changes: (a) no finding named + same score FAILS · (b) finding named + same score PASSES · (c) finding named + score rises FAILS ·
 *           (d) a file at 0 PASSES with no body. Also: the body is read by one regex match, a label or branch name is never read, and a body naming nothing is the strict rule.
 * CALLED BY .github/workflows/ci.yml (web check job)
 * FLOW      fixture repo (base, head) ──▶ tools/readability.cjs --changed --ratchet --body-file ──▶ findings per file
 * CARD      qa/readability-guard
 *
 * Run: node e2e/touch-waiver-guard.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TOOL = path.join(ROOT, 'tools/readability.cjs');
const touchRule = require(path.join(ROOT, 'tools/readability/touch.cjs'));

let bad = 0;
const ok = (cond, what) => { if (cond) console.log('  ✓ ' + what); else { bad++; console.log('  ✗ ' + what); } };
const git = (cwd, args) => { const r = spawnSync('git', ['-C', cwd].concat(args), { encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr); return r.stdout.trim(); };

const HEADER = (name) => `/* public/app/${name}.js — a fixture module.\n * OWNS      the ${name} numbers.\n * CALLED BY the test.\n * FLOW      read → paint.\n * CARD      qa/fixture-${name}\n */\n`;
function longFunction(name, lines) {
  const body = []; for (let i = 0; i < lines - 2; i++) body.push('  total += ' + (i + 1) + ';');
  return `// ${name}: adds up a fixed list (fixture)\nfunction ${name}(total) {\n${body.join('\n')}\n  return total;\n}\n`;
}
const SHORT = 'function shortOne(total) {\n  return total + 1;\n}\n';

const BASE = {
  'public/app/stuck.js': HEADER('stuck') + longFunction('stuckLong', 45),
  'public/app/grows.js': HEADER('grows') + longFunction('growsLong', 45),
  'public/app/zero.js': HEADER('zero') + SHORT
};
const HEAD = {
  'public/app/stuck.js': HEADER('stuck') + longFunction('stuckLong', 45).replace('total += 3;', 'total += 30;'),
  'public/app/grows.js': HEADER('grows') + longFunction('growsLong', 45) + longFunction('growsAnother', 45),
  'public/app/zero.js': HEADER('zero') + SHORT.replace('total + 1', 'total + 2')
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-touch-waiver-'));
const writeAll = (files) => { for (const [file, text] of Object.entries(files)) { fs.mkdirSync(path.join(tmp, path.dirname(file)), { recursive: true }); fs.writeFileSync(path.join(tmp, file), text); } };
writeAll(BASE);
git(tmp, ['init', '-q']); git(tmp, ['config', 'user.email', 'fixture@example']); git(tmp, ['config', 'user.name', 'fixture']);
git(tmp, ['add', '-A']); git(tmp, ['commit', '-q', '-m', 'base']);
const baseSha = git(tmp, ['rev-parse', 'HEAD']);
const wrote = spawnSync(process.execPath, [TOOL, '--repo', 'web', '--root', tmp, '--write'], { encoding: 'utf8' });
ok(wrote.status === 0, 'the ratchet is written from the base' + (wrote.status ? '\n' + wrote.stdout + wrote.stderr : ''));
writeAll(HEAD);

/** run the guard on the head with an optional PR body (a file, as the preflight is given one); returns the findings */
function judge(body) {
  const bodyFile = path.join(tmp, 'pr-body.txt'), out = path.join(tmp, 'out.json');
  const args = [TOOL, '--changed', '--repo', 'web', '--root', tmp, '--base', baseSha, '--ratchet', '--trace', 'none', '--today', '2026-12-18', '--json', out];
  if (body !== null) { fs.writeFileSync(bodyFile, body); args.push('--body-file', bodyFile); }
  const env = Object.assign({}, process.env); delete env.PR_BODY; delete env.TOUCH_PR_BODY;
  spawnSync(process.execPath, args, { encoding: 'utf8', env });
  return JSON.parse(fs.readFileSync(out, 'utf8')).findings;
}
const failOf = (findings, rule, file) => findings.filter((f) => f.rule === rule && f.level === 'fail' && f.text.includes(file));

console.log('\n(a) no finding named, score unchanged → fails (the old rule)');
const none = judge('Tidy-up of the stuck module. No finding named here.');
ok(failOf(none, 'touch', 'stuck.js').length === 1, 'stuck.js (same score) fails the touch rule');
const noBody = judge(null);
ok(failOf(noBody, 'touch', 'stuck.js').length === 1, 'no body at all: the strict rule applies');

console.log('\n(b) finding named, score unchanged → passes');
const named = judge('Fixes FW-11 on the books screen.');
ok(failOf(named, 'touch', 'stuck.js').length === 0 && failOf(named, 'ratchet', 'stuck.js').length === 0, 'stuck.js (same score) raises no touch or ratchet failure');

console.log('\n(c) finding named, score rises → fails');
ok(failOf(named, 'ratchet', 'grows.js').length === 1, 'grows.js (a second long function) fails the ratchet even with FW-11 named');
ok(named.every((f) => !(f.rule === 'touch' && f.level === 'fail' && f.text.includes('zero.js'))), 'the waiver adds no failure elsewhere');

console.log('\n(d) a file at 0 passes with no body');
ok(failOf(none, 'touch', 'zero.js').length === 0 && failOf(none, 'ratchet', 'zero.js').length === 0 && failOf(noBody, 'touch', 'zero.js').length === 0, 'zero.js: no touch or ratchet failure');

console.log('\n(e) how the body is read: one regex match, the named forms only');
const yes = ['W-RH1-P1-2', 'W-RH1-P2-LAND', 'FW6-19', 'FW24-R15', 'FW-11', 'W-3', 'AW-120', 'SEC-7', 'FINDINGS row 14', 'the cb-security finding on the keys route', 'ACC-553'];
const no = ['ACC', 'ACC-', 'ACC-x', 'ACC 553', 'acc-553', 'XACC-553', 'XYZ-553', 'QA-553', 'W-RH-P1', 'W-RH1-P1-', 'FW6-', 'FW24-R', 'FW24-RR15', 'FW24-r15', 'qzx7-R15 kplm', 'XFW6-19x', '', 'no finding', 'FW-', 'FW-x', 'XFW-11', 'SEC-', 'FINDINGS row', 'finding 12', 'fw-11', '$(rm -rf /) `id` ${process.exit(1)}'];
ok(yes.every((text) => touchRule.findingNamed(text)), 'each named form is recognised: ' + yes.join(' | '));
ok(no.every((text) => !touchRule.findingNamed(text)), 'junk, partial ids and shell text are not: ' + no.length + ' strings');
ok(!touchRule.findingNamed(null) && !touchRule.findingNamed(undefined) && !touchRule.findingNamed(42), 'a missing or non-text body names nothing');
ok(!touchRule.findingNamed('x'.repeat(300000) + ' FW-11'), 'only the first 200000 characters are read');
const guardText = fs.readFileSync(path.join(ROOT, 'tools/readability/touch.cjs'), 'utf8');
ok(!/\beval\(|new Function|child_process|JSON\.parse|exec\(/.test(guardText), 'touch.cjs has no eval, exec or parse: the body reaches a regex test only');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} check(s) FAILED` : '\nall touch-waiver checks passed');
process.exit(bad ? 1 : 0);
