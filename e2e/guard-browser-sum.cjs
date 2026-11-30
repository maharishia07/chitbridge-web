#!/usr/bin/env node
// @guard
// @type: static
/**
 * e2e/guard-browser-sum.cjs — THE BROWSER NEVER SUMS OR JUDGES A MONEY FIGURE THE SERVER ANSWERS (pattern class 7, FINDINGS-MAP 30 Nov 2026).
 *
 * Found on the lifecycle walk: a screen adds the row figures it was given (balance_minor, owed_minor, amount_minor ...) and shows the result, or says "balanced" /
 * "difference" from them. The rows are one page of a paginated answer, a filtered view or a stale copy, so the browser's total drifts from the server's (the books, the
 * trial balance, the group total). The server answers the figure (summary / totals / a verdict field); the screen reads it. One calculation, one place.
 *
 * Two shapes fail here, in EVERY public/app/*.js (a glob, never a hand list; vendored and *.min.js files are not ours):
 *   1. SUM     a row money key (any `*_minor`) added into a running figure: `+=` / `-=` on it, `acc + Number(row.x_minor)`, `acc + row.x_minor`, or a reduce/forEach/for body doing so.
 *   2. VERDICT a browser "balanced" / "difference" / "agree" decision from a computed total (`total === closing`, `balanced: a !== b`) with a `_minor` read in the 3 lines above.
 * A line that is right on purpose (a display-only subtotal of what is on this very screen, a draft the server has not seen) says `sum-ok: <why>` on the same line.
 *
 * RATCHET  e2e/guard-browser-sum.baseline.json (dated 30 Nov 2026): today's hits keyed on `file :: the line's own text` (not its number, so an edit above does not move it),
 *          with a count. A key may only FALL; a new key, or a higher count, fails. --write lowers the baseline, never raises it (a PR cannot hide growth).
 *          Each baseline site belongs to its area (Finance, Books, CRM): PM/area-queue/<area>.md carries the line to fix it; fixing it then lowers the baseline.
 *
 *   node e2e/guard-browser-sum.cjs                check against the baseline (exit 1 on a new hit)
 *   node e2e/guard-browser-sum.cjs --list         every hit file:line grouped by figure (the sibling sweep)
 *   node e2e/guard-browser-sum.cjs --write        lower the baseline after a site was fixed (--init writes the first one)
 *   node e2e/guard-browser-sum.cjs --self-test    red first: a planted new sum fails, an allow-listed one passes, a baselined one passes
 * CALLED BY npm run check (package.json) and CI. OWNER cb-platform. CARD qa/guards.
 */
'use strict';
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'public', 'app');
const BASE = path.join(__dirname, 'guard-browser-sum.baseline.json');
const DATED = '2026-11-30';

