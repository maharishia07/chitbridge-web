/**
 * books-entry-fix-1231.test.cjs - Correct on an entry (books-entry-fix.js): whether the two sides agree, when it may be pressed, and what is sent.
 * ID        BKS050
 * HAND FIGURES  an entry Telephone Dr 110.00, Bank Cr 110.00. The person makes the debit 100.00: difference 10.00, the press is shut. Back to 110.00 with a reason:
 *               it opens, and sends 11000 on each side.
 * CARD      14-accounting/books
 * OWNER     cb-reports
 * RISK      money (posts a correction)
 */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const sent = [];
const box = {
  tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]), esc: (words) => String(words),
  bkRef: () => 'ref-1', bkMinorText: (minor) => (minor / 100).toFixed(2), bkMoneyMinor: (text) => Math.round(Number(text) * 100), bkMoney: (minor) => 'M' + minor,
  CBMoney: { sumMinor: (lines, currency, of) => lines.reduce((total, line) => total + of(line), 0) },
  bkMoneyInput: (input) => input.tid + '=' + input.text, CBTopRow: { dropHtml: (menu) => menu.testid, bind: () => {} },
  api: async (name, options) => { sent.push([name, options]); return { entry_no: 'J-9' }; }, toast: () => {}
};
box.window = box;
vm.createContext(box);
const file = path.join(__dirname, '..', 'public', 'app', 'books-entry-fix.js');
vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });

/** the form opened on a made-up box; the parts it writes into are kept */
function open() {
  const parts = { '[data-testid=cbf-agree]': { innerHTML: '' }, '[data-testid=cbf-post]': { disabled: null } };
  const host = {};
  const form = { innerHTML: '', firstElementChild: { parentNode: host }, querySelector: (selector) => parts[selector] };
  const entry = { entry_id: 'e1', _currency: 'AUD', posting_date: '2026-12-01', narration: 'Phone', lines: [{ code: '6100', dr_minor: 11000, note: 'n' }, { code: '1120', cr_minor: 11000 }] };
  box.CBEntryFix.open(form, entry, [{ code: '6100', name: 'Telephone' }, { code: '1120', name: 'Bank' }], () => {});
  const type = (mark, value) => host.oninput({ target: { getAttribute: () => mark, value } });
  const press = (what) => host.onclick({ target: { closest: () => ({ getAttribute: () => what }) } });
  return { form, parts, type, press };
}
let pass = 0;
const t = async (name, work) => { try { await work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

(async () => {
  await t('the lines stand as they are; a changed side says the difference and shuts the press', async () => {
    const one = open();
    assert.ok(one.form.innerHTML.includes('cbf-dr-0=110.00') && one.form.innerHTML.includes('cbf-cr-1=110.00'));
    one.type('0:dr', '100.00');
    assert.ok(one.parts['[data-testid=cbf-agree]'].innerHTML.includes('difference M1000'));
    assert.strictEqual(one.parts['[data-testid=cbf-post]'].disabled, true);
  });
  await t('sides that agree still wait for a reason; with one, Correct sends both sides in minor units with the line note', async () => {
    const one = open();
    one.type('0:dr', '110.00');
    assert.strictEqual(one.parts['[data-testid=cbf-post]'].disabled, true);
    one.type('reason', '  wrong ledger ');
    assert.strictEqual(one.parts['[data-testid=cbf-post]'].disabled, false);
    await one.press('post')
    assert.deepStrictEqual(JSON.parse(JSON.stringify(sent[0])), ['booksEntryCorrect', { params: { id: 'e1' }, body: { reason: 'wrong ledger', client_ref: 'ref-1', date: '2026-12-01', narration: 'Phone',
      lines: [{ account: '6100', dr_minor: 11000, note: 'n' }, { account: '1120', cr_minor: 11000 }] } }]);
  });
  await t('two empty sides do not agree: nothing for nothing is not a correction', async () => {
    const one = open();
    one.type('0:dr', ''); one.type('1:cr', ''); one.type('reason', 'x');
    assert.strictEqual(one.parts['[data-testid=cbf-post]'].disabled, true);
  });
  console.log(pass + ' passed');
})().catch((error) => { console.error(error); process.exit(1); });
