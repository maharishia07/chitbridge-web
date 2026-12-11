/* tests/confirm-values-before-close.test.cjs - ACC-512 pattern (11 Dec 2026, laneConfirmValues1211): a confirm hands its dialog's field values to onOk,
 * read BEFORE the dialog leaves the page. CBConfirm (public/app/cb-words.js) and confirmAsk (public/app.html) both removed the dialog and THEN called onOk(),
 * so an onOk that read a field inside the dialog read a missing box ('') - Switch on sent {} and the books start became today.
 * HAND-COMPUTED  a dialog holding day box = "2026-07-01", a ticked box, a radio on "b" and a select on "x": onOk receives
 *   { day: '2026-07-01', tick: true, pick: 'b', sel: 'x' } in BOTH helpers, even though the fields read '' once the dialog is gone (the fake DOM models that).
 *   Cancel never calls onOk. A caller that ignores the argument still runs. The mutants (collect AFTER the remove, or never collect) must FAIL the same proof.
 * SOURCE GUARD  no confirm call in public/ has an inline onOk that reads a box by an id that the same call draws in its own body (that read is the bug).
 *   The guard plants that bug in a copy and must flag it, every run.
 * OWNS the proof of cbDialogValues + the order inside CBConfirm and confirmAsk.   CARD 29-qa-test-tooling-ux-locale-and-design-system/design-system */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pub = path.join(__dirname, '..', 'public');
const read = (rel) => fs.readFileSync(path.join(pub, rel), 'utf8').split('\r\n').join('\n');
const words = read('app/cb-words.js'), appHtml = read('app.html');
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };

/* ── a fake dialog whose fields read '' once the dialog has been taken off the page ── */
function fakeFields(state) {
  const live = (v) => ({ get value() { return state.gone ? '' : v; } });
  return [
    Object.assign({ id: 'day', type: 'date' }, live('2026-07-01')),
    { id: 'tick', type: 'checkbox', get checked() { return !state.gone; } },
    { name: 'pick', type: 'radio', value: 'a', checked: false },
    { name: 'pick', type: 'radio', value: 'b', get checked() { return !state.gone; } },
    Object.assign({ id: 'sel', type: 'select-one' }, live('x')),
    { type: 'text', value: 'nameless' }
  ];
}
const WANT = { day: '2026-07-01', tick: true, pick: 'b', sel: 'x' };

function sliceCbConfirm(src) {
  const a = src.indexOf('function cbDialogValues'), b = src.indexOf('function CBConfirm'), end = src.indexOf("openedAt = Date.now();\n}\n", b);
  assert.ok(a > 0 && b > a && end > b, 'could not locate cbDialogValues / CBConfirm in cb-words.js');
  return src.slice(a, end + 'openedAt = Date.now();\n}\n'.length).replace('var CONFIRM_BACKDROP_GRACE_MS', 'var _x');
}
function runCbConfirm(src, press) {
  const state = { gone: false }, got = [];
  const node = {
    style: {}, setAttribute() {}, addEventListener() {}, close() {}, showModal() {},
    remove() { state.gone = true; },
    querySelectorAll() { return fakeFields(state); },
    querySelector(sel) { return sel.indexOf('confirm-ok') > 0 ? ok1 : cancel1; }
  };
  const ok1 = {}, cancel1 = {};
  const ctx = { document: { getElementById: () => null, createElement: () => node, body: { appendChild() {} } }, esc: String, tx: (s) => s, Date, CONFIRM_BACKDROP_GRACE_MS: 600 };
  vm.createContext(ctx);
  vm.runInContext(sliceCbConfirm(src) + ';this.CBConfirm = CBConfirm;', ctx);
  ctx.CBConfirm('Q', 'body', 'OK', function (v) { got.push(arguments.length ? v : 'NOARG'); }, false, function () { got.push('CANCEL'); });
  (press === 'ok' ? ok1 : cancel1).onclick();
  return got;
}
function runConfirmAsk(src) {
  const a = src.indexOf('function confirmAsk('), end = src.indexOf('/**\n * ⭐ In-app PROMPT', a);
  assert.ok(a > 0 && end > a, 'could not locate confirmAsk in app.html');
  const state = { gone: false }, got = [], okBtn = {};
  const host = { querySelectorAll() { return fakeFields(state); } };
  const ctx = {
    UI: {}, esc: String, tx: (s) => s,
    modal() {}, closeModal() { state.gone = true; },
    document: { getElementById: (id) => (id === '_cfmok' ? okBtn : id === 'modalhost' ? host : null), querySelector: () => null }
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(src.indexOf('function cbDialogValues'), src.indexOf('/** how long a tap')) + src.slice(a, end) + ';this.confirmAsk = confirmAsk;', ctx);
  ctx.confirmAsk('Q', 'body', 'OK', function (v) { got.push(arguments.length ? v : 'NOARG'); });
  okBtn.onclick();
  return got;
}
const helperText = words.slice(words.indexOf('function cbDialogValues'), words.indexOf('/** how long a tap'));
const appWithHelper = (html) => helperText + html; /* confirmAsk calls the global cbDialogValues that cb-words.js provides */
const same = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

