// A refresh draws the whole menu at once from what the server last said to this seat (the owner, 1 Jan 2027). node --test tests/bank-menu-parts-0101.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-batch-menu.js'), 'utf8');

/** one page load on one device: `store` is the device, `session` who is signed in, `answer` what the server says */
async function load(store, session, answer) {
  const timers = [], drawn = [];
  const page = {
    ON: true, SESSION: session, Math, JSON, String,
    document: { querySelector: (what) => (what === '#nav .nav-btn' ? {} : null) },
    setTimeout: (run) => timers.push(run), clearTimeout: () => {},
    navPaint: () => drawn.push(page.bbatNavHides('bankbatch')),
    api: async () => answer,
    cbStoreRead: (key, fallback) => (key in store ? JSON.parse(store[key]) : fallback),
    cbStoreWrite: (key, value) => { if (value == null) delete store[key]; else store[key] = value; }
  };
  page.window = page;
  vm.createContext(page);
  vm.runInContext(SOURCE, page);
  const atOnce = page.bbatNavHides('bankbatch');
  timers.splice(0).forEach((run) => run());
  await new Promise((done) => setImmediate(done));
  return { page, atOnce, after: page.bbatNavHides('bankbatch'), drawn };
}
const owner = { token: 'token-of-owner', entityId: 'shop-1' };

test('nothing kept: the entry comes with the first answer', async () => {
  const first = await load({}, owner, { on: true, running: 0 });
  assert.strictEqual(first.atOnce, true);
  assert.strictEqual(first.after, false);
});
test('a refresh draws it at once', async () => {
  const store = {};
  await load(store, owner, { on: true, running: 0 });
  assert.strictEqual((await load(store, owner, { on: true, running: 0 })).atOnce, false);
});
test('switched off on the server: it goes at the first answer, and stays gone', async () => {
  const store = {};
  await load(store, owner, { on: true, running: 0 });
  const off = await load(store, owner, { on: false });
  assert.strictEqual(off.atOnce, false);
  assert.strictEqual(off.after, true);
  assert.deepStrictEqual(off.drawn, [true]);
  assert.strictEqual((await load(store, owner, { on: false })).atOnce, true);
});
test('another sign-in, another shop, or signed out: the last one\'s menu is never seen', async () => {
  const store = {};
  const first = await load(store, owner, { on: true, running: 0 });
  assert.strictEqual((await load(Object.assign({}, store), { token: 'token-of-another', entityId: 'shop-1' }, { on: false })).atOnce, true);
  assert.strictEqual((await load(Object.assign({}, store), { token: owner.token, entityId: 'shop-2' }, { on: false })).atOnce, true);
  first.page.BBAT.forget();
  assert.deepStrictEqual(Object.keys(store), []);
});
