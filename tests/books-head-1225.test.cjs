/* tests/books-head-1225.test.cjs - the one line at the top of a statement page (part 'head' of the books switch).
 * HAND: no bookForm, the part off or an owner's seat: nothing added. On, firm seat, a trial balance whose total reads A$60,000.00 and whose chip says it balances: one pill "✓ A$60,000.00 both sides".
 * Unbalanced trial balance: both totals in words. Unbalanced balance sheet: "⚠ does not balance: Net assets A$5,000.00". A loss: "Loss A$8,101.36", red. Net assets that do not agree: amber.
 * One client: the band at the top names it; where it does not, the line does. A balance sheet on "Today" says the day in its picker, unless the column heads carry dates. No figure, no pill.
 * The page's own box (#bk_body) is read only: its scroll pane stays its direct child.
 * CARD 14-accounting/books */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-head.js'), 'utf8');
/* the page loads helpers.js first: the one esc, lifted from it */
const esc = vm.runInNewContext('(' + /function esc\(v\) \{[\s\S]*?\n\}/.exec(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'helpers.js'), 'utf8'))[0] + ')');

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
  reg.setAttribute('title', 'Tax registered · ABN 12 345 679 016 · accrual basis · Tax registration, read only');
  band.querySelector = (sel) => (sel === '.ba-reg' ? reg : sel === '.bk-headline' ? band.children.find((c) => c.className === 'bk-headline') || null : null);
  const made = [];
  const document = {
    head: node('head'), body: node('body'),
    createElement: (tag) => { const at = node(tag); made.push(at); return at; },
    getElementById: (id) => ({ ba_band: band, ba_screen: screen }[id] || null),
    querySelector: (sel) => ({ '#bk_body [data-testid="tb-heading"]': heading, '#bk_body [data-testid="tb-dr"]': total, '#bk_body [data-testid="tb-balanced"]': chip }[sel] || null)
  };
  return { document, band, body, scroll, changes, made };
}
function load(win) {
  vm.runInNewContext(source, { window: win, esc });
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
assert.ok(line.innerHTML.includes('class="bk-pill ok">✓ A$60,000.00 both sides<'), line.innerHTML);
assert.ok(!line.innerHTML.includes('25 Dec 2026'), 'the date box says the day, not the line');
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
/* what each page says, one case at a time: the page's own cells by test id, the line's words read back */
const cell = (textContent, extra) => Object.assign({ textContent, classList: { contains: () => false }, getAttribute: () => null, querySelector: () => null }, extra || {});
function say(cells, more) {
  const q = page(), own = q.document.querySelector;
  q.document.querySelector = (sel) => (sel in cells ? cells[sel] : /tb-heading|tb-dr/.test(sel) ? null : own(sel));
  load(Object.assign({ document: q.document, bookForm: (part) => part === 'head', CBBooksActing: firm }, more || {})).paint();
  return (q.band.children[0] || {}).innerHTML || '';
}
const at = (id) => '#bk_body [data-testid="' + id + '"]';
const tbCells = (chipText) => ({
  [at('tb-heading')]: cell('Trial balance as at 25 Dec 2026'), [at('tb-balanced')]: cell(chipText),
  [at('tb-dr')]: cell('A$990.00'), [at('tb-cr')]: cell('A$900.00')
});
let html = say(tbCells('⚠ does not balance'));
assert.ok(html.includes('class="bk-pill bad">⚠ does not balance: A$990.00 Dr, A$900.00 Cr<'), html);
html = say({ [at('pl-bar')]: cell(''), [at('pl-profit')]: cell('', { querySelector: (sel) => (sel === 'td' ? cell('Loss') : cell('A$8,101.36')) }), [at('pl-range')]: cell('1 Dec 2026 – 25 Dec 2026') });
assert.ok(html.includes('class="bk-pill bad">Loss A$8,101.36<'), html);

const sheet = (chipText, style, more) => Object.assign({
  [at('bs-table')]: cell('', { querySelector: () => cell('This date') }),
  [at('bs-balanced')]: cell(chipText, { getAttribute: () => style }),
  [at('bs-net')]: cell('', { querySelector: () => cell('Net assets A$5,000.00') })
}, more || {});
html = say(sheet('⚠ does not balance', 'color:var(--warn-2)'));
assert.ok(html.includes('class="bk-pill bad">⚠ does not balance: Net assets A$5,000.00<'), html);
html = say(sheet('✓ balances', 'color:var(--warn-2)'));
assert.ok(html.includes('class="bk-pill warn">Net assets A$5,000.00<'), html);
const option = cell('Today');
say(sheet('✓ balances', 'color:var(--ok-2)', { '[data-testid="bs_pick"]': { options: [option], selectedIndex: 0 }, [at('bs-range')]: cell('as at 25 Dec 2026') }));
assert.strictEqual(option.textContent, 'Today, 25 Dec 2026');
const dated = cell('Today');
say(sheet('✓ balances', 'color:var(--ok-2)', {
  '[data-testid="bs_pick"]': { options: [dated], selectedIndex: 0 }, [at('bs-range')]: cell('as at 25 Dec 2026'),
  [at('bs-table')]: cell('', { querySelector: () => cell('25 Dec 2026') })
}));
assert.strictEqual(dated.textContent, 'Today', 'the column head says the day already');

html = say(tbCells('✓ balances'));
assert.ok(html.includes('data-testid="bk-head-client">'), 'no badge at the top: the line names the client');
html = say(Object.assign(tbCells('✓ balances'), { '[data-testid="shell-working"]': cell('Wattle Grove Bakery', { offsetParent: {} }) }));
assert.ok(!html.includes('bk-head-client'), 'the band at the top names the client');
assert.ok(html.includes('role="heading" aria-level="2"'));
html = say({ [at('tb-heading')]: cell('Trial balance'), [at('tb-balanced')]: cell('✓ balances') });
assert.ok(!html.includes('bk-pill'), 'no figure, no pill: ' + html);
/* ACC-561: start() listens for the window crossing 701 px, and the narrow window gives the page back its own head */
const small = page(), heard = [];
let wide = true;
const smallWin = {
  document: small.document, bookForm: (part) => part === 'head', CBBooksActing: firm,
  matchMedia: () => ({ get matches() { return wide; }, addEventListener: (type, run) => heard.push([type, run]) }),
  MutationObserver: function () { this.observe = () => {}; }
};
load(smallWin);
assert.deepStrictEqual(heard.map((entry) => entry[0]), ['change']);
heard[0][1]();
assert.strictEqual(small.band.classList.contains('bk-headed'), true);
wide = false;
heard[0][1]();
assert.strictEqual(small.band.classList.contains('bk-headed'), false);
console.log('books-head-1225: ok');
