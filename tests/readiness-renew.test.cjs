// @guard
/**
 * readiness-renew.test.cjs — Trade readiness opened on one paper by the "?renew=" link (public/app/cap-readiness-renew.js): the upload box for that
 * paper, once, and the address then forgets it. Pure: the file in a vm with stand-in browser names. A new test, not on a list yet.
 * Run: node tests/readiness-renew.test.cjs
 * CARD      21-compliance-attestation-and-trade/README
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-readiness-renew.js'), 'utf8');

/** the page at one address: what it opened and what it did to the address */
function at(search, readiness) {
  const done = { opened: [], address: [] };
  const world = {
    location: { search, pathname: '/app.html', hash: '#readiness' },
    history: { replaceState: (state, title, url) => done.address.push(url) },
    UI: { readiness },
    setTimeout: (run, wait, ...given) => run(...given),
    gatherReadiness: (standard, doc) => done.opened.push([standard, doc]),
    decodeURIComponent
  };
  vm.runInNewContext(source + '\nrdRenewAsked();', world);
  return Object.assign(done, { kept: world.UI.readiness });
}

const plain = at('?x=1');
assert.deepStrictEqual([plain.opened.length, plain.address.length, plain.kept], [0, 0, undefined], 'no ?renew=: nothing opens and the address stays');

const asked = at('?renew=fssai%7CLicence%7CFood%20licence');
assert.strictEqual(JSON.stringify(asked.opened), '[["fssai","Licence"]]', 'the box of exactly that paper opens, once');
assert.deepStrictEqual(asked.address, ['/app.html#readiness'], 'the address forgets the paper');
assert.strictEqual(JSON.stringify(asked.kept), '{"clearances":[{"standard":"fssai","doc":"Licence","title":"Food licence"}]}', 'nothing read yet: the one asked paper stands');

const read = { clearances: ['already read'] };
assert.strictEqual(at('?renew=fssai%7CLicence', read).kept, read, 'a page already read keeps what it has');

console.log('readiness-renew: 3 cases passed');
