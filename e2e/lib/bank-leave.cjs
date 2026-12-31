/* e2e/lib/bank-leave.cjs — what the two "leaving the Bank" walks share: the stand-in api with a two-line statement, and everyWay(), which leaves one place by each way untouched and then with a change.
 * The menu is a way out of a page only: a window is modal and covers it, so a press there is the press on the dimmed page, already a way of its own.
 * CALLED BY e2e/walk-bank-leave.cjs · e2e/walk-bank-leave-lines.cjs */
'use strict';
const W = require('./walk.cjs');
const C = require('./contract.cjs');
const books = require('./books-api.cjs');
const J = C.json;

const CSV = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '07/09/26,SMS ALERT CHARGES Q1,,07/09/26,23.60,,123176.40', '09/09/26,NEFT-UNKNOWN PARTY XYZ,N123456,09/09/26,,3500.00,126676.40'].join('\n');
const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'asset', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null), account('1500', 'Bank', 'bank', 'G-BANK'), account('6090', 'Bank charges', 'bank_charges', null, { nature: 'expense' })];
const RULE_KEPT = { id: 'a0000000-0000-4000-8000-000000000009', side: 'out', on: true, general: false, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'sms alert' }] }, answer: { type: 'expense', class: 'bank_charges' } };
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'INR', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ asked: {}, tax: { registered: false } }),
  '/api/books/health': () => books.health(),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ can_rename: false, accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/events': () => books.eventsAnswer({ events: [], picks: { mode: ['cash', 'bank'], expense_class: [{ role: 'bank_charges', code: '6090', name: 'Bank charges' }], income_class: [] } }),
  '/api/books/ledger/1500': (range) => books.ledger('1500', 'Bank', [], Object.assign({ opening_minor: 12320000, closing_minor: 12320000 }, range)),
  '/api/books/ledger/debtors': (range) => books.ledger('debtors', 'Sundry debtors', [], Object.assign({ opening_minor: 0, closing_minor: 0 }, range)),
  '/api/books/bank/rail': (range) => Object.assign({ currency: 'INR', me: 'Fixture Shop', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } }, range),
  '/api/books/bank/rules': () => ({ kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: true, conditions: [RULE_KEPT], posting: true })
};
const answer = (r) => {
  const u = new URL(r.request().url()), p = u.pathname;
  if (r.request().method() !== 'GET' || !READS[p]) return J(r, 200, {});
  return J(r, 200, READS[p]({ from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14' }));
};

const LINES = '[data-testid="bank-list"].cbl [data-status]', ALL = '[data-testid="bank-summary-all"]', CUR = '[data-testid="bank-currency"]';

/** → { has, settle, fresh(hash), load(), asked, stay, ofWindow(x), onPage, everyWay } for one walk's page */
async function start(w) {
  const { page, ctx, base } = w;
  await ctx.route('**/api/**', answer);
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  let browserAsked = 0, loads = 0;
  page.on('dialog', (question) => { if (question.type() === 'beforeunload') browserAsked++; question.accept().catch(() => {}); });
  const has = async (sel) => (await page.locator(sel).count()) > 0;
  const settle = () => page.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 1000 }), { timeout: 1000 })));
  const waiting = new Set();
  page.on('request', (r) => { if (r.url().includes('/api/')) waiting.add(r); });
  for (const end of ['requestfinished', 'requestfailed']) page.on(end, (r) => waiting.delete(r));
  /** one load of the page on a place: a new address each time, so the browser does not merely move within the page; what the last load kept on the device is put away, so every load is a first one */
  const fresh = async (hash) => {
    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (_) {} }).catch(() => {});
    await page.goto(base + '/accounts.html?n=' + (++loads) + hash, { waitUntil: 'domcontentloaded', timeout: 15000 });
  };
  const unanswered = () => [...waiting].map((r) => r.method() + ' ' + new URL(r.url()).pathname).slice(0, 6).join(' · ');
  const load = async () => {
    await fresh('#bank');
    await page.waitForSelector('[data-testid="bank-file"]', { timeout: 15000 });
    await page.selectOption('#bk_preset', 'hdfc');
    await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await page.waitForSelector([CUR, ALL, LINES].join(', '), { timeout: 10000 });
    if (await has(CUR)) { await page.fill(CUR, 'INR'); await page.click('[data-testid="bank-currency-go"]'); }
    await page.waitForSelector([ALL, LINES].join(', '), { timeout: 10000 });
    if (await has(ALL)) await page.click(ALL);
    await page.waitForSelector(LINES, { timeout: 8000 });
  };
  const asked = () => page.waitForSelector('#cb_confirm[open]', { timeout: 2000 }).then(() => true, () => false);
  const stay = async () => { await page.click('#cb_confirm [data-testid="confirm-cancel"]'); await page.waitForSelector('#cb_confirm[open]', { state: 'detached', timeout: 2000 }).catch(() => {}); };
  const back = async () => { await page.evaluate(() => history.pushState(history.state, '', location.href)); await page.evaluate(() => history.back()); };
  const menu = async () => { await page.locator('[data-view]:visible:not([data-view="bank"]):not([data-view="bankrules"])').first().click({ timeout: 4000 }); };
  /** a person presses where the menu stands while a window covers it: the press lands on the dimmed page */
  const pressMenu = async () => { const box = await page.locator('[data-view]:visible:not([data-view="bank"]):not([data-view="bankrules"])').first().boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
  const onPage = { back, menu };
  const ofWindow = (x) => ({ x: () => page.click(x, { timeout: 4000 }), escape: () => page.keyboard.press('Escape'), dimmed: () => page.mouse.click(5, 5), back });

  /** one place: open() loads it from nothing and opens it; again() opens it on the same page if it is shut; type() makes the change; value() reads it back; shut (a selector) is what a closing window takes away */
  async function everyWay({ ways, open, again, type, value, shut }) {
    const saw = {};
    await open();
    for (const [way, leave] of Object.entries(ways)) {
      await again();
      await leave();
      if (shut) await page.waitForSelector(shut, { state: 'hidden', timeout: 2000 }).catch(() => {});
      else await settle();
      saw[way] = { quiet: !(await has('#cb_confirm[open]')) };
    }
    await open();
    let typed = null;
    for (const [way, leave] of Object.entries(ways)) {
      if (typed === null || (await value()) !== typed) { await again(); await type(); typed = await value(); }
      await leave();
      saw[way].question = await asked();
      if (saw[way].question) await stay();
      saw[way].kept = saw[way].question && (await value()) === typed;
    }
    await open();
    let before = browserAsked;
    await page.reload();
    const quiet = browserAsked === before;
    await open();
    await type();
    before = browserAsked;
    await page.reload();
    saw.reload = { quiet, question: browserAsked === before + 1 };
    const bad = Object.entries(saw).filter(([, one]) => !(one.quiet && one.question && one.kept !== false));
    return { ok: bad.length === 0, saw: bad.length ? JSON.stringify(Object.fromEntries(bad)) : 'asked by ' + Object.keys(saw).join(', ') };
  }
  return { has, settle, fresh, load, asked, stay, ofWindow, onPage, pressMenu, everyWay, unanswered };
}
module.exports = { start };
