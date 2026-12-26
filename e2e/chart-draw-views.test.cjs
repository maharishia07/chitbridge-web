/**
 * chart-draw-views.test.cjs — ACC-460: the ONE period chart with a view switch (public/app/chart-draw-views.js, CBDraw), run outside the browser.
 * Four views from one series, the currency on every value, the choice remembered, the fallback when storage throws, the period keys and blanks.
 * Run: node e2e/chart-draw-views.test.cjs   (exit 1 on any failure)
 */
// UNIT      26/Charts
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let failures = 0;
const check = (condition, message) => {
  console.log((condition ? '  ok ' : '  FAIL ') + message);
  if (!condition) failures++;
};
const ctx = { console, esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read('engine/chart-draw.js'), ctx);
vm.runInContext(read('app/chart-draw-views.js'), ctx);
vm.runInContext(read('app/chart-draw-axis.js'), ctx); vm.runInContext(read('app/chart-draw-period.js'), ctx);
vm.runInContext(read('app/chart-draw-table.js'), ctx);
const D = ctx.CBDraw;
const fmt = (minor) => '$' + (minor / 100).toFixed(2);
const points = [
  { key: '2026-04', label: 'Apr', value: 120000, title: 'Apr' },
  { key: '2026-05', label: 'May', value: null, title: 'May' },
  { key: '2026-06', label: 'Jun', value: -5000, title: 'Jun' },
  { key: '2026-07', label: 'Jul', value: 250000, title: 'Jul' }
];

console.log('four views, one series');
check(D.seriesViews.join() === 'line,columns,bars,table', 'the views are line, columns, bars, table');
for (const view of D.seriesViews.filter((name) => name !== 'table')) {
  const out = D.series(view, points, { fmt, tid: 't', aria: 'Sales' });
  check(out.includes('data-view="' + view + '"'), view + ' draws');
  for (const want of ['$1200.00', '$-50.00', '$2500.00']) check(out.includes(want), view + ' shows ' + want + ' with its symbol');
  check(!/\$NaN|\$0\.00/.test(out.replace(/<text[^>]*data-axis="amount"[^>]*>[^<]*<\/text>/g, '')), view + ' draws a blank month as blank, never a zero'); /* the side amounts of the axis are not a month's figure */
}
check(!D.series('line', points, { fmt }).includes('rotate(-90'), 'line values stand level where there is room');
check(!D.series('columns', points, { fmt }).includes('rotate(-90'), 'column values stand level (26 Dec)');
check(!D.series('bars', points, { fmt }).includes('rotate(-90'), 'bar values sit at the bar end, not rotated');
check(D.series('nonsense', points, { fmt }).includes('data-view="line"'), 'an unknown view is the Line default');
check(!/data-view-pick|cb-cv-switch/.test(host0()), 'the type is a dropdown at every width, no segmented switch');
check(D.series('line', [], { fmt }) === '' && D.series('line', points, {}) === '', 'no points or no formatter draws nothing');
check(D.series('table', points, { fmt }) === '' && D.seriesRows(points, { fmt })[1].amount === '' && D.seriesRows(points, { fmt })[0].amount === '$1200.00', "the table is the list control's: series() draws no hand table; the rows carry the amount with its symbol, empty for a blank month");

