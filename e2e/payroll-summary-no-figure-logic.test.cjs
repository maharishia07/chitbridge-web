'use strict';
// @type: unit
/**
 * payroll-summary-no-figure-logic.test.cjs - payroll build S07 (23 Dec 2026): the Payroll summary paints what the server sent and works nothing out.
 * CARD 17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 *   1 SOURCE: public/app/cap-payroll-summary.js does no arithmetic on a figure (no + - * / % on a *_minor value, no Math., no parseFloat) and moves money only through CBPayRun.figureOf (the one painter).
 *   2 PAINTING (the real files in a vm): HAND FIXTURE as the server sends it (Jun Abara 653846/136400/78462/517446, Kit Lowen 224200/57400/26904/166800, totals 878046/193800/105366/684246) shows exactly 6,538.46 / 1,364.00 / 784.62 / 5,174.46 and 2,242.00 / 574.00 / 269.04 / 1,668.00, totals 8,780.46 / 1,938.00 / 1,053.66 / 6,842.46, and no other number; the income year is named.
 *   3 WORDS: no people says so in words and never a zero figure; available false says per-person lines are not kept yet; the sheet says totals-only and moved-in runs are not here and never names W1 or W2 as a figure.
 *   4 SHOW: before a day is picked nothing is sent; with a day it sends ONE GET /api/people/payroll/ytd?as_at=<day>; a refusal is painted as the server sent it.
 *   5 UNDO: a source that adds two figures fails check 1.
 *   node e2e/payroll-summary-no-figure-logic.test.cjs   (CI only)
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const src = read('cap-payroll-summary.js'), payrun = read('cap-payrun.js');

const arithmetic = (text) => text.split('\n').map((line, at) => [line.replace(/\/\*.*?\*\//g, '').replace(/'[^']*'/g, "''"), at + 1])
  .filter(([line]) => /_minor\s*[-+*/%]|[-+*/%]\s*[a-z_.]*_minor|Math\.|parseFloat|Number\(\s*[a-z_.]*_minor/.test(line.replace(/^\s*\*.*/, ''))).map(([, at]) => at);
assert.deepStrictEqual(arithmetic(src), [], 'cap-payroll-summary.js does arithmetic on a figure at line(s) ' + arithmetic(src).join(','));
assert.ok(/CBPayRun\.figureOf\(minor, cur\)/.test(src), 'money is painted through the one painter');
assert.ok(arithmetic('var net = person.gross_minor - person.withheld_minor;').length === 1, 'UNDO: the sum-it-here shortcut is caught');

