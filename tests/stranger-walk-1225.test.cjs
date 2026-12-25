'use strict';
/* Stranger walk of 25 Dec 2026: the firm Home says the number of clients once, and a client's tax number on the acting band is grouped once the country pack has arrived. */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pub = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');

/* 1. the picture's caption never repeats the title's number */
function practice(clients) {
  const kit = { practiceState: { data: { clients: new Array(clients).fill({}), total: clients }, band: null }, translate: (word) => word, escapeHtml: String };
  const root = { CBPracticeKit: kit, CBPractice: {}, CBDraw: { statusBar: () => '<svg></svg>', paletteNow: () => undefined }, document: { getElementById: () => null, documentElement: {} }, innerWidth: 1366 };
  root.window = root;
  vm.runInNewContext(pub('app/books-practice-band.js'), root, {});
  kit.clientCount = (data) => Math.max(data.total || 0, data.clients.length);
  return kit;
}
const caption = (html) => (/practice-pic-count">([^<]*)</.exec(html) || [])[1];
const stage = (tiles) => ({ key: 'pipeline', tiles });
assert.strictEqual(practice(4).pictureHTML(stage([{ key: 'books_in', n: 4 }])), '', 'one stage, every client: the title said it, nothing more is drawn');
assert.strictEqual(caption(practice(4).pictureHTML(stage([{ key: 'books_in', n: 3 }, { key: 'complete', n: 1 }]))), '', 'the bar stays, the repeated number does not');
assert.strictEqual(caption(practice(4).pictureHTML(stage([{ key: 'books_in', n: 3 }]))), '3 of 4 clients', 'a different number still stands');
console.log('  ok   the firm Home says the number of clients once');

/* 2. the band's tax number: grouped on a second paint when the pack was late, and never on another client's band */
const tick = () => new Promise((resolve) => setImmediate(resolve));
function band() {
  let packArrived = null;
  const chip = { isConnected: true, textContent: '', className: '', setAttribute() {} };
  const line = { scrollWidth: 0, clientWidth: 0, querySelector: (selector) => (selector.indexOf('ba-registration') >= 0 ? chip : null), insertBefore() {} };
  const root = {
    CBBooksActing: { isFirm: () => true, onClear: (run) => { root.clear = run; } },
    CBLate: { ready: (group) => { assert.strictEqual(group, 'tax'); return new Promise((resolve) => { packArrived = resolve; }); } },
    document: { createElement: () => ({}), head: { appendChild() {} } },
    taxIdWord: () => 'ABN',
    api: () => Promise.resolve({ country: { code: 'AU' }, tax: { registered: true, number: '53004931591' } }),
  };
  root.window = root;
  root.taxNumberShown = require('./support-tax-number.cjs')((country) => root.shopReg && root.shopReg(country));
  vm.runInNewContext(pub('app/tax-registration.js'), root, {});
  const paint = () => root.CBTaxReg.paintBand({ querySelector: () => line });
  const pack = () => { root.shopReg = () => ({ abn: { check: (number) => ({ ok: true, formatted: number.replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4') }) } }); };
  return { paint, pack, chip, root, arrive: () => packArrived() };
}
(async () => {
  const one = band();
  one.paint();
  await tick();
  assert.ok(/ABN 53004931591/.test(one.chip.textContent), 'first paint, no pack yet: the number as sent · ' + one.chip.textContent);
  one.pack();
  one.arrive();
  await tick();
  assert.ok(/ABN 53 004 931 591/.test(one.chip.textContent), 'the pack arrived: grouped · ' + one.chip.textContent);
  console.log('  ok   a late country pack groups the number');

  const two = band();
  two.paint();
  await tick();
  two.root.clear(); /* another client is entered */
  two.chip.textContent = '';
  two.pack();
  two.arrive();
  await tick();
  assert.strictEqual(two.chip.textContent, '', 'another client in between: nothing of the first is written');
  console.log('  ok   the first client number never lands after another client is entered');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
