'use strict';
/**
 * e2e/date-field-guard.cjs: EVERY DATE A PERSON ENTERS IS THE ONE SHARED DATE FIELD (the owner, 10 Dec 2026, ATHI-DECISIONS d012e298d: ui-field kind 'date', CMP055-I02, the calendar picker; never a plain text box
 * or a hand-built <input type="date">).
 * OWNS      the one rule below and the baseline e2e/date-field-baseline.json (the screens not converted yet; it only shrinks).
 *           rule  a line of a page or script that writes <input type="date"> without data-cbdate (the mark that app/ui-date-face.js turns into the shared date box in the shop's words with its picker) is a raw date box.
 *                 ui-field.js and ui-date-face.js draw the field itself and are skipped; strings and vendored folders are skipped.
 * CALLED BY CI (its own step, "Every date is the one date field"); by hand: node e2e/date-field-guard.cjs [--write] (--write rewrites the baseline, for a shrink only)
 * FLOW      scan public/**.js|html -> raw date lines per file -> a file over its baseline count fails; a baseline entry now clean fails too (remove it) -> exit 1.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
const fs = require('fs');
const path = require('path');
const WEB = path.join(__dirname, '..');
const BASELINE = path.join(__dirname, 'date-field-baseline.json');
const SKIP_DIR = /node_modules|vendor|locale|strings/;
const SKIP_FILE = /ui-field\.js$|ui-date-face\.js$|strings-/;
const RAW_DATE = /type=[\\"']*date[\\"' >]/;

/** every .js and .html file under a folder */
function files(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIR.test(entry.name)) files(full, out);
    } else if (/\.(js|html)$/.test(entry.name) && !SKIP_FILE.test(entry.name)) out.push(full);
  }
  return out;
}
/** the lines of a text that hold a raw date box: type="date" with no data-cbdate on the same line */
function rawLines(text) {
  return text.split(/\r?\n/).reduce((found, line, at) => (RAW_DATE.test(line) && !/data-cbdate/.test(line) ? found.concat(at + 1) : found), []);
}
/** { 'app/cap-x.js': n } for every file with raw date lines */
function scan() {
  const out = {};
  for (const file of files(path.join(WEB, 'public'), [])) {
    const lines = rawLines(fs.readFileSync(file, 'utf8'));
    if (lines.length) out[path.relative(path.join(WEB, 'public'), file).replace(/\\/g, '/')] = lines.length;
  }
  return out;
}
const now = scan();
if (process.argv.includes('--write')) {
  fs.writeFileSync(BASELINE, JSON.stringify(now, null, 1) + '\n');
  console.log('date-field-guard: baseline written, ' + Object.keys(now).length + ' files');
  process.exit(0);
}
const was = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
let bad = 0;
for (const file of Object.keys(now)) {
  if (now[file] > (was[file] || 0)) {
    bad++;
    console.log('  NEW   ' + file + ': ' + now[file] + ' raw type="date" (baseline ' + (was[file] || 0) + ') - use ui.field kind "date" or mark the box data-cbdate');
  }
}
for (const file of Object.keys(was)) {
  if (!now[file] || now[file] < was[file]) {
    bad++;
    console.log('  CLEAN ' + file + ': baseline ' + was[file] + ', now ' + (now[file] || 0) + ' - tighten the baseline (--write)');
  }
}
// the guard itself: a raw box is seen, a marked one and a comment-free field are not
const sample = ['<input type="date" id="a">', '<input type="date" data-cbdate id="b">', "'<input type=\"date\" class=\"inp\">'"];
if (rawLines(sample.join('\n')).join() !== '1,3') {
  bad++;
  console.log('  the guard no longer sees a raw date box');
}
console.log('date-field-guard: ' + Object.keys(now).length + ' files hold raw date boxes (baseline ' + Object.keys(was).length + ') - ' + (bad ? bad + ' problem(s)' : 'ok'));
process.exit(bad ? 1 : 0);
