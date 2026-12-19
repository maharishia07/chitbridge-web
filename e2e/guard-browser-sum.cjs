#!/usr/bin/env node
// @guard
// @type: static
/**
 * e2e/guard-browser-sum.cjs — THE SCREEN-CALCULATION GUARD: the browser does not calculate, sum or judge a money figure the server answers
 * (pattern class 7, FINDINGS-MAP 30 Nov 2026; rebuilt as an AST pass 11 Dec 2026 from PM/SCREEN-CALC-SWEEP-2026-12-11.md section 6, the owner yes 11 Dec).
 * ONE enforcer (the regex scanner and its CRM twin e2e/guard-crm-no-money-arithmetic.cjs are merged in here; the file name and the CI step stay).
 *
 * It parses every .js under public/ and every inline <script> and inline on...="" handler of every public html page with the vendored tools/vendor/acorn.cjs
 * (public/engine, public/vendor, fonts, data, docs and *.min.js are not ours) and counts these HITS:
 *   ARITH    + - * / % (and += -= *= /=) with a money-named operand            (a string join with + is not arithmetic)
 *   REDUCE   any .reduce(...)                                                    (a running total in the browser)
 *   ROUND    Math.round / floor / ceil / trunc of a money-named value, and .toFixed of one
 *   COUNT    filter(...).length                                                  (a shown count the server could answer, or that is wrong on a paged list)
 *   DATEWIN  a date / period name compared with another date / period name       (a window deciding which rows count)
 *   CMPMONEY two money-named values compared, or a `*_minor` key compared with anything but a presence check
 * A money name is a token of an identifier or property: _minor, amount, total, dr, cr, debit, credit, balance, tax, gst, vat, price, qty, owed, due, paid, profit, sales,
 * cost, discount, rate, net, gross, outstanding ... A hit inside a .sort( comparator is not counted.
 * A hit PASSES when it is (a) inside an allowed helper (the formatters: CBMoney / bkMoney / fmtMoney / bkMinorText / money / lineTotal / fmt* / format*), (b) on a line (or the
 * line above) carrying `sum-ok: <why>`, or (c) within its file's baseline count.
 *
 * RATCHET  e2e/guard-browser-sum.baseline.json: a count per FILE (a reintroduced identical line cannot hide behind a text key). A count may only FALL; a file not in the
 *          baseline, or a higher count, fails. --write lowers the baseline, never raises it. Other lanes lowering counts while this lands is fine.
 * MONEY STANDARD  the --report mode classes every hit STD-OK (through the engines money operators or figure()), STD-FIX (bare arithmetic: +=, reduce, Math.round, toFixed, a bare compare or
 *          count) or EXEMPT (a sum-ok line): CUR-1 + SPEC-FIGURES, PM/CODE-STANDARD.md section 8. The register PM/MONEY-STD-REGISTER.json (docs) tracks every item to its fix.
 * SPLIT    (13 Dec 2026, docs/critique/MONEY-STD-SWAP-PLAN.md P3) four ratchet sections, none may grow: files = own MONEY; notmoney_files = shape N (filter().length, date windows, a reduce or sum with no
 *          money name once qty is not one); helper_files = arithmetic inside a HELPERS-named function (fmt-, format- or money-named: COUNTED, no longer skipped, so moving maths into fmtX cannot lower the count);
 *          copy_files = a file whose first 800 chars say ADOPTED or vendored, and public/till.html (a COPY, never our own code). --report gives bare_money / through_money / not_money / copy;
 *          --proof <base-report.json> is the codemod proof rule: bare_money falls by N AND through_money rises by the same N, and not_money, copy and in_helper do not rise.
 * CRM      public/app/cap-crm*.js stays STRICT as before (the api tests/crm-no-money-arithmetic twin, REQ-CRM-PARTY-MONEY rule 9): no baseline, every breach fails unless REVIEWED.
 *
 *   node e2e/guard-browser-sum.cjs                check (exit 1 on a new hit)
 *   node e2e/guard-browser-sum.cjs --list         every hit file:line [kind] text
 *   node e2e/guard-browser-sum.cjs --write        lower the baseline after sites were fixed (--init writes the first one)
 *   node e2e/guard-browser-sum.cjs --self-test    red first: a planted reduce / sum / round / filter().length / date window fails; sum-ok, a helper and a baselined count pass
 * CALLED BY the repo check script (package.json) and CI. OWNER cb-platform. CARD qa/guards.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const acorn = require('../tools/vendor/acorn.cjs');
const ROOT = path.join(__dirname, '..');
const BASE = path.join(__dirname, 'guard-browser-sum.baseline.json');
const DATED = '2026-12-11';

const MONEY_TOKENS = new Set(['amount', 'amounts', 'total', 'totals', 'dr', 'cr', 'debit', 'debits', 'credit', 'credits', 'balance', 'balances', 'tax', 'taxes', 'gst', 'vat', 'price', 'prices',
  'qty', 'owed', 'owes', 'due', 'paid', 'profit', 'sales', 'cost', 'costs', 'discount', 'rate', 'net', 'gross', 'outstanding', 'minor', 'receivable', 'payable', 'overdue', 'unallocated', 'shortfall']);
const DATE_TOKENS = new Set(['date', 'dates', 'from', 'to', 'period', 'since', 'until', 'today', 'now', 'fy', 'asat']);
const HELPERS = /^(CBMoney|bkMoney|fmtMoney|bkMinorText|money|lineTotal|fmt\w*|format\w*)$/i;
const WORDS = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const isMoneyName = (n) => /_minor$/i.test(n) || WORDS(n).some((w) => MONEY_TOKENS.has(w));
/** MONEY-STD split (13 Dec 2026, docs/critique/MONEY-STD-SWAP-PLAN.md finding 4 + 5): a hit is MONEY (counts as bare money maths), NOT-MONEY (shape N: a count, a date window, a reduce
 * or sum whose only "money" token is qty or nothing at all), HELPER (arithmetic inside a HELPERS-named function: counted, never skipped) or COPY (an adopted / vendored file: not our code). */
