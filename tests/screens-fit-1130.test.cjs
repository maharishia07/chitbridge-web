'use strict';
// @type: static
/**
 * tests/screens-fit-1130.test.cjs - the fit fixes from the cold Fable walk of 30 Nov 2026 (FABLE-1130-9 .. -16) stay in the source.
 *
 * OWNS      one failing line per fix when it is undone: the practice home's wrap rows do not stretch (-9), the reason rides beside a Needs help / Watch client (-9),
 *           the sticky Total and head carry a cue (-10), the open ledger keeps its balance (-11), a phone statement wraps names and keeps three columns (-12),
 *           the working-in chip keeps a floor at phone width (-12), Finance Reports counts keep a column floor (-16), the picture panel ends with room (-15).
 * CALLED BY CI (tests/*.test.cjs)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system
 */
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let bad = 0;
const must = (ok, label) => { console.log((ok ? '  ok  ' : '  XX  ') + label); if (!ok) bad++; };
must(/#bp_practice\{display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start/.test(read('public/app/books-practice.js')), '-9 the practice rows are packed to the top (no empty band between them)');
must(/practiceKit\.whyBesideName\(r\)/.test(read('public/app/books-practice.js')) && /health\.reasons/.test(read('public/app/books-practice-cells.js')), '-9 the server reasons ride beside a Needs help / Watch client');
must(/\.bk-scroll tfoot td\{[^}]*linear-gradient/.test(read('public/app/accounts-page.css')), '-10 the sticky Total carries a scroll cue');
must(!/id === selId && !narrow\) return '<span class="am"><\/span>'/.test(read('public/app/cap-books-tree.js')), '-11 the open ledger is not blanked in the tree');
must(/\.bk-st \.bk-dl\{white-space:normal/.test(read('public/app/cap-books.js')) && /bk-cols3/.test(read('public/app/cap-books.js')), '-12 statement names wrap and a three-column statement keeps its columns on a phone');
must(/\.cbsh-working\{min-width:92px/.test(read('public/app/shell.js')), '-12 the working-in chip keeps a floor at phone width');
must(/minw: 150/.test(read('public/app/cap-mis.js')) && (read('public/app/cap-mis.js').match(/fmCountCol\('/g) || []).length === 3, '-16 the three Finance Reports count columns keep a floor');
must(/\.ov-pics\{[^}]*padding-bottom:16px/.test(read('public/app/accounts-page.css')), '-15 the picture panel ends with room under the last card');
process.exit(bad ? 1 : 0);
