/* tools/readability/frozen.cjs — FUNCTIONS OF A RELEASED PACK VERSION ARE LEFT OUT OF THE READABILITY SCORE (2026-12-04).
 *
 * OWNER     cb-maintainability
 * OWNS      (also keeps(file, name): the short names a file keeps by decision) · which function texts are frozen: every function of an engines pack version whose packs/register.json status is "released", read through the engines
 *           repo's own tools/pack-register.cjs (never a copy of the register), and the drop of those functions (and what is declared inside them) from a file's facts.
 * CALLED BY tools/readability/measure.cjs (apply), tools/readability/guard.cjs and tools/readability.cjs (loadFor · setHashes: repo engines only).
 * FLOW      engines root ──▶ pack-register versions() + read() ──▶ released packs ──▶ every function's source text ──▶ sha256 set ──▶ measure marks a function whose own
 *           source hashes into the set (apply) ──▶ apply removes it and everything inside its lines ──▶ the score, the touch rule and the report never see it.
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

/** the hashes in force for this run (set by setHashes; null = nothing is exempt) */
let inForce = null;
/** setHashes(hashes) → from now on apply() drops the functions whose own source text hashes into the set */
function setHashes(hashes) {
  inForce = hashes || null;
}

/** every function node of a parsed file, with its source slice, first line and last line */
function functionNodes(node, text, found) {
  if (!node || typeof node.type !== 'string') return found;
  if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)) found.push({ source: text.slice(node.start, node.end), line: node.loc.start.line, endLine: node.loc.end.line });
  Object.keys(node).forEach((key) => {
    const child = node[key];
    (Array.isArray(child) ? child : [child]).forEach((item) => item && typeof item === 'object' && functionNodes(item, text, found));
  });
  return found;
}

/** apply(facts, text, parse) → facts without the frozen functions and what is declared inside them; facts.frozen lists what was left out (parse = measure.parse) */
function apply(facts, text, parse) {
  facts.frozen = [];
  if (!inForce) return facts;
  const nodes = functionNodes(parse(text, []), text, []).filter((node) => inForce.has(hashOf(node.source)));
  if (!nodes.length) return facts;
  const inside = (line) => nodes.some((node) => line >= node.line && line <= node.endLine);
  const pinned = new Set([].concat(...nodes.map((node) => node.source.match(/[A-Za-z_$][\w$]*/g) || [])));
  facts.frozen = facts.functions.filter((fn) => nodes.some((node) => node.line === fn.line && node.endLine === fn.endLine)).map((fn) => ({ name: fn.name, line: fn.line, endLine: fn.endLine, len: fn.len }));
  facts.functions = facts.functions.filter((fn) => !inside(fn.line));
  const judged = facts.functions.filter((fn) => !fn.wrapper);
  const insideJudged = (line) => judged.some((fn) => line >= fn.line && line <= fn.endLine);
  /* a name declared outside every judged function (module level) that a frozen text uses is pinned by it; a local of a judged function is never hidden by it */
  facts.declarations = facts.declarations.filter((declaration) => !inside(declaration.line) && !(pinned.has(declaration.name) && !insideJudged(declaration.line)));
  facts.emptyCatches = facts.emptyCatches.filter((entry) => !inside(entry.line));
  facts.literals = facts.literals.filter((entry) => !inside(entry.line));
  return facts;
}

/** short names a file keeps by decision: not counted as cryptic in that file, judged as usual anywhere else */
const KEPT_NAMES = {
  /* Athi's yes of 30 Dec 2026, until 31 Jan 2027 (RG-KEEP-BK): the books page's state, read as BK in 958 places in 69 files */
  'public/app/cap-books.js': ['BK']
};
/** whether this file keeps this name */
const keeps = (relPath, name) => (KEPT_NAMES[String(relPath).replace(/\\/g, '/')] || []).includes(name);

module.exports = { hashOf, loadFor, setHashes, apply, keeps };
