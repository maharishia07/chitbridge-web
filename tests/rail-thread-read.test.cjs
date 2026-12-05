/* tests/rail-thread-read.test.cjs: the thread reader (public/app/rail-thread-words.js, CBThreadKit.readAll) reads every message of a thread, page by page, oldest first.
 * CARD      01-rail-core-the-chit/rail-thread
 * HAND CASES: 450 messages at 200 a page come through pages 1, 2, 3 once each with limit 200, in order; a thread of exactly one full page asks a second page only when the total says so;
 * an empty thread asks once; a mark's thread (single) is asked once with no page words; an answer the api layer collapsed to an array (its total riding on it) is read the same; a read that could not be
 * answered rejects, so the caller says so in words instead of showing a half thread; a server that never reaches its total stops at the page cap.
 * Runs the real public/app/rail-thread-words.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let fail = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const ctx = { Object, Promise, Array }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'rail-thread-words.js'), 'utf8'), ctx, { filename: 'rail-thread-words.js' });
const readAll = ctx.CBThreadKit.readAll;
const make = (count) => Array.from({ length: count }, (_, at) => ({ message_id: 'M' + (at + 1) }));
const pager = (all, calls) => (query) => { calls.push(query); const size = query.limit, from = (query.page - 1) * size; return Promise.resolve({ messages: all.slice(from, from + size), total: all.length, page: query.page, limit: size }); };
const ids = (rows) => [...rows.map((row) => row.message_id)];
(async () => {
  await t('450 messages come through three pages, once each, in order', async () => {
    const calls = [], all = make(450), rows = await readAll(false, { thread_type: 'all' }, pager(all, calls));
    assert.deepStrictEqual(calls.map((q) => q.page), [1, 2, 3]);
    assert.ok(calls.every((q) => q.limit === 200 && q.thread_type === 'all'));
    assert.deepStrictEqual(ids(rows), all.map((row) => row.message_id));
  });
  await t('exactly 200 messages: one page, no second ask', async () => {
    const calls = [], rows = await readAll(false, {}, pager(make(200), calls));
    assert.strictEqual(calls.length, 1); assert.strictEqual(rows.length, 200);
  });
  await t('an empty thread asks once and answers nothing', async () => {
    const calls = [], rows = await readAll(false, {}, pager([], calls));
    assert.strictEqual(calls.length, 1); assert.strictEqual(rows.length, 0);
  });
  await t("a mark's thread (single) is asked once, with no page words", async () => {
    const calls = [], rows = await readAll(true, { thread_type: 'all' }, (query) => { calls.push(query); return Promise.resolve({ messages: make(5), total: 5 }); });
    assert.strictEqual(calls.length, 1); assert.deepStrictEqual(Object.keys(calls[0]), ['thread_type']); assert.strictEqual(rows.length, 5);
  });
  await t('a list the api layer collapsed to an array, its total riding on it, is read the same', async () => {
    const all = make(250), calls = [];
    const rows = await readAll(false, {}, (query) => { calls.push(query.page); const page = all.slice((query.page - 1) * 200, query.page * 200); Object.defineProperty(page, 'total', { value: 250, enumerable: false }); return Promise.resolve(page); });
    assert.deepStrictEqual(calls, [1, 2]); assert.strictEqual(rows.length, 250);
  });
  await t('a read that could not be answered rejects (the caller says so; no half thread)', async () => {
    let said = null;
    try { await readAll(false, {}, (query) => (query.page === 2 ? Promise.reject(new Error('Could not read the thread')) : Promise.resolve({ messages: make(200), total: 450 }))); } catch (e) { said = e.message; }
    assert.strictEqual(said, 'Could not read the thread');
  });
  await t('a server that never reaches its total stops at the page cap', async () => {
    let asked = 0;
    const rows = await readAll(false, {}, () => { asked++; return Promise.resolve({ messages: make(200), total: 1e9 }); });
    assert.strictEqual(asked, 200); assert.strictEqual(rows.length, 200 * 200);
  });
  console.log(fail ? fail + ' failed' : 'all ok'); process.exitCode = fail ? 1 : 0;
})();
