// @guard
'use strict';
/* walk 4 Dec CW3-01 + CW3-03. CW3-01: "All amounts in درهم إماراتيs (AED)" — an English plural "s" glued on a localised name. The currency's words come from ONE reader (bank-band.js
   currencyWords, the locale's own currency name): English gets the lower-case plural (UAE dirhams, Indian rupees, Australian dollars), another language gets its name as the locale
   spells it, nothing glued on. CW3-03: the header money glyph is the sign a bill prints (CBLocale.moneySign: AED), never the reader's-language symbol (د.إ.) the body disagrees with.
   GUARD: no file but bank-band.js (and the locale engine) builds a currency NAME or the "All amounts in" phrase (the one cap-books fallback says the bare code and may not grow).
   MUTATION: each fix undone → red. Run: node tests/currency-words-one-reader-1204.test.cjs (CI only; not on the laptop) */
const fs = require('fs'), assert = require('assert'), path = require('path');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
globalThis.esc = (s) => String(s == null ? '' : s); globalThis.tx = (s) => s; globalThis.monthNames = () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* the SCREEN's language (lang) and the shop's number-format tag (tag) are two different things: an AE shop is often Arabic-formatted on an English screen */
const localeIn = (lang, tag) => ({ lang: () => lang, tag: () => tag || lang, currencyName: (code) => new Intl.DisplayNames([tag || lang], { type: 'currency' }).of(code) });
const Band = require(path.join(ROOT, 'public/app/bank-band.js'));

ok('CW3-01 English: the reader says "<name> in lower case, plural (CODE)" for AE, IN and AU', () => {
  globalThis.CBLocale = localeIn('en');
  assert.strictEqual(Band.currencyLine('AED'), 'All amounts in United Arab Emirates dirhams (AED)');
  assert.strictEqual(Band.currencyLine('INR'), 'All amounts in Indian rupees (INR)');
  assert.strictEqual(Band.currencyLine('AUD'), 'All amounts in Australian dollars (AUD)');
  assert.strictEqual(Band.currencyWords('JPY'), 'Japanese yen', 'a currency with no plural keeps its form');
});
ok('CW3-01 Arabic: the locale\'s own name, with no English "s" glued on', () => {
  globalThis.CBLocale = localeIn('ar', 'ar-AE');
  const words = Band.currencyWords('AED');
  assert.strictEqual(words, new Intl.DisplayNames(['ar-AE'], { type: 'currency' }).of('AED'));
  assert.ok(!/s$/.test(words) && !/[؀-ۿ]s/.test(words), words);
  assert.ok(Band.currencyLine('AED').endsWith(words + ' (AED)'));
});
ok('CW3-01 re-check: an English screen on an AE shop whose locale tag is Arabic says the English name (the screen language decides, not the shop\'s tag)', () => {
  globalThis.CBLocale = localeIn('en', 'ar-AE');
  assert.strictEqual(Band.currencyLine('AED'), 'All amounts in United Arab Emirates dirhams (AED)');
});
ok('CW3-01 re-check MUTATION: reading the shop tag instead of the screen language is red', () => {
  const src = read('app/bank-band.js').replace("String(root.CBLocale.lang() || '')", "String(root.CBLocale.tag() || '')");
  assert.ok(src !== read('app/bank-band.js'));
  const m = { exports: {} }; new Function('module', 'globalThis', src)(m, globalThis);
  globalThis.CBLocale = localeIn('en', 'ar-AE');
  assert.ok(!/dirhams/.test(m.exports.currencyWords('AED')), 'the shop tag leaks in');
});
ok('CW3-01 MUTATION: with the English-only plural removed the Arabic name gets its "s" back (red)', () => {
  const src = read('app/bank-band.js').replace('if (name === code || !englishReader()) return name;', 'if (name === code) return name;');
  assert.ok(src !== read('app/bank-band.js'), 'the mutation applies');
  const m = { exports: {} }; new Function('module', 'globalThis', src)(m, globalThis);
  globalThis.CBLocale = localeIn('ar', 'ar-AE');
  assert.ok(/[؀-ۿ]s$/.test(m.exports.currencyWords('AED')), 'the glued "s" is back');
});
ok('CW3-03 the header glyph is the sign a bill prints (moneySign), not the reader\'s symbol', () => {
  const shell = read('app/shell.js');
  assert.ok(/locale\.moneySign\(currency\)/.test(shell) && /function moneySymbol/.test(shell));
  assert.ok(!/return locale\.symbol\(currency\) \|\| MONEY_GLYPH/.test(shell), 'the plain symbol() read is gone');
});
ok('GUARD one reader: no other file builds a currency name; the phrase "All amounts in" lives in bank-band.js and cap-books.js\'s one bare-code fallback', () => {
  const dir = path.join(ROOT, 'public', 'app'), builders = [], phrase = [];
  fs.readdirSync(dir).filter((f) => /\.js$/.test(f) && !/^strings-/.test(f)).forEach((f) => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/DisplayNames\([^)]*\)\s*,?\s*\{\s*type:\s*'currency'/.test(text.replace(/\s+/g, ' ')) || /DisplayNames\(\[[^\]]*\], \{ type: 'currency' \}/.test(text)) builders.push(f);
    if (/'All amounts in/.test(text)) phrase.push(f);
  });
  assert.deepStrictEqual(builders, ['bank-band.js'], 'currency names are read in bank-band.js only: ' + builders);
  assert.deepStrictEqual(phrase.sort(), ['bank-band.js', 'cap-books.js'], 'the phrase has two homes at most: ' + phrase);
});
console.log('7 checks, ' + bad + ' failed'); process.exitCode = bad ? 1 : 0;
