/**
 * e2e/lib/screen-log.cjs - THE SCREEN LOG: which whole screen a walk READ a value on, and whether that check passed (19 Dec 2026, MNT-43 crosswalk, MNT-38).
 * OWNS      make(script) -> { read(code, assert, passed), records() } and the one file e2e/.walk-screens/<script>.json = { screens: [{ code, step, assert, result }] }.
 *           It only RECORDS. It never changes what a walk tests or how a check passes.
 * CALLED BY e2e/lib/walk.cjs (w.screen), the own-browser walks (bank-recon-page.cjs, dues-aged.cjs ...: one line, SL.hook('<script>')).
 *           READ BY toolset/coverage/sit-in-runall.cjs (screens: row of results.jsonl) -> walk-results.cjs -> test-ledger.cjs scrWalk -> screen-proof.cjs. One shape, no other writer.
 * RULES     (MNT-38: opened is not tested) a screen is credited PASS only when the check that READ a value on it passed AND the walk exited 0; the record names the value read
 *           (assert: a sentence of at least 8 characters, never "opened"); a failed read is a FAIL row; two reads of one code give one row (any fail wins).
 *           code = the screen's code in PM/SCREEN-CROSSWALK.json (register unit, or the product code the page chip shows: BKS014).
 *           SCREEN_LOG=0 switches it off. Never the typed value, never visible words of a shop: assert is the walk's own check sentence.
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 */
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', '.walk-screens');
const CODE = /^[A-Z]{3}\d{3}$/;
const OFF = process.env.SCREEN_LOG === '0';

/** fold the reads of one run into one row per code: any failed read makes the code fail; the exit code of the walk must be 0 for a pass */
function fold(reads, exitCode) {
  const by = {};
  for (const r of reads) {
    if (!CODE.test(r.code) || (r.passed && String(r.assert || '').trim().length < 8)) continue;   /* a PASS with no named read credits nothing; a failed read always counts */
    const row = by[r.code] || (by[r.code] = { code: r.code, step: r.step, assert: r.assert, result: 'pass' });
    if (!r.passed || exitCode !== 0) { row.result = 'fail'; row.step = r.step; row.assert = r.assert; }
  }
  return Object.values(by);
}

function make(script) {
  const reads = [];
  const api = {
    /** the check that just ran: read(code, 'the sentence of what it read', passed) */
    read(code, assert, passed, step) { reads.push({ code, assert: String(assert || ''), passed: !!passed, step: step || script }); },
    records(exitCode) { return fold(reads, exitCode === undefined ? 0 : exitCode); },
    /** written once, synchronously: safe inside process.on('exit') */
    write(exitCode) {
      if (OFF) return null;
      const screens = fold(reads, exitCode === undefined ? 0 : exitCode);
      if (!screens.length) return null;
      fs.mkdirSync(DIR, { recursive: true });
      const f = path.join(DIR, script.replace(/\.cjs$/, '') + '.json');
      fs.writeFileSync(f, JSON.stringify({ script, screens }, null, 1));
      return f;
    },
  };
  return api;
}

/** ONE LINE for a walk with its own browser: const SL = require('./lib/screen-log.cjs').hook('<script name>'); SL.read('BKS014', 'matched 2 · suggested 3', cond). Written when the process exits. */
function hook(script) {
  const log = make(script);
  if (!OFF) process.on('exit', (code) => { try { log.write(code); } catch (_) { /* never breaks a walk */ } });
  return log;
}
/** for an assertion that is already there: ok(seen('<script>', 'SCR016', 'what was read', cond), msg) records the read and hands the verdict back */
const hooks = {};
function seen(script, code, what, passed) { (hooks[script] = hooks[script] || hook(script)).read(code, what, passed); return passed; }
module.exports = { make, hook, seen, fold, DIR };
