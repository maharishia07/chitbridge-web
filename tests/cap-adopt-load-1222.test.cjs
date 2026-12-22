/* cap-adopt-load-1222.test.cjs — T1: "New on this delivery" (cap-adopt.js), LOADED and CALLED (22 Dec 2026, cov-06-1222)
 * OWNS      public/app/cap-adopt.js: open and read a delivery, the sheet (header, one row per line: offer, already stocked, not for sale, refused by trade), the
 *           editable name / SKU / price, what is ready, the button's count and the accept call; run in a vm under its REAL absolute file name (the run recorder
 *           credits a vm-loaded script only under an absolute path), the page's modal, api and toast stubbed; every answer worked by hand.
 * CALLED BY the web CI run (node tests/cap-adopt-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network. Not done here (inline in a .html): nothing.
 * CARD      06-catalogue-pim/adopt
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const escJs = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const txf = (s, o) => Object.keys(o || {}).reduce((t, k) => t.split('{' + k + '}').join(o[k]), s);
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 700));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '»');

const ROWS = [
  { line: 1, may: 'offer', particulars: 'Rice 5kg', seed: { name: 'Rice', cost: 250, suggested_sku: "RC'5", batch_tracked: true }, missing: ['hsn', 'batch'] },
  { line: 2, may: 'already', particulars: 'Oil' },
  { line: 3, may: 'not_for_sale', particulars: 'Fee', why: 'a service' },
  { line: 4, may: 'refuse', refused: 'vertical', particulars: 'Tablets', why: 'You do not stock medicines', override_says: 'Yes, we sell medicines too', seed: { name: 'Tablet' } },
  { line: 5, may: 'offer', particulars: 'Tea', seed: {}, ask_purpose: true },
  { line: 6, may: 'weird', particulars: 'Mystery', why: 'because' },
];
const DATA = { from: { name: 'Acme & Co', vertical: 'pharma', supply_kind: 'own_use' }, says: 'Four items are new.', rows: ROWS };

/** the page: the modal, api, toast and the accept button recorded */
function page(replies, extra) {
  const log = { modal: [], api: [], toast: [], closed: 0, catalogue: 0 };
  const button = { disabled: false, textContent: '' };
  const box = Object.assign({
    console, esc, escJs, tx: (s) => s, txf,
    modal: (html, wide, opts) => { log.modal.push([html, wide, opts]); },
    closeModal: () => { log.closed++; },
    toast: (m) => log.toast.push(m),
    money: (v) => 'M' + v,
    document: { querySelector: (sel) => (sel === '[data-testid="adopt-accept"]' ? button : null) },
    api: async (key, o) => { log.api.push([key, o]); const r = (replies || {})[key]; if (typeof r === 'function') return r(o); if (r && r.__throw) throw r.__throw; return r; },
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, 'cap-adopt.js');
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log, button, last: () => log.modal[log.modal.length - 1][0] };
}
const opened = async (extra) => { const p = page({ adoptRead: DATA }, extra); await p.box.adoptOpen('c1'); return p; };

