#!/usr/bin/env node
/**
 * e2e/readability-frozen.cjs — THE FROZEN-FUNCTION EXEMPTION, BITTEN BOTH WAYS (2026-12-04). Offline: no browser, no server.
 *
 * A function whose source text sits in a RELEASED engines pack version (packs/register.json status "released", read through the engines tools/pack-register.cjs) cannot be
 * rewritten, so the readability score and the touch rule leave it out (tools/readability/frozen.cjs). This builds a throw-away engines checkout (a stub pack-register
 * beside one fixture file) and asserts:
 *   · with the exemption the file scores 0 and `--changed` passes; with the exemption REMOVED (the version is a draft, or the loader is off) the same file fails
 *   · a NON-frozen long function and a NON-frozen local with a cryptic name, in the same file, still fail (nothing hides behind the exemption)
 *   · a module-level name used by frozen text is left alone; the same name declared inside a judged function is still flagged
 *   · editing one character of a frozen function makes it a judged function again
 *
 * CARD      qa/readability-guard
 * Run: node e2e/readability-frozen.cjs        (CI: web check job)
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const measure = require(path.join(ROOT, 'tools/readability/measure.cjs'));
const frozen = require(path.join(ROOT, 'tools/readability/frozen.cjs'));
const ratchet = require(path.join(ROOT, 'tools/readability/ratchet.cjs'));
const TOOL = path.join(ROOT, 'tools/readability.cjs');
let bad = 0;
const ok = (cond, what) => { if (cond) console.log('  ✓ ' + what); else { bad++; console.log('  ✗ ' + what); } };
const git = (cwd, args) => { const r = spawnSync('git', ['-C', cwd].concat(args), { encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr); };

/** a 45-line function with a cryptic parameter and a cryptic local: it fails the score unless frozen */
const FROZEN_FN = 'function frozenRule(o) {\n  var q = o || {};\n' + Array.from({ length: 40 }, (_, i) => '  q.n' + i + ' = ' + i + ';').join('\n') + '\n  return KIT.pad(q);\n}';
const HEADER = '/* src/reg-xx.js — a fixture pack.\n * OWNS      the fixture rule.\n * CALLED BY the test.\n * FLOW      read → rule.\n * CARD      qa/fixture-frozen\n */\n';
const KIT_LINE = 'var KIT = Object.freeze({ pad: 1 });\n';
const fileText = (extra) => HEADER + '(function () {\n' + KIT_LINE + '// frozenRule: the rule a released version holds\n' + FROZEN_FN + '\n' + (extra || '') + '})();\n';
const LONG_NEW = '// newRule: not in any released version\nfunction newRule(total) {\n' + Array.from({ length: 45 }, (_, i) => '  total += ' + (i + 1) + ';').join('\n') + '\n  return total;\n}\n';
const CRYPTIC_LOCAL = '// newer: holds a cryptic local the frozen text happens to share\nfunction newer(total) {\n  var q = total;\n' + Array.from({ length: 12 }, (_, i) => '  q += ' + (i + 1) + ';').join('\n') + '\n  return q;\n}\n';

/** an engines checkout in a temp dir: the stub register (status of XX@1.0.0) and src/reg-xx.js */
function checkout(status, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frozen-'));
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true }); fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'tools/pack-register.cjs'), 'var KIT = { pad: function (v) { return v; } };\nmodule.exports = { read: function () { return { versions: { "XX@1.0.0": { status: "' + status + '" } } }; },\n  versions: function () { return [{ key: "XX@1.0.0", pack: { frozenRule: ' + FROZEN_FN + ' } }]; } };\n');
  fs.writeFileSync(path.join(dir, 'engines.json'), '{"engines":{}}\n');
  fs.writeFileSync(path.join(dir, 'src/reg-xx.js'), text);
  return dir;
}
/** the score breakdown of src/reg-xx.js with the loader pointed at `dir` (or off) */
function breakdown(dir, text, loaderOn) {
  measure.useFrozen(loaderOn ? frozen.loadFor(dir).hashes : null);
  const facts = measure.factsFromText('src/reg-xx.js', text);
  measure.useFrozen(null);
  return { parts: ratchet.breakdown(facts), score: ratchet.score(facts).score, facts };
}

