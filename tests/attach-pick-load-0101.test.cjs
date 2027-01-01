'use strict';
// COV-LOAD-0101: attach-pick.js loaded WHOLE under its real absolute path (the two other checks join its text with attach-ui.js and eval it, so no run ever counted the file).
// Answers worked by hand from the file's own rules: the cap is 6 MB = 6,291,456 bytes; an empty file is refused.
// Map cell: area 14 web_module public/app/attach-pick.js, column tested.
// CARD 14-accounting/ledger-accounts-day-book-entries-reverse
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'public', 'app', 'attach-pick.js');
const said = [];
const made = [];
function picker() {
  const input = { style: {}, on: {}, files: [], removed: 0, clicked: 0,
    addEventListener(type, fn) { this.on[type] = fn; }, remove() { this.removed++; }, click() { this.clicked++; } };
  made.push(input);
  return input;
}
const box = {
  toast: (words) => said.push(words),
  document: { createElement: picker, body: { appendChild() {} } },
  FileReader: class {
    readAsDataURL(chosen) {
      if (chosen.broken) { this.onerror(); return; }
      this.result = 'data:text/plain;base64,' + chosen.base64;
      this.onload();
    }
  },
};
vm.createContext(box);
vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });

assert.strictEqual(box.cbAttachSize(0), '0 B');
assert.strictEqual(box.cbAttachSize(1023), '1023 B');
assert.strictEqual(box.cbAttachSize(1024), '1 KB');
assert.strictEqual(box.cbAttachSize(1048576), '1.0 MB');
assert.strictEqual(box.cbAttachAccept(null), false);
assert.strictEqual(box.cbAttachAccept({ name: 'a.pdf', size: 6291456 }), true, 'exactly the cap');
assert.strictEqual(box.cbAttachAccept({ name: 'b.pdf', size: 7340032 }), false);
assert.strictEqual(box.cbAttachAccept({ name: 'c.jpg', size: 0 }), false);
assert.deepStrictEqual(said, ['"b.pdf" is 7.0 MB — the limit is 6.0 MB. Send a smaller copy.', '"c.jpg" is empty']);

(async () => {
  assert.strictEqual(await box.cbAttachB64({ base64: 'aGVsbG8=' }), 'aGVsbG8=', 'the data: prefix is taken off');
  await assert.rejects(box.cbAttachB64({ broken: true }), /Could not read that file/);

  const chosen = box.cbAttachChoose();
  const first = made[0];
  assert.strictEqual(first.type, 'file');
  assert.strictEqual(first.clicked, 1);
  first.files = [{ name: 'slip.jpg' }];
  first.on.change();
  first.on.cancel(); /* a second event after the choice changes nothing */
  assert.strictEqual((await chosen).name, 'slip.jpg');
  assert.strictEqual(first.removed, 1);

  const left = box.cbAttachChoose();
  made[1].on.cancel();
  assert.strictEqual(await left, null);
  console.log('attach-pick-load-0101: 16 answers, all as worked');
})().catch((error) => { console.error(error); process.exit(1); });