console.log('the caption, the per-month hooks and the table words');
{
  const filled = D.periodFill(['2026-03', '2026-04', '2026-05', '2026-06'], { '2026-04': 1000, '2026-05': 1500 }, { first: '2026-04', last: '2026-05' });
  check(filled[0].reason === 'before' && filled[3].reason === 'later' && filled[1].reason === null, 'a blank month carries its reason: before the books / later');
  check(D.seriesCaption(filled, { firstKey: '2026-04', monthWord: (k) => 'Apr 2026' }) === 'no books before Apr 2026', 'the caption names what is blank and from when');
  check(D.seriesCaption(points, {}) === '', 'nothing blank by reason, no caption');
  const hooks = { fmt, tid: 'h', hrefOf: (k) => '#/m/' + k, colourOf: (k) => (k === '2026-07' ? 'var(--bad)' : null), noteOf: (k) => (k === '2026-07' ? 'Owed' : null), changeOf: (k) => (k === '2026-07' ? '+1,000' : null) };
  for (const view of ['line', 'columns', 'bars']) {
    const out = D.series(view, points, hooks);
    check(out.includes('<a href="#/m/2026-07">') && !out.includes('#/m/2026-05'), view + ': a valued month links, a blank month does not');
    check(out.includes('var(--bad)') && out.includes('Owed'), view + ': the month colour and its note are drawn');
  }
  const rows = D.seriesRows(filled.concat(points.slice(3)), hooks);
  check(rows[0].note === 'No books' && rows[3].note === 'Not yet', 'a table row says No books / Not yet for a blank month');
  const last = rows[rows.length - 1];
  check(last.change === '+1,000' && last.note === 'Owed' && last.month.includes('<a href="#/m/2026-07">'), "a table row carries the caller's Change text, the note and the month link");
  check(D.seriesColumns(hooks).map((c) => c.key).join() === 'month,amount,change,note' && D.seriesColumns({ fmt }).map((c) => c.key).join() === 'month,amount,note', 'the Change column exists only when the caller gives changeOf');
  const mounts = [];
  const bodyHost = { ownerDocument: null, innerHTML: '', addEventListener() {}, querySelector: () => ({ id: 'body' }) };
  ctx.CBList = { mount: (el, opts) => mounts.push(opts) };
  D.seriesMount(bodyHost, points, { fmt, view: 'table', storage: { getItem: () => null, setItem() {} } });
  check(mounts.length === 1 && mounts[0].rows().length === 4 && mounts[0].columns.length === 3, 'the Table view mounts the ONE list control (CBList) with a row per month');
  check(!/<thead|<table/.test(bodyHost.innerHTML), 'no hand-drawn table header');
  delete ctx.CBList;
}
check((D.series('line', points, { fmt }).match(/data-point=/g) || []).length === 4, 'every month is a clickable point');

console.log('the remembered choice');
function host0() {
  const h = { ownerDocument: null, innerHTML: '', addEventListener() {} };
  D.seriesMount(h, points, { fmt, storage: { getItem: () => null, setItem() {} } });
  return h.innerHTML + (h.innerHTML.includes('<select') ? '' : 'NOSELECT');
}
const store = {};
const good = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => void (store[k] = v) };
const bad = {
  getItem() {
    throw new Error('denied');
  },
  setItem() {
    throw new Error('denied');
  }
};
check(D.remembered('k', 'line', good) === 'line', 'nothing stored → the default');
check(D.remember('k', 'bars', good) === true && D.remembered('k', 'line', good) === 'bars', 'a stored choice comes back');
check(D.remembered('k', 'line', bad) === 'line', 'storage that throws on read → the default');
check(D.remember('k', 'bars', bad) === false, 'storage that throws on write → false, no crash');

console.log('the mounted switch (a minimal DOM)');
{
  const listeners = {};
  const host = { ownerDocument: null, innerHTML: '', addEventListener: (type, fn) => (listeners[type] = fn) };
  const clicked = [];
  const mount = D.seriesMount(host, points, { fmt, storeKey: 'sw', storage: good, onPoint: (p) => clicked.push(p.key) });
  check(mount.view() === 'line', 'first paint is Line');
  const fire = (type, attrs) =>
    listeners[type]({ target: { closest: (sel) => (attrs[sel] ? { getAttribute: () => attrs[sel] } : null), classList: { contains: () => false } } });
  listeners.change({ target: { value: 'columns', classList: { contains: (name) => name === 'cb-cv-select' } } });
  check(mount.view() === 'columns' && store.sw === 'columns' && host.innerHTML.includes('data-view="columns"'), 'a pick repaints and is remembered');
  fire('click', { '[data-point]': '2026-07' });
  check(clicked.join() === '2026-07', 'a click on a month calls onPoint with that point');
  const again = D.seriesMount({ ownerDocument: null, innerHTML: '', addEventListener() {} }, points, { fmt, storeKey: 'sw', storage: good });
  check(again.view() === 'columns', 'the next visit starts on the remembered view');
  const gone = D.seriesMount({ ownerDocument: null, innerHTML: '', addEventListener() {} }, points, { fmt, storeKey: 'sw', storage: bad });
  check(gone.view() === 'line', 'storage that throws → Line, and the chart still paints');
}

