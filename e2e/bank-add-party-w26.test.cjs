'use strict';
// @type: unit
/**
 * bank-add-party-w26.test.cjs - W-26 (Athi's walk note): a Bank line's new party is added through the CRM's ONE add sheet, never a second form on the line.
 *
 * OWNS      the proof that (1) the Bank line's party box holds a button and no field of its own (no name box, no kind box, no "Use this party" form), and no script draws one under the old
 *           data-act names (pname, pkind) - this FAILS if the inline form comes back; (2) the press opens the CRM sheet (CBPartyAdd) prefilled with the line's name, and the kind money
 *           out = supplier, money in = customer; (3) adding the supplier goes through the one party door (supAdd POST /api/relationships/suppliers; a customer: custAdd) and the party it
 *           answers matches the line (editParty existing, with the id) - so the party exists in the one list and the line is matched; (4) the demo (no party list) uses the proposed party, no form.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-add-party-w26.test.cjs
 * FLOW      load the painter and the add sheet with stand-ins (no browser) -> press the line's button -> press Add as local on the sheet -> read the door called and what the controller was told
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'),
  path = require('path'),
  assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* 1 · the old inline form is gone, in every script */
const parts = fs.readFileSync(pub('app/bank-preview-ui-parts.js'), 'utf8');
const box = parts.slice(parts.indexOf('function partyBox'), parts.indexOf('function accountBox'));
assert(box.indexOf('data-act="addparty"') > 0, 'the party box carries the Add button');
assert(!/<input|<select|aria-label="New party/.test(box), 'the party box draws no field of its own');
const stray = fs.readdirSync(pub('app')).filter((file) => /\.js$/.test(file) && /data-act="(pname|pkind)"/.test(fs.readFileSync(pub('app/' + file), 'utf8')));
assert.deepStrictEqual(stray, [], 'no script draws the inline name / kind form: ' + stray.join(', '));
ok('the Bank line has no party form of its own: a button, and no pname / pkind field in any script');

globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
globalThis.tx = (text) => text;
require('vm').runInThisContext(/function partyNameOf[^\n]*/.exec(fs.readFileSync(pub('app/helpers.js'), 'utf8'))[0]); /* the one shared name reader, from helpers.js itself */
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, NEEDS_WORDS: {}, STATE_WORDS: {}, asWritten: () => 'ORIGIN ENERGY' };
require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));
const Sheet = require(pub('app/cap-crm-add.js'));

/** a fake page for the add sheet: the dialog is remembered, the one field and the results box exist, and the press on the sheet is heard */
function fakePage(calls, reply) {
  const page = { pressed: null, dialog: null, toasts: [] };
  const sheet = { addEventListener: (type, fn) => (page.pressed = fn) };
  const nodes = {
    crm_addq: { value: '', focus() {}, addEventListener() {}, closest: () => sheet },
    crm_addres: { innerHTML: '' }
  };
  globalThis.document = { getElementById: (id) => nodes[id] || null, querySelectorAll: () => [], querySelector: () => null };
  globalThis.ui = { dialog: (options) => { page.dialog = options; nodes.crm_addq.value = /value="([^"]*)"/.exec(options.body)[1]; } };
  globalThis.api = (door, options) => { calls.push([door, options && options.body]); return Promise.resolve(door === 'supAdd' || door === 'custAdd' ? reply[door] : {}); };
  globalThis.toast = (words) => page.toasts.push(words);
  globalThis.closeModal = () => (page.dialog = null);
  page.pressLocal = () => page.pressed({ target: { closest: () => ({ getAttribute: (name) => (name === 'data-pa' ? 'local' : null) }) } });
  return page;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

function setup(kind, withSheet, calls, reply) {
  const told = [];
  const item = { key: 'k1', state: 'needs_you', party: { status: 'new', name: 'Origin', kind }, line: { narration: 'ORIGIN ENERGY', debit_minor: kind === 'supplier' ? 33000 : 0, credit_minor: kind === 'supplier' ? 0 : 33000, date: '2026-11-05' } };
  const controller = {
    view: () => ({ items: [item] }),
    editParty: (key, edit) => (told.push(['editParty', key, edit]), { ok: true }),
    resolveLine: (key) => (told.push(['resolve', key]), { ok: true })
  };
  const handlers = {};
  const host = { addEventListener: (type, fn) => (handlers[type] = fn), querySelectorAll: () => [] };
  const page = fakePage(calls, reply);
  const cfg = { host, controller: () => controller, currency: 'AUD', country: 'AU', say: () => {}, changed: () => {} };
  if (withSheet) cfg.addParty = (prefill, done) => Sheet.open({ q: prefill.name, role: prefill.kind, roles: ['supplier', 'customer'], found: false, onAdded: done });
  const mounted = UI.mount(cfg);
  const press = (act) => handlers.click({ target: { closest: () => ({ getAttribute: (name) => (name === 'data-act' ? act : name === 'data-key' ? 'k1' : null) }) } });
  return { told, page, press, mounted, item };
}

/* 2 · the press on the lines button opens the CRM sheet with the line's name and kind */
(async () => {
  const calls = [];
  const reply = { supAdd: { supplier: { supplier_entity_id: 'S9', display_name: 'ORIGIN ENERGY' } }, custAdd: { customer: { customer_identity_id: 'C9', display_name: 'ORIGIN ENERGY' } } };
  let t = setup('supplier', true, calls, reply);
  t.press('addparty');
  assert(t.page.dialog && t.page.dialog.testid === 'crm-add-sheet', 'the CRM add sheet opened');
  assert(/value="ORIGIN ENERGY"/.test(t.page.dialog.body) && /data-v="supplier" aria-pressed="true"/.test(t.page.dialog.body), 'prefilled: the name from the narration, supplier for money out');
  ok('the press opens the CRM add sheet, prefilled with the line\'s name and kind (money out: supplier)');

  /* 3 · Add as local: the one party door, then the line is matched to the new party */
  t.page.pressLocal();
  await tick();
  await tick();
  assert.deepStrictEqual(calls.filter((call) => call[0] === 'supAdd' || call[0] === 'custAdd'), [['supAdd', { name: 'ORIGIN ENERGY' }]], 'the supplier is made through supAdd');
  assert.deepStrictEqual(t.told, [['editParty', 'k1', { status: 'existing', id: 'S9', name: 'ORIGIN ENERGY' }]], 'the line is matched to the party the list answered');
  assert.strictEqual(t.page.dialog, null, 'the sheet closed');
  ok('add a supplier from a Bank line: supAdd made it in the one list, and the line is matched to its id');

  calls.length = 0;
  t = setup('customer', true, calls, reply);
  t.press('addparty');
  assert(/data-v="customer" aria-pressed="true"/.test(t.page.dialog.body), 'money in: customer');
  t.page.pressLocal();
  await tick();
  await tick();
  assert.deepStrictEqual(t.told, [['editParty', 'k1', { status: 'existing', id: 'C9', name: 'ORIGIN ENERGY' }]], 'a customer is matched by its identity id');
  assert(calls.some((call) => call[0] === 'custAdd'), 'a customer goes through custAdd');
  ok('money in: the sheet starts on customer, custAdd makes it, the line is matched');

  /* 4 · the demo has no party list: the proposed party is used as it stands, still no form */
  t = setup('supplier', false, [], reply);
  t.press('addparty');
  assert.deepStrictEqual(t.told, [['resolve', 'k1']], 'no sheet to open: the proposed party is used');
  ok('a page with no party list uses the proposed party');
  console.log(ran + ' checks passed');
})().catch((failure) => {
  console.error(failure);
  process.exit(1);
});
