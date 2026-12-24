#!/usr/bin/env node
/**
 * e2e/walk-bank-add-posts-one.cjs — BANK LINE › "Add missing" › "Add this line to your books" WRITES ONE DAY-BOOK ENTRY (FIN-132, the guard owed for FIN-117; 25 Dec 2026).
 * Black box, a stand-in api answering inside the page (nothing leaves the runner). The statement has TWO lines missing from the books, so "one entry" is this line's and no other's.
 *   A1 the bank charge's "Add missing" opens the Add sheet on that line alone; nothing is posted before the press
 *   A2 a double press on "Add this line to your books" sends ONE POST to the day book (POST /events and POST /events/batch are both counted): the charge's date, whole amount, class and bank client_ref
 *   A3 the books are read again: the line is in the books, the other line still waits, and still ONE entry was sent
 *   Goes red when: bankAdd (app/cap-bank.js) no longer opens the sheet · the sheet's press posts nothing, twice, or the other line too · the posted entry loses its client_ref
 *   Module paths the page loads at runtime (named here for the trace row): '/app/cap-bank.js' · '/app/cap-bank-sheet.js' · '/app/cap-bank-post.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-add-posts-one.cjs [--show]
 * One line per path: "ID · path · PASS/FAIL (what it saw)".
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;

const OPENING = 12320000;
const CHARGE = { words: 'SMS ALERT CHARGES', date: '2026-09-07', minor: 2360 };
const CSV = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '07/09/26,' + CHARGE.words + ',,07/09/26,23.60,,123176.40', '09/09/26,NEFT-UNKNOWN PARTY XYZ,N123456,09/09/26,,3500.00,126676.40'].join('\n');
const EVENTS = { events: [{ kind: 'expense', words: 'Pay expense', icon: 'receipt', band: 'paid', preview: true, fields: [{ key: 'class', kind: 'pick', pick: 'expense_class', required: true }, { key: 'amount', kind: 'amount' }, { key: 'paid_from', kind: 'pick', pick: 'mode' }, { key: 'date', kind: 'date' }, { key: 'narration', kind: 'text' }] }],
  picks: { mode: ['cash', 'bank', 'upi', 'card'], expense_class: [{ role: 'bank_charges', code: '6090', name: 'Bank charges' }], income_class: [] } };
const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'asset', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null), account('1500', 'Bank', 'bank', 'G-BANK'), account('6090', 'Bank charges', 'bank_charges', null, { nature: 'expense' })];

/** the bank ledger as the books hold it now: empty, then the charge once it was posted */
const bankLedger = (S, range) => books.ledger('1500', 'Bank', S.lines, Object.assign({ opening_minor: OPENING, closing_minor: OPENING - S.lines.length * CHARGE.minor }, range));
/** a posted event joins the ledger, as the api's books would answer the next read */
const post = (S, event) => {
  S.sent.push(event);
  S.lines.push({ date: event.date, what: event.narration, ref: 'MJ/26-27/0030', source: { how_ref: null }, dr_minor: 0, cr_minor: CHARGE.minor });
  return Object.assign({ kind: event.kind }, books.posted({ entry_no: 'MJ/26-27/0030', entry_id: 'e30', posting_date: event.date, doc_date: event.date }));
};
/** the reads the Bank page and the sheet make, by path */
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'INR', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ asked: {}, tax: { registered: false } }), /* not registered: the charge is added whole, no tax question */
  '/api/books/health': () => books.health(),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/events': () => books.eventsAnswer(EVENTS),
  '/api/books/ledger/1500': bankLedger,
  '/api/books/ledger/debtors': (S, range) => books.ledger('debtors', 'Sundry debtors', [], Object.assign({ opening_minor: 0, closing_minor: 0 }, range)),
  '/api/books/bank/rail': (S, range) => Object.assign({ currency: 'INR', me: 'Fixture Shop', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } }, range)
};
const answer = (S) => (r) => {
  const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
  if (write && p === '/api/books/events') return J(r, 200, post(S, r.request().postDataJSON()));
  if (write && p === '/api/books/events/batch') return J(r, 200, { results: r.request().postDataJSON().events.map((event) => post(S, event)) });
  if (write || !READS[p]) return J(r, 200, {});
  return J(r, 200, READS[p](S, { from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14' }));
};

const LINES = '[data-testid="bank-list"].cbl [data-status]', ALL = '[data-testid="bank-summary-all"]', CUR = '[data-testid="bank-currency"]';
const has = async (page, sel) => (await page.locator(sel).count()) > 0;
async function load(page, base) {
  await page.goto(base + '/accounts.html#bank');
  await page.waitForSelector('[data-testid="bank-file"]', { timeout: 20000 });
  await page.selectOption('#bk_preset', 'hdfc');
  await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.waitForSelector([CUR, ALL, LINES].join(', '), { timeout: 15000 });
  if (await has(page, CUR)) { await page.fill(CUR, 'INR'); await page.click('[data-testid="bank-currency-go"]'); }
  await page.waitForSelector([ALL, LINES].join(', '), { timeout: 15000 });
  if (await has(page, ALL)) await page.click(ALL);
  await page.waitForSelector(LINES, { timeout: 10000 });
}
const settle = (page) => page.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 3000 }), { timeout: 3000 })));
const ADD = '[data-testid="bank-add"]', FLOW = '[data-testid="bd-flow"]';
/** open the charge's row (a line may open itself, and it may be the other one) and press its own "Add missing", under "Something else…" while the answer flow draws the line */
async function pressAdd(page) {
  await settle(page);
  if (!(await page.locator(FLOW, { hasText: '23.60' }).count())) { await page.click('[data-testid="bank-row-s0"] [data-caret]'); await settle(page); }
  await page.waitForSelector(FLOW + ', ' + ADD, { timeout: 8000 });
  if (!(await has(page, ADD))) await page.locator('[data-act="flowmore"]').first().click();
  await page.locator(ADD).first().click({ timeout: 8000 });
}
/** answer what the sheet asks of the line ("Yes, this is right") until its Add button is live; at most three questions */
async function answerLine(page) {
  for (let asked = 0; asked < 3 && await page.locator('#bks_add').isDisabled(); asked++) {
    await page.locator('#bks_lines [data-act="tick"], #bks_lines [data-act="inv"][data-v="none"]').first().click({ timeout: 5000 });
    await settle(page);
  }
}
const tidy = (words) => String(words || '').replace(/\s+/g, ' ').trim();
/** the entry sent is the charge: whole (no tax split off), on its own day, as bank charges, carrying the bank line's own reference */
const isCharge = (one) => one.kind === 'expense' && one.class === 'bank_charges' && one.date === CHARGE.date && Math.round(Number(one.amount) * 100) === CHARGE.minor && one.input_tax_minor === undefined && /^bank:\S+/.test(String(one.client_ref));

