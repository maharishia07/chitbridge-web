'use strict';
// @type: unit
/**
 * bank-open-lines-0101.test.cjs - Bank, 1 Jan 2027: what is open stays open and each row keeps its own line.
 * OWNS      the proof of (1) a row's ref after the statement is read again without the opening's lines, (2) a statement kept after a sign-off is not signed, (3) another statement's lines before the books start are never "to post"
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const bodyOf = (src, name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' exists'); const open = src.indexOf('{', src.indexOf(')', at)); let depth = 0, end = open; for (; end < src.length; end++) { if (src[end] === '{') depth++; else if (src[end] === '}' && --depth === 0) break; } return src.slice(at, end + 1); };
let failed = 0;
const check = (name, work) => { try { work(); console.log('  ok  ' + name); } catch (failure) { failed++; console.log('FAIL ' + name + ' :: ' + failure.message.split('\n').slice(0, 3).join(' ')); } };

/* (1) five lines are read (refs r0..r4, r0 is before the books), then the statement is read again without r0: the second row is then line r2, never r1 */
check('a row keeps its own line when the statement is read again', () => {
  const page = { parsed: { lines: ['r0', 'r1', 'r2', 'r3', 'r4'] } }, BKSH = { key: 'k', refs: null, ctl: { view: () => ({ items: page.parsed.lines.map((ref) => ({ ref })) }) } };
  const itemOf = new Function('BKSH', 'bkshBook', 'bkshKey', 'bkshPairing', 'bkshItemByKey', bodyOf(app('cap-bank-sheet.js'), 'bkshItemOf') + 'return bkshItemOf;')(BKSH, () => page, () => 'k', (lines) => ({ line_refs: lines.slice() }), (items) => new Map(items.map((item) => [item.ref, item])));
  assert.strictEqual(itemOf({ i: 1 }).ref, 'r1');
  page.parsed = { lines: ['r1', 'r2', 'r3', 'r4'] };
  assert.strictEqual(itemOf({ i: 1 }).ref, 'r2', 'the second row of the new reading');
  assert.strictEqual(itemOf({ i: 3 }).ref, 'r4', 'the last line is not lost');
});

/* (2) 30 Dec - 1 Jan signed at 10:00; the statement it was signed on was kept at 09:00, an overlapping one at 11:00 */
check('a statement kept after the sign-off is not signed; the signed one is', () => {
  const box = { window: { addEventListener() {} }, document: { addEventListener() {} }, console };
  vm.createContext(box);
  const home = vm.runInContext(app('cap-bank-home.js') + '\n;({ bkhFileSigned, BANK_HOME })', box);
  home.BANK_HOME.signed.a = [{ seq: 1, period_from: '2026-12-30', period_to: '2027-01-01', at: '2027-01-01T10:00:00.100Z', opening_bank_minor: 100000, closing_bank_minor: 125000 }];
  const account = { account_id: 'a' }, file = (added_at) => ({ period_from: '2027-01-01', period_to: '2027-01-01', added_at });
  assert.strictEqual(home.bkhFileSigned(account, file('2027-01-01T09:00:00.000Z')), true, 'kept before the sign-off');
  assert.strictEqual(home.bkhFileSigned(account, file('2027-01-01T11:00:00.000Z')), false, 'kept after it: open');
  home.BANK_HOME.signed.a[0].file_hash = 'ab12ab12ab12ab12';
  assert.strictEqual(home.bkhFileSigned(account, Object.assign(file('2027-01-01T11:00:00.000Z'), { hash: 'ab12ab12ab12ab12' })), true, 'the sign-off names this very file: signed, kept when it may');
});

/* (3) another statement holds one line before the books start and one after it: only the later one is to post */
check('another statement: a line before the books start is never to post', () => {
  const opening = require('../public/app/bank-opening-offer.js'), lines = [{ date: '2026-12-30', credit_minor: 15000 }, { date: '2027-01-01', credit_minor: 22000 }];
  const match = new Function('bankAnsweredPage', 'CBBankRecon', 'bankAnsweredLists', 'bkwAccount', 'bkbCountry', 'BANK_PAGE', 'CBBankOpening', 'booksStartOf', bodyOf(app('cap-bank-others-open.js'), 'bankOthersMatch') + 'return bankOthersMatch;')(
    () => ({ line_refs: ['x0', 'x1'], posted: {}, ledger: [], answered: {} }), { explain: () => ({}) }, () => ({ unmatched_stmt: lines.map((line, i) => Object.assign({ i }, line)), unmatched_ledger: [] }), () => null, () => 'AU', { to: '2027-01-01' }, opening, () => '2027-01-01');
  assert.deepStrictEqual(match({ lines, pairing: {} }, []).open.map((line) => line.ref_key), ['x1']);
});

if (failed) { console.log(failed + ' failed'); process.exit(1); }
console.log('ok bank-open-lines-0101: 3 checks');
