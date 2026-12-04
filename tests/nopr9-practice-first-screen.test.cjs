/**
 * tests/nopr9-practice-first-screen.test.cjs — R5#20 (recheck R6, 29 Nov): the practice list's first screen said "1 clients", drew a red bar with no words, left a 320 px blank band under a short list and cut the client's name.
 * Hand figures: 1 client -> "1 client"; 76 listed, 75 in the bar -> "75 of 76 clients"; the bar part carries its words (short); #bp_list has no min-height; the name column keeps its declared floor (360).
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public/app/');
const band = fs.readFileSync(dir + 'books-practice-band.js', 'utf8'), prac = fs.readFileSync(dir + 'books-practice.js', 'utf8'), lc = fs.readFileSync(dir + 'list-ctl.js', 'utf8');
const lift = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0, i = text.indexOf('{', at); for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(at, i + 1); };
const ctx = { practiceKit: { translate: (w) => w } }; vm.createContext(ctx);
vm.runInContext(lift(band, 'pictureCountText'), ctx);
const say = (total, listed) => vm.runInContext('pictureCountText({ unit: "clients" }, [], ' + total + ', ' + listed + ')', ctx);
assert.strictEqual(say(1, 1), '1 client');
assert.strictEqual(say(75, 76), '75 of 76 clients');
assert.strictEqual(say(0, 1), '0 of 1 client');
/* FW2-11 (walk 27 Nov): a picture with no unit names each figure; a part with no count word stays a bare figure */
const sayParts = vm.runInContext('pictureCountText({ unit: "", counts: { bank_unexplained: "bank not explained", to_check: "to check" } }, [{ key: "bank_unexplained", value: 21 }, { key: "to_check", value: 132 }, { key: "other", value: 5 }], 158, 158)', ctx);
assert.strictEqual(sayParts, '21 bank not explained · 132 to check · 5');
assert.ok(/label: word \+ ': ' \+ n, short: word/.test(band), 'each bar part carries its words, so the red bar has a legend');
assert.ok(!/#bp_list\{min-height:[1-9]/.test(prac), 'no blank band under a short list');
assert.ok(/key: 'name'[^\n]*minw: 360[^\n]*stretch: true/.test(prac), 'the client name keeps a floor');
assert.ok(/Math\.max\(stretchCol\.minw \|\| 0/.test(lc), 'the shared list honours a stretch column floor');
console.log('nopr9-practice-first-screen: ok');
