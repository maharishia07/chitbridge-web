'use strict';
// COV-LOAD-9: chart-sample.js loaded under its REAL absolute path (the run recorder credits only that); answers worked by hand.
// The page script runs csViews() and csMount() when it loads, so the stubs are in place first.
// Map cell: area 26 web_module chart-sample. (public/chart-sample.html keeps its inline logic: listed, not extracted.)
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const seen = { bars: [], spark: [], status: [], compare: [], strip: [], series: null, period: null, fill: [], points: [] };
const element = (id) => ({ id, attrs: {}, html: [], children: [], innerHTML: '', textContent: '', className: '',
  setAttribute(k, v) { this.attrs[k] = v; },
  appendChild(child) { this.children.push(child); return child; },
  insertAdjacentHTML(where, html) { this.html.push(html); this.lastChild = { html, bg: 'card' }; },
  removeChild(child) { this.removed = child; } });
const nodes = { grid: element('grid'), summary: element('summary'), views: element('views'), 'cs-period': element('cs-period'), 'cs-series': element('cs-series') };
const box = { console };
box.window = box;
box.globalThis = box;
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
box.monthNames = (kind) => (kind === 'short' ? MONTHS : []);
box.fmtMoney = (n) => 'M' + n;
box.getComputedStyle = (el) => ({ backgroundColor: el.bg || 'page' });
box.document = { getElementById: (id) => nodes[id], createElement: () => element('panel') };
box.CBUiStandard = { contrastRatio: (colour, ground) => (colour === '#p' ? (ground === 'page' ? 2.5 : 4) : 7) };
box.CBScreen = { APP_THEMES: { cream: { name: 'Cream', vars: {} }, dark: { name: 'Dark', vars: { '--paper': '#111', '--ink': '#eee' } } } };
box.CBDraw = {
  bars: (points, o) => { seen.bars.push([points, o]); return '<bars ' + o.id + '>'; },
  spark: (values, o) => { seen.spark.push([values, o]); return '<spark ' + o.tid + '>'; },
  statusBar: (parts, o) => { seen.status.push([parts, o]); return '<status ' + o.id + '>'; },
  compare: (rows, o) => { seen.compare.push([rows, o]); return '<compare ' + o.id + '>'; },
  monthStrip: (rows, o) => { seen.strip.push([rows, o]); return '<strip ' + o.id + '>'; },
  paletteNow: (contrast, panel) => ({ actual: '#a', previous: '#p', accent: '#c', previousMix: panel.attrs['data-testid'] === 'cs-panel-dark' ? 60 : 50, fellBack: [] }),
  seriesMount: (host, points, cfg) => { seen.series = cfg; return { setPoints: (p) => seen.points.push(p) }; },
  periodMount: (host, cfg) => { seen.period = cfg; },
  periodFill: (keys, demo, range, label) => { seen.fill.push([keys, demo, range, label]); return 'FILLED'; }
};
vm.createContext(box);
const full = path.join(ROOT, 'public', 'app', 'chart-sample.js');
vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });

