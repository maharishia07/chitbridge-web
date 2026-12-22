/* tests/acc497b-drill-back-holds.test.cjs: ACC-497b — Back from a ledger returns to the report with the SAME opened lines and the same scroll place.
 * HAND: a fake report of two tables; lines opened at table 0 row 2 and table 1 row 0 (+ scroll 340); remember() on the way out, the report repainted EMPTY (all lines collapsed, scroll 0),
 * restore() on the way back clicks the same two buttons (one after the other) and scrolls to 340. Another tab's spot restores nothing; a spot is spent after one use.
 * GUARD: remove the remember call from bkOpenLedgerIn, or the restore call from bkLtBackToTab, or the module from accounts-start.js, and this fails.   CARD 14-accounting/books-reports-drill */
'use strict';
/* modules under test: public/app/cap-books-where.js · public/app/cap-books-ltree.js · public/app/accounts-start.js · public/app.html */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const WHERE_FILE = path.join(__dirname, '..', 'public', 'app', 'cap-books-where.js'), LTREE_FILE = path.join(__dirname, '..', 'public', 'app', 'cap-books-ltree.js'); /* named in full so the knowledge graph sees which tests reach them */
/* a small fake page: only what cap-books-where.js touches */
class El {
  constructor(tag, attrs) { this.tag = tag; this.attrs = Object.assign({}, attrs); this.children = []; this.parent = null; this.scrollTop = 0; this.onclick = null; this.text = ''; }
  add(child, at) { child.parent = this; if (at == null) this.children.push(child); else this.children.splice(at, 0, child); return child; }
  get parentNode() { return this.parent; } get parentElement() { return this.parent; }
  get rows() { return this.tag === 'table' ? this.children : []; } get cells() { return this.tag === 'tr' ? this.children : []; }
  get previousElementSibling() { const s = this.parent && this.parent.children; return s ? s[s.indexOf(this) - 1] || null : null; }
  get nextElementSibling() { const s = this.parent && this.parent.children; return s ? s[s.indexOf(this) + 1] || null : null; }
  hasAttribute(n) { return n in this.attrs; } getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; } setAttribute(n, v) { this.attrs[n] = v; }
  closest(sel) { let n = this; while (n) { if (sel === '.bk-dl' ? n.attrs.class === 'bk-dl' : n.tag === sel) return n; n = n.parent; } return null; }
  all() { return this.children.reduce((a, c) => a.concat([c], c.all()), []); }
  querySelectorAll(sel) {
    const test = { 'tr[data-drill]': (e) => e.tag === 'tr' && 'data-drill' in e.attrs, table: (e) => e.tag === 'table', '.bk-dl': (e) => e.attrs.class === 'bk-dl', '.bk-dl[aria-expanded="true"]': (e) => e.attrs.class === 'bk-dl' && e.attrs['aria-expanded'] === 'true', '[data-testid^="drill-"]': (e) => String(e.attrs['data-testid'] || '').startsWith('drill-') }[sel];
    assert.ok(test, 'fake page knows ' + sel);
    return this.all().filter(test);
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  click() { if (this.onclick) this.onclick(); }
}
const body = new El('div', { id: 'bk_body' }), outer = new El('main'); outer.add(body);
let wayOut = null; /* the capture-phase click listener the module adds */
const page = { body, documentElement: new El('html'), getElementById: (id) => (id === 'bk_body' ? body : null), addEventListener: (type, fn, capture) => { if (type === 'click' && capture === true) wayOut = fn; } };
let scrollY = 0;
const win = { pageYOffset: 0, scrollTo: (x, y) => { scrollY = y; win.pageYOffset = y; } };
outer.parent = page.documentElement;
function paintReport() { /* two tables of three and one row, each row one drill button in its first cell */
  body.children.length = 0; outer.scrollTop = 0; win.pageYOffset = 0; scrollY = 0;
  [3, 1].forEach((n, t) => { const table = body.add(new El('table')); for (let r = 0; r < n; r++) { const tr = table.add(new El('tr')), td = tr.add(new El('td')); const b = td.add(new El('button', { class: 'bk-dl', 'aria-expanded': 'false', 'data-testid': 'pl-open-' + t + r })); b.onclick = () => toggle(b); } });
}
const clicks = [];
function toggle(b) { const row = b.closest('tr'), next = row.nextElementSibling; if (next && 'data-drill' in next.attrs) return; b.setAttribute('aria-expanded', 'true'); clicks.push(b.attrs['data-testid']); const tr = new El('tr', { 'data-drill': 'x' }); const td = tr.add(new El('td')); td.add(new El('div', { 'data-testid': 'drill-x' })); row.parent.add(tr, row.parent.children.indexOf(row) + 1); }
const BK = { tab: 'pl' };
const ctx = { document: page, window: win, setTimeout, Date, BK };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(WHERE_FILE, 'utf8'), ctx);
const Where = ctx.CBBooksWhere;
(async () => {
  paintReport();
  const buttons = body.querySelectorAll('.bk-dl');
  buttons[2].click(); buttons[3].click(); /* table 0 row 2 and table 1 row 0 */
  win.pageYOffset = 340;
  assert.ok(wayOut, 'the module listens for a click on its own');
  const drillLine = body.add(new El('button', { class: 'bk-dl', 'data-testid': 'drill-line-6015-0' }));
  wayOut({ target: drillLine }); /* the person clicks an entry under the open line: the way out */
  assert.ok(Where._saved() && Where._saved().lines.length === 2, 'the way out remembers both opened lines');
  paintReport(); clicks.length = 0; /* Back repaints the report all collapsed */
  BK.tab = 'ledgers';
  assert.strictEqual(body.querySelectorAll('tr[data-drill]').length, 0, 'the repaint is collapsed');
  setTimeout(() => { BK.tab = 'pl'; }, 300); /* the hash moves back to the report a moment later: restore waits for it */
  assert.strictEqual(await Where.restore(), true, 'the spot restores once the report is back');
  assert.deepStrictEqual(clicks, ['pl-open-02', 'pl-open-10'], 'the same two lines are opened again, in order');
  assert.strictEqual(body.querySelectorAll('tr[data-drill]').length, 2, 'both entry rows are in place');
  assert.strictEqual(scrollY, 340, 'the scroll place is back');
  clicks.length = 0;
  assert.strictEqual(await Where.restore(), false, 'a spot is spent after one use');
  /* the wiring: the way out, the way back, the module's load */
  assert.ok(/drill-\(line\|all\)-/.test(fs.readFileSync(WHERE_FILE, 'utf8')) && /data-testid="drill-line-/.test(read('cap-books-drill.js')) && /data-testid="drill-all-/.test(read('cap-books-drill.js')), 'the listener names the two drill buttons cap-books-drill.js paints'); /* the drill body moved out of cap-books.js (ACC-497b) */
  assert.ok(/CBBooksWhere\.restore\(\)/.test(fs.readFileSync(LTREE_FILE, 'utf8')), 'bkLtBackToTab restores');
  assert.ok(/cap-books-where\.js/.test(read('accounts-start.js')), 'accounts-start.js loads the module');
  assert.ok(/'books-where', 'books-ltree'/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.html'), 'utf8')), 'app.html loads it beside the Ledgers part that calls it');
  console.log('acc497b-drill-back-holds ok');
})().catch((e) => { console.error(e); process.exit(1); });
