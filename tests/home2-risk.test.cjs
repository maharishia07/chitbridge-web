/**
 * tests/home2-risk.test.cjs - the Risk & Compliance line of Home (public/app/home2-risk.js): its words, and that it reads in cream and dark.
 *
 * OWNS      (1) every word of the line goes through the string layer (tx / txf); (2) the line's style takes its colours from theme tokens only, so cream and dark themes both carry it;
 *           (3) AA contrast: ink on card is at least 4.5 to 1 in the untouched cream page and in every theme that names both; (4) on a 390 phone the line wraps and is tall enough to tap.
 *           Not a browser: nothing here is measured on a drawn page.
 * CARD      21-compliance-attestation-and-trade/README
 * MIN cream-and-dark-1366-390 · aa-contrast · string-layer
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function box() {
  const made = { console };
  made.window = made;
  made.globalThis = made;
  vm.createContext(made);
  return made;
}

// words: each one is marked by the stand-in string layer, so a word written past it shows
const page = box();
page.esc = (text) => String(text);
page.tx = (label) => '[' + label + ']';
page.txf = (label, values) => '[' + label.replace(/\{(\w+)\}/g, (whole, key) => values[key]) + ']';
page.CBLocale = { money: (major, code) => code + ' ' + major, date: (day) => day };
page.CBMoney = { decimals: () => 2 };
['public/app/risk-words.js', 'public/app/home2-risk.js'].forEach((file) => vm.runInContext(read(file), page));
const line = page.CBHome2Risk.lineHTML({ currency: 'AUD', summary: { next_date: '2026-12-28', short: { minor: 5000, date: '2027-01-04' } } });
const bare = line.replace(/<[^>]*>/g, '\n').split('\n').map((part) => part.replace(/\[[^\]]*\]/g, '').replace(/[·›\s]/g, '')).join('');
assert.strictEqual(bare, '', 'a word outside the string layer: ' + bare);
assert.strictEqual(page.CBHome2Risk.lineHTML({ summary: {} }), '', 'nothing to say: no line');

// colours: theme tokens only (a literal may stand only as a token's fallback)
const rules = read('index.html').match(/\.ix-risk[^{}]*\{[^{}]*\}/g) || [];
assert(rules.length >= 2, 'the line has its rules in index.html');
rules.forEach((rule) => assert(!/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(rule.replace(/var\([^()]*\)/g, '')), 'a literal colour: ' + rule));
assert(/background:var\(--card\)/.test(rules[0]) && /color:var\(--ink\)/.test(rules[0]), 'ink on card');
assert(/min-height:44px/.test(rules[0]) && /flex-wrap:wrap/.test(rules[0]), 'at 390 it wraps and can be tapped');

// contrast of that pair, cream (the page's own tokens) and every theme of the engine, the dark ones too
const light = (hex) => {
  const full = hex.length === 4 ? '#' + hex.slice(1).split('').map((c) => c + c).join('') : hex;
  const parts = [1, 3, 5].map((at) => parseInt(full.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
};
const contrast = (one, two) => (Math.max(light(one), light(two)) + 0.05) / (Math.min(light(one), light(two)) + 0.05);
const token = (name) => (new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{3,6})\\b').exec(read('index.html')) || [])[1];
const engine = box();
vm.runInContext(read('public/engine/screen.js'), engine);
const themes = Object.entries(engine.CBScreen.APP_THEMES);
let checked = 0;
themes.forEach(([key, theme]) => {
  const ink = theme.vars['--ink'] || (key === 'cream' && token('ink'));
  const card = theme.vars['--card'] || (key === 'cream' && token('card'));
  if (!ink || !card || ink[0] !== '#' || card[0] !== '#') return;
  checked++;
  assert(contrast(ink, card) >= 4.5, key + ': ink on card is ' + contrast(ink, card).toFixed(2) + ' to 1');
});
assert(checked > 1 && themes.some(([, theme]) => theme.scheme === 'dark' && theme.vars['--ink']), 'cream and at least one dark theme were measured: ' + checked);
console.log('home2-risk: words, tokens and contrast ok (' + checked + ' themes)');

// the read takes seconds on a large shop: Home asks only after it is painted, and a read that never comes back costs only the line
const home = box();
const asks = [], later = [], drawn = [];
home.setTimeout = (work) => later.push(work);
['public/app/risk-words.js', 'public/app/home2-risk.js'].forEach((file) => vm.runInContext(read(file), home));
const shown = { shell: { facts: (address) => { asks.push(address); return new Promise(() => {}); } }, df: { parentNode: { querySelector: () => null, insertBefore: (node) => drawn.push(node) } } };
home.CBHome2Risk.paint(shown, 'login-1');
assert.strictEqual(asks.length, 0, 'Home asked before it was painted');
later.splice(0).forEach((work) => work());
assert.deepStrictEqual(asks, ['/api/books/risk'], 'one read, after the paint');
home.CBHome2Risk.paint(shown, 'login-1');
assert.strictEqual(later.length + drawn.length, 0, 'a hanging read draws nothing and is not asked again');
console.log('home2-risk: asked after the paint, a hanging read leaves only the line out');
