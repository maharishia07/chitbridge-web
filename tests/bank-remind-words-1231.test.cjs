/**
 * bank-remind-words-1231.test.cjs - the number, the lateness and the promise of a reminder (cap-books-remind.js), and the WhatsApp address (whatsapp-link.js).
 * ID        BKS014
 * HAND FIGURES  made up. Today 26 Dec 2026: due 1 Dec is 25 days late, due 25 Dec 1 day, due today none. A number with no + is never sent to WhatsApp.
 * CARD      16-finance/cb-accounts
 * OWNER     cb-finance
 * RISK      plain (a message to the wrong country's number; a wrong count of days said to a customer)
 */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const box = {
  tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]),
  shopDay: (day) => day, bkToday: () => '2026-12-26', encodeURIComponent
};
box.window = box;
vm.createContext(box);
['cap-books-remind.js', 'whatsapp-link.js'].forEach((name) => {
  const file = path.join(__dirname, '..', 'public', 'app', name);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
});
const run = (code) => vm.runInContext(code, box);
let pass = 0;
const t = (name, work) => { try { work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

t('only a number stored with + and 8 to 15 digits goes to WhatsApp; none is guessed into a country', () => {
  assert.deepStrictEqual(['+61 412 345 678', '0412 345 678', '+61 4', '+1234567890123456', ''].map((phone) => run('bkRemindDigits(' + JSON.stringify(phone) + ')')), ['61412345678', '', '', '', '']);
});
t('lateness is counted in calendar days to today; due today or later says no lateness', () => {
  assert.deepStrictEqual(['2026-12-01', '2026-12-25', '2026-12-26', '2027-01-05', ''].map((day) => run('bkRemindDue("' + day + '")')),
    ['due 2026-12-01, 25 days late', 'due 2026-12-25, 1 day late', 'due 2026-12-26', 'due 2027-01-05', '']);
});
t('a promise needs an amount above nothing and a day that is today or later', () => {
  const wrong = (amount, day) => run('bkRemindPromiseWrong(' + amount + ', "' + day + '")');
  assert.deepStrictEqual([wrong(0, '2027-01-01'), wrong(100, ''), wrong(100, '2026-12-25'), wrong(100, '2026-12-26')],
    ['Type how much they will pay.', 'Choose the day they will pay.', 'Choose today or a later day.', '']);
});
t('a computer gets WhatsApp Web, a phone and an iPad get wa.me; the words are encoded', () => {
  const link = (agent, touches) => box.cbWhatsAppLink('61412345678', 'Pay $5 & thanks', { userAgent: agent, maxTouchPoints: touches });
  const words = 'Pay%20%245%20%26%20thanks';
  assert.strictEqual(link('Mozilla/5.0 (Windows NT 10.0)', 0), 'https://web.whatsapp.com/send?phone=61412345678&text=' + words);
  assert.strictEqual(link('Mozilla/5.0 (Linux; Android 14) Mobile', 5), 'https://wa.me/61412345678?text=' + words);
  assert.strictEqual(link('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 5), 'https://wa.me/61412345678?text=' + words);
  assert.strictEqual(link('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 0), 'https://web.whatsapp.com/send?phone=61412345678&text=' + words);
});
console.log(pass + ' passed');
