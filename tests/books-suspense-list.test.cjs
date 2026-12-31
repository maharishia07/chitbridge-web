/* tests/books-suspense-list.test.cjs: the aged list on the Suspense ledger (suspense lane, 29 Nov 2026). Runs the real public/app/books-suspense-list.js in a vm.
 * HAND CASE (business run L8, as at 2026-11-29): MJ/1 parked 2 Oct money IN A$75.00 from line bank:0123456789abcdef01234567-4, 58 days, A$50.00 left after a clear of A$25.00 (Part cleared);
 * MJ/2 parked 5 Oct money OUT A$30.00, 55 days, Open; MJ/4 parked 1 Oct A$10.00, Cleared. Open total A$20.00 (50.00 - 30.00) = Suspense balance A$20.00 ✓.
 * An unbalanced answer says so in words; nothing parked draws nothing; "and n more" when the api paged; a ledger of another role removes the panel and makes no call. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m));
const money = (n) => 'A$' + (n / 100).toFixed(2);
const ANSWER = { currency: 'AUD', count: 2, total_minor: 2000, balance_minor: 2000, balanced: true, items_total: 3, limit: 100, parked: [
  { entry_no: 'MJ/1', date: '2026-10-02', line: 'bank:0123456789abcdef01234567-4', side: 'cr', amount_minor: 7500, cleared_minor: 2500, open_minor: 5000, state: 'partly_cleared', days_open: 58 },
  { entry_no: 'MJ/2', date: '2026-10-05', line: 'bank:0123456789abcdef01234567-9', side: 'dr', amount_minor: 3000, cleared_minor: 0, open_minor: 3000, state: 'open', days_open: 55 },
  { entry_no: 'MJ/4', date: '2026-10-01', line: null, side: 'cr', amount_minor: 1000, cleared_minor: 1000, open_minor: 0, state: 'cleared', days_open: 0 }] };
let calls = [];
const node = { id: 'lg_out', parentNode: { insertBefore(el) { this.placed = el; } } };
const ctx = { BK: { lt: { model: [{ ctrl: [], groups: [{ accts: [{ code: '2900', role: 'suspense' }, { code: '1500', role: 'bank' }] }] }] } }, esc: (s) => String(s).replace(/</g, '&lt;'), tx: (s) => s, txf: fill, bkMoney: money, shopDay: (d) => d, EP: {}, api: async (name, opts) => { calls.push([name, opts.query.as_at]); return ctx.answer; },
  document: { getElementById: (id) => (id === 'lg_out' ? node : null), createElement: () => ({ set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h || ''; } }) } };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-suspense-list.js'), 'utf8'), ctx, { filename: 'books-suspense-list.js' });
const view = (answer) => ctx.CBSuspenseList.html(answer, { esc: ctx.esc, tx: ctx.tx, txf: fill, money, day: (d) => d, code: 'BKS004-P03' });
(async () => {
  await t('rows: the line, money in/out, the state, what is left and the days; the cleared one has no days', () => {
    const h = view(ANSWER);
    assert.ok(h.includes('2026-10-02 · MJ/1 · Money in A$75.00') && h.includes('Part cleared · A$50.00 left · 58 days · MJ/1') && !h.includes('bank:'), h); /* 25 Dec: no note, the entry number; never the bank reference */
    assert.ok(h.includes('Money out A$30.00') && h.includes('Open · A$30.00 left · 55 days · MJ/2'), h);
    assert.ok(/Cleared · MJ\/4/.test(h) && !/Cleared · [^<]*days/.test(h), h);
  });
  await t('the total: the open total equals the Suspense balance, and says so', () => assert.ok(view(ANSWER).includes('✓ Open total A$20.00 = Suspense balance A$20.00'), view(ANSWER)));
  await t('not balanced: said in words, never a tick', () => { const h = view(Object.assign({}, ANSWER, { balanced: false, balance_minor: 2500 })); assert.ok(h.includes('does not equal the Suspense balance A$25.00') && h.indexOf('✓') < 0, h); });
  await t('a page: "and 1 more" when the api sent fewer than all', () => assert.ok(view(Object.assign({}, ANSWER, { items_total: 4 })).includes('and 1 more') && !view(ANSWER).includes('more')));
  await t('wears BKS004-P03 and nothing parked draws nothing', () => { assert.ok(view(ANSWER).includes('data-cbsid="BKS004-P03"')); assert.strictEqual(view({ parked: [] }), ''); });
  await t('the Suspense ledger opens the list (one call, as at the end of the ledger); another ledger removes it and calls nothing', async () => {
    ctx.answer = ANSWER; calls = [];
    await ctx.bkSuspenseAged({ to: '2026-11-29' }, { code: '2900' });
    assert.deepStrictEqual(calls, [['booksSuspenseItems', '2026-11-29']]);
    assert.ok(node.parentNode.placed && node.parentNode.placed.innerHTML.includes('Parked in Suspense'));
    calls = [];
    await ctx.bkSuspenseAged({ to: '2026-11-29' }, { code: '1500' });
    assert.deepStrictEqual(calls, []);
  });
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
