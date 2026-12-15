'use strict';
/**
 * tests/bank-pick-party-1214.test.cjs — BANK-PICK-PARTY-1 (Fable walk row 37, 14 Dec 2026): a bank line can be given to a party that ALREADY exists.
 *
 * OWNS      the shared add-party sheet (CBPartyAdd) handing an existing party to its host: "Already your party" gets a "Use this party" button only when the host takes one (opts.onPick),
 *           and pressing it closes the sheet, adds NOTHING (no custAdd / supAdd), and gives the host { id, name, role }; the Bank's wiring answers the line with that id like a new party.
 * CALLED BY .github/workflows/ci.yml (enrolled)
 * FLOW      CBPartyAdd.open({ q, role, onPick }) ──▶ the server's search (crmParties, stubbed) ──▶ the row ──▶ a press on [data-pa=pick] ──▶ onPick({ id, name, role })
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 *
 * HAND-COMPUTED: one existing customer "Walk Customer 001 Pty Ltd" (P-00003) is found by the words "Walk Customer"; the row says "Already your party" and, with onPick, carries ONE pick button
 * whose id is P-00003; with no onPick the row is as before (no pick button). Pressing it calls onPick once with { id: 'P-00003', name, role: 'customer' } and never calls an add door.
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let checks = 0;
const check = (actual, expected, what) => { checks++; assert.deepStrictEqual(actual, expected, what); };
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-crm-add.js'), 'utf8');

/** one page: a fake document with the sheet's own nodes, the stubbed api, and the sheet's host calls recorded */
function page() {
  const log = { api: [], closed: 0, picked: [], added: [] };
  const box = { innerHTML: '' }, field = { value: '', focus() {}, addEventListener() {}, closest: () => sheet };
  let press = null;
  const sheet = { addEventListener: (type, handler) => { if (type === 'click') press = handler; } };
  const ctx = {
    console, setTimeout, clearTimeout, Promise,
    tx: (text) => text, txf: (text, values) => String(text).replace(/\{(\w+)\}/g, (m, key) => values[key]), esc: (text) => String(text).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';'),
    partyNameOf: (item) => item.display_name || item.name || '', toast: () => {}, closeModal: () => { log.closed++; }, cbQuiet: () => {},
    ui: { dialog: () => {} },
    api: async (name, options) => {
      log.api.push(name);
      if (name === 'crmParties') return { parties: [{ party_id: 'P-00003', display_name: 'Walk Customer 001 Pty Ltd', party_no: 'P-00003', role: 'customer' }] };
      return {};
    },
    document: { getElementById: (id) => (id === 'crm_addres' ? box : id === 'crm_addq' ? field : null), querySelector: () => null, querySelectorAll: () => [] },
    window: {}
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx, { filename: 'cap-crm-add.js' });
  const pressOn = (action, key) => press({ target: { closest: () => ({ getAttribute: (name) => ({ 'data-pa': action, 'data-k': key })[name] }) } });
  return { ctx, box, log, pressOn, add: () => ctx.CBPartyAdd };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

(async () => {
  /* a host that takes an existing party: the row carries the pick button */
  const withPick = page();
  withPick.add().open({ q: 'Walk Customer', role: 'customer', roles: ['supplier', 'customer'], found: false, onPick: (picked) => { withPick.log.picked.push(picked); } });
  await settle();
  check(/Already your party/.test(withPick.box.innerHTML), true, 'the existing party is shown as Already your party');
  check((withPick.box.innerHTML.match(/data-pa="pick"/g) || []).length, 1, 'with onPick: ONE pick button');
  check(/data-k="P-00003"/.test(withPick.box.innerHTML.slice(withPick.box.innerHTML.indexOf('data-pa="pick"') - 80)), true, 'the button names the party by its id');
  withPick.pressOn('pick', 'P-00003');
  await settle();
  check(JSON.parse(JSON.stringify(withPick.log.picked)), [{ id: 'P-00003', name: 'Walk Customer 001 Pty Ltd', role: 'customer' }], 'the host gets the id, the name and the role the sheet was opened for');
  check(withPick.log.closed, 1, 'the sheet closes');
  check(withPick.log.api.filter((name) => /Add$/.test(name)).length, 0, 'no add door was called: nothing is added');
  withPick.pressOn('pick', 'P-00003');
  await settle();
  check(withPick.log.picked.length, 1, 'a second press does not pick twice');

  /* a host that does not take one: the row is as before */
  const without = page();
  without.add().open({ q: 'Walk Customer', role: 'customer', found: false });
  await settle();
  check(/data-pa="pick"/.test(without.box.innerHTML), false, 'no onPick: no pick button');
  without.pressOn('pick', 'P-00003');
  check(without.log.closed, 0, 'a stray pick press does nothing');

  /* the Bank's own wiring passes onPick, answering the line like a new party */
  const sheetSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8');
  const wiring = sheetSource.slice(sheetSource.indexOf('function bkshAddParty'), sheetSource.indexOf('/** the one step on a line the sheet cannot finish'));
  check(/onPick: async \(picked\) => \{ await back\(\); done\(Object.assign\({ picked: true \}, picked\)\); \}/.test(wiring), true, 'bkshAddParty hands a picked party to done() flagged picked');
  const uiSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-preview-ui.js'), 'utf8');
  check(/added\.picked\) said = cfg\.controller\(\)\.resolveLine\(key\)/.test(uiSource), true, 'a picked party answers the line (resolveLine) so the engine proposes the receipt with the open bills; a new party still waits for its account');
  console.log('\n  ✓ ' + checks + ' passed · ' + checks + ' checks');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
