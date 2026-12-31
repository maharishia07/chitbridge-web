#!/usr/bin/env node
/**
 * e2e/walk-bank-leave-lines.cjs — leaving the answers given to a bank line, and the posting limit: untouched, no question; with something typed or chosen, a question, and Stay keeps it.
 *   L3 the Add sheet (X, Escape, dimmed, Back, reload) · L4 the answers under a line on the Bank page (Back, menu, reload) · L2 the amount of posting by itself, in the rule form
 *   Module paths the page loads at runtime: '/app/cap-bank-sheet.js' · '/app/cap-bank-written-rules.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-leave-lines.cjs [--show]
 */
'use strict';
const W = require('./lib/walk.cjs');
const L = require('./lib/bank-leave.cjs');
const F = require('./lib/rule-form.cjs');

const walk = async (w) => {
  const { page } = w, P = await L.start(w);
  const FLOW = '[data-testid="bd-flow"]', ADD = '[data-testid="bank-add"]';

  /** the row of the line nothing knows (the money in) open: it is the one that asks. The charge has a rule's answer ready and offers no choice */
  const openLine = async () => {
    await P.settle();
    /* a press on an open row's caret would shut it, so look for the question before pressing */
    const open = await page.waitForSelector(FLOW, { timeout: 2000 }).then(() => true, () => false);
    if (!open) await page.click('[data-testid="bank-row-s1"] [data-caret]', { timeout: 4000 });
    await page.waitForSelector(FLOW, { timeout: 6000 });
  };
  /** the account box of a place: reached by "Something else", then "Name the party or account yourself" */
  const accountIn = (root) => {
    const box = () => page.locator(root + ' select[data-act="acct"]:visible').first();
    /* an account chosen may turn the question into what it does to the books: either one is the answer still standing */
    const effect = () => page.locator(root + ' [data-testid="bd-flow-effect"]:visible').first();
    const value = async () => {
      if (await box().count()) return box().inputValue({ timeout: 1000 }).catch(() => '');
      return (await effect().count()) ? effect().innerText({ timeout: 1000 }).catch(() => '') : '';
    };
    return {
      value,
      type: async () => {
        for (const act of ['flowmore', 'flowown']) {
          if (await box().count()) break;
          const press = page.locator(root + ' [data-act="' + act + '"]:visible').first();
          if (await press.count()) { await press.click({ timeout: 4000 }); await P.settle(); }
        }
        /* with the keyboard, as a person does: a choice set by script is not counted as work by the leave guard */
        const before = await box().inputValue({ timeout: 4000 });
        await box().focus();
        for (let k = 0; k < 3 && (await value()) === before; k++) await page.keyboard.press('ArrowDown');
        await P.settle();
        if (!(await value())) throw new Error('no answer stands after choosing the account');
      }
    };
  };

  const inSheet = accountIn('#bks_lines');
  const openSheet = async () => {
    if (await page.locator('[data-testid="bank-sheet-lines"]').isVisible().catch(() => false)) return;
    await openLine();
    if (!(await P.has(ADD))) await page.locator('[data-act="flowmore"]').first().click({ timeout: 4000 });
    await page.locator(ADD).first().click({ timeout: 6000 });
    await page.waitForSelector('[data-testid="bank-sheet-lines"] .bd-row', { timeout: 10000 });
  };
  await w.step('L3', 'the Add sheet: every way out', () =>
    P.everyWay({ ways: P.ofWindow('#acc_sheet .mx'), shut: '[data-testid="bank-sheet-lines"]', open: async () => { await P.load(); await openSheet(); }, again: openSheet, type: inSheet.type, value: inSheet.value }));

  /* a box opened and left untouched: Escape closes it and asks nothing */
  const untouchedBox = async (root) => {
    await page.locator(root + ' [data-act="flowmore"]:visible').first().click({ timeout: 4000 });
    await page.waitForSelector(root + ' [data-act="flowown"]', { timeout: 4000 });
    await page.keyboard.press('Escape');
    const shut = await page.waitForSelector(root + ' [data-act="flowown"]', { state: 'hidden', timeout: 3000 }).then(() => true, () => false);
    return { ok: shut && !(await P.has('#cb_confirm[open]')), saw: shut ? 'the box shut' : 'the box stayed' };
  };
  await w.step('L3b', 'the Add sheet: a box opened, nothing chosen, Escape asks nothing', async () => { await P.load(); await openSheet(); return untouchedBox('#bks_lines'); });
  await w.step('L4b', 'under a line: a box opened, nothing chosen, Escape asks nothing', async () => { await P.load(); await openLine(); return untouchedBox('[data-testid="bank-list"]'); });

  const underLine = accountIn('[data-testid="bank-list"]');
  const lineAgain = async () => { if (!(await P.has('[data-testid="bank-list"]'))) await P.load(); await openLine(); };
  await w.step('L4', 'the answers under a line on the Bank page: Back, the menu, reload', () =>
    P.everyWay({ ways: P.onPage, open: async () => { await P.load(); await openLine(); }, again: lineAgain, type: underLine.type, value: underLine.value }));

  /* 30 Dec: the window that asked the amount of posting by itself is gone (the walk, row 27): the amount is a box of the rule's own form, so the same ways out are asked there */
  const form = () => page.locator('[data-testid="bkw-value1"]').first();
  const amount = () => page.locator('[data-testid="bkw-limit"]').first();
  const shown = (box) => box().isVisible().catch(() => false);
  await page.addInitScript(() => { const read = Storage.prototype.getItem; Storage.prototype.getItem = function (key) { return String(key).endsWith(':bkrl:view') ? '"rule"' : read.call(this, key); }; }); /* 31 Dec: By ledger is seen first; these paths press the By rule list */
  const openForm = async () => {
    await P.fresh('#bankrules');
    await page.click('[data-testid="bkp-row"] td', { timeout: 15000 });
    await page.click('[data-testid="bkp-change"]', { timeout: 8000 });
    await form().waitFor({ timeout: 8000 });
  };
  const back = async () => { await page.waitForTimeout(900); await P.onPage.back(); }; /* past the open fault noted in walk-bank-leave.cjs */
  await w.step('L2', 'the amount of posting by itself, typed in the rule form: every way out', () =>
    P.everyWay({
      ways: { x: () => page.click('[data-testid="bkp-shut"]', { timeout: 4000 }), escape: () => page.keyboard.press('Escape'), back, menu: P.onPage.menu },
      shut: '[data-testid="bkw-value1"]', open: openForm,
      again: async () => { if (!(await shown(form))) await openForm(); },
      type: async () => {
        if (!(await shown(amount))) await F.pick(page, 'bkw_auto', { text: 'post it by itself' });
        await amount().fill('');
        await amount().pressSequentially('50.00'); /* with its cents: the money box writes them itself when it is left */
      },
      value: async () => ((await shown(amount)) ? amount().inputValue({ timeout: 1000 }) : '')
    }));

  if (P.unanswered()) w.note('T98', 'reads asked and not answered at the end', P.unanswered());
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-leave-lines', walk);
