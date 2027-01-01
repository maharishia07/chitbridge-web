#!/usr/bin/env node
/**
 * e2e/walk-bank-held-bill.cjs — a bill on hold, met by a bank line: the question stands in the line, at 1138 and 390, on both drawings of the Bank.
 * Screens: accounts.html#bank-one · accounts.html#bank · app/pay-spread.js · app/bank-one-choices.js · app/bank-preview-ui-asks.js (walks-select.cjs picks a walk by the names it mentions).
 *   H1 the line asks in the line, no dialog, nothing cut · H2 "Match to this bill" answers it · H3 a hold that arrives after the read: the press says it and sends nothing · H4 the older drawing has the same two ways out
 *   The stand-in shop is e2e/lib/bank-rec-stand.cjs. B0 as in every walk.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-held-bill.cjs
 */
'use strict';
const path = require('path');
const K = require('./lib/bank-rec-stand.cjs');

const SUPPLIER = '00000000-0000-4000-8000-0000000000a1';
const BILL = { against_ref: 'bill-K-7', bill_no: 'K-7', due_date: '2026-09-02', open_minor: 500000, disputed: false };
const MARK = { class: 'hold', kind: 'on_hold', by_name: 'Asha Rao', note: 'two crates short' };
const WIDTHS = [[1138, 800], [390, 844]];
const at = K.sel;