const isStrictMoneyName = (n) => /_minor$/i.test(n) || WORDS(n).some((w) => w !== 'qty' && MONEY_TOKENS.has(w));
const COPY_HEAD = /ADOPTED|vendored/;
const COPY_FILES = new Set(['public/till.html']);
const isCopyFile = (rel, raw) => COPY_FILES.has(rel) || COPY_HEAD.test(String(raw).slice(0, 800));
/** every name read anywhere under a node, nested functions included (the reduce callback is where the money token sits) */
function deepNames(node, out) {
  out = out || [];
  if (!node || typeof node.type !== 'string') return out;
  if (node.type === 'Identifier') out.push(node.name);
  Object.keys(node).forEach((k) => { if (k === 'type' || k === 'loc' || k === 'start' || k === 'end') return; const v = node[k]; if (Array.isArray(v)) v.forEach((c) => deepNames(c, out)); else if (v && typeof v.type === 'string') deepNames(v, out); });
  return out;
}
const isDateName = (n) => WORDS(n).some((w) => DATE_TOKENS.has(w));

/** the names an operand reads (identifiers + dotted properties), not looking into nested functions */
function names(node, out) {
  out = out || [];
  if (!node || typeof node.type !== 'string') return out;
  if (node.type === 'Identifier') out.push(node.name);
  else if (node.type === 'MemberExpression') { names(node.object, out); if (!node.computed && node.property.type === 'Identifier') out.push(node.property.name); else names(node.property, out); }
  else if (/Function/.test(node.type)) return out;
  else Object.keys(node).forEach((k) => { if (k === 'type' || k === 'loc' || k === 'start' || k === 'end') return; const v = node[k]; if (Array.isArray(v)) v.forEach((c) => names(c, out)); else if (v && typeof v.type === 'string') names(v, out); });
  return out;
}
/** an operand IS money when its value is a money-named read: a name or dotted property (through Number() / parens / unary minus / || default / ?: / nested arithmetic), never a call to some other function, never a .length */
function operandIs(n, pred) {
  if (!n) return false;
  switch (n.type) {
    case 'Identifier': return pred(n.name);
    case 'MemberExpression': return n.computed ? operandIs(n.object, pred) : (n.property.name !== 'length' && pred(n.property.name));
    case 'ParenthesizedExpression': return operandIs(n.expression, pred);
    case 'UnaryExpression': return /^[-+]$/.test(n.operator) && operandIs(n.argument, pred);
    case 'LogicalExpression': return operandIs(n.left, pred) || operandIs(n.right, pred);
    case 'ConditionalExpression': return operandIs(n.consequent, pred) || operandIs(n.alternate, pred);
    case 'BinaryExpression': return /^[-+*\/%]$/.test(n.operator) && !isStr(n) && (operandIs(n.left, pred) || operandIs(n.right, pred));
    case 'CallExpression': return (n.callee.type === 'Identifier' && /^(Number|parseFloat|parseInt)$/.test(n.callee.name) && n.arguments.length > 0 && operandIs(n.arguments[0], pred)) ||
      (n.callee.type === 'MemberExpression' && n.callee.object.name === 'Math' && /^(abs|max|min|round|floor|ceil|trunc)$/.test(n.callee.property.name) && n.arguments.some((a) => operandIs(a, pred)));
    default: return false;
  }
}
const moneyIn = (n) => operandIs(n, isMoneyName);
const dateIn = (n) => operandIs(n, isDateName) || (n && n.type === 'NewExpression' && n.callee.name === 'Date');
const isUnitLit = (n) => n && n.type === 'Literal' && (n.value === 100 || n.value === 1000 || n.value === 0.01 || n.value === 0.001);
const STRFN = /^(esc|tx|txf|String|fmt\w*|format\w*|money\w*|bkMoney|bkMinorText|cbMoney|escapeHtml|JSON)$/;
/** a value that is a string: a literal, a template, a + chain with a string in it, a call to a text / formatter helper, .toFixed / .join / .toLocale* */
const isStr = (n) => !!n && ((n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral' || (n.type === 'BinaryExpression' && n.operator === '+' && (isStr(n.left) || isStr(n.right))) ||
  (n.type === 'ConditionalExpression' && (isStr(n.consequent) || isStr(n.alternate))) || (n.type === 'LogicalExpression' && (isStr(n.left) || isStr(n.right))) ||
  (n.type === 'CallExpression' && ((n.callee.type === 'Identifier' && STRFN.test(n.callee.name)) || (n.callee.type === 'MemberExpression' && /^(toFixed|join|toLocaleString|toLocaleDateString|toString|slice|replace|trim|padStart|toUpperCase|toLowerCase|toISOString)$/.test(n.callee.property.name || '')))));
const keyName = (k) => (k && (k.name || k.value)) || '';
const isPresence = (n) => n && ((n.type === 'Literal' && (n.value === null || typeof n.value === 'string')) || (n.type === 'Identifier' && n.name === 'undefined') || (n.type === 'UnaryExpression' && (n.operator === 'typeof' || n.operator === 'void')));

/** every hit of one script text: { hits: [{ line, kind, text }] } (hits null on a parse error) */
function scanJs(code) {
  const comments = [], hits = [];
  let ast;
  try { ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, locations: true, onComment: comments }); }
  catch (e) {
    try { comments.length = 0; ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true, onComment: comments }); } catch (e2) { return { hits: null, error: e.message }; }
  }
  const lines = code.split('\n'), ok = new Set();
  comments.forEach((c) => { if (/sum-ok\s*:/.test(c.value)) { for (let l = c.loc.start.line; l <= c.loc.end.line; l++) ok.add(l); ok.add(c.loc.end.line + 1); } });
  lines.forEach((l, i) => { if (/sum-ok\s*:/.test(l)) ok.add(i + 1); });
  /* MONEY STANDARD classification (CUR-1 + SPEC-FIGURES, Athi 11 Dec; PM/CODE-STANDARD.md section 8): STD-OK = the site goes through the engines money operators or a figure() helper;
   * STD-FIX = bare arithmetic on money (+=, reduce, Math.round, toFixed, a bare compare or count); EXEMPT = a `sum-ok: <why>` line. A hit inside an allowed helper is counted as helper. */
  const THROUGH = /(?:CBMoney|[Mm]oney)\.(?:add|subtract|sub|times|split|compare|round|format|sum|lineTotal)\s*\(|figure\s*\(/;
  const skipped = { helper: 0, exempt: 0, sort: 0 };
  /* shape N (NOT money): a shown count, a date window, or arithmetic / reduce / compare / round with no money name under it once qty is not a money name */
  /* a sign / zero test (x_minor > 0, === 0): a comparison of a figure with the literal 0 judges presence or sign, it is not arithmetic on money */
  const isZeroLit = (n) => !!n && n.type === 'Literal' && n.value === 0;
  const isSignTest = (node, kind) => kind === 'CMPMONEY' && node.type === 'BinaryExpression' && (isZeroLit(node.left) || isZeroLit(node.right));
  const notMoney = (node, kind) => kind === 'COUNT' || kind === 'DATEWIN' || isSignTest(node, kind) || !deepNames(node).some(isStrictMoneyName);
  const add = (node, kind, ctx) => {
    if (ctx.sort) { skipped.sort++; return; }
    const line = node.loc.start.line;
    if (ok.has(line)) { skipped.exempt++; return; }
    const N = notMoney(node, kind), cls = N ? 'N' : (ctx.helper ? 'H' : 'M');
    if (cls === 'H') skipped.helper++;
    hits.push({ line, kind, cls, std: N ? 'NOT-MONEY' : (ctx.through || THROUGH.test(code.slice(node.start, node.end))) ? 'STD-OK' : 'STD-FIX', text: (lines[line - 1] || '').trim().slice(0, 140) });
  };
  const inHelper = (c) => Object.assign({}, c, { helper: true });
  (function visit(node, ctx) {
    if (!node || typeof node.type !== 'string') return;
    let c = ctx;
    if (node.type === 'FunctionDeclaration' && node.id && HELPERS.test(node.id.name)) c = inHelper(c);
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init && /Function/.test(node.init.type) && HELPERS.test(node.id.name)) c = inHelper(c);
    if (node.type === 'AssignmentExpression' && /Function/.test(node.right.type)) { const t = node.left, nm = t.type === 'MemberExpression' ? keyName(t.property) : t.name; if (nm && HELPERS.test(nm)) c = inHelper(c); }
    if (node.type === 'Property' && /Function/.test(node.value.type) && HELPERS.test(keyName(node.key))) c = inHelper(c);
    if (node.type === 'CallExpression') {
      const cal = node.callee;
      if ((cal.type === 'Identifier' && cal.name === 'figure') || (cal.type === 'MemberExpression' && /^(CBMoney|[Mm]oney)$/.test(cal.object.name || '') && /^(add|subtract|sub|times|split|compare|round|format|sum|lineTotal)$/.test(cal.property.name || ''))) c = Object.assign({}, c, { through: true });
      if (cal.type === 'MemberExpression' && !cal.computed && cal.property.type === 'Identifier') {
        const m = cal.property.name;
        if (m === 'sort') { node.arguments.forEach((a) => visit(a, Object.assign({}, c, { sort: true }))); visit(cal.object, c); return; }
        if (m === 'reduce' || m === 'reduceRight') add(node, 'REDUCE', c);
        else if (m === 'toFixed' && moneyIn(cal.object)) add(node, 'ROUND', c);
        else if (cal.object.type === 'Identifier' && cal.object.name === 'Math' && /^(round|floor|ceil|trunc)$/.test(m) && node.arguments.some(moneyIn)) add(node, 'ROUND', c);
      }
    }
    if (node.type === 'MemberExpression' && !node.computed && node.property.name === 'length' && node.object.type === 'CallExpression' && node.object.callee.type === 'MemberExpression' && node.object.callee.property.name === 'filter') add(node, 'COUNT', c);
    if (node.type === 'BinaryExpression') {
      const op = node.operator, L = node.left, R = node.right;
      if (/^[-+*\/%]$/.test(op)) { if (!(op === '+' && (isStr(L) || isStr(R))) && (moneyIn(L) || moneyIn(R)) && !(L.type === 'Literal' && R.type === 'Literal') && !(/^[*\/]$/.test(op) && (isUnitLit(L) || isUnitLit(R)) && (L.type !== 'BinaryExpression' && R.type !== 'BinaryExpression'))) add(node, 'ARITH', c); }
      else if (/^(<|>|<=|>=|===|!==|==|!=)$/.test(op)) {
        const rel = /[<>]/.test(op);
        if (isPresence(L) || isPresence(R)) { /* a presence / type check is not a comparison of money */ }
        else if (rel && dateIn(L) && dateIn(R) && L.type !== 'Literal' && R.type !== 'Literal') add(node, 'DATEWIN', c);
        else if (moneyIn(L) && moneyIn(R)) add(node, 'CMPMONEY', c);
        else if ([L, R].some((s) => operandIs(s, (n) => /_minor$/.test(n))) && !(L.type === 'Literal' && R.type === 'Literal')) add(node, 'CMPMONEY', c);
      }
    }
    if (node.type === 'AssignmentExpression' && /^[-+*\/%]=$/.test(node.operator) && !(node.operator === '+=' && isStr(node.right)) && (moneyIn(node.left) || moneyIn(node.right)) && !(/^[*\/]=$/.test(node.operator) && isUnitLit(node.right))) add(node, 'ARITH', c);
    Object.keys(node).forEach((k) => { if (k === 'type' || k === 'loc') return; const v = node[k]; if (Array.isArray(v)) v.forEach((ch) => visit(ch, c)); else if (v && typeof v.type === 'string') visit(v, c); });
  })(ast, {});
  return { hits, skipped };
}
const unent = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** the JS of a page: every <script> without src and with a JS (or no) type (kept at its page line), then every inline on...="" handler (parsed when cheap) */
function pageScripts(html) {
  const out = [], re = /<script(?=[\s>])([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const A = ' ' + m[1];
    if (/\ssrc\s*=/i.test(A)) continue;
    if (/\stype\s*=/i.test(A) && !/\stype\s*=\s*["']?(?:text\/javascript|module|application\/javascript)/i.test(A)) continue;
    const before = html.slice(0, m.index + m[0].indexOf('>') + 1);
    out.push({ code: '\n'.repeat(before.split('\n').length - 1) + m[2] });
  }
  const noScripts = html.replace(re, (s) => s.replace(/[^\n]/g, ' ')), hre = /\son[a-z]+\s*=\s*"([^"]*)"/gi;
  while ((m = hre.exec(noScripts))) out.push({ code: unent(m[1]), line: noScripts.slice(0, m.index).split('\n').length });
  return out;
}
function scanFile(rel, raw) {
  const hits = [], skipped = { helper: 0, exempt: 0, sort: 0 }, zone = isCopyFile(rel, raw) ? 'copy' : 'own'; let errors = 0;
  const feed = (code, fix) => { const r = scanJs(code); if (!r.hits) { errors++; return; } Object.keys(skipped).forEach((k) => { skipped[k] += r.skipped[k]; }); r.hits.forEach((h) => hits.push(Object.assign(h, { zone }, fix ? { line: fix } : {}))); };
  if (/\.html$/.test(rel)) pageScripts(raw).forEach((s) => feed(s.code, s.line)); else feed(raw);
  return { hits, errors, skipped, zone };
}
const SKIP_DIR = /^(vendor|engine|fonts|data|docs|node_modules)$/;
function files(root, subs) {
  const out = [];
  (subs || ['public']).forEach((sub) => {
    const base = path.join(root, sub);
    if (!fs.existsSync(base)) return;
    (function walk(dir, top) {
      fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
        const p = path.join(dir, d.name);
        if (d.isDirectory()) { if (!(top && SKIP_DIR.test(d.name)) && d.name !== 'node_modules' && d.name !== '.git') walk(p, false); }
        else if ((sub === 'public' ? /\.(js|html)$/ : /\.(js|cjs|mjs)$/).test(d.name) && !/\.min\.js$/.test(d.name)) out.push(path.relative(root, p).split(path.sep).join('/'));
      });
    })(base, true);
  });
  return out.sort();
}
function scanAll(root, subs) {
  const all = [], perFile = Object.create(null), perNot = Object.create(null), perHelper = Object.create(null), perCopy = Object.create(null), skipped = { helper: 0, exempt: 0, sort: 0 }; let errors = 0, parsed = 0;
  const bucket = (h) => (h.zone === 'copy' ? perCopy : h.cls === 'N' ? perNot : h.cls === 'H' ? perHelper : perFile);
  files(root, subs).forEach((f) => {
    const r = scanFile(f, fs.readFileSync(path.join(root, f), 'utf8'));
    errors += r.errors; parsed++; Object.keys(skipped).forEach((k) => { skipped[k] += r.skipped[k]; });
    r.hits.forEach((h) => { all.push(Object.assign({ file: f }, h)); const b = bucket(h); b[f] = (b[f] || 0) + 1; });
  });
  return { all, perFile, perNot, perHelper, perCopy, errors, parsed, skipped };
}
/** the ratchet: counts per file, may only fall */
function compare(perFile, known) {
  const fresh = [], gone = [];
  Object.keys(perFile).forEach((f) => { const k = known[f] || 0; if (perFile[f] > k) fresh.push(f + '  (' + (f in known ? 'count ' + k + ' -> ' + perFile[f] : 'new file, ' + perFile[f] + ' hit(s)') + ')'); });
  Object.keys(known).forEach((f) => { if ((perFile[f] || 0) < known[f]) gone.push(f); });
  return { fresh, gone };
}
/** the four ratchet sections of the baseline: own MONEY (files), NOT-money (notmoney_files), arithmetic inside a HELPERS-named function (helper_files), adopted / vendored COPY (copy_files). Each may only FALL. */
const SECTIONS = [['files', 'perFile', 'own money'], ['notmoney_files', 'perNot', 'not money'], ['helper_files', 'perHelper', 'in a fmt*/format*/money helper'], ['copy_files', 'perCopy', 'adopted / vendored copy']];
function compareAll(res, base) {
  const out = { fresh: [], gone: [], missing: [] };
  SECTIONS.forEach(([sec, key, label]) => {
    if (!base[sec]) out.missing.push(sec);
    const c = compare(res[key], base[sec] || {});
    c.fresh.forEach((f) => out.fresh.push('[' + label + '] ' + f)); c.gone.forEach((f) => out.gone.push('[' + label + '] ' + f));
  });
  return out;
}
/** the --report numbers: bare money maths = own STD-FIX (a hit inside a fmt* helper is counted in its own ratchet section and in in_helper); through money.js = own STD-OK; not money and copy reported apart */
function reportOf(res) {
  const by = {}, kindsNot = {}, n = { bare_money: 0, through_money: 0, not_money: 0, copy: 0 };
  res.all.forEach((h) => {
    if (h.zone === 'copy') { n.copy++; return; }
    if (h.cls === 'N') { n.not_money++; kindsNot[h.kind] = (kindsNot[h.kind] || 0) + 1; return; }
    if (h.std === 'STD-FIX') n.bare_money++; else n.through_money++;
    const k = h.std + ' ' + h.kind; by[k] = (by[k] || 0) + 1;
  });
  return Object.assign({ hits: res.all.length, files: Object.keys(res.perFile).length, parsed: res.parsed, exempt_sum_ok: res.skipped.exempt, in_helper: sumCounts(res.perHelper), in_sort: res.skipped.sort, by, not_money_by_kind: kindsNot }, n);
}
/** the codemod proof rule (SWAP-PLAN section 2): bare money maths falls by N AND through-money.js rises by the same N; nothing was moved into not-money, a helper or a copy to make the count drop */
function proofCheck(base, cur) {
  const bad = [];
  ['bare_money', 'through_money', 'not_money', 'copy', 'in_helper'].forEach((k) => { if (typeof base[k] !== 'number' || typeof cur[k] !== 'number') bad.push('report lacks ' + k + ' (run --report on a base that has the split guard)'); });
  if (bad.length) return bad;
  const down = base.bare_money - cur.bare_money, up = cur.through_money - base.through_money;
  if (down !== up) bad.push('bare money maths fell by ' + down + ' but through money.js rose by ' + up + ': the two must move by the same N');
  if (cur.not_money > base.not_money) bad.push('not-money rose ' + base.not_money + ' -> ' + cur.not_money + ': a codemod PR may not lower the count by reclassifying');
  if (cur.in_helper > base.in_helper) bad.push('hits inside a fmt*/format*/money helper rose ' + base.in_helper + ' -> ' + cur.in_helper + ': arithmetic must not move into a helper');
  if (cur.copy > base.copy) bad.push('copy rose ' + base.copy + ' -> ' + cur.copy);
  return bad;
}
const sumCounts = (m) => Object.keys(m).reduce((a, f) => a + m[f], 0); // sum-ok: a tool total over per-file hit counts

