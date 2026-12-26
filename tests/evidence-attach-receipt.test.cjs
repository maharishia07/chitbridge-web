/**
 * evidence-attach-receipt.test.cjs — S1 (b887): the Evidence sheet of a Day book entry carries "Attach receipt" (CMP063-B03) only for a seat that may attach, and the server's exact-copy note (evidence.duplicate), both painted, never computed.
 * Proves: no control without cfg.mayAttach · the control for a seat that may · the note carries the server's words and the other entry's number · a press runs cfg.attach(entry), repaints (cfg.after) and closes · a refusal is shown in the server's words and nothing repaints.
 * Run: node tests/evidence-attach-receipt.test.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { pageText } = require('../e2e/lib/page-text.cjs');
const vm = require('vm');
let pass = 0, fail = 0;
const ok = (n, c, w) => { if (c) { pass++; console.log('   ok   ' + n); } else { fail++; console.log('   FAIL ' + n + (w ? '\n          ' + w : '')); } };
const made = [];
function node() {
  const n = { attrs: {}, listeners: {}, innerHTML: '', textContent: '', closed: false, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, getAttribute(k) { return this.attrs[k]; }, hasAttribute(k) { return k in this.attrs; }, addEventListener(t, f) { this.listeners[t] = f; }, querySelector() { return out; }, showModal() {}, close() { this.closed = true; }, remove() {}, focus() {}, appendChild() {} };
  made.push(n);
  return n;
}
const out = node();
const doc = { createElement: () => node(), head: { appendChild() {} }, body: { appendChild() {} }, addEventListener() {} };
const sandbox = { globalThis: null, document: doc, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') };
sandbox.globalThis = sandbox; sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-evidence.js'), 'utf8'), sandbox);
const entry = (extra) => ({ entry_id: 'e1', entry_no: 'J-0001', evidence: Object.assign({ doc: null, files: [], count: 0, flag: null }, extra) });
const sheet = (cfg, e) => { const c = sandbox.CBEvidence.use(Object.assign({ raw: () => Promise.resolve({ ok: true }) }, cfg)); return c.sheet(e, {}); };

let d = sheet({}, entry());
ok('no seat function: no Attach receipt control', d && !/data-ev-attach/.test(d.innerHTML));
d = sheet({ mayAttach: () => false, attach: () => Promise.resolve({}) }, entry());
ok('a seat that may not (auditor, firm, view-only): no control', !/data-ev-attach/.test(d.innerHTML));
let repainted = 0;
d = sheet({ mayAttach: () => true, attach: () => Promise.resolve({ id: 'f1' }), after: () => { repainted++; } }, entry());
ok('a seat that may: the control, coded CMP063-B03, worded Attach receipt', /data-cbsid="CMP063-B03"/.test(d.innerHTML) && /Attach receipt/.test(d.innerHTML) && /data-ev-attach/.test(d.innerHTML));
ok('no note when the server sent none', !/ev-duplicate/.test(d.innerHTML));
const press = (dialog, outNode) => dialog.listeners.click({ target: { closest: () => ({ hasAttribute: (k) => k === 'data-ev-attach', getAttribute: () => null }) } });
press(d);
setImmediate(() => {
  ok('a press attaches, repaints the Day book and closes the sheet', repainted === 1 && d.closed === true, JSON.stringify({ repainted, closed: d.closed }));
  let again = 0;
  const e2 = sheet({ mayAttach: () => true, attach: () => Promise.reject(new Error('Only a JPEG, PNG or PDF can be attached.')), after: () => { again++; } }, entry());
  press(e2);
  setImmediate(() => {
    ok('a refusal is shown in the server\'s words; nothing repaints; the sheet stays', out.textContent === 'Only a JPEG, PNG or PDF can be attached.' && again === 0 && e2.closed === false, out.textContent);
    const twin = sheet({}, entry({ count: 1, files: [{ id: 'f', name: 'r.png', size: 10 }], duplicate: { entry_id: 'e9', entry_no: 'J-0009', note: 'Check: same file as entry J-0009' } }));
    ok('the exact-copy note is the server\'s sentence, for any seat', /data-testid="ev-duplicate"/.test(twin.innerHTML) && /same file as entry J-0009/.test(twin.innerHTML));
    let held = 0;
    const e3 = sheet({ mayAttach: () => true, attach: () => Promise.resolve({ id: 'f1', already: true }), after: () => { held++; } }, entry());
    press(e3);
    setImmediate(() => ok('the same file again: the sheet says it is already there, nothing repaints and it stays', out.textContent === 'This file is already on this entry.' && held === 0 && e3.closed === false, out.textContent));
    const own = sheet({}, entry({ count: 1, files: [{ id: 'f', name: 'r.png', size: 10, added_by: { name: 'Harbour Accounts', firm: 'Harbour Accounts' } }] }));
    ok('a firm signing in as itself is named once', /Added by Harbour Accounts(?!, Harbour)/.test(own.innerHTML));
    const stamped = sheet({}, entry({ count: 1, files: [{ id: 'f', name: 'r.png', size: 10, added_by: { name: 'Meera', firm: 'Harbour Accounts' } }] }));
    ok('a file the firm added says who and which firm', /Added by Meera, Harbour Accounts/.test(stamped.innerHTML));
    ok('a file with no such word says nothing of who', !/Added by/.test(twin.innerHTML));
    let sent = null;
    sandbox.cbAttachChoose = () => Promise.resolve({ name: 'receipt.pdf', type: 'application/pdf' });
    sandbox.cbAttachAccept = () => true;
    sandbox.cbAttachB64 = () => Promise.resolve('JVBERg==');
    sandbox.CBEvidence.upload({ entry_id: 'e1' }, (body) => { sent = body; return Promise.resolve({ id: 'f2' }); }).then((done) => {
      ok('the one upload sends the entry, the name, the type and the bytes, and hands back the answer', JSON.stringify(sent) === JSON.stringify({ entry_id: 'e1', name: 'receipt.pdf', mime: 'application/pdf', data_base64: 'JVBERg==' }) && done.id === 'f2', JSON.stringify(sent));
      sent = null;
      sandbox.cbAttachChoose = () => Promise.resolve(null);
      return sandbox.CBEvidence.upload({ entry_id: 'e1' }, () => { sent = 1; });
    }).then((done) => {
      ok('nothing picked: nothing is sent', done === null && sent === null);
      const marks = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-grant-marks.js'), 'utf8');
      const acting = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-acting.js'), 'utf8');   /* the one decider of "is this seat an adviser" */
      ok('the firm view attaches through the same upload, and only for an adviser', /CBEvidence\.upload\(entry/.test(marks) && /function firmMayAttach\(\) \{\s*return root\.CBBooksActing\.isAdviser\(\);/.test(marks) && /function isAdviser\(\) \{[^}]*context\.role === 'adviser'/.test(acting));
      ok('network.html loads the picker before the chips', /attach-pick\.js"><\/script><script src="\/app\/cap-evidence\.js/.test(pageText('network.html')));
      /* TWO UPLOADS, held together until the shop Day book moves to CBEvidence.upload: cap-books.js bkAttachToEntry (the shop) and CBEvidence.upload with firmAttach (the firm). One changing alone goes red. */
      const text = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').replace(/\r\n/g, '\n');
      const body = (src, from) => { const at = src.indexOf(from); return at < 0 ? '' : src.slice(at, src.indexOf('\n' + from.match(/^ */)[0] + '}\n', at) + 1); };
      const shop = body(text('cap-books.js'), 'function bkAttachToEntry('), shared = body(text('cap-evidence.js'), '  function upload('), firm = body(marks, '  function firmAttach(');
      const route = (src) => (src.match(/'[^']*\/api\/books\/evidence'/) || [''])[0];
      const keys = (src) => ((src.match(/\{ entry_id: entry\.entry_id,[^}]*\}/) || [''])[0]).replace(/\s+/g, ' ');
      const limits = (src) => ['cbAttachChoose', 'cbAttachAccept', 'cbAttachB64'].filter((fn) => src.indexOf(fn + '(') >= 0).join();
      ok('two uploads: the same route', route(shop) === "'/api/books/evidence'" && route(firm) === route(shop), route(shop) + ' | ' + route(firm));
      ok('two uploads: the same body keys and values', keys(shop) !== '' && keys(shop) === keys(shared), keys(shop) + ' | ' + keys(shared));
      ok('two uploads: the same picker, size and type check and encoding', limits(shop) === 'cbAttachChoose,cbAttachAccept,cbAttachB64' && limits(shared) === limits(shop), limits(shop) + ' | ' + limits(shared));
      const evidence = text('cap-evidence.js');
      ok('two uploads: one place says the file is already there, and neither upload has words of its own', evidence.split('This file is already on this entry.').length === 2 && /done\.already/.test(evidence) && !/already on this entry/i.test(shop + firm) && /return j;/.test(shop), '');
      console.log('\n   ' + pass + ' passed, ' + fail + ' failed');
      process.exit(fail ? 1 : 0);
    });
  });
});
