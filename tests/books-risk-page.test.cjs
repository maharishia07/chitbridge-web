'use strict';
/**
 * books-risk-page.test.cjs - the Risk & Compliance page paints what the server's own reads answered: it adds, rounds and dates nothing itself
 * (REQ-RISK-COMPLIANCE step 1: every figure equals the page it comes from).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const code = fs.readFileSync(path.join(__dirname, '../public/app/cap-books-risk.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const banned = [/\bMath\./, /\.reduce\(/, /parseFloat|parseInt|Number\(/, /getTime\(|86400|\bnew Date\(/, /_minor\b\s*[+\-*/]=?[^/*]/, /[+\-*/]\s*\w+(\.\w+)*_minor\b/, /\.query\(|\bfetch\(/];

for (const rule of banned) assert.ok(!rule.test(code), 'cap-books-risk.js does its own work: ' + rule + ' at ' + (code.split('\n').find((line) => rule.test(line)) || '').trim().slice(0, 160));
console.log('books-risk-page: ' + banned.length + ' rules, 0 failed');