/* ---- CRM strict (merged from guard-crm-no-money-arithmetic.cjs, REQ-CRM-PARTY-MONEY rule 9): no baseline, allow-list empty ---- */
const CRM_REVIEWED = [ /* lines that carry a money word but make no party money figure; each reviewed by hand (cb-crm, 30 Nov); coordinator confirms */
  { file: 'public/app/cap-crm-assign.js', snippet: 'Number(reply.total) + (reply.walk_ins', why: 'a COUNT of rows (the headline), not money' },
  { file: 'public/app/cap-crm-groups-send.js', snippet: "(reply.refused_by || []).reduce(function (total, group)", why: 'a count of people not asked, not money' },
  { file: 'public/app/cap-crm-groups-send.js', snippet: 'return total + (Number(group.n) || 0);', why: 'a count of people, not money' },
  { file: 'public/app/cap-crm-privacy-register.js', snippet: 'Math.ceil(PRIV_REQUESTS.total / PRIV_REQUESTS.limit)', why: 'a page count' },
  { file: 'public/app/cap-crm.js', snippet: 'esc(String(rec.points.balance))', why: 'reward POINTS balance joined to the programme name with + (a string), not money; found 11 Dec 2026 when the twin was merged here (it had never been wired into a runner)' },
  { file: 'public/app/cap-crm-record.js', snippet: "crmKV('Points'", why: 'reward POINTS and a sentence joined with + (a string), not money' },
  { file: 'public/app/cap-crm-record.js', snippet: "crmKV('Credit limit'", why: 'a sentence built with + (a string) around the credit limit the server sent; nothing is added' }
];
const MONEY = String.raw`(?:\w*_minor\b|\w*balance\w*|\w*outstanding\w*|by_party|\w*debit\w*|\w*credit(?!_days)\w*|\bdr\b|\bcr\b|\bowed\w*|\w*_owed\b|\bowes\w*|\w*_owes\w*|\w*total\w*|\w*amount\w*)`;
const TOKEN = String.raw`[\w.\])\[(]*` + MONEY + String.raw`[\w.\])\[]*`;
const OPR = String.raw`(?:\+=|-=|\*=|\/=|\+|\*|\/|-(?![>\-=]))`;
const R1 = [new RegExp(TOKEN + String.raw`\s*` + OPR + String.raw`\s*[\w(.\[\-]`), new RegExp(String.raw`[\w)\]]\s*` + OPR + String.raw`\s*` + TOKEN), new RegExp(String.raw`(?:^|[=(,:?&|]\s*)-\s*` + TOKEN)];
const R3 = new RegExp(String.raw`Math\.(?:abs|sign)\s*\([^)]*` + MONEY);
const R4 = /\b(?:SUM|AVG)\s*\(/i;
const R5 = new RegExp(String.raw`\.reduce\s*\(`);
const R6 = [/\boutstanding\.by_party\b/, /\(\s*cb\s*\|\|\s*0\s*\)\s*\+\s*\(/];
const noComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).split('\n').map((l) => l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')).join('\n');
const blank = (line) => line.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");
const codeOnly = (line) => blank(line).replace(/`[^`]*`/g, (t) => (R4.test(t) ? t : '``'));
function crmDetect(lines) {
  const out = [], locals = new Map();
  lines.forEach((raw, i) => {
    const text = codeOnly(raw), mark = (rule) => out.push({ line: i + 1, rule, text: raw.trim().slice(0, 120) });
    const code = text.replace(/`[^`]*`/g, '``');
    if (R1.some((re) => re.test(code))) mark('R1');
    else if (R3.test(code)) mark('R3');
    else if (R4.test(text)) mark('R4');
    else if (R5.test(code) && lines.slice(i, i + 3).some((l) => new RegExp(MONEY).test(blank(l)))) mark('R5');
    else if (R6.some((re) => re.test(code))) mark('R6');
    else {
      const used = [...locals.keys()].find((name) => new RegExp(String.raw`\b` + name + String.raw`\s*` + OPR + String.raw`|` + OPR + String.raw`\s*` + name + String.raw`\b`).test(code));
      if (used && i - locals.get(used) < 60) mark('R2');
    }
    const assigned = code.match(/\b(?:var|let|const)\s+(\w+)\s*=[^;]*/);
    if (assigned && new RegExp(MONEY).test(assigned[0])) locals.set(assigned[1], i);
  });
  return out;
}
const CRM_HOSTILE = [['amount_minor: debit - credit'], ['get += b', 'var b = Number(item.balance_minor);'].reverse(), ['(x.balance_minor)+ y'], ['Math.abs(x.balance_minor) - 5'], ['-row.balance_minor'], ['a.cr - a.dr'], ['Number(x.total) + Number(y.total)'], ['out.by_party[pid] * -1'], ['un.minor += Number(e.amount_minor || 0);'], ['give -= b;', 'var b = Number(item.balance_minor || 0);'].reverse()];
const CRM_CLEAN = ['count + 1', 'var next = page * limit;', 'var credit_days = row.credit_days + 1;', "return tx('Net') + ' ' + label;", 'return a.localeCompare(b);'];
function crmWeak() {
  const weak = [];
  CRM_HOSTILE.forEach((l) => { if (!crmDetect(l).length) weak.push(l.join(' / ')); });
  CRM_CLEAN.forEach((l) => { if (crmDetect([l]).length) weak.push('clean line fired: ' + l); });
  return weak;
}
function crmCheck(root) {
  const dir = path.join(root, 'public', 'app');
  const fl = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^cap-crm.*\.js$/.test(f)).map((f) => 'public/app/' + f) : [], found = [];
  fl.forEach((file) => crmDetect(noComments(fs.readFileSync(path.join(root, file), 'utf8')).split('\n')).forEach((b) => found.push(Object.assign({ file }, b))));
  return { files: fl.length, live: found.filter((b) => !CRM_REVIEWED.find((k) => k.file === b.file && b.text.includes(k.snippet))) };
}

