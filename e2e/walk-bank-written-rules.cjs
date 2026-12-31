#!/usr/bin/env node
/**
 * e2e/walk-bank-written-rules.cjs — requirement 10 (27 Dec 2026): "Make a rule" from a bank line and the window it opens, suggesting only.
 * The Bank rules page and Transfers (R13 to R19) are walk-bank-rules-page.cjs; both stand on e2e/lib/rule-walk.cjs.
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
const F = require('./lib/rule-form.cjs');
const { CSV, CUR, RULE, RULE_ROW, has, load, settle, tidy, asked, openRow, open, openRuleWindow } = require('./lib/rule-walk.cjs');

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
    await openRuleWindow(w);
    const sent = S.sent.length;
    await F.pick(page, 'bkw_post', { text: '6090 · Bank charges' });
    await page.click('[data-testid="bkw-save"]');
    await settle(page);
    return { ok: (await has(page, '[data-testid="bkw-tax"]')) && S.sent.length === sent, saw: 'rules sent ' + (S.sent.length - sent) };
  });
  let browserAsked = 0;
  page.on('dialog', (question) => { if (question.type() === 'beforeunload') browserAsked++; question.accept().catch(() => {}); }); /* the browser's own leave question while a typed word stands: counted, and the walk says leave */
  await w.step('R7','the rule window: untouched it closes without a question; typed words are asked about first, and Stay keeps them', async () => {
    await openRuleWindow(w);
    await page.keyboard.press('Escape'); await settle(page);
    const quiet = !(await has(page, '#cb_confirm[open]')) && !(await page.locator('[data-testid="bkw-window"]:visible').count());
    await openRuleWindow(w);
    const stood = await F.words(page);
    await page.locator('[data-testid="bkw-value1"]').fill('paper');
    await page.keyboard.press('Escape');
    const question = await asked(page);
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
      await openRuleWindow(w);
      await leave(); await settle(page);
      const quiet = !(await has(page, '#cb_confirm[open]'));
      await openRuleWindow(w);
      const stood = await F.words(page);
      await page.locator('[data-testid="bkw-value1"]').pressSequentially(' paper');
      const typed = await F.words(page); /* the line's words are chips already: the typed one is another beside them */
      await leave();
      const question = await asked(page);
      if (question) await page.click('#cb_confirm [data-testid="confirm-cancel"]');
      const kept = typed !== stood && typed.includes('paper') && (await F.words(page)) === typed;
      saw[way] = { quiet, question, kept };
    }
    await openRuleWindow(w);
    let before = browserAsked;
    await page.reload();
    const quiet = browserAsked === before;
    await load(page, w.base);
    await openRuleWindow(w);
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
    const question = await asked(page);
    return { ok: quiet && question, saw: JSON.stringify({ quiet, question }) };
  });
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
    const question = await asked(page);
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
  if (w.errs.length) w.note('T99','page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-written-rules', walk);
