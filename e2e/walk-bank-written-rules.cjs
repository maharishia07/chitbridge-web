#!/usr/bin/env node
/**
 * e2e/walk-bank-written-rules.cjs — requirement 10 (27 Dec 2026): "Make a rule" from a bank line, the list of rules, suggesting only.
 * Black box, a stand-in api answering inside the page (nothing leaves the runner). Two lines of one kind (a charge) and one of another.
 *   R1 a line offers "Make a rule"; the form is filled from the line's words
 *   R2 saving sends ONE rule with its conditions and answer, and NO entry
 *   R3 the lines are proposed again: both charges say "your rule", the other line does not; nothing was posted
 *   R4 the list shows the rule; Forget sends forget and the list is gone
 *   R5 with the server's switch off there is no "Make a rule"
 *   Module paths the page loads at runtime: '/app/cap-bank-written-rules.js' · '/app/cap-bank-rules.js' · '/engine/bank-recon-match.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-written-rules.cjs [--show]
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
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
  '/api/books/events': () => books.eventsAnswer({ events: [], picks: { mode: ['cash', 'bank'], expense_class: [{ role: 'bank_charges', code: '6090', name: 'Bank charges' }], income_class: [] } }),
  '/api/books/ledger/1500': (S, range) => books.ledger('1500', 'Bank', [], Object.assign({ opening_minor: 12320000, closing_minor: 12320000 }, range)),
  '/api/books/ledger/debtors': (S, range) => books.ledger('debtors', 'Sundry debtors', [], Object.assign({ opening_minor: 0, closing_minor: 0 }, range)),
  '/api/books/bank/rail': (S, range) => Object.assign({ currency: 'INR', me: 'Fixture Shop', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } }, range),
  '/api/books/bank/rules': (S) => ({ kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: S.on, conditions: S.written, posting: !!S.posting })
};
const answer = (S) => (r) => {
  const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
  if (write && p === '/api/books/bank/rules') {
    const body = r.request().postDataJSON() || {};
    S.sent.push(body);
    (body.conditions || []).forEach((one) => {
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
/** open a line's row and bring its own actions into view (under "Something else…" while the answer flow draws the line) */
async function openRow(page, n) {
  await settle(page);
  if (!(await page.locator(RULE + ':visible').count())) { await page.click(ROW(n) + ' [data-caret]').catch(() => {}); await settle(page); }
  if (!(await page.locator(RULE + ':visible').count()) && (await has(page, '[data-act="flowmore"]'))) { await page.locator('[data-act="flowmore"]').first().click(); await settle(page); }
}
const open = async (w, on) => {
  const { page, ctx, base } = w, S = { sent: [], posted: [], written: [], on };
  await ctx.route('**/api/**', answer(S));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  await load(page, base);
  return S;
};

