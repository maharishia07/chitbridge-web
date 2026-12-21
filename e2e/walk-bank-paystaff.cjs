#!/usr/bin/env node
/**
 * e2e/walk-bank-paystaff.cjs — BANK LINE › "Pay staff (wages / super)", WALKED (PPL-54, 21 Dec 2026; app/cap-bank-paystaff.js, the row action in app/cap-bank-rows.js, listed in app/cap-bank-store.js bkbFlowOwns).
 * Black box, a stand-in api answering inside the page (nothing leaves the runner; the owed figure and the refusals are the server's: this walk only holds that the sheet sends and shows them).
 *   S1 a money-OUT line offers "Pay staff (wages / super)" (under "Something else…" while the answer flow draws the line); money IN does not
 *   S2 owed EQUALS the line: Pay sends ONE POST /events {kind staff_payment, pays, amount_minor 500000, date, paid_from, client_ref} with no `part`; the dialog closes
 *   S3 OVER what is owed: the server's words show in the dialog with data-cb-error-code STAFF_PAYMENT_ABOVE_OWED; nothing more is sent
 *   S4 UNDER what is owed: it ASKS "Part of what's owed?" (STAFF_PAYMENT_NEEDS_PART) with ONE button; that button resends the same body with part:true and it posts
 *   S5 the string layer: the dialog's words go through tx (a marking tx shows)
 *   R1 RULE 13 (e2e/lib/rule13.cjs): the open dialog with the asking words, Cream and Dark at 1366 and 390, AA contrast, no clipping
 *   Module paths the page loads at runtime (named here for the trace row): '/app/cap-bank-paystaff.js' · '/app/cap-bank-rows.js' · '/app/cap-bank-store.js'
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-paystaff.cjs [--show]
 * One line per path: "ID · path · PASS/FAIL (what it saw)".
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const MODULES = ['/app/cap-bank-paystaff.js', '/app/cap-bank-rows.js', '/app/cap-bank-store.js'];

const HEAD = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance'];
const OUT_LINE = '07/09/26,NEFT-PAYROLL RUN SEPTEMBER,N77001,07/09/26,5000.00,,118200.00'; /* 500000 minor out */
const IN_LINE = '09/09/26,NEFT-SOME CUSTOMER,N77002,09/09/26,,2000.00,125200.00';
const CSV = HEAD.concat([OUT_LINE]).join('\n');
const CSV_IN = HEAD.concat([IN_LINE]).join('\n');
const EVENTS = { events: [{ kind: 'expense', words: 'Pay expense', icon: 'receipt', band: 'paid', preview: true, fields: [{ key: 'class', kind: 'pick', pick: 'expense_class', required: true }, { key: 'amount', kind: 'amount' }, { key: 'paid_from', kind: 'pick', pick: 'mode' }, { key: 'date', kind: 'date' }, { key: 'narration', kind: 'text' }] }],
  picks: { mode: ['cash', 'bank', 'upi', 'card'], expense_class: [{ role: 'bank_charges', code: '6090', name: 'Bank charges' }] } };
const ACCOUNTS = [{ code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: null }, { code: '1500', name: 'Bank', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true }];
const ABOVE = 'That is more than the ₹3,000.00 of net wages owed on 2026-09-07. Nothing was posted.';
const NEEDS = 'That pays ₹5,000.00 of the ₹8,000.00 of net wages owed. Nothing was posted: confirm it is a part payment.';

