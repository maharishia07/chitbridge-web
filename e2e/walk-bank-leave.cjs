#!/usr/bin/env node
/**
 * e2e/walk-bank-leave.cjs — leaving the Bank windows and the answers under a line: untouched, no question; with something typed or chosen, a question, and Stay keeps it.
 * Ways: X, Escape, the dimmed area, Back, reload, the menu. The answers under a line are on the page itself, so only Back, reload and the menu apply there.
 * Black box, a stand-in api answering inside the page. A window is opened by its own button; the page is loaded again only where it must be.
 *   L1 the rule window from the Bank rules page (also after a condition is added) · L2 the amount window of posting by itself
 *   L3 the Add sheet · L4 the answers under a line on the Bank page · L5 the payments window of one payee, a line unticked
 *   Module paths the page loads at runtime: '/app/cap-bank-written-rules.js' · '/app/cap-bank-rules-post.js' · '/app/cap-bank-sheet.js' · '/app/bank-window.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-leave.cjs [--show]
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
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
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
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

/** the payments window of one payee: the real board over seven made-up payments */
function mountBoard() {
  const items = ['2026-10-05', '2026-10-10', '2026-10-11', '2026-10-12', '2026-10-19', '2026-10-26', '2026-12-25']
    .map((date, i) => ({ key: 'k' + i, ref: 'r' + i, state: 'open', ready: true, blockers: [], why: '', event: { class: 'motor' }, tax: { tax_minor: 0 }, line: { date, narration: 'FUELMART CARD PURCHASE', debit_minor: 10000 } }));
  window.bkCur = () => 'AUD';
  window.CBStatePick.shopCode = async () => 'NSW';
  window.bkFyPack = () => window.CBRegulation.packFor('AU');
  window.bulkChart = () => ({ expense: [{ role: 'motor', name: 'Motor vehicle expenses' }], taxKinds: [{ id: 'std', name: 'GST included' }] });
  window.bkshGuessItem = (key) => ({ item: items.find((one) => one.key === key) || null });
  window.bgrNeedKeys = () => items.map((one) => one.key);
  window.bkshPostLine = async () => {};
  window.bkshAfterPost = async () => {};
  window.bkshSay = () => {};
  BKSH.ctl = { resolveMany() {}, forget() {}, checkpoint: () => () => {}, view: () => ({ results: {} }) };
  const host = document.createElement('div');
  host.id = 'leave_host';
  const main = document.querySelector('.main') || document.body;
  main.textContent = '';
  main.appendChild(host);
  window.bankStmtPaint = () => { host.innerHTML = bgbBoardHtml(items, 'needs'); };
  window.bankStmtPaint();
}

const LINES = '[data-testid="bank-list"].cbl [data-status]', ALL = '[data-testid="bank-summary-all"]', CUR = '[data-testid="bank-currency"]';
const has = async (page, sel) => (await page.locator(sel).count()) > 0;
async function load(page, base) {
  await page.goto(base + '/accounts.html#bank');
  await page.waitForSelector('[data-testid="bank-file"]', { timeout: 15000 });
  await page.selectOption('#bk_preset', 'hdfc');
  await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.waitForSelector([CUR, ALL, LINES].join(', '), { timeout: 10000 });
  if (await has(page, CUR)) { await page.fill(CUR, 'INR'); await page.click('[data-testid="bank-currency-go"]'); }
  await page.waitForSelector([ALL, LINES].join(', '), { timeout: 10000 });
  if (await has(page, ALL)) await page.click(ALL);
  await page.waitForSelector(LINES, { timeout: 8000 });
}