console.log('the period (a seam beside the series)');
const iso = (k) => k;
const fy = D.periodKeys('fy', { year: 2026, month: 12 }, 0, 4);
check(fy.keys.length === 12 && fy.keys[0] === '2026-04' && fy.keys[11] === '2027-03', 'FY from April holding Dec 2026 = Apr 2026..Mar 2027');
check(D.periodKeys('fy', { year: 2026, month: 2 }, 0, 4).keys[0] === '2025-04', 'Feb 2026 is in the FY that began Apr 2025');
check(D.periodKeys('fy', { year: 2026, month: 12 }, -1, 4).keys[0] === '2025-04', '‹ steps back a whole year');
const l13 = D.periodKeys('last13', { year: 2026, month: 12 }, 0, 4);
check(l13.keys.length === 13 && l13.keys[0] === '2025-12' && l13.keys[12] === '2026-12', 'last 13 months = Dec 2025..Dec 2026');
const cal = D.periodKeys('calendar', { year: 2026, month: 12 }, 1, 4);
check(cal.keys[0] === '2027-01' && cal.keys[11] === '2027-12', 'calendar year steps with › to 2027');
check(D.periodKeys('zzz', { year: 2026, month: 12 }, 0, 4).kind === 'fy', 'an unknown kind is the financial year');
check(D.periodTitle(fy, { monthWord: iso }) === 'FY 2026-27 (2026-04 to 2027-03)', 'the title names the period: ' + D.periodTitle(fy, { monthWord: iso }));
check(D.periodTitle(D.periodKeys('fy', { year: 2026, month: 5 }, 0, 1), { monthWord: iso }).startsWith('FY 2026 ('), 'a January FY is named by its one year');
const filled = D.periodFill(fy.keys, { '2026-04': 100, '2026-05': 0, '2026-06': 5, '2026-12': 7 }, { first: '2026-05', last: '2026-11' });
check(filled[0].value === null, 'a month before the books start is blank');
check(filled[1].value === 0, 'a month with a carried 0 stays 0');
check(filled[8].value === null && filled[9].value === null, 'future months are blank');
check(filled[3].value === null, 'a month the caller did not carry is blank, never invented');

console.log('the period dropdown names the period and tells the host');
{
  const listeners = {};
  const host = { ownerDocument: null, innerHTML: '', addEventListener: (type, fn) => (listeners[type] = fn) };
  let heard = null;
  D.periodMount(host, { today: { year: 2026, month: 12 }, fyStartMonth: 4, storage: good, storeKey: 'pp', monthWord: iso, onPeriod: (keys, title) => (heard = { keys, title }) });
  check(host.innerHTML.includes('>FY 2026-27 (2026-04 to 2027-03)</option>'), 'the selected option text names the actual period');
  check(!/<strong/.test(host.innerHTML) && host.innerHTML.indexOf('data-step="-1"') < host.innerHTML.indexOf('<select') , 'one line: ‹ select ›, no separate title');
  check(heard && heard.keys.length === 12 && heard.keys[0] === '2026-04', 'onPeriod hands the host the month keys');
  listeners.change({ target: { value: 'calendar', classList: { contains: (name) => name === 'cb-cv-kind' } } });
  check(heard.keys[0] === '2026-01' && store.pp === 'calendar', 'a new kind reaches onPeriod and is remembered');
  listeners.click({ target: { closest: () => ({ getAttribute: () => '-1' }) } });
  check(heard.keys[0] === '2025-01', '‹ steps the host back a year');
  /* ACC-459: a host that repaints hands the step back, the picker opens on the year it was on */
  let again = null;
  D.periodMount({ ownerDocument: null, innerHTML: '', addEventListener: () => {} }, { today: { year: 2026, month: 12 }, fyStartMonth: 4, storage: { getItem: () => 'fy' }, step: -1, monthWord: iso, onPeriod: (keys) => (again = keys) });
  check(again && again[0] === '2025-04' && again[11] === '2026-03', 'a first step (-1) opens the picker on the earlier financial year');
}

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
