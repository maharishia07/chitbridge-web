'use strict';
// @guard
/**
 * risk-list-page-1227.test.cjs - the Compliance list of Risk & Compliance: the frame of the page, the compliance part and the renewal box, painted from the server's own answers.
 * OWNER     cb-compliance
 * RISK      ui: the page adds, rounds and dates nothing itself; a failed read is said; a registry check is kept only on its own number
 * CARD 21-compliance-attestation-and-trade/README
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

/* the page does no work of its own */
const code = read('public/app/cap-books-risk.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
for (const rule of [/\bMath\./, /\.reduce\(/, /parseFloat|parseInt|Number\(/, /getTime\(|86400|\bnew Date\(/, /\.query\(|\bfetch\(/]) assert.ok(!rule.test(code), 'cap-books-risk.js does its own work: ' + rule);

/* a part file is fetched by books-places.js and adds itself at once, so the frame is a plain script before that fetcher */
const accounts = require('../e2e/lib/page-text.cjs').pageText('accounts.html'); /* the page with its page scripts, through the one reader */
const frameAt = accounts.indexOf('<script src="/app/risk-parts.js">');
assert.ok(frameAt >= 0 && frameAt < accounts.indexOf('<script src="/app/books-places.js">'), 'risk-parts.js must stand before books-places.js');

const fill = (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => (name in values ? values[name] : all));
let apiAnswer = () => Promise.reject(new Error('the books are asleep'));
const toasts = [], opened = [];
Object.assign(global, {
  tx: (words) => words, txf: fill, txn: (one, many, count) => fill(count === 1 ? one : many, { count: count }), esc: (words) => String(words),
  bkMoney: (minor, currency) => (currency || '') + ' ' + minor, bkDate: (day) => day, cbRefusalSaid: (error, fallback) => error.message || fallback,
  api: (name, options) => apiAnswer(name, options), console: Object.assign({}, console, { warn: () => {} })
});
require('../public/app/risk-words.js');
const frame = require('../public/app/risk-parts.js');
require('../public/app/place-risk-compliance.js');
const page = require('../public/app/cap-books-risk.js');

/* switched off, nothing new is drawn; switched on, one part */
assert.deepStrictEqual(frame.shown({}), [], 'with no switch nothing new is drawn');
global.bookForm = (word) => word === 'risk-compliance';
const part = frame.shown({})[0];
assert.strictEqual(part.key, 'compliance');

const say = { tx: (words) => words, txf: fill, esc: (words) => String(words), money: (minor) => 'AUD ' + minor, date: (day) => day };
const kind = { key: 'compliance', label: 'Compliance', state: 'looked', checks: [{ key: 'returns', state: 'looked' }], groups: [{ rule: 'return_overdue', count: 1 }], items: [], counts: { in_order: 1 },
  register: [{ key: 'paper|std|licence', check: 'own_papers', what: 'Licence', state: 'in_order', paper: 'renew_soon', days_left: 5, valid_until: '2026-12-31', earlier_until: '2025-12-31', earlier: true, screen: 'readiness' }] };
assert.deepStrictEqual(frame.tile(part, { kind: kind, say: say, answer: { summary: {} } }), { big: '1 return late', under: '', bad: true });
assert.deepStrictEqual(frame.tile(part, { kind: { key: 'compliance', state: 'failed' }, say: say }), { big: 'Could not be read', under: '', bad: false });
const body = frame.body(part, { kind: kind, say: say });
assert.ok(body.includes('In order <b>1</b>') && body.includes('data-testid="rk-register"') && !body.includes('returns closed more than'), 'the part: ' + body);
assert.strictEqual(frame.body(part, { kind: { key: 'compliance', register: [] }, say: say }), '', 'a server without the list leaves the page as it is');
/* what comes next is one line: a month needs no year mark, the period is said once, a quarter keeps its year */
const sayFilled = { tx: (words) => words, date: (day) => day, esc: say.esc, money: say.money, txf: (words, vars) => words.replace(/\{(\w+)\}/g, (all, name) => vars[name]) };
const nextUp = (what, period) => frame.body(part, { kind: Object.assign({}, kind, { register: [{ key: 'returns|N', check: 'returns', what: what, period: period, due: '2027-01-21', state: 'coming', screen: 'gstclose' }] }), say: sayFilled });
assert.ok(nextUp('BAS FY27 Dec 2026', 'FY27 Dec 2026').includes('Coming: BAS Dec 2026, due 2027-01-21'), 'the month once, no year mark: ' + nextUp('BAS FY27 Dec 2026', 'FY27 Dec 2026'));
assert.ok(nextUp('BAS FY27 Q2', 'FY27 Q2').includes('Coming: BAS FY27 Q2, due 2027-01-21'), 'a quarter keeps its year');
/* a return closed in the books is not a return lodged: the count that takes it in says so */
const closedReturn = { key: 'returns|Q1', check: 'returns', what: 'BAS Q1', state: 'in_order', screen: 'gstclose' };
assert.ok(frame.body(part, { kind: Object.assign({}, kind, { register: [closedReturn] }), say: say }).includes('In order or closed in the books <b>1</b>'), 'the count with a closed return');

/* a privacy request has a legal day: the band is never clean while one is open */
const band = page.rkBand({ key: 'compliance', label: 'Compliance', state: 'looked', groups: [{ rule: 'privacy_request', words: 'Privacy requests open', count: 1 }], items: [{ rule: 'privacy_request', date: '2027-01-09', late: false }] });
assert.ok(band.includes('Privacy request') && !band.includes('Nothing open'), 'an open privacy request is not shown: ' + band);

/* the renewal box: the same number keeps the stored reference and so the check; another number or a file is a new record; a read that fails opens no box and says so */
global.UI = { readiness: { clearances: [{ standard: 'std', doc: 'licence', verified_at: '2026-01-01', evidence_ref: 'AB 12' }] } };
require('../public/app/chit-send.js'); /* the one mint the renewal box uses (CBChitSend), real: it sends through the api stood in above */
const renew = new Function(read('public/app/cap-readiness-renew.js') + '\nreturn { rdPaper, rdKeptRef, rdEvidence, rdSave, rdRenewAsked };')();
const paper = renew.rdPaper('std', 'licence');
assert.strictEqual(renew.rdKeptRef(paper, null, ''), 'AB 12');
assert.strictEqual(renew.rdKeptRef(paper, null, 'ab12'), 'AB 12');
assert.strictEqual(renew.rdKeptRef(paper, null, 'CD34'), null);
assert.strictEqual(renew.rdKeptRef(paper, { name: 'new.pdf' }, ''), null);
Object.assign(global, { location: { search: '?renew=std%7Clicence%7CLicence', pathname: '/app.html', hash: '' }, history: { replaceState: () => {} }, toast: (words) => toasts.push(words), gatherReadiness: () => opened.push(1) });
apiAnswer = () => Promise.reject(new Error('The paper could not be read now.'));
/* after a save the box says what the server answered, never words of its own; a refusal reaches the box, which keeps what was filled in */
async function saying() {
  const paper = { standard: 'std', doc: 'other' };
  const answers = (save) => (name) => (name === 'createChit' ? Promise.resolve({ chit_id: 'c1' }) : save());
  global.gatherAttach = () => Promise.resolve(false); /* cap-readiness.js has the real one */
  for (const message of ['Clearance gathered', 'Recorded without the document: your shop does not hold it, so it does not count as met']) {
    toasts.length = 0;
    apiAnswer = answers(() => Promise.resolve({ message: message }));
    await renew.rdSave(paper, 'N1', null, null);
    assert.deepStrictEqual(toasts, [message]);
  }
  toasts.length = 0;
  apiAnswer = answers(() => Promise.resolve({ message: 'Clearance gathered' }));
  await renew.rdSave(paper, '', { name: 'a.pdf' }, null);
  assert.ok(toasts.length === 1 && toasts[0].startsWith('Clearance gathered') && toasts[0].includes('The document did not go'), 'a file that did not go is said: ' + toasts[0]);
  toasts.length = 0;
  apiAnswer = answers(() => Promise.reject(new Error('The record could not be read just now, so nothing was changed. Try again.')));
  await assert.rejects(renew.rdSave(paper, 'N1', null, null), /Try again/);
  assert.deepStrictEqual(toasts, [], 'a refused save says nothing as done');
  /* a chit is evidence only with its file: a number alone is sent as typed, and a date alone keeps what is stored */
  apiAnswer = answers(() => Promise.resolve({ message: 'x' }));
  assert.strictEqual((await renew.rdEvidence(paper, 'N1', null)).ref, 'N1');
  assert.strictEqual((await renew.rdEvidence(paper, '', null)).ref, '');
  assert.strictEqual((await renew.rdEvidence(paper, 'N1', { name: 'a.pdf' })).ref, 'N1', 'a file that did not go leaves the number, not an empty record');
  global.gatherAttach = () => Promise.resolve(true);
  assert.strictEqual((await renew.rdEvidence(paper, '', { name: 'a.pdf' })).ref, 'c1');
  global.UI.readiness.clearances.push({ standard: 'std', doc: 'held', evidence_ref: 'c9' });
  assert.strictEqual((await renew.rdEvidence({ standard: 'std', doc: 'held' }, '', null)).ref, 'c9');
}

renew.rdRenewAsked().then(() => {
  assert.deepStrictEqual([toasts, opened], [['The paper could not be read now.'], []]);
  return saying();
}).then(() => {
  console.log('risk-list-page: 18 cases, 0 failed');
}).catch((failure) => { process.stdout.write('FAIL ' + failure.message + '\n'); process.exit(1); });
