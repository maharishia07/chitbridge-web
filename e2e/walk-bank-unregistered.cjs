#!/usr/bin/env node
/**
 * e2e/walk-bank-unregistered.cjs — the one screen in a shop that is not registered for GST: a bank charge, an ordinary expense, money in and a second charge like the first are each posted from their own line.
 * Screens: accounts.html#bank-one · app/bank-one-line.js · app/bank-one-press.js (walks-select.cjs picks a walk by the names it mentions).
 *   By hand: charge 23.60, expense 500.00 out, 1000.00 in, charge 23.60; each whole amount goes to its ledger and, unless the shop is registered, nothing to a tax ledger.
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs; Australia is the same stand with its health, statement and figures in AUD.
 *   The bodies it prints are posted to a real database by the API's tests/bank-unregistered-page.realstack.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-unregistered.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');
const books = require('./lib/books-api.cjs');

const COUNTRY = { IN: { name: 'India', currency: 'INR', charge: 'SMS ALERT CHARGES' }, AU: { name: 'Australia', currency: 'AUD', charge: 'ACCOUNT KEEPING FEE' } };
const csvOf = (country) => {
  const charge = COUNTRY[country].charge, head = country === 'IN' ? ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'] : ['Date,Description,Debit,Credit,Balance'];
  const rows = [['10/09', charge, '23.60', '', '99976.40'], ['11/09', 'STATIONERY WORLD', '500.00', '', '99476.40'], ['12/09', 'DEPOSIT WALK IN BUYER', '', '1000.00', '100476.40'], ['13/09', charge, '23.60', '', '100452.80']];
  return head.concat(rows.map((r) => (country === 'IN' ? [r[0] + '/26', r[1], '', r[0] + '/26', r[2], r[3], r[4]] : [r[0] + '/2026', r[1], r[2], r[3], r[4]]).join(','))).join('\n');
};

async function open(run, size, country, registered) {
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const sent = [], rules = [], currency = COUNTRY[country].currency;
  const file = { id: 'f1', account_id: 'acc-1500', label: null, period_from: '2026-09-10', period_to: '2026-09-13', open_lines: 4, currency, name: 'f1.csv', size: 500, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: '2026-09-13T10:00:00Z', read_at: null, reads: 0 };
  await p.route(/\/api\/books\/health/, (route) => json(route, books.health({ currency, country: { books: true, code: null, why: null, required: false, country: { code: country, name: COUNTRY[country].name }, pack: country, version: '1.0.0' } })));
  await p.route(/\/api\/governance\/country-setup/, (route) => json(route, { country, currency, tax: registered === null ? {} : { registered }, asked: {} }));
  await p.route(/\/api\/books\/ledger\/1500/, (route) => json(route, books.ledger('1500', 'Bank', [], { from: '2026-09-10', to: '2026-09-13', currency, opening_minor: 10000000, closing_minor: 10000000 })));
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => json(route, { currency, today: K.TD.TODAY, months: ['2026-09'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells: [{ account_id: 'acc-1500', month: '2026-09', missing: false, file_ids: ['f1'], overlaps: false, newest_id: 'f1', newest_name: 'f1.csv', newest_to: '2026-09-13' }], files: [file], total: 1, next: null, older: 0 }));
  await p.route(/\/api\/books\/bank\/statement-files\/f1\/file/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: csvOf(country) }));
  await p.route(/\/api\/books\/bank\/statement-files\/f1\/count/, (route) => json(route, { ok: true }));
  await p.route(/\/api\/books\/events(\/batch)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON();
    sent.push(...(body.events || [body]));
    return json(route, body.events ? { results: body.events.map((event, i) => ({ ok: true, entry_no: 'PY/2026-27/00001' + i, posting_date: '2026-09-10' })) } : { ok: true, entry_no: 'PY/2026-27/000021', posting_date: '2026-09-10' });
  });
  p.on('request', (request) => { if (request.method() === 'POST' && /\/api\/books\/bank\/rules$/.test(request.url())) rules.push(...(request.postDataJSON().rules || [])); });
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await p.reload();
  await p.waitForSelector('.bno-row', { timeout: 30000 });
  await K.settle(p);
  return { ctx, p, sent, rules };
}
/** what the page says of the line that is open, and what the controller holds against it */
const facts = (p) => p.evaluate(() => {
  const item = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0] || {};
  const press = document.querySelector('[data-testid="bno-post"]');
  return { words: (item.line && item.line.narration) || '', needs: item.needs || '', blockers: item.blockers || [], rule: item.rule || '', ready: !!item.ready, event: item.event ? item.event.type + ' ' + (item.event.class || '') : '', resolveWhy: item.resolveWhy || '', registration: String(bkshNow().taxRegistered), post: press ? (press.disabled ? 'greyed' : 'ready') : 'no button', said: [...document.querySelectorAll('.bno-why')].map((node) => node.textContent.trim()).join(' | ') };
});

