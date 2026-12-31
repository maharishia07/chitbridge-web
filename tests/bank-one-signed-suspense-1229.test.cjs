'use strict';
/* A signed month with money parked in Suspense says so under the signed line on the Bank's one screen, from the same source as the reconciliation card.
   Run: node tests/bank-one-signed-suspense-1229.test.cjs */
const assert = require('node:assert');
const { stand } = require('./support/bank-one-stand.cjs');

const page = stand({ rows: [] });
const words = 'Includes A$75.00 of unreconciled items in suspense';
page.run("document.createElement = () => ({ set innerHTML(html) { this.html = html; }, get innerHTML() { return this.html; }, querySelector: () => null, querySelectorAll: () => [] })"); /* the signed line's words may name another statement: none here */
page.run("var bnoBare = (words) => words"); /* from bank-one-asked.js, which this stand does not load */
page.run("var CBTopRow = { html: () => '' }, signed = 'Signed off', bankStoreSignButton = () => '<span>line</span>', bankStoreSignedWords = () => signed, bankStoreCaveatHtml = () => '<div>" + words + "</div>', bankStoreOpenLines = () => 0");
assert.ok(page.run('bnoSignHtml().said').indexOf(words) > page.run('bnoSignHtml().said').indexOf('line'), 'said under the signed line');
page.run("signed = ''");
assert.ok(page.run('bnoSignHtml().said').indexOf(words) < 0, 'not on a month that is not signed');
console.log('bank-one-signed-suspense-1229: ok');
