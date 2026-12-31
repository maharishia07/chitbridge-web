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
const F = require('./lib/rule-form.cjs');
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
  /** press Save and wait for what it sends: the form first walks the new rule against the rules already there, so the page is idle before anything is sent */
  const saveAndSent = async (state, count) => {
    const until = state.sent.length + count;
    await page.click('[data-testid="bkw-save"]');
    for (let tries = 0; tries < 100 && state.sent.length < until; tries++) await page.waitForTimeout(100);
    await settle(page);
  };
  await w.step('R1', 'a line offers "Make a rule"; the form is filled from its words', async () => {
    await openRow(page, 0);
    await page.locator(RULE + ':visible').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="bkw-window"]', { timeout: 8000 });
    const words = await F.words(page);
    return { ok: /sms|alert/.test(words), saw: 'words "' + words + '"' };
  });
  await w.step('R1b', 'the account list: ledger numbers as the page writes them, in number order under each kind; the tax kind is asked, registered or not', async () => {
    const groups = await F.groups(page, 'bkw_post');
    const listed = groups.reduce((list, group) => list.concat(group[1]), []);
    const inOrder = groups.every((group) => { const numbers = group[1].map((text) => (text.match(/^(\d+) · /) || [])[1]).filter(Boolean).map(Number); return numbers.every((n, i) => !i || numbers[i - 1] <= n); });
    const ok = listed.includes('6090 · Bank charges') && inOrder && (await has(page, '[data-testid="bkw-tax"]'));
    return { ok, saw: JSON.stringify(groups).slice(0, 400) };
  });
  await w.step('R2','saving sends ONE rule with its conditions and answer, and no entry', async () => {
    await F.replace(page, 'sms alert');
    await F.pick(page, 'bkw_post', { text: 'Bank charges' });
    if (await has(page, '[data-testid="bkw-tax"]')) await F.pick(page, 'bkw_tax', { at: 0 });
    await saveAndSent(S, 1); /* R3 waits for the lines read again with the rule */
    const rule = ((S.sent[0] || {}).conditions || [])[0] || {};
    const ok = S.sent.length === 1 && rule.act === 'save' && rule.side === 'out' && rule.when.text.length === 1 && rule.when.text[0].value === 'sms alert' && rule.answer.type === 'expense' && S.posted.length === 0;
    return { ok, saw: JSON.stringify(S.sent).slice(0, 300) + ' · entries sent ' + S.posted.length };
  });
  await w.step('R3', 'both charges now say "your rule"; the other line does not; nothing posted', async () => {
    await page.waitForFunction(() => (BANK_PAGE.rows || []).some((row) => /your rule/.test((row.sugg && row.sugg.why) || '')), null, { timeout: 10000 }).catch(() => {}); /* the rules are read again and the lines proposed again */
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
    await F.pick(page, 'bkw_post', { text: '6090 · Bank charges' });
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
    const stood = await F.words(page);
    await page.locator('[data-testid="bkw-value1"]').fill('paper');
    await page.keyboard.press('Escape');
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    const kept = await F.words(page); /* the typed word stands in the box or has become a chip; what stood before stands too */
    return { ok: quiet && question && kept === stood + ', paper', saw: JSON.stringify({ quiet, question, stood, kept }) };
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
      const stood = await F.words(page);
      await page.locator('[data-testid="bkw-value1"]').pressSequentially(' paper');
      const typed = await F.words(page); /* the line's words are chips already: the typed one is another beside them */
      await leave();
      const question = await asked();
      if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
      const kept = typed !== stood && typed.includes('paper') && (await F.words(page)) === typed;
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
  const RULE_ROW = { id: 'a0000000-0000-4000-8000-000000000009', side: 'out', on: true, general: false, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'sms alert' }] }, answer: { type: 'expense', class: 'bank_charges' } };
  const AMOUNT = '[data-testid="bkw-limit"]', UPLINE = '[data-testid="bkw-upline"]';
  const openForm = async () => {
    await page.goto(w.base + '/accounts.html#bankrules');
    await page.reload();
    await page.click('[data-testid="bkp-row"] td', { timeout: 20000 });
    await page.click('[data-testid="bkp-change"]', { timeout: 8000 });
    await F.pick(page, 'bkw_auto', { text: 'post it by itself' }); /* 30 Dec: the amount stands on the Then line of the rule's own form; the window is gone */
    await page.waitForSelector(AMOUNT, { timeout: 8000 });
    if (await has(page, '[data-testid="bkw-tax"]')) await F.pick(page, 'bkw_tax', { at: 0 }); /* the stored rule says no tax kind, and a rule is not saved without one (R6) */
  };
  await w.step('R9', 'the amount beside "post it by itself": a typed amount is asked about before the form is left', async () => {
    S.on = true; S.posting = true;
    S.written = [Object.assign({}, RULE_ROW)];
    await openForm();
    await page.locator(AMOUNT).pressSequentially('50');
    await page.keyboard.press('Escape');
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    const kept = await page.inputValue(AMOUNT).catch(() => '');
    return { ok: question && /^50(\.00)?$/.test(kept), saw: JSON.stringify({ question, kept }) };
  });
  await w.step('R12', 'an existing rule opened and nothing touched: "Try this rule" is there with its examples, above the buttons', async () => {
    S.written = [Object.assign({}, RULE_ROW, { when: { match: 'all', text: RULE_ROW.when.text, amount_to: 150000 } })]; /* an amount condition too: its box is the one money input */
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(w.base + '/accounts.html#bankrules');
    await page.reload();
    await page.click('[data-testid="bkp-row"] td', { timeout: 20000 });
    await page.click('[data-testid="bkp-change"]', { timeout: 8000 });
    await page.waitForSelector('[data-testid="bkw-try-row"]', { timeout: 8000 }).catch(() => {});
    await settle(page);
    const rows = await page.locator('[data-testid="bkw-try-row"]:visible').count();
    const top = ((await page.locator('#bkw_try').boundingBox()) || {}).y, foot = ((await page.locator('[data-testid="bkw-save"]').boundingBox()) || {}).y;
    await page.screenshot({ path: 'e2e/rule-post-try-768.png' });
    await page.setViewportSize({ width: 1366, height: 900 });
    return { ok: rows > 0 && top < foot, saw: JSON.stringify({ rows, top, foot }) };
  });
  await w.step('R11', 'no amount: Save answers under the box and sends nothing; an amount is tidied, the line follows it and one press saves the rule and switches it on', async () => {
    S.written = [Object.assign({}, RULE_ROW)];
    await openForm();
    const before = S.sent.length;
    await page.click('[data-testid="bkw-save"]');
    await settle(page);
    const refused = tidy(await page.locator(UPLINE).innerText()), held = S.sent.length === before;
    await page.fill(AMOUNT, '1000');
    const line = tidy(await page.locator(UPLINE).innerText());
    await page.locator(AMOUNT).blur();
    const shown = await page.inputValue(AMOUNT);
    for (const [width, height] of [[1366, 900], [1600, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await settle(page);
      await page.locator(UPLINE).scrollIntoViewIfNeeded().catch(() => {});
      await page.screenshot({ path: 'e2e/rule-post-' + width + '.png' });
    }
    await page.setViewportSize({ width: 1366, height: 900 });
    await saveAndSent(S, 2);
    const acts = S.sent.slice(before).map((body) => ((body.conditions || [])[0] || {}));
    const ok = held && /Type the highest amount/.test(refused) && /1,000\.00 it posts by itself\. Above that, it waits for you\./.test(line) && shown === '1,000.00' &&
      acts.map((one) => one.act).join() === 'save,post_on' && acts[1].limit_minor === 100000;
    return { ok, saw: JSON.stringify({ refused, line, shown, acts: acts.map((one) => [one.act, one.limit_minor]) }) };
  });
  /* 30 Dec, rows 32 to 35 of the walk: the pane follows the list, every line has "Try", the head and the presses stand still, and "Try this rule" is always there */
  const written = (n, word, extra) => Object.assign({}, RULE_ROW, { id: 'a0000000-0000-4000-8000-00000000000' + n, when: { match: 'all', text: [{ field: 'description', op: 'has', value: word }] } }, extra);
  const A = written(1, 'sms alert'), B = written(2, 'harbour insurance'), EVERY = written(3, 'bank fee', { general: true });
  const LEARNED = { side: 'out', key: 'paper plus', on: true, at: '2026-12-10T00:00:00Z', by_name: 'Fixture Owner', answer: { type: 'expense', class: 'rent', paid_from: 'bank', tax_kind: 'nil' } };
  const LINE = (id) => 'tr[data-id="' + id + '"]', WORDS = '[data-testid="bkw-value1"]', PANE = '[data-testid="bkp-pop"]:visible'; /* 31 Dec: the form is a popup over the list, not a pane beside it */
  const rulesPage = async () => {
    S.written = [A, B, EVERY].map((one) => Object.assign({}, one)); S.learned = [LEARNED]; S.posting = true;
    await page.setViewportSize({ width: 1536, height: 730 });
    await page.goto(w.base + '/accounts.html#bankrules');
    await page.reload();
    await page.waitForSelector(LINE(A.id), { timeout: 20000 });
  };
  const press = async (id) => { await page.click(LINE(id) + ' td:first-child'); await settle(page); };
  const change = async (id) => { if (!(await page.locator(LINE(id) + '.cbo-head').count())) await press(id);await page.click('[data-testid="bkp-change"]'); await page.waitForSelector(WORDS, { timeout: 8000 }); await settle(page); };
  const inForm = async () => ((await page.locator(WORDS).count()) ? F.words(page) : '');
  const marked = () => page.evaluate(() => { const line = document.querySelector('#bk_body .cbpt-list tr.cbo-head'); return line ? line.dataset.id : ''; });
  const shownPane = () => page.locator(PANE).count();

  await w.step('R13', '"+ New rule" shows "Try this rule" before anything is written, saying what it waits for', async () => {
    await rulesPage();
    await page.click('[data-testid="bkp-new"]');
    await page.waitForSelector('[data-testid="bkp-pop"]', { timeout: 8000 }); /* 31 Dec: a new rule of the rules page opens in its popup */
    await settle(page);
    const shown = await page.locator('#bkw_try:visible').count(), said = tidy(await page.locator('[data-testid="bkw-try-none"]').innerText().catch(() => ''));
    return { ok: shown === 1 && said === 'Write a condition first.', saw: JSON.stringify({ shown, said }) };
  });
  /* 31 Dec: "Try me" stands inside the opened line, beside Change and Delete, not on every line */
  await w.step('R14', 'every line, opened, has "Try me", and each opens its own rule with the cursor in "Your own line"', async () => {
    await rulesPage();
    const ids = await page.locator('#bk_body .cbpt-list tr[data-id]').evaluateAll((all) => all.map((one) => one.dataset.id));
    const lines = ids.length;
    let buttons = 0;
    const saw = [];
    for (const lineId of ids) {
      if (await page.locator('[data-testid="bkp-pop"]:visible').count()) { await page.click('#acc_sheet .mx'); await settle(page); }
      if (!(await page.locator(LINE(lineId) + '.cbo-head').count())) await press(lineId);
      const button = page.locator('[data-testid="bkp-try"]:visible');
      if ((await button.count()) !== 1) continue;
      buttons++;
      const id = await button.getAttribute('data-of'), label = await button.innerText();
      await button.click();
      await page.waitForSelector('[data-testid="bkw-try-row"]', { timeout: 8000 }).catch(() => {});
      await settle(page);
      const rows = tidy(await page.locator('#bkw_try').innerText().catch(() => ''));
      const cursor = await page.evaluate(() => (document.activeElement || {}).id);
      const own = [A, B, EVERY].filter((one) => one.id === id)[0], word = own ? own.when.text[0].value : LEARNED.key;
      saw.push({ word, label: tidy(label) === 'Try me' && id === lineId, rows: rows.includes(word), cursor: cursor === 'bkw_try_words', marked: (await marked()) === id });
    }
    const bad = saw.filter((one) => !(one.label && one.rows && one.cursor && one.marked));
    return { ok: lines === 4 && buttons === lines && !bad.length, saw: JSON.stringify({ lines, buttons, bad }) };
  });
  await w.step('R18', '"Try" stands in one column, the stripes keep their order with a line open, and the list on a phone', async () => {
    await rulesPage();
    const columns = () => page.locator('[data-testid="bkp-try"]').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().right)));
    const stripes = () => page.locator('#bk_body .cbpt-list tr[data-id]').evaluateAll((all) => all.map((one) => (one.classList.contains('z') ? 1 : 0)).join(''));
    const at = await columns(), before = await stripes();
    await press(A.id);
    const open = await stripes();
    await page.screenshot({ path: 'e2e/rule-list-1536.png' });
    await press(A.id);
    await page.setViewportSize({ width: 390, height: 844 });
    await settle(page);
    const phone = await page.locator('#bk_body .cbpt-list [data-testid="bkp-switch"], [data-testid="bkp-try"]').evaluateAll((all) => all.filter((one) => { const box = one.getBoundingClientRect(); return box.width > 0 && box.right <= window.innerWidth - 8; }).length);
    await page.screenshot({ path: 'e2e/rule-list-390.png', fullPage: true });
    const got = { one: new Set(at).size === 1, before: before === '0101', open: open === '0101', phone: phone === 7 };
    return { ok: Object.values(got).every(Boolean), saw: JSON.stringify(Object.assign(got, { at })) };
  });
  await w.step('R19', 'Transfers, one side found: one sentence on top, the list names the missing side, and every press does something', async () => {
    await page.setViewportSize({ width: 1536, height: 730 });
    await page.goto(w.base + '/accounts.html#banktransfers');
    await page.reload();
    await page.waitForSelector('[data-testid="bxt-list"], .cbpt-list .pe-note', { timeout: 20000 });
    await settle(page);
    const half = () => page.evaluate(() => {
      TRANSFERS_SCREEN.covered = [{ id: 'f1', account_id: 'a1', code: '1500', from: '2026-12-01', to: '2026-12-18' }];
      TRANSFERS_SCREEN.rows = CBBankTransfersPair.rows({ currency: 'INR', namedIn: () => '1500', accounts: [{ code: '1500', lines: [] }, { code: '1501', lines: [{ ref: 'bank:t-1', date: '2026-12-08', amount_minor: 25000, out: false, words: 'transfer' }] }] });
      TRANSFERS_SCREEN.tab = 'all';
      bxtDraw();
    });
    const row = '[data-testid="bxt-row"]';
    await half();
    const stands = tidy(await page.locator(row).first().innerText());
    await page.click(row + ' td:nth-child(3)');
    await settle(page);
    const said = tidy(await page.locator('[data-testid="bxt-is"]').innerText().catch(() => ''));
    const presses = tidy((await page.locator('.cbo-body [data-press]').allInnerTexts()).join(' | '));
    await page.screenshot({ path: 'e2e/transfer-half-730.png' });
    await page.click('[data-testid="bxt-open-statement"]');
    await settle(page);
    const looked = await page.evaluate(() => location.hash);
    await page.goto(w.base + '/accounts.html#banktransfers');
    await page.waitForSelector('[data-testid="bxt-list"], .cbpt-list .pe-note', { timeout: 20000 });
    await settle(page);
    await half();
    await page.click(row + ' td:nth-child(3)');
    const sentBefore = w.errs.length;
    const [marks] = await Promise.all([page.waitForRequest((r) => r.method() === 'POST' && /bank\/marks/.test(r.url()), { timeout: 8000 }).catch(() => null), page.click('[data-testid="bxt-not"]')]);
    const got = { stands: stands.includes('Not found in Business bank account'), said: /came into Savings account on .*\. We cannot find it leaving Business bank account\./.test(said),
      presses: presses === 'Look in the Business bank account statement | Not between my accounts', looked: looked.indexOf('#bank-one/1500/2026-12') === 0, refused: !!marks && w.errs.length === sentBefore };
    return { ok: Object.values(got).every(Boolean), saw: JSON.stringify(Object.assign(got, { stands, said, presses, looked })) };
  });
  await w.step('R15', 'the form follows the line pressed; typed words are asked about first and "Stay" keeps line and form together', async () => {
    await rulesPage();
    await change(A.id);
    await press(B.id);
    const follows = (await inForm()) === 'harbour insurance' && (await marked()) === B.id;
    await page.locator(WORDS).fill('harbour insurance x');
    await press(A.id);
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    await settle(page);
    const stayed = (await inForm()) === 'harbour insurance x' && (await marked()) === B.id;
    await rulesPage();
    await page.click('[data-testid="bkp-new"]');
    await settle(page);
    await press(A.id);
    const fromNew = (await inForm()) === 'sms alert' && (await marked()) === A.id;
    await press(A.id);
    const sameShuts = (await shownPane()) === 0 && (await marked()) === '';
    await change(A.id);
    await page.click('tr[data-at] td:first-child');
    await settle(page);
    const noForm = (await shownPane()) === 0;
    await change(A.id);
    await page.click(LINE(A.id) + ' [data-act="switch"]', { timeout: 5000 });
    await settle(page);
    await page.waitForTimeout(1500);
    const after = { form: await inForm(), line: await marked(), pane: await shownPane() };
    const switched = after.form === 'sms alert' && after.line === A.id;
    const got = { follows, question, stayed, fromNew, sameShuts, noForm, switched };
    return { ok: Object.values(got).every(Boolean), saw: JSON.stringify(Object.assign(got, { after })) };
  });
  await w.step('R16', 'head and presses stand still while the middle scrolls; Delete, Cancel, Save in that order; trying a rule is no change to it', async () => {
    await rulesPage();
    await change(A.id);
    const at = async (sel) => (await page.locator(sel).first().boundingBox()) || { x: -1, y: -1, height: 0 };
    const head = await at('#acc_sheet[open] .mhd .t'), foot = await at('[data-testid="bkw-save"]'); /* 31 Dec: the popup's title, foot and middle */
    await page.screenshot({ path: 'e2e/rule-pane-730.png' });
    await page.evaluate(() => { const body = document.querySelector('[data-testid="bkp-pop"]'); body.scrollTop = body.scrollHeight; });
    await settle(page);
    const headAfter = await at('#acc_sheet[open] .mhd .t'), footAfter = await at('[data-testid="bkw-save"]');
    await page.screenshot({ path: 'e2e/rule-pane-730-end.png' });
    const still = head.y === headAfter.y && foot.y === footAfter.y && head.y >= 0 && footAfter.y + footAfter.height <= 730;
    const order = (await at('[data-testid="bkp-forget"]')).x < (await at('[data-testid="bkp-cancel"]')).x && (await at('[data-testid="bkp-cancel"]')).x < footAfter.x;
    await page.locator('[data-testid="bkw-try-words"]').fill('sms alert 100');
    await page.click('[data-testid="bkp-cancel"]');
    await settle(page);
    const tried = !(await has(page, '#cb_confirm[open]')) && (await shownPane()) === 0;
    await change(A.id).catch(() => {});
    await page.locator(WORDS).fill('sms alert z');
    await page.click('[data-testid="bkp-cancel"]');
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    const got = { still, order, tried, question };
    return { ok: Object.values(got).every(Boolean), saw: JSON.stringify(Object.assign(got, { head: [head.y, headAfter.y], foot: [foot.y, footAfter.y] })) };
  });
  await w.step('R17', 'the window a bank line opens: its Cancel asks before typed words are lost', async () => {
    S.written = []; S.learned = [];
    await page.setViewportSize({ width: 1366, height: 900 });
    await openRuleWindow();
    await page.locator(WORDS).pressSequentially(' paper');
    await page.click('#acc_sheet .mfoot button:has-text("Cancel")');
    const question = await asked();
    if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
    return { ok: question && (await has(page, '#acc_sheet[open] ' + WORDS)), saw: JSON.stringify({ question }) };
  });
  if (w.errs.length) w.note('T99','page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-written-rules', walk);
