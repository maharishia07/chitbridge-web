/* price-resolve-moved-load-1222.test.cjs — T1: the price resolver and the "prices have moved" question, LOADED and CALLED (22 Dec 2026, cov-06-1222)
 * OWNS      public/app/price-resolve.js (which declared price applies for a region, currency, quantity and day, and why the others do not) and
 *           public/app/chit-price-moved.js (what the sender is told when a catalogue price moved after the draft: the facts, the choices, the re-send),
 *           each run in a vm under its REAL absolute file name (the run recorder credits a vm-loaded script only under an absolute path); every answer worked by hand.
 * CALLED BY the web CI run (node tests/price-resolve-moved-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: the day the price is read on is always given. Not done here (inline in a .html): nothing.
 * CARD      07-pricing/price-resolve · 09-chit-compose/price-moved
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const txf = (s, o) => Object.keys(o || {}).reduce((t, k) => t.split('{' + k + '}').join(o[k]), s);
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 600));
function run(file, extra) {
  const box = Object.assign({ console, esc, txf, tx: (s) => s }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}
const NOW = '2026-06-15T00:00:00Z';
const E1 = { label: 'Base', by: 'value', amount: 100, currency: 'INR' };
const E2 = { label: 'Bulk', by: 'value', amount: 90, minQty: 10, currency: 'INR' };
const E3 = { label: 'North', by: 'value', amount: 95, region: 'north' };

(async () => {
  const P = (extra) => run('price-resolve.js', extra).CBPrice;

  await say('rank: a quantity break counts 4, a region 2, a date window 1; nothing special counts 0', () => {
    const p = P();
    assert.strictEqual(p.rank({}), 0);
    assert.strictEqual(p.rank({ minQty: 1 }), 4);
    assert.strictEqual(p.rank({ minQty: 0 }), 4, 'a break of zero is still a break');
    assert.strictEqual(p.rank({ region: 'north' }), 2);
    assert.strictEqual(p.rank({ validTo: '2026-12-31' }), 1);
    assert.strictEqual(p.rank({ minQty: 5, region: 'x', validFrom: '2026-01-01' }), 7);
  });

  await say('why: each reason an entry is set aside is said in words; an entry that applies says nothing', () => {
    const p = P();
    const ctx = { now: new Date(NOW), region: 'North', currency: 'INR', qty: 5 };
    assert.strictEqual(p.why({ amount: 1, validFrom: '2026-07-01' }, ctx), 'starts 2026-07-01');
    assert.strictEqual(p.why({ amount: 1, validTo: '2026-06-14' }, ctx), 'ended 2026-06-14');
    assert.strictEqual(p.why({ amount: 1, validTo: '2026-06-15' }, ctx), null, 'a day-only end holds to the end of that day');
    assert.strictEqual(p.why({ amount: 1, region: 'south' }, ctx), 'for south, not North');
    assert.strictEqual(p.why({ amount: 1, region: 'NORTH' }, ctx), null, 'regions compare without case');
    assert.strictEqual(p.why({ amount: 1, currency: 'USD' }, ctx), 'priced in USD, not INR');
    assert.strictEqual(p.why({ amount: 1, minQty: 10 }, ctx), 'needs 10+, this order has 5');
    assert.strictEqual(p.why({ amount: 1, minQty: 10 }, Object.assign({}, ctx, { qty: null })), null);
    assert.strictEqual(p.why({ by: 'ref', source: 'ICE' }, ctx), 'loose — resolves from ICE at seal');
    assert.strictEqual(p.why({ by: 'ref', amount: '' }, ctx), 'loose — resolves from its source at seal');
    assert.strictEqual(p.why({ by: 'value' }, ctx), 'no amount set');
    assert.strictEqual(p.why({ by: 'value', amount: 'x' }, ctx), 'no amount set');
    assert.strictEqual(p.why({ amount: '12' }, ctx), null);
    assert.strictEqual(p.why({ amount: 0 }, ctx), null, 'a zero price is a price');
  });

  await say('resolve: the most specific entry that applies wins, the rest are listed as less specific; entries that do not apply say why', () => {
    const p = P();
    const all = p.resolve([E1, E2, E3], { now: NOW, qty: 12, region: 'North', currency: 'INR' });
    assert.strictEqual(all.amount, 90);
    assert.strictEqual(all.currency, 'INR');
    assert.strictEqual(all.entry, E2);
    assert.strictEqual(all.state, 'frozen (by value)');
    assert.strictEqual(all.explain, 'Bulk = INR 90 · for 10+ units');
    same(all.rejected.map((r) => [r.label, r.why]), [['North', 'less specific than the one that applied'], ['Base', 'less specific than the one that applied']]);
    assert.strictEqual(all.provenance, '');
    const few = p.resolve([E1, E2, E3], { now: NOW, qty: 5, region: 'North', currency: 'INR' });
    assert.strictEqual(few.amount, 95);
    assert.strictEqual(few.explain, 'North = INR 95 · in north');
    same(few.rejected.map((r) => [r.label, r.why]), [['Bulk', 'needs 10+, this order has 5'], ['Base', 'less specific than the one that applied']]);
  });

  await say('resolve: equal rank goes to the bigger break, then to the earlier entry; the amount is read as a number; a by-reference winner says it is a recorded reading', () => {
    const p = P({ CBCatalogue: { priceProvenance: (e) => 'from ' + e.label } });
    const tiers = [{ label: 'T10', amount: 9, minQty: 10 }, { label: 'T50', amount: 7, minQty: 50 }, { label: 'T50b', amount: 6, minQty: 50 }];
    const r = p.resolve(tiers, { now: NOW, qty: 60, currency: 'INR' });
    assert.strictEqual(r.entry.label, 'T50');
    assert.strictEqual(r.amount, 7);
    assert.strictEqual(r.provenance, 'from T50');
    assert.strictEqual(p.resolve([{ label: 'Tx', amount: '12.5' }], { now: NOW }).amount, 12.5);
    const ref = p.resolve([{ label: 'Mkt', by: 'ref', amount: 3, currency: 'INR' }], { now: NOW });
    assert.strictEqual(ref.state, 'by reference — recorded reading');
    assert.strictEqual(ref.explain, 'Mkt = INR 3');
  });

  await say('resolve: nothing declared, or nothing applying, gives no amount and the reasons in one sentence; the order\'s currency is not converted', () => {
    const p = P();
    same(p.resolve([], { now: NOW }), { amount: null, entry: null, rejected: [], explain: 'No price is declared.' });
    same(p.resolve(null).explain, 'No price is declared.');
    const none = p.resolve([{ label: 'A', amount: 1, validFrom: '2026-07-01' }, { amount: null }, { basis: 'list', amount: 2, currency: 'USD' }], { now: NOW, currency: 'INR' });
    assert.strictEqual(none.amount, null);
    assert.strictEqual(none.entry, null);
    assert.strictEqual(none.explain, 'No price applies here — A: starts 2026-07-01; entry 2: no amount set; list: priced in USD, not INR');
    assert.strictEqual(none.rejected.length, 3);
  });

  await say('describe through resolve: the shop\'s money words when the locale is on the page, the currency said missing when nobody stated one, a date window with open ends', () => {
    const withLocale = P({ CBLocale: { money: (a, c) => c + '~' + a } });
    assert.strictEqual(withLocale.resolve([E1], { now: NOW }).explain, 'Base = INR~100');
    const bare = P();
    assert.strictEqual(bare.resolve([{ label: 'Open', amount: 100, validFrom: '2026-01-01' }], { now: NOW }).explain, 'Open = 100 (currency not stated) · valid 2026-01-01 to —');
    assert.strictEqual(bare.resolve([{ basis: 'list', amount: 5, currency: 'INR', validTo: '2026-12-31' }], { now: NOW }).explain, 'list = INR 5 · valid — to 2026-12-31');
  });

  await say('forLines: each line is priced at its own quantity from its own entries (a list or a function of the line)', () => {
    const p = P();
    const lines = [{ qty: 2 }, { qty: 20 }];
    same(p.forLines(lines, [E1, E2], { now: NOW, currency: 'INR' }).map((r) => r.amount), [100, 90]);
    same(p.forLines(lines, (l) => (l.qty > 10 ? [E2] : [E1]), { now: NOW, currency: 'INR' }).map((r) => r.entry.label), ['Base', 'Bulk']);
    same(p.forLines(null, [], {}), []);
  });

  /* ───────── chit-price-moved.js ───────── */
  const M = (extra) => {
    const box = run('chit-price-moved.js', Object.assign({
      CBMoney: { decimals: () => 2, round: (v) => Math.round(v * 100) / 100 },
      fmtMoney: (v, c) => c + ' ' + Number(v).toFixed(2), friendlyErr: (e) => 'FRIENDLY:' + e.message, myCur: () => 'INR',
    }, extra || {}));
    return box.CBPriceMoved;
  };
  const DATA = { code: 'PRICE_MOVED', lines: [{ item_id: 'a', kind: 'price_moved', name: 'Rice', was_minor: 1000, now_minor: 1250 }], total: { before: 100, after: 125, currency: 'INR' }, reach: { recipients: ['Asha', 'Bob'] }, can_send_as_drafted: true, ack: 'A1' };

  await say('isMoved: only a 409 with the PRICE_MOVED code and a list of lines is this question', () => {
    const m = M();
    assert.strictEqual(m.isMoved({ status: 409, data: { code: 'PRICE_MOVED', lines: [] } }), true);
    assert.strictEqual(m.isMoved({ status: 400, data: { code: 'PRICE_MOVED', lines: [] } }), false);
    assert.strictEqual(m.isMoved({ status: 409, data: { code: 'OTHER', lines: [] } }), false);
    assert.strictEqual(m.isMoved({ status: 409, data: { code: 'PRICE_MOVED' } }), false);
    assert.strictEqual(m.isMoved({ status: 409 }), false);
    assert.strictEqual(m.isMoved(null), false);
  });

  await say('usingNew: the new price and rate go onto the lines (their old total dropped), a withdrawn item leaves and is counted, a line the catalogue did not touch stays as it was', () => {
    const m = M();
    const lines = [{ ref: { item_id: 'a' }, price: 10, total: 50, qty: 5 }, { item_id: 'b', price: 5, gst_rate: 5 }, { item_id: 'c' }, { ref: { item_id: 'd' }, price: 3 }];
    const data = { lines: [{ item_id: 'a', kind: 'price_moved', now_minor: 1250 }, { item_id: 'b', kind: 'rate_moved', now_rate: '12' }, { item_id: 'c', kind: 'withdrawn' }] };
    const out = m.usingNew(lines, data, 'INR');
    assert.strictEqual(out.removed, 1);
    same(out.lines, [{ ref: { item_id: 'a' }, price: 12.5, qty: 5 }, { item_id: 'b', price: 5, gst_rate: 12 }, { ref: { item_id: 'd' }, price: 3 }]);
    same(lines[0], { ref: { item_id: 'a' }, price: 10, total: 50, qty: 5 }, 'the sent lines are not changed in place');
    same(m.usingNew(null, { lines: [] }, 'INR'), { lines: [], removed: 0 });
  });

  await say('asDrafted: the acknowledgement only when the server allows sending as drafted and gave one', () => {
    const m = M();
    assert.strictEqual(m.asDrafted({ can_send_as_drafted: true, ack: 'A1' }), 'A1');
    assert.strictEqual(m.asDrafted({ can_send_as_drafted: true }), null);
    assert.strictEqual(m.asDrafted({ can_send_as_drafted: false, ack: 'A1' }), null);
    assert.strictEqual(m.asDrafted(null), null);
  });

  await say('rowWords and reachWords: each changed item in a sentence, the total before and after, who it goes to and how many lines', () => {
    const m = M();
    assert.strictEqual(m.rowWords(DATA.lines[0], 'INR'), 'Rice - price changed: INR 10.00 > INR 12.50');
    assert.strictEqual(m.rowWords({ kind: 'rate_moved', name: 'Oil', was_rate: 5, now_rate: 12 }, 'INR'), 'Oil - tax rate changed: 5% > 12%');
    assert.strictEqual(m.rowWords({ kind: 'withdrawn' }, 'INR'), 'An item - no longer sold (it will be removed)');
    assert.strictEqual(m.reachWords(DATA, 'INR'), 'Total: INR 100.00 > INR 125.00 (with the new prices). Goes to Asha, Bob · Lines 1');
    assert.strictEqual(m.reachWords({ lines: [{}, {}] }, 'INR'), 'Your own copy only · Lines 2');
    assert.strictEqual(m.reachWords({ lines: [{}], reach: { lines: 4, recipients: [] }, total: { before: 1, after: 2 } }, 'AUD'), 'Total: AUD 1.00 > AUD 2.00 (with the new prices). Your own copy only · Lines 4');
  });

  /* a page the question can be drawn on: the dialog finds its buttons by their test id in what was written into it */
  function page(extra) {
    const log = { removed: 0, closed: 0, modal: 0, quiet: [], appended: [], listeners: {} };
    const node = { style: {}, attrs: {}, innerHTML: '', id: '', setAttribute(n, v) { this.attrs[n] = v; }, close() { log.closed++; if (log.closeThrows) throw new Error('not open'); }, remove() { log.removed++; }, showModal() { log.modal++; }, addEventListener(n, f) { log.listeners[n] = f; }, querySelector(sel) { const id = (/"([^"]+)"/.exec(sel) || [])[1]; return id && this.innerHTML.includes('data-testid="' + id + '"') ? (this[id] = this[id] || { focus() { this.focused = true; } }) : null; } };
    const old = { remove() { log.oldRemoved = true; } };
    const document = { getElementById: (id) => (log.hasOld && id === 'cb_pricemoved' ? old : null), createElement: () => node, body: { appendChild: (n) => log.appended.push(n) } };
    return { log, node, m: M(Object.assign({ document, cbQuiet: (w) => log.quiet.push(w) }, extra || {})) };
  }

  await say('askQuestion: draws the dialog (the facts, the reach, a note when sending as drafted is not allowed), opens it, and takes the first choice once', () => {
    const p = page();
    p.log.hasOld = true;
    const chosen = [];
    p.m.askQuestion(DATA, { onNew: () => chosen.push('new'), onDrafted: () => chosen.push('drafted'), onBack: () => chosen.push('back') }, 'INR');
    assert.strictEqual(p.log.oldRemoved, true, 'an earlier question is cleared');
    assert.strictEqual(p.node.id, 'cb_pricemoved');
    assert.strictEqual(p.node.attrs['data-testid'], 'price-moved');
    assert.strictEqual(p.log.appended.length, 1);
    assert.strictEqual(p.log.modal, 1);
    has(p.node.innerHTML, 'Prices have moved');
    has(p.node.innerHTML, '<li>Rice - price changed: INR 10.00 &gt; INR 12.50</li>');
    has(p.node.innerHTML, 'data-testid="price-moved-reach">Total: INR 100.00 &gt; INR 125.00 (with the new prices). Goes to Asha, Bob · Lines 1</p>');
    has(p.node.innerHTML, 'data-testid="price-moved-drafted"');
    assert.ok(!p.node.innerHTML.includes('price-moved-note'));
    assert.strictEqual(p.node['price-moved-new'].focused, true);
    p.node['price-moved-drafted'].onclick();
    p.node['price-moved-new'].onclick();
    same(chosen, ['drafted']);
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.removed, 1);
    const locked = page();
    locked.m.askQuestion({ lines: DATA.lines, can_send_as_drafted: false }, {}, 'INR');
    has(locked.node.innerHTML, 'data-testid="price-moved-note">A tax rate or a withdrawn item cannot be sent as drafted.</p>');
    assert.ok(!locked.node.innerHTML.includes('price-moved-drafted'));
    locked.node['price-moved-back'].onclick();
    assert.strictEqual(locked.log.removed, 1, 'a choice with no handler still closes');
  });

  await say('askQuestion: Escape is the same as Back to the draft (and does not close it by itself); a dialog that was not open is closed quietly', () => {
    const p = page();
    const chosen = [];
    p.m.askQuestion(DATA, { onBack: () => chosen.push('back') }, 'INR');
    let stopped = 0;
    p.log.listeners.cancel({ preventDefault: () => stopped++ });
    assert.strictEqual(stopped, 1);
    same(chosen, ['back']);
    const q = page();
    q.log.closeThrows = true;
    q.m.askQuestion(DATA, {}, 'INR');
    q.node['price-moved-back'].onclick();
    assert.strictEqual(q.log.quiet[0], 'price-moved: the question was not open, nothing to close');
    assert.strictEqual(q.log.removed, 1);
  });

  await say('failed: another error is said in friendly words and nothing is asked; a moved price asks, and each choice re-sends the right lines or says why not', () => {
    const p = page();
    const said = [], sent = [];
    const original = { to: 'x', line_items: [{ item_id: 'a', price: 10 }] };
    assert.strictEqual(p.m.failed({ message: 'boom' }, original, (w) => said.push(w), (b) => sent.push(b)), null);
    same(said, ['FRIENDLY:boom']);
    let choices = null, asked = null;
    p.m.askQuestion = (data, c, cur) => { asked = [data, cur]; choices = c; };
    const error = { status: 409, data: DATA };
    assert.strictEqual(p.m.failed(error, original, (w) => said.push(w), (b) => sent.push(b)), null);
    assert.strictEqual(asked[1], 'INR');
    choices.onNew();
    same(sent[0], { to: 'x', line_items: [{ item_id: 'a', price: 12.5 }], price_ack: null });
    choices.onDrafted();
    same(sent[1], { to: 'x', line_items: [{ item_id: 'a', price: 10 }], price_ack: 'A1' });
    choices.onBack();
    assert.strictEqual(sent.length, 2, 'Back sends nothing');
    const gone = { status: 409, data: { code: 'PRICE_MOVED', lines: [{ item_id: 'a', kind: 'withdrawn' }] } };
    p.m.failed(gone, original, (w) => said.push(w), (b) => sent.push(b));
    choices.onNew();
    assert.strictEqual(said[said.length - 1], 'Nothing is left to send once the withdrawn items are removed.');
    assert.strictEqual(sent.length, 2);
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
