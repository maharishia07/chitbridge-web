/**
 * tools/engine-sri.cjs — the engine files a page loads are the files the page was built with (engine-integrity-1223).
 *
 * OWNS      public/engine/integrity.json (the ONE flag `sri` + the lock stamp) · the integrity="sha384-…" and data-engine="name@version" attributes on every
 *           <script src="/engine/NAME.js"> tag of public/*.html (the vendored till pages are never touched) · the lock stamp inside public/cb-sw.js
 * CALLED BY tests/engine-sri.test.cjs (CI) · a person after an engine adoption: node tools/engine-sri.cjs --write
 * FLOW      flag off: no tag carries either attribute and cb-sw.js carries no stamp · flag on: every tag carries both, from the bytes on disk (CRLF read as LF)
 *           and the version in public/engine/versions.json (the one source: 5 files have no ADOPTED header) · --check says what is wrong, --write repairs it
 * CARD      28-platform-and-operations/engine-integrity
 * OWNER     cb-platform
 * RISK      plain
 * ⚠️ What this proves: the bytes a browser runs are the bytes this build named. It does not stop a person who can change both the page and the file.
 * Run --write LAST after any engine adoption: a hand-edited engine with a stale hash is refused by the browser.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TAG = /<script\b[^>]*\bsrc="\/?engine\/([\w-]+)\.js"[^>]*>/g;
const OWN_TAG = /<script src="\/app\/engine-integrity\.js"[^>]*><\/script>/g;
const VENDORED = ['till.html', 'promo.html']; /* generated from the api's till master (tools/vendor-pin.cjs): never edited here */

/** the sha384 SRI value of a file's bytes, CRLF read as LF */
function sriOf(file) {
  const text = fs.readFileSync(file).toString('latin1').replace(/\r\n/g, '\n');
  return 'sha384-' + crypto.createHash('sha384').update(Buffer.from(text, 'latin1')).digest('base64');
}
/** the stamp of the lock's pins: a new adoption changes it */
function lockStamp(root) {
  const pins = JSON.parse(fs.readFileSync(path.join(root, 'engines.lock.json'), 'utf8')).pins;
  return crypto.createHash('sha256').update(JSON.stringify(pins)).digest('hex').slice(0, 12);
}
function flagOf(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'public/engine/integrity.json'), 'utf8'));
}
/** the tag as it must read: its two attributes added (flag on) or removed (flag off) */
function tagWant(tag, name, on, root, versions, problems, page) {
  const bare = tag.replace(/\s+(integrity|data-engine)="[^"]*"/g, '');
  if (!on) return bare;
  const version = versions[name];
  const file = path.join(root, 'public/engine', name + '.js');
  if (!version) { problems.push(page + ': ' + name + ' is not in public/engine/versions.json'); return tag; }
  if (!fs.existsSync(file)) { problems.push(page + ': public/engine/' + name + '.js does not exist'); return tag; }
  return bare.replace(/(\bsrc="[^"]*")/, '$1 data-engine="' + name + '@' + version + '" integrity="' + sriOf(file) + '"');
}
/** the page's text as it must read, and what is wrong with the one it has */
function pageWant(text, name, root, on, versions, problems) {
  const own = '<script src="/app/engine-integrity.js"' + (on ? ' data-engine-lock="' + lockStamp(root) + '"' : '') + '></script>';
  return text.replace(OWN_TAG, own).replace(TAG, (tag, engine) => tagWant(tag, engine, on, root, versions, problems, name));
}
function swWant(text, on, stamp) {
  return text.replace(/const CB_ENGINE_LOCK = '[^']*';/, "const CB_ENGINE_LOCK = '" + (on ? stamp : '') + "';");
}
function pagesOf(root) {
  return fs.readdirSync(path.join(root, 'public')).filter((f) => f.endsWith('.html') && !VENDORED.includes(f));
}

/** run over a repo root; write=true repairs, otherwise only reports. Returns the list of problems. */
function audit(root, write) {
  const flag = flagOf(root);
  const on = flag.sri === true;
  const stamp = lockStamp(root);
  const versions = JSON.parse(fs.readFileSync(path.join(root, 'public/engine/versions.json'), 'utf8')).engines;
  const problems = [];
  if (on && flag.lock !== stamp) { /* off: an adoption does not need this tool run */
    problems.push('public/engine/integrity.json lock is ' + flag.lock + ', engines.lock.json says ' + stamp);
    if (write) fs.writeFileSync(path.join(root, 'public/engine/integrity.json'), JSON.stringify({ sri: on, lock: stamp }, null, 2) + '\n');
  }
  pagesOf(root).forEach((name) => {
    const file = path.join(root, 'public', name);
    const text = fs.readFileSync(file, 'utf8');
    const want = pageWant(text, name, root, on, versions, problems);
    if (want !== text) {
      problems.push(name + ': engine tags ' + (on ? 'lack or hold a stale integrity/data-engine' : 'carry integrity/data-engine while the flag is off'));
      if (write) fs.writeFileSync(file, want);
    }
  });
  const workerFile = path.join(root, 'public/cb-sw.js');
  const swText = fs.readFileSync(workerFile, 'utf8');
  if (swWant(swText, on, stamp) !== swText) {
    problems.push('cb-sw.js: CB_ENGINE_LOCK is not ' + (on ? stamp : 'empty'));
    if (write) fs.writeFileSync(workerFile, swWant(swText, on, stamp));
  }
  return problems;
}

module.exports = { audit, sriOf, lockStamp, TAG, VENDORED };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const write = process.argv.includes('--write');
  const problems = audit(root, write);
  if (write) console.log('engine-sri: written (' + problems.length + ' repaired)');
  else if (problems.length) { console.error('engine-sri: ' + problems.join('\n  ')); process.exit(1); }
  else console.log('engine-sri: ok (flag ' + (flagOf(root).sri ? 'on' : 'off') + ')');
}
