'use strict';
// UX-270 (25 Dec): Your business saves by itself. Leaving sends what waits and asks nothing; it asks only for what could not be saved, naming the field, and Discard then drops only that.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

/** the two real files in one page: the leave guard and the shop card's autosave, with one address box and a recorded question */
function page({ refuse = false, valid = true } = {}) {
  const sent = [], asked = [], cancel = { setAttribute() {} };
  const box = { id: 'pf_addr', value: '1 Old Street', defaultValue: '1 Old Street', checkValidity: () => valid, closest: () => null };
  const window = {
    tx: (words) => words, esc: (words) => String(words), val: () => box.value, UI: {}, SESSION: {}, setTimeout, clearTimeout, console,
    addEventListener() {}, document: { addEventListener() {}, getElementById: (id) => (id === 'pf_addr' ? box : null), querySelectorAll: () => [], querySelector: (selector) => (/label\[for="pf_addr"\]/.test(selector) ? { textContent: 'Address' } : /cb_confirm \[/.test(selector) ? cancel : null), documentElement: {} },
    CBConfirm: (title, body, ok, onOk, danger, onCancel) => asked.push({ body, ok, onOk, onCancel }),
    CBAction: { words: (failure) => failure.message }, CBRoles: { seatGate: () => '' }, CBOffline: { clearDraft() {} },
    api: async (name, options) => { sent.push(options.body); if (refuse) throw new Error('refused by the server'); return {}; }
  };
  window.window = window;
  vm.createContext(window);
  vm.runInContext(read('accounts-shell-unsaved.js'), window);
  vm.runInContext(read('cap-shop.js'), window);
  vm.runInContext(read('cap-shop-autosave.js'), window);
  vm.runInContext('window.CBUnsaved = CBUnsaved; CBUnsaved.form({ dirty: shopHasPending, save: shopFlushPending, flush: typeof shopRun === "function" ? shopFlushPending : undefined, discard: typeof shopDiscard === "function" ? shopDiscard : undefined, words: typeof shopUnsavedWords === "function" ? shopUnsavedWords : undefined })', window);
  const type = (text) => { box.value = text; window.shopOnChange({ target: box }); };
  let left = 0;
  const leave = async () => { window.CBUnsaved.leave(() => left++); await new Promise((done) => setTimeout(done, 30)); };
  return { window, box, sent, asked, type, leave, left: () => left };
}

(async () => {
  const saved = page();
  saved.type('2 New Street');
  await saved.leave();
  assert.strictEqual(saved.asked.length, 0, 'a page that saves by itself asks nothing when the save works');
  assert.strictEqual(saved.sent.length, 1, 'what waited is sent on leaving');
  assert.strictEqual(saved.left(), 1, 'and the person goes on');

  const refused = page({ refuse: true });
  refused.type('2 New Street');
  await refused.leave();
  assert.strictEqual(refused.asked.length, 1, 'a refused save asks');
  assert.ok(refused.asked[0].body.includes('Address is not saved.'), 'the question names the field: ' + refused.asked[0].body);
  assert.strictEqual(refused.asked[0].ok, 'Discard', 'Save cannot succeed, so the answers are Stay and Discard');
  assert.strictEqual(refused.left(), 0, 'nobody is moved before the answer');
  refused.asked[0].onOk();
  await new Promise((done) => setTimeout(done, 700));
  assert.strictEqual(refused.box.value, '1 Old Street', 'Discard puts the old words back');
  assert.strictEqual(refused.sent.length, 1, 'and nothing is sent after Discard');
  assert.strictEqual(refused.left(), 1);

  for (const [name, setup, typed] of [['an emptied box', {}, ''], ['a value the box calls invalid', { valid: false }, '04']]) {
    const unfinished = page(setup);
    unfinished.type(typed);
    await unfinished.leave();
    assert.strictEqual(unfinished.sent.length, 0, name + ' is not sent');
    assert.ok(unfinished.asked.length === 1 && unfinished.asked[0].body.includes('Address is not saved.'), name + ': the page asks and names it');
    unfinished.asked[0].onCancel();
    assert.strictEqual(unfinished.box.value, typed, name + ': Stay keeps what was typed');
  }

  /* one vault save sends every moved row: a row that failed before is saved by the next one, so leaving asks nothing */
  const vault = page();
  let deny = true;
  vault.window.vaultSaveQuiet = async () => { if (deny) throw new Error('refused by the server'); return true; };
  const change = async (id) => { vault.window.shopOnChange({ target: { id, value: 'x', defaultValue: '', closest: () => true } }); await vault.window.shopFlushPending(); };
  await change('vault_a');
  assert.ok(vault.window.shopHasPending(), 'a refused vault row is pending');
  deny = false;
  await change('vault_b');
  await vault.leave();
  assert.strictEqual(vault.asked.length, 0, 'A failed, B saved: leaving asks nothing');
  assert.strictEqual(vault.left(), 1);
  console.log('shop-autosave-leave: ok');
})().catch((failure) => { console.log('FAIL ' + failure.message); process.exit(1); });
