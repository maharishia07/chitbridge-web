/* bank-hidden-books.test.cjs - Bank home: books this person may not see say "hidden"; a read that failed says it could not be read; a real 0 stays 0.
 * The functions are lifted from public/app/bank-flow.js and run with plain stand-ins for the page around them. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const file = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-flow.js'), 'utf8').replace(/\r\n/g, '\n');
const lift = (name) => {
  let at = file.indexOf('\nasync function ' + name + '(');
  if (at < 0) at = file.indexOf('\nfunction ' + name + '(');
  return at < 0 ? '' : file.slice(at, file.indexOf('\n}\n', at) + 3);
};

/** one account read by `read`, then the total: what each cell says */
async function cells(read, blind) {
  const said = {};
  const stand = {
    BFL_PAGE: { box: 0, figures: {} },BFL_SIGHT: { blind: !!blind }, tx: (w) => w, CBBankWords: require('../public/app/bank-words.js'),bkQuiet() {}, bkcToday: () => '2026-12-28',
    bkcRead: read, bkcBalanceAt: (reply) => (reply.closing === undefined ? 0 : reply.closing), bflAsked: () => [{ account_id: 'a', code: '1100' }],
    bflBankOf: () => ({ minor: 100000, day: '2026-11-30', currency: 'AUD' }), bflApart: (bank, books) => bank.minor - books.minor,
    bflFigure: (minor) => 'F' + minor, bflDiffWords: (apart) => 'D' + apart, bflSayToLook() {}, bflSay: (id, words) => (said[id] = words),
    bflTotal: (list) => (list.length ? { minor: list.reduce((sum, one) => sum + one.minor, 0), currency: 'AUD' } : null)
  };
  const names = ['bflReadRow', 'bflKeep', 'bflRowHidden','bflRowFailed', 'bflReadAll', 'bflFill'];
  const body = names.map(lift).join('\n');
  new Function(...Object.keys(stand), body + '\nreturn bflFill;')(...Object.values(stand))({});
  await new Promise((done) => setTimeout(done, 5));
  return [said['bank-flow-books-a'], said['bank-flow-diff-a'], said['bank-flow-total-books'], said['bank-flow-total-diff']];
}
const refused = () => Promise.reject(Object.assign(new Error('no'), { status: 403, code: 'COST_BLIND' }));
const broken = () => Promise.reject(new TypeError('Failed to fetch'));

test('a refused read, or an answer with its figures taken off, says hidden in the row and in the total', async () => {
  const hidden = ['hidden', 'hidden', 'hidden', 'hidden'];
  assert.deepStrictEqual(await cells(refused), hidden);
  assert.deepStrictEqual(await cells(async () => ({ cost_hidden: true })), hidden);
  assert.deepStrictEqual(await cells(broken, true), hidden);
});
test('a read that failed says it could not be read', async () => {
  assert.deepStrictEqual(await cells(broken), ['Could not read your books', 'not known', '—', '—']);
});
test('a real 0 stays 0', async () => {
  assert.deepStrictEqual(await cells(async () => ({ closing: 0, currency: 'AUD' })), ['F0', 'D100000', 'F0', 'D100000']);
});
