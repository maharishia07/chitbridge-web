'use strict';
// COV-LOAD-10: bank-hub-recon.js, cap-bank-statements-add.js and one-person-gone.js loaded under their REAL absolute paths; answers worked by hand.
// Map cells: area 16 web_module bank-hub-recon, cap-bank-statements-add; area 01/28 one-person-gone (listed unit).
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const load = (box, name) => {
  const full = path.join(ROOT, 'public', 'app', name);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
};

(async () => {
  // one-person-gone
  const op = { console, CBOnePerson: { shopName: (n) => 'Shop ' + n.ent } };
  vm.createContext(op);
  load(op, 'one-person-gone.js');
  assert.strictEqual(op.CBOnePerson.goneWords({ ent: 'B' }), 'Signed out — Shop B opened in another tab.');
  assert.strictEqual(op.CBOnePerson.goneWords(null), 'Signed out — you signed out in another tab.');

  // bank-hub-recon
  const log = { bad: [], csv: [] };
  const box = { console, module: { exports: {} } };
  box.window = box;
  box.tx = (s) => 'T:' + s;
  box.peBad = (id, why) => log.bad.push([id, why]);
  box.bkSaveCsv = (name, text) => log.csv.push([name, text]);
  box.bkMinorText = (minor, cur) => cur + ' ' + minor;
  box.bkCsvCell = (v) => '"' + String(v) + '"';
  box.BANK_HOME = { signed: {} };
  box.bhtAccount = () => box.account;
  vm.createContext(box);
  load(box, 'bank-hub-recon.js');
  const R = box.module.exports;
  assert.strictEqual(R.BHR_HEADS.length, 9);
  const row = { period_from: '2026-04-01T00:00', period_to: '2026-04-30', closing_bank_minor: 1050, closing_books_minor: 1000, exceptions_minor: 50, currency: 'AUD', seq: 1 };
  const cells = R.bhrCells(row, (m, c) => c + ' ' + m);
  same(cells.slice(0, 5), ['2026-04-01', '2026-04-30', 'AUD 1050', 'AUD 1000', 'AUD 50'], 'dates are cut to ten characters; money through the page formatter');
  same(R.bhrCells({ currency: 'AUD' }, () => 'X').slice(0, 5), ['', '', '', '', ''], 'missing figures are blank, not zero');
  const csv = R.bhrCsv([row, { ...row, period_to: '2026-05-31', seq: 2 }, { ...row, seq: 3 }], (m, c) => c + m);
  const lines = csv.split('\r\n');
  assert.strictEqual(lines.length, 4);
  assert.strictEqual(lines[0], R.BHR_HEADS.join(','), 'plain headers by default');
  assert.strictEqual(lines[1].split(',')[1], '2026-05-31', 'newest period first');
  assert.ok(lines[2].includes('2026-04-30') && lines[3].includes('2026-04-30'));
  const quoted = R.bhrCsv([row], (m, c) => c + m, (h) => 'W' + h, (c) => '[' + c + ']');
  assert.ok(quoted.startsWith('[WPeriod from],[WPeriod to]') && quoted.split('\r\n')[1].startsWith('[2026-04-01],[2026-04-30]'), 'headers through the words fn, cells through the quote fn');
  assert.strictEqual(R.bhrCsv(null, () => ''), R.BHR_HEADS.join(','), 'no rows: headers only');
  box.bankHubDownloadRecon();
  same(log.bad, [['bks_out', 'T:Nothing is signed off for this account yet.']], 'no account: nothing to download');
  box.account = { account_id: 'a1', name: 'Main & Co. 1' };
  box.bankHubDownloadRecon();
  assert.strictEqual(log.bad.length, 2, 'no signed rows: the same sentence');
  box.BANK_HOME.signed.a1 = [row];
  box.bankHubDownloadRecon();
  assert.strictEqual(log.csv[0][0], 'Main-Co-1-reconciliation.csv', 'the file name is safe');
  assert.ok(log.csv[0][1].startsWith('"T:Period from","T:Period to"'), 'headers through tx and the page quote');
  box.account = { account_id: 'a1' };
  box.bankHubDownloadRecon();
  assert.strictEqual(log.csv[1][0], 'bank-reconciliation.csv');

  // cap-bank-statements-add
  const log2 = { quiet: [], ok: [], bad: [], api: [], loads: 0 };
  const st = { console };
  st.window = st;
  st.tx = (s) => s;
  st.cbRefusalSaid = (failure, words) => words; /* the shared refusal words, cb-words.js */
  st.bkQuiet = (w) => log2.quiet.push(w);
  st.bkstE = (s) => String(s).replace(/</g, '&lt;');
  st.BANK_PAGE = { accts: [{ code: 7, currency: 'inr' }] };
  st.BKST = { data: {}, busy: false };
  st.bkCur = () => 'AUD';
  st.CBBankWords = { say: (k) => 'W:' + k };
  st.blPresetFor = () => 'preset';
  st.blLayoutOf = (preset, mapping) => preset + '/' + mapping;
  st.blMappingFor = () => 'mapping';
  st.bkbCountry = () => 'AU';
  st.CBBankRecon = { parse: (text, o) => { st.lastParse = o; return st.parsed; } };
  st.bkbHash = async () => 'a'.repeat(64);
  st.bankStoreFileClosing = () => 4200;
  st.CBBankStatementCheck = { maskAccount: (n) => '****' + String(n).slice(-4) };
  st.api = async (name, o) => { log2.api.push([name, o]); if (st.fail) throw st.fail; return st.keptReply; };
  st.bankStmtLoad = async () => { log2.loads += 1; };
  st.bkstEl = (id) => (id === 'bks_label' ? { value: ' Label ' } : id === 'out' ? st.slot : null);
  st.peOk = (out, html) => log2.ok.push([out, html]);
  st.peBad = (out, f, w) => log2.bad.push([out, w]);
  st.bkbNoCountryWords = () => st.noCountry || '';
  vm.createContext(st);
  load(st, 'bank-preview-check.js');
  load(st, 'cap-bank-statements-add.js');
  same(st.bkstPeriod({ lines: [{ date: '2026-05-03' }, { date: '2026-04-10T01:00' }, {}] }), { from: '2026-04-10', to: '2026-05-03' }, 'from the earliest and latest line dates');
  same(st.bkstPeriod({ from: '2026-01-01', to: '2026-01-31', lines: [] }), { from: '2026-01-01', to: '2026-01-31' }, 'the file own period wins');
  assert.strictEqual(st.bkstPeriod({ lines: [] }), null);
  assert.strictEqual(st.bkstPeriod({}), null);
  assert.strictEqual(st.bkstCurrency({ currency: 'nzd' }, 7), 'NZD', 'the file currency first');
  assert.strictEqual(st.bkstCurrency({}, '7'), 'INR', 'then the ledger account');
  assert.strictEqual(st.bkstCurrency({}, 'zz'), 'AUD', 'then the book currency');
  st.bkCur = () => '';
  assert.strictEqual(st.bkstCurrency({}, 'zz'), '');
  st.BANK_PAGE.accts = null;
  assert.strictEqual(st.bkstCurrency({ currency: 'a' }, 1), 'A');
  assert.strictEqual(await st.bkstFileText({ text: async () => 'abc' }), 'abc');
  assert.strictEqual(await st.bkstFileText({ text: async () => { throw new Error('x'); } }), null);
  same(log2.quiet, ['bank-stmts-text']);
  assert.strictEqual(st.bkstMaskedAccount('12345678'), '****5678');
  assert.strictEqual(st.bkstMaskedAccount(''), undefined);
  const already = vm.runInContext('bkstAlready', st);
  assert.strictEqual(already({ status: 409, data: { code: 'ALREADY_IN_BOX' } }), true);
  assert.strictEqual(already({ status: 409, code: 'ALREADY_IN_BOX' }), true);
  assert.strictEqual(already({ status: 400, data: { code: 'ALREADY_IN_BOX' } }), false);
  assert.strictEqual(already(null), false);

  // checked
  st.BANK_PAGE.accts = [{ code: 7, currency: 'AUD' }];
  st.bkCur = () => 'AUD';
  st.parsed = { ok: true, lines: [{ date: '2026-04-01', debit_minor: 1 }, { date: '2026-04-30', credit_minor: 1 }], account: '99887766' }; /* a real line carries money: the one reader drops a row with none */
  same(await st.bkstChecked('csv', 7), { ok: true, period: { from: '2026-04-01', to: '2026-04-30' }, currency: 'AUD', hash: 'a'.repeat(64), closing: 4200, account: '****7766' });
  same(st.lastParse, { format: 'auto', preset: 'preset', mapping: 'mapping', country: 'AU' }, 'the one reader gets the account layout');
  st.parsed = null;
  same(await st.bkstChecked('x', 7), { ok: false, why: 'W:unreadableAsStatement' });
  st.parsed = { ok: false, why: 'Bad file' };
  same(await st.bkstChecked('x', 7), { ok: false, why: 'Bad file' });
  st.parsed = { ok: true, lines: [] };
  assert.ok((await st.bkstChecked('x', 7)).why.startsWith('We could not tell which dates'));
  st.parsed = { ok: true, lines: [{ date: '2026-04-01', debit_minor: 1 }], currency: '' };
  st.BANK_PAGE.accts = []; st.bkCur = () => '';
  same(await st.bkstChecked('x', 7), { ok: false, why: 'W:whichCurrency' });
  st.bkCur = () => 'AUD';
  st.bkbHash = async () => 'nope';
  assert.ok((await st.bkstChecked('x', 7)).why.startsWith('This page cannot fingerprint'));

  // keep
  const checked = { period: { from: '2026-04-01', to: '2026-04-30' }, currency: 'AUD', hash: 'h', closing: 4200, account: '****7766' };
  st.slot = { innerHTML: '' };
  st.keptReply = { words: 'Kept: April <b>', overlaps: [] };
  const kept = await st.bkstKeep('out', 7, { name: 'apr.csv' }, 'text', checked);
  assert.strictEqual(kept, st.keptReply);
  const call = log2.api[0];
  same([call[0], call[1].body.account, call[1].body.label, call[1].body.period_from, call[1].body.sha256, call[1].body.name, call[1].body.closing_minor, call[1].body.statement_account], ['booksStmtAdd', 7, 'Label', '2026-04-01', 'h', 'apr.csv', 4200, '****7766']);
  assert.strictEqual(call[1].body.layout, 'preset/mapping', 'the account layout travels with the file');
  assert.ok(st.slot.innerHTML.includes('class="pe-ok"') && st.slot.innerHTML.includes('Kept: April &lt;b>'));
  same([st.BKST.pickAcct, log2.loads, st.BKST.busy], [7, 1, false], 'the list is read again and busy is released');
  st.keptReply = { overlaps: [1] };
  await st.bkstKeep('out', 7, { name: 'a' }, 't', { ...checked, closing: 'x' });
  assert.ok(st.slot.innerHTML.includes('class="pe-warn"') && st.slot.innerHTML.includes('Kept.'), 'an overlap warns; no words: Kept.');
  assert.strictEqual(log2.api[1][1].body.closing_minor, undefined, 'a closing that is not a whole number is not sent');
  st.keptReply = undefined;
  same(await st.bkstKeep('missing', 7, { name: 'a' }, 't', checked), { words: 'Kept.' }, 'no reply: still Kept.');
  st.fail = { status: 409, data: { code: 'ALREADY_IN_BOX' } };
  same(await st.bkstKeep('out', 7, { name: 'a' }, 't', checked), { words: 'Already in your books', already: true });
  same(log2.ok, [['out', 'Already in your books']]);
  st.fail = { status: 500 };
  assert.strictEqual(await st.bkstKeep('out', 7, { name: 'a' }, 't', checked), null);
  same(log2.bad, [['out', 'The statement could not be kept']]);
  assert.strictEqual(st.BKST.busy, false);

  // refusal
  assert.strictEqual(st.bkstAddRefusal('', {}), 'Pick which bank account this statement is for.');
  assert.strictEqual(st.bkstAddRefusal('7', null), 'Pick the statement file first.');
  assert.strictEqual(st.bkstAddRefusal('7', {}), '');
  st.noCountry = 'No country';
  assert.strictEqual(st.bkstAddRefusal('7', {}), 'No country');
  console.log('bank-recon-statements-add-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
