// @guard
/**
 * tests/home1-first-waits-for-reads.test.cjs - HOME-AFTER-SIGNIN-1: what Home's first row (Do first) writes, by the reads it stands on (public/app/home2-first.js, html()).
 *
 * The rule: Start here depends ONLY on the reads its steps tick from (/me, the books state, the bank step), never on the other cards. One of those pending: "Still loading", no Start here.
 * All answered: the steps. One failed for good: the known steps are drawn, the unknown one says "Could not be checked" with no tick and is not Next, and the failure line with Try again stands above;
 * /me itself failed: no steps, only the failure line. "Nothing needs you" claims about EVERYTHING: only when every card answered ok; with a failed card the failure line stands in its place; a card the
 * seat may not read counts as answered. What a login learned (the bank step) is forgotten when the login changes, and an answer of a login that is gone is dropped.
 * Words go through the string layer (sayText / tx, locale); the look (cream and dark theme at 1366 and 390, AA contrast) is the walk's: e2e/walk-home-after-signin.cjs. A read that could not be
 * answered says so in words (could not be read), it is never drawn as a zero.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'home2-first.js'), 'utf8');
const store = {};
function load(avatar, practice) {
  const win = { CBAvatar: avatar, CBPractice: practice, document: { addEventListener() {} }, localStorage: { getItem: (key) => (key in store ? store[key] : null) }, esc: (v) => String(v), tx: (s) => s };
  vm.runInNewContext(src, { window: win, JSON }, { filename: 'home2-first.js' });
  return win.CBHome2First;
}
const entries = [
  { id: 'shop', route: '/shop.html', ready: true },
  { id: 'accounts', route: '/accounts.html', ready: true },
  { id: 'bank', route: '/accounts.html#bank', ready: true, state: 'built', facts: '/api/facts/bank' },
  { id: 'crm', route: '/crm.html', ready: true, state: 'built', facts: '/api/facts/crm' },
];
/* reads: data-read of each card's spot (missing = not painted yet); statement: 'signed' | 'none' | 'fail' = what the bank step's facts answer */
function home(reads, statement, pass) {
  const spots = {};
  Object.keys(reads).forEach((id) => { spots[id] = { getAttribute: (name) => (name === 'data-read' ? reads[id] : null) }; });
  return { manifest: { entries }, shell: { readyAt: () => true, el: { querySelector: (selector) => (/data-facts-pass/.test(selector) ? (pass !== false ? {} : null) : spots[(/shell-facts-([a-z]+)/.exec(selector) || [])[1]] || null) },
    facts: () => (statement === 'fail' ? Promise.reject(new Error('down')) : Promise.resolve({ figures: { statement: statement === 'signed' } })) } };
}
const signedIn = (token) => { store.cb_sess = JSON.stringify({ token }); };
const doors = [];
const doorsHTML = () => 'DOORS';
const later = () => new Promise((done) => setTimeout(done, 5));
let ran = 0;
const check = async (name, fn) => { await fn(); ran++; console.log('  ok   ' + name); };