console.log('— the exemption —');
{
  const text = fileText(), dir = checkout('released', text);
  const on = breakdown(dir, text, true), off = breakdown(dir, text, false);
  ok(on.score === 0, 'a released pack function is left out: the file scores 0 (' + JSON.stringify(on.parts) + ')');
  ok(on.facts.frozen.length === 1 && on.facts.frozen[0].name === 'frozenRule', 'and it is REPORTED as frozen, by name and line');
  ok(off.score > 0 && off.parts.long40 === 1 && off.parts.cryptic >= 2, 'the same file with the exemption removed fails (score ' + off.score + ': long40 ' + off.parts.long40 + ', cryptic ' + off.parts.cryptic + ')');
  const draft = checkout('draft', text);
  ok(breakdown(draft, text, true).score === off.score, 'a DRAFT version freezes nothing: the loader gives the same failing score');
  ok(frozen.loadFor(path.join(dir, 'nowhere')).hashes === null, 'no tools/pack-register.cjs at the root: nothing is frozen (never a guess)');
}
console.log('— nothing hides behind it —');
{
  const textLong = fileText(LONG_NEW), dirLong = checkout('released', textLong);
  const longOn = breakdown(dirLong, textLong, true);
  ok(longOn.parts.long40 === 1, 'a NEW 47-line function beside a frozen one is still judged (long40 ' + longOn.parts.long40 + ')');
  const textLocal = fileText(CRYPTIC_LOCAL), dirLocal = checkout('released', textLocal);
  const localOn = breakdown(dirLocal, textLocal, true);
  ok(localOn.parts.cryptic >= 1 && localOn.facts.cryptic.some((d) => d.name === 'q'), 'a cryptic local `q` in a judged function is flagged although the frozen text also declares `q`');
  ok(!localOn.facts.cryptic.some((d) => d.name === 'KIT'), 'the module-level `KIT` the frozen text uses is pinned by it (renaming it would change released text)');
  const edited = fileText().replace('q.n7 = 7;', 'q.n7 = 70;'), dirEdit = checkout('released', fileText());
  const editedOn = breakdown(dirEdit, edited, true);
  ok(editedOn.score > 0 && editedOn.facts.frozen.length === 0, 'one changed character in a frozen function: it no longer matches, it is judged (score ' + editedOn.score + ')');
}
console.log('— the guard, end to end —');
for (const [status, wantExit] of [['released', 0], ['draft', 1]]) {
  const base = fileText(), dir = checkout(status, base);
  git(dir, ['init', '-q', '-b', 'develop']); git(dir, ['config', 'user.email', 't@example.com']); git(dir, ['config', 'user.name', 't']);
  git(dir, ['add', '-A']); git(dir, ['commit', '-q', '-m', 'base']);
  git(dir, ['checkout', '-q', '-b', 'topic']);
  fs.appendFileSync(path.join(dir, 'src/reg-xx.js'), '// a touched line\n');
  const run = spawnSync(process.execPath, [TOOL, '--changed', '--repo', 'engines', '--root', dir, '--base', 'develop', '--trace', 'none'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const text = run.stdout + run.stderr;
  ok(run.status === wantExit, '--changed on a touched file whose version is ' + status + ' exits ' + wantExit + ' (got ' + run.status + ')');
  if (status === 'released') ok(/frozen \(released pack\) function\(s\) left out: frozenRule/.test(text), 'the report says "frozen (released pack)" and names the function');
  else ok(/touch rule/.test(text), 'the draft case fails by the touch rule');
}
console.log(bad ? '\n  ✗ ' + bad + ' failed' : '\n  all frozen-exemption checks passed');
process.exit(bad ? 1 : 0);
