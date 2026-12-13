/**
 * wait-count-api.test.cjs — shape M swap (screen totals, 13 Dec 2026): the Waiting count is the api's `total` and `todo` for the WHOLE set; bkWaitN never counts the rows on hand again.
 * OWNS      the proof on the real bkWaitN (lifted from public/app/cap-books.js into a vm sandbox). Undo the swap (re-count the rows) and the first two cases fail.
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/wait-count-api.test.cjs
 */
'use strict';
const vm = require('vm');
const assert = require('assert');
const { liftFns } = require('./lib/lift-fn.cjs');
const cx = vm.createContext({ BK: { gone: {} }, BK_TODOS: ['accept', 'add_supplier', 'record'] });
vm.runInContext(liftFns('public/app/cap-books.js', ['bkWaitTodo', 'bkWaitN']) + '\nthis.bkWaitN = bkWaitN;', cx);
const row = (id, todo) => ({ chit_id: id, todo });
const plain = (o) => JSON.parse(JSON.stringify(o));
/* 3 rows on the page, the server says 60 in all (the page is 50): the screen shows the server's count */
let n = cx.bkWaitN({ waiting: [row('a', 'record'), row('b', 'record'), row('c', 'accept')], total: 60, todo: { accept: 20, add_supplier: 15, record: 25 } });
assert.deepStrictEqual(plain(n), { total: 60, accept: 20, add_supplier: 15, record: 25 }, 'the server counts, not the page rows');
/* rows that disagree with todo: todo wins */
n = cx.bkWaitN({ waiting: [row('a', 'record')], total: 40, todo: { accept: 0, add_supplier: 0, record: 40 } });
assert.strictEqual(n.total, 40);
assert.strictEqual(n.record, 40);
/* a bill accepted on this page and still listed by the server: accept and total each fall by 1 */
cx.BK.gone = { a: true };
n = cx.bkWaitN({ waiting: [row('a', 'accept'), row('b', 'record')], total: 2, todo: { accept: 1, add_supplier: 0, record: 1 } });
assert.strictEqual(n.accept, 0);
assert.strictEqual(n.total, 1);
/* an answer with no counts shows zeros, it never re-counts its rows */
cx.BK.gone = {};
n = cx.bkWaitN({ waiting: [row('a', 'record'), row('b', 'accept')] });
assert.deepStrictEqual(plain(n), { total: 0, accept: 0, add_supplier: 0, record: 0 }, 'no counts, so zeros, no re-count');
console.log('wait-count-api.test: ok');