const walk = async (w) => {
  const { page, ctx, base } = w;
  const S = { owed: 500000, sent: [], screen: 'out' };
  await ctx.route('**/api/**', async (r) => {
    const u = new URL(r.request().url()), p = u.pathname, m = r.request().method();
    let body = null; try { body = r.request().postDataJSON(); } catch (_) {}
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'INR', ledger_on: true } });
    if (p === '/api/books/health') return J(r, 200, books.health());
    if (p === '/api/books/todo') return J(r, 200, []);
    if (p === '/api/books/daybook') return J(r, 200, books.daybook([], { from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14', currency: 'INR', country: 'IN' }));
    if (p === '/api/books/periods') return J(r, 200, books.periods([]));
    if (p === '/api/books/accounts') return J(r, 200, { accounts: ACCOUNTS.map((a) => Object.assign({ account_id: 'acc-' + a.code, tally_group: 'Group', nature: 'asset', active: true }, a)) });
    if (p === '/api/books/events' && m === 'GET') return J(r, 200, books.eventsAnswer(EVENTS));
    if (p === '/api/books/ledger/1500') return J(r, 200, books.ledger('1500', 'Bank', [], { from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 12320000, closing_minor: 12320000 }));
    if (p === '/api/books/bank/rail') return J(r, 200, { currency: 'INR', from: u.searchParams.get('from'), to: u.searchParams.get('to'), me: 'Fixture Shop', books: { parties: [], open_items: [], card_sales: [] }, rail_chits: [], parties: [], may: { ask: { ok: true } } });
    if (p === '/api/books/ledger/debtors') return J(r, 200, books.ledger('debtors', 'Sundry debtors', [], { from: u.searchParams.get('from'), to: u.searchParams.get('to'), opening_minor: 0, closing_minor: 0 }));
    if (p === '/api/books/dues') return J(r, 200, books.dues([]));
    if (p === '/api/books/events' && m === 'POST' && body && body.kind === 'staff_payment') {
      S.sent.push(body);
      if (body.amount_minor > S.owed) return J(r, 409, { code: 'STAFF_PAYMENT_ABOVE_OWED', message: ABOVE, detail: ABOVE, owed_minor: S.owed });
      if (body.amount_minor < S.owed && body.part !== true) return J(r, 409, { code: 'STAFF_PAYMENT_NEEDS_PART', message: NEEDS, detail: NEEDS, owed_minor: S.owed, needs: 'part_payment' });
      return J(r, 200, { ok: true, kind: 'staff_payment', entry_no: 'MJ/26-27/0042', posting_date: '2026-09-07' });
    }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const hash16 = (t) => require('crypto').createHash('sha256').update(t).digest('hex').slice(0, 16);
  const load = async (csv) => {
    await page.goto(base + '/accounts.html#bank'); await page.reload(); await page.waitForSelector('[data-testid="bank-file"]', { timeout: 20000 });
    await page.selectOption('#bk_preset', 'hdfc');
    await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await page.waitForFunction((h) => typeof BANK_PAGE !== 'undefined' && BANK_PAGE.file && BANK_PAGE.file.hash === h, hash16(csv), { timeout: 10000 });
    await page.waitForSelector('[data-testid="bank-currency"], [data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 15000 });
    if (await page.locator('[data-testid="bank-currency"]').count()) { await page.fill('[data-testid="bank-currency"]', 'INR'); await page.click('[data-testid="bank-currency-go"]'); }
    await page.waitForSelector('[data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 15000 });
    if (await page.locator('[data-testid="bank-summary-all"]').count()) await page.click('[data-testid="bank-summary-all"]');
    await page.waitForSelector('[data-testid="bank-list"].cbl [data-status]', { timeout: 10000 });
  };
  const settle = () => page.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 3000 }), { timeout: 3000 })));
  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const ACT = '[data-testid="bank-paystaff"]';
  /** open the line and find the action (under "Something else…" while the answer flow draws it) */
  const openAction = async () => {
    await settle();
    const flow = '[data-testid="bd-flow"]';
    if (!(await page.locator(flow).count())) { await page.click('[data-testid="bank-row-s0"] [data-caret]'); await settle(); } /* a lone line may open itself: press the caret only when the flow is not on screen */
    await page.waitForSelector(flow + ', ' + ACT, { timeout: 8000 });
    if (!(await page.locator(ACT).count())) { const more = page.locator('[data-act="flowmore"]').first(); if (await more.count()) await more.click(); await page.waitForTimeout(300); }
  };
  const press = async () => { await page.click(ACT); await page.waitForSelector('[data-testid="bank-paystaff-go"]', { timeout: 5000 }); };

  await load(CSV);
  await w.step('S1', 'a money-out line offers "Pay staff (wages / super)"; a money-in line does not', async () => {
    await openAction();
    const out = await page.locator(ACT).count(), label = await txt(ACT);
    const loaded = await page.evaluate((src) => typeof bankPayStaff === 'function' && src.every((m) => !!document.querySelector('script[src="' + m + '"]')), MODULES.slice(0, 1));
    await load(CSV_IN); await settle(); await page.click('[data-testid="bank-row-s0"] [data-caret]').catch(() => {}); await page.waitForTimeout(500);
    const more = page.locator('[data-act="flowmore"]').first(); if (await more.count()) await more.click(); await page.waitForTimeout(300);
    const inn = await page.locator(ACT).count();
    return { ok: out === 1 && /Pay staff \(wages \/ super\)/.test(label) && inn === 0 && loaded, saw: 'out ' + out + ' "' + label + '" · in ' + inn + ' · module ' + loaded };
  });
  await load(CSV);
  await w.step('S2', 'owed equals the line: ONE POST /events staff_payment, 500000 minor, no part; the dialog closes', async () => {
    S.owed = 500000; S.sent.length = 0; await openAction(); await press();
    await page.selectOption('[data-testid="bk_staff_pays"]', 'net_wages'); await page.click('[data-testid="bank-paystaff-go"]');
    await page.waitForFunction(() => !document.querySelector('[data-testid="bank-paystaff-go"]'), null, { timeout: 5000 }).catch(() => {});
    const one = S.sent[0] || {}, closed = (await page.locator('[data-testid="bank-paystaff-go"]').count()) === 0;
    return { ok: S.sent.length === 1 && one.kind === 'staff_payment' && one.pays === 'net_wages' && one.amount_minor === 500000 && one.part === undefined && /^bank:/.test(String(one.client_ref)) && closed, saw: JSON.stringify(S.sent) + ' · closed ' + closed };
  });
  await load(CSV);
  await w.step('S3', 'over what is owed: the server words show with data-cb-error-code STAFF_PAYMENT_ABOVE_OWED and no part button', async () => {
    S.owed = 300000; S.sent.length = 0; await openAction(); await press(); await page.click('[data-testid="bank-paystaff-go"]');
    await page.waitForFunction(() => document.querySelector('[data-testid="bank-paystaff-say"]').textContent.trim().length > 0, null, { timeout: 5000 });
    const say = await txt('[data-testid="bank-paystaff-say"]'), code = await page.getAttribute('[data-testid="bank-paystaff-say"]', 'data-cb-error-code'), part = await page.locator('[data-testid="bank-paystaff-part"]').count();
    return { ok: S.sent.length === 1 && code === 'STAFF_PAYMENT_ABOVE_OWED' && /more than the/.test(say) && part === 0, saw: code + ' · "' + say + '" · part buttons ' + part };
  });
  await load(CSV);
  await w.step('S4', 'under what is owed: it asks "Part of what\'s owed?" with ONE button; that resends with part:true and posts', async () => {
    S.owed = 800000; S.sent.length = 0; await openAction(); await press(); await page.click('[data-testid="bank-paystaff-go"]');
    await page.waitForSelector('[data-testid="bank-paystaff-part"]', { timeout: 5000 });
    const say = await txt('[data-testid="bank-paystaff-say"]'), code = await page.getAttribute('[data-testid="bank-paystaff-say"]', 'data-cb-error-code'), buttons = await page.locator('[data-testid="bank-paystaff-part"]').count();
    const firstHadPart = S.sent[0].part === true;
    await page.click('[data-testid="bank-paystaff-part"]');
    await page.waitForFunction(() => !document.querySelector('[data-testid="bank-paystaff-go"]'), null, { timeout: 5000 }).catch(() => {});
    return { ok: /Part of what's owed\?/.test(say) && code === 'STAFF_PAYMENT_NEEDS_PART' && buttons === 1 && !firstHadPart && S.sent.length === 2 && S.sent[1].part === true && S.sent[1].amount_minor === 500000, saw: code + ' · "' + say + '" · sent ' + JSON.stringify(S.sent.map((s) => s.part || false)) };
  });
  await load(CSV);
  S.owed = 800000;
  await openAction(); await press(); await page.click('[data-testid="bank-paystaff-go"]'); await page.waitForSelector('[data-testid="bank-paystaff-part"]', { timeout: 5000 });
  await w.step('S5', 'string layer: every word of the dialog goes through tx (a marking tx shows on the labels)', async () => {
    const seen = await page.evaluate(() => { const was = window.tx; let n = 0; window.tx = (t) => { n++; return was ? was(t) : t; }; const row = BANK_PAGE.rows[0]; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); bankPayStaff(row); window.tx = was; return n; });
    return { ok: seen >= 5, saw: seen + ' words through tx' };
  });
  await load(CSV); S.owed = 800000;
  await openAction(); await press(); await page.click('[data-testid="bank-paystaff-go"]'); await page.waitForSelector('[data-testid="bank-paystaff-part"]', { timeout: 5000 });
  await page.setViewportSize({ width: 1366, height: 900 });
  const restore = async () => { if (!(await page.locator('[data-testid="bank-paystaff-part"]').count())) { await page.click('[data-testid="bank-paystaff-go"]').catch(() => {}); await page.waitForSelector('[data-testid="bank-paystaff-part"]', { timeout: 5000 }); } };
  await require('./lib/rule13.cjs').rule13(w, 'R1', 'Bank line › Pay staff dialog asking about a part payment', 'bk_staff_say', page, restore);
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('bank-paystaff', walk);
