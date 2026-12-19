/* tests/money-std-1219w-bank-post.test.cjs: cap-bank-post reads a statement line's figure in the ACCOUNT's currency through CBMoney (CUR-1 D0). The currency comes from the
 * account (opts.currency, carried on the item by bank-preview-post itemForPost_); no currency is "not comparable": no figure, a plain refusal, never the shop's currency, never a throw.
 * HAND CASE (AUD): a bank line 640.00 out = 600.00 principal + 40.00 interest; interest 650.00 is more than the payment. CI / a booked box only. */
'use strict';
const assert = require('assert');
global.tx = (s) => s;
const POST = require('../public/app/cap-bank-post.js');
let pass = 0;
const t = async (name, fn) => { await fn(); pass++; console.log('  ok  ' + name); };
const line = { debit_minor: 64000, date: '2026-12-01' };
(async () => {
  await t('loanNeed: interest above the line is too big, equal or less is fine, in the account currency', () => {
    const item = (i) => ({ loanRef: 'L', interestMinor: i, line, currency: 'AUD' });
    assert.strictEqual(POST.loanNeed(item(65000), [1]), 'interest_too_big');
    assert.strictEqual(POST.loanNeed(item(64000), [1]), null);
    assert.strictEqual(POST.loanNeed(item(4000), [1]), null);
  });
  await t('loanNeed: NO currency is not comparable: a need code, never a guess in the shop currency, never thrown', () => {
    assert.strictEqual(POST.loanNeed({ loanRef: 'L', interestMinor: 4000, line }, [1]), 'no_currency');
    assert.strictEqual(POST.loanNeed({ loanRef: 'L', interestMinor: 4000, line, currency: '' }, [1]), 'no_currency');
  });
  await t('loanNeed: a fractional interest is asked again, a fractional line figure is not comparable', () => {
    assert.strictEqual(POST.loanNeed({ loanRef: 'L', interestMinor: 12.5, line, currency: 'AUD' }, [1]), 'interest');
    assert.strictEqual(POST.loanNeed({ loanRef: 'L', interestMinor: 100, line: { debit_minor: 10.5 }, currency: 'AUD' }, [1]), 'no_currency');
  });
  await t('the instalment body splits 640.00 into 600.00 principal + 40.00 interest; with no currency the press refuses in words and sends nothing', async () => {
    let sent = null;
    const post = POST.adapter({ api: async (key, o) => { sent = o.body; return { ok: true }; }, who: { role: 'owner' } });
    const item = { ref: 'bank:1', event: { type: 'loan_repaid', date: '2026-12-01' }, line, loanRef: 'acct:2510', interestMinor: 4000, currency: 'AUD' };
    const done = await post(item);
    assert.ok(done.ok && sent.principal_minor === 60000 && sent.interest_minor === 4000, JSON.stringify(sent));
    sent = null;
    const refused = await post(Object.assign({}, item, { currency: undefined }));
    assert.ok(!refused.ok && /currency/i.test(refused.why) && sent === null, JSON.stringify(refused));
  });
  await t('a payment takes the line figure in the account currency; with none it is refused before the api is called', async () => {
    let calls = 0, body = null;
    const post = POST.adapter({ api: async (key, o) => { calls++; body = o.body; return { ok: true, payment: {}, posted: {} }; }, who: { role: 'owner' } });
    const item = { ref: 'bank:2', event: { type: 'payment_made', date: '2026-12-01' }, line: { debit_minor: 2500 }, party: { status: 'existing', id: 'p1', name: 'Rao' }, currency: 'AUD' };
    assert.ok((await post(item)).ok && body.amount_minor === 2500 && body.direction === 'out');
    const before = calls;
    const refused = await post(Object.assign({}, item, { currency: null }));
    assert.ok(!refused.ok && calls === before, JSON.stringify(refused));
  });
  console.log('money-std-1219w-bank-post: ' + pass + ' ok');
})().catch((e) => { console.log('FAIL ' + e.stack); process.exit(1); });
