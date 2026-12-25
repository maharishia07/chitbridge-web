/**
 * e2e/known-red.cjs - is this red walk "known", or must it fail the shard?
 * OWNS      the one rule: known only when the walk ran to its own end and every red line it printed is a recorded one, with at least one there;
 *           a step that stopped is never known: its line carries the recorded words although nothing was looked at
 * CALLED BY e2e/run-shard.cjs · its cases: e2e/known-lines-guard.cjs
 * CARD      n/a
 */
'use strict';
/** a result line that is red (the shapes run-shard.cjs has always read) */
const RED = /\bFAIL(ED)?\b|✗|^\s*XX\s/;
/** the line e2e/lib/walk.cjs prints when a walk breaks off between its steps: what comes after it was never looked at */
const BROKE_OFF = /^walk .* stopped:/m;
/** what e2e/lib/walk.cjs writes on a step that threw (a time limit inside it, a missing mark) */
const STEP_STOPPED = 'FAIL (it stopped:';
/** run = what spawnSync gave back; lines = the file's entries in known-lines.json (their printed text) */
function knownRed(run, lines) {
  if (run.error || run.signal || !lines || !lines.length) return false;   /* a time limit or a kill: the walk did not end by itself */
  const out = String((run.stdout || '') + '\n' + (run.stderr || ''));
  const red = out.split('\n').filter((line) => RED.test(line));
  return red.length > 0 && !BROKE_OFF.test(out) && red.every((line) => !line.includes(STEP_STOPPED) && lines.some((known) => line.includes(known)));
}
module.exports = { knownRed, RED };