// the demo series
same(box.CS_MONTHS, MONTHS);
const points = box.csPoints();
assert.strictEqual(points.length, 12);
same(points[0], { key: 'Jan', label: 'Jan', value: 42, line: 40, hatch: false, title: 'Jan · 42', lineTitle: 'Last year · 40' });
same([points[10].hatch, points[11].value, points[11].title, points[11].lineTitle], [true, null, 'Dec · missing', 'Last year · 66'], 'November is hatched; December is missing');
same(box.csStrip().map((s) => s.state), ['locked', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked', 'open', 'running', 'running'], 'nine locked, one open, two running');
assert.strictEqual(box.csThemeStyle({ vars: { a: '1', b: '2' } }), 'a:1;b:2;--page:var(--paper);--accent-text:var(--blue-d,#174A87);--grey:var(--grey,#6f6450)');
assert.strictEqual(box.csThemeStyle({}), ';--page:var(--paper);--accent-text:var(--blue-d,#174A87);--grey:var(--grey,#6f6450)', 'a theme with no vars');
assert.strictEqual(box.csWorst((c, g) => (g === 'page' ? 5 : 3), '#x', { page: 'page', card: 'card' }), 3, 'the worse of page and card');

// the five charts
seen.bars.length = 0;
const charts = box.csCharts('k', { actual: '#a', previous: '#p' });
assert.ok(charts.includes('<bars cs-bars-k>') && charts.includes('<spark cs-spark-k>') && charts.includes('<status cs-status-k>') && charts.includes('<compare cs-cmp-k>') && charts.includes('<strip cs-strip-k>'));
same([seen.bars[0][1].width, seen.bars[0][1].actual, seen.bars[0][1].previous], [300, '#a', '#p']);
same(seen.spark[seen.spark.length - 1][0], [42, 48, 51, 47, 55, 60, 58, 63, 61, 66, 70, null], 'the spark carries the year');
same(seen.status[seen.status.length - 1][0].map((p) => p.value), [9, 4, 2]);
same(seen.compare[seen.compare.length - 1][0].map((r) => r.changePct), [-20, 900, -33.3]);
assert.strictEqual(seen.strip[seen.strip.length - 1][1].labels, true);

// the theme grid, as csMount drew it at load
const summary = nodes.summary.textContent;
assert.strictEqual(summary, 'Previous clears 3:1 on the page and the card in 0 of 2 themes. Mix raised above 55% in Dark.', 'previous is 2.5 on the page in both themes; only Dark needed more than 55%');
assert.strictEqual(nodes.grid.children.length, 2, 'one panel per theme');
const [cream, dark] = nodes.grid.children;
assert.strictEqual(cream.attrs.style, undefined, 'the cream panel keeps the page theme');
assert.strictEqual(dark.attrs.style, '--paper:#111;--ink:#eee;--page:var(--paper);--accent-text:var(--blue-d,#174A87);--grey:var(--grey,#6f6450);background:var(--page);color:var(--ink)');
assert.strictEqual(cream.innerHTML, '<h2>Cream</h2>');
assert.strictEqual(cream.attrs['data-testid'], 'cs-panel-cream');
assert.ok(cream.html[0].includes('cs-probe') && cream.html[cream.html.length - 1].includes('data-testid="cs-nums-cream">actual 7.0 · previous 2.5 (mix 50%) · accent 7.0 · fell back: none'), 'the numbers line');
assert.ok(dark.html[dark.html.length - 1].includes('previous 2.5 (mix 60%)'));
same(box.CB_CHART_SAMPLE.map((r) => [r.key, r.name, r.previousMix, r.previous, r.actual, r.accent, r.fellBack]), [['cream', 'Cream', 50, 2.5, 7, 7, []], ['dark', 'Dark', 60, 2.5, 7, 7, []]]);

// a theme where previous clears 3:1 and no mix is raised
box.CBUiStandard.contrastRatio = () => 4;
box.CBDraw.paletteNow = () => ({ actual: '#a', previous: '#p', accent: '#c', previousMix: 40, fellBack: ['previous'] });
box.csMount();
assert.strictEqual(nodes.summary.textContent, 'Previous clears 3:1 on the page and the card in 2 of 2 themes. No theme needed more than the 55% mix.');
same(box.CB_CHART_SAMPLE[0].fellBack, ['previous']);
 assert.ok(nodes.grid.children[2].html.slice(-1)[0].includes('fell back: previous'), 'the fallback is named');

// the period and series views
assert.strictEqual(nodes.views.attrs.style, 'display:flex;flex-wrap:wrap;align-items:center;gap:8px');
assert.ok(nodes.views.innerHTML.includes('id="cs-period"') && nodes.views.innerHTML.includes('id="cs-series"'));
const s = seen.series;
same([s.tid, s.firstKey, s.codes, s.aria], ['cs-views', '2026-04', { view: 'CHS002', period: 'CHS003', step: 'CHS003' }, 'Demo sales by month']);
assert.strictEqual(s.monthWord('2026-04'), 'Apr 2026');
assert.strictEqual(s.monthWord('2026-11'), 'Nov 2026');
assert.strictEqual(s.hrefOf('2026-05'), '#2026-05');
assert.strictEqual(s.noteOf('2026-11'), 'part month');
assert.strictEqual(s.noteOf('2026-10'), null);
assert.strictEqual(s.fmt(1234), 'M1234');
const p = seen.period;
same([p.today, p.fyStartMonth, p.codes.period], [{ year: 2026, month: 11 }, 4, 'CHS003']);
p.onChange({ keys: ['2026-04', '2026-05'] });
const fill = seen.fill[0];
same([fill[0], fill[2]], [['2026-04', '2026-05'], { first: '2026-04', last: '2026-11' }]);
same([fill[1]['2026-04'], fill[1]['2026-11'], Object.keys(fill[1]).length], [1200, 2600, 8], 'eight demo months');
assert.strictEqual(fill[3]('2026-05'), 'May', 'the label function is the short month word');
same(seen.points, ['FILLED'], 'the chart takes the filled points');
console.log('chart-sample-load-1222: ok');
