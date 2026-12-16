// @guard
/**
 * tests/home-card-stale-mount.test.cjs - HOME-FIN-CARD-1 (WALK-HOME-FIN-MISSING-1): a mount that index.html has since replaced reads and paints no Home card.
 *
 * The race (CI run 49530294238, walk-home-after-signin "answers at 2 s: a shop", about 1 in 100): the in-page sign-in mounts the shell AGAIN on the same element while the signed-out mount's
 * manifest read is still out. That older mount then redrew the areas over the new mount's cards: empty spots, "Nothing needs you", no figure, and nothing asked again.
 * This test forces the ordering the CI run hit: mount 1, mount 2 (the sign-in), THEN mount 1's late work. Mount 1 must ask no card and write no spot; mount 2 paints from the real answer.
 * No browser: shell-facts.js (the one Home-card read) is loaded in a vm with a fake element.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'shell-facts.js'), 'utf8');
const win = { Promise, esc: (v) => String(v) };
vm.runInNewContext(src, { window: win }, { filename: 'shell-facts.js' });
const lib = win.CBShellFacts;
lib.painters({ state: {} }, (v) => v);

const element = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
const card = { id: 'finance', state: 'built', facts: '/api/facts/finance' };
function mountOn(el, asked) {
  const spot = { html: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } };
  const ctx = { el, person: { id: 'p' }, S: { manifest: { entries: [card] } }, $: (sel) => (/shell-facts-finance/.test(sel) ? spot : null),
    get: (url) => { asked.push(url); return Promise.resolve({ lines: [{ text: 'To collect 979.00' }], may: { ok: true } }); },
    shown: () => [card], routeOf: () => '#', W: { factsFailed: 'x' }, noteNeeds: () => 'in_use', cardState: () => 'in_use', paintBadges() {},
    factsHTML: (c, lines) => lines.map((l) => l.text).join(' '), lineHTML: (l) => l.text, trendHTML: () => '' };
  return { facts: lib.create(ctx), spot };
}
const later = () => new Promise((done) => setTimeout(done, 5));

(async () => {
  const askedOld = [], askedNew = [];
  const first = mountOn(element, askedOld); /* the signed-out mount */
  const second = mountOn(element, askedNew); /* the in-page sign-in mounts again on the same element */
  assert.ok(typeof first.facts.live === 'function', 'a mount says whether it is still the live one');
  assert.strictEqual(first.facts.live(), false, 'the replaced mount is not live');
  assert.strictEqual(second.facts.live(), true, 'the newest mount is live');
  second.facts.read();
  await later();
  assert.ok(/To collect 979\.00/.test(second.spot.html) && second.spot.attrs['data-read'] === 'ok', 'the live mount paints the real answer: ' + second.spot.html);
  first.facts.read();
  first.facts.read('finance'); /* the older mount's late work, after the new paint */
  await later();
  assert.deepStrictEqual(askedOld, [], 'the replaced mount asked no card');
  assert.strictEqual(first.spot.html, '', 'the replaced mount wrote no spot');
  assert.strictEqual(element.attrs['data-facts-pass'], '1', 'the replaced mount did not take away the live pass mark');
  console.log('home-card-stale-mount: 6 ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
