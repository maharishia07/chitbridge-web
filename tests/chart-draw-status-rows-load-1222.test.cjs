'use strict';
// COV-LOAD-10: chart-draw-status.js and chart-draw-rows.js loaded (after the real chart-draw.js, as the pages do) under their REAL absolute paths;
// answers worked by hand from the source. Map cells: area 26 web_module chart-draw-status, chart-draw-rows.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const count = (text, part) => text.split(part).length - 1;

const box = { console };
box.window = box;
box.globalThis = box;
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); // helpers.js: the one esc the charts read
vm.createContext(box);
for (const name of ['engine/chart-draw.js', 'engine/chart-draw-status.js', 'engine/chart-draw-rows.js', 'app/chart-draw-axis.js']) {
  const full = path.join(ROOT, 'public', name);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
}
const D = box.CBDraw;
assert.ok(D && D.statusBar && D.monthStrip && D.compare && D.hbars && D.cashLine && D.changeText, 'the status and rows charts extend the one CBDraw');

// ---- status bar
const parts = [{ kind: 'good', value: 9, label: '9 in order', short: 'ok' }, { kind: 'watch', value: 4, label: '4 to watch', short: 'watch' }, { kind: 'help', value: 2, label: '2 need help', short: 'help' }];
const geo = D.geometry.status(parts, 300);
same(geo.map((g) => [g.kind, +g.x.toFixed(1), +g.w.toFixed(1)]), [['good', 0, 177.6], ['watch', 179.6, 78.9], ['help', 260.5, 39.5]], 'widths share 296 (300 less two gaps of 2) by 9:4:2');
const floored = D.geometry.status([{ kind: 'good', value: 100 }, { kind: 'help', value: 1 }], 100);
same(floored.map((g) => [+g.x.toFixed(1), +g.w.toFixed(1)]), [[0, 82], [84, 16]], 'a tiny part keeps 16 and the rest share what is left');
same(D.geometry.status([{ value: 0 }, { value: 'x' }, { value: null }], 300), [], 'nothing to show');
assert.strictEqual(D.statusBar([], {}), '');
const bar = D.statusBar(parts, { width: 300, id: 'st1', tid: 'st-t', title: 'Clients', codes: { part: 'P1', legend: 'L1', chart: 'C1' } });
assert.ok(bar.startsWith('<svg viewBox="0 0 300 34"') && bar.includes('data-testid="st-t"') && bar.includes('data-cbsid="C1"'), 'width 300, height 28 + 6');
assert.strictEqual(count(bar, 'data-kind='), 3);
assert.ok(bar.includes('data-kind="good"') && bar.includes('url(#st1-w)') && bar.includes('url(#st1-h)') && count(bar, 'url(#st1-w)') === 1, 'watch is hatched, help dotted, good plain');
assert.ok(bar.includes('9 ok') && bar.includes('4 watch') && bar.includes('2 help') && bar.includes('<desc id="st1-d">9 in order, 4 to watch, 2 need help</desc>'), 'the labels and the text equivalent');
assert.strictEqual(count(bar, 'data-cbsid="P1"'), 3);
const crowded = D.statusBar([{ kind: 'good', value: 1, figure: 'A'.repeat(10) }, { kind: 'watch', value: 1, figure: 'B'.repeat(20) }], { width: 200 });
assert.strictEqual(count(crowded, '<text'), 1, 'a label that would sit on the one before it is left out');
assert.ok(D.statusBar([{ kind: 'odd', value: 1, short: 'x' }], { desc: 'My desc' }).includes('var(--rp-bad)') && D.statusBar([{ kind: 'odd', value: 1 }], { desc: 'My desc' }).includes('My desc'), 'an unknown kind reads as help');
assert.ok(D.statusBar([{ kind: 'good', value: 3 }], {}).includes('<desc id="cd-status-d">3</desc>'), 'no label: the value is the words');

// ---- month strip
const months = [{ label: 'Jan', state: 'locked' }, { label: 'Feb', state: 'open' }, { label: 'Mar', state: 'running' }, { label: 'Apr', state: 'weird' }];
same(D.geometry.strip(months, 18, 4).map((c) => c.x), [0, 22, 44, 66]);
const strip = D.monthStrip(months, { id: 's1' });
assert.ok(strip.startsWith('<svg viewBox="0 0 84 20"'), 'width 66 + 18; height 18 + 2');
assert.ok(strip.includes('<desc id="s1-d">Jan: locked, Feb: open, Mar: running, Apr: open</desc>'), 'an unknown state reads as open');
same(['locked', 'open', 'running'].map((s) => count(strip, 'data-state="' + s + '"')), [1, 2, 1]);
assert.strictEqual(count(strip, '<circle'), 1, 'only a running month has the dot');
const labelled = D.monthStrip(months, { labels: true, size: 10, gap: 2, words: { locked: 'Closed' }, id: 's2' });
assert.ok(labelled.startsWith('<svg viewBox="0 0 46 34"') && count(labelled, '<text') === 4 && labelled.includes('<title>Jan: Closed</title>') && labelled.includes('<title>Feb: open</title>'), 'size 10 and gap 2: 3×12 + 10 wide; labels make it 34 tall; own words for a state');
assert.strictEqual(D.monthStrip([], {}), '');
assert.strictEqual(D.monthStrip(null, {}), '');

