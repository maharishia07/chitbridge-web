/* tools/readability/frozen.cjs — FUNCTIONS OF A RELEASED PACK VERSION ARE LEFT OUT OF THE READABILITY SCORE (2026-12-04).
 *
 * OWNER     cb-maintainability
 * OWNS      which function texts are frozen: every function of an engines pack version whose packs/register.json status is "released", read through the engines
 *           repo's own tools/pack-register.cjs (never a copy of the register), and the drop of those functions (and what is declared inside them) from a file's facts.
 * CALLED BY tools/readability/measure.cjs (mark · dropFrozen), tools/readability/guard.cjs and tools/readability.cjs (loadFor: repo engines only).
 * FLOW      engines root ──▶ pack-register versions() + read() ──▶ released packs ──▶ every function's source text ──▶ sha256 set ──▶ measure marks a function whose own
 *           source hashes into the set (mark) ──▶ dropFrozen removes it and everything inside its lines ──▶ the score, the touch rule and the report never see it.
 * WHY       a released pack version never changes (DECISIONS: tax rules versioned): pack-freeze hashes each function's source text, so the touch rule ("a touched file
 *           ends at 0 failures") asked for a rewrite the freeze forbids. Only a function whose text is byte-for-byte in a released pack is exempt; a new or changed
 *           function beside it is judged as always, and a frozen function that is edited stops matching, so it is judged too.
 * CARD      qa/readability-guard
 */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/** the sha256 of one function's source text, line endings as pack-register's canon reads them */
function hashOf(sourceText) {
  return crypto.createHash('sha256').update(String(sourceText).replace(/\r\n/g, '\n')).digest('hex');
}

/** mark(record, sourceText, hashes): the function's source hash, and (when it is frozen) the names its text uses — a name a frozen text uses cannot be renamed without changing that text */
function mark(record, sourceText, hashes) {
  record.sourceHash = hashOf(sourceText);
  if (hashes.has(record.sourceHash)) record.pinnedNames = sourceText.match(/[A-Za-z_$][\w$]*/g) || [];
}

/** every function (at any depth) inside a pack value, `previous` left out (it is its own version) */
function functionsIn(value, seen, found) {
  if (typeof value === 'function') found.push(value);
  if (!value || (typeof value !== 'object' && typeof value !== 'function') || seen.has(value)) return found;
  seen.add(value);
  Object.keys(value)
    .filter((key) => key !== 'previous')
    .forEach((key) => functionsIn(value[key], seen, found));
  return found;
}

/** loadFor(root) → { hashes: Set of sha256, count, note } for an engines checkout; hashes is null (nothing exempt) when the register tool is not there or fails */
function loadFor(root) {
  const tool = path.join(root, 'tools', 'pack-register.cjs');
  if (!fs.existsSync(tool)) return { hashes: null, count: 0, note: 'no tools/pack-register.cjs at ' + root + ': nothing is frozen' };
  let register;
  try {
    register = require(tool);
  } catch (error) {
    return { hashes: null, count: 0, note: 'tools/pack-register.cjs did not load (' + String(error.message).slice(0, 80) + '): nothing is frozen' };
  }
  const rows = register.read().versions || {};
  const hashes = new Set();
  register.versions().forEach((entry) => {
    if (!rows[entry.key] || rows[entry.key].status !== 'released') return;
    functionsIn(entry.pack, new Set(), []).forEach((fn) => hashes.add(hashOf(String(fn))));
  });
  return { hashes, count: hashes.size, note: hashes.size + ' function texts frozen by released pack versions' };
}

/** dropFrozen(facts, hashes) → facts without the frozen functions, the names, catches and literals declared inside them; facts.frozen lists what was left out */
function dropFrozen(facts, hashes) {
  const frozen = facts.functions.filter((fn) => fn.sourceHash && hashes.has(fn.sourceHash));
  facts.frozen = frozen.map((fn) => ({ name: fn.name, line: fn.line, endLine: fn.endLine, len: fn.len }));
  if (!frozen.length) return facts;
  const inside = (line) => frozen.some((fn) => line >= fn.line && line <= fn.endLine);
  facts.functions = facts.functions.filter((fn) => !inside(fn.line));
  const pinned = new Set([].concat(...frozen.map((fn) => fn.pinnedNames || [])));
  const judged = facts.functions.filter((fn) => !fn.wrapper);
  const insideJudged = (line) => judged.some((fn) => line >= fn.line && line <= fn.endLine);
  /* a name declared outside every judged function (module level) that a frozen text uses is pinned by that text; a local of a judged function is never hidden by it */
  facts.declarations = facts.declarations.filter((declaration) => !inside(declaration.line) && !(pinned.has(declaration.name) && !insideJudged(declaration.line)));
  facts.emptyCatches = facts.emptyCatches.filter((entry) => !inside(entry.line));
  facts.literals = facts.literals.filter((entry) => !inside(entry.line));
  return facts;
}

module.exports = { mark, hashOf, loadFor, dropFrozen };
