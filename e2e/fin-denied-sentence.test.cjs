'use strict';
// fin-denied-sentence.test.cjs - FIN-121: a seat the server refuses on the Finance page is shown the SERVER's sentence about who may read, not a narrower one of ours. Access is unchanged (the server still refuses).
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const t = (name, ok, got) => { if (ok) pass++; else { fail++; console.log('  FAIL ' + name + (got !== undefined ? ' ' + JSON.stringify(got) : '')); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance.js'), 'utf8').replace(/\r/g, '');
const grab = (re) => { const m = src.match(re); return m ? m[0] : ''; };
const tabsSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-tabs.js'), 'utf8').replace(/\r/g, '');
const refusalSrc = (tabsSrc.match(/function finRefusalSaid\([\s\S]*?\n\}\n/) || [''])[0], currencySrc = (tabsSrc.match(/function finKeepCurrency\([\s\S]*?\n\}\n/) || [''])[0];
const loadSrc = grab(/async function finLoad\(quiet\) \{[\s\S]*?\n\}\n/), deniedSrc = grab(/function finDenied\(reason, title\) \{[\s\S]*?\n\}\n/);
t('cap-finance.js has finLoad and finDenied; the tabs file has finRefusalSaid', !!loadSrc && !!deniedSrc && !!refusalSrc);
const SERVER = 'Only the owner, the shop\'s accountant or bookkeeper, or the shop\'s auditor may read these figures.';
async function paint(failure) {
  const node = { className: '', innerHTML: '' };
  const c = vm.createContext({ Promise, document: { getElementById: (id) => (id === 'screen' ? node : null) }, esc: String, tx: (x) => x, FIN: { gen: 0, api: null }, finLate: () => false, finTabLoader: () => null,
    finDuesRead: () => Promise.reject(failure), finKeepDues: () => {}, SESSION: {}, ftNav: () => {}, cbRefusalSaid: () => '', finOff: () => { node.innerHTML = 'LEDGER-OFF'; }, FIN_OWNER_ONLY: 'Only the owner may see collections.' });
  vm.runInContext(deniedSrc + refusalSrc + currencySrc + (currencySrc ? '' : 'function finKeepCurrency() {}') + loadSrc + ';this.run = finLoad;', c);
  await c.run(false);
  return node.innerHTML;
}
(async () => {
  const withSentence = await paint({ status: 403, code: 'OWNER_ONLY', detail: SERVER });
  t('a refused seat reads the server\'s sentence', withSentence.includes('may read these figures') && !withSentence.includes('Only the owner may see collections.'), withSentence);
  t('the denied card is still the one card, no list', /data-testid="fin-denied"/.test(withSentence));
  const bare = await paint({ status: 403 });
  t('a refusal with no sentence keeps our own', bare.includes('Only the owner may see collections.'), bare);
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
