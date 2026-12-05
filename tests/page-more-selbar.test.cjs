/* tests/page-more-selbar.test.cjs: the selection bar of the shared pager (public/app/page-more-ui.js selectionHtml + bind, REQ-1133 section 14) draws the tick box, "N selected", select all N matching and unselect all, and its presses reach the pager.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * HAND CASES: (i) none ticked: the box is aria-checked false, "0 selected", select all N matching is offered with the server's N, no unselect button; (ii) one row ticked: the box reads mixed, "1 selected", unselect all appears; (iii) the page ticked: true;
 * (iv) a press of select all matching over the ceiling shows the refusal sentence as the note and selects nothing; under it selects the ids; (v) unselect all empties the set; (vi) the note is escaped (a sentence with markup draws as text); (vii) every control carries its register code
 * (CMP045-I03 the box, CMP037-B04 the two list commands). Runs the real page-more.js and page-more-ui.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let fail = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const ctx = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') }; ctx.window = ctx; vm.createContext(ctx);
for (const file of ['page-more.js', 'page-more-ui.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), ctx, { filename: file });
const ALL = Array.from({ length: 30 }, (_, at) => ({ id: 'R' + (at + 1) }));
const make = (idsReply) => ctx.CBPageMore.create({ keyOf: (r) => r.id, fetch: () => Promise.resolve({ rows: ALL, total: 30 }), fetchIds: () => Promise.resolve(idsReply), first: { rows: ALL, total: 30 } });
const press = (host, pager, action) => new Promise((resolve) => {
  let listener = null; const fake = { addEventListener: (type, fn) => { if (type === 'click') listener = fn; } };
  ctx.CBPageUI.bind(fake, { mode: () => 'scroll' }, (info) => resolve(info), pager);
  listener({ target: { closest: () => ({ getAttribute: () => action }) } });
});
(async () => {
  await t('none ticked: false, 0 selected, select all 30 matching offered, no unselect button', () => {
    const html = ctx.CBPageUI.selectionHtml(make({ ids: [] }));
    assert.match(html, /aria-checked="false"/); assert.match(html, />0 selected</); assert.match(html, /Select all 30 matching/); assert.doesNotMatch(html, /Unselect all/);
  });
  await t('one row ticked: mixed, 1 selected, unselect all appears; the page ticked: true', () => {
    const pager = make({ ids: [] }); pager.toggle(ALL[0]);
    let html = ctx.CBPageUI.selectionHtml(pager); assert.match(html, /aria-checked="mixed"/); assert.match(html, />1 selected</); assert.match(html, /Unselect all/);
    pager.tickPage(); html = ctx.CBPageUI.selectionHtml(pager); assert.match(html, /aria-checked="true"/); assert.match(html, />30 selected</);
  });
  await t('select all matching over the ceiling shows the refusal sentence and selects nothing; under it selects the ids', async () => {
    const refused = make({ code: 'TOO_MANY_TO_SELECT', message: 'Too many to select at once (6000). Narrow the search.' });
    const info = await press(null, refused, 'selectall');
    assert.match(ctx.CBPageUI.selectionHtml(refused, info.note), /Too many to select at once \(6000\)\. Narrow the search\./); assert.strictEqual(refused.selectedCount(), 0);
    const fine = make({ ids: ['A', 'B', 'C'], total: 3 }); await press(null, fine, 'selectall'); assert.strictEqual(fine.selectedCount(), 3);
  });
  await t('unselect all empties the set', async () => {
    const pager = make({ ids: ['A', 'B'] }); await press(null, pager, 'selectall'); assert.strictEqual(pager.selectedCount(), 2);
    await press(null, pager, 'unselect'); assert.strictEqual(pager.selectedCount(), 0);
  });
  await t('the note is escaped and every control carries its register code', () => {
    const html = ctx.CBPageUI.selectionHtml(make({ ids: [] }), '<b>x</b>');
    assert.doesNotMatch(html, /<b>x<\/b>/); assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
    assert.match(html, /data-cbsid="CMP045-I03"/); assert.match(html, /data-cbsid="CMP037-B04"/);
  });
  console.log(fail ? fail + ' failed' : 'all ok'); process.exitCode = fail ? 1 : 0;
})();
