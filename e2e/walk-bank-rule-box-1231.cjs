#!/usr/bin/env node
/**
 * e2e/walk-bank-rule-box-1231.cjs — the rule box as one sentence, the rest under More, and what it does with the bank lines on this device (the accepted drawing, 31 Dec 2026).
 * Black box, a stand-in api that keeps what is saved. It proves what the page SHOWS and SENDS, not what the books post.
 *   HAND  WESTGATE FUEL posts to 200.00: 92.40 and 200.00 post, 245.30 is suggested; the cinema and the water line do not fit (3 of 5).
 *         Posting to 100.00: 92.40 posts, 200.00 and 245.30 are suggested. With an upper amount 220.00: 245.30 no longer fits (2 of 5).
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-rule-box-1231.cjs [--show]
 */
// @guard
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;

const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'expense', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null, { nature: 'asset' }), account('1500', 'Bank', 'bank', 'G-BANK', { nature: 'asset' }), account('6080', 'Motor vehicle', 'motor_vehicle', null)];
const KEPT = { id: 'a0000000-0000-4000-8000-000000000011', side: 'out', on: true, general: false, when: { match: 'all', text: [{ field: 'description', op: 'has', values: ['CITY WATER'] }], account: '1500' }, answer: { type: 'expense', class: '6080', paid_from: 'bank' }, posted: 0 };
const LINES = [['WESTGATE FUEL 0412', 9240], ['WESTGATE FUEL 0412', 24530], ['WESTGATE FUEL 0412', 20000], ['WESTGATE CINEMA', 4800], ['CITY WATER 5531', 11820]]
  .map((one, at) => ({ date: '2026-12-' + (10 + at), narration: one[0], debit_minor: one[1], credit_minor: 0 }));
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country_code: 'AU', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ country: 'AU', asked: {}, tax: { registered: true, input_credit: true } }),
  '/api/books/health': () => Object.assign(books.health(), { currency: 'AUD', country: { country: { code: 'AU' } } }),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/bank/answers': () => ({ answers: [] }),
  '/api/books/bank/rules': () => ({ kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: true, ordered: true, conditions: [KEPT], posting: true })
};
const tidy = (words) => String(words || '').replace(/\s+/g, ' ').trim();
const BOX = '[data-testid="bkp-pop"]';