function load() {
  const els = {}, calls = [];
  const node = (id) => (els[id] = els[id] || { id, value: '', textContent: '', innerHTML: '', onclick: null });
  ['ps_date', 'ps_show', 'ps_close', 'ps_out'].forEach(node);
  const root = { document: { getElementById: (id) => els[id] || null }, tx: (t) => t, esc: (t) => String(t), CBMoney: { toMajor: (minor) => minor / 100 }, fmtMoney: (major, cur) => cur + ' ' + major.toFixed(2), CBPayDetails: { refusalHtml: (failure) => 'REFUSED ' + failure.code } };
  root.window = root;
  root.CBUiField = { dateWords: (iso) => ({ '2026-07-01': '1 Jul 2026', '2027-06-30': '30 Jun 2027' })[iso] || iso };
  root.CBAction = { run: (button, fn, options) => fn().then((answer) => options.outcome(answer), (failure) => options.onFail('', failure)) };
  root.answers = [];
  root.ui = { action: (name, o) => '<button id="' + o.id + '">' + o.label + '</button>', field: (o) => '<input id="' + o.id + '">' }; /* the shared parts, stood in: this check is about figures and reads */
  root.CBEmployees = { inPlace: { sheet: () => {}, closeSheet: () => {}, actRow: () => '<button id="emp_paysum"></button>', call: (method, url) => { calls.push(method + ' ' + url); const next = root.answers.shift(); return next instanceof Error ? Promise.reject(Object.assign(new Error('x'), { code: next.code })) : Promise.resolve(next); } } };
  vm.runInNewContext(payrun, root, { filename: 'cap-payrun.js' });
  vm.runInNewContext(src, root, { filename: 'cap-payroll-summary.js' });
  return { root, els, calls };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const FIXTURE = {
  available: true, year: { label: '2026-27', start: '2026-07-01', end: '2027-06-30' },
  people: [
    { employee_id: 'a', name: 'Jun Abara', currency: 'AUD', lines: 2, gross_minor: 653846, withheld_minor: 136400, super_minor: 78462, net_minor: 517446 },
    { employee_id: 'b', name: 'Kit Lowen', currency: 'AUD', lines: 1, gross_minor: 224200, withheld_minor: 57400, super_minor: 26904, net_minor: 166800 }
  ],
  totals: { by_currency: [{ currency: 'AUD', n: 2, gross_minor: 878046, withheld_minor: 193800, super_minor: 105366, net_minor: 684246 }] }
};
(async () => {
  const { root, els, calls } = load();
  const html = root.CBPaySummary.answerHtml(FIXTURE);
  ['AUD 6538.46', 'AUD 1364.00', 'AUD 784.62', 'AUD 5174.46', 'AUD 2242.00', 'AUD 574.00', 'AUD 269.04', 'AUD 1668.00', 'AUD 8780.46', 'AUD 1938.00', 'AUD 1053.66', 'AUD 6842.46'].forEach((figure) => assert.ok(html.indexOf(figure) >= 0, 'shows ' + figure + ': ' + html));
  assert.strictEqual((html.match(/AUD [\d.]+/g) || []).length, 12, 'twelve figures: two people and the totals, no other number');
  assert.ok(/2026-27/.test(html) && /1 Jul 2026 – 30 Jun 2027/.test(html) && !/2026-07-01/.test(html), 'the income year is named, its days in the shop format');
  assert.ok(!/653846/.test(html), 'a minor-unit figure is never painted');
  root.CBEmployees.inPlace.E = { people: [{ id: 'a', name: 'Jun Abara' }, { id: 'c', name: 'Mel Soren' }] };
  assert.ok(/Mel Soren<\/td><td class="r"><span class="quiet">No pay this year/.test(root.CBPaySummary.answerHtml(FIXTURE)) && !/Jun Abara<\/td><td class="r"><span class="quiet"/.test(root.CBPaySummary.answerHtml(FIXTURE)), 'a person with no line is listed quietly, one with lines is not');
  root.CBEmployees.inPlace.E = undefined;
  const none = root.CBPaySummary.answerHtml({ available: true, year: FIXTURE.year, people: [], totals: { by_currency: [] } });
  assert.ok(/No pay run with a line for each person/.test(none) && !/AUD/.test(none), 'nobody: said in words, no zero figure');
  assert.ok(/not kept per person in this shop yet/.test(root.CBPaySummary.answerHtml({ available: false, year: null, people: [], totals: { by_currency: [] } })), 'not available: said in words');
  assert.ok(/totals only/.test(src) && !/W1|W2/.test(src.split('\n').filter((line) => !/^\s*\*|^\/\*/.test(line)).join('\n')), 'the sheet says totals-only runs are not here and names no wages box');
  root.CBPaySummary.open();
  els.ps_show.onclick();
  assert.strictEqual(calls.length, 0, 'no day, nothing sent');
  assert.ok(/Pick the day first/.test(els.ps_out.textContent), 'and it says so');
  els.ps_date.value = '2026-12-23'; root.answers.push(FIXTURE);
  els.ps_show.onclick(); await tick();
  assert.deepStrictEqual(calls, ['GET /api/people/payroll/ytd?as_at=2026-12-23'], 'ONE read with the day');
  assert.ok(/AUD 6538\.46/.test(els.ps_out.innerHTML), 'the answer is painted');
  root.answers.push(Object.assign(new Error('x'), { code: 'PAYROLL_SUITE_OFF' }));
  els.ps_show.onclick(); await tick();
  assert.ok(/REFUSED PAYROLL_SUITE_OFF/.test(els.ps_out.innerHTML), 'a refusal is painted as the server sent it');
  console.log('payroll-summary-no-figure-logic: ok');
})().catch((err) => { console.log('FAIL ' + err.message); process.exit(1); });
