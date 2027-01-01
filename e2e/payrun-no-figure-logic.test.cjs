'use strict';
// @type: unit
/**
 * payrun-no-figure-logic.test.cjs - payroll build S04 (23 Dec 2026): the Pay run screen paints what the server sent and works nothing out.
 * CARD 17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 *   1 SOURCE: public/app/cap-payrun.js does no arithmetic on a figure (no + - * / % on a *_minor value, no Math., no parseFloat) and moves money only through CBMoney.toMajor.
 *   2 PAINTING (the real file in a vm, stand-in money unit): HAND CASE 10 as the server sends it (Jun Abara 326923/68200/39231/258723, Kit Lowen 224200/57400/26904/166800, Mel Soren 200000/30000/24000/170000,
 *     totals 751123/155600/90135/595523 = 7,511.23 / 1,556.00 / 901.35 / 5,955.23) shows exactly those figures and no other number; a refused line shows the server's sentence and code, no figure; no totals says so in words.
 *   3 FLAG: the button is drawn only when flags.payroll_suite is 'on' (a missing flag, 'off' and a failed policy read draw nothing).
 *   5 POST (S05): Post before any Work out sends nothing and says so; after Work out it sends the SAME lines, the typed period and the basis the server stamped, unread; a held answer (state waiting_accept), a repeat (duplicate) and a posted run each say their own words; a refusal (PAY_RUN_CHANGED) is painted as the server sent it.
 *   4 UNDO: a source that adds two figures (the old "sum it here" shortcut) fails check 1.
 *   node e2e/payrun-no-figure-logic.test.cjs   (CI only)
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const FILE = path.join(__dirname, '..', 'public', 'app', 'cap-payrun.js');
const src = fs.readFileSync(FILE, 'utf8');

/** the lines of a source that do arithmetic on a figure (a *_minor value beside an operator, a Math call, parseFloat, a Number() of a figure) */
const arithmetic = (text) => text.split('\n').map((line, at) => [line.replace(/\/\*.*?\*\//g, '').replace(/'[^']*'/g, "''"), at + 1])
  .filter(([line]) => /_minor\s*[-+*/%]|[-+*/%]\s*[a-z_.]*_minor|Math\.|parseFloat|Number\(\s*[a-z_.]*_minor/.test(line.replace(/^\s*\*.*/, ''))).map(([, at]) => at);
assert.deepStrictEqual(arithmetic(src), [], 'cap-payrun.js does arithmetic on a figure at line(s) ' + arithmetic(src).join(','));
assert.ok(/CBMoney\.toMajor\(minor, cur\)/.test(src), 'money moves through the one unit');
assert.ok(arithmetic('var net = line.gross_minor - line.withheld_minor;').length === 1, 'UNDO: the sum-it-here shortcut is caught');
assert.ok(arithmetic('var total = a.gross_minor + b.gross_minor;').length === 1, 'UNDO: adding two figures is caught');

function load() {
  const root = { document: { getElementById: () => null }, CBEmployees: { inPlace: {} }, tx: (t) => t, esc: (t) => String(t), CBMoney: { toMajor: (minor) => minor / 100 }, fmtMoney: (major, cur) => cur + ' ' + major.toFixed(2) };
  /* the shared parts the sheet is drawn with, standing in */
  root.ui = { action: (name, o) => '<button id="' + o.id + '">' + o.label + '</button>', field: (o) => '<input id="' + o.id + '">' };
  root.CBList = { injectCss: () => {}, nextTable: (o) => JSON.stringify(o.rows) };
  root.window = root;
  vm.runInNewContext(src, root, { filename: 'cap-payrun.js' });
  return root;
}
const root = load();
const LINES = [
  { person_id: 'a', gross_minor: 326923, withheld_minor: 68200, super_minor: 39231, net_minor: 258723 },
  { person_id: 'b', gross_minor: 224200, withheld_minor: 57400, super_minor: 26904, net_minor: 166800 },
  { person_id: 'c', gross_minor: 200000, withheld_minor: 30000, super_minor: 24000, net_minor: 170000 }
];
const WANT = [['AUD 3269.23', 'AUD 682.00', 'AUD 392.31', 'AUD 2587.23'], ['AUD 2242.00', 'AUD 574.00', 'AUD 269.04', 'AUD 1668.00'], ['AUD 2000.00', 'AUD 300.00', 'AUD 240.00', 'AUD 1700.00']];
LINES.forEach((line, at) => {
  const html = root.CBPayRun.lineHtml(line, 'AUD');
  WANT[at].forEach((figure) => assert.ok(html.indexOf(figure) >= 0, 'line ' + at + ' shows ' + figure + ': ' + html));
  assert.strictEqual((html.match(/AUD [\d.]+/g) || []).length, 4, 'line ' + at + ' shows four figures and no other');
});
const totals = root.CBPayRun.totalsHtml({ by_currency: [{ currency: 'AUD', n: 3, gross_minor: 751123, withheld_minor: 155600, super_minor: 90135, net_minor: 595523 }] });
['AUD 7511.23', 'AUD 1556.00', 'AUD 901.35', 'AUD 5955.23'].forEach((figure) => assert.ok(totals.indexOf(figure) >= 0, 'totals show ' + figure + ': ' + totals));
const refused = root.CBPayRun.lineHtml({ person_id: 'd', refused: { code: 'PAY_CALC_NO_PAY', reason: 'No pay details are kept for this person.' } }, 'AUD');
assert.ok(/data-cb-error-code="PAY_CALC_NO_PAY"/.test(refused) && /No pay details are kept/.test(refused) && !/AUD [\d.]+/.test(refused), 'a refused line shows the server sentence and code, no figure');
assert.ok(/every line is worked out/.test(root.CBPayRun.totalsHtml(null)), 'no totals is said in words');
/* S04 variance: the server's last and change painted as sent (Kit 2,280.00 against 2,242.00 = +38.00); a first run says so; a drop is painted with its own sign */
const varied = root.CBPayRun.lineHtml({ person_id: 'b', gross_minor: 228000, withheld_minor: 57400, super_minor: 26904, net_minor: 170600, last: { pay_date: '2026-09-25', gross_minor: 224200, net_minor: 166800 }, change: { gross_minor: 3800, net_minor: 3800 } }, 'AUD');
assert.ok(/Gross AUD 38\.00 more than on 2026-09-25 \(AUD 2242\.00\)/.test(varied), 'the variance is painted as sent: ' + varied);
assert.ok(/Gross AUD 38\.00 less than on 2026-09-25 \(AUD 40\.00\)/.test(root.CBPayRun.lineHtml({ person_id: 'b', gross_minor: 1, withheld_minor: 0, super_minor: 0, net_minor: 1, last: { pay_date: '2026-09-25', gross_minor: 4000, net_minor: 4000 }, change: { gross_minor: -3800, net_minor: -3800 } }, 'AUD')), 'a drop is said as less');
assert.ok(/First run for this person/.test(root.CBPayRun.lineHtml(LINES[0], 'AUD')), 'no last: a first run, said in words, never a zero');
assert.strictEqual(root.CBPayRun.lineHtml(LINES[0], ''), root.CBPayRun.lineHtml(LINES[0], '').replace(/AUD [\d.]+/g, '\u2014'), 'no currency: a dash, never a minor-unit number as a major one');
assert.ok(!/326923/.test(root.CBPayRun.lineHtml(LINES[0], '')), 'a minor-unit figure is never painted');

/** the button is drawn only for an explicit 'on' */
function barFor(answer, fail) {
  const r = load();
  let inserted = 0;
  const node = { insertAdjacentHTML() { inserted++; } };
  r.CBEmployees.inPlace = { call: () => (fail ? Promise.reject(new Error('x')) : Promise.resolve(answer)), actRow: () => '<button id="emp_payrun"></button>' };
  r.CBPayRun.bar(node);
  return new Promise((resolve) => setTimeout(() => resolve(inserted), 10));
}
/** the sheet opened over a stand-in page: elements by id, the calls the screen made, the answers a test chooses */
function sheet(answers) {
  const r = load(), els = {}, calls = [];
  const node = (id, value) => (els[id] = els[id] || { id, value: value || '', textContent: '', innerHTML: '', onclick: null });
  ['pr_date', 'pr_from', 'pr_to', 'pr_work', 'pr_post', 'pr_close', 'pr_out', 'pr_totals', 'pr_h_0'].forEach((id) => node(id));
  r.document.getElementById = (id) => els[id] || null;
  r.CBMoney = { toMajor: (minor) => minor / 100 };
  r.CBPayDetails = { rateCurrency: () => 'AUD', refusalHtml: (failure) => 'REFUSED ' + failure.code };
  r.CBAction = { run: (button, fn, options) => fn().then((answer) => options.outcome(answer), (failure) => options.onFail('', failure)) };
  r.CBEmployees = { inPlace: { E: { people: [{ id: 'p1', name: 'Jun Abara', state: 'on' }] }, sheet: () => {}, closeSheet: () => {}, actRow: () => '', call: (method, url, body) => { calls.push([method, url, body]); const next = answers.shift(); return next instanceof Error ? Promise.reject(Object.assign(new Error('x'), { code: next.code })) : Promise.resolve(next); } } };
  r.CBPayRun.open();
  return { els, calls };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
async function postChecks() {
  const first = sheet([]);
  first.els.pr_post.onclick();
  assert.strictEqual(first.calls.length, 0, 'Post before Work out sends nothing');
  assert.ok(/Work the run out first/.test(first.els.pr_out.textContent), 'and says so');
  const worked = { lines: [{ person_id: 'p1', gross_minor: 326923 }], totals: { by_currency: [{ currency: 'AUD', gross_minor: 326923 }] }, basis: 'ab12'.repeat(8) };
  const run = sheet([worked, { ok: true, entry_id: 'e1' }]);
  run.els.pr_date.value = '2026-07-17'; run.els.pr_from.value = '2026-07-04'; run.els.pr_to.value = '2026-07-17'; run.els.pr_h_0.value = '38';
  run.els.pr_work.onclick(); await tick();
  run.els.pr_post.onclick(); await tick();
  const sent = run.calls[1];
  assert.strictEqual(sent[0] + ' ' + sent[1], 'POST /api/people/pay-run', 'Post goes to the pay run door');
  assert.strictEqual(JSON.stringify(sent[2]), JSON.stringify({ pay_date: '2026-07-17', extra_pay_period: false, lines: [{ person_id: 'p1', hours: '38' }], period_from: '2026-07-04', period_to: '2026-07-17', basis: worked.basis }), 'the same lines, the typed period and the stamp, unread');
  assert.ok(/Posted to the books/.test(run.els.pr_out.textContent), 'posted is said');
  assert.ok(/owner to approve/.test(root.CBPayRun.postedWords({ state: 'waiting_accept' })), 'held is said');
  assert.ok(/already posted/.test(root.CBPayRun.postedWords({ ok: true, duplicate: true })), 'a repeat is said');
  const changed = sheet([worked, Object.assign(new Error('x'), { code: 'PAY_RUN_CHANGED' })]);
  changed.els.pr_date.value = '2026-07-17'; changed.els.pr_from.value = '2026-07-04'; changed.els.pr_to.value = '2026-07-17';
  changed.els.pr_work.onclick(); await tick(); changed.els.pr_post.onclick(); await tick();
  assert.ok(/REFUSED PAY_RUN_CHANGED/.test(changed.els.pr_out.innerHTML), 'a changed run is painted as the server sent it');
}
(async () => {
  await postChecks();
  assert.strictEqual(await barFor({ flags: { payroll_suite: 'on' } }), 1, 'on: the button is drawn');
  assert.strictEqual(await barFor({ flags: { payroll_suite: 'off' } }), 0, 'off: nothing');
  assert.strictEqual(await barFor({ flags: {} }), 0, 'missing: nothing');
  assert.strictEqual(await barFor({}), 0, 'no flags: nothing');
  assert.strictEqual(await barFor(null, true), 0, 'a failed policy read: nothing');
  console.log('payrun-no-figure-logic: ok');
})().catch((err) => { console.log('FAIL ' + err.message); process.exit(1); });