(async () => {
  await say('adoptOpen: shows "Reading the delivery…" at once, reads this chit\'s delivery, then paints the sheet; a failed read says so with the reason and a Close', async () => {
    const p = page({ adoptRead: DATA });
    const reading = p.box.adoptOpen('c1');
    has(p.log.modal[0][0], 'Reading the delivery…');
    same(p.log.modal[0][2], { pop: 'POP012' });
    await reading;
    same(p.log.api[0], ['adoptRead', { params: { id: 'c1' } }]);
    has(p.last(), 'New on this delivery');
    const bad = page({ adoptRead: { __throw: new Error('no <access>') } });
    await bad.box.adoptOpen('c2');
    has(bad.last(), 'Could not read the delivery');
    has(bad.last(), 'no &lt;access&gt;');
    has(bad.last(), 'onclick="closeModal()">Close</button>');
    same(bad.log.modal[1][2], { pop: 'POP012' });
  });

  await say('the sheet head: who it came from, their trade in plain words, "supplies you use", what the server says; nothing ready says so on a greyed button', async () => {
    const p = await opened();
    const html = p.last();
    has(html, 'Acme &amp; Co · medicines · supplies you use</div>');
    has(html, 'Four items are new.</div>');
    has(html, 'data-testid="adopt-accept" disabled onclick="adoptAccept()">Nothing ready yet</button>');
    has(html, 'onclick="closeModal()">Not now</button>');
    assert.strictEqual(p.box.adoptTradeWord('food'), 'food and groceries');
    assert.strictEqual(p.box.adoptTradeWord('serialised'), 'electronics');
    assert.strictEqual(p.box.adoptTradeWord('lot'), 'textiles');
    assert.strictEqual(p.box.adoptTradeWord('chemical'), 'chemicals');
    assert.strictEqual(p.box.adoptTradeWord('metals'), 'metals');
    const bare = page({ adoptRead: { rows: [] } });
    await bare.box.adoptOpen('c3');
    has(bare.last(), 'a supplier</div>');
    lacks(bare.last(), ' · ');
  });

  await say('the rows: an offer shows its cost, what the delivery did not carry and its Suggested SKU; already stocked and not for sale are one grey line; a trade refusal asks for the override', async () => {
    const p = await opened();
    const html = p.last();
    has(html, 'data-testid="adopt-offer"');
    has(html, '>cost M250</div>');
    has(html, 'This delivery did not carry: hsn, batch — worth asking the supplier.');
    has(html, 'Stock will be kept per batch.');
    has(html, 'data-testid="adopt-usesku" onclick="adoptUseSku(1,\'RC\\\'5\')">RC\'5</b>');
    has(html, 'value="Rice" oninput="adoptSet(1,\'name\',this.value)"');
    has(html, '<b style="color:var(--ink)">Oil</b> — you already stock this</div>');
    has(html, '<b style="color:var(--ink)">Fee</b> — a service</div>');
    has(html, '<b style="color:var(--ink)">Mystery</b> — because</div>');
    has(html, 'Nobody has said whether this supplier sells you goods or things the shop uses.');
    has(html, 'data-testid="adopt-refused"');
    has(html, 'You do not stock medicines</div>');
    has(html, 'onchange="adoptSet(4,\'override\',this.checked)"><b>Yes, we sell medicines too</b>');
    assert.strictEqual(html.split('data-testid="adopt-offer"').length - 1, 2);
    assert.strictEqual(p.box.adoptRow({ line: 9, may: 'offer', particulars: 'X', seed: { cost: null } }, 0).includes('cost —'), true);
    has(p.box.adoptRow({ line: 8, may: 'refuse', refused: 'vertical', particulars: 'Y', why: 'w' }, 0), '<b>Yes, I stock these too</b>');
    has(p.box.adoptRow({ line: 7, may: 'refuse', refused: 'other', particulars: 'Z', why: 'nope' }, 0), '<b style="color:var(--ink)">Z</b> — nope</div>');
  });

  await say('adoptReady: an offer is ready with a name and a SKU; a trade refusal also needs the override ticked; nothing else is ever ready', async () => {
    const p = await opened();
    const b = p.box;
    assert.strictEqual(b.adoptReady(ROWS[0]), false, 'no SKU yet');
    b.adoptSet(1, 'sku', '  RC-5 ');
    assert.strictEqual(b.adoptReady(ROWS[0]), true);
    b.adoptSet(1, 'name', '   ');
    assert.strictEqual(b.adoptReady(ROWS[0]), false, 'a blank name of their own beats the supplier\'s');
    b.adoptSet(1, 'name', 'Basmati');
    assert.strictEqual(b.adoptReady(ROWS[0]), true);
    assert.strictEqual(b.adoptReady(ROWS[4]), false, 'no name from the supplier and none typed');
    b.adoptSet(5, 'name', 'Tea');
    b.adoptSet(5, 'sku', 'T-1');
    assert.strictEqual(b.adoptReady(ROWS[4]), true);
    b.adoptSet(4, 'sku', 'TB-1');
    assert.strictEqual(b.adoptReady(ROWS[3]), false, 'override not ticked');
    b.adoptSet(4, 'override', true);
    assert.strictEqual(b.adoptReady(ROWS[3]), true);
    assert.strictEqual(b.adoptReady(ROWS[1]), false);
    assert.strictEqual(b.adoptReady(ROWS[2]), false);
    assert.strictEqual(b.adoptReady(ROWS[5]), false);
    assert.strictEqual(b.adoptReady({ line: 7, may: 'refuse', refused: 'other' }), false);
    assert.strictEqual(b.adoptReadyCount(), 3);
  });

  await say('typing repaints only the button (no redraw under the cursor): its count and disabled state follow what is ready; picking the suggested SKU redraws the sheet', async () => {
    const p = await opened();
    const b = p.box;
    const drawn = p.log.modal.length;
    b.adoptSet(1, 'sku', 'RC-5');
    assert.strictEqual(p.button.disabled, false);
    assert.strictEqual(p.button.textContent, 'Add 1 to my catalogue');
    assert.strictEqual(p.log.modal.length, drawn, 'no repaint of the sheet');
    b.adoptSet(5, 'name', 'Tea'); b.adoptSet(5, 'sku', 'T-1');
    assert.strictEqual(p.button.textContent, 'Add 2 to my catalogue');
    b.adoptSet(1, 'sku', '');
    b.adoptSet(5, 'sku', '');
    assert.strictEqual(p.button.disabled, true);
    assert.strictEqual(p.button.textContent, 'Nothing ready yet');
    b.adoptUseSku(1, 'RC-9');
    assert.strictEqual(p.log.modal.length, drawn + 1);
    has(p.last(), 'value="RC-9" oninput="adoptSet(1,\'sku\',this.value)"');
    has(p.last(), 'Add 1 to my catalogue</button>');
    lacks(p.last(), 'data-testid="adopt-accept" disabled');
    const gone = page({});
    gone.box.document.querySelector = () => null;
    gone.box.adoptRepaintButton();
  });

  await say('adoptAccept: sends only the ready rows with their trimmed name and SKU, the price as a number or none, and whether the override was ticked; then closes, says what the server says and reloads an open catalogue', async () => {
    const p = page({ adoptRead: DATA, adoptAccept: { says: 'Added 3 items.' } }, { UI: { nav: 'catalogue' }, loadCatalogue: () => {} });
    p.box.loadCatalogue = () => { p.log.catalogue++; };
    await p.box.adoptOpen('c7');
    const b = p.box;
    await b.adoptAccept();
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'adoptAccept').length, 0, 'nothing ready: no call');
    b.adoptSet(1, 'sku', ' RC-5 '); b.adoptSet(1, 'price', '12.5');
    b.adoptSet(5, 'name', ' Tea '); b.adoptSet(5, 'sku', 'T-1'); b.adoptSet(5, 'price', '');
    b.adoptSet(4, 'sku', 'TB-1'); b.adoptSet(4, 'override', true);
    await b.adoptAccept();
    const call = p.log.api.filter((a) => a[0] === 'adoptAccept')[0];
    same(call, ['adoptAccept', { params: { id: 'c7' }, body: { accept: [
      { line: 1, name: 'Rice', sku: 'RC-5', price: 12.5, override: false },
      { line: 4, name: 'Tablet', sku: 'TB-1', price: null, override: true },
      { line: 5, name: 'Tea', sku: 'T-1', price: null, override: false },
    ] } }]);
    assert.strictEqual(p.log.closed, 1);
    same(p.log.toast, ['Added 3 items.']);
    assert.strictEqual(p.log.catalogue, 1);
  });

  await say('adoptAccept: with no sentence from the server it says "Added"; a failure says why and leaves the sheet open; another screen is not reloaded', async () => {
    const plain = page({ adoptRead: DATA, adoptAccept: {} }, { UI: { nav: 'home' }, loadCatalogue: () => { throw new Error('must not run'); } });
    await plain.box.adoptOpen('c8');
    plain.box.adoptSet(5, 'name', 'Tea'); plain.box.adoptSet(5, 'sku', 'T-1');
    await plain.box.adoptAccept();
    same(plain.log.toast, ['Added']);
    const fail = page({ adoptRead: DATA, adoptAccept: { __throw: new Error('Already added') } });
    await fail.box.adoptOpen('c9');
    fail.box.adoptSet(5, 'name', 'Tea'); fail.box.adoptSet(5, 'sku', 'T-1');
    await fail.box.adoptAccept();
    same(fail.log.toast, ['Already added']);
    assert.strictEqual(fail.log.closed, 0);
    const mute = page({ adoptRead: DATA, adoptAccept: { __throw: {} } });
    await mute.box.adoptOpen('c9');
    mute.box.adoptSet(5, 'name', 'Tea'); mute.box.adoptSet(5, 'sku', 'T-1');
    await mute.box.adoptAccept();
    same(mute.log.toast, ['Could not add them']);
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