const walk = async (w) => {
  const { page } = w, S = await open(w, true);
  await w.step('R1', 'a line offers "Make a rule"; the form is filled from its words', async () => {
    await openRow(page, 0);
    await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="bkw-window"]', { timeout: 8000 });
    const words = await page.inputValue('[data-testid="bkw-value1"]');
    return { ok: /sms|alert/.test(words), saw: 'words "' + words + '"' };
  });
  await w.step('R1b', 'the account list: ledger numbers as the page writes them, in number order under each kind; the tax kind is asked, registered or not', async () => {
    const groups = await page.evaluate(() => [...document.querySelectorAll('[data-testid="bkw-post"] optgroup')].map((g) => [g.label, [...g.children].map((o) => o.textContent)]));
    const listed = groups.reduce((list, group) => list.concat(group[1]), []);
    const inOrder = groups.every((group) => { const numbers = group[1].map((text) => (text.match(/^(\d+) · /) || [])[1]).filter(Boolean).map(Number); return numbers.every((n, i) => !i || numbers[i - 1] <= n); });
    const ok = listed.includes('6090 · Bank charges') && inOrder && (await has(page, '[data-testid="bkw-tax"]'));
    return { ok, saw: JSON.stringify(groups).slice(0, 400) };
  });
  await w.step('R2','saving sends ONE rule with its conditions and answer, and no entry', async () => {
    await page.fill('[data-testid="bkw-value1"]', 'sms alert');
    const choice = await page.locator('[data-testid="bkw-post"] option', { hasText: 'Bank charges' }).first().getAttribute('value');
    await page.selectOption('[data-testid="bkw-post"]', choice);
    if (await has(page, '[data-testid="bkw-tax"]')) await page.selectOption('[data-testid="bkw-tax"]', { index: 1 });
    await page.click('[data-testid="bkw-save"]');
    await settle(page);
    const rule = ((S.sent[0] || {}).conditions || [])[0] || {};
    const ok = S.sent.length === 1 && rule.act === 'save' && rule.side === 'out' && rule.when.text.length === 1 && rule.when.text[0].value === 'sms alert' && rule.answer.type === 'expense' && S.posted.length === 0;
    return { ok, saw: JSON.stringify(S.sent).slice(0, 300) + ' · entries sent ' + S.posted.length };
  });
  await w.step('R3', 'both charges now say "your rule"; the other line does not; nothing posted', async () => {
    await settle(page);
    const why = await page.evaluate(() => (BANK_PAGE.rows || []).map((row) => (row.sugg && row.sugg.why) || ''));
    const byRule = why.filter((text) => /your rule "sms alert"/.test(text)).length;
    return { ok: byRule === 2 && S.posted.length === 0, saw: why.join(' // ').slice(0, 300) };
  });
  await w.step('R4', 'the list shows the rule; Forget sends forget and the list is gone', async () => {
    await openRow(page, 0);
    await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="bkw-list"]', { timeout: 8000 });
    const shown = tidy(await page.locator('[data-testid="bkw-list"]').innerText());
    await page.click('[data-testid="bkw-forget"]');
    await page.waitForSelector('[data-testid="bkw-list"]', { state: 'detached', timeout: 8000 });
    const last = ((S.sent[S.sent.length - 1] || {}).conditions || [])[0] || {};
    return { ok: /sms alert/.test(shown) && last.act === 'forget' && S.written.length === 0, saw: shown.slice(0, 160) + ' · last ' + last.act };
  });
  await w.step('R5', 'with the server switch off there is no "Make a rule"', async () => {
    S.on = false;
    await page.reload();
    await load(page, w.base);
    await openRow(page, 0);
    const offered = await page.locator(RULE).count();
    return { ok: offered === 0, saw: 'Make a rule: ' + offered };
  });
  await w.step('R6', 'a business not registered is asked the tax kind too, and the rule is not saved without it', async () => {
    S.on = true;
    await page.reload();
    await load(page, w.base);
    await openRow(page, 0);
    await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="bkw-window"]', { timeout: 8000 });
    const sent = S.sent.length;
    await page.selectOption('[data-testid="bkw-post"]', { label: '6090 · Bank charges' });
    await page.click('[data-testid="bkw-save"]');
    await settle(page);
    return { ok: (await has(page, '[data-testid="bkw-tax"]')) && S.sent.length === sent, saw: 'rules sent ' + (S.sent.length - sent) };
  });
  const asked = () => page.waitForSelector('#cb_confirm[open]', { timeout: 4000 }).then(() => true, () => false);
  const openRuleWindow = async () => {
    await page.reload();
    await load(page, w.base);
    await openRow(page, 0);
    await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="bkw-window"]', { timeout: 8000 });
  };
  let browserAsked = 0;
  page.on('dialog', (question) => { if (question.type() === 'beforeunload') browserAsked++; question.accept().catch(() => {}); }); /* the browser's own leave question while a typed word stands: counted, and the walk says leave */
  await w.step('R7','the rule window: untouched it closes without a question; typed words are asked about first, and Stay keeps them', async () => {
    await openRuleWindow();
    await page.keyboard.press('Escape'); await settle(page);
    const quiet = !(await has(page, '#cb_confirm[open]')) && !(await page.locator('[data-testid="bkw-window"]:visible').count());
    await openRuleWindow();
    await page.locator('[data-testid="bkw-value1"]').fill('paper');
    await page.keyboard.press('Escape');
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    const kept = await page.inputValue('[data-testid="bkw-value1"]').catch(() => '');
    return { ok: quiet && question && kept === 'paper', saw: JSON.stringify({ quiet, question, kept }) };
  });
  await w.step('R10', 'the rule window left by X, by the dimmed area, by Back and by a reload: untouched it does not ask, with typed words it asks', async () => {
    const ways = {
      x: () => page.click('#acc_sheet .mx'),
      dimmed: () => page.mouse.click(10, 10),
      back: async () => { await page.evaluate(() => history.pushState(history.state, '', location.href)); await page.evaluate(() => history.back()); } /* one step of the person's own to come back from */
    };
    const saw = {};
    for (const [way, leave] of Object.entries(ways)) {
      await openRuleWindow();
      await leave(); await settle(page);
      const quiet = !(await has(page, '#cb_confirm[open]'));
      await openRuleWindow();
      const stood = await page.inputValue('[data-testid="bkw-value1"]');
      await page.locator('[data-testid="bkw-value1"]').pressSequentially(' paper');
      const typed = await page.inputValue('[data-testid="bkw-value1"]'); /* the field is filled already: the words go in where the cursor stands, not always at the end */
      await leave();
      const question = await asked();
      if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
      const kept = typed !== stood && typed.includes('paper') && (await page.inputValue('[data-testid="bkw-value1"]').catch(() => '')) === typed;
      saw[way] = { quiet, question, kept };
    }
    await openRuleWindow();
    let before = browserAsked;
    await page.reload();
    const quiet = browserAsked === before;
    await load(page, w.base);
    await openRuleWindow();
    await page.locator('[data-testid="bkw-value1"]').pressSequentially(' paper');
    before = browserAsked;
    await page.reload();
    saw.reload = { quiet, question: browserAsked === before + 1 };
    return { ok: Object.values(saw).every((one) => one.quiet && one.question && one.kept !== false), saw: JSON.stringify(saw) };
  });
  await w.step('R8', 'the statement currency: left as painted the side menu just goes; changed, it asks', async () => {
    const elsewhere = () => page.locator('[data-view]:visible:not([data-view="bank"])').first();
    const toCurrencyAsk = async () => {
      await page.evaluate(() => localStorage.clear());
      await page.goto(w.base + '/accounts.html#bank');
      await page.reload();
      await page.waitForSelector('[data-testid="bank-file"]', { timeout: 20000 });
      await page.selectOption('#bk_preset', 'hdfc');
      await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
      await page.waitForSelector(CUR, { timeout: 15000 });
    };
    await toCurrencyAsk();
    await elsewhere().click(); await settle(page);
    const quiet = !(await has(page, '#cb_confirm[open]'));
    await toCurrencyAsk();
    await page.fill(CUR, 'AUD');
    await elsewhere().click();
    const question = await asked();
    return { ok: quiet && question, saw: JSON.stringify({ quiet, question }) };
  });
  await w.step('R9', 'the amount window of posting by itself: untouched it closes; a typed amount is asked about first', async () => {
    S.on = true; S.posting = true;
    S.written = [{ id: 'a0000000-0000-4000-8000-000000000009', side: 'out', on: true, general: false, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'sms alert' }] }, answer: { type: 'expense', class: 'bank_charges' } }];
    const openAmount = async () => {
      await page.goto(w.base + '/accounts.html#bankrules');
      await page.reload();
      await page.click('[data-testid="bkp-post-on"]', { timeout: 20000 });
      await page.waitForSelector('[data-testid="bkp-post-limit"]', { timeout: 8000 });
    };
    await openAmount();
    await page.keyboard.press('Escape'); await settle(page);
    const quiet = !(await has(page, '#cb_confirm[open]')) && !(await page.locator('[data-testid="bkp-post-limit"]:visible').count());
    await openAmount();
    await page.locator('[data-testid="bkp-post-limit"]').pressSequentially('50');
    await page.keyboard.press('Escape');
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    const kept = await page.inputValue('[data-testid="bkp-post-limit"]').catch(() => '');
    return { ok: quiet && question && kept === '50', saw: JSON.stringify({ quiet, question, kept }) };
  });
  /* every way out of a window: untouched it goes without a question; with something typed or chosen it asks, and Stay keeps it */
  const clickMenu = async () => {
    const at = await page.locator('[data-view]:visible:not([data-view="bank"]):not([data-view="bankrules"])').first().boundingBox();
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  };
  const windowWays = {
    escape: () => page.keyboard.press('Escape'),
    x: () => page.click('#acc_sheet .mx'),
    dimmed: () => page.mouse.click(10, 10),
    back: async () => { await page.evaluate(() => history.pushState(history.state, '', location.href)); await page.evaluate(() => history.back()); },
    menu: clickMenu /* a window is modal: the press on the menu lands on the dimmed page */
  };
  const everyWay = async (openIt, type, typedNow) => {
    const saw = {};
    for (const [way, leave] of Object.entries(windowWays)) {
      await openIt();
      await leave(); await settle(page);
      const quiet = !(await has(page, '#cb_confirm[open]'));
      await openIt();
      await type();
      const typed = await typedNow();
      await leave();
      const question = await asked();
      if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
      saw[way] = { quiet, question, kept: question && (await typedNow()) === typed };
    }
    await openIt();
    let before = browserAsked;
    await page.reload();
    const quiet = browserAsked === before;
    await load(page, w.base);
    await openIt();
    await type();
    before = browserAsked;
    await page.reload();
    saw.reload = { quiet, question: browserAsked === before + 1 };
    return { ok: Object.values(saw).every((one) => one.quiet && one.question && one.kept !== false), saw: JSON.stringify(saw) };
  };
  await w.step('R11', 'the rule window opened from the Bank rules page asks by every way out once something is typed, also after a condition is added', async () => {
    S.on = true; S.written = [];
    const openNew = async () => {
      await page.goto(w.base + '/accounts.html#bankrules');
      await page.reload();
      await page.click('[data-testid="bkp-new-out"]', { timeout: 20000 });
      await page.waitForSelector('[data-testid="bkw-value1"]', { timeout: 8000 });
    };
    const typedNow = () => page.inputValue('[data-testid="bkw-value1"]').catch(() => '');
    const plain = await everyWay(openNew, () => page.locator('[data-testid="bkw-value1"]').pressSequentially('paper'), typedNow);
    await openNew();
    await page.locator('[data-testid="bkw-value1"]').pressSequentially('paper');
    await page.click('[data-testid="bkw-add"]'); /* the rows are drawn again with the typed word as painted */
    await page.keyboard.press('Escape');
    const redrawn = await asked();
    if (redrawn) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    return { ok: plain.ok && redrawn, saw: plain.saw + ' · after adding a condition ' + redrawn };
  });
  await w.step('R12', 'the Add sheet (the statement preview) asks by every way out once something is chosen or typed', async () => {
    const FIELD = '#bks_lines select:visible, #bks_lines input[type="text"]:visible, #bks_lines input:not([type]):visible';
    const openSheet = async () => {
      await page.goto(w.base + '/accounts.html#bank');
      await page.reload();
      await load(page, w.base);
      await openRow(page, 2);
      await page.locator('[data-testid="bank-add"]:visible').first().click({ timeout: 8000 });
      await page.waitForSelector('[data-testid="bank-sheet-lines"] .bd-row', { timeout: 10000 });
    };
    const field = () => page.locator(FIELD).first();
    const type = async () => {
      if ((await field().evaluate((el) => el.tagName)) === 'SELECT') await field().selectOption({ index: 1 });
      else await field().pressSequentially('paper');
      await settle(page);
    };
    return everyWay(openSheet, type, () => field().inputValue().catch(() => ''));
  });
  await w.step('R13', 'the amount window of posting by itself asks by every way out, Back and reload too, once an amount is typed', async () => {
    S.on = true; S.posting = true;
    S.written = [{ id: 'a0000000-0000-4000-8000-000000000009', side: 'out', on: true, general: false, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'sms alert' }] }, answer: { type: 'expense', class: 'bank_charges' } }];
    const openAmount = async () => {
      await page.goto(w.base + '/accounts.html#bankrules');
      await page.reload();
      await page.click('[data-testid="bkp-post-on"]', { timeout: 20000 });
      await page.waitForSelector('[data-testid="bkp-post-limit"]', { timeout: 8000 });
    };
    return everyWay(openAmount, () => page.locator('[data-testid="bkp-post-limit"]').pressSequentially('50'), () => page.inputValue('[data-testid="bkp-post-limit"]').catch(() => ''));
  });
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-written-rules', walk);
