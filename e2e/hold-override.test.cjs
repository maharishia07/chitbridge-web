/**
 * hold-override.test.cjs — FIN-126 (DECISIONS 16 Nov 2026): the owner ends an auditor's hold on a bill with a reason; the auditor accepts it or raises it again.
 * OWNS      the proof, on the real functions (vm sandbox), of cap-books-override.js and the lines of cap-books.js, cap-books-needs.js, cap-mark.js and cap-mark-sheet.js that serve it
 * CALLED BY .github/workflows/ci.yml (Offline guards; to be enrolled by the lane that runs it). No browser, no network.
 *   node e2e/hold-override.test.cjs
 * CASES     1 owner, another business's hold: the question, then one write with the reason · 2 the owner's own hold: the server's no, in words, nothing sent · 3 a seat with no right: the same · 4 an older api without the verdict
 *           5 empty reason: nothing sent (the one reason dialog) · 6 the server refuses the write: nothing claims success, the bills are read again · 7 the auditor: Check opens the mark's sheet; the bills are read again only when the mark moved
 *           8 the owner sees no Check button on an overridden bill · 9 the one mark control never says "Changed by" about the override it was asked to write, and still says it when another mark came back
 *           10 the reason is the owner's words, not the reviewer's · 11 the reason is a chip, a filter and a word on the bill
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { liftFns, loadScript } = require('./lib/lift-fn.cjs');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

let checks = 0, failures = 0;
const ok = (condition, what) => { checks++; if (!condition) failures++; console.log((condition ? '  ok   ' : '  FAIL ') + what); };
const tick = () => new Promise((resolve) => setImmediate(resolve));
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => values[key]);

const WHY = 'You can override a hold the auditor put on this entry, and only while it is on hold. Say why.';
const heldBill = (verdict) => ({
  ref: 'B-7', bill_no: 'B-7', entry_id: 'e7', date: '2026-12-02', status: 'unpaid', reasons: ['held'], why: 'held', action: 'release',
  mark: { class: 'hold', kind: 'on_hold', by_name: 'Priya (auditor)', at: '2026-12-20', actions: Object.assign({ set: { ok: false } }, verdict ? { set_kinds: { overridden: verdict } } : {}) }
});

/** the page around the override: what was asked, sent, said and read again is written down */
function pageWith(bill, options) {
  const seen = { asked: [], sent: [], said: [], reads: 0, sheets: [] };
  const rows = { [bill.entry_id]: bill.mark };
  const marks = {
    row: (id) => rows[id] || null,
    mayCheck: () => !!(options && options.auditor),
    set: (id, kind, note) => { seen.sent.push({ id, kind, note }); return Promise.resolve((options && options.answer) || { ok: true }); },
    sheet: (id, given) => { const heard = {}; seen.sheets.push({ id, given, close: () => heard.close && heard.close() }); return { el: { addEventListener: (name, fn) => { heard[name] = fn; } } }; }
  };
  const box = vm.createContext({
    tx: (text) => text, txf: fill, esc: (text) => String(text), escJs: (text) => String(text), bkDate: () => '02 Dec 2026', cbIsRawId: () => false,
    bkMarkControl: () => marks, bkPbSet: () => { seen.reads++; }, booksDuesLoad: () => Promise.resolve(), toast: (text) => seen.said.push(text),
    bkReasonDialog: (question) => seen.asked.push(question), bkMountAttribute: () => '', bkSetTermsLink: () => '', CBConfirm: () => { throw new Error('the plain Release question must not open here'); },
    BK_NEED: { held: ['on hold', 'Release'], overridden: ['waiting for the auditor', 'Check'] }
  });
  vm.runInContext(liftFns('public/app/cap-books.js', ['bkBillTitle', 'bkHeldBy', 'bkAskRelease', 'bkNeedAction']) + '\n' + app('cap-books-override.js'), box);
  return { box, seen, rows };
}

async function bills() {
  const owner = pageWith(heldBill({ ok: true, why: null }));
  owner.box.bkAskRelease('p1', heldBill({ ok: true, why: null }));
  ok(owner.seen.asked.length === 1 && owner.seen.sent.length === 0, '1 the owner is asked once, and nothing is sent before the answer');
  ok(/B-7/.test(owner.seen.asked[0].title) && /Priya \(auditor\)/.test(owner.seen.asked[0].caution), '1 the question names the bill and who put it on hold');
  await owner.seen.asked[0].go('Paid by agreement');
  ok(JSON.stringify(owner.seen.sent) === JSON.stringify([{ id: 'e7', kind: 'overridden', note: 'Paid by agreement' }]), '1 one write: overridden, with the reason: ' + JSON.stringify(owner.seen.sent));
  ok(owner.seen.reads === 1, '1 the bills are read again');

  for (const [name, verdict, words] of [['2 own hold', { ok: false, why: WHY }, WHY], ['3 no right', { ok: false, why: WHY }, WHY], ['4 older api', null, 'Ask them to release it.']]) {
    const refused = pageWith(heldBill(verdict));
    refused.box.bkAskRelease('p1', heldBill(verdict));
    ok(refused.seen.asked.length === 0 && refused.seen.sent.length === 0, name + ': no question, nothing sent');
    ok(refused.seen.said.length === 1 && /Held by Priya \(auditor\)/.test(refused.seen.said[0]) && refused.seen.said[0].includes(words), name + ': says who holds it and why not: ' + refused.seen.said[0]);
    ok(!/undefined|null/.test(refused.seen.said[0]), name + ': no hole in the sentence');
  }

  const refusedLate = pageWith(heldBill({ ok: true, why: null }), { answer: { ok: false } });
  await refusedLate.box.bkSendOverride('p1', heldBill({ ok: true }), refusedLate.box.bkMarkControl(), 'Reason');
  ok(refusedLate.seen.reads === 1 && refusedLate.seen.said.length === 0, '6 the server refused the write: the page claims nothing itself and reads the bills again');
}