const KEY = /([A-Za-z_$][\w$]*_minor)\b/;
const ROWREF = /[\w$]+(?:\.[\w$]+|\[[^\]]+\])*\.[\w$]*_minor\b/.source;
const SUMS = [
  new RegExp(/[+-]=\s*(?:Number\(\s*)?/.source + '(?:' + ROWREF + ')'),
  new RegExp(/\b(?!(?:return|typeof|case|else|in|of)\b)[A-Za-z_$][\w$]*\s*\+\s*(?:Number\(\s*)?/.source + '(?:' + ROWREF + ')'),
  /\.reduce\([^\n]*_minor/,
  /\b(?:difference|diff|gap|delta)\w*\s*=(?!=)[^;\n]*_minor\s*-\s*[\w$.]*_minor/i,
];
const VERDICT = [
  /(?<![\w$.])(?:total|sum|diff|difference|net)\w*\s*[!=]==?\s*(?!(?:null|undefined|true|false)\b)[A-Za-z_$][\w$.]*/,
  /[A-Za-z_$][\w$.]*\s*[!=]==?\s*(?<![\w$.])(?:total|sum)\w*\b/,
  /\b(?:balanced|agree|isBalanced|inBalance)\w*\s*[:=](?!=)[^;\n?{]*[!=]==?/i,
];
/** `var b = Number(item.balance_minor ...)` then `get += b` a few lines on: a sum through a local */
const HELD = new RegExp(/(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:Number\(\s*)?/.source + '(?:' + ROWREF + ')');
const isComment = (line) => /^\s*(\/\/|\*|\/\*)/.test(line);

/** every hit of one file's text: { line, text, shape, figure } */
function scan(text) {
  const lines = text.split('\n'), hits = [];
  lines.forEach((line, i) => {
    if (isComment(line) || /sum-ok/.test(line)) return;
    const own = line.match(KEY), held = line.match(HELD);
    if (held) {
      const acc = new RegExp(/[+-]=\s*/.source + held[1].replace(/\$/g, '\\$') + /\b/.source);
      for (let k = i + 1; k <= Math.min(lines.length - 1, i + 4); k++) {
        if (acc.test(lines[k]) && !/sum-ok/.test(lines[k])) { hits.push({ line: k + 1, text: lines[k].trim(), shape: 'sum', figure: own[1] }); break; }
      }
    }
    if (own && SUMS.some((re) => re.test(line))) { hits.push({ line: i + 1, text: line.trim(), shape: 'sum', figure: own[1] }); return; }
    if (VERDICT.some((re) => re.test(line))) {
      for (let k = Math.max(0, i - 3); k <= i; k++) {
        const near = lines[k].match(KEY);
        if (near && !isComment(lines[k])) { hits.push({ line: i + 1, text: line.trim(), shape: 'verdict', figure: near[1] }); return; }
      }
    }
  });
  return hits;
}
/** the files: a glob over public/app/*.js (never a list); vendored and minified copies are not ours */
function appFiles() { return fs.readdirSync(APP).filter((f) => /\.js$/.test(f) && !/\.min\.js$/.test(f)); }
function scanAll() {
  const all = [];
  appFiles().forEach((f) => scan(fs.readFileSync(path.join(APP, f), 'utf8')).forEach((h) => all.push(Object.assign({ file: 'public/app/' + f }, h))));
  return all;
}
const keyOf = (h) => h.file + ' :: ' + h.text.slice(0, 160);
function count(hits) { const m = Object.create(null); hits.forEach((h) => { m[keyOf(h)] = (m[keyOf(h)] || 0) + 1; }); return m; }
/** compare hits to the baseline map: the fresh keys, the raised counts, the keys now gone */
function compare(hits, known) {
  const now = count(hits), fresh = [], gone = [];
  Object.keys(now).forEach((k) => { if (!(k in known)) fresh.push(k + '  (new)'); else if (now[k] > known[k]) fresh.push(k + '  (count ' + known[k] + ' -> ' + now[k] + ')'); });
  Object.keys(known).forEach((k) => { if (!(k in now) || now[k] < known[k]) gone.push(k); });
  return { fresh, gone, now };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) {
    const bad = [];
    const planted = scan("var t = rows.reduce(function (a, r) { return a + Number(r.balance_minor || 0); }, 0);\nvar own = 0;\nrows.forEach(function (r) { own += r.owed_minor; });\n" +
      "var ok = 0;\nrows.forEach(function (r) { ok += r.amount_minor; }); /* sum-ok: what this screen lists */\nvar n = x.fee_minor; // a read, not a sum");
    if (planted.length !== 2) bad.push('planted sums caught ' + planted.length + ', wanted 2');
    const verdict = scan("var v = r.balance_minor;\nvar check = total === closing ? { agree: true } : { agree: false };");
    if (verdict.length !== 1 || verdict[0].shape !== 'verdict') bad.push('planted verdict not caught');
    const held = scan("rows.forEach(function (item) {\n  var b = Number(item.balance_minor || 0);\n  if (b > 0) get += b;\n});");
    if (held.length !== 1) bad.push('a sum through a local was caught ' + held.length + ' time(s), wanted 1');
    const fixture ='a.js :: ' + planted[0].text.slice(0, 160);
    const asFile = (h) => Object.assign({ file: 'a.js' }, h);
    if (compare(planted.map(asFile), {}).fresh.length !== 2) bad.push('a new site against an empty baseline must be red');
    const known = {}; planted.forEach((h) => { known[keyOf(asFile(h))] = 1; });
    if (compare(planted.map(asFile), known).fresh.length !== 0) bad.push('a baselined site must stay green');
    if (compare(planted.map(asFile).concat([asFile(planted[0])]), known).fresh.length !== 1) bad.push('a second copy of a baselined site must be red (count rose)');
    if (fixture.indexOf('a.js') !== 0) bad.push('key shape');
    if (bad.length) { console.log('guard-browser-sum self-test FAILED: ' + bad.join('; ')); process.exit(1); }
    console.log('guard-browser-sum self-test: planted sums + verdict caught (red), sum-ok line passed, baselined site green, a copy of it red');
    process.exit(0);
  }
  const hits = scanAll();
  if (argv.includes('--list')) {
    const by = {};
    hits.forEach((h) => { (by[h.figure] = by[h.figure] || []).push(h); });
    Object.keys(by).sort().forEach((fig) => { console.log(fig + '  (' + by[fig].length + ')'); by[fig].forEach((h) => console.log('  ' + h.file + ':' + h.line + '  [' + h.shape + ']  ' + h.text.slice(0, 110))); });
    console.log('total ' + hits.length + ' hit(s) in ' + appFiles().length + ' files');
    process.exit(0);
  }
  if (argv.includes('--init') || argv.includes('--write')) {
    let known = {};
    try { known = JSON.parse(fs.readFileSync(BASE, 'utf8')).hits; } catch (e) { if (!argv.includes('--init')) throw e; }
    const now = count(hits), next = {};
    Object.keys(now).forEach((k) => { if (argv.includes('--init') || (k in known && now[k] <= known[k])) next[k] = now[k]; });
    const raised = Object.keys(now).filter((k) => !(k in next));
    if (raised.length) { console.log('refused: ' + raised.length + ' new or raised site(s) — fix them, a baseline never grows:\n  ' + raised.join('\n  ')); process.exit(1); }
    fs.writeFileSync(BASE, JSON.stringify({ _: 'browser sums / verdicts of server-answered money figures, keyed on file :: line text. Dated ' + DATED + '. May only SHRINK (e2e/guard-browser-sum.cjs). Each site belongs to its area queue (PM/area-queue).', dated: DATED, hits: next }, null, 1) + '\n');
    console.log('baseline written: ' + Object.keys(next).length + ' key(s)');
    process.exit(0);
  }
  const known = JSON.parse(fs.readFileSync(BASE, 'utf8')).hits;
  const res = compare(hits, known);
  console.log('guard-browser-sum: ' + hits.length + ' hit(s) in ' + appFiles().length + ' public/app files (baseline ' + Object.keys(known).length + ' key(s), ' + DATED + ') · new ' + res.fresh.length);
  res.fresh.forEach((k) => console.log('  NEW  ' + k + '\n       the server answers this figure: read it (summary / totals / a verdict field), or say `sum-ok: why` on the line'));
  if (res.gone.length) console.log('  ' + res.gone.length + ' baseline site(s) fixed — run --write to lower the baseline');
  process.exit(res.fresh.length ? 1 : 0);
}
module.exports = { scan, compare, count, keyOf };
