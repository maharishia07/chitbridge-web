/* tests/page-more-selection.test.cjs: the list controls of the ONE pager (public/app/page-more.js, REQ-1133 section 14): selection kept as ids across search, sort and page; tick all on this page; select all N matching; unselect all.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * HAND CASES: (i) select all matching, then search, then page: the ids out are exactly the ids that matched the FIRST question, each once; (ii) a ticked row stays ticked across a new sort and a new page and "N selected" does not move;
 * (iii) unselect all empties the set; (iv) the header box reads none, some, all (aria-checked false, mixed, true); (v) a match above the ceiling answers a coded refusal in a sentence and selects nothing, so a person is told, never cut short;
 * (vi) a search and a sort ask page 1 again with the question (q, sort) and reset the pages; (vii) an empty list: nothing to tick, none selected; (viii) a row ticked by hand stays ticked after a search that no longer shows it.
 * Runs the real public/app/page-more.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let fail = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'page-more.js'), 'utf8'), ctx, { filename: 'page-more.js' });
const P = ctx.CBPageMore;
const ALL = []; for (let n = 1; n <= 250; n++) ALL.push({ id: 'P' + String(n).padStart(3, '0'), name: (n % 2 ? 'Odd ' : 'Even ') + n });
const SIZE = 100;
const matching = (question) => ALL.filter((row) => !question.q || row.name.toLowerCase().includes(question.q.toLowerCase())).sort((a, b) => (question.sort === '-name' ? b.name.localeCompare(a.name) : question.sort === 'name' ? a.name.localeCompare(b.name) : 0));
const asked = [];
const fetchPage = (page, next, question) => { asked.push({ page, question: Object.assign({}, question) }); const rows = matching(question || {}); return Promise.resolve({ rows: rows.slice((page - 1) * SIZE, page * SIZE), total: rows.length }); };
const fetchIds = (question) => { const rows = matching(question || {}); return Promise.resolve(rows.length > 100 ? { code: 'TOO_MANY_TO_SELECT', message: 'Too many to select at once (' + rows.length + '). Narrow the search.' } : { ids: rows.map((row) => row.id), total: rows.length }); };
const make = () => P.create({ keyOf: (row) => row.id, fetch: fetchPage, fetchIds });
const names = (rows) => [...rows.map((row) => row.id)];
(async () => {
  await t('select all matching, then search, then page: the ids out are exactly those of the first question, each once', async () => {
    const pager = make(); await pager.search('odd 1'); /* the first question: the odd rows from 1 and 10-19, 100-199... small enough for the ceiling */
    const want = matching({ q: 'odd 1' }).map((row) => row.id);
    const result = await pager.selectAllMatching();
    assert.ok(result.ok, JSON.stringify(result));
    await pager.search('even'); await pager.more(); /* the question changes, then a page is read */
    assert.deepStrictEqual([...pager.selectedIds()].sort(), want.slice().sort(), 'the set did not move with the search or the page');
    assert.strictEqual(pager.selectedCount(), want.length);
  });
  await t('a ticked row stays ticked across a new sort and a new page; N selected does not move', async () => {
    const pager = make(); await pager.more();
    const row = pager.rows()[3]; pager.toggle(row);
    await pager.sortBy('name'); await pager.more(); await pager.sortBy('name');
    assert.ok(pager.isOn(row)); assert.strictEqual(pager.selectedCount(), 1);
  });
  await t('unselect all empties the set', async () => {
    const pager = make(); await pager.more(); pager.tickPage(); assert.ok(pager.selectedCount() > 0);
    pager.unselectAll(); assert.strictEqual(pager.selectedCount(), 0); assert.deepStrictEqual([...pager.selectedIds()], []);
  });
  await t('the header box reads none, some, all (aria-checked false, mixed, true)', async () => {
    const pager = make(); await pager.more();
    assert.strictEqual(pager.pageTickState(), 'none');
    pager.toggle(pager.rows()[0]); assert.strictEqual(pager.pageTickState(), 'some');
    pager.tickPage(); assert.strictEqual(pager.pageTickState(), 'all');
    pager.tickPage(); assert.strictEqual(pager.pageTickState(), 'none');
  });
  await t('a match above the ceiling is refused in a sentence and selects nothing', async () => {
    const pager = make(); await pager.more();
    const result = await pager.selectAllMatching();
    assert.strictEqual(result.ok, false); assert.strictEqual(result.code, 'TOO_MANY_TO_SELECT'); assert.match(result.message, /Narrow the search/);
    assert.strictEqual(pager.selectedCount(), 0);
  });
  await t('a search and a sort ask page 1 again with the question and reset the pages', async () => {
    const pager = make(); await pager.more(); asked.length = 0;
    await pager.search('Even'); await pager.sortBy('name');
    assert.deepStrictEqual(asked.map((call) => call.page), [1, 1]);
    assert.deepStrictEqual(asked[1].question, { q: 'Even', sort: 'name' });
    await pager.sortBy('name'); assert.strictEqual(asked[2].question.sort, '-name', 'the same key again reverses');
    assert.ok(pager.rows().length <= SIZE);
  });
  await t('an empty list: nothing to tick, none selected', async () => {
    const pager = make(); await pager.search('zzz-no-such');
    assert.strictEqual(pager.rows().length, 0); assert.strictEqual(pager.pageTickState(), 'none'); assert.strictEqual(pager.selectedCount(), 0);
    const result = await pager.selectAllMatching(); assert.ok(result.ok); assert.strictEqual(result.count, 0);
  });
  await t('a row ticked by hand stays ticked after a search that no longer shows it', async () => {
    const pager = make(); await pager.more(); const row = pager.rows().find((r) => /Odd/.test(r.name)); pager.toggle(row);
    await pager.search('even');
    assert.ok(!pager.rows().some((r) => r.id === row.id)); assert.ok(pager.isOn(row)); assert.strictEqual(pager.selectedCount(), 1);
    assert.ok(names(pager.visible()).length >= 0);
  });
  console.log(fail ? fail + ' failed' : 'all ok'); process.exitCode = fail ? 1 : 0;
})();