ok('CBConfirm: OK passes the values read before the dialog is removed', () => same(runCbConfirm(words, 'ok'), [WANT]));
ok('CBConfirm: Cancel calls onCancel and never onOk', () => same(runCbConfirm(words, 'cancel'), ['CANCEL']));
ok('confirmAsk: OK passes the values read before closeModal()', () => same(runConfirmAsk(appWithHelper(appHtml)), [WANT]));
ok('MUTANT: CBConfirm collecting AFTER the remove fails the proof', () => {
  const late = words.replace("var values = yes ? cbDialogValues(node) : null;", 'var values = null;').replace('    node.remove();\n    if (yes) onOk(values);', '    node.remove();\n    values = yes ? cbDialogValues(node) : null;\n    if (yes) onOk(values);');
  assert.notStrictEqual(late, words, 'mutant did not apply');
  assert.throws(() => same(runCbConfirm(late, 'ok'), [WANT]));
});
ok('MUTANT: confirmAsk that never collects fails the proof', () => {
  const none = appHtml.replace("const values = cbDialogValues(document.getElementById('modalhost'));", 'const values = undefined;');
  assert.notStrictEqual(none, appHtml, 'mutant did not apply');
  assert.throws(() => same(runConfirmAsk(appWithHelper(none)), [WANT]));
});
ok('a caller that ignores the argument keeps working', () => {
  assert.strictEqual(runCbConfirm(words, 'ok').length, 1);
  assert.strictEqual(runConfirmAsk(appWithHelper(appHtml)).length, 1);
});

/* ── source guard ── */
const P = require('@babel/parser');
const NAMES = /^(confirmAsk|CBConfirm|askConfirm|askDialog|ask)$/;
function walk(n, cb) { if (!n || typeof n.type !== 'string') return; cb(n); for (const k in n) { if (k === 'loc') continue; const v = n[k]; if (Array.isArray(v)) v.forEach((x) => walk(x, cb)); else if (v && typeof v.type === 'string') walk(v, cb); } }
/** the confirm calls whose inline onOk reads a box by an id the same call draws in its body */
function badCalls(code) {
  const out = [];
  let ast; try { ast = P.parse(code, { sourceType: 'script', errorRecovery: true, allowReturnOutsideFunction: true }); } catch (e) { return out; }
  walk(ast.program, (n) => {
    if (n.type !== 'CallExpression' || n.arguments.length < 4) return;
    const c = n.callee, nm = c.type === 'Identifier' ? c.name : (c.type === 'MemberExpression' && c.property.name) || '';
    if (!NAMES.test(nm) || !/Function/.test(n.arguments[3].type)) return;
    const body = code.slice(n.arguments[1].start, n.arguments[1].end), onOk = code.slice(n.arguments[3].start, n.arguments[3].end);
    const drawn = []; body.replace(/\bid\s*=\s*\\?["']([\w-]+)\\?["']|\bid:\s*["']([\w-]+)["']/g, (m, x, y) => drawn.push(x || y));
    const reads = []; onOk.replace(/(?:getElementById|\$|querySelector)\(\s*["'`]#?([\w-]+)["'`]/g, (m, id) => reads.push(id));
    const hit = reads.filter((id) => drawn.indexOf(id) >= 0);
    if (hit.length) out.push(code.slice(0, n.start).split('\n').length + ' reads ' + hit.join(','));
  });
  return out;
}
function scripts(file) {
  const src = read(file);
  if (!file.endsWith('.html')) return [{ code: src, line: 0 }];
  const out = []; const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(src))) out.push({ code: m[1], line: src.slice(0, m.index).split('\n').length });
  return out;
}
const files = []; (function w(d, rel) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const r = rel ? rel + '/' + f.name : f.name; if (f.isDirectory()) w(path.join(d, f.name), r); else if (/\.(js|html)$/.test(f.name)) files.push(r); } })(pub, '');
const WAITING = new Set();
ok('SOURCE GUARD: no confirm onOk reads a box its own dialog drew (they take the values argument)', () => {
  const found = [];
  for (const f of files) { if (WAITING.has(f)) continue; for (const s of scripts(f)) badCalls(s.code).forEach((x) => found.push(f + ':' + (s.line + Number(x.split(' ')[0])) + ' ' + x.split(' ').slice(1).join(' '))); }
  assert.deepStrictEqual(found, [], 'a confirm onOk reads a field inside its own dialog; the dialog is already gone, so it reads "". Use onOk(values) - values.<id>:\n  ' + found.join('\n  '));
});
ok('SOURCE GUARD proves itself: a planted onOk that reads its own box is flagged, one that takes values is not', () => {
  const planted = "confirmAsk('Q', '<input id=\"day\">', 'Go', function () { var d = document.getElementById('day').value; });";
  assert.strictEqual(badCalls(planted).length, 1);
  assert.strictEqual(badCalls("confirmAsk('Q', '<input id=\"day\">', 'Go', function (v) { var d = v.day; });").length, 0);
  assert.strictEqual(badCalls("CBConfirm('Q', '<input id=\"day\">', 'Go', function () { $('day'); });").length, 1);
});
console.log('confirm-values-before-close: ' + pass + ' passed');
