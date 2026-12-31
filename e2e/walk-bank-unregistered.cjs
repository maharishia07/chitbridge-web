#!/usr/bin/env node
/**
 * e2e/walk-bank-unregistered.cjs — the one screen in a shop that is not registered for GST: a bank charge, an ordinary expense and money in are each posted from their own line, with no tax.
 * Screens: accounts.html#bank-one · app/bank-one-line.js · app/bank-one-press.js (walks-select.cjs picks a walk by the names it mentions).
 *   By hand: charge 23.60, expense 500.00 out, 1000.00 in; each whole amount goes to its ledger and nothing to a tax ledger.
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs; `registration` is what the shop said: false, or nothing.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-unregistered.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');

const CSV = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '10/09/26,SMS ALERT CHARGES,,10/09/26,23.60,,99976.40', '11/09/26,NEFT STATIONERY WORLD,,11/09/26,500.00,,99476.40', '12/09/26,NEFT FROM WALK IN BUYER,,12/09/26,,1000.00,100476.40'].join('\n');

async function open(run, size, registered) {
  const S = K.stand();
  S.box = true;
  S.lines = [];
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const sent = [];
  const file = { id: 'f1', account_id: 'acc-1500', label: null, period_from: '2026-09-10', period_to: '2026-09-12', open_lines: 3, currency: 'INR', name: 'f1.csv', size: 500, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, by_name: 'Mayur', by_firm: null, for_client: false, added_at: '2026-09-12T10:00:00Z', read_at: null, reads: 0 };
  /* 'as the stand answers' leaves the question to the stand (what walk-bank-left.cjs meets) */
  if (registered !== 'stand') await p.route(/\/api\/governance\/country-setup/, (route) => json(route, { country: 'IN', currency: 'INR', tax: registered === null ? {} : { registered }, asked: {} }));
  p.on('request', (request) => { if (request.method() === 'POST' && /\/api\/books\//.test(request.url()) && !/preview|count/.test(request.url())) console.log('   POST ' + request.url().replace(/.*\/api/, '') + ' ' + String(request.postData()).slice(0, 300)); });
  await p.route(/\/api\/books\/bank\/statement-files(\?|$)/, (route) => json(route, { currency: 'INR', today: K.TD.TODAY, months: ['2026-09'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells: [{ account_id: 'acc-1500', month: '2026-09', missing: false, file_ids: ['f1'], overlaps: false, newest_id: 'f1', newest_name: 'f1.csv', newest_to: '2026-09-12' }], files: [file], total: 1, next: null, older: 0 }));
  await p.route(/\/api\/books\/bank\/statement-files\/f1\/file/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream' }, body: CSV }));
  await p.route(/\/api\/books\/bank\/statement-files\/f1\/count/, (route) => json(route, { ok: true }));
  await p.route(/\/api\/books\/events(\/batch)?$/, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON();
    sent.push(...(body.events || [body]));
    return json(route, body.events ? { results: body.events.map((event, i) => ({ ok: true, entry_no: 'PY/2026-27/00001' + i, posting_date: '2026-09-10' })) } : { ok: true, entry_no: 'PY/2026-27/000021', posting_date: '2026-09-10' });
  });
  await ctx.addInitScript(() => { window.CB_BANK_ONE = true; });
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await p.reload();
  await p.waitForSelector('.bno-row', { timeout: 30000 });
  await K.settle(p);
  return { ctx, p, sent };
}
/** what the page says of the line that is open, and what the controller holds against it */
const facts = (p) => p.evaluate(() => {
  const item = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0] || {};
  const press = document.querySelector('[data-testid="bno-post"]');
  return { words: (item.line && item.line.narration) || '', needs: item.needs || '', blockers: item.blockers || [], state: item.state || '', event: item.event ? item.event.type + ' ' + (item.event.class || '') : '', entry: !!item.entry, resolveWhy: item.resolveWhy || '', tillAsked: !!item.tillAsked,
    hold: bnoHold(), canPost: bnoCanPost(item), registration: String(bkshNow().taxRegistered), kinds: bnoKinds(), chart: bnoChart().taxKinds.map((one) => one.id), answer: item.event ? bnoAnswerOf(item) : null,post: press ? (press.disabled ? 'greyed' : 'ready') : 'no button', said: [...document.querySelectorAll('.bno-why')].map((node) => node.textContent.trim()).join(' | ') };
});

(async () => {
  const run = await K.start('walk-bank-unregistered');
  for (const size of [[1138, 800], [390, 844]]) {
    for (const registered of [false, null, 'stand']) {
      const name = (registered === false ? 'no' : registered || 'unsaid') + '-' + size[0];
      const { ctx, p, sent } = await open(run, size, registered);
      /* which kinds each country's pack offers, and which of them this page would send for a shop that is not registered */
      if (name === 'no-1138') console.log('   kinds ' + JSON.stringify(await p.evaluate(() => ['IN', 'AU', 'NZ', 'AE'].map((country) => {
        const pack = window.CBRegulation && window.CBRegulation.resolve({ country });
        const list = pack ? CBBankEntry.taxKinds(pack, '2026-09-10') : [];
        return [country, list.map((one) => one.id + ':' + one.rate), 'no-tax kind the page sends: ' + (['gst_free', 'zero_rated', 'non_gst'].filter((id) => list.some((one) => one.id === id && !(one.rate > 0)))[0] || 'NONE')];
      }))));
      let posted = 0;
      for (let at = 0; at < 3; at++) {
        if (!(await p.locator('[data-testid="bno-post"]').count())) await p.locator('.bno-row').first().click({ timeout: 5000 }).catch(() => {});
        await K.settle(p);
        /* a line with no ledger yet: the person picks one (the first offered for its side) */
        await p.evaluate(() => {
          const item = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0];
          if (!item || item.event && item.event.class) return;
          const chart = BNO_UI.chartOf(), list = +item.line.debit_minor ? chart.expense : chart.income, pick = list[0];
          const select = document.querySelector('.bno-ledger [data-bno-pick]');
          if (select && pick) { select.value = pick.role || pick.code || pick.id; select.dispatchEvent(new Event('change', { bubbles: true })); }
        });
        await K.settle(p);
        const seen = await facts(p);
        console.log('   ' + name + ' ' + JSON.stringify(seen));
        await p.screenshot({ path: path.join(K.SHOTS, 'unreg-' + name + '-' + at + '.png') });
        if (seen.post !== 'ready') break;
        await p.locator('[data-testid="bno-post"]').click({ timeout: 5000 }).catch(() => {});
        await p.waitForTimeout(1500);
        await K.settle(p);
        posted++;
      }
      console.log('   ' + name + ' sent ' + JSON.stringify(sent));
      /* by hand: each whole amount, no tax anywhere */
      const amounts = sent.map((one) => Number(one.amount_minor)).sort((a, b) => a - b), taxed = sent.filter((one) => ['gst_minor', 'tax_minor', 'cgst_minor', 'igst_minor'].some((key) => Number(one[key]) > 0) || /gst_[0-9]|taxable|standard/.test(String(one.tax_kind || '')));
      run.ok('U-' + name, posted === 3 && JSON.stringify(amounts) === '[2360,50000,100000]' && taxed.length === 0, 'all three lines post from their own line, whole, with no tax (' + posted + ' of 3, ' + JSON.stringify(amounts) + ')');
      await ctx.close();
    }
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
