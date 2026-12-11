/* tests/net105-108-firm-doors.test.cjs - NET-105 (Give access "Who": handle + search) and NET-108 (firm door to How we are doing), 11 Dec 2026.
 * HAND: firms [Acme Accounting ACME.AU, Acme Accounting ACME.NZ, Zed Books (no handle)]:
 *   label = "Acme Accounting · ACME.AU" (a firm with no handle is its name alone); search "nz" -> only the NZ firm; "acme" -> both; "ZED" -> Zed Books; "qqq" -> none.
 * GUARD (each fails when its source line is undone):
 *   - the search rule is CBList.textHas, the one rule list-ctl.js matched() asks too (no second rule in the member file);
 *   - the Who options are built by whoOptions() from the label, the confirm names the picked option (name + handle);
 *   - the network page hands the handle (brand_bridge_id) and the server parents hand bridge_id;
 *   - How we are doing is a door beside the others (button, phone line, wire) opened by openDoor, the seat rule lets both roles open 'overview',
 *     and the firm view reads NO overview figures itself (the owner's screen shows them: one calculation).
 * CARD 04-network/ACC-176-AUDITOR-GRANT */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const listCtl = read('list-ctl.js'), member = read('books-grant-member.js'), view = read('books-grant-view.js'), acting = read('books-acting.js'), netApp = read('network-app.js');

/* the one rule, taken out of the file that owns it and run */
const rule = (listCtl.match(/function textHas\(text, q\) \{[^]*?\n  \}/) || [])[0];
ok('list-ctl.js owns textHas and matched() asks it', () => {
  assert.ok(rule, 'textHas missing');
  assert.ok(/if \(!textHas\(text, q\)\) return false;/.test(listCtl) && /root\.CBList = \{ textHas: textHas/.test(listCtl));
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
ok('the member file draws the label and the search with the one rule', () => {
  assert.ok(/function firmLabel\(item\) \{\s*return item\.handle \? item\.name \+ ' · ' \+ item\.handle : item\.name;/.test(member), 'label = name · handle');
  assert.ok(/root\.CBList\.textHas\(firmLabel\(item\), typed\)/.test(member), 'search asks CBList.textHas');
  assert.ok(!/toLowerCase\(\)\.indexOf/.test(member), 'a second search rule in the member file');
  assert.ok(/id="bg_who_q"[^>]*data-testid="bg-who-search"/.test(member) && /whoOptions\(parents, '', ''\)/.test(member) && /\$\('bg_who_q'\)\.oninput/.test(member));
  assert.ok(/handle: p\.bridge_id \|\| ''/.test(member), 'the server parents hand their bridge id');
  assert.ok(/!body\.grantee\) return sayInSheet/.test(member), 'no firm shown means no send');
});
ok('the network page hands the firm handle (brand_bridge_id)', () => assert.ok(/handle: item\.brand_bridge_id \|\| ''/.test(netApp)));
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
