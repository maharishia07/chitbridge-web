/**
 * chart-draw.test.cjs — REP-36: the shared chart helper (public/engine/chart-draw.js, CBDraw), run outside the browser.
 * Geometry and labels of the status bar and the month strip, the accessible words of every new svg, the Trend chart UNCHANGED by the lift, and the
 * palette measured in all 16 themes with ui-standard's own contrastRatio (previous 3:1 on the page and the card; a theme that needs more than the 55%
 * mix, or whose accent falls to ink, is PRINTED, never hidden).
 * Run: node e2e/chart-draw.test.cjs   (exit 1 on any failure)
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

/* the helper, alone (it needs only the page's esc) */
const ctx = { console, esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read('engine/chart-draw.js'), ctx, { filename: 'engine/chart-draw.js' });
vm.runInContext(read('engine/chart-draw-status.js'), ctx, { filename: 'engine/chart-draw-status.js' });
vm.runInContext(read('engine/chart-draw-rows.js'), ctx, { filename: 'engine/chart-draw-rows.js' });
vm.runInContext(read('app/chart-draw-axis.js'), ctx, { filename: 'app/chart-draw-axis.js' });
const D = ctx.CBDraw;

console.log('the Trend chart stands on the month charts\' one axis');
{
  const points = [];
  for (let i = 0; i < 12; i++) points.push({ key: 'k' + i, label: 'M' + i, value: i === 5 ? null : 1000 + i * 370, line: i < 3 ? null : 900 + i * 200, hatch: i === 11, title: 't' + i, lineTitle: 'l' + i });
  const svg = D.bars(points, { width: 390, height: 170, id: 'tr', tid: 'tr', aria: 'Sales' }) + '\n' + D.spark([1, 2, null, 5, 3], { aria: 's' });
  const drawn = D.bars(points, { width: 390, height: 170, id: 'tr', tid: 'tr', aria: 'Sales', fmt: (minor) => 'm' + minor });
  check((drawn.match(/data-testid="tr-bar-/g) || []).length === 12 && /data-axis="zero"/.test(drawn) && /data-axis="amount"[^>]*>m0</.test(drawn), 'twelve bars over the one axis, from zero, its amounts at the side');
  check((drawn.match(/data-testid="tr-value"/g) || []).length === 11, 'every column with a figure carries its amount (26 Dec); the month with no record carries none');
  check(/stroke:var\(--muted,#6f6450\)/.test(svg), 'the previous line keeps the Trend page colour when no previous colour is passed');
  check(/stroke:rgb\(1,2,3\)/.test(D.bars(points, { width: 390, previous: 'rgb(1,2,3)', id: 'x' })), 'a caller-measured previous colour reaches the dashed line');
  check(/<title>Sales<\/title><desc>12 months/.test(D.spark([1, 2], { aria: 's', title: 'Sales', desc: '12 months' })), 'a sparkline given title + desc carries both');
}

console.log('status bar: geometry and words');
{
  const parts = [
    { kind: 'good', value: 6, label: '6 in order', short: 'ok' },
    { kind: 'watch', value: 3, label: '3 to watch', short: 'watch' },
    { kind: 'help', value: 1, label: '1 needs help', short: 'help' },
    { kind: 'help', value: 0, label: 'none' }
  ];
  const boxes = D.geometry.status(parts, 320);
  check(boxes.length === 3, 'a part with no count is not drawn');
  check(Math.abs(boxes[0].w / boxes[1].w - 2) < 1e-9 && Math.abs(boxes[1].w / boxes[2].w - 3) < 1e-9, 'widths are in the proportion of the counts');
  check(Math.abs(boxes[2].x + boxes[2].w - 320) < 1e-9, 'the parts and their gaps fill the width exactly');
  check(boxes.every((box, i) => i === 0 || box.x >= boxes[i - 1].x + boxes[i - 1].w), 'no part overlaps the last');
  const svg = D.statusBar(parts, { width: 320, id: 's1', title: 'Clients by status' });
  check(/role="img"/.test(svg) && /aria-labelledby="s1-t s1-d"/.test(svg) && /<title id="s1-t">Clients by status<\/title>/.test(svg), 'role, aria-labelledby and a title');
  check(/<desc id="s1-d">6 in order, 3 to watch, 1 needs help<\/desc>/.test(svg), 'the desc is the text equivalent of every figure');
  check((svg.match(/<title>(6 in order|3 to watch|1 needs help)<\/title>/g) || []).length === 3, 'each part has its own title');
  check(/data-kind="good"/.test(svg) && /url\(#s1-w\)/.test(svg) && /url\(#s1-h\)/.test(svg), 'good solid, watch hatched, help dotted: never colour alone');
  check(/viewBox="0 0 320 34"/.test(svg) && /max-width:320px/.test(svg), 'fits: viewBox 320 wide, max-width, scales down');
  check(D.statusBar([{ kind: 'good', value: 0 }], {}) === '' && D.statusBar([], {}) === '', 'no counts, no invented shape');
  const texts = svg.match(/<text [^>]*>[^<]*<\/text>/g) || [];
  check(texts.length === 3 && ['6 ok', '3 watch', '1 help'].every((words, i) => texts[i].endsWith('>' + words + '</text>')), 'figures printed under the bar, with short words where the part is wide');
  check(texts.every((t) => parseFloat(/x="([\d.]+)"/.exec(t)[1]) + (/>([^<]*)</.exec(t)[1].length * 6.5) / 2 <= 320 + 0.01), 'a label never runs past the right edge');
  check(!/NaN|undefined/.test(svg), 'no NaN or undefined');
}

console.log('month strip: geometry and words');
{
  const names = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const months = names.map((label, i) => ({ label, state: i < 9 ? 'locked' : i < 11 ? 'open' : 'running' }));
  const cells = D.geometry.strip(months, 18, 4);
  check(cells.length === 12 && cells[11].x + cells[11].size === 12 * 18 + 11 * 4, '12 squares, 260 wide');
  check(260 <= 390 - 32, 'fits a 390 phone with a 16 px gutter');
  const svg = D.monthStrip(months, { id: 'm1', title: 'Months locked' });
  check((svg.match(/data-state="locked"/g) || []).length === 9 && (svg.match(/data-state="open"/g) || []).length === 2 && (svg.match(/data-state="running"/g) || []).length === 1, 'nine locked, two open, one running');
  check(/<desc id="m1-d">Jan: locked, Feb: locked/.test(svg) && /Dec: running<\/desc>/.test(svg), 'the desc names every month and its state');
  check(/<title>Nov: open<\/title>/.test(svg) && /<title>Dec: running<\/title>/.test(svg), 'each square has a title for a screen reader');
  check(/<title>Dec: en cours<\/title>/.test(D.monthStrip(months, { id: 'm2', words: { locked: 'verrouillé', open: 'ouvert', running: 'en cours' } })), 'the words are the caller\'s (translated)');
  check(/<circle/.test(svg) && (svg.match(/<circle/g) || []).length === 1, 'running has its own shape (a dot), not colour alone');
  check(D.monthStrip([], {}) === '' && !/NaN|undefined/.test(svg), 'no months, no shape; no NaN');
}

console.log('palette: measured in all 16 themes with ui-standard contrastRatio');
{
  const ui = { console, window: {}, document: { addEventListener() {} }, esc: (s) => String(s), tx: (s) => s, txf: (s) => s, fmtMoney: String, toast() {}, CBAction: { run() {} }, CBStr: 0 };
  ui.CBSTR = { en: {}, ta: {}, hi: {}, ar: {}, fr: {} };
  ui.window = ui;
  vm.createContext(ui);
  ['app/ui.js', 'app/strings-ta.js', 'app/strings-hi.js', 'app/strings-ar.js', 'app/strings-fr.js', 'app/strings-ui-standard.js', 'app/ui-standard.js'].forEach((file) => vm.runInContext(read(file), ui, { filename: file }));
  const contrast = vm.runInContext('CBUiStandard', ui).contrastRatio;
  vm.runInContext(read('engine/screen.js'), ctx, { filename: 'engine/screen.js' });
  const themes = ctx.CBScreen.APP_THEMES,
    keys = Object.keys(themes);
  check(keys.length === 16, '16 themes: ' + keys.length);
  /* Cream is the page's own :root; a chosen theme re-points the names (finance.html :root[data-themed]): page = --paper, accent text = --blue-d */
  const CREAM = { page: '#FCFAF5', card: '#fffdf8', ink: '#2a2418', accent: '#1f5f5b', blueD: '#174A87' };
  const rows = keys.map((key) => {
    const v = key === 'cream' ? {} : themes[key].vars;
    const vars = key === 'cream' ? { ink: CREAM.ink, page: CREAM.page, card: CREAM.card, accent: CREAM.accent } : { ink: v['--ink'] || CREAM.ink, page: v['--paper'] || CREAM.page, card: v['--card'] || CREAM.card, accent: v['--blue-d'] || CREAM.blueD };
    const p = D.palette(vars, contrast),
      at = (colour, ground) => contrast(colour, ground);
    const worst = (colour) => Math.min(at(colour, vars.page), at(colour, vars.card));
    const old45 = worst(D.mix(vars.ink, vars.page, 45));
    return { key, p, vars, actual: worst(vars.ink), previous: worst(p.previous), old45, accent: worst(p.accent), good: worst(p.good), watch: worst(p.watch), bad: worst(p.bad) };
  });
  console.log('  theme       actual prev(mix%) 45%-mix accent  good  watch bad   fellBack');
  rows.forEach((r) => console.log('  ' + r.key.padEnd(11) + ' ' + r.actual.toFixed(1).padStart(5) + ' ' + r.previous.toFixed(1).padStart(5) + '(' + r.p.previousMix + ') ' + r.old45.toFixed(1).padStart(6) + ' ' + r.accent.toFixed(1).padStart(6) + ' ' + r.good.toFixed(1).padStart(5) + ' ' + r.watch.toFixed(1).padStart(5) + ' ' + r.bad.toFixed(1).padStart(4) + '  ' + (r.p.fellBack.join(',') || '-')));
  check(rows.every((r) => r.actual >= 4.5), 'actual (ink) >= 4.5:1 on the page and the card in all 16');
  check(rows.every((r) => r.previous >= 3), 'previous >= 3:1 on the page and the card in all 16 (after the mix is raised where needed)');
  check(rows.every((r) => r.accent >= 3), 'the accent mark >= 3:1 in all 16 (a failing accent falls back to ink)');
  check(rows.every((r) => r.good >= 3 && r.watch >= 3 && r.bad >= 3), 'good, watch, bad >= 3:1 in all 16');
  const raised = rows.filter((r) => r.p.previousMix > 55).map((r) => r.key + '@' + r.p.previousMix);
  console.log('  previous mix raised above 55%: ' + (raised.join(' ') || 'none') + ' · a 45% mix would fail on ' + rows.filter((r) => r.old45 < 3).length + ' of 16');
  console.log('  accent fell back to ink: ' + (rows.filter((r) => r.p.fellBack.indexOf('accent') >= 0).map((r) => r.key).join(' ') || 'none'));
  check(rows.filter((r) => r.old45 < 3).length > 0, 'the check can fail: a 45% mix does fail somewhere (so 3:1 is really being measured)');
}

console.log('compare (REP-66b): the nine hand-computed rows, geometry from the carried change only');
{
  const rows = [
    { label: 'A', now: 12000000, before: 15000000, changePct: -20, state: 'ok', title: 'A' },
    { label: 'B', now: 5500000, before: 5000000, changePct: 10, state: 'ok' },
    { label: 'C', now: 3333300, before: 3000000, changePct: 11.1, state: 'ok' },
    { label: 'D', now: 4200000, before: 0, changePct: null, state: 'no_last_year', words: 'no last year yet' },
    { label: 'E', now: 100000, before: 10000, changePct: 900, state: 'ok' },
    { label: 'F', now: 2998500, before: 3000000, changePct: 0, state: 'ok' },
    { label: 'G', now: 6000000, before: 9000000, changePct: -33.3, state: 'stale', title: 'books in to 30 Sep' },
    { label: 'H', now: 8000000, before: 2000000, changePct: null, state: 'short_last_year', words: 'no full last year' },
    { label: 'I', now: null, before: null, changePct: null, state: 'mixed', words: 'two currencies' }
  ];
  const svg = D.compare(rows, { id: 'cm', tid: 'cm', title: 'Sales', desc: 'd', width: 320 });
  const w = (kind, i) => { const m = new RegExp('<rect x="[\0-9.]+" y="[\0-9.]+" width="([\0-9.]+)"[^>]*data-testid="cm-' + kind + '-' + i + '"').exec(svg); return m && m[1] !== undefined ? Number(m[1]) : null; };
  const txt = (i) => { const m = new RegExp('data-testid="cm-change-' + i + '"[^>]*>(.*?)</text>').exec(svg); return m ? m[1].replace(/<[^>]+>/g, '').trim() : null; };
  check(w('before', 0) === 83 && w('now', 0) === 66.4, 'A: last year at half the room 83, this year 0.8 of it = 66.4 (' + w('now', 0) + ')');
  check(txt(0) === '▼ −20.0%' && txt(1) === '▲ +10.0%' && txt(2) === '▲ +11.1%', 'A, B, C print the carried figure with a sign and a glyph: ' + [0, 1, 2].map(txt).join(' | '));
  check(w('now', 4) === 166 && /stroke:var\(--card,#fffdf8\);stroke-width:1.5/.test(svg) && txt(4) === '▲ +900.0%', 'E: +900.0% printed true, the bar capped at the full 166 with a broken end');
  check(txt(5) === '0.0%' && w('now', 5) === 83, 'F: zero prints 0.0%, no sign, no glyph, the two bars equal');
  check(w('now', 3) === null && txt(3) === 'no last year yet' && /data-state="no_last_year"/.test(svg) && /stroke-dasharray/.test(svg), 'D: no bar, a dashed empty line and the words, never 0%');
  check(/fill:url\(#cm-hatch\)/.test(svg) && /<title>books in to 30 Sep<\/title>/.test(svg) && txt(6) === '▼ −33.3%', 'G: stale is hatched, the true figure printed, the words in the title');
  check(w('now', 7) === null && w('now', 8) === null && txt(8) === 'two currencies', 'H and I: no bars, only their words');
  check(/role="img"/.test(svg) && /<title id="cm-t">Sales<\/title><desc id="cm-d">d<\/desc>/.test(svg) && /--rp-actual:/.test(svg), 'accessible head and the palette custom properties');
  check(D.compare([], {}) === '' && D.changeText(-0) === '0.0%' && D.changeText(null) === '', 'no rows is nothing; minus zero is 0.0%');
  const money = D.compare([{ label: 'Sales', now: 120, before: 150, changePct: -20, state: 'ok' }], { id: 'mm', tid: 'mm', mode: 'money', width: 320 });
  check(/data-testid="mm-before-0"/.test(money), 'money mode draws the pair on one scale (largest figure = the room)');
  /* E17: the caller's codes (opts.codes) land on the picture's chart, parts and legend; with none passed, nothing is written and the output is unchanged */
  const codes = { chart: 'T-P01', part: 'T-P02', legend: 'T-P03' }, count = (svg, c) => svg.split('data-cbsid="' + c + '"').length - 1;
  const sb = D.statusBar([{ kind: 'good', value: 3, label: 'a: 3' }, { kind: 'watch', value: 2, label: 'b: 2' }], { id: 'sb', tid: 'sb', codes });
  check(count(sb, 'T-P01') === 1 && count(sb, 'T-P02') === 2 && count(sb, 'T-P03') === 2, 'statusBar: one chart code, a part code per part, a legend code per figure');
  const ms = D.monthStrip([{ label: 'Jan', state: 'locked' }, { label: 'Feb', state: 'open' }], { id: 'ms', tid: 'ms', labels: true, codes });
  check(count(ms, 'T-P01') === 1 && count(ms, 'T-P02') === 2 && count(ms, 'T-P03') === 2, 'monthStrip: chart, a part per month, a legend per month label');
  const cm = D.compare([{ label: 'A', now: 8, before: 10, changePct: -20, state: 'ok' }], { id: 'cc', tid: 'cc', codes });
  check(count(cm, 'T-P01') === 1 && count(cm, 'T-P02') === 1 && count(cm, 'T-P03') === 2, 'compare: chart, a part per row, a legend for the label and for the change');
  check(!/data-cbsid/.test(D.statusBar([{ kind: 'good', value: 3 }], { id: 'n', tid: 'n' })) && !/data-cbsid/.test(D.compare([{ label: 'A', now: 8, before: 10, changePct: -20 }], { id: 'n', tid: 'n' })), 'no codes passed: no data-cbsid');
}

/* LW25-16/27: the P&L's month-by-month book form. HAND FIGURES the walk shop's motor vehicle losses Jul to Dec 2026:
   1,510.73 · 1,472.91 · 1,350.62 · 1,522.33 · 1,415.96 · 828.81 = 8,101.36; December ends on the 25th. */
const LOSSES = [151073, 147291, 135062, 152233, 141596, 82881];
const plain = (minor) => 'A$' + (Math.abs(minor) / 100).toFixed(2);
vm.runInContext(read('app/chart-draw-views.js'), ctx, { filename: 'app/chart-draw-views.js' });
vm.runInContext(read('app/chart-draw-axis.js'), ctx, { filename: 'app/chart-draw-axis.js' });
vm.runInContext(read('app/chart-draw-period.js'), ctx, { filename: 'app/chart-draw-period.js' });
vm.runInContext(read('app/chart-draw-inside.js'), ctx, { filename: 'app/chart-draw-inside.js' });

console.log('every value on its bar (the shared period chart, valueLabels inside)');
{
  const six = LOSSES.map((minor, at) => ({ key: '2026-' + String(at + 7).padStart(2, '0'), label: 'M' + at, value: -minor, hatch: at === 5 }));
  const loss = { valueLabels: 'inside', width: 320, fmt: plain, tid: 't' };
  const columns = D.series('columns', six, loss);
  check(columns.includes('viewBox="0 0 320 '), 'drawn at the width of its box, so the words keep their size on a phone');
  for (const want of LOSSES.map(plain)) check(columns.includes('>' + want + '</text>'), 'columns write ' + want + ' on its bar');
  check((columns.match(/data-testid="t-value"/g) || []).length === 6 && !columns.includes('rotate(-90'), 'all six have their amount, level, past the bar\'s end (26 Dec)');
  check((columns.match(/data-state="partial"/g) || []).length === 1, 'only the part month is hatched');
  const bars = D.series('bars', six, loss);
  check(bars.includes('<rect x="64.0"') && (bars.match(/data-testid="t-value"/g) || []).length === 6, 'with losses only, the bars grow from the left of the month names (64 wide, so "Sept 2026" is whole) and each carries its value');
  check(D.series('columns', six, { fmt: plain, tid: 't' }).includes('viewBox="0 0 640 '), 'a chart that did not ask is drawn as before');
  const both = [-151073, 90000, -2500, 152233, 141596, -82881].map((value, at) => ({ key: '2026-' + String(at + 7).padStart(2, '0'), label: 'M' + at, value }));
  const mixed = D.series('columns', both, { valueLabels: 'inside', width: 760, fmt: plain, tid: 't' });
  const tall = Number(/viewBox="0 0 760 (\d+)"/.exec(mixed)[1]);
  const wordsAt = (mixed.match(/ y="[\d.]+" text-anchor="middle" data-testid="t-value"/g) || []).map((found) => Number(/[\d.]+/.exec(found)[0]));
  check(tall > Number(/viewBox="0 0 320 (\d+)"/.exec(columns)[1]), 'bars both ways: the chart is taller so the words have room');
  check(wordsAt.length === 6 && wordsAt.every((y) => y > 9 && y < tall - 22), 'every word stays inside the drawing, never over the months or the heading');
  for (const view of ['columns']) check(/data-testid="cv-zero"[^>]*>A\$0\.00<\/text>/.test(D.series(view, six, loss)) && !D.series(view, six, { fmt: plain, tid: 't' }).includes('cv-zero'), view + ': a small 0 at the zero line, in this form only');
  check(!D.series('line', six, loss).includes('cv-zero'), 'line: losses far from zero are drawn without the zero line (a line chart starts at the round amount below the lowest)');
  const host = { ownerDocument: null, innerHTML: '', addEventListener() {} };
  D.seriesMount(host, six, Object.assign({ firstView: 'columns', storage: { getItem: () => null, setItem() {} } }, loss));
  check(host.innerHTML.includes('data-view="columns"'), 'upright columns are the first view until the viewer picks another');
}

console.log("the P&L's month-by-month chart behind bookForm('plchart') (public/app/cap-books-plcols.js)");
{
  const columns = LOSSES.map((loss, at) => {
    const month = '2026-' + String(at + 7).padStart(2, '0') + '-';
    return { from: month + '01', to: month + [31, 31, 30, 31, 30, 25][at], income_minor: 0, expense_minor: loss, profit_minor: -loss };
  });
  /* mounts the chart with stand-ins and returns what the shared chart was handed */
  const mounted = (bookForm, rows, show) => {
    const seen = {};
    const node = () => ({ style: {}, clientWidth: 700, setAttribute() {}, appendChild() {}, addEventListener() {}, querySelector: () => node() });
    const page = {
      document: { getElementById: () => null, createElement: node, head: node() },
      window: { CBDraw: { inside: D.inside, seriesMount: (host, points, options) => (Object.assign(seen, { points, options }), { setOptions() {}, setPoints() {} }) } },
      tx: (text) => text, esc: (text) => text, bkMountAttribute: () => '', bkQuiet: () => {}, bkToday: () => '2026-12-25',
      bkMoney: (minor) => (minor < 0 ? '-' : '') + plain(minor),
      monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
    };
    if (bookForm) page.bookForm = bookForm;
    vm.createContext(page);
    vm.runInContext(read('app/cap-books-plcols.js'), page);
    if (show) vm.runInContext("PLCOLS.show = '" + show + "'", page);
    vm.runInContext('plcChartMount', page)(node(), { by: 'month' }, rows || columns, 'AUD');
    return seen;
  };
  for (const [name, form] of [['the reader is not on the page', null], ['the part is off', (part) => part !== 'plchart']]) {
    const off = mounted(form);
    check(off.options.valueLabels === 'ends' && off.options.title === 'Profit by month' && off.options.fmt(-151073) === '-A$1510.73', name + ': the heading, labels and signed money as before');
    check(['firstView', 'width', 'colourOf', 'noteOf'].every((key) => !(key in off.options)), name + ': nothing of the book form is handed on');
    check(JSON.stringify(off.points[0]) === JSON.stringify({ key: '2026-07', label: 'Jul 2026', value: -151073, reason: null, title: 'Jul 2026' }), name + ': the same points');
  }
  const on = mounted((part) => part === 'plchart');
  check(on.options.valueLabels === 'inside' && on.options.firstView === 'columns' && on.options.width === 700 && on.options.title === 'Loss by month', 'on: upright columns under the word Loss');
  check(on.points.map((point) => point.value).join() === LOSSES.map((loss) => -loss).join(), 'on: months in order, the server figures');
  check(on.points.every((point) => on.options.fmt(point.value).startsWith('-')) && !on.options.barFmt, 'on: one writer, every loss written with its minus');
  check(on.points.map((point) => (point.hatch ? 1 : 0)).join('') === '000001', 'on: only December is a part month');
  const both = columns.map((column, at) => Object.assign({}, column, { profit_minor: at ? column.profit_minor : 90000 }));
  check(mounted((part) => part === 'plchart', both).options.title === 'Profit (loss) by month', 'on: months with both signs are Profit (loss)');
  {
    const colours = (rows, show) => { const made = mounted((part) => part === 'plchart', rows, show); return [made.options.colourOf('2026-07'), made.options.colourOf('2026-12'), made.options.lineColour()].join(' '); };
    const RED = 'var(--red-i,#8E3517)', GREEN = 'var(--green-d,#1f6b46)', BLUE = 'var(--blue,#2468BD)';
    check(colours() === [RED, RED, RED].join(' '), 'colour: losses are red');
    check(colours(columns.map((column) => Object.assign({}, column, { profit_minor: 90000 }))) === [GREEN, GREEN, GREEN].join(' '), 'colour: profits are green');
    check(colours(both) === [GREEN, RED, BLUE].join(' '), 'colour: each month of a mixed run its own, the line between them neutral');
    for (const show of ['income_minor', 'expense_minor']) check(colours(columns, show) === [BLUE, BLUE, BLUE].join(' '), 'colour: ' + show + ' is the neutral blue, never green');
    const points = ['2026-07', '2026-08'].map((key) => ({ key, label: key, value: 5, reason: null }));
    for (const view of ['line', 'columns', 'bars']) {
      const svg = D.series(view, points, { valueLabels: 'inside', width: 700, fmt: plain, tid: 't', colourOf: () => BLUE, lineColour: () => BLUE });
      check(svg.includes(BLUE) && !svg.includes('--green-d'), 'colour: the ' + view + ' view paints nothing green when told blue');
    }
  }
  check(on.options.noteOf('2026-12') === 'so far' && on.options.noteOf('2026-07') === '' && /--red-i/.test(on.options.colourOf('2026-07')), 'on: December says so far; a loss has the loss colour');
}

console.log('one colour rule for a month of profit: the P&L and How we are doing draw the same figures the same way');
{
  const page = { CBDraw: D, bookForm: () => true, tx: (text) => text, bkMoney: (minor) => plain(minor), bkToday: () => '2026-12-25', monthNames: () => [] };
  page.window = { CBDraw: D };
  vm.createContext(page);
  vm.runInContext(read('app/cap-books-findings.js'), page);
  vm.runInContext(read('app/cap-books-plcols.js'), page);
  const RUNS = { losses: [-5, -7, -9], profits: [5, 7, 9], 'both ways': [5, -7, 9], 'a zero month': [-5, 0, -9], 'all zero': [0, 0, 0] };
  const keys = ['2026-07', '2026-08', '2026-09'];
  for (const [name, run] of Object.entries(RUNS)) {
    const columns = keys.map((key, at) => ({ from: key + '-01', to: key + (at < 2 ? '-31' : '-30'), profit_minor: run[at] }));
    const points = keys.map((key, at) => ({ key, value: run[at] }));
    const drawn = (looks) => keys.map((key) => looks.colourOf(key) + ' ' + looks.noteOf(key)).concat(looks.lineColour()).join(' | ');
    page.columns = columns;
    page.points = points;
    check(drawn(vm.runInContext("plcLooks({ by: 'month' }, columns, 'AUD')", page)) === drawn(vm.runInContext("ovFindProfit(points, 'AUD', 700)", page)), name + ': the same colours and words, months and line');
  }
  const zero = D.inside.signLooks(keys, (key) => [-5, 0, -9][keys.indexOf(key)]);
  check(/--blue/.test(zero.colourOf('2026-08')) && /--red-i/.test(zero.lineColour()), 'a month of 0.00 is neutral; the line through it and losses is red');
  /* the side amounts with the pages' own options, line and columns: a minus on every one below zero, none above */
  {
    const run = [2000000, -1000000, 500000, -2000000], months = ['2026-07', '2026-08', '2026-09', '2026-10'];
    page.columns = months.map((key, at) => ({ from: key + '-01', to: key + '-28', profit_minor: run[at] }));
    page.points = months.map((key, at) => ({ key, label: key, value: run[at], reason: null }));
    const pages = { 'P&L month chart': "plcLooks({ by: 'month' }, columns, 'AUD')", 'How we are doing': "ovFindProfit(points, 'AUD', 700)" };
    for (const [name, call] of Object.entries(pages)) {
      for (const view of ['line', 'columns']) {
        const svg = D.series(view, page.points, Object.assign({ currency: 'AUD', valueLabels: 'inside', width: 700, tid: 't' }, vm.runInContext(call, page)));
        const sides = Array.from(svg.matchAll(/data-axis="amount"[^>]*>([^<]*)</g), (found) => found[1]);
        const below = sides.filter((text) => text.startsWith('-'));
        check(sides.length > 2 && below.length > 0 && below.length < sides.length && new Set(sides).size === sides.length, name + ', ' + view + ': losses read with a minus at the side, no two alike: ' + sides.join(' '));
      }
    }
  }
  /* one writer: the line point, the table and the side keep the minus; the amount with its bar says Loss instead */
  {
    const signed = (minor) => (minor < 0 ? '-' : '') + '$' + Math.abs(minor), kept = page.bkMoney, months = ['2026-07', '2026-08'];
    page.bkMoney = signed;
    page.columns = months.map((key, at) => ({ from: key + '-01', to: key + '-31', profit_minor: [1930000, -970000][at] })); /* whole months: a part month writes "Loss part month" */
    page.points = months.map((key, at) => ({ key, label: key, value: [1930000, -970000][at], reason: null }));
    for (const call of ["plcLooks({ by: 'month' }, columns, 'AUD')", "ovFindProfit(points, 'AUD', 700)"]) {
      const looks = Object.assign({ valueLabels: 'inside', width: 700, tid: 't', currency: 'AUD' }, vm.runInContext(call, page));
      const line = D.series('line', page.points, looks), columns = D.series('columns', page.points, looks);
      check(looks.fmt(-970000) === '-$970000' && !looks.barFmt, call + ': one signed writer');
      check(line.includes('>-970000<'), 'the line writes a loss with its minus, without the sign of the one currency (26 Dec)');
      check(columns.includes('>-970000</text>') && columns.includes('>Loss<'), 'the column writes it with its minus too, the word Loss under the month');
    }
    page.bkMoney = kept;
  }
  check(/views\.textOf\(point, opts\)/.test(read('app/chart-draw-table.js')), 'the table takes the one signed writer');
  page.points = keys.map((key, at) => ({ key, value: -5 - at }));
  const lost = vm.runInContext("ovFindProfit(points, 'AUD', 700)", page);
  check(lost.side === 'loss' && keys.every((key) => lost.noteOf(key) === ''), 'all losses: no word under a month');
  check(read('app/cap-books-overview.js').includes("looks.side === 'loss'") && read('app/cap-books-overview.js').includes("'Loss by month'"), 'How we are doing says it once, in the title, in the words of the P&L');
  for (const file of ['app/cap-books-plcols.js', 'app/cap-books-findings.js']) {
    check(read(file).includes('CBDraw.inside.signLooks(') && !/--(green-d|red-i)/.test(read(file)), file + ' takes its colours from the one rule and names none itself');
  }
}

console.log('the status words under the months never run into each other (walk 25 Dec: "Check lines" at 63px a month)');
{
  const keys = Array.from({ length: 12 }, (_, at) => '2026-' + String(at + 1).padStart(2, '0'));
  const WORDS = ['Check lines', '90 to answer', '150 to answer', 'Profit part month', 'Sign off', 'Done'];
  const boxes = (svg) => [...svg.matchAll(/<text x="([\d.]+)" y="(\d+)"[^>]*data-testid="t-note"[^>]*>(.*?)<\/text>/g)].flatMap(([, x, y, body]) =>
    (body.includes('<tspan') ? [...body.matchAll(/dy="(\d+)">([^<]*)</g)].reduce((all, [, dy, words]) => all.concat([{ words: words.trim(), y: (all.length ? all[all.length - 1].y : +y) + +dy }]), []) : [{ words: body, y: +y }])
      .map((line) => ({ words: line.words, y: line.y, left: +x - line.words.length * 3, right: +x + line.words.length * 3 })));
  const clash = (list) => list.some((one, at) => list.slice(at + 1).some((two) => Math.abs(one.y - two.y) < 10 && one.left < two.right && two.left < one.right));
  for (const view of ['line', 'columns']) for (const months of [6, 12]) for (const [name, extra, wide] of [['fixed frame', {}, 760], ['inside, 390 wide', { valueLabels: 'inside', width: 330 }, 330]]) {
    for (const word of WORDS) {
      const points = keys.slice(0, months).map((key) => ({ key, label: key.slice(5), value: 100, reason: null }));
      const svg = D.series(view, points, Object.assign({ fmt: plain, tid: 't', noteOf: () => word }, extra));
      const list = boxes(svg), tall = +/viewBox="0 0 \d+ (\d+)/.exec(svg)[1];
      const said = list.length >= months && !clash(list) && list.every((box) => box.left >= 0 && box.right <= wide && box.y <= tall);
      if (!said) check(false, view + ' ' + months + ' months, ' + name + ': "' + word + '" overlaps or leaves the box');
    }
  }
  check(true, 'measured: line and columns, 6 and 12 months, both frames, ' + WORDS.length + ' words');
  const six = keys.slice(0, 6).map((key) => ({ key, label: key.slice(5), value: 100, reason: null }));
  check(!D.series('line', six, { fmt: plain, tid: 't', noteOf: () => 'Check lines' }).includes('<tspan'), 'words that fit their month are drawn as before, on one line');
}

console.log('a column too short for its amount writes it on its own side of the zero line; month names never run into each other (26 Dec)');
{
  const money = (minor) => (minor < 0 ? '-' : '') + 'A$' + (Math.abs(minor) / 100).toFixed(2);
  const run = [2000000, 1900000, 2100000, -90000, 1800000, 2000000, 2200000, 1700000, 2000000, 2100000, 1900000, 60000];
  const points = run.map((value, at) => ({ key: '2026-' + String(at + 1).padStart(2, '0'), label: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'][at] + ' 26', value }));
  for (const width of [330, 760]) {
    const svg = D.series('columns', points, { valueLabels: 'inside', width, currency: 'AUD', fmt: money, tid: 't' });
    const zero = Number(/y1="([\d.]+)"[^>]*data-axis="zero"/.exec(svg)[1]), tall = Number(/viewBox="0 0 \d+ (\d+)"/.exec(svg)[1]);
    const words = Array.from(svg.matchAll(/<text x="[\d.-]+" y="([\d.-]+)" text-anchor="\w+" data-testid="t-value"[^>]*>([^<]*)</g), (found) => ({ y: Number(found[1]), text: found[2] }));
    check(!svg.includes('rotate(-90') && words.length === 12 && words.every((word) => (word.text.startsWith('-') ? word.y - 9 >= zero - 1 : word.y + 3 <= zero + 1) && word.y <= tall && word.y >= 9), width + ' wide: every amount level, on its own side of the zero line, inside the box');
    const names = Array.from(svg.matchAll(/<text x="([\d.]+)" y="(\d+)" text-anchor="middle" style="font:10px[^>]*>([^<]*)</g), (found) => ({ x: Number(found[1]), y: found[2], half: found[3].length * 3, text: found[3] }));
    check(!svg.includes('>26</text>') && (width > 330 || svg.includes('>2026</text>')), width + ' wide: a year alone under a month is written in four figures');
    check(names.length > 3 && !names.some((one, at) => names.slice(at + 1).some((two) => one.y === two.y && Math.abs(one.x - two.x) < one.half + two.half)), width + ' wide: no two month names meet: ' + names.map((name) => name.text).join(' '));
  }
}

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
