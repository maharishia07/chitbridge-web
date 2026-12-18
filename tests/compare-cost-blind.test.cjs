'use strict';
/* W-44b (api #1647): the Parallel-run screen paints a 403 COST_BLIND refusal through the ONE error card (scrErr: the api's sentence + data-cb-error-code)
   for the read (GET /books/compare/:id), and says it, with its code, for the .csv. Runs the real refusalFacts / answerWords (core.js) and scrErr (helpers.js). */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const SAY = 'Your access does not include costs and margins, so this report is hidden.';
const read = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8');
const nodes = {}; const toasts = [];
const sb = {
  console, setTimeout, Promise, SESSION: { token: 't' }, CFG: {}, EP: {} /* cap-compare.js registers its routes into EP and cmpCsv reads EP.booksCompareCsv (the endpoint table, not a literal url) */, cbLang: () => 'en', bidiWrap: (v) => String(v),
  tx: (s) => s, txf: (s) => s, esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  errWords: (m) => (typeof m === 'string' ? m : ''),
  toast: (m) => toasts.push({ m, code: (sb.CB_LAST_REFUSAL || {}).code }), bkWhy: (e, f) => (e && e.message) || f,
  CBAction: { run(btn, fn, o) { return fn().then(o.outcome, (e) => o.onFail(e.message)); } },
  document: { getElementById: (id) => nodes[id] || (nodes[id] = { innerHTML: '' }), createElement: () => ({ setAttribute() {}, click() {}, remove() {} }), body: { appendChild() {} } },
};
sb.window = sb; const cx = vm.createContext(sb);
const grab = (src, name) => {
  const i = src.indexOf('function ' + name + '(');
  assert(i >= 0, name + ' exists');
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
};
const core = read('core.js'), helpers = read('helpers.js');
['refusalFacts', 'answerWords'].forEach((f) => vm.runInContext(grab(core, f), cx));
vm.runInContext(grab(helpers, 'errLine'), cx);
['errFix', 'errLabel', 'errWhy'].forEach((f) => vm.runInContext(grab(read('core-answers.js'), f), cx));
vm.runInContext(grab(read('cb-words.js'), 'bodyWords'), cx);
vm.runInContext(grab(read('accounts-shell.js'), 'cbRefusalError') + grab(read('accounts-shell.js'), 'refusalSentence') + grab(read('accounts-shell.js'), 'refusalRequestId') + grab(read('accounts-shell.js'), 'refusalFactsHere') + grab(read('accounts-shell.js'), 'cbRefusalRead'), cx); /* the one wrapper a raw fetch() page throws (accounts-shell.js, 5 Dec) */
vm.runInContext(grab(helpers, 'cardScreen') + '\n' + grab(helpers, 'scrErr'), cx);
vm.runInContext(read('cap-compare.js'), cx);
const body = { code: 'COST_BLIND', status: 403, detail: SAY, message: SAY };
const refusal = () => { const e = new Error(SAY); e.status = 403; sb.refusalFacts(e, body, 'r1', ''); return e; };

sb.api = () => Promise.reject(refusal());
nodes.cmp_main = { innerHTML: '' };
sb.cmpRead('s1');
setTimeout(async () => {
  const html = nodes.cmp_main.innerHTML;
  ok(html.includes('data-cb-error-code="COST_BLIND"') && html.includes(SAY), 'a 403 COST_BLIND on the read paints the sentence through the one error card, with its code');
  ok(!/cmp-empty/.test(html), 'and it is not the empty state');
  sb.fetch = () => Promise.resolve({ ok: false, status: 403, headers: { get: () => 'r2' }, clone() { return this; }, json: () => Promise.resolve(body) });
  sb.CMP.id = 's1';
  await sb.cmpCsv({});
  await new Promise((done) => setTimeout(done, 50)); /* cmpCsv no longer returns the CBAction.run promise: the toast lands a few ticks after the call */
  ok(toasts.length === 1 && toasts[0].m === SAY && toasts[0].code === 'COST_BLIND', 'a 403 COST_BLIND on the .csv says the sentence and carries its code (not "Could not download it")');
  console.log(n + ' passed');
}, 20);