/** 5: the ONE reason dialog keeps an empty or blank reason */
function emptyReason() {
  for (const typed of ['', '   ']) {
    const out = { textContent: '' }, sent = [];
    const box = vm.createContext({
      document: { getElementById: (id) => (id === 'lk_why' ? { value: typed } : out) }, CBLockWords: { reasonWords: () => 'Say why' },
      closeModal: () => sent.push('closed'), BK: { reasonGo: () => sent.push('sent') }
    });
    vm.runInContext(liftFns('public/app/cap-books-lock.js', ['bkReasonGo']) + '\nbkReasonGo();', box);
    ok(sent.length === 0 && out.textContent === 'Say why', '5 a reason of ' + JSON.stringify(typed) + ' is not sent, the dialog stays and says so');
  }
}

/** 7 and 8: the auditor's Check, and the owner who has none */
function auditorSide() {
  const bill = Object.assign(heldBill(null), { reasons: ['overridden'], why: 'overridden', action: 'accept', mark: { class: 'clear', kind: 'overridden', note: 'Paid by agreement', by_name: 'Owner' } });
  const owner = pageWith(bill), auditor = pageWith(bill, { auditor: true });
  ok(owner.box.bkNeedAction('p1', bill, 'supplier') === '', '8 the owner sees no Check button');
  owner.box.bkOpenAccept('p1', bill, null);
  ok(owner.seen.sheets.length === 0, '8 and no sheet opens for the owner');
  ok(/bill-act-B-7/.test(auditor.box.bkNeedAction('p1', bill, 'supplier')), '7 the auditor gets the button');
  auditor.box.bkOpenAccept('p1', bill, null);
  auditor.seen.sheets[0].close();
  ok(auditor.seen.reads === 0, '7 closed without an answer: nothing is read again');
  for (const kind of ['checked', 'on_hold', 'query']) {
    const answered = pageWith(bill, { auditor: true });
    answered.box.bkOpenAccept('p1', bill, null);
    answered.rows.e7 = { kind };
    answered.seen.sheets[0].close();
    ok(answered.seen.reads === 1, '7 answered with ' + kind + ': the bills are read again once');
  }
}

/** 9: the real mark control; `back` is the mark the server answers */
async function markControl(back) {
  const said = [];
  const page = loadScript('public/app/cap-mark-sheet.js', { esc: (text) => String(text), tx: (text) => text, toast: (text) => said.push(text), cbQuiet: () => {} });
  vm.runInContext(app('cap-mark.js'), page);
  const mark = Object.assign({ subject_id: 'e7', by_name: 'Somebody' }, back), sent = [];
  const control = page.CBMark.use({ adopter: 'acc.audit', transport: (method, url, body) => { if (method === 'POST') sent.push(body); return Promise.resolve({ marks: [mark] }); } });
  await control.set('e7', 'overridden', 'Paid by agreement', null);
  await tick();
  return { said, sent, row: control.row('e7') };
}

async function marks() {
  const own = await markControl({ class: 'clear', kind: 'overridden' });
  ok(own.sent.length === 1 && own.sent[0].kind === 'overridden' && own.sent[0].note === 'Paid by agreement', '9 the one write carries the word and the reason');
  ok(own.said.length === 0, '9 the override that came back is not called a change by somebody: ' + JSON.stringify(own.said));
  const other = await markControl({ class: 'hold', kind: 'on_hold' });
  ok(other.said.length === 1 && /Somebody/.test(other.said[0]), '9 a hold raised again meanwhile is still said');
  const checked = await markControl({ class: 'clear', kind: 'checked' });
  ok(checked.said.length === 1, '9 checked by the auditor meanwhile: said too, though it is of the same class');
}

/** 10: whose words the sheet's first line is */
function whoseWords() {
  const box = vm.createContext({});
  vm.runInContext(liftFns('public/app/cap-mark-sheet.js', ['leadOf'], '  ') + '\nthis.leadOf = leadOf;', box);
  const lead = (kind, maySet) => box.leadOf({ kind, note: 'n', by_name: 'x' }, maySet).mine;
  ok(lead('overridden', true) === false && lead('overridden', false) === true, '10 an override: the owner\'s own words, never the auditor\'s');
  ok(lead('query', true) === true && lead('query', false) === false, '10 a question: the auditor\'s, as before');
}

/** 11: the word in the lists */
function words() {
  const source = app('cap-books-needs.js'), box = vm.createContext({});
  vm.runInContext(source.match(/^var BK_NEED = \{[\s\S]*?\n\};$/m)[0].replace('CB_SAID.disputeCount', "'disputed'") + '\n' + source.match(/^var BK_NEED_ORDER = .*;$/m)[0], box);
  ok(box.BK_NEED_ORDER.join() === 'disputed,query,held,overridden,no_tax_invoice,no_terms,overdue', '11 the order is the server\'s (api lib/books-needs.js KINDS): ' + box.BK_NEED_ORDER.join());
  ok(box.BK_NEED_ORDER.every((kind) => box.BK_NEED[kind] && box.BK_NEED[kind].every(Boolean)), '11 every reason has its word, its action and its rule');
  ok(/overridden: 'Waits for the auditor'/.test(app('cap-books.js')), '11 the bill\'s Status says it');
}

(async () => {
  await bills();
  emptyReason();
  auditorSide();
  await marks();
  whoseWords();
  words();
  console.log(checks + ' checks, ' + failures + ' failed');
  if (failures) process.exit(1);
})().catch((failure) => { console.error(failure); process.exit(1); });
