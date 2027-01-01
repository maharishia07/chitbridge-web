'use strict';
/**
 * tests/write-door-receipts.test.cjs — PATTERN P-N "silent outcome" (PATTERNS-2026-11-29): a write that answers ok with nothing changed, or a refusal with no words, leaves the person guessing.
 * OWNS      the table of the circle's WRITE DOORS in the web (bank accept, bank sign-off, bank re-open, the bank post, a month's re-open, an entry save, an entry reversal (the contra), the bank lock move) and the RECEIPT each must give:
 *           a success sentence (toast / outcome / the saved screen) AND the refusal in words (the api's own reason, or a catalogue sentence). Plus the list of SILENT EXITS in each door (a `return` with nothing said before it),
 *           every one with a verdict. The list only shrinks: a new silent exit fails; a listed one that is gone fails (delete its line).
 * CALLED BY .github/workflows/ci.yml (offline guards) · node tests/write-door-receipts.test.cjs
 * FLOW      each door's function text (+ the helpers it names in `via`) ──▶ success and refusal receipts present? ──▶ every bare return compared with SILENT_EXITS
 * CARD      capability/patterns · PM/sim-year/PATTERNS-2026-11-29.md (P-N) · the helper: CBAction.run (accounts-shell.js: "no silent success, no silent failure") · scripts/action-state-sweep.cjs lists every writing control, this guard checks the circle's doors for the receipt
 * FAILS WHEN  a circle write door loses its success sentence or its refusal words; a new `return` with nothing said is added to a door. A door that is not in this table is not guarded: add it here when a new circle write door is built.
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; } };

const SAID = /toast|peBad|peOk|textContent|bkWhy|onFail|\bsay\(|refusals/;
const FN = (name) => new RegExp('^\\s*(async )?function ' + name + '\\(');
function fnLines(dir, file, name) {
  const lines = fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/);
  const i = lines.findIndex((l) => FN(name).test(l));
  if (i < 0) return null;
  let j = i + 1;
  while (j < lines.length && !/^(async )?function \w+\(/.test(lines[j])) j++;
  return lines.slice(i, j);
}
/** every `return` in the function with nothing said (toast, words on the screen, a refusal) on it or the two lines before it */
function silentExits(dir, file, name) {
  const body = fnLines(dir, file, name);
  assert.ok(body, file + ': ' + name + ' is gone (the door moved: update this table)');
  return body.filter((l, k) => /\breturn( false| null| void 0)?;?\s*$|\) return;|\) return false;|return void/.test(l) && !SAID.test(body.slice(Math.max(0, k - 2), k + 1).join(' '))).map((l) => l.trim().replace(/\s+/g, ' ').slice(0, 100));
}
/* the doors of the circle: where it is, what it must say on success and on refusal, and the silent exits known (text -> verdict) */
const DOORS = [
  { door: 'bank accept', file: 'cap-bank-rows.js', fn: 'bankAccept', via: [['cap-bank.js', 'bkbStep']], ok: /toast\(tx\('Accepted/, bad: /toast\(tx\(next\.why\)\)|toast\(bkbActRefusal\(\)\)/,
    exits: { 'return;': 'FINE: the line is not accepted when bkbStep said why (toast of the engine reason) or no account is open (no button is drawn)', 'if (!bkbBound()) return false;': 'FINE: no account open, so the Accept button is not drawn' } },
  { door: 'bank sign-off', file: 'cap-bank-store.js', fn: 'bankStoreSignOff', ok: /outcome:[^]*toast\(tx\('Signed off\./, bad: /failed: tx\(/, exits: {} },
  { door: 'bank re-open a sign-off', file: 'cap-bank-home.js', fn: 'bankHomeReopen', ok: /peOk\('bks_out'/, bad: /peBad\('bks_out'/, exits: { "if (!account || !signoffSeq || typeof bkReasonDialog !== 'function') return;": 'FINE: a button with no account or sign-off id is not drawn (bkhReopenHtml); not reachable by a person' } },
  { door: 'bank lock: reopen a locked month from the bank page', file: 'cap-bank-sheet-lock.js', fn: 'bkshReopenGo', ok: /closeModal|bkshLockRepaint|toast\(/, bad: /bkWhy\(failure/, exits: {} },
  { door: 'bank lock: post in the next month (park the line)', file: 'cap-bank-sheet-lock.js', fn: 'bkshLockMove', ok: /bkshLockRepaint\(\)/, bad: /./, exits: { 'if (!BKSH.ctl) return;': 'FINE: the band that draws the button needs the same controller' } },
  { door: 'bank post (add the lines to the books)', file: 'cap-bank-post.js', fn: 'post', ok: /posted|entry_no/, bad: /why/, exits: {
    'return null;': 'FINE: post.many falls back to one line at a time (logged by cbQuiet); the lines are still posted and each says its own result',
    'if (!Array.isArray(results) || results.length !== items.length) return null;': 'FINE: the same fallback, one line at a time' } },
  { door: 'month lock: open / close a month', file: 'cap-books-lock.js', fn: 'bkLockDo', ok: /outcome:/, bad: /failed: tx\(/, exits: { "if (bkLockIsOpening(what) && !node.trim()) return; /* the reason is asked in bkLockReopen, beside the button that sends it */": 'FINE: bkReasonGo says "Say why" in the dialog before it ever calls this' } },
  { door: 'entry save', file: 'cap-entry.js', fn: 'enSaveWrite', ok: /ENTRY_SHEET\.saved = reply/, bad: /refusals:/, exits: {} },
  { door: 'entry save (the press)', file: 'cap-entry.js', fn: 'enSave', via: [['cap-entry-preview.js', 'enSaveAgreed']], ok: /enSaveWrite/, bad: /./, exits: { 'if (!enCanSave() || !ENTRY_SHEET.ev) return;': 'FINE: Save is drawn disabled with the reason (enCanSave); the press cannot happen', 'if (!(await enSaveAgreed())) return;': 'FINE: the person answered No to a question (a bill that seems duplicated, a money promise, an adviser\'s post); nothing was meant to happen' } },
  { door: 'entry reversal (the contra entry)', file: 'cap-entry.js', fn: 'enReverseSend', ok: /enReversed\(id, reply/, bad: /toast\(bkWhy\(failure/, exits: { 'if (enReverseHeld(reply, fromSheet)) return;': 'FINE: enReverseHeld says the held-for-OK words itself' } },
  { door: 'entry reversal (the press)', file: 'cap-entry.js', fn: 'enReverse', ok: /enReverseSend/, bad: /./, exits: { 'if (!id) return;': 'FINE: a row without an entry id draws no Reverse button' } }
];
const norm = (x) => x.trim().replace(/\s+/g, ' ').slice(0, 100);
DOORS.forEach((d) => {
  d.exits = Object.fromEntries(Object.entries(d.exits).map(([k, v]) => [norm(k), v]));
  const all = [fnLines(APP, d.file, d.fn)].concat((d.via || []).map((v) => fnLines(APP, v[0], v[1])));
  const text = all.map((l) => (l || []).join('\n')).join('\n');
  t(d.door + ': the door is where the table says (' + d.file + ' ' + d.fn + ')', () => assert.ok(all[0] && all.every(Boolean)));
  t(d.door + ': says what happened on success', () => assert.ok(d.ok.test(text), 'no success receipt matching ' + d.ok));
  t(d.door + ': says why on refusal', () => assert.ok(d.bad.test(text), 'no refusal words matching ' + d.bad));
  const found = silentExits(APP, d.file, d.fn).concat((d.via || []).flatMap((v) => silentExits(APP, v[0], v[1])));
  t(d.door + ': no NEW silent exit (say why, or list it with a verdict)', () => assert.deepStrictEqual(found.filter((x) => !(x in d.exits)), []));
  t(d.door + ': no listed silent exit is gone (delete its line)', () => assert.deepStrictEqual(Object.keys(d.exits).filter((x) => !found.includes(x.replace(/\s+/g, ' ').slice(0, 100)) && !found.includes(x)), []));
  t(d.door + ': every listed exit has a verdict', () => Object.values(d.exits).forEach((v) => assert.ok(/^(FINE|SAME FAULT|COVERED BY PR #\d+): ?\S/.test(v))));
});
/* hostile: the scan must see a silent exit, and must not flag one that says why */
t('hostile: a bare return is seen, a return after a toast is not', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pn-'));
  fs.writeFileSync(path.join(dir, 'x.js'), "async function door(btn) {\n  if (!ready) return;\n  if (!ok) return toast('why');\n  await api('x');\n}\nfunction other() {}\n");
  assert.deepStrictEqual(silentExits(dir, 'x.js', 'door'), ['if (!ready) return;']);
  fs.rmSync(dir, { recursive: true, force: true });
});
console.log(process.exitCode ? 'write-door-receipts FAILED' : 'write-door-receipts ok (' + pass + ' checks; ' + DOORS.length + ' doors; ' + DOORS.reduce((n, d) => n + Object.keys(d.exits).length, 0) + ' silent exits listed, all FINE)');
