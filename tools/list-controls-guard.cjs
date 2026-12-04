#!/usr/bin/env node
'use strict';
/* tools/list-controls-guard.cjs — a list screen keeps no select-all, sort or search of its own (REQ-1133 section 14, 4 Dec 2026)
 * ID        LIB010
 * OWNER     cb-speed
 * OWNS      the check that no screen script hand-rolls the list controls the ONE pager owns: select all / unselect all / tick all, a sort of the rows it holds by a column key, a search over the rows it holds
 * CALLED BY `npm run check:listcontrols` (node tools/list-controls-guard.cjs --check, inside `npm run check`) · tests/list-controls-guard.test.cjs (the fixtures)
 * FLOW      public/app/*.js and public/*.html ──▶ code with comments cut ──▶ the named hand-rolled control functions (selectAll, toggleAll, tickAll, unselectAll, sortRows, sortBy… , searchRows, filterRows…) ──▶ files not on the baseline fail; the baseline only shrinks
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * RISK      plain
 *
 *   node tools/list-controls-guard.cjs --check     the ratchet: a screen not on tools/list-controls-guard.baseline.json fails, a baseline row that no longer matches must be removed
 *   node tools/list-controls-guard.cjs --write     lowers the baseline to today's matches (never raises it)
 *   node tools/list-controls-guard.cjs             the offenders, by control
 * CBPageMore (page-more.js) and the pager's own files are the one implementation and are never offenders. A finding is a NAME of a control function or handler (a screen that calls CBPageMore.selectAllMatching is fine).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASELINE = path.join(__dirname, 'list-controls-guard.baseline.json');
/** the pager's own files: the one implementation */
const OWNERS = new Set(['public/app/page-more.js', 'public/app/page-more-nav.js', 'public/app/page-more-ui.js']);
/** a control declared by a screen: function selectAll(…) · selectAll = · selectAll: function · onclick="selectAll(" */
const CONTROLS = {
  'select-all': /(?<![.\w$])(?:function\s+)?(selectAll|selectAllRows|toggleAll|toggleAllRows|tickAll|checkAll|unselectAll|unselectAllRows|clearSelection|deselectAll)\s*(?:=|:|\()/,
  sort: /(?<![.\w$])(?:function\s+)?(sortRows|sortList|sortTable|sortByColumn|sortBy[A-Z]\w*|onSort|setSort|sortClick)\s*(?:=|:|\()/,
  search: /(?<![.\w$])(?:function\s+)?(searchRows|searchList|searchTable|filterRows|filterList|filterBySearch|onSearch|doSearchRows)\s*(?:=|:|\()/
};

const blank = (match) => match.replace(/[^\n]/g, ' ');
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/<!--[\s\S]*?-->/g, blank).replace(/(^|[^:'"`\\])(\/\/[^\n]*)/g, (match, lead, comment) => lead + blank(comment));

const filesOf = () => [].concat(
  fs.readdirSync(path.join(ROOT, 'public', 'app')).filter((name) => name.endsWith('.js')).map((name) => 'public/app/' + name),
  fs.readdirSync(path.join(ROOT, 'public')).filter((name) => name.endsWith('.html')).map((name) => 'public/' + name)
).filter((file) => !OWNERS.has(file));

/** { file: [control kinds] } for every screen that declares a control of its own */
function offenders(root) {
  const base = root || ROOT, found = {};
  for (const file of filesOf()) {
    const text = withoutComments(fs.readFileSync(path.join(base, file), 'utf8'));
    const kinds = Object.keys(CONTROLS).filter((kind) => CONTROLS[kind].test(text));
    if (kinds.length) found[file] = kinds;
  }
  return found;
}

/** the ratchet: findings not on the baseline (new offenders) and baseline rows that no longer match (to remove) */
function check(found, baseline) {
  const added = [], gone = [];
  for (const file of Object.keys(found)) for (const kind of found[file]) if (!(baseline[file] || []).includes(kind)) added.push(file + ' · ' + kind);
  for (const file of Object.keys(baseline)) for (const kind of baseline[file]) if (!(found[file] || []).includes(kind)) gone.push(file + ' · ' + kind);
  return { added, gone };
}

/** the baseline file as it stands (none yet = {}) */
const readBaseline = () => (fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : {});

/** --write: the baseline lowered to today's matches (a control not already on it is only added with --init, the first write) */
function writeBaseline(found, baseline) {
  const first = process.argv.includes('--init'), lowered = {};
  for (const file of Object.keys(found)) {
    const kept = found[file].filter((kind) => first || (baseline[file] || []).includes(kind));
    if (kept.length) lowered[file] = kept;
  }
  fs.writeFileSync(BASELINE, JSON.stringify(lowered, null, 1) + '\n');
  console.log('wrote ' + path.relative(ROOT, BASELINE) + ': ' + Object.keys(lowered).length + ' screens');
}

/** the ratchet's verdict printed: every new offender and every stale row is a failing line */
function report(found, baseline) {
  const verdict = check(found, baseline);
  for (const line of verdict.added) console.log('FAIL ' + line + ': use CBPageMore (select all matching, sort, search) instead of a control of its own');
  for (const line of verdict.gone) console.log('FAIL ' + line + ': no longer matches, remove it from tools/list-controls-guard.baseline.json (--write)');
  if (verdict.added.length || verdict.gone.length) process.exitCode = 1;
}

/** the command line: --write lowers the baseline, --check is the ratchet, no flag lists the offenders */
function main() {
  const found = offenders(), baseline = readBaseline();
  if (process.argv.includes('--write')) return writeBaseline(found, baseline);
  const total = Object.values(found).reduce((sum, kinds) => sum + kinds.length, 0);
  console.log('list controls: ' + Object.keys(found).length + ' screens keep their own select-all, sort or search (' + total + ' controls); baseline ' + Object.keys(baseline).length + ' screens');
  if (process.argv.includes('--check')) return report(found, baseline);
  for (const file of Object.keys(found)) console.log('  ' + file + ' · ' + found[file].join(', '));
  return null;
}

if (require.main === module) main();
module.exports = { offenders, check, CONTROLS, OWNERS, withoutComments };
