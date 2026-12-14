'use strict';
// price-sign-neutral.test.cjs - ACC-157 (c): the bill sheet's "Price from catalogue" button and its overlay carry the SHOP's own currency sign (the one helper curSym(myCur())), never a typed rupee; no sign when the shop's currency is not known.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const t = (name, ok, got) => { if (ok) pass++; else { fail++; console.log('  FAIL ' + name + (got !== undefined ? ' ' + JSON.stringify(got) : '')); } };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').replace(/\r/g, '');
const chit2 = read('cap-chit2.js'), reprice = read('cap-chit2-reprice.js');
const code = (s) => s.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
t('the button on the bill sheet types no rupee', !/>₹ Price from catalogue</.test(code(chit2)));
t('the overlay headings type no rupee', !/<h3[^>]*>₹ Price from catalogue/.test(code(reprice)), (code(reprice).match(/<h3[^>]*>₹ Price from catalogue/g) || []).length);
const signSrc = (reprice.match(/function c2PriceSign\(\) \{[\s\S]*?\n\}\n/) || [''])[0];
t('c2PriceSign exists in cap-chit2-reprice.js', !!signSrc);
function signFor(cur) {
  const c = vm.createContext({ myCur: () => cur, curSym: (code2) => ({ AUD: '$', INR: '₹', AED: 'AED' })[code2] || code2 });
  vm.runInContext(signSrc + ';this.s = c2PriceSign();', c);
  return c.s;
}
if (signSrc) {
  t('an AU shop gets its own sign, not a rupee', signFor('AUD') === '$ ', signFor('AUD'));
  t('an India shop gets the rupee', signFor('INR') === '₹ ', signFor('INR'));
  t('a shop whose currency is not known gets no sign', signFor(null) === '', signFor(null));
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
