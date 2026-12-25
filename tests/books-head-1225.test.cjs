/* tests/books-head-1225.test.cjs - the one line at the top of a statement page (part 'head' of the books switch).
 * HAND: no bookForm, the part off or an owner's seat: nothing added. On, firm seat, a trial balance whose total reads A$60,000.00 and whose chip says it balances: "Balances, A$60,000.00 both sides".
 * The page's own box (#bk_body) is read only: its scroll pane stays its direct child.
 * CARD 14-accounting/books */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-head.js'), 'utf8');

/** the smallest page that can hold the line: every change made to a node is written down */
function page() {
  const changes = [];
  const node = (name, extra) => {
    const classes = new Set(), attrs = {}, at = Object.assign({
      name, children: [], parentNode: null, textContent: '', innerHTML: '',
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
      getAttribute: (k) => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; },
      addEventListener() {},
      querySelector: () => null,
      insertBefore(child, before) { changes.push(name + ' takes ' + child.name); const i = at.children.indexOf(before); at.children.splice(i < 0 ? at.children.length : i, 0, child); child.parentNode = at; },
      appendChild(child) { at.insertBefore(child, null); }
    }, extra || {});
    Object.defineProperty(at, 'firstChild', { get: () => at.children[0] || null });
    return at;
  };
  const chip = node('chip', { textContent: '✓ balances' }), heading = node('heading', { textContent: 'Trial balance as at 25 Dec 2026' }), total = node('total', { textContent: 'A$60,000.00' });
  heading.parentNode = node('bar', { querySelector: () => chip });
  const scroll = node('bk-scroll'), body = node('bk_body');
  body.children.push(scroll); scroll.parentNode = body;
  const screen = node('ba_screen', { textContent: 'Trial balance' });
  const band = node('ba_band');
  const reg = node('ba-reg');
  reg.setAttribute('title', 'Tax registered · ABN 53 004 085 616 · accrual basis · Tax registration, read only');
  band.querySelector = (sel) => (sel === '.ba-reg' ? reg : sel === '.bk-headline' ? band.children.find((c) => c.className === 'bk-headline') || null : null);
  const made = [];
  const document = {
    head: node('head'), body: node('body'),
    createElement: (tag) => { const at = node(tag); made.push(at); return at; },
    getElementById: (id) => ({ ba_band: band, ba_screen: screen }[id] || null),
    querySelector: (sel) => ({ '#bk_body [data-testid="tb-heading"]': heading, '#bk_body [data-testid="tb-dr"]': total }[sel] || null)
  };
  return { document, band, body, scroll, changes, made };
}
function load(win) {
  vm.runInNewContext(source, { window: win });
  return win.CBBooksHead;
}
const firm = { isFirm: () => true, current: () => ({ currency: 'AUD' }) };

/* the switch is not there at all, or off, or the seat is the owner's: the page as today */
for (const extra of [{}, { bookForm: () => false, CBBooksActing: firm }, { bookForm: () => true, CBBooksActing: { isFirm: () => false } }]) {
  const p = page(), head = load(Object.assign({ document: p.document }, extra));
  head.paint();
  assert.deepStrictEqual(p.changes, []);
  assert.strictEqual(p.band.classList.contains('bk-headed'), false);
}

/* on, a firm seat, the trial balance on screen */
const p = page(), head = load({ document: p.document, bookForm: (part) => part === 'head', CBBooksActing: firm });
head.paint();
const line = p.band.children[0];
assert.strictEqual(line.className, 'bk-headline');
assert.ok(line.innerHTML.includes('>Trial balance</b>'));
assert.ok(line.innerHTML.includes('>Balances, A$60,000.00 both sides<'), line.innerHTML);
assert.ok(line.innerHTML.includes('>as at 25 Dec 2026 · AUD<'), line.innerHTML);
assert.ok(line.innerHTML.includes('>accrual basis<'), line.innerHTML);
assert.strictEqual(p.band.classList.contains('bk-headed'), true);
assert.strictEqual(p.scroll.parentNode, p.body, 'the scroll pane stays the direct child of #bk_body');
assert.deepStrictEqual(p.body.children, [p.scroll]);
assert.ok(!p.changes.some((change) => change.startsWith('bk_body') || change.startsWith('bk-scroll')), p.changes.join(', '));
/* the page is painting (no heading for a moment), then the same page again: the line says the same words again, never an empty line */
const said = line.innerHTML, ask = p.document.querySelector;
p.document.querySelector = () => null;
head.paint();
assert.strictEqual(p.band.classList.contains('bk-headed'), false);
line.innerHTML = '';
p.document.querySelector = ask;
head.paint();
assert.strictEqual(line.innerHTML, said);
console.log('books-head-1225: ok');
