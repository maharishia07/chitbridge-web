/* tests/net105-108-firm-doors.test.cjs - NET-105 (Give access "Who": handle + search) and NET-108 (firm door to How we are doing), 11 Dec 2026.
 * HAND: firms [Acme Accounting ACME.AU, Acme Accounting ACME.NZ, Zed Books (no handle)]:
 *   label = "Acme Accounting · ACME.AU" (a firm with no handle is its name alone); search "nz" -> only the NZ firm; "acme" -> both; "ZED" -> Zed Books; "qqq" -> none.
 * GUARD (each fails when its source line is undone):
 *   - the search rule is CBList.textHas, the one rule list-ctl.js matched() asks too (no second rule in the member file);
 *   - the Who options are built by whoOptions() from the label, the confirm names the picked option (name + handle);
 *   - the server parents hand bridge_id (api parents[].bridge_id, FIELDS.md) and it is merged onto the network parent of the same id;
 *   - How we are doing is a door beside the others (button, phone line, wire) opened by openDoor, the seat rule lets both roles open 'overview',
 *     and the firm view reads NO overview figures itself (the owner's screen shows them: one calculation).
 * CARD 04-network/ACC-176-AUDITOR-GRANT */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const listCtl = read('list-ctl.js'), member = read('books-grant-member.js'), who = read('books-grant-who.js'), view = read('books-grant-view.js'), acting = read('books-acting.js');

/* the one rule, taken out of the file that owns it and run */
const rule = (listCtl.match(/function textHas\(text, q\) \{[^]*?\n  \}/) || [])[0];
ok('list-ctl.js owns textHas and matched() asks it', () => {
  assert.ok(rule, 'textHas missing');
  assert.ok(/q && !textHas\(searchText\(I, row\), q\)/.test(listCtl) && /root\.CBList = \{[^}]*\btextHas: textHas\b/.test(listCtl));
});
const ctx = {}; vm.createContext(ctx); vm.runInContext(rule + ';globalThis.has = textHas;', ctx);
const firms = [{ name: 'Acme Accounting', handle: 'ACME.AU' }, { name: 'Acme Accounting', handle: 'ACME.NZ' }, { name: 'Zed Books', handle: '' }];
const label = (f) => (f.handle ? f.name + ' · ' + f.handle : f.name);
const find = (q) => firms.filter((f) => ctx.has(label(f), q)).map(label);
ok('search finds firms by name or handle, alike names told apart', () => {
  assert.deepStrictEqual(find('nz'), ['Acme Accounting · ACME.NZ']);
  assert.deepStrictEqual(find('acme'), ['Acme Accounting · ACME.AU', 'Acme Accounting · ACME.NZ']);
  assert.deepStrictEqual(find('ZED'), ['Zed Books']);
  assert.deepStrictEqual(find('qqq'), []);
  assert.strictEqual(find('').length, 3);
});
/* the Who module run for real, with the list's own rule behind CBList.textHas */
const wctx = { tx: (s) => s, esc: (s) => String(s), CBList: { textHas: ctx.has } }; wctx.window = wctx; vm.createContext(wctx); vm.runInContext(who, wctx);
const W = wctx.CBBooksGrantWho;
ok('Who module: merge keeps one row per firm with the handle from either list; options label and filter', () => {
  const merged = W.merge([{ id: 'a', name: 'Acme Accounting', handle: '' }, { id: 'z', name: 'Zed Books', handle: '' }], [{ entity_id: 'a', name: 'Acme Accounting', bridge_id: 'ACME.AU' }, { entity_id: 'b', name: 'Acme Accounting', bridge_id: 'ACME.NZ' }]);
  assert.deepStrictEqual(merged.map((f) => W.label(f)), ['Acme Accounting · ACME.AU', 'Zed Books', 'Acme Accounting · ACME.NZ']);
  assert.strictEqual(W.merge(null, null).length, 0);
  assert.ok(/>Acme Accounting · ACME\.NZ<\/option>/.test(W.options(merged, 'nz', '')) && !/ACME\.AU/.test(W.options(merged, 'nz', '')));
  assert.ok(/value="b" selected/.test(W.options(merged, 'acme', 'b')), 'the pick stays while it matches');
  assert.strictEqual(W.options(merged, 'qqq', ''), '');
});
ok('the Who module owns no search rule of its own; the member file uses it', () => {
  assert.ok(/root\.CBList\.textHas\(label\(firm\), typed\)/.test(who) && !/toLowerCase\(\)\.indexOf/.test(who + member));
  assert.ok(/id="bg_who_q"[^>]*data-testid="bg-who-search"/.test(who) && /typed\.oninput/.test(who));
  assert.ok(/CBBooksGrantWho\.merge\(panel\.o\.parents\(\), panel\.parents\)/.test(member) && /CBBooksGrantWho\.options\(parents, '', picked\)/.test(member) && /CBBooksGrantWho\.wire\(parents, readConsent\)/.test(member));
  assert.ok(/!body\.grantee\) return sayInSheet/.test(member), 'no firm shown means no send');
  ['accounts.html', 'network.html'].forEach((h) => assert.ok(/books-grant-who\.js[^]*books-grant-member\.js/.test(pageText(h)), h + ' loads who.js before member.js'));
});
ok('How we are doing door beside the others (button, phone line, wire), both roles may open it', () => {
  assert.ok(/door: 'overview', id: 'bv_overview', testid: 'bv-overview-open', label: 'How we are doing'/.test(view));
  assert.ok(/value: '_overview'/.test(view) && /_overview: function \(\) \{ return openDoor\('overview'\)/.test(view));
  assert.ok(/bv_overview: function \(\) \{ openDoor\('overview'\)/.test(view), 'the button is wired when drawn');
  const auditor = (acting.match(/AUDITOR_TABS = \[([^\]]*)\]/) || [])[1], owner = (acting.match(/var TABS = \[([^\]]*)\]/) || [])[1];
  assert.ok(/'overview'/.test(auditor) && /'overview'/.test(owner), 'the one seat rule opens overview for both seats');
  assert.ok(/var TABS = \['daybook'/.test(acting), 'the adviser still lands on the Day book (TABS[0])');
});
ok('the firm view reads no overview figures of its own (one calculation)', () => {
  assert.ok(!/books\/overview|booksOverview|ovLoad/.test(view + read('books-grant-list.js') + read('books-grant-reports.js')));
});
console.log(n + ' passed');