const walk = async (w) => {
  const { page, ctx, base } = w, S = { sent: [], lines: [] };
  await ctx.route('**/api/**', answer(S));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  await load(page, base);
  await w.step('A1', 'the charge\'s "Add missing" opens the Add sheet on that line alone; nothing is posted yet', async () => {
    await pressAdd(page);
    await page.waitForSelector('[data-testid="bank-sheet-lines"] .bd-row', { timeout: 10000 });
    const rows = (await page.locator('[data-testid="bank-sheet-lines"] .bd-row').allInnerTexts()).map(tidy);
    return { ok: rows.length === 1 && /23\.60/.test(rows[0]) && S.sent.length === 0, saw: rows.length + ' line(s): ' + rows.join(' // ').slice(0, 160) + ' · sent ' + S.sent.length };
  });
  await w.step('A2', 'a double press on "Add this line to your books" sends ONE entry: the charge, whole, with its bank client_ref', async () => {
    await answerLine(page);
    const label = tidy(await page.locator('#bks_add').innerText());
    await page.locator('#bks_add').dblclick({ timeout: 5000 });
    await page.waitForFunction(() => /added to your books/i.test((document.querySelector('#bks_say') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
    await settle(page);
    return { ok: label === 'Add this line to your books' && S.sent.length === 1 && isCharge(S.sent[0]), saw: '"' + label + '" · sent ' + JSON.stringify(S.sent) + ' · says "' + tidy(await page.locator('#bks_say').innerText().catch(() => '')) + '"' };
  });
  await w.step('A3', 'the books are read again: the charge is in the books, the other line still waits, still ONE entry', async () => {
    await page.keyboard.press('Escape');
    const inBooks = '[data-status="matched"], [data-status="accepted"], [data-status="settled"]', waits = '[data-status="suggested"], [data-status="bank-only"], [data-status="check"]';
    await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, inBooks, { timeout: 8000 }).catch(() => {});
    const done = await page.locator(inBooks).count(), left = await page.locator(waits).count();
    return { ok: done === 1 && left === 1 && S.sent.length === 1, saw: 'in the books ' + done + ' · waiting ' + left + ' · sent ' + S.sent.length };
  });
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-add-posts-one', walk);
