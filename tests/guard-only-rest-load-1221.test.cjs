/* guard-only-rest-load-1221.test.cjs — T1: four more browser scripts whose only linked checks read their TEXT, now LOADED and CALLED (21 Dec 2026, cov-guardonly-1221)
 * OWNS      one vm load per script (real file name) and a call of its functions with a hand-worked answer each: rail (cap-folders-metrics, chit-unpay), catalogue (offer-add-confirm), network (network-lab-check).
 * CALLED BY the web CI run (node tests/guard-only-rest-load-1221.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const ROOT = path.resolve(__dirname, '..');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (minor, cur) => (cur ? cur + ' ' : '') + (minor / 100).toFixed(2);
function load(name, extra) {
  const file = path.join(ROOT, 'public', 'app', name + '.js');
  const box = { console, esc, tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '')) };
  box.window = box; box.globalThis = box; Object.assign(box, extra || {});
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  return box;
}

(async () => {
  await say('cap-folders-metrics: the totals strip adds up or names the gap; a missing measure is a dash, never zero; money never added across currencies', () => {
    const _FLD = { recon: null, busy: false, metrics: null };
    const b = load('cap-folders-metrics', { _FLD, fmtMoney: money, cbWholeDays: (v) => (v == null ? null : Math.round(v)) });
    const tile = b._mBox('Overdue', 2, 'open for 7+ days', 'bad');
    assert.ok(tile.includes('>Overdue<') && tile.includes('color:var(--disp)">2</div>') && tile.includes('open for 7+ days'));
    assert.ok(b._mBox('X', 0, '', null).includes('color:var(--ink)">0</div>') && !b._mBox('X', 0, '', null).includes('margin-top:2px'));
    assert.ok(b._mBox('X', 1, 'h', 'warn').includes('color:var(--warn-2)">1</div>'));
    const row = b._reconFolderRow({ name: 'Sales', own: 3, tree: 5, segments: { open: 2, unassigned: 1 } });
    assert.ok(row.includes('📁 Sales') && row.includes('2 open · 1 unassigned') && row.includes('5 w/ sub') && row.includes('text-align:end">3</span>'));
    assert.ok(!b._reconFolderRow({ name: 'Solo', own: 4, tree: 4 }).includes('w/ sub'));
    assert.ok(b._reconFolderRow({ name: 'Solo', own: 4, tree: 4 }).includes('0 open · 0 unassigned'));
    assert.ok(b._reconVerdict({ reconciles: true }).includes('✓ adds up'));
    assert.ok(b._reconVerdict({ reconciles: false, discrepancy: { missing: -2 } }).includes('✗ 2 unaccounted for'));
    /* the folders that hold anything, heaviest roll-up first: C (9) · D (4, its own) · A (1); B holds nothing */
    const order = b._reconFoldersByWeight({ folders: [{ name: 'A', own: 1, tree: 1 }, { name: 'B', own: 0, tree: 0 }, { name: 'C', own: 2, tree: 9 }, { name: 'D', own: 4, tree: 0 }] }).map((f) => f.name);
    assert.deepStrictEqual(order, ['C', 'D', 'A']);
    assert.strictEqual(b._reconStrip(), '');
    /* 34 unfiled + 180 filed = 214 total: the sentence reads left to right and the strip is calm */
    _FLD.recon = { total: 214, unfiled: 34, filed: 180, reconciles: true, overall: { assigned: 150, unassigned: 64 }, folders: [] };
    let strip = b._reconStrip();
    assert.ok(strip.includes('<b>214</b> total') && strip.includes('<b>34</b> unfiled') && strip.includes('<b>180</b> in folders') && strip.includes('150 assigned · 64 unassigned'));
    assert.ok(strip.includes('No folders, all unfiled') && !strip.includes('Totals differ'));
    _FLD.recon = { total: 215, unfiled: 34, filed: 180, reconciles: false, discrepancy: { missing: 1 }, overall: { assigned: 1, unassigned: 2 }, folders: [{ name: 'Sales', own: 3, tree: 3 }] };
    strip = b._reconStrip();
    assert.ok(strip.includes('✗ 1 unaccounted for') && strip.includes('Totals differ') && strip.includes('📁 Sales'));
    /* a dash is "nothing to measure"; zero is a measure */
    assert.strictEqual(b._metricOrDash(null, 'd'), '—');
    assert.strictEqual(b._metricOrDash(undefined), '—');
    assert.strictEqual(b._metricOrDash(0, 'd'), '0d');
    assert.strictEqual(b._metricOrDash(12.5, '%'), '12.5%');
    assert.ok(b._folderMoneyChipsHtml({ by_currency: [] }).includes('no agreed value'));
    const chips = b._folderMoneyChipsHtml({ by_currency: [{ currency: 'AUD', total: 12345, chits: 1 }, { currency: 'INR', total: 500, chits: 2 }] });
    assert.ok(chips.includes('AUD 123.45') && chips.includes('· 1 chit</span>') && chips.includes('INR 5.00') && chips.includes('· 2 chits</span>'));
    const note = b._folderMoneyNoteHtml({ mixed: true, excluded: { awaiting_agreement: 2 } });
    assert.ok(note.includes('<b>not</b> added together') && note.includes('2 chit(s) have no agreed value yet'));
    assert.strictEqual(b._folderMoneyNoteHtml({}), '');
    _FLD.recon = null;
    const counts = b._folderCountTilesHtml({ count: 12, open: 9, closed: 3, unread: 0, overdue: 2, overdue_days: 7, clock: { oldest_age_days: 30 } });
    assert.ok(counts.includes('In this folder') && counts.includes('9 open · 3 closed') && counts.includes('all seen') && counts.includes('open for 7+ days') && counts.includes('>30d<'));
    assert.ok(counts.includes('var(--disp)') && counts.includes('var(--warn-2)')); /* overdue 2 is bad; the oldest, 30 days, is over 3 x 7 */
    const calm = b._folderCountTilesHtml({ count: 0, open: 0, closed: 0, unread: 0, overdue: 0, overdue_days: 7, clock: { oldest_age_days: null } });
    assert.ok(calm.includes('>—<') && !calm.includes('var(--disp)') && !calm.includes('var(--warn-2)'));
    _FLD.recon = { total: 1 };
    assert.ok(b._folderCountTilesHtml({ count: 1, clock: {} }).includes('On this track'));
    _FLD.recon = null;
    const clock = b._folderClockTilesHtml({ clock: { median_age_days: 4, median_first_touch_days: null, median_to_close_days: 9 }, disputes: { rate_pct: 12.5, open: 1 } });
    assert.ok(clock.includes('>4d<') && clock.includes('>—<') && clock.includes('>9d<') && clock.includes('>12.5%<') && clock.includes('1 open now') && clock.includes('var(--disp)'));
    _FLD.busy = true;
    assert.ok(b._folderMetricsPane().includes('measuring…'));
    _FLD.busy = false;
    assert.ok(b._folderMetricsPane().includes('No metrics yet'));
    _FLD.metrics = { count: 1, open: 1, closed: 0, unread: 0, overdue: 0, overdue_days: 7, clock: {}, disputes: {}, money: {} };
    const pane = b._folderMetricsPane();
    assert.ok(pane.includes('no agreed value') && pane.includes('nothing to measure') && pane.includes('Business rules') && pane.includes('>Value<'));
  });

  await say('chit-unpay: Clear payment refuses in words when the amount or currency is missing, asks, writes once and the row forgets its payment', async () => {
    const toasts = [], calls = [], opened = [];
    const row = { id: 'c1', currency: 'INR', business_json: { payment: { amount: 25000, method: 'upi', ref: 'U-9' } } };
    let answer = true;
    const b = load('chit-unpay', {
      UI: { rows: [row, { id: 'c2', business_json: { payment: { amount: 1 } } }] },
      fmtMoney: money, toast: (m, bad) => toasts.push([m, !!bad]), failWords: (e, d) => d,
      CBAction: { ask: async (o) => { calls.push(o); return answer; } },
      api: async (name, o) => { calls.push([name, o.params.id]); }, openChit: (id, fresh) => opened.push([id, fresh])
    });
    assert.deepStrictEqual(b.chitUnpayPay(row), { amount: 25000, method: 'upi', ref: 'U-9' });
    assert.deepStrictEqual(b.chitUnpayPay({ header: { business_json: { payment: { amount: 5 } } } }), { amount: 5 });
    assert.deepStrictEqual(b.chitUnpayPay(null), {});
    assert.strictEqual(b.chitUnpayCode(row), 'INR');
    assert.strictEqual(b.chitUnpayCode({ summary_json: { currency_code: 'AUD' } }), 'AUD');
    assert.strictEqual(b.chitUnpayCode({ header: { currency_code: 'AED' } }), 'AED');
    assert.strictEqual(b.chitUnpayCode({}), '');
    assert.strictEqual(b.chitUnpayRefusal(row), '');
    assert.ok(b.chitUnpayRefusal(null).startsWith('This chit is not on screen any more'));
    assert.ok(b.chitUnpayRefusal({ business_json: { payment: { amount: 5 } } }).startsWith('This chit does not carry the amount and currency'));
    assert.ok(b.chitUnpayRefusal({ currency: 'INR', business_json: { payment: { amount: '' } } }).startsWith('This chit does not carry'));
    assert.ok(b.chitUnpayRefusal({ currency: 'INR', business_json: { payment: { amount: 'abc' } } }).startsWith('This chit does not carry'));
    const words = b.chitUnpayWords(row);
    assert.ok(words.includes('data-testid="unpay-amount">INR 250.00') && words.includes('>UPI<') && words.includes('data-testid="unpay-ref">U-9'));
    assert.ok(!b.chitUnpayWords({ currency: 'INR', business_json: { payment: { amount: 1 } } }).includes('unpay-ref'));
    /* a row with no amount and currency: toasted in words, nothing asked, nothing written */
    await b.chitUnpay('c2');
    assert.deepStrictEqual([toasts.length, toasts[0][1], calls.length], [1, true, 0]);
    /* declined: nothing written */
    answer = false;
    await b.chitUnpay('c1');
    assert.deepStrictEqual([calls.length, opened.length], [1, 0]);
    /* confirmed: one write, the toast, the row forgets its payment, the chit reopens */
    answer = true; calls.length = 0;
    await b.chitUnpay('c1');
    assert.deepStrictEqual(calls[1], ['chitUnpay', 'c1']);
    assert.strictEqual(toasts[toasts.length - 1][0], 'Payment cleared');
    assert.strictEqual(row.business_json.payment, undefined);
    assert.deepStrictEqual(opened, [['c1', true]]);
  });

  await say('offer-add-confirm: the reach after adding or taking off, the last-product refusal, the words that say it', () => {
    const b = load('offer-add-confirm', {
      UI: { prods: [{ id: 'p1', name: 'Tea' }, { id: 'p2', name: 'Milk' }, { id: 'p3', name: 'Rice' }, { id: 'p4', name: 'Oil' }] },
      txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), prodOfferTerms: () => '10% off', prodOfferWindow: () => 'all year',
      _DEFS: { offer: [{ definition_id: 'o1', network: { stores: 2 } }, { definition_id: 'o2' }] }
    });
    /* add: the picked ones unioned in once; take off: differenced out */
    assert.deepStrictEqual(b.prodOfferNextIds(['p1'], ['p1', 'p2'], true), ['p1', 'p2']);
    assert.deepStrictEqual(b.prodOfferNextIds(['p1', 'p2', 'p3'], ['p2'], false), ['p1', 'p3']);
    assert.deepStrictEqual(b.prodOfferNextIds(undefined, ['p9'], true), ['p9']);
    /* taking off the last product leaves an empty list = EVERY product */
    assert.strictEqual(b.prodOfferToAll({ add: false, next: [], was: ['p1'] }), true);
    assert.strictEqual(b.prodOfferToAll({ add: false, next: ['p2'], was: ['p1', 'p2'] }), false);
    assert.strictEqual(b.prodOfferToAll({ add: true, next: [], was: ['p1'] }), false);
    assert.strictEqual(b.prodOfferToAll({ add: false, next: [], was: [] }), false);
    const ask = b.prodOfferAskWords({ name: 'Festive' }, {}, ['p1', 'p2', 'p3', 'p4']);
    assert.ok(ask.includes('4 products') && ask.includes('Tea, Milk, Rice and 1 more') && ask.includes('<b>Festive</b> · 10% off · all year'));
    assert.ok(b.prodOfferAskWords(null, {}, ['p1']).includes('1 product') && b.prodOfferAskWords(null, {}, ['p1']).includes('This offer'));
    assert.ok(b.prodOfferAskWords({}, {}, ['zz']).includes(': zz'));
    assert.ok(b.prodOfferAllWords({ name: 'Festive' }, {}).includes('apply to ALL products') && b.prodOfferAllWords({ name: 'Festive' }, {}).includes('Festive'));
    /* the reach is written back as item_ids, or removed when none are left */
    const rules = { kind: 'percent', applies_to: { item_ids: ['p1'] } }, applies = { item_ids: ['p1'] };
    b.prodOfferSetReach(rules, applies, ['p1', 'p2']);
    assert.deepStrictEqual(rules.applies_to.item_ids, ['p1', 'p2']);
    const bare = { kind: 'percent' }, none = { item_ids: ['p1'] };
    b.prodOfferSetReach(bare, none, []);
    assert.deepStrictEqual([Object.keys(none).length, 'applies_to' in bare], [0, false]);
    assert.deepStrictEqual(b.prodOfferNetworkWas('o1'), { stores: 2 });
    assert.strictEqual(b.prodOfferNetworkWas('o2'), null);
    assert.strictEqual(b.prodOfferNetworkWas('missing'), null);
    assert.strictEqual(b.prodOfferDoneWords(true, 1, null), '1 product added to the offer ✓');
    assert.strictEqual(b.prodOfferDoneWords(false, 3, null), '3 products taken off ✓');
    assert.ok(b.prodOfferDoneWords(true, 2, { stores: 2 }).endsWith(' · your 2 stores get it when you release it (Settings › Integrations › Network offers)'));
    assert.strictEqual(b.prodOfferDoneWords(true, 2, { stores: 0 }), '2 products added to the offer ✓');
    assert.strictEqual(b.prodOfferBusyWords(true, 1), 'Adding 1 product…');
    assert.strictEqual(b.prodOfferBusyWords(false, 4), 'Removing 4 products…');
    /* an offer read back without its kind is never saved over; an offer for every product cannot be added to */
    assert.ok(b.prodOfferRefusal({}, {}, true).startsWith('Could not read that offer'));
    assert.ok(b.prodOfferRefusal({ kind: 'percent' }, {}, true).startsWith('This offer is not limited to chosen products'));
    assert.strictEqual(b.prodOfferRefusal({ kind: 'percent' }, { item_ids: ['p1'] }, true), '');
    assert.strictEqual(b.prodOfferRefusal({ kind: 'percent' }, {}, false), '');
  });

  await say('network-lab-check: the sign-in token, the sample draft the lab posts, the answer in words, and no call without a sign-in', () => {
    const sess = { value: JSON.stringify({ token: 'tok-1' }) }, quiet = [];
    const out = { innerHTML: '' }, btn = { disabled: false };
    const b = load('network-lab-check', {
      localStorage: { getItem: () => sess.value }, cbQuiet: (why) => quiet.push(why),
      SKETCH_ROWS: [{ name: 'North', owned: true, ref: 'N1' }, { name: 'South', owned: false, ref: 'S1' }],
      document: { getElementById: (id) => (id === 'labOut' ? out : btn) }, location: { search: '' }, URLSearchParams
    });
    assert.strictEqual(b.labToken(), 'tok-1');
    sess.value = null;
    assert.strictEqual(b.labToken(), '');
    sess.value = '{not json';
    assert.strictEqual(b.labToken(), '');
    assert.strictEqual(quiet.length, 1);
    const nodes = b.labSampleNodes();
    assert.deepStrictEqual(nodes.map((n) => n.key), ['r', 'n0', 'n1']);
    assert.deepStrictEqual(nodes[0], { key: 'r', name: 'Sample', root: true, owned: true, parent_key: null, holds: [] });
    assert.deepStrictEqual(nodes[2], { key: 'n1', name: 'South', owned: false, partner_ref: 'S1', parent_key: 'r', holds: ['catalogue'] });
    assert.strictEqual(b.labWouldHtml({ would: { create: [] } }), '');
    assert.strictEqual(b.labWouldHtml({}), '');
    assert.ok(b.labWouldHtml({ would: { create: [{ handle: 'a<b' }, { handle: 'c' }] } }).includes('Would make: a&lt;b, c'));
    assert.strictEqual(b.labBreaksHtml({ breaks: [] }), '');
    assert.strictEqual(b.labBreaksHtml({ breaks: [{ name: 'North', reason: 'no parent' }] }), '<ul><li><b>North</b> — no parent</li></ul>');
    const good = b.labReplyHtml({ ok: true, says: 'All fine' });
    assert.ok(good.includes('class="says good"') && good.includes('All fine') && !good.includes('<ul>'));
    const bad = b.labReplyHtml({ ok: false, says: 'Would break', breaks: [{ name: 'X', reason: 'r' }], would: { create: [{ handle: 'h' }] } });
    assert.ok(bad.includes('class="says bad"') && bad.includes('<li><b>X</b> — r</li>') && bad.includes('Would make: h'));
    /* no sign-in: the sentence is shown and the button is left alone (nothing is posted) */
    sess.value = null;
    b.labCheck();
    assert.ok(out.innerHTML.includes('Sign in to the app first') && btn.disabled === false);
  });

  console.log(failed ? failed + ' FAILED' : 'all ok');
  process.exit(failed ? 1 : 0);
})();
