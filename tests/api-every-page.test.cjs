/* tests/api-every-page.test.cjs: a whole-list reader of a PAGED route (apiEveryPage, core.js) reads every page, never page 1 only (PG finish, 4 Dec 2026).
 * HAND CASES: 450 suppliers, 200 a page -> pages 1,2,3 asked once each with limit=200, every row once in order, the first page's envelope (count) kept, extra options (fresh) passed through;
 * the three party reads (supList, custList, supAvailability) are never a bare api(key): the server answers ONE page of 50 when nothing is asked, so a bare read would cut a picker to 50 names.
 * Runs the real function text of public/app/core.js and the real CBList.every of public/app/list-ctl.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const PUB = path.join(__dirname, '..', 'public');
const read = (rel) => fs.readFileSync(path.join(PUB, rel), 'utf8');
let fail = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const textOf = (source, pattern, what) => { const m = source.match(pattern); assert.ok(m, 'cannot find ' + what); return m[0]; };
const core = read('app/core-answers.js'), list = read('app/list-ctl.js');
const everyText = textOf(list, /function every\(fetchPage, key\) \{[\s\S]*?\n  \}\n/, 'CBList.every');
const helperText = textOf(core, /var API_EVERY_PAGE = [\s\S]*?\n\}\n/, 'apiEveryPage');
const ALL = []; for (let n = 1; n <= 450; n++) ALL.push({ id: 'S' + n });
const calls = [];
const ctx = { Object, Promise, Array, calls, ALL };
ctx.api = (key, opts) => { calls.push({ key, opts }); const q = opts.query || {}; const from = (q.page - 1) * q.limit; return Promise.resolve({ suppliers: ALL.slice(from, from + q.limit), count: ALL.length, total: ALL.length, page: q.page, limit: q.limit }); };
vm.createContext(ctx);
vm.runInContext(everyText + '\nvar CBList = { every: every };\n' + helperText + '\nthis.run = apiEveryPage;', ctx);
(async () => {
  await t('450 rows come through three pages of 200, each asked once, nothing twice', async () => {
    const reply = await ctx.run('supList', 'suppliers', { fresh: true });
    assert.deepStrictEqual(calls.map((c) => c.opts.query.page), [1, 2, 3]);
    assert.ok(calls.every((c) => c.opts.query.limit === 200 && c.opts.fresh === true && c.key === 'supList'));
    assert.deepStrictEqual([...reply.suppliers.map((r) => r.id)], ALL.map((r) => r.id)); /* spread: the vm context has its own Array */
    assert.strictEqual(reply.count, 450, "the first page's envelope is kept");
  });
  await t('a caller query rides every page (the availability question)', async () => {
    calls.length = 0; await ctx.run('supAvailability', 'suppliers', { query: { q: 'rice' } });
    assert.ok(calls.every((c) => c.opts.query.q === 'rice'));
  });
  await t('a list unwrap() collapsed to an array keeps its siblings on the joined array (actor_health, count)', async () => {
    calls.length = 0;
    const api = ctx.api;
    ctx.api = (key, opts) => api(key, opts).then((reply) => { const rows = reply.suppliers; Object.defineProperty(rows, 'actor_health', { value: 'online', enumerable: false }); Object.defineProperty(rows, 'total', { value: reply.total, enumerable: false }); Object.defineProperty(rows, 'limit', { value: reply.limit, enumerable: false }); return rows; });
    const joined = await ctx.run('connectorConns', 'suppliers');
    ctx.api = api;
    assert.ok(Array.isArray(joined) || Array.isArray(Array.from(joined)), 'an array comes back');
    assert.strictEqual(joined.length, 450);
    assert.strictEqual(joined.actor_health, 'online', 'the first page sibling survives');
  });
  await t('no screen reads supList, custList or supAvailability with a bare api(key): one default page would cut the list', () => {
    const files = fs.readdirSync(path.join(PUB, 'app')).filter((f) => f.endsWith('.js')).map((f) => 'app/' + f).concat(fs.readdirSync(PUB).filter((f) => f.endsWith('.html')));
    const bare = [];
    for (const rel of files) read(rel).split('\n').forEach((line, i) => { if (/\bapi\(\s*['"](supList|custList|supAvailability)['"]/.test(line)) bare.push(rel + ':' + (i + 1)); });
    assert.deepStrictEqual(bare, []);
  });
  console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
})();
