'use strict';
// @type: unit
/**
 * acc449-adviser-registration.test.cjs - ACC-449 page half: a firm seat (adviser or auditor) reads the client's tax registration, read only, in the band of every client screen.
 *
 * OWNS      (1) the acting page lets exactly ONE governance address through, GET country-setup, and no write on it (api #1834 cuts the answer and refuses every write);
 *           (2) the band says the registration in words from the server's cut answer (country, registered, number, basis) and "not known" for anything missing, never blank or 0;
 *           (3) the band holds no control and no link (nothing that could end in a refusal); (4) another client never shows the first client's answer (reset on entering a store);
 *           (5) the owner's own books get no band chip; (6) a cut answer with no pack list does not make loadPacks report packs taught (no repaint loop).
 * CALLED BY ci.yml (the unit checks) · by hand: node e2e/acc449-adviser-registration.test.cjs
 * FLOW      books-acting.js + tax-registration.js (+ shop-time.js) run in one sandbox, the api and the band are stand-ins -> each rule asserted, the old behaviour (the address refused) asserted gone
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let failures = 0;
const check = (ok, msg) => { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) failures++; };

let calls = 0, reply = null, failRead = false;
const slot = { name: 'slot' };
function makeBand() {
  const band = { chip: null, querySelector(sel) { return /ba-registration/.test(sel) ? band.chip : /ba-crumbs/.test(sel) ? band.crumbs : /bv-slot/.test(sel) ? slot : null; }, crumbs: { appendChild(node) { band.chip = node; } }, insertBefore(node) { band.chip = node; } };
  return band;
}
let band = makeBand();
const host = { querySelector: (sel) => (sel === '#ba_band' ? band : null) };
const doc = { createElement: () => ({ setAttribute(key, value) { this[key] = value; }, className: '', textContent: '' }), head: { appendChild() {} } };
const sandbox = { shopReg: (code) => ({ tax: { timing: { bases: code === 'AU' ? ['cash', 'accrual'] : ['accrual'] } } }), tx: (s) => s, esc: (s) => String(s), document: doc, CBBooksGrantApi: { HEADER: 'X-Books-For', ROLE_HEADER: 'X-Books-Role' }, taxIdWord: (code) => (code === 'IN' ? 'GSTIN' : code === 'AU' ? 'ABN' : 'Tax number'),
  api: async () => { calls++; if (failRead) throw new Error('refused'); return reply; } };
sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(read('books-acting.js'), sandbox);
vm.runInContext(read('tax-registration.js'), sandbox);
const A = sandbox.CBBooksActing, T = sandbox.CBTaxReg;

/* (1) the one address a firm seat may read */
for (const role of ['adviser', 'auditor']) {
  A.enter({ id: 's1', name: 'One' }, role);
  check(A.mayCall('/api/governance/country-setup', 'GET') === true, role + ': GET country-setup goes through');
  check(A.mayCall('/api/governance/country-setup?x=1', 'GET') === true, role + ': GET with a query goes through');
  for (const verb of ['PUT', 'POST', 'PATCH', 'DELETE']) check(A.mayCall('/api/governance/country-setup', verb) === false, role + ': ' + verb + ' on it is refused before it is sent');
  check(A.mayCall('/api/governance/entities', 'GET') === false && A.mayCall('/api/governance/country-setup-copy', 'GET') === false, role + ': no other governance address opens');
}

/* (2) the words, from the cut answer */
const IN_ANSWER = { country: { code: 'IN', name: 'India' }, tax: { registered: true, number: '29ABCDE1234F1Z5' }, asked: { basis: 'cash' } };
check(T.bandWords(IN_ANSWER) === 'Tax registered · GSTIN 29ABCDE1234F1Z5 · cash basis', 'India, registered: the number with the pack\'s word, and the basis');
check(T.bandWords({ country: { code: 'AU' }, tax: { registered: true, number: '12345679016' }, asked: { basis: 'accrual' } }) === 'Tax registered · ABN 12345679016 · accrual basis', 'Australia: the ABN, accrual basis');
check(T.bandWords({ country: { code: 'AU' }, tax: { registered: true } }) === 'Tax registered · ABN not known · basis not known', 'Australia, registered with no number or basis held: "not known" in words (the pack offers the choice)');
check(T.bandWords({ country: { code: 'IN' }, tax: { registered: true, number: '29ABCDE1234F1Z5' } }) === 'Tax registered · GSTIN 29ABCDE1234F1Z5', 'India, no basis stated: no basis asked (the pack has one basis, no choice)');
check(T.bandWords({ country: { code: 'IN' }, tax: { registered: false } }) === 'Not registered for tax', 'the owner said not registered');
check(T.bandWords({ country: { code: 'IN' }, tax: {} }) === 'Tax registration not known', 'never said: not known, not "not registered"');
check(T.bandWords(null) === 'Tax registration not known', 'a refused or failed read: not known');
check(!/(^|\D)0(\D|$)|undefined|null/.test(T.bandWords({ country: { code: 'IN' }, tax: { registered: true }, asked: {} })), 'a missing field never prints 0, undefined or null');

/* (3)(5) the band */
(async () => {
  reply = IN_ANSWER;
  A.enter({ id: 's1', name: 'One' }, 'adviser');
  A.wireBanner(host, { onBack() {}, onSwitch() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(band.chip && band.chip.textContent === 'Tax registered · GSTIN 29ABCDE1234F1Z5 · cash basis', 'the band chip says the client\'s registration');
  check(band.chip['data-testid'] === 'ba-registration' && band.chip.tagName === undefined && band.chip.onclick === undefined && band.chip.href === undefined, 'the chip is plain text: no button, no link, no handler');
  check(calls === 1, 'one read for the band');

  /* (4) another client: the first client's answer is forgotten and read again */
  reply = { country: { code: 'AU' }, tax: { registered: false } };
  A.enter({ id: 's2', name: 'Two' }, 'adviser');
  band = makeBand();
  A.wireBanner(host, { onBack() {}, onSwitch() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(calls === 2 && band.chip.textContent === 'Not registered for tax', 'another client reads its own registration, never the first one\'s');

  /* a refused read (a seat the server does not let read it) says not known in words */
  A.enter({ id: 's3', name: 'Three' }, 'auditor');
  failRead = true; band = makeBand();
  A.wireBanner(host, { onBack() {}, onSwitch() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(band.chip.textContent === 'Tax registration not known', 'a refused read: "not known" in words, no blank');
  failRead = false;

  /* (5) the owner's own books: no chip */
  A.enter({ id: 's9', name: 'Mine' }, 'owner');
  band = makeBand();
  A.wireBanner(host, { onBack() {}, onSwitch() {} });
  check(band.chip === null, 'the owner\'s own books carry no registration chip (the owner has Country setup)');

  /* (6) loadPacks: a cut answer taught no pack, so it must not say it did (the page would repaint for ever) */
  const pageSandbox = { api: async () => ({ country: { code: 'IN' }, tax: { registered: true } }), document: { createElement() { return {}; } }, window: null };
  pageSandbox.window = pageSandbox; vm.createContext(pageSandbox); vm.runInContext(read('shop-time.js'), pageSandbox);
  const taught = await pageSandbox.CBShopTime.loadPacks();
  check(taught === false, 'a cut answer with no pack list: loadPacks says false (nothing taught)');
  console.log(failures ? failures + ' FAILED' : 'all ok');
  process.exit(failures ? 1 : 0);
})();
