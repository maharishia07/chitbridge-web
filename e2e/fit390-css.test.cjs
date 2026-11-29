'use strict';
// @type: unit
/**
 * fit390-css.test.cjs - FIT390 (AU R8-09, R8-17): the phone fold's two root-cause rules are in the ONE stylesheet (public/app/fit390.css, linked after accounts-page.css, which is at its 500-line cap) (the live proof is e2e/circle-first-screen.cjs on a SIT box).
 * Fails when either rule is removed: node e2e/fit390-css.test.cjs
 */
const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'fit390.css'), 'utf8');
const tail = css.slice(css.indexOf('FIT390'));
let bad = 0;
const check = (c, m) => { console.log((c ? '  ok  ' : '  XX  ') + m); if (!c) bad++; };
check(/@media \(max-width:620px\)\{[^]*#bk_body \.bk-scroll tfoot\{position:sticky;bottom:0/.test(tail), 'R8-17: on the phone fold the tfoot itself is pinned, so the Total stays on screen');
check(/#bk_body \.pe-form\{grid-template-columns:repeat\(2,/.test(tail) && /\.pe-sticky-foot>\.pe-note:not\(/.test(tail), 'R8-09: BAS pickers share rows and the pinned Close card drops its note');
process.exit(bad ? 1 : 0);