const walk = async (w) => {
  const { page, ctx, base } = w;
  await ctx.route('**/api/**', answer);
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  let browserAsked = 0;
  page.on('dialog', (question) => { if (question.type() === 'beforeunload') browserAsked++; question.accept().catch(() => {}); });
  const pause = () => page.waitForTimeout(250);
  const asked = () => page.waitForSelector('#cb_confirm[open]', { timeout: 2000 }).then(() => true, () => false);
  const stay = () => page.click('#cb_confirm [data-testid="confirm-cancel"]');
  const menu = async () => {
    const at = await page.locator('[data-view]:visible:not([data-view="bank"]):not([data-view="bankrules"])').first().boundingBox();
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2); /* over a window the press lands on the dimmed page */
  };
  const back = async () => { await page.evaluate(() => history.pushState(history.state, '', location.href)); await page.evaluate(() => history.back()); };
  const onPage = { back, menu };
  const ofWindow = (x) => Object.assign({ x: () => page.click(x), escape: () => page.keyboard.press('Escape'), dimmed: () => page.mouse.click(5, 5) }, onPage);

  /** one place: fresh() loads it from nothing and opens it; again() opens it on the same page if it is shut; type() makes the change; value() reads it back */
  async function everyWay({ ways, fresh, again, type, value }) {
    const saw = {};
    await fresh();
    for (const [way, leave] of Object.entries(ways)) {
      await again();
      await leave(); await pause();
      saw[way] = { quiet: !(await has(page, '#cb_confirm[open]')) };
    }
    await fresh();
    let typed = null;
    for (const [way, leave] of Object.entries(ways)) {
      if (typed === null || (await value()) !== typed) { await again(); await type(); typed = await value(); }
      await leave();
      saw[way].question = await asked();
      if (saw[way].question) { await stay(); await pause(); }
      saw[way].kept = saw[way].question && (await value()) === typed;
    }
    await fresh();
    let before = browserAsked;
    await page.reload();
    const quiet = browserAsked === before;
    await fresh();
    await type();
    before = browserAsked;
    await page.reload();
    saw.reload = { quiet, question: browserAsked === before + 1 };
    const bad = Object.entries(saw).filter(([, one]) => !(one.quiet && one.question && one.kept !== false));
    return { ok: bad.length === 0, saw: bad.length ? JSON.stringify(Object.fromEntries(bad)) : 'asked by ' + Object.keys(saw).join(', ') };
  }

  const rulesPage = async () => { await page.goto(base + '/accounts.html#bankrules'); await page.reload(); };
  const windowOn = (opener, field) => {
    const again = async () => {
      if (await page.locator(field).first().isVisible().catch(() => false)) return;
      await page.locator(opener).first().click({ timeout: 8000 });
      await page.locator(field).first().waitFor({ timeout: 8000 });
    };
    return { again, value: () => page.locator(field).first().inputValue({ timeout: 1000 }).catch(() => ''), type: (words) => page.locator(field).first().pressSequentially(words) };
  };

  const rule = windowOn('[data-testid="bkp-new-out"]', '[data-testid="bkw-value1"]');
  const openRule = async () => { await rulesPage(); await rule.again(); };
  await w.step('L1', 'the rule window from the Bank rules page: every way out, and also after a condition is added', async () => {
    const plain = await everyWay({ ways: ofWindow('#acc_sheet .mx'), fresh: openRule, again: rule.again, type: () => rule.type('paper'), value: rule.value });
    await openRule();
    await rule.type('paper');
    await page.click('[data-testid="bkw-add"]'); /* the rows are drawn again with the typed word as painted */
    await page.keyboard.press('Escape');
    const redrawn = await asked();
    if (redrawn) await stay();
    return { ok: plain.ok && redrawn, saw: plain.saw + ' · after adding a condition asked ' + redrawn };
  });

  const amount = windowOn('[data-testid="bkp-post-on"]', '[data-testid="bkp-post-limit"]');
  await w.step('L2', 'the amount window of posting by itself: every way out', () =>
    everyWay({ ways: ofWindow('#acc_sheet .mx'), fresh: async () => { await rulesPage(); await amount.again(); }, again: amount.again, type: () => amount.type('50'), value: amount.value }));

  /** a choice or a few words in the first field of a place */
  const answerIn = (selector) => {
    const field = () => page.locator(selector).first();
    return {
      value: () => field().inputValue({ timeout: 1000 }).catch(() => ''),
      type: async () => {
        if ((await field().evaluate((el) => el.tagName, null, { timeout: 5000 })) === 'SELECT') await field().selectOption({ index: 1 });
        else await field().pressSequentially('paper');
        await pause();
      }
    };
  };
  const openLine = async () => {
    const add = page.locator('[data-testid="bank-add"]:visible');
    if (!(await add.count())) { await page.click('[data-testid="bank-row-s1"] [data-caret]').catch(() => {}); await pause(); }
    if (!(await add.count()) && (await has(page, '[data-act="flowmore"]'))) { await page.locator('[data-act="flowmore"]').first().click(); await pause(); }
  };

  const sheetField = answerIn('#bks_lines select:visible, #bks_lines input[type="text"]:visible, #bks_lines input:not([type]):visible');
  const sheetAgain = async () => {
    if (await page.locator('[data-testid="bank-sheet-lines"]').isVisible().catch(() => false)) return;
    await openLine();
    await page.locator('[data-testid="bank-add"]:visible').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="bank-sheet-lines"] .bd-row', { timeout: 10000 });
  };
  await w.step('L3', 'the Add sheet: every way out', () =>
    everyWay({ ways: ofWindow('#acc_sheet .mx'), fresh: async () => { await load(page, base); await sheetAgain(); }, again: sheetAgain, type: sheetField.type, value: sheetField.value }));

  const lineField = answerIn('[data-testid="bank-list"] select:visible, [data-testid="bank-list"] input[type="text"]:visible:not([data-act="acctfilter"]), [data-testid="bank-list"] input:not([type]):visible:not([data-act="acctfilter"])');
  const lineAgain = async () => { if (!(await has(page, '[data-testid="bank-list"]'))) await load(page, base); await openLine(); };
  await w.step('L4', 'the answers under a line on the Bank page: Back, reload, the menu', () =>
    everyWay({ ways: onPage, fresh: async () => { await rulesPage(); await load(page, base); await openLine(); }, again: lineAgain, type: lineField.type, value: lineField.value }));

  const tick = () => page.locator('[data-testid="bank-group-line"]').first();
  const boardAgain = async () => {
    if (await tick().isVisible().catch(() => false)) return;
    if (!(await has(page, '#leave_host'))) {
      await page.goto(base + '/accounts.html#bank');
      await page.waitForFunction(() => !!window.CBLate, null, { timeout: 15000 });
      await page.evaluate(() => window.CBLate.ready());
      await page.waitForTimeout(500);
      await page.evaluate(mountBoard);
    }
    await page.click('#leave_host [data-testid="bank-group"]');
    await tick().waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
  };
  await w.step('L5', 'the payments window of one payee, a line unticked: every way out', () =>
    everyWay({
      ways: ofWindow('[data-testid="ledger-window-close"]'),
      fresh: async () => { await rulesPage(); await boardAgain(); },
      again: boardAgain,
      type: async () => { await tick().uncheck(); await pause(); },
      value: async () => ((await tick().isVisible().catch(() => false)) ? String(await tick().isChecked()) : '')
    }));

  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-leave', walk);
