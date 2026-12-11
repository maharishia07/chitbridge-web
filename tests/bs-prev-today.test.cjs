'use strict';
/* ACC-484 (walk 7 Dec): on the Balance sheet "‹" on Today was enabled and did nothing. Today has no earlier period, so ‹ is disabled with its reason; › stays as it was (disabled when the server says there is no later one).
   Run: node tests/bs-prev-today.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
const a = src.indexOf('function bkPeriodBar'), b = src.indexOf("/** the statements' own look", a);
assert(a > 0 && b > a, 'found bkPeriodBar');
const ctx = { esc: String, tx: (v) => v, bkMountAttribute: () => '' };
vm.createContext(ctx);
vm.runInContext(src.slice(a, b), ctx);
const bar = (extra) => ctx.bkPeriodBar(Object.assign({ tid: 'bs', aria: 'As at', opts: [['today', 'Today']], cur: 'today', pick: 'p', step: 's', custom: false, canNext: false, dates: '', range: '' }, extra));
const button = (html, id) => new RegExp('<button[^>]*data-testid="' + id + '"[^>]*>').exec(html)[0];
const why = 'Today has no earlier period';
assert(/ disabled/.test(button(bar({ noPrev: true, offWhy: why }), 'bs-prev')), 'on Today ‹ is disabled');
assert(button(bar({ noPrev: true, offWhy: why }), 'bs-prev').includes('title="' + why + '"'), 'and says why');
assert(!/ disabled/.test(button(bar({ cur: 'month' }), 'bs-prev')), 'on a period that has an earlier one ‹ stays enabled');
assert(/ disabled/.test(button(bar({ noPrev: true }), 'bs-next')), '› at the far end stays disabled');
assert(src.includes("noPrev: BK_BS.kind === 'today'"), 'the Balance sheet passes the Today rule to the bar');
console.log('  ok  Balance sheet: ‹ on Today is disabled with its reason');
