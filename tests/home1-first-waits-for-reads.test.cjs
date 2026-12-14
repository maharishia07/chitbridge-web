// @guard
/**
 * tests/home1-first-waits-for-reads.test.cjs - HOME-AFTER-SIGNIN-1: public/app/home2-first.js says "Start here" only when the reads it ticks from have answered.
 *
 * What it holds: while /me (the shop's country), the bank step's facts or any card's facts (data-read="ok") are still out or failed, states(home) is waiting and offers no next step, so Home
 * writes neither "Start here" nor "Nothing needs you" (a failed read is not "nothing started"); once every read is in, the steps show as before. Words: the sentences themselves are the
 * string layer's (sayText / T(), the locale), this file only reads the flag. The look (cream and dark theme at 1366 and 390, AA contrast) is the walk's: e2e/walk-home-after-signin.cjs; a card
 * that could not be read says so in words (the shell's could not be read line), it is never drawn as a zero.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'home2-first.js'), 'utf8');
function load(avatar) {
  const win = { CBAvatar: avatar, document: {} };
  vm.runInNewContext(src, { window: win }, { filename: 'home2-first.js' });
  return win.CBHome2First;
}
const entries = [
  { id: 'shop', route: '/shop.html', ready: true },
  { id: 'accounts', route: '/accounts.html', ready: true },
  { id: 'bank', route: '/accounts.html#bank', ready: true, state: 'built', facts: '/api/facts/bank' },
];
function home(reads) {
  const spots = {};
  Object.keys(reads).forEach((id) => { spots[id] = { getAttribute: (name) => (name === 'data-read' ? reads[id] : null) }; });
  return { manifest: { entries }, shell: { el: { querySelector: (selector) => spots[(/shell-facts-([a-z]+)/.exec(selector) || [])[1]] || null }, readyAt: () => true } };
}
let ran = 0;
const check = (name, fn) => { fn(); ran++; console.log('  ok   ' + name); };

check('/me not landed (country unknown): waiting, no next step (a locale-free flag, no sentence)', () => {
  const first = load({ shopCountry: () => null, ledgerOn: () => null });
  const states = first.states(home({ bank: 'ok' }));
  assert.strictEqual(states.waiting, true);
  assert.strictEqual(states.next, null);
});
check('/me landed but the bank step has not answered: still waiting (never "nothing started")', () => {
  const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
  const states = first.states(home({ bank: 'ok' }));
  assert.strictEqual(states.waiting, true);
});
check('a card whose facts could not be read (failed) keeps Home waiting: a failed read is not a zero or a start', () => {
  const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
  first.learn({ manifest: { entries }, shell: { readyAt: () => true, facts: () => Promise.resolve({ figures: { statement: true } }) } }, () => {});
  return Promise.resolve().then(() => {
    const states = first.states(home({ bank: 'failed' }));
    assert.strictEqual(states.waiting, true);
  });
});
check('every read in (business, books, statement, cards ok): not waiting and every step is done', () => {
  const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
  first.learn({ manifest: { entries }, shell: { readyAt: () => true, facts: () => Promise.resolve({ figures: { statement: true } }) } }, () => {});
  return Promise.resolve().then(() => {
    const states = first.states(home({ bank: 'ok' }));
    assert.strictEqual(states.waiting, false);
    assert.strictEqual(states.next, null, 'a shop with business, books and statement done sees no step 1');
  });
});
Promise.resolve().then(() => console.log('home1-first-waits-for-reads: ' + ran + ' ok'));
