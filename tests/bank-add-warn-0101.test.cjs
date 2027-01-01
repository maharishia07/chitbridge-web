'use strict';
// Add a statement, step Checks (walk 1 Jan 2027, harbour-wrong-column.csv and harbour-overlap.csv):
// the reader's warning is said and Keep it is not the main press; an opening apart names both amounts; an overlap says its days once with the new lines.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(ROOT, 'public', 'app', name), 'utf8');
const cut = (source, name) => {
  const found = source.match(new RegExp('^(?:async )?function ' + name + '\\([\\s\\S]*?^}', 'm'));
  assert.ok(found, name + ' is there');
  return found[0];
};
const packs = { console };
packs.window = packs;
vm.createContext(packs);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'engine', 'tax.js'), 'utf8'), packs);
global.CBRegulation = packs.CBRegulation; /* the engine asks for the regulation pack before it loads, as the page does */
const Recon = require('../public/engine/bank-recon.js');
const Overlap = require('../public/app/bank-overlap.js');

const HEAD = 'Date,Description,Debit,Credit,Balance\n';
const FOUR = [
  '01/01/2027,CUSTOMER PAYMENT REEF CAFE,,220.00,1370.00',
  '01/01/2027,FUEL STATION 88,55.00,,1315.00',
  '01/01/2027,FUEL STATION 88,55.00,,1260.00',
  '01/01/2027,BANK FEE,10.00,,1250.00'
];
const parse = (rows) => Recon.parse(HEAD + rows.join('\n') + '\n', { country: 'AU', currency: 'AUD' });
const figure = (minor) => (minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });

const box = { console };
box.window = box;
box.addEventListener = () => {};
box.tx = (words) => words;
box.txf = (words, values) => String(words).replace(/\{(\w+)\}/g, (all, key) => values[key]);
box.txn = (one, many, count, values) => String(Number(count) === 1 ? one : many).replace(/\{(\w+)\}/g, (all, key) => (key === 'count' ? count : values[key]));
box.bkstE = (words) => String(words);
box.bkDate = (day) => day;
box.bnoDay = (day) => day.slice(8, 10) + ' Jan';
box.bkToday = () => '2027-01-01';
box.bkstCurrency = () => 'AUD';
box.bkhAccountByCode = () => null;
box.bkhWithKept = (code, rows) => rows;
box.bhdHeld = () => '';
box.bhdBanks = () => []; /* no other account to fit an opening that stands apart */
box.bhnByBooks = async () => null;
box.BANK_HOME = { signed: {} };
box.CBUiMoney = { groupedText: figure };
box.bankLaterNote = () => [];
vm.createContext(box);
vm.runInContext(read('bank-add-page.js') + cut(read('cap-bank-opening.js'), 'bankWarnings'), box);

const money = (minor) => ({ amount_minor: minor, currency: 'AUD' });
async function checks(parsed, items, verdict) {
  box.bkstPeriod = () => ({ from: '2027-01-01', to: '2027-01-01' });
  box.bhdBooksAt = async () => 0;
  box.bkstBanks = () => [{ code: 'A1', name: 'Main' }];
  box.CBBankStatementCheck = { check: () => ({ ok: true, verdict: verdict || 'confirm', items }) };
  const check = await box.bankAddCheck(parsed, 'A1');
  vm.runInContext("BANK_ADD.step=3; BANK_ADD.code='A1'; BANK_ADD.sure='number'; BANK_ADD.file={name:'a.csv'}; BANK_ADD.text='t'", box);
  box.made = check;
  vm.runInContext('BANK_ADD.check=made', box);
  return { words: check.rows.map((row) => row.words), html: box.bkaChecksHtml() };
}
const buttonClass = (html, testid) => (html.match(new RegExp('class="([^"]*)" data-testid="' + testid + '"')) || [])[1];

(async () => {
  const wrong = parse(FOUR.concat('01/01/2027,EFTPOS HARBOUR MARKET,300.00,,1550.00'));
  assert.ok(wrong.ok && wrong.warnings.length === 1, 'the reader warns once: ' + JSON.stringify(wrong.warnings || wrong.why));
  const warned = await checks(wrong, []);
  assert.ok(warned.html.includes('Please check this file.'), 'the heading');
  assert.ok(warned.html.includes('Line 5, 01 Jan, 300.00: the balance does not follow.'), 'line, date and amount: ' + warned.html);
  assert.ok(!warned.html.includes('looks right'), 'never "looks right" over a warning');
  assert.strictEqual(buttonClass(warned.html, 'bank-add-keep'), 'bks-btn', 'Keep it stays, quiet');
  assert.strictEqual(buttonClass(warned.html, 'bank-add-not'), 'bkp-pri', 'Not this file is the main press');

  const clean = await checks(parse(FOUR), []);
  assert.ok(clean.html.includes('The file looks right for Main. Keep it?'), 'a clean file is asked as before');
  assert.strictEqual(buttonClass(clean.html, 'bank-add-keep'), 'bkp-pri');
  assert.strictEqual(buttonClass(clean.html, 'bank-add-not'), 'bks-link');

  const skipped = await checks(parse(FOUR.concat('01/01/2027,SOMETHING,abc,,1250.00')), []);
  assert.ok(skipped.html.includes('Row 6: unreadable amount, not read.'), 'a row left out is named: ' + skipped.html);

  const apart = { code: 'opening_not_books', level: 'confirm', why: 'This statement opens at a different balance than your books show the day before it starts. Say why before going on.', opening: money(100000), books_balance: money(0) };
  const opening = await checks(parse(FOUR), [apart]);
  assert.ok(opening.words.includes('Statement opens at 1,000.00, your books say 0.00.'), 'both amounts: ' + opening.words.join(' | '));

  const repeat = { code: 'period_repeat', level: 'refuse', why: 'This statement (1 Jan 2027) was already reconciled. Loading it again does nothing new.' };
  const again = await checks(parse(FOUR), [apart, repeat], 'refuse');
  assert.deepStrictEqual(Array.from(again.words).slice(1), [repeat.why], 'the refusal alone'); /* the list is made in the page's own realm */

  const held = parse(FOUR), both = parse(FOUR.concat('01/01/2027,EFTPOS HARBOUR MARKET,,300.00,1550.00'));
  const print = (line) => [line.date, line.narration, line.debit_minor, line.credit_minor].join('|');
  box.bankOverlapRun = async (parsed) => ({ parsed: Object.assign({}, parsed, { lines: Overlap.boNewOnly(parsed.lines, [held.lines], print).lines }) });
  const over = await checks(both, [{ code: 'period_overlap', level: 'confirm', why: 'old words', reconciled: { from: '2027-01-01', to: '2027-01-01' } }]);
  assert.ok(over.words.includes('Overlaps 01 Jan, already reconciled. 1 new line.'), 'days once, new lines counted: ' + over.words.join(' | '));
  console.log('bank-add-warn-0101: ok');
})().catch((failure) => {
  console.error(failure);
  process.exit(1);
});
