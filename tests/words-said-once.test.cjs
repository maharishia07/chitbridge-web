/**
 * tests/words-said-once.test.cjs — FABLE-1130 P-A (screens queue 19 Dec): two reader-facing sentence groups are typed ONCE and every screen reads them.
 * Open-again reason box: hint and empty-line sentences live in lock-words.js (CBLockWords.reasonWords) for the Month lock, the Bank sheet and Edit-opening.
 * "Changed since my last check": lives in books-grant-api.js (CBBooksGrantApi.changedSinceWords), read by the Day book button and the practice list.
 * Fails if any screen file types the sentence again, or the readers stop calling the one helper.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public', 'app');
const code = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const typedIn = (sentence) => fs.readdirSync(dir).filter((f) => /\.js$/.test(f) && code(f).includes("'" + sentence + "'"));

assert.deepStrictEqual(typedIn('Say why — the reason is kept'), ['lock-words.js'], 'the empty-reason line is typed once');
assert.deepStrictEqual(typedIn('Needed to open a month again'), ['lock-words.js'], 'the reason hint is typed once');
assert.deepStrictEqual(typedIn('Changed since my last check'), ['books-grant-api.js'], 'the reference-point label is typed once');
for (const f of ['cap-books-lock.js', 'cap-bank-sheet-lock.js', 'cap-opening.js']) assert.ok(/CBLockWords\.reasonWords\(/.test(code(f)), f + ' reads the one reason words');
for (const f of ['books-grant-marks.js', 'books-practice.js']) assert.ok(/changedSinceWords\(\)/.test(code(f)), f + ' reads the one label');
console.log('words-said-once: ok');
