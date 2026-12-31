/* tests/remind-no-thread-words.test.cjs — FIN-249 (30 Dec 2026): a bill typed in Accounts says nothing can be sent from here, never that the customer sees the words, and the words can be copied. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-remind.js'), 'utf8');
const note = {}, box = { value: 'Hello Asha, a reminder.', select() { this.selected = true; } };
const sb = {
  tx: (s) => s, txf: (s) => s, esc: (s) => String(s).replace(/"/g, '&quot;'), escJs: String, shopDay: () => 'day', bkToday: () => '2026-10-20', bkBillNo: () => 'B1', bkMoney: () => 'A$10.00', bkMountAttribute: () => '',
  encodeURIComponent, navigator: {}, document: { getElementById: (id) => (id === 'remind_words' ? box : id === 'remind_note' ? note : null) }
};
vm.createContext(sb);
vm.runInContext(src, sb);
const html = sb.bkRemindBody({ party_id: 'p1', phone: '', bill: { due_minor: 1000, due_date: '2026-10-01' }, currency: 'AUD' }, box.value);
assert.ok(html.includes('Nothing can be sent from here for this bill.'), 'it says so');
assert.ok(!/message thread/.test(html), 'in the shopkeeper\'s words, not ours');
assert.ok(!/sees this/.test(html), 'it never says the customer sees it');
assert.ok(html.includes('data-testid="remind_copy"'), 'the words can be copied');
(async () => {
  let kept = null;
  sb.navigator.clipboard = { writeText: async (text) => { kept = text; } };
  await sb.bkRemindCopy();
  assert.strictEqual(kept, box.value);
  assert.strictEqual(note.innerHTML, 'Copied');
  delete sb.navigator.clipboard;
  await sb.bkRemindCopy();
  assert.ok(box.selected && note.innerHTML === 'Select it and copy', 'with no clipboard the words are selected and it says so');
  console.log('remind-no-thread-words: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