// ---- change words and compare
assert.strictEqual(D.changeText(null), '');
assert.strictEqual(D.changeText('x'), '');
assert.strictEqual(D.changeText(0), '0.0%');
assert.strictEqual(D.changeText(12.34), '+12.3%');
assert.strictEqual(D.changeText(-5), '\u22125.0%', 'a true minus sign');
const rows = [
  { label: 'Client A', now: 80, before: 100, changePct: -20, state: 'ok', title: 'A down' },
  { label: 'Client E', now: 100, before: 10, changePct: 900, state: 'ok' },
  { label: 'Client G', now: 60, before: 90, changePct: 12.5, state: 'stale' },
  { label: 'Client N', words: 'no data' }
];
const cmp = D.compare(rows, { id: 'c1', tid: 'c1', title: 'YoY' });
assert.ok(cmp.startsWith('<svg viewBox="0 0 320 56"'), '4 rows of 14');
assert.ok(cmp.includes('data-testid="c1-before-0"') && /data-testid="c1-now-0"[^>]*/.test(cmp) && cmp.includes('width="83.0"'), 'area is 320 - 88 - 58 - 8 = 166; the before bar is half of it');
assert.ok(cmp.includes('width="66.4"'), '-20% is 0.8 of 83');
assert.ok(cmp.includes('width="166.0"') && count(cmp, 'stroke:var(--card,#fffdf8);stroke-width:1.5') === 2, 'past +100% the bar is capped at twice and drawn broken');
assert.ok(cmp.includes('url(#c1-hatch)'), 'a stale row is hatched');
assert.ok(cmp.includes('\u221220.0%') && cmp.includes('\u25BC') && cmp.includes('+900.0%') && cmp.includes('\u25B2') && cmp.includes('no data'), 'change words with their arrows; the row words stand in when no change');
assert.ok(!cmp.includes('c1-now-3') && !cmp.includes('c1-before-3'), 'no change figure: no bars, a line');
const money = D.compare([{ label: 'A', now: 50, before: 100 }, { label: 'B', now: 25, before: null }], { mode: 'money', id: 'm', tid: 'm' });
assert.ok(money.includes('width="166.0"') && money.includes('width="83.0"') && !money.includes('m-now-1'), 'money bars scale to the highest figure; a missing before draws no bars');
assert.strictEqual(D.compare([], {}), '');
assert.strictEqual(D.compare(null, {}), '');
assert.ok(D.compare([{ label: 'Client with long name', now: 1, before: 1, changePct: 0 }], {}).includes('Client with \u2026') , 'a long name is cut to 12 and an ellipsis');
const clash = D.compare([{ label: 'Alpha company one', changePct: 1 }, { label: 'Alpha company two', changePct: 1 }], {});
assert.ok(clash.includes('\u2026 company one') && clash.includes('\u2026 company two'), 'two names that start alike keep their endings');
assert.ok(D.compare([{ label: 'X', changePct: 0 }], {}).includes('0.0%'));

// ---- horizontal bars
const hb = D.hbars([{ label: 'Alpha', value: 100 }, { label: 'A very long label here', value: 50 }, { label: 'None', value: null }, { label: 'Tiny', value: 0.1 }], { id: 'h1', tid: 'h1' });
assert.ok(hb.startsWith('<svg viewBox="0 0 320 80"'), '4 rows of 20');
assert.ok(hb.includes('data-testid="h1-bar-0"') && hb.includes('width="120.0"') && hb.includes('width="60.0"'), 'area is 320 - 96 - 92 - 12 = 120, scaled to the highest value');
assert.ok(hb.includes('width="2.0"'), 'a small positive value still shows 2');
assert.ok(!hb.includes('h1-bar-2'), 'a missing value draws a line, no bar');
assert.ok(hb.includes('A very long l\u2026') && hb.includes('>Alpha<'), 'a long label is cut at 13');
assert.strictEqual(D.hbars([], {}), '');
assert.ok(D.hbars([{ label: 'Z', value: 0 }], {}).includes('width="0.0"'), 'zero draws nothing wide');

// ---- cash line
const pts = [{ value: 100, label: 'Jan' }, { value: -50, label: 'Feb' }, { value: null, label: 'Mar' }, { value: 80, label: 'Apr' }];
const cash = D.cashLine(pts, { lowestAt: 1, startWords: 'Start 100', endWords: 'End 80', lowestWords: 'Low -50', id: 'k1', tid: 'k1' });
assert.ok(cash.startsWith('<svg viewBox="0 0 640 150"'));
assert.ok(cash.includes('d="M14.0 18.0L220.7 93.0M634.0 28.0"'), 'the pen lifts over a missing month');
assert.ok(cash.includes('data-testid="k1-start"') && cash.includes('data-testid="k1-end"') && cash.includes('data-testid="k1-lowest"'), 'start, end and lowest dots');
assert.ok(cash.includes('Start 100') && cash.includes('End 80') && cash.includes('Low -50') && cash.includes('text-anchor="start"') && cash.includes('text-anchor="end"'), 'the words, kept inside the edges');
assert.ok(cash.includes('y1="68.0"') && cash.includes('data-axis="zero"') && cash.includes('stroke-dasharray:4 3'), 'a zero line where the line crosses it, dashed');
const flat = D.cashLine([{ value: 5, label: 'a' }, { value: 6, label: 'b' }], { width: 200, height: 100 });
assert.ok(flat.startsWith('<svg viewBox="0 0 200 100"') && !flat.includes('data-axis="zero"') && !flat.includes('-lowest'), 'all positive: no zero line, no lowest dot');
assert.strictEqual(D.cashLine([{ value: 1, label: 'a' }], {}), '');
assert.ok(D.cashLine([{ value: null, label: 'a' }, { value: 3, label: 'b' }], {}).includes('d="M634.0'), 'a missing first point has no start dot');
console.log('chart-draw-status-rows-load-1222: ok');