const walk = async (w) => {
  const { page, ctx, base } = w, S = { sent: [] };
  await ctx.route('**/api/**', (r) => {
    const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
    if (write && p === '/api/books/bank/rules') { (r.request().postDataJSON().conditions || []).forEach((change) => S.sent.push(change)); return J(r, 200, {}); }
    return J(r, 200, !write && READS[p] ? READS[p]() : {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, JSON.stringify(Object.assign(JSON.parse(W.session('Fixture Owner', 'Fixture Shop')), { country: 'AU', currency: 'AUD' })));
  page.on('dialog', (ask) => ask.accept().catch(() => {}));
  const shot = (name) => page.screenshot({ path: 'e2e/shots/' + name + '.png' });
  const rulesPage = async (wide, high) => {
    await page.setViewportSize({ width: wide || 1366, height: high || 900 });
    await page.goto(base + '/accounts.html#bankrules');
    await page.reload();
    await page.waitForSelector('[data-testid="bkrl-row"], [data-testid="bkp-row"]', { timeout: 20000 });
  };
  const statement = (lines) => page.evaluate((l) => { BANK_PAGE.parsed = l ? { lines: l } : null; }, lines);
  const newRule = async () => { await page.getByRole('button', { name: '+ New rule' }).click(); await page.waitForSelector(BOX + ' [data-testid="bkw-value1"]', { timeout: 8000 }); };
  const name = async (word) => { await page.fill(BOX + ' [data-testid="bkw-value1"]', word); await page.press(BOX + ' [data-testid="bkw-value1"]', 'Enter'); };
  const limit = async (value) => { await page.fill(BOX + ' [data-testid="bkw-limit"]', value); };
  const seen = (testid) => page.locator(BOX + ' [data-testid="' + testid + '"]').isVisible().catch(() => false);
  /* where the first word of each row starts, and where what follows it starts */
  const columns = () => page.evaluate(() => Array.from(document.querySelectorAll('[data-testid="bkp-pop"] .bkw-blk .bkw-row')).filter((row) => row.getClientRects().length).map((row) => {
    const shown = Array.from(row.children).filter((one) => one.getClientRects().length);
    return shown.length > 1 ? [Math.round(shown[0].getBoundingClientRect().left), Math.round(shown[1].getBoundingClientRect().left)] : null;
  }).filter(Boolean));
  const spread = (list) => Math.max(...list) - Math.min(...list);
  const high = () => page.evaluate(() => Math.round(document.querySelector('#acc_sheet').getBoundingClientRect().height));
  const count = async () =>tidy(await page.locator(BOX + ' [data-testid="bkw-count"]').first().innerText());
  const text = async () => tidy(await page.locator(BOX).innerText());

  await w.step('BX1', 'a new rule is one sentence: says, put it in, posts by itself up to; the rest is under More', async () => {
    await rulesPage();
    await statement(null);
    await newRule();
    const said = await text(), rest = [await seen('bkw-or'), await seen('bkw-add'), await seen('bkw-give-day'), await seen('bkw-amount-out')], more = await seen('bkw-more');
    const quiet = [await seen('bkw-try-rows'), await seen('bkw-count'), await seen('bkw-above'), await seen('bkw-step-add')], tall = await high(), at = await columns();
    await shot('box-new-1366');
    return { ok: /the bank line says/.test(said) && /put it in/.test(said) && more && rest.every((one) => !one) && quiet.every((one) => !one) && tall < 500 && at.length >= 3 && spread(at.map((one) => one[0])) <= 2 && spread(at.map((one) => one[1])) <= 4, saw: JSON.stringify({ more, rest, quiet, tall, at, said: said.slice(0, 200) }) };
  });
  await w.step('BX2', 'no bank lines on this device: the box says so, never "0"', async () => {
    await name('WESTGATE FUEL');
    /* 1 Jan 2027, the owner's yes: said only inside "Try this rule" */
    const before = await text();
    await page.click(BOX + ' [data-testid="bkw-try-open"]');
    const said = await text();
    return { ok: !/No bank lines on this device/.test(before) && /No bank lines on this device/.test(said) && !/0 of your last/.test(said), saw: said.slice(0, 500) };
  });
  await w.step('BX3', '3 of 5 fit: 2 post by themselves, 1 is suggested; at 100.00: 1 posts, 2 are suggested', async () => {
    await rulesPage();
    await statement(LINES);
    await newRule();
    await name('WESTGATE FUEL');
    await limit('200.00');
    const first = await count();
    await page.waitForTimeout(700);
    const above = await seen('bkw-above'), stuck = await page.locator(BOX + ' #bkw_try_checking').isVisible(), tried = await seen('bkw-try-rows');
    await shot('box-lines-1366');
    await limit('100.00');
    const then = await count();
    return { ok: above && !stuck && !tried && /^3 of your last 5 bank lines on this device fit: 2 post by themselves, 1 is suggested$/.test(first) && /1 posts by itself, 2 are suggested$/.test(then), saw: JSON.stringify({ first, then, above, stuck, tried }) };
  });
  await w.step('BX4', 'an upper amount 220.00 under it: the 245.30 line no longer fits', async () => {
    await limit('200.00');
    await page.click(BOX + ' [data-testid="bkw-more"]');
    await page.click(BOX + ' [data-testid="bkw-step-add"]');
    await page.locator(BOX + ' [data-testid="bkw-step"] input:not([type=hidden])').first().fill('220.00');
    const said = await count();
    return { ok: /^2 of your last 5 bank lines on this device fit: 2 post by themselves$/.test(said), saw: said };
  });
  await w.step('BX5', 'More says Less while open, and shuts again', async () => {
    const open = [await seen('bkw-or'), await seen('bkw-add'), await seen('bkw-give-day')], says = tidy(await page.locator(BOX + ' [data-testid="bkw-more"]').innerText());
    await shot('box-more-1366');
    await page.click(BOX + ' [data-testid="bkw-more"]'); /* left open by the step above */
    const shut = [await seen('bkw-or'), await seen('bkw-add'), await seen('bkw-give-day')];
    await page.click(BOX + ' [data-testid="bkw-try-open"]');
    const tried = await seen('bkw-try-rows');
    return { ok: open.every(Boolean) && shut.every((one) => !one) && says === 'Less' && tried, saw: JSON.stringify({ open, shut, says, tried }) };
  });
  await w.step('BX6', 'the sentence saves: the words, the ledger, the posting amount', async () => {
    await rulesPage();
    await newRule();
    await name('WESTGATE FUEL');
    await page.evaluate(() => {
      bkwPicked('bkw_post', bkwChoices(true).find((one) => one.keys.includes('6080')).value);
      bkwPicked('bkw_tax', bkwTaxKinds(bkToday()).find((one) => one.rate > 0).id);
    });
    await limit('200.00');
    await page.click('[data-testid="bkw-save"]');
    await page.waitForTimeout(2600);
    const made = S.sent.filter((one) => one.act === 'save')[0] || {}, post = S.sent.filter((one) => one.act === 'post_on')[0] || {};
    const words = (((made.when || {}).text || [])[0] || {});
    return { ok: /westgate fuel/i.test(String(words.values || words.value)) && post.limit_minor === 20000, saw: JSON.stringify({ made, post }) };
  });
  await w.step('BX6b', 'the x on "above that" leaves larger lines to the person: nothing above the posting amount is taken', async () => {
    await rulesPage();
    await statement(LINES);
    S.sent.length = 0;
    await newRule();
    await name('WESTGATE FUEL');
    await page.evaluate(() => { bkwPicked('bkw_post', bkwChoices(true).find((one) => one.keys.includes('6080')).value); bkwPicked('bkw_tax', bkwTaxKinds(bkToday()).find((one) => one.rate > 0).id); });
    await limit('200.00');
    await page.click(BOX + ' [data-testid="bkw-above-stop"]');
    const left = tidy(await page.locator(BOX + ' [data-testid="bkw-stopped"]').innerText()), fit = await count();
    await page.click('[data-testid="bkw-save"]');
    await page.waitForTimeout(2600);
    const made = S.sent.filter((one) => one.act === 'save')[0] || {};
    return { ok: /leaves it to you/.test(left) && /^2 of your last 5/.test(fit) && (made.when || {}).amount_to === 20000, saw: JSON.stringify({ left, fit, when: made.when }) };
  });
  await w.step('BX7', 'a kept rule for one bank account opens with More open', async () => {
    await rulesPage();
    await page.evaluate((id) => bkpEdit(id), KEPT.id);
    await page.waitForSelector(BOX + ' [data-testid="bkw-more"]', { timeout: 8000 });
    const open = [await seen('bkw-or'), await seen('bkw-add')];
    return { ok: open.every(Boolean), saw: JSON.stringify(open) };
  });
  await w.step('BX8', 'on a phone the box stands inside the screen', async () => {
    await rulesPage(390, 844);
    await statement(LINES);
    await newRule();
    await name('WESTGATE FUEL');
    await limit('200.00');
    await page.locator(BOX + ' [data-testid="bkw-count"]').first().scrollIntoViewIfNeeded();
    await shot('box-lines-390-lines');
    await page.locator(BOX + ' [data-testid="bkw-value1"]').scrollIntoViewIfNeeded();
    const wide =await page.evaluate(() => { const box = document.querySelector('#acc_sheet'); return { over: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth - window.innerWidth }; });
    await shot('box-lines-390');
    return { ok: wide.over <= 1 && wide.page <= 1, saw: JSON.stringify(wide) };
  });
};

W.run('bank-rule-box-1231', walk);