/* ---- self-test: red first ---- */
function selfTest() {
  const bad = [], kinds = (code) => { const r = scanJs(code); return r.hits ? r.hits.map((h) => h.kind).sort().join(',') : 'PARSE'; };
  const want = (label, code, k) => { const got = kinds(code); if (got !== k) bad.push(label + ': got [' + got + '], wanted [' + k + ']'); };
  want('reduce on amount', 'var t = rows.reduce(function (a, r) { return a + r.amount; }, 0);', 'ARITH,REDUCE');
  want('reduce alone', 'var t = rows.reduce(function (a, r) { return a.concat(r); }, []);', 'REDUCE');
  want('dr - cr', 'var d = a.dr_minor - a.cr_minor;', 'ARITH');
  want('+= on a money key', 'rows.forEach(function (r) { own += r.owed_minor; });', 'ARITH');
  want('unnamed money (.price * .qty)', 'var l = item.price * item.qty;', 'ARITH');
  want('Math.round of money (the / 100 unit step alone is not arithmetic; this expectation was stale before the 13 Dec split)', 'var r = Math.round(row.total / 100);', 'ROUND');
  want('filter().length', 'var n = rows.filter(function (r) { return r.open; }).length;', 'COUNT');
  want('date window', 'var inWin = r.date >= from && r.date <= to;', 'DATEWIN,DATEWIN');
  want('money vs money', 'if (r.of_minor > r.owed_minor) { warn(); }', 'CMPMONEY');
  want('sum-ok passes', 'rows.forEach(function (r) { ok += r.amount_minor; }); /* sum-ok: what this screen lists */', '');
  want('sum-ok line above passes', '// sum-ok: a draft\nvar t = a.price * a.qty;', '');
  want('presence check passes', 'var a = row.balance_minor != null; var b = x.fee_minor === undefined; var c = typeof y.open_minor !== "number";', '');
  want('string join passes', "var s = 'Total: ' + row.total + ' due';", '');
  want('sort comparator passes', 'rows.sort(function (a, b) { return a.amount - b.amount; });', '');
  want('a helper is no longer skipped (13 Dec: counted in its own section)', 'function fmtMoney(m) { return Math.round(m.amount_minor / 100) + ""; }\nvar bkMoney = function (x) { return x.total * 2; };', 'ARITH,ROUND');
  const stds = (code) => scanJs(code).hits.map((h) => h.std).join(',');
  if (stds('var l = CBMoney.round(item.qty * item.price);') !== 'STD-OK') bad.push('a hit inside a money operator call must be STD-OK');
  if (stds('var l = Math.round(item.qty * item.price);') !== 'STD-FIX,STD-FIX') bad.push('bare Math.round / arithmetic on money must be STD-FIX');
  want('a plain count passes', 'var n = items.length + 1; var p = page * limit;', '');
  /* MONEY-STD split (SWAP-PLAN findings 4 and 5): shape N leaves the money counter, a fmt- or format-named helper is counted, a copy is COPY */
  const classes = (code) => scanJs(code).hits.map((h) => h.cls + ':' + h.kind).sort().join(',');
  const cls = (label, code, c) => { const got = classes(code); if (got !== c) bad.push(label + ': got [' + got + '], wanted [' + c + ']'); };
  cls('qty-only arithmetic is not money', 'var n = a.qty + b.qty;', 'N:ARITH');
  cls('qty * price is money', 'var l = a.qty * a.price;', 'M:ARITH');
  cls('a reduce with no money name is not money', 'var n = rows.reduce(function (t, r) { return t + r.pieces; }, 0);', 'N:REDUCE');
  cls('a qty-only reduce is not money', 'var n = rows.reduce(function (t, r) { return t + r.qty; }, 0);', 'N:ARITH,N:REDUCE');
  cls('a reduce over a money key is money', 'var n = rows.reduce(function (t, r) { return t + r.amount_minor; }, 0);', 'M:ARITH,M:REDUCE');
  cls('a shown count is not money', 'var n = rows.filter(function (r) { return r.open; }).length;', 'N:COUNT');
  cls('a sign or zero test of a figure is not money', 'var s = r.owed_minor > 0 && r.paid_minor === 0;', 'N:CMPMONEY,N:CMPMONEY');
  cls('a compare of two figures is still money', 'var s = a.total_minor === b.total_minor;', 'M:CMPMONEY');
  cls('a date window is not money', 'var w = r.date >= from;', 'N:DATEWIN');
  cls('arithmetic moved into fmtX still counts (HELPER)', 'function fmtShare(r) { return r.total - r.paid_minor; }', 'H:ARITH');
  cls('arithmetic moved into formatY still counts (HELPER)', 'var formatTotals = function (r) { return r.tax + r.total; };', 'H:ARITH');
  if (!classes('function fmtMoney(m) { return Math.round(m.amount_minor / 100); }').split(',').every((c) => /^H:/.test(c))) bad.push('a hit inside the named formatter must be HELPER, counted, not skipped');
  if (!isCopyFile('public/app/x.js', '// ADOPTED from engines money.js v1\nvar a = 1;') || !isCopyFile('public/till.html', '<p>') || isCopyFile('public/app/y.js', 'var own = 1;')) bad.push('a header with ADOPTED / vendored, or public/till.html, is a COPY; plain code is not');
  const proofBase = { bare_money: 10, through_money: 5, not_money: 7, copy: 3, in_helper: 2 };
  if (proofCheck(proofBase, { bare_money: 8, through_money: 7, not_money: 7, copy: 3, in_helper: 2 }).length) bad.push('proof: bare down 2 and through up 2 must pass');
  if (!proofCheck(proofBase, { bare_money: 8, through_money: 5, not_money: 7, copy: 3, in_helper: 2 }).length) bad.push('proof: bare down with no through rise must fail');
  if (!proofCheck(proofBase, { bare_money: 8, through_money: 7, not_money: 9, copy: 3, in_helper: 2 }).length) bad.push('proof: a drop paid for by reclassifying to not-money must fail');
  if (!proofCheck(proofBase, { bare_money: 8, through_money: 7, not_money: 7, copy: 3, in_helper: 4 }).length) bad.push('proof: arithmetic moved into a fmt* helper must fail');
  if (!proofCheck({ hits: 5 }, proofBase).length) bad.push('proof: an old-format base report must be refused');
  /* ratchet, both directions */
  const k = { 'public/a.js': 2 };
  if (compare({ 'public/a.js': 3 }, k).fresh.length !== 1) bad.push('a higher count must be red');
  if (compare({ 'public/b.js': 1 }, k).fresh.length !== 1) bad.push('a new file with a hit must be red');
  if (compare({ 'public/a.js': 2 }, k).fresh.length !== 0) bad.push('an equal count must be green');
  const low = compare({ 'public/a.js': 1 }, k); if (low.fresh.length !== 0 || low.gone.length !== 1) bad.push('a LOWER count must be green (and reported as fixed)');
  /* a temp fixture tree: a planted reduce fails, the untouched tree passes, an inline handler is seen, public/engine skipped */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'screencalc-'));
  try {
    fs.mkdirSync(path.join(tmp, 'public', 'app'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'public', 'engine'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'public', 'app', 'x.js'), 'var shown = rows.length;\n');
    fs.writeFileSync(path.join(tmp, 'public', 'engine', 'money.js'), 'var t = rows.reduce(function (a, r) { return a + r.amount; }, 0);\n');
    fs.writeFileSync(path.join(tmp, 'public', 'p.html'), '<p>x</p>\n<script>\nvar a = 1;\n</script>\n<button onclick="var t = rows.reduce(function (a, r) { return a + r.amount; }, 0);">go</button>\n');
    fs.writeFileSync(path.join(tmp, 'public', 'app', 'cp.js'), '// ADOPTED from engines\nvar t = rows.reduce(function (a, r) { return a + r.amount; }, 0);\n');
    const cp = scanAll(tmp);
    if (cp.perFile['public/app/cp.js'] || cp.perCopy['public/app/cp.js'] !== 2) bad.push('an adopted file must land in COPY (2 hits), never in own money');
    fs.unlinkSync(path.join(tmp, 'public', 'app', 'cp.js'));
    const clean = scanAll(tmp);
    if (clean.perFile['public/engine/money.js']) bad.push('public/engine must be skipped');
    if (clean.perFile['public/p.html'] !== 2) bad.push('an inline handler reduce must be seen (2 hits), got ' + clean.perFile['public/p.html']);
    const baseline = Object.assign({}, clean.perFile);
    if (compare(clean.perFile, baseline).fresh.length) bad.push('the untouched fixture must be green');
    fs.appendFileSync(path.join(tmp, 'public', 'app', 'x.js'), 'var sum = rows.reduce(function (a, r) { return a + r.amount; }, 0);\n');
    const planted = scanAll(tmp);
    if (compare(planted.perFile, baseline).fresh.length !== 1) bad.push('a planted reduce in a temp fixture must be RED');
    fs.appendFileSync(path.join(tmp, 'public', 'app', 'x.js'), 'var s2 = rows.reduce(function (a, r) { return a + r.amount; }, 0); // sum-ok: planted and excused\n');
    if (scanAll(tmp).perFile['public/app/x.js'] !== planted.perFile['public/app/x.js']) bad.push('a sum-ok line must not count');
    fs.writeFileSync(path.join(tmp, 'public', 'p.html'), '<script>\nvar a = 1;\n</script>\n<script src="x.js"></script>\n<script type="application/json">{"a": 1}; t += r.amount_minor;</script>\n');
    if (scanAll(tmp).perFile['public/p.html']) bad.push('a src or json script must not be scanned');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  crmWeak().forEach((w) => bad.push('CRM PATTERN WEAKENED ' + w));
  if (bad.length) { console.log('guard-browser-sum self-test FAILED:\n  ' + bad.join('\n  ')); process.exit(1); }
  console.log('guard-browser-sum self-test: reduce / sum / round / filter().length / date window / money compare planted = red; sum-ok, helper, presence check, sort, string join = green; per-file ratchet red up, green equal or lower; temp-fixture reduce red; CRM twin patterns hold');
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) { selfTest(); process.exit(0); }
  const res = scanAll(ROOT);
  if (argv.includes('--report')) { /* MONEY STANDARD classification (CUR-1 + SPEC-FIGURES, PM/CODE-STANDARD.md section 8): counts by class and kind, JSON */
    console.log(JSON.stringify(reportOf(res)));
    process.exit(0);
  }
  if (argv.includes('--proof')) { /* the codemod proof: --proof base-report.json  (base-report = a --report run on origin/develop) */
    const bad = proofCheck(JSON.parse(fs.readFileSync(argv[argv.indexOf('--proof') + 1], 'utf8')), reportOf(res));
    console.log(bad.length ? 'money-std proof FAILED:\n  ' + bad.join('\n  ') : 'money-std proof ok: bare money maths and through-money.js moved by the same N');
    process.exit(bad.length ? 1 : 0);
  }
  if (argv.includes('--list')) {
    res.all.forEach((h) => console.log(h.file + ':' + h.line + '  [' + h.kind + (h.zone === 'copy' ? ' COPY' : h.cls === 'N' ? ' NOT-MONEY' : h.cls === 'H' ? ' HELPER' : '') + ']  ' + h.text.slice(0, 110)));
    const byKind = {}; res.all.forEach((h) => { byKind[h.kind] = (byKind[h.kind] || 0) + 1; });
    console.log('total ' + res.all.length + ' hit(s) in ' + Object.keys(res.perFile).length + ' of ' + res.parsed + ' files ' + JSON.stringify(byKind) + ' parse errors ' + res.errors);
    process.exit(0);
  }
  if (argv.includes('--init') || argv.includes('--write')) {
    let old = {};
    try { old = JSON.parse(fs.readFileSync(BASE, 'utf8')); } catch (e) { if (!argv.includes('--init')) throw e; }
    const out = { _: 'screen-calculation hits per file (AST pass, e2e/guard-browser-sum.cjs). Dated ' + DATED + '. files = own money; notmoney_files = counts, date windows, non-money reduce, qty-only; helper_files = arithmetic inside a fmt*/format*/money function; copy_files = adopted / vendored. Each count may only FALL. Each file belongs to its area queue (PM/area-queue).', dated: DATED }, raised = [];
    SECTIONS.forEach(([sec, key, label]) => {
      const known = old[sec], next = {};
      Object.keys(res[key]).forEach((f) => { if (argv.includes('--init') || !known || (f in known && res[key][f] <= known[f])) next[f] = res[key][f]; else raised.push('[' + label + '] ' + f); });
      out[sec] = next;
    });
    if (raised.length) { console.log('refused: ' + raised.length + ' new or raised file(s), fix them, a baseline never grows:\n  ' + raised.join('\n  ')); process.exit(1); }
    out.total = sumCounts(out.files); out.total_notmoney = sumCounts(out.notmoney_files); out.total_helper = sumCounts(out.helper_files); out.total_copy = sumCounts(out.copy_files);
    fs.writeFileSync(BASE, JSON.stringify(out, null, 1) + '\n');
    console.log('baseline written: ' + SECTIONS.map(([sec]) => sec + ' ' + Object.keys(out[sec]).length + ' file(s) ' + sumCounts(out[sec]) + ' hit(s)').join(' / '));
    process.exit(0);
  }
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8')), cmp = compareAll(res, base), crm = crmCheck(ROOT), weak = crmWeak(), rep = reportOf(res);
  console.log('guard-browser-sum (AST): ' + res.all.length + ' hit(s) = own money ' + sumCounts(res.perFile) + ' (bare ' + rep.bare_money + ', through money.js ' + rep.through_money + ') + not money ' + rep.not_money + ' + in a helper ' + rep.in_helper + ' + copy ' + rep.copy + ' · ' + Object.keys(res.perFile).length + ' own files of ' + res.parsed + ', parse errors ' + res.errors + ' (baseline ' + Object.keys(base.files).length + ' file(s), ' + DATED + ') · new ' + cmp.fresh.length);
  if (cmp.missing.length) console.log('  baseline lacks section(s) ' + cmp.missing.join(', ') + ': run --init once (a re-bucketing, not a raise); proposed: ' + JSON.stringify(SECTIONS.reduce((o, [sec, key]) => { o[sec] = res[key]; return o; }, {})));
  cmp.fresh.forEach((k) => console.log('  NEW  ' + k + '\n       the server answers this figure: read it (summary / totals / a verdict field), or say `sum-ok: why` on the line  (node e2e/guard-browser-sum.cjs --list)'));
  if (cmp.gone.length) console.log('  ' + cmp.gone.length + ' file(s) now below their baseline: run --write to lower it');
  weak.forEach((w) => console.log('  CRM PATTERN WEAKENED  ' + w));
  console.log('  CRM screens (strict, allow-list empty): ' + crm.live.length + ' breach(es) in ' + crm.files + ' files');
  crm.live.forEach((b) => console.log('   NEW  ' + b.file + ':' + b.line + '  ' + b.rule + '  ' + b.text));
  process.exit(cmp.fresh.length || cmp.missing.length || crm.live.length || weak.length ? 1 : 0);
}
module.exports = { scanJs, scanAll, compare, compareAll, reportOf, proofCheck, isCopyFile, SECTIONS, crmCheck, selfTest, crmWeak, files };
