/**
 * STORE-READ ratchet (20 Dec 2026). A saved choice is read through the ONE helper cbStoreRead (public/app/device-id.js), which gives back
 * a default on a blocked store or bad JSON and records the refusal. This counts the DIRECT reads that remain per file
 * (X.getItem(...) on localStorage/sessionStorage, and JSON.parse(...getItem...)) against tests/storage-read.baseline.json:
 * a file may only go DOWN, and a new file may not start with one. Lowered a count? run this file with --write to tighten the baseline.
 * MUTATION: the self-checks below prove the counter sees a direct read and sees none in a cbStoreRead call.
 * Run: node tests/storage-read-ratchet.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), BASE = path.join(__dirname, 'storage-read.baseline.json');
const GET = /\b(?:localStorage|sessionStorage)\s*\.\s*getItem\s*\(/g;
const PARSE = /JSON\s*\.\s*parse\s*\([^)\n]*getItem/g;

/** how many direct reads one source holds: getItem calls + JSON.parse of a getItem */
function directReads(source) {
  return (source.match(GET) || []).length + (source.match(PARSE) || []).length;
}
/** every page and script under public/, the vendored libraries left out */
function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) { if (name !== 'vendor') walk(full, out); continue; }
    if (/\.(js|html)$/.test(name) && !/\.min\./.test(name)) out.push(full);
  }
  return out;
}
/** direct reads per file, the helper's own file left out */
function count() {
  const found = {};
  for (const file of walk(path.join(ROOT, 'public'), [])) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    if (rel === 'public/app/device-id.js') continue;
    const reads = directReads(fs.readFileSync(file, 'utf8'));
    if (reads) found[rel] = reads;
  }
  return found;
}

/* MUTATION self-checks: the counter must see a direct read, and must see none in the helper call */
assert.strictEqual(directReads("var v = JSON.parse(localStorage.getItem('k'));"), 2, 'a direct getItem + parse is counted');
assert.strictEqual(directReads("var v = root.sessionStorage.getItem('k');"), 1, 'a sessionStorage read is counted');
assert.strictEqual(directReads("var v = cbStoreRead('k', null, { json: true });"), 0, 'the helper call is not a direct read');

const found = count();
const total = Object.values(found).reduce((sum, reads) => sum + reads, 0);
if (process.argv.includes('--write')) {
  fs.writeFileSync(BASE, JSON.stringify(found, null, 1) + '\n');
  console.log('baseline written: ' + total);
  process.exit(0);
}
const base = JSON.parse(fs.readFileSync(BASE, 'utf8'));
const worse = [], better = [];
for (const file of new Set([...Object.keys(found), ...Object.keys(base)])) {
  const now = found[file] || 0, was = base[file] || 0;
  if (now > was) worse.push(file + ' ' + was + ' -> ' + now);
  if (now < was) better.push(file + ' ' + was + ' -> ' + now);
}
assert.deepStrictEqual(worse, [], 'a new direct storage read: use cbStoreRead (public/app/device-id.js)\n  ' + worse.join('\n  '));
assert.deepStrictEqual(better, [], 'fewer direct reads than the baseline: run this file with --write\n  ' + better.join('\n  '));
console.log('storage-read ratchet OK: ' + total + ' direct reads in ' + Object.keys(found).length + ' files');
