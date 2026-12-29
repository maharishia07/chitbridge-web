'use strict';
/**
 * books-risk-form.test.cjs - Risk & Compliance in the front page's shape (public/app/risk-form.js on figure-page.js): Do first chooses the part shown,
 * the Credit table says the server's figures by age, and a figure not read is said, never a nought.
 * CARD 21-compliance-attestation-and-trade/README
 */
const assert = require('assert');

const fill = (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => (name in values ? values[name] : all));
let duesAnswer;
Object.assign(global, {
  tx: (words) => words, txf: fill, txn: (one, many, count) => fill(count === 1 ? one : many, { count: count }), esc: (words) => String(words),
  bkMoney: (minor) => 'A$' + minor, bkDate: (day) => day, rkMoney: (minor) => 'A$' + minor, rkDate: (day) => day, cbSeveralAges: (n) => n + ' in more than one age',
  cbRefusalSaid: (error, fallback) => error.message || fallback, api: () => duesAnswer(),
  bookForm: (part) => part === 'risk-credit' || part === 'risk-compliance'
});
require('../public/app/risk-words.js');
const Parts = require('../public/app/risk-parts.js');
require('../public/app/risk-first.js');
require('../public/app/risk-dues.js');
require('../public/app/place-risk-credit.js');
require('../public/app/place-risk-compliance.js');
require('../public/app/figure-page.js');
const Form = require('../public/app/risk-form.js');

const credit = { key: 'credit', label: 'Credit', state: 'looked', amount_minor: 900, late_count: 3, checks: [], items: [], groups: [{ rule: 'over_60', count: 2, amount_minor: 600 }, { rule: 'up_to_30', count: 1, amount_minor: 300 }] };
const compliance = { key: 'compliance', label: 'Compliance', state: 'looked', checks: [], items: [], groups: [{ rule: 'return_overdue', count: 5 }] };
global.RISK = { answer: { kinds: [credit, compliance], summary: {} }, partData: {} };
Object.assign(global, {
  rkPartContext: (part, kind) => ({ kind: kind, answer: global.RISK.answer, say: { tx: tx, txf: txf, esc: esc, money: rkMoney, date: rkDate } }),
  rkStillReading: () => false, rkStateWords: () => 'Not looked at', rkBandPoints: () => [], rkBandLines: () => '', rkOpenLink: (key) => '<a data-rk-go="' + key + '"></a>',
  rkPaint: () => paint()
});

let painted = '';
const host = { classList: { add: () => {} }, contains: () => false, querySelector: () => null, addEventListener: () => {}, set innerHTML(html) { painted = html; }, get innerHTML() { return painted; } };
const paint = () => Form.paint(host, Parts.shown({}).filter((part) => part.key === 'credit' || part.key === 'compliance'));

async function main() {
  duesAnswer = () => new Promise(() => {}); /* the dues read is still away */
  paint();
  /* the first thing to do is the late returns: that part shows first, and only that one */
  assert.ok(painted.includes('Close 5 late returns') && painted.includes('data-testid="rk-compliance"') && !painted.includes('data-testid="rk-credit"'), painted);
  assert.ok(painted.indexOf('data-testid="rk-first"') > painted.indexOf('cb-figure-bar') && painted.indexOf('data-testid="rk-first"') < painted.indexOf('cb-figure-row'), 'Do first stands above the figures');
  assert.strictEqual(Form.pick('market'), false, 'a kind that is off is not chosen');
  assert.strictEqual(Form.pick('credit'), true);
  assert.ok(painted.includes('data-testid="rk-credit"') && !painted.includes('data-testid="rk-compliance"'), painted);
  assert.ok(painted.includes('Being read') && !painted.includes('A$0'), 'not read yet is said: ' + painted);

  /* the server's figures by age; no count beside money not yet due */
  global.RISK.answer = { kinds: global.RISK.answer.kinds, summary: {} };
  duesAnswer = () => Promise.resolve({ aged_totals: { customer: { not_due: 4400 } }, side_net: { customer: { owed_minor: 5300 } } });
  paint();
  await new Promise((done) => setTimeout(done, 0));
  paint();
  assert.ok(painted.includes('A$600') && painted.includes('A$300') && painted.includes('Not due yet') && painted.includes('A$4400') && painted.includes('A$5300'), painted);
  assert.ok(painted.includes('data-rk-pop="over_60"') && !painted.includes('31–60 days'), 'a line opens its age; an age the server did not send has none');
  assert.ok(!painted.includes('Nobody is late'));
  console.log('books-risk-form: 9 cases, 0 failed');
}
main().catch((failure) => { console.error(failure.message); process.exit(1); });
