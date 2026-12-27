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

/** the page at one address: what it read, what it opened, what it said and what it did to the address; `answer` is the read's answer (an Error: the read is refused) */
async function at(search, answer) {
  const done = { opened: [], address: [], read: [], said: [] };
  const world = {
    location: { search, pathname: '/app.html', hash: '#readiness' },
    history: { replaceState: (state, title, url) => done.address.push(url) },
    UI: {},
    api: async (name) => { done.read.push(name); if (answer instanceof Error) throw answer; return answer; },
    toast: (words) => done.said.push(words),
    gatherReadiness: (standard, doc) => done.opened.push([standard, doc]),
    decodeURIComponent
  };
  await vm.runInNewContext(source + '\nrdRenewAsked();', world);
  return Object.assign(done, { kept: world.UI.readiness });
}

(async () => {
  const plain = await at('?x=1', { clearances: [] });
  assert.deepStrictEqual([plain.opened.length, plain.address.length, plain.read.length], [0, 0, 0], 'no ?renew=: nothing is read, nothing opens and the address stays');

  const asked = await at('?renew=fssai%7CLicence%7CFood%20licence', { clearances: [] });
  assert.deepStrictEqual(asked.read, ['readinessOwn'], 'the papers are read before the box opens (what is already held stands in it)');
  assert.strictEqual(JSON.stringify(asked.opened), '[["fssai","Licence"]]', 'the box of exactly that paper opens, once');
  assert.deepStrictEqual(asked.address, ['/app.html#readiness'], 'the address forgets the paper');
  assert.strictEqual(JSON.stringify(asked.kept), '{"clearances":[{"standard":"fssai","doc":"Licence","title":"Food licence"}]}', 'a paper the answer does not hold: the one asked paper stands');

  const held = { clearances: [{ standard: 'fssai', doc: 'Licence', evidence_ref: 'F-1' }] };
  assert.strictEqual((await at('?renew=fssai%7CLicence', held)).kept.clearances.length, 1, 'a paper already held is not added twice');

  const refused = await at('?renew=fssai%7CLicence', new Error('down'));
  assert.deepStrictEqual([refused.opened.length, refused.said.length], [0, 1], 'a paper that cannot be read opens no box, and is said');
  console.log('readiness-renew: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });

console.log('readiness-renew: 3 cases passed');
