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
 * Three shapes fail here, in EVERY public/app/*.js, public/*.js, public/lab/*.js AND the inline <script> blocks of every public html page, all folders (globs, never a hand list; vendored, engine and *.min.js files are not ours):
 *   1. SUM     a row money key (any `*_minor`) added into a running figure: `+=` / `-=` on it, `acc + Number(row.x_minor)`, `acc + row.x_minor`, or a reduce/forEach/for body doing so.
 *   2. VERDICT a browser "balanced" / "difference" / "agree" decision from a computed total (`total === closing`, `balanced: a !== b`) with a `_minor` read in the 3 lines above.
 *   3. COMPARE a browser decision from comparing money: `>`, `<`, `>=`, `<=`, `===`, `!==` with a `_minor` key on either side, or the books' vocabulary (owed, outstanding, overdue, balance,
 *              receivable, payable, remaining, unallocated, shortfall) against another figure, used to pick what to show or block (web #939 `of_minor > owed_minor`, UB-7). A presence check
 *              (`!= null`, `=== undefined`, `=== ''`) is not a comparison of money and passes. The server returns the flag; the screen reads it. Comparing to a literal 0 is a sign decision and IS a hit.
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
const OP = /(?<![=<>!-])(?:>=|<=|===|!==|>(?![>=])|<(?![<=]))/.source;
const NIL = /(?!\s*(?:null\b|undefined\b|void\s+0|typeof\b|''|""|'(?:number|string|object|boolean|function)'))/.source;
const MONEYREF = /[\w$.]*_minor\b/.source;
const VOCAB = /(?<![\w$.])(?:owed|outstanding|overdue|balance|receivable|payable|remaining|unallocated|shortfall)\w*/i.source;
const LEFT = /[\w$.\])]\s*/.source;
const COMPARE = [
  new RegExp(/_minor\b[)\s]*/.source + OP + /\s*/.source + NIL + /[\w$(.'"-]/.source),
  new RegExp(LEFT + OP + /\s*(?:Number\(\s*)?/.source + MONEYREF),
  new RegExp(VOCAB + /[)\s]*/.source + OP + /\s*/.source + NIL + /[\w$(.-]/.source, 'i'),
  new RegExp(LEFT + OP + /\s*(?:Number\(\s*)?/.source + VOCAB, 'i'),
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
    if (COMPARE.some((re) => re.test(line))) {
      const fig = line.match(KEY) || line.match(new RegExp(VOCAB, 'i'));
      hits.push({ line: i + 1, text: line.trim(), shape: 'compare', figure: fig[1] || fig[0] });
    }
  });
  return hits;
}
/** the files, all globs (never a hand list): public/app/*.js, the page-level public/*.js and public/lab/*.js, and the INLINE <script> blocks of every served public html page
 *  (accounts.html and the rest; found 30 Nov when a reduce over owed_minor put back into accounts.html left the guard green). public/vendor and public/engine (vendored from
 *  the engines repo, which owns the calculation) and *.min.js are not ours. */
const PUB = path.join(__dirname, '..', 'public');
function walk(dir, re, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (!/^(vendor|engine|app)$/.test(d.name) || dir !== PUB) walk(p, re, out); }
    else if (re.test(d.name) && !/\.min\.js$/.test(d.name)) out.push(p);
  });
  return out;
}
/** the JS of a page, every non-JS line blanked so a hit keeps its real line number: only <script> blocks with no src and a JS (or no) type */
function inlineScripts(html) {
  const lines = html.split(/\r?\n/), out = lines.map(() => ''); let inScript = false;
  lines.forEach((line, i) => {
    let rest = line;
    while (rest.length) {
      if (!inScript) {
        const m = /<script(?=[\s>])([^>]*)>/i.exec(rest);
        if (!m) break;
        const A = ' ' + m[1], js = !/\ssrc\s*=/i.test(A) && (!/\stype\s*=/i.test(A) || /\stype\s*=\s*["']?(?:text\/javascript|module|application\/javascript)/i.test(A));
        rest = rest.slice(m.index + m[0].length); inScript = js ? true : 'skip';
      } else {
        const e = rest.search(/<\/script>/i), body = e < 0 ? rest : rest.slice(0, e);
        if (inScript === true) out[i] += body;
        if (e < 0) break;
        rest = rest.slice(e + 9); inScript = false;
      }
    }
  });
  return out.join(String.fromCharCode(10));
}
function appFiles() {
  const rel = (p) => path.relative(path.join(__dirname, '..'), p).split(path.sep).join('/');
  const js = walk(PUB, /\.js$/, []).filter((p) => /^public\/(app\/[^/]+|[^/]+|lab\/.+)\.js$/.test(rel(p)));
  const app = fs.readdirSync(APP).filter((f) => /\.js$/.test(f) && !/\.min\.js$/.test(f)).map((f) => path.join(APP, f));
  const html = walk(PUB, /\.html$/, []);
  return Array.from(new Set(app.concat(js, html))).map(rel).sort();
}
function scanAll() {
  const all = [], root = path.join(__dirname, '..');
  appFiles().forEach((f) => {
    const raw = fs.readFileSync(path.join(root, f), 'utf8');
    scan(/\.html$/.test(f) ? inlineScripts(raw) : raw).forEach((h) => all.push(Object.assign({ file: f }, h)));
  });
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
    /* suspense-carried (1 Dec 2026): the shape bank-tb-line.js once had (web #884 broughtForward) is a hit; the api's caveat.brought_forward is read, never added */
    if (scan("months[ym] += item.side === 'dr' ? -item.amount_minor : item.amount_minor;").length !== 1) bad.push('the old broughtForward sum shape was not caught');
    const verdict = scan("var v = r.balance_minor;\nvar check = total === closing ? { agree: true } : { agree: false };");
    if (verdict.length !== 1 || verdict[0].shape !== 'verdict') bad.push('planted verdict not caught');
    const cmp = scan("if (r.of_minor > r.owed_minor) { warn(); }\nvar a = row.balance_minor != null;\nvar b = x.fee_minor === undefined;\nvar c = typeof y.open_minor !== 'number';\nvar d = owed < paid;\nvar e = row.owed_minor >= 0; /* sum-ok: a draft */\nvar f = row.total_minor === '';\nvar g = (a, b) => a;\nvar h = items.length > 3;");
    if (cmp.length !== 2 || cmp.some((h) => h.shape !== 'compare')) bad.push('planted comparisons caught ' + cmp.length + ' (' + cmp.map((h) => h.text).join(' | ') + '), wanted 2 (of_minor > owed_minor, owed < paid)');
    /* a presence check exempts its own token only, never the line: lcunpaid 30 Nov, web #939 `b.of_minor != null && b.of_minor > b.owed_minor` */
    ['x != null && a_minor > b_minor', 'of: b.of_minor != null && b.of_minor > b.owed_minor ? 1 : null', 'if (r.owed_minor !== undefined && Number(r.paid_minor) >= Number(r.owed_minor)) {}', 'ok = y != null && owed < paid'].forEach((t) => { if (scan(t).length !== 1) bad.push('a comparison next to a presence check was missed: ' + t); });
    if (scan('var ok = Number(r.total_dr_minor) === Number(r.total_cr_minor);').length !== 1) bad.push('a money === money verdict was not caught');
    const held = scan("rows.forEach(function (item) {\n  var b = Number(item.balance_minor || 0);\n  if (b > 0) get += b;\n});");
    if (held.length !== 1) bad.push('a sum through a local was caught ' + held.length + ' time(s), wanted 1');
    const fixture ='a.js :: ' + planted[0].text.slice(0, 160);
    const asFile = (h) => Object.assign({ file: 'a.js' }, h);
    if (compare(planted.map(asFile), {}).fresh.length !== 2) bad.push('a new site against an empty baseline must be red');
    const known = {}; planted.forEach((h) => { known[keyOf(asFile(h))] = 1; });
    if (compare(planted.map(asFile), known).fresh.length !== 0) bad.push('a baselined site must stay green');
    if (compare(planted.map(asFile).concat([asFile(planted[0])]), known).fresh.length !== 1) bad.push('a second copy of a baselined site must be red (count rose)');
    /* inline scripts of a page: a reduce over owed_minor put back into a COPY of accounts.html must be red, the untouched copy green, a src / json script ignored */
    const pageText = fs.readFileSync(path.join(__dirname, '..', 'public', 'accounts.html'), 'utf8');
    const asPage = (h) => Object.assign({ file: 'public/accounts.html' }, h);
    const pageKnown = count(scan(inlineScripts(pageText)).map(asPage));
    const injected = pageText.replace(/<script>/i, '<script>\nvar owedTotal = (rows || []).reduce(function (a, r) { return a + Number(r.owed_minor || 0); }, 0);');
    if (injected === pageText) bad.push('accounts.html has no plain <script> to inject into');
    const redPage = compare(scan(inlineScripts(injected)).map(asPage), pageKnown).fresh;
    if (redPage.length !== 1) bad.push('a reduce over owed_minor injected into a copy of accounts.html gave ' + redPage.length + ' new hit(s), wanted 1 (red)');
    if (compare(scan(inlineScripts(pageText)).map(asPage), pageKnown).fresh.length !== 0) bad.push('the untouched accounts.html must be green');
    const lineNo = scan(inlineScripts('<p>x</p>\n<script>\nvar a = 1;\nt += r.amount_minor;\n</script>'));
    if (lineNo.length !== 1 || lineNo[0].line !== 4) bad.push('an inline-script hit must keep its page line number (4), got ' + JSON.stringify(lineNo.map((h) => h.line)));
    if (scan(inlineScripts('<script src="x.js"></script>\n<script type="application/json">\n{"a": 1}; t += r.amount_minor;\n</script>')).length !== 0) bad.push('a src or json script must not be scanned');
    if (fixture.indexOf('a.js') !== 0) bad.push('key shape');
    if (bad.length) { console.log('guard-browser-sum self-test FAILED: ' + bad.join('; ')); process.exit(1); }
    console.log('guard-browser-sum self-test: reduce injected into a copy of accounts.html red, untouched copy green; planted sums + verdict caught (red), sum-ok line passed, baselined site green, a copy of it red');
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
  console.log('guard-browser-sum: ' + hits.length + ' hit(s) in ' + appFiles().length + ' files (public/app js + page-level js + inline scripts of public html) (baseline ' + Object.keys(known).length + ' key(s), ' + DATED + ') · new ' + res.fresh.length);
  res.fresh.forEach((k) => console.log('  NEW  ' + k + '\n       the server answers this figure: read it (summary / totals / a verdict field), or say `sum-ok: why` on the line'));
  if (res.gone.length) console.log('  ' + res.gone.length + ' baseline site(s) fixed — run --write to lower the baseline');
  process.exit(res.fresh.length ? 1 : 0);
}
module.exports = { scan, inlineScripts, scanAll, compare, count, keyOf };
