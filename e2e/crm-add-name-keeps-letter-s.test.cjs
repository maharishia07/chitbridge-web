'use strict';
/* CRM-264 (walk on sit-au, 10 Dec 2026): the Add party sheet stored "Example Cu tomer Pty Ltd" because addDoors collapsed spaces with /s+/g (the letter s) not /\s+/g.
   Drives the real sheet in node: open with a typed name, press the local add, read the name the add door was sent. Run: node tests/crm-add-name-keeps-letter-s.test.cjs */
const assert = require('assert');
const sent = [];
const node = () => ({ value: '', innerHTML: '', focus() {}, addEventListener(type, fn) { node.clicks = node.clicks || {}; node.clicks[type] = fn; }, closest: () => node.sheet });
node.sheet = { addEventListener(type, fn) { node.press = fn; } };
globalThis.document = { getElementById: () => node(), querySelectorAll: () => [], querySelector: () => null };
globalThis.ui = { dialog() {} };
globalThis.esc = (text) => String(text);
globalThis.tx = (text) => text;
globalThis.closeModal = () => {};
globalThis.toast = () => {};
globalThis.api = async (name, args) => { sent.push({ name, body: args && args.body }); return name === 'custAdd' ? { customer: { customer_list_id: 'c1', name: args.body.name } } : { parties: [] }; };
const add = require(__dirname + '/../public/app/cap-crm-add.js');

(async () => {
  for (const typed of ['Customer Supplies Pty Ltd', '  Customer   Supplies  Pty Ltd ']) {
    sent.length = 0;
    add.open({ q: typed, role: 'customer', found: false });
    const control = { getAttribute: (key) => (key === 'data-pa' ? 'local' : null) };
    await node.press({ target: { closest: () => control } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const call = sent.filter((one) => one.name === 'custAdd')[0];
    assert(call, 'the add door was called');
    assert.strictEqual(call.body.name, 'Customer Supplies Pty Ltd', 'the name reads back unchanged, letter s kept, spaces collapsed: ' + JSON.stringify(call.body.name));
  }
  console.log('  ok  CRM-264: "Customer Supplies Pty Ltd" reaches the add door unchanged (typed plain and with stray spaces)');
  process.exit(0);
})().catch((error) => { console.log(error.stack || error); process.exit(1); });