(async () => {
  const run = await K.start('walk-bank-unregistered');
  for (const [country, registered, size] of [['IN', false, [1138, 800]], ['AU', false, [1138, 800]], ['AU', null, [1138, 800]], ['AU', true, [1138, 800]], ['AU', false, [390, 844]]]) {
    const name = country + '-' + (registered === null ? 'unsaid' : registered ? 'registered' : 'no') + '-' + size[0];
    const { ctx, p, sent, rules } = await open(run, size, country, registered);
    const seenAll = [];
    for (let at = 0; at < 4; at++) {
      if (!(await p.locator('[data-testid="bno-post"]').count())) await p.locator('.bno-row').first().click({ timeout: 5000 }).catch(() => {});
      await K.settle(p);
      /* a line with no ledger yet: the person picks one (the first offered for its side) */
      if (await p.evaluate(() => { const item = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0]; return !!item && !(item.event && item.event.class); })) {
        await p.locator('.bno-ledger [data-testid="bno-account"]').first().click({ timeout: 5000 }).catch(() => console.log('   no ledger press'));
        await p.locator('[data-cbtr-pick="bno_account"]:not([data-value=""]):visible').first().click({ timeout: 5000 }).catch(() => console.log('   no ledger to pick'));
        await K.settle(p);
      }
      const seen = await facts(p);
      seenAll.push(seen);
      console.log('   ' + name + ' ' + JSON.stringify(seen));
      await p.screenshot({ path: path.join(K.SHOTS, 'unreg-' + name + '-' + at + '.png') });
      if (seen.post !== 'ready') break;
      await p.locator('[data-testid="bno-post"]').click({ timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(1500);
      await K.settle(p);
    }
    console.log('BODY ' + name + ' ' + JSON.stringify({ events: sent, rules }));
    const amounts = sent.map((one) => Math.round(Number(one.amount) * 100)).sort((a, b) => a - b);
    if (registered !== true) {
      const taxed = sent.filter((one) => ['gst_minor', 'tax_minor', 'gst', 'tax'].some((key) => Number(one[key]) > 0) || /^(gst_[0-9]|taxable|standard)/.test(String(one.tax_kind || '')));
      run.ok('U-' + name, sent.length === 4 && JSON.stringify(amounts) === '[2360,2360,50000,100000]' && taxed.length === 0, 'all four lines post from their own line, whole, with no tax (' + sent.length + ' of 4, ' + JSON.stringify(amounts) + ')');
      run.ok('R-' + name, rules.length > 0 && rules.every((one) => !/^(gst_[0-9]|taxable|standard)/.test(String(one.answer && one.answer.tax_kind || ''))), 'the rules kept carry no taxed kind: ' + JSON.stringify(rules.map((one) => one.answer && one.answer.tax_kind)));
    } else {
      console.log('   registered: ' + sent.length + ' sent, kinds ' + JSON.stringify(sent.map((one) => one.tax_kind || null)) + ', rules ' + JSON.stringify(rules.map((one) => one.answer && one.answer.tax_kind)));
    }
    run.ok('O-' + name, !seenAll.some((one) => /old Bank page/.test(one.said)), 'no line sends the person to the old page');
    await ctx.close();
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
