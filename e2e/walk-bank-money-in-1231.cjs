#!/usr/bin/env node
/**
 * e2e/walk-bank-money-in-1231.cjs - a plain deposit answered "4000 Sales" or "3000 Owner capital" on the one-screen Bank page (31 Dec 2026), and the question when the money already stands elsewhere.
 * Black box, a stand-in api answering inside the page: it proves what the page ASKS, SHOWS and SENDS; the holds themselves are proved on a real database (api tests/bank-money-in.realstack.cjs).
 *   HAND  card takings open 330.00; deposits 327.00 (card less 3.00 fee), 220.00 (cash), 660.00 (an open invoice), 5,000.00 (the owner).
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-money-in-1231.cjs [--show]
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;

const CSV = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '07/12/26,DEPOSIT 0001,,07/12/26,,327.00,10327.00', '08/12/26,DEPOSIT 0002,,08/12/26,,220.00,10547.00', '09/12/26,DEPOSIT 0003,,09/12/26,,660.00,11207.00', '10/12/26,DEPOSIT 0004,,10/12/26,,5000.00,16207.00'].join('\n');
const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'asset', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null), account('1500', 'Bank', 'bank', 'G-BANK'), account('1520', 'Card clearing', 'card', null), account('1000', 'Cash in hand', 'cash', null),
  account('3000', 'Owner capital', 'capital', null, { nature: 'equity' }), account('4000', 'Sales', 'sales', null, { nature: 'income' }), account('2100', 'GST collected', 'gst_collected', null, { nature: 'liability' })];
const HELD = { 32700: 'part_of_takings', 22000: 'move_cash', 66000: 'match_invoice' };
const existing = (way, minor) => [Object.assign({ way, count: 1, entry_id: '11111111-1111-4111-8111-111111111111', entry_no: { match_invoice: 'INV-7', move_cash: '1000 Cash in hand' }[way] || '1520 Card clearing', posting_date: '2026-12-06', amount_minor: way === 'part_of_takings' ? 33000 : minor, currency: 'AUD' }, way === 'part_of_takings' ? { total_minor: 33000 } : {})];
const file = { id: 'f1', account_id: 'acc-1500', period_from: '2026-12-07', period_to: '2026-12-10', currency: 'AUD', name: 'statement.csv', size: CSV.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, added_at: '2026-12-31T00:00:00Z', reads: 0 };
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country_code: 'AU', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ country: 'AU', asked: { basis: 'cash' }, tax: { registered: true, input_credit: true }, takes_drawings: true }),
  '/api/books/health': () => Object.assign(books.health(), { currency: 'AUD', country: { country: { code: 'AU' } } }),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/ledger/1500': (range) => books.ledger('1500', 'Bank', [], Object.assign({ opening_minor: 1000000, closing_minor: 1000000 }, range)),
  '/api/books/bank/rail': (range) => ({ currency: 'AUD', from: range.from, to: range.to, me: 'Fixture Shop', books: { parties: [], open_items: [], card_sales: [{ code: '1520', open_minor: 33000 }] }, rail_chits: [], parties: [], may: { ask: { ok: true } } }),
  '/api/books/bank/statement-files': () => ({ currency: 'AUD', today: '2026-12-31', months: ['2026-12'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells: [], files: [file], total: 1, next: null, older: 0 }),
  '/api/books/bank/rules': () => ({ kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: true, conditions: [], posting: false })
};
const minorOf = (body) => Math.round(Number(body.amount) * 100) + Number(body.output_tax_minor || 0) || Number(body.amount_minor || 0);
const answer = (S) => (r) => {
  const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET', body = write ? r.request().postDataJSON() || {} : {};
  if (p === '/api/books/bank/statement-files/f1/file') return r.fulfill({ status: 200, contentType: 'text/csv', body: CSV });
  if (write && p === '/api/books/preview') return J(r, 200, { ok: true, balanced: true, lines: [], refusals: [] });
  if (write && /^\/api\/books\/events(\/batch)?$/.test(p)) {
    const one = (sent) => {
      S.sent.push(sent);
      const way = sent.kind === 'bank_sale' && !sent.another_than && HELD[minorOf(sent)];
      return way ? { ok: false, code: 'BANK_MONEY_STANDS', error: 'held', why: 'held', existing: existing(way, minorOf(sent)) } : { ok: true, entry_id: 'e' + S.sent.length, entry_no: 'SV/26-27/000' + S.sent.length };
    };
    if (/batch$/.test(p)) return J(r, 200, { results: (body.events || []).map((sent, index) => Object.assign({ index }, one(sent))) });
    const said = one(body);
    return J(r, said.ok ? 200 : 409, said);
  }
  if (write || !READS[p]) return J(r, 200, {});
  return J(r, 200, READS[p]({ from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-31' }));
};
const tidy = (words) => String(words || '').replace(/\s+/g, ' ').trim();
const ASK = '[data-testid="bkt-ask"]';
const SALES = '4000 · Sales', OWNER = "3000 · Owner's capital";

const walk = async (w) => {
  const { page, ctx, base } = w, S = { sent: [] };
  await ctx.route('**/api/**', answer(S));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, JSON.stringify(Object.assign(JSON.parse(W.session('Fixture Owner', 'Fixture Shop')), { country: 'AU', currency: 'AUD' })));
  await page.setViewportSize({ width: 1138, height: 800 });
  const shot = (name) => page.screenshot({ path: 'e2e/shots/money-in-' + name + '.png', fullPage: true });
  const body = async () => tidy(await page.locator('#bk_body').innerText().catch(() => ''));
  /** the line of this narration opened, the ledger chosen in its dropdown */
  const choose = async (narration, ledger) => {
    await page.locator('[data-testid="bno-row"]').filter({ hasText: narration }).first().click();
    await page.locator('[data-testid="bno-account"]').first().click();
    await page.getByText(ledger, { exact: true }).last().click();
    await page.waitForTimeout(700);
  };
  const press = async (testid) => { await page.locator('[data-testid="' + testid + '"]').first().click(); await page.waitForTimeout(1200); };

  await w.step('M0', 'the statement kept is read and its four deposits stand on the Bank page', async () => {
    await page.goto(base + '/accounts.html#bank-one/1500/2026-12');
    await page.waitForSelector('[data-testid="bno-row"]', { timeout: 30000 }).catch(async () => { throw new Error('no rows, at ' + (await body()).slice(0, 300)); });
    const rows = await page.locator('[data-testid="bno-row"]').count();
    return { ok: rows === 4, saw: 'rows ' + rows };
  });
  await w.step('M1', 'a plain deposit: the dropdown offers Sales and Owner capital first, with their numbers', async () => {
    await page.locator('[data-testid="bno-row"]').filter({ hasText: 'DEPOSIT 0001' }).first().click();
    await page.locator('[data-testid="bno-account"]').first().click();
    await page.waitForTimeout(400);
    const seen = [await page.getByText(SALES, { exact: true }).count(), await page.getByText(OWNER, { exact: true }).count()];
    await shot('1-choices');
    await page.keyboard.press('Escape');
    return { ok: seen.every((n) => n > 0), saw: JSON.stringify(seen) };
  });
  await w.step('M2', 'answered Sales: the box shows the entry, and whether the page asks "already in your till?" for a plain deposit', async () => {
    await page.reload(); await page.waitForSelector('[data-testid="bno-row"]', { timeout: 30000 });
    await choose('DEPOSIT 0001', SALES);
    await shot('2-sales-box');
    const said = tidy(await page.locator('[data-testid="bno-entry"]').first().innerText().catch(() => '')), till = tidy(await page.locator('[data-testid="bno-till"]').first().innerText().catch(() => ''));
    w.note('M2n', 'the till question and the tax tick as drawn', 'till "' + till + '" · entry: ' + said.slice(0, 250));
    return { ok: /297\.27/.test(said) && /29\.73/.test(said) && !/card takings/i.test(said), saw: said.slice(0, 250) };
  });
  await w.step('M3', 'Post on 327.00 with 330.00 of card takings open: the question names 330.00, with its two ways', async () => {
    await press('bno-post');
    const ask = tidy(await page.locator(ASK).innerText().catch(() => ''));
    await shot('3-part-of-takings');
    return { ok: /Card takings of .*330\.00 are not banked yet\. Is this deposit part of them\?/.test(ask) && /Yes, clear them/.test(ask) && /No, this is other money/.test(ask), saw: ask || (await body()).slice(0, 300) };
  });
  await w.step('M4', '"Yes, clear them": the line becomes the card money paid in, no GST on it', async () => {
    await press('bkt-way');
    const said = tidy(await page.locator('[data-testid="bno-entry"]').first().innerText().catch(() => ''));
    await shot('4-cleared');
    return { ok: /1520 · Card clearing/.test(said) && !/GST collected/.test(said), saw: said.slice(0, 400) };
  });
  await w.step('M5', 'Post: one move from card to bank of 327.00 (no fee is taken by this door; 3.00 stays on card clearing)', async () => {
    await press('bno-post');
    const last = S.sent[S.sent.length - 1] || {};
    await shot('5-posted');
    return { ok: last.kind === 'contra' && last.from === 'card' && last.to === 'bank' && Number(last.amount) === 327, saw: JSON.stringify(last) };
  });
  await w.step('M6', '220.00 answered Sales: held for cash in hand; "Yes, move it" sends a move from cash, not a sale', async () => {
    await page.goto('about:blank'); /* after a press the next line opens by itself: start this one from a fresh page */
    await page.goto(base + '/accounts.html#bank-one/1500/2026-12');
    await page.waitForSelector('[data-testid="bno-row"]', { timeout: 30000 });
    await choose('DEPOSIT 0002', SALES);
    await press('bno-post');
    const ask = tidy(await page.locator(ASK).innerText().catch(() => ''));
    await shot('6-cash');
    await press('bkt-way');
    await press('bno-post');
    const last = S.sent[S.sent.length - 1] || {};
    return { ok: /cash in hand/.test(ask) && last.kind === 'contra' && last.from === 'cash', saw: JSON.stringify({ ask, last }) };
  });
  await w.step('M7', '660.00 answered Sales: held for an open invoice; "No, this is other money" posts it once with the answer', async () => {
    await choose('DEPOSIT 0003', SALES);
    await press('bno-post');
    const ask = tidy(await page.locator(ASK).innerText().catch(() => ''));
    await shot('7-invoice');
    const before = S.sent.length;
    await press('bkt-another');
    const last = S.sent[S.sent.length - 1] || {};
    return { ok: /open invoice/.test(ask) && /Match the invoice/.test(ask) && S.sent.length === before + 1 && (last.another_than || []).length === 1 && /DEPOSIT 0003/.test(last.narration), saw: JSON.stringify({ ask, last }) };
  });
  await w.step('M8', '5,000.00 answered Owner capital: "to stay, or a loan?" is asked; Post sends the owner\'s money', async () => {
    await choose('DEPOSIT 0004', OWNER);
    const stay = tidy(await page.locator('[data-testid="bno-stay"]').innerText().catch(() => ''));
    await shot('8-owner');
    await press('bno-post');
    const last = S.sent[S.sent.length - 1] || {};
    return { ok: /stay in the business, or is it a loan/.test(stay) && last.kind === 'capital' && !last.output_tax_minor, saw: JSON.stringify({ stay, last }) };
  });
  for (const [name, narration, ledger, id] of [['P1', 'DEPOSIT 0001', SALES, 'part-of-takings'], ['P2', 'DEPOSIT 0003', SALES, 'invoice'], ['P3', 'DEPOSIT 0004', OWNER, 'owner']]) {
    await w.step(name, 'on a phone (390 wide): ' + id + ' is asked inside the screen', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('about:blank');
      await page.goto(base + '/accounts.html#bank-one/1500/2026-12');
      await page.waitForSelector('[data-testid="bno-row"]', { timeout: 30000 });
      await choose(narration, ledger);
      if (name !== 'P3') await press('bno-post');
      const shown = await page.locator(name === 'P3' ? '[data-testid="bno-stay"]' : ASK).count();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await shot('phone-' + id);
      return { ok: shown > 0 && wide <= 1, saw: JSON.stringify({ shown, wide }) };
    });
  }
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1138, height: 800 } };
W.run('bank-money-in-1231', walk);
