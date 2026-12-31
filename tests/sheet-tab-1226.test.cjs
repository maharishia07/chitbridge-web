'use strict';
/* the arrow's own tab (public/app/sheet-tab.js): only the content, Print and File, and the popup stays where there is nothing to put on a page (the owner, 26 Dec) */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'sheet-tab.js'), 'utf8');

const written = [], owners = [], marks = [], pressed = {};
const tab = { document: { write: (html) => written.push(html), close() {}, getElementById: (id) => (pressed[id] = pressed[id] || {}) }, print() { this.printed = true; } };
let made = null;
const page = {
  esc: (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  shopDay: (iso, form) => 'day:' + form,
  open: () => tab,
  CBBooksSheet: { sheet: () => made, whose: () => ({ name: 'Corner Store' }), read() {} },
  CBFocusPop: { takeOver: (selector, name, run) => owners.push({ selector, run }), mark: (selector) => marks.push(selector) }
};
page.window = page;
vm.createContext(page);
vm.runInContext(src, page);
const { CBSheetTab } = page;

CBSheetTab.books();
assert.strictEqual(owners[0].selector, '#bk_body');
assert.strictEqual(owners[0].run(), false, 'no statement on screen: the popup, as before');
made = { title: 'Trial balance <Corner Store>', html: '<table><tbody><tr><td>Cash</td></tr></tbody></table>' };
assert.strictEqual(owners[0].run(), true);
assert(written[0].includes('<title>Trial balance &lt;Corner Store></title>'), 'the name is written as text');
assert(written[0].includes(made.html) && written[0].includes('Prepared on day:full'));
assert(!/<nav|<select|<input|<script/.test(written[0]), 'nothing of the app comes along');
pressed.st_print.onclick();
assert(tab.printed);

const hosts = [1, 2].map((n) => ({ attrs: {}, setAttribute(key, value) { this.attrs[key] = value; }, n }));
hosts.forEach((host) => CBSheetTab.offer(host, 'Chart ' + host.n, () => ({ title: 'Chart ' + host.n, html: '<figure></figure>' })));
assert.strictEqual(owners.filter((owner) => owner.selector === '[data-cb-sheet]').length, 1, 'one owner for every chart');
assert.strictEqual(hosts[1].attrs['data-focus'], 'Chart 2');
assert.strictEqual(owners[1].run(null, hosts[1]), true);
assert(written[1].includes('<title>Chart 2</title>'), 'the arrow of one chart opens that chart');
assert.strictEqual(CBSheetTab.open(() => null), false);
assert.strictEqual(CBSheetTab.chartPage({ name: 'Sales', months: 'Jul – Dec' }, '<figure></figure>').title, 'Sales Corner Store');
const noted = CBSheetTab.chartPage({ name: 'Bank', notes: ['Not signed off: Jul to Nov', 'December so far'] }, '<figure></figure>');
assert.ok(/<p>Not signed off: Jul to Nov<\/p><p>December so far<\/p><figure>/.test(noted.html), 'the months state stands in words over the drawing');
assert.ok(/id="st_picture"/.test(CBSheetTab.page(noted)), 'a drawn chart can be taken out as a picture');
assert.ok(!/id="st_picture"/.test(CBSheetTab.page({ title: 't', html: '<table></table>' })), 'a table has no picture: its file is the page');
/* a printed sheet says who prepared it: the signed-in person's name, the one the header shows (SESSION.name, a lexical global of the page) */
vm.runInContext("const SESSION = { name: 'Asha Rao', entity: 'Corner Store' };", page);
assert.ok(CBSheetTab.page(noted).includes('data-testid="sheet-tab-prepared">Prepared on day:full · Asha Rao</p>'), CBSheetTab.page(noted));
console.log('sheet-tab-1226: ok');
