/* guard-own-chart-scale-1226.test.cjs — a chart is drawn by CBDraw: a page file that draws shapes at places it computed and does not take the axis from CBDraw.axis fails, unless it is named below (REP-87).
 * OWNS      the list of page files that still draw a chart on their own; the list may only shrink
 * CALLED BY ci.yml
 * FLOW      every .js under public/, public/app and public/engine, read as text
 * CARD      26-reporting-mis-and-bi/charts
 * ID        CHS008
 * OWNER     cb-ux-locale
 * RISK      ui (reads source only)
 * NOT SEEN  a chart made of HTML boxes with computed widths; a second own scale inside a file that also calls CBDraw.axis
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');

/* today's list, 26 Dec 2026. Take a name out when its chart moves to CBDraw; never put one in. */
const KNOWN = {
  'app/barcode.js': 'a barcode, not a chart',
  'app/cap-admin.js': 'the sparkline',
  'app/cap-books-paypattern.js': 'the dot strip of payments',
  'app/cap-register-impact.js': 'the register impact picture'
};

/* a shape whose place or size is joined in from a variable ('...x="' + left  or  `x="${left}`), or a path that starts at a computed point */
const COMPUTED = /<(rect|circle|line|polyline|polygon)\b[^>]*\b(x|y|cx|cy|x1|y1|r|points|height|width)="(' ?\+|\$\{)|<path\b[^>]*\bd="[ML] ?(' ?\+|\$\{)/;
const CBDRAW = /(^|\/)chart(-draw[a-z-]*)?\.js$/; /* CBDraw and CBChart themselves */
const drawsItsOwn = (source) => {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '');
  return COMPUTED.test(code) && !/CBDraw\.axis\./.test(code);
};

/* the detector itself, red first: what it must catch and what it must leave alone */
assert(drawsItsOwn("var top = Math.max.apply(null, all); return '<svg><rect x=\"' + at + '\" y=\"0\"/></svg>';"), 'columns at computed places');
assert(drawsItsOwn('const line = `<svg><polyline points="${points}"/></svg>`;'), 'a line of computed points');
assert(drawsItsOwn("return '<path d=\"M' + first + 'L' + rest + '\"/>';"), 'a path from a computed point');
assert(!drawsItsOwn("return '<svg viewBox=\"0 0 24 24\"><path d=\"' + ICON[name] + '\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/></svg>';"), 'an icon is not a chart');
assert(!drawsItsOwn("var made = CBDraw.axis.frame(values, opts, true); return '<rect x=\"' + at + '\"/>';"), 'a drawing on the shared axis');

const root = path.join(__dirname, '..', 'public');
const files = ['', 'app', 'engine'].flatMap((dir) => fs.readdirSync(path.join(root, dir)).filter((name) => name.endsWith('.js')).map((name) => (dir ? dir + '/' : '') + name));
const found = files.filter((file) => !CBDRAW.test(file) && drawsItsOwn(fs.readFileSync(path.join(root, file), 'utf8'))).sort();
assert.deepStrictEqual(found.filter((file) => !KNOWN[file]), [], 'draws a chart without CBDraw: take the chart and its axis from CBDraw (public/app/chart-draw*.js)');
assert.deepStrictEqual(Object.keys(KNOWN).filter((file) => found.indexOf(file) < 0), [], 'no longer draws its own: take it out of KNOWN, the list only shrinks');
console.log('guard-own-chart-scale-1226: ok (' + files.length + ' files, ' + found.length + ' named)');