/** the shop with one supplier bill of the cheque line's figure; `held` says whether the books' preview carries the hold mark */
async function open(run, size, held, older) {
  const S = K.stand(), state = { held, paid: [] };
  S.box = !older; /* without a statements box the page takes a file in the browser and draws the older lines */
  S.lines = []; /* nothing in the books yet: the cheque line is one to post */
  const { ctx, p } = await run.open(S, { vp: { width: size[0], height: size[1] } });
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await p.route(/\/api\/books\/bank\/rail/, (route) => json(route, { currency: 'INR', me: 'Mayur Bhavan', rail_chits: [], parties: [{ party_id: SUPPLIER, name: 'KV Traders' }], may: { ask: { ok: true } },
    books: { parties: [{ id: SUPPLIER, name: 'KV Traders', kind: 'supplier' }], card_sales: [], open_items: [{ ref: BILL.against_ref, bill_no: BILL.bill_no, party: SUPPLIER, side: 'supplier', open_minor: BILL.open_minor, currency: 'INR' }] } }));
  await p.route(/\/api\/books\/payments\/preview/, (route) => json(route, { proposal: [Object.assign({ apply_minor: 0, mark: state.held ? MARK : null }, BILL)], warnings: [], currency: 'INR', bills_currency: 'INR' }));
  await p.route(/\/api\/books\/payments$/, (route) => { state.paid.push(route.request().postDataJSON()); return json(route, { ok: true, payment: {}, posted: { entry_no: 'PY/2026-27/000009', posting_date: '2026-09-07' } }); });
  await ctx.addInitScript((on) => { window.CB_BANK_ONE = on; }, !older);
  p.on('pageerror', (e) => console.log('PAGE ERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('PAGE SAID ' + m.text().slice(0, 300)); });
  p.on('request', (q) => { if (/\/api\/books\/(bank|payments)/.test(q.url())) console.log('ASKED ' + q.method() + ' ' + q.url().replace(/^.*\/api\//, '').slice(0, 120)); });
  await p.reload();
  return { ctx, p, state };
}
async function openLine(p) {
  await p.goto(p.url().replace(/#.*/, '#bank-one/1500/2026-09'));
  await p.reload();
  await p.waitForSelector('.bno-row', { timeout: 30000 }).catch(async (failure) => { await p.screenshot({ path: path.join(K.SHOTS, 'held-0-no-list.png') }); throw failure; });
  await p.locator('.bno-row', { hasText: /KV.TRADERS/i }).first().click({ timeout: 8000 }).catch(async (failure) => { await p.screenshot({ path: path.join(K.SHOTS, 'held-0-no-row.png') }); console.log('ROWS ' + (await p.locator('.bno-row').allInnerTexts()).join(' || ').replace(/\s+/g, ' ')); throw failure; });
  await K.settle(p);
}
/** what the open line shows: the words, the two answers, nothing wider than the screen, no dialog */
const facts = (p) => p.evaluate(() => {
  const said = document.querySelector('[data-testid="bno-held-bill"]');
  const out = Array.from(document.querySelectorAll('[data-testid="bno-held-bill"], [data-testid="bno-choice-matchheld"], [data-testid="bno-choice-heldpark"]'))
    .filter((node) => { const box = node.getBoundingClientRect(); return box.right > window.innerWidth + 1 || box.left < -1 || node.scrollWidth > node.clientWidth + 1; }).length;
  return { words: said ? said.textContent : '', match: !!document.querySelector('[data-testid="bno-choice-matchheld"]'), park: !!document.querySelector('[data-testid="bno-choice-heldpark"]'),
    cut: out, gstSaid: !!document.querySelector('[data-testid="bno-registration"]'), wide: document.documentElement.scrollWidth - window.innerWidth, dialog: !!document.querySelector('dialog[open]') };
});
const shot = async (p, name) => {
  await p.locator('[data-testid="bno-held-bill"], [data-testid="bno-settles"], [data-testid="bd-held-bill"]').first().scrollIntoViewIfNeeded().catch(() => {});
  await p.screenshot({ path: path.join(K.SHOTS, name + '.png') });
};

(async () => {
  const run = await K.start('walk-bank-held-bill');
  for (const size of WIDTHS) {
    const wide = size[0];
    { const { ctx, p, state } = await open(run, size, true);
      await openLine(p);
      await p.waitForSelector(at('bno-held-bill'), { timeout: 8000 }).catch(() => {});
      const seen = await facts(p);
      await shot(p, 'held-1-asks-' + wide);
      run.ok('H1-' + wide, /K-7 is on hold.*Asha Rao.*two crates short.*Match this line to it/.test(seen.words) && seen.match && seen.park && !seen.dialog, 'the line asks in the line: ' + JSON.stringify(seen));
      run.ok('H1-' + wide, seen.cut === 0 && seen.wide <= 0 && !seen.gstSaid, 'no GST sentence on a line that pays a bill (' + seen.gstSaid + '); nothing cut or wider than the screen: cut ' + seen.cut + ', wide ' + seen.wide);
      await p.locator(at('bno-choice-matchheld')).click({ timeout: 5000 }).catch(() => {});
      await K.settle(p);
      const after = await facts(p);
      await shot(p, 'held-2-matched-' + wide);
      run.ok('H2-' + wide, !after.words && (await p.locator(at('bno-settles')).count()) > 0 && state.paid.length === 0, 'matched: the question goes, the line says the bill it settles, nothing sent before Post');
      await ctx.close(); }
    { const { ctx, p, state } = await open(run, size, false);
      await openLine(p);
      state.held = true; /* the auditor holds it after the page read the marks */
      await p.locator('[data-bno-post]').first().click({ timeout: 5000 }).catch(() => {});
      await p.waitForSelector(at('bno-held-bill'), { timeout: 8000 }).catch(() => {});
      const seen = await facts(p);
      await shot(p, 'held-3-at-the-press-' + wide);
      run.ok('H3-' + wide, state.paid.length === 0 && /on hold/.test(seen.words) && seen.match && seen.park && seen.cut === 0, 'at the press: nothing sent, the line says why with both ways out: ' + JSON.stringify(seen));
      await ctx.close(); }
    { const { ctx, p, state } = await open(run, size, true, true);
      const older = await p.waitForSelector(at('bank-file'), { timeout: 15000 }).then(() => true, () => false);
      if (older) {
        await p.selectOption('#bk_preset', 'hdfc');
        await p.setInputFiles(at('bank-file'), { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(K.CSV) });
        await K.settle(p);
        if (await p.locator(at('bank-currency')).count()) { await p.fill(at('bank-currency'), 'INR'); await p.click(at('bank-currency-go')); await K.settle(p); }
        await p.getByText('All lines', { exact: true }).first().click({ timeout: 8000 }).catch(() => {});
        await K.settle(p);
        await p.locator('[data-testid="bank-row-s3"] [data-caret]').click({ timeout: 8000 }).catch(() => {});
        await K.settle(p);
      }
      const box = await p.locator(at('bd-held-bill')).count(), buttons = (await p.locator(at('bd-matchheld')).count()) && (await p.locator(at('bd-heldpark')).count());
      await shot(p, 'held-4-older-' + wide);
      run.ok('H4-' + wide, box > 0 && !!buttons && state.paid.length === 0, 'the older drawing: ' + (older ? '' : 'its file box did not show; ') + 'question ' + box + ', both answers ' + !!buttons);
      await ctx.close(); }
  }
  await run.finish();
})().catch((e) => { console.log('WALK stopped: ' + e.stack); process.exit(1); });
