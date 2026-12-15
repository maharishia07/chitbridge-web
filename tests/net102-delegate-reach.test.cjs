/* tests/net102-delegate-reach.test.cjs: NET-102 — the owner reaches Delegate work from Setup (manifest card) and from Accounts > Bank (a link), no address to know.
 * HAND: the real manifest holds a setup entry `delegate` routed to accounts.html#delegate and the setup pillar lists it; the Bank view source paints the link to #delegate.
 * GUARD: delete the manifest entry, the pillar id or the bank link and this fails.  CARD 04-network/network-connections-and-invitations */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const manifest = JSON.parse(read('public/app/manifest.json'));
function findEntry(o) {
  for (const k of Object.keys(o)) {
    if (Array.isArray(o[k])) { const hit = o[k].find((a) => a && a.id === 'delegate' && a.route); if (hit) return hit; }
  }
  return null;
}
const entry = findEntry(manifest);
assert.ok(entry && entry.area === 'setup' && entry.route === '/accounts.html#delegate', 'Setup holds a Delegate work card that opens Accounts > Delegate work');
const setup = manifest.home2.foundation.find((p) => p.id === 'setup');
assert.ok(setup.ids.includes('delegate'), 'the setup pillar lists it (every entry id sits in exactly one group)');
assert.ok(/data-testid="bank-delegate"><a href="#delegate">/.test(read('public/app/cap-bank-home.js')), 'the Bank view links to Delegate work');
console.log('net102-delegate-reach ok');
