/**
 * tests/daybook-drawn-see-them-1231.test.cjs — the BAS "See them" on the DRAWN Day book (31 Dec, found by reading OLDER-VIEW-1231): the link sets the list's preset (cap-period.js peReturnSeeClaim)
 * and the drawn page showed every entry and said nothing. It must show the entries the link counts, name the filter in one line, and take it off in one press.
 * HAND  three entries in the period: E1 flagged (no tax invoice), E2 holds its invoice, E3 is a return the BAS netted off the claim (claim.returned_items). Narrowed: E1 and E3. Press "Show all": all three.
 * Run: node tests/daybook-drawn-see-them-1231.test.cjs
 */
// @guard
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const entry = (no, flag) => ({ entry_id: no, entry_no: no, posting_date: '2026-09-0' + no.slice(1), total_minor: 1100, lines: [], evidence: { rank: flag ? 0 : 3, key: flag ? 'flag' : 'held', word: flag ? 'No tax invoice' : 'Evidence 1' } });
const ENTRIES = [entry('E1', true), entry('E2', false), entry('E3', false)];

function node() {
  const self = { innerHTML: '', scrollTop: 0, parts: {}, heard: {}, addEventListener(type, fn) { this.heard[type] = fn; } };
  self.querySelector = (selector) => (self.parts[selector] = self.parts[selector] || node());
  self.querySelectorAll = () => []; /* no layout here: no cell is cut */
  return self;
}

function page(preset) {
  const BK = { tab: 'daybook', dbp: { from: '2026-07-01', to: '2026-09-30' }, dvPreset: preset, dvClaim: { returned_items: [{ entry_id: 'E3' }] }, dvForm: 'BAS', dv: null };
  let paint = null;
  const root = {
    BK, BK_PAGE: 200, console, document: { body: { classList: { add() {}, remove() {} } } },
    tx: (words) => words, txf: (words, holes) => words.replace(/\{(\w+)\}/g, (all, key) => holes[key]), txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n),
    esc: (value) => String(value), bkStmtCss: () => '', bkErr: (failure) => 'ERR ' + failure.stack, bkRange: () => ({ from: '2026-07-01', to: '2026-09-30' }), bkDbPeriod: () => ({}),
    api: async (name) => (name === 'booksDaybook' ? { entries: ENTRIES, currency: 'AUD' } : { accounts: [] }), booksDuesLoad: async () => {}, bkMarksIngest() {}, bkEvidenceIngest() {},
    bkDvLoadAll: async () => {}, bkDvFmt: (day) => day, bkDvKeyOf: (day) => day.slice(0, 7), bkDvGroupEntries: () => 3, bkDvGroupDrCr: () => null, bkDvParty: () => '', dayBookBankWords: (words) => words,
    dayBookRowParts: () => ({ head: 'Purchase' }), dayBookTotal: (one) => one.total_minor, bkDate: (day) => day, bkMoney: (minor) => String(minor), bkReadOnlySeat: () => true, bkTitleMore: () => ({}),
    bkDvEvMatch: (one, state) => (one.evidence.key === state) || (state === 'flag' && ((root.BK.dvTie || {}).returned_items || []).some((it) => it.entry_id === one.entry_id)),
    CBEvidence: { stateOf: (evidence) => evidence, words: { flag: 'No tax invoice' }, claimTie: () => '' },
    CBEntryBox: { closePencil() {}, onGoto() {}, plain: (minor) => String(minor), PEN: '' }, CBOpenBox: { keep: (list, options, draw) => draw(), bind() {} }, CBPageMore: { nearEnd: () => false },
    CBPageTop: { head() {}, sortMark: () => '' }, CBDrawnPeriod: { menu: () => ({}) }, CBViewDoor: { register: (name, fn) => { paint = fn; } }
  };
  root.window = root;
  vm.runInNewContext(source('books-daybook-drawn.js'), root);
  const body = node();
  const drawn = () => {
    const shell = body.querySelector('[data-testid=dbd-body]');
    return { table: shell.innerHTML, shell, rows: (shell.innerHTML.match(/dbd-line-E\d/g) || []).map((one) => one.slice(-2)).sort() };
  };
  return { paint: () => paint(body, {}), drawn, BK };
}

(async () => {
  const plain = page(null);
  await plain.paint();
  assert.deepStrictEqual(plain.drawn().rows, ['E1', 'E2', 'E3'], 'opened from the menu: every entry');
  assert.ok(!plain.drawn().table.includes('dbd-only'), 'and no filter line');

  const see = page({ filt: { evidence: 'flag' } });
  await see.paint();
  assert.deepStrictEqual(see.drawn().rows, ['E1', 'E3'], 'from See them: the flagged purchase and the netted return');
  assert.ok(/dbd-only[\s\S]*No tax invoice[\s\S]*data-dbd="all"/.test(see.drawn().table), 'one line names the filter, with the way off: ' + see.drawn().table.slice(0, 200));
  assert.strictEqual(see.BK.dvPreset, null, 'the preset is used once');

  const off = { getAttribute: () => 'all' };
  await see.drawn().shell.heard.click({ target: { closest: () => off } });
  assert.deepStrictEqual(see.drawn().rows, ['E1', 'E2', 'E3'], 'pressed off: every entry');
  console.log('daybook-drawn-see-them: ok');
})().catch((error) => { console.error('XX ' + error.message); process.exitCode = 1; });
