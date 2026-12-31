/* e2e/lib/rule-walk.cjs — what the two "bank rules" walks share: a stand-in api inside the page (nothing leaves the runner), a statement with two
 * lines of one kind (a charge) and one of another, and the ways to the rule window a bank line opens.
 * CALLED BY e2e/walk-bank-written-rules.cjs · e2e/walk-bank-rules-page.cjs */
'use strict';
const W = require('./walk.cjs');
const C = require('./contract.cjs');
const books = require('./books-api.cjs');
const J = C.json;

const CSV = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '07/09/26,SMS ALERT CHARGES Q1,,07/09/26,23.60,,123176.40', '08/09/26,SMS ALERT CHARGES Q2,,08/09/26,23.60,,123152.80', '09/09/26,NEFT-UNKNOWN PARTY XYZ,N123456,09/09/26,,3500.00,126652.80'].join('\n');
const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'asset', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null), account('1500', 'Bank', 'bank', 'G-BANK'), account('6090', 'Bank charges', 'bank_charges', null, { nature: 'expense' }),
  account('6200', 'Rent', 'rent', null, { nature: 'expense' })];
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'INR', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ asked: {}, tax: { registered: false } }),
  '/api/books/health': () => books.health(),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/ledger/1500': (S, range) => books.ledger('1500', 'Bank', [], Object.assign({ opening_minor: 12320000, closing_minor: 12320000 }, range)),
  '/api/books/ledger/debtors': (S, range) => books.ledger('debtors', 'Sundry debtors', [], Object.assign({ opening_minor: 0, closing_minor: 0 }, range)),
  '/api/books/bank/rail': (S, range) => Object.assign({ currency: 'INR', me: 'Fixture Shop', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } }, range),
  '/api/books/bank/transfers': () => ({ accounts: [{ code: '1500', name: 'Business bank account' }, { code: '1501', name: 'Savings account' }], moves: [], more: false }),
  '/api/books/bank/rules': (S) => ({ kept: true, rules: S.learned || [],total: 0, page: 1, limit: 200, conditions_kept: S.on, conditions: S.written, posting: !!S.posting })
};
const answer = (S) => (r) => {
  const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
  if (write && p === '/api/books/bank/rules') {
    const body = r.request().postDataJSON() || {};
    S.sent.push(body);
    (body.conditions || []).forEach((one) => {
      if (one.act === 'on' || one.act === 'off') { S.written = S.written.map((row) => (row.id === one.id ? Object.assign({}, row, { on: one.act === 'on' }) : row)); return; } /* switched, not gone */
      S.written = S.written.filter((row) => row.id !== one.id);
      if (one.act === 'save') S.written.push({ id: one.id, side: one.side, when: one.when, answer: one.answer, pack: one.pack, on: true, at: '2026-12-14T00:00:00Z', by_name: 'Fixture Owner' });
    });
    return J(r, 201, { rules: [], conditions: S.written, written: 1 });
  }
  if (write && /^\/api\/books\/events/.test(p)) S.posted.push(p);
  if (write || !READS[p]) return J(r, 200, {});
  return J(r, 200, READS[p](S, { from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14' }));
};

const LINES = '[data-testid="bank-list"].cbl [data-status]', ALL = '[data-testid="bank-summary-all"]', CUR = '[data-testid="bank-currency"]';
const RULE = '[data-testid="bank-rule"]', ROW = (n) => '[data-testid="bank-row-s' + n + '"]';
const RULE_ROW = { id: 'a0000000-0000-4000-8000-000000000009', side: 'out', on: true, general: false, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'sms alert' }] }, answer: { type: 'expense', class: 'bank_charges' } };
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
const tidy = (words) => String(words || '').replace(/\s+/g, ' ').trim();
const asked = (page) => page.waitForSelector('#cb_confirm[open]', { timeout: 4000 }).then(() => true, () => false);
/** open a line's row and bring its own actions into view (under "Something else…" while the answer flow draws the line) */
async function openRow(page, n) {
  await settle(page);
  if (!(await page.locator(RULE + ':visible').count())) { await page.click(ROW(n) + ' [data-caret]').catch(() => {}); await settle(page); }
  if (!(await page.locator(RULE + ':visible').count()) && (await has(page, '[data-act="flowmore"]'))) { await page.locator('[data-act="flowmore"]').first().click(); await settle(page); }
}
/** the stand-in and the signed-in owner, then the Bank page with the statement read → what the stand-in keeps (sent, posted, written) */
async function open(w, on) {
  const { page, ctx, base } = w, S = { sent: [], posted: [], written: [], on };
  await ctx.route('**/api/**', answer(S));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  await ctx.addInitScript(() => { const read = Storage.prototype.getItem; Storage.prototype.getItem = function (key) { return String(key).endsWith(':bkrl:view') ? '"rule"' : read.call(this, key); }; }); /* 31 Dec: By ledger is seen first; these paths press the By rule list */
  await load(page, base);
  return S;
}
/** the rule window the first line opens, from a page loaded afresh */
async function openRuleWindow(w) {
  const { page } = w;
  await page.reload();
  await load(page, w.base);
  await openRow(page, 0);
  await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
  await page.waitForSelector('[data-testid="bkw-window"]', { timeout: 8000 });
}

/** press Save and wait for what it sends: the form first walks the new rule against the rules already there, so the page is idle before anything is sent */
async function saveAndSent(page, state, count) {
  const until = state.sent.length + count;
  await page.click('[data-testid="bkw-save"]');
  for (let tries = 0; tries < 100 && state.sent.length < until; tries++) await page.waitForTimeout(100);
  await settle(page);
}

module.exports = { CSV, CUR, RULE, RULE_ROW, has, load, settle, tidy, asked, openRow, open, openRuleWindow, saveAndSent };