(async () => {
  await check('/me not landed: Still loading, no Start here, no Nothing needs you', async () => {
    signedIn('a1');
    const first = load({ shopCountry: () => null, ledgerOn: () => undefined });
    const out = first.html(home({ bank: 'ok', crm: 'ok' }), doors, true, doorsHTML);
    assert.ok(/Still loading/.test(out) && !/Start here|Nothing needs you/.test(out));
  });
  await check('a new shop with one UNRELATED card failed (500) still sees Start here, with the failure line above', async () => {
    signedIn('a2');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => false });
    const h = home({ bank: 'ok', crm: 'failed' }, 'none');
    first.learn(h, () => {}); await later();
    const out = first.html(h, doors, true, doorsHTML);
    assert.ok(/Start here/.test(out) && /could not be read/.test(out) && /Try again/.test(out));
    assert.ok(out.indexOf('could not be read') < out.indexOf('Start here'), 'the failure line stands above');
  });
  await check('a shop in use whose practice answer is still out (cards not read, none painted; a step still open): Still loading, never Start here', async () => {
    signedIn('a9');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => false });
    const h = home({ bank: 'ok', crm: 'ok' }, 'signed', false);
    first.learn(h, () => {}); await later();
    const out = first.html(h, doors, true, doorsHTML);
    assert.ok(/Still loading/.test(out) && !/Start here|ix2-step/.test(out), 'nothing started is read from the cards: until they answer the shop is not drawn as new');
  });
  await check('a new shop with the bank step failed: known steps drawn, the bank one "Could not be checked" with no tick and not Next', async () => {
    signedIn('a3');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => false });
    const h = home({ bank: 'failed', crm: 'ok' }, 'fail');
    first.learn(h, () => {}); await later();
    assert.strictEqual(first.states(h).next.step.id, 'accounts', 'the books step is the next one; the unknown bank step never is');
    const out = first.html(h, doors, true, doorsHTML);
    assert.ok(/Could not be checked/.test(out) && /ix2-step-bank"[^>]*class="unknown"/.test(out) && /could not be read/.test(out));
    assert.ok(!/Next: Add a bank/.test(out));
  });
  await check('/me failed: no steps, no claim; the doors stay above the failure line', async () => {
    signedIn('a4');
    const first = load({ shopCountry: () => null, ledgerOn: () => undefined, meFailed: () => true });
    const states = first.states(home({ bank: 'ok', crm: 'ok' }, 'none'));
    assert.deepStrictEqual([states.rows.length, states.waiting, states.failed, states.next], [0, false, true, null]);
    const out = first.html(home({ bank: 'ok' }), doors, true, doorsHTML);
    assert.ok(/could not be read/.test(out) && !/Start here|ix2-step|Nothing needs you/.test(out));
    const withDoor = first.html(home({ bank: 'ok' }), [{ t: 'door' }], false, doorsHTML);
    assert.ok(/DOORS/.test(withDoor) && /could not be read/.test(withDoor) && withDoor.indexOf('DOORS') < withDoor.indexOf('could not be read') && !/Start here|Nothing needs you/.test(withDoor), 'with /me down the doors the cards raised stay, the failure line under them; no steps, no claim');
  });
  await check('an old shop with one card failed never says Nothing needs you: the failure line stands in its place', async () => {
    signedIn('a5');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
    const h = home({ bank: 'ok', crm: 'failed' }, 'signed');
    first.learn(h, () => {}); await later();
    const out = first.html(h, doors, false, doorsHTML);
    assert.ok(/could not be read/.test(out) && !/Nothing needs you/.test(out));
  });
  await check('a card still out: Still loading (never the claim); every card answered ok (a refused seat counts): See your To do (never the claim of zero)', async () => {
    signedIn('a6');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
    const h = home({ bank: 'ok', crm: 'pending' }, 'signed');
    first.learn(h, () => {}); await later();
    assert.ok(/Still loading/.test(first.html(h, doors, false, doorsHTML)));
    const done = first.html(home({ bank: 'ok', crm: 'ok' }, 'signed'), doors, false, doorsHTML);
    assert.ok(/See your To do/.test(done) && !/Start here/.test(done), 'business, books and statement done: never step 1');
  });
  await check('the cards are not all asked yet (no pass on the page, no card drawn): Still loading, never the claim (a slow page)', async () => {
    signedIn('a7');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
    const h = home({}, 'signed', false);
    first.learn(h, () => {}); await later();
    const out = first.html(h, doors, false, doorsHTML);
    assert.ok(/Still loading/.test(out) && !/Nothing needs you/.test(out));
  });
  await check('this login may still be a firm whose list has not answered (CBPractice.unsure): Still loading, never the claim', async () => {
    signedIn('a8');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => true }, { unsure: () => true, isFirm: () => false });
    const h = home({ bank: 'ok', crm: 'ok' }, 'signed');
    first.learn(h, () => {}); await later();
    assert.ok(/Still loading/.test(first.html(h, doors, false, doorsHTML)));
  });
  await check('a firm whose own list answered: the claim does not wait for the shop cards it reads lazily', async () => {
    signedIn('a9');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => true }, { unsure: () => false, isFirm: () => true });
    const h = home({ bank: 'ok', crm: 'pending' }, 'signed');
    first.learn(h, () => {}); await later();
    assert.ok(/See your To do/.test(first.html(h, doors, false, doorsHTML)));
  });
  await check('the read pass: removed at the start of every FULL pass (a second sign-in inherits nothing), set only by a full pass (one card\'s refresh says nothing about the rest)', async () => {
    const facts = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'shell-facts.js'), 'utf8');
    assert.ok(/if \(!onlyId && ctx\.el && ctx\.el\.removeAttribute\) ctx\.el\.removeAttribute\('data-facts-pass'\)/.test(facts), 'removed at the start of a full pass');
    assert.ok(/if \(!onlyId && ctx\.el && ctx\.el\.setAttribute\) ctx\.el\.setAttribute\('data-facts-pass', '1'\)/.test(facts), 'set only by a full pass');
  });
  await check('user 2 after user 1 with a statement: user 2 starts with the bank step unread, and user 1\'s late answer is dropped', async () => {
    signedIn('user-one');
    const first = load({ shopCountry: () => 'AU', ledgerOn: () => true });
    let answerOne;
    const slow = { manifest: { entries }, shell: { readyAt: () => true, facts: () => new Promise((done) => { answerOne = done; }) } };
    first.learn(slow, () => {});
    signedIn('user-two');
    const two = home({ bank: 'ok', crm: 'ok' }, 'none');
    assert.strictEqual(first.states(two).waiting, true, 'user 2 has read nothing yet: Still loading, not user 1\'s tick');
    answerOne({ figures: { statement: true } }); await later();
    assert.strictEqual(first.states(two).waiting, true, 'user 1\'s late answer did not tick user 2\'s bank step');
    first.learn(two, () => {}); await later();
    assert.strictEqual(first.states(two).rows.filter((row) => row.step.id === 'bank')[0].done, false, 'user 2 has no statement');
  });
  console.log('home1-first-waits-for-reads: ' + ran + ' ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
