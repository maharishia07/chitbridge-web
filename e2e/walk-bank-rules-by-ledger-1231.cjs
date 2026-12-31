#!/usr/bin/env node
/**
 * e2e/walk-bank-rules-by-ledger-1231.cjs — Bank rules "By ledger" (31 Dec 2026), and the names offered while a word is typed.
 * Black box, a stand-in api answering inside the page. The stand-in's preview answers HAND figures for the amounts typed; it proves what the page ASKS and SHOWS, not the books' own split.
 *   HAND  ten rules: insurance (posts to 150.00), stationers (suggests), fuel 3 names to 200.00 and 1 to 80.00 (posts), seven that suggest = 13 rows, 5 post. 185.00 = 168.18 + 16.82.
 *   Pictures at 1138 and 390 are kept in e2e/shots for a person to judge.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-rules-by-ledger-1231.cjs [--show]
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;

const CSV = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '07/12/26,EFTPOS WESTGATE FUEL,,07/12/26,185.00,,9815.00', '08/12/26,PAPER PLUS 0042,,08/12/26,75.50,,9739.50'].join('\n');
const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'expense', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null, { nature: 'asset' }), account('1500', 'Bank', 'bank', 'G-BANK', { nature: 'asset' }), account('6080', 'Motor vehicle', 'motor_vehicle', null),
  account('6090', 'Bank charges', 'bank_charges', null), account('6150', 'Insurance', 'insurance', null), account('6200', 'Rent', 'rent', null)];
const has = (...values) => ({ field: 'description', op: 'has', values });
const rule = (n, code, values, when, extra) => Object.assign({ id: 'a0000000-0000-4000-8000-0000000000' + (10 + n), side: 'out', on: true, general: false, when: Object.assign({ match: 'all', text: [has(...values)] }, when), answer: { type: 'expense', class: code, paid_from: 'bank' }, posted: 0 }, extra);
const posting = (limit_minor, posted) => ({ posts: { limit_minor }, posted });
const RULES = [rule(1, '6150', ['HARBOUR INSURANCE'], {}, posting(15000, 2)), rule(2, '6200', ['STATIONERS'], {}),
  rule(3, '6080', ['MILLBRIDGE FUEL', 'EASTVALE FUEL', 'WESTGATE FUEL'], { amount_to: 20000, any_of: [{ text: [has('HIGHWAY FUEL')], amount_to: 8000 }] }, posting(20000, 3))]
  .concat(['INTEREST', 'CITY PROPERTY', 'CORNER PHONE', 'ACCOUNT FEE', 'OVEN REPAIR', 'PAPER PLUS', 'QUILLSTONE COURIERS'].map((name, at) => rule(4 + at, at === 3 ? '6090' : '6200', [name], {})));
/** the stand-in's preview: hand figures by the amount asked, never worked out here */
const ENTRY = { 18500: [16818, 1682], 20000: [18182, 1818], 20100: [18273, 1827] };
const preview = (body) => {
  const minor = Math.round(Number(body.amount) * 100) + Number(body.input_tax_minor || 0), split = ENTRY[minor]; /* a taxed expense is sent as the net plus the tax inside the bank figure */
  if (!split) return { ok: false, balanced: false, lines: [], refusals: [{ message: 'no hand figure for ' + JSON.stringify(body).slice(0, 200) }] };
  return { ok: true, balanced: true, totals: { dr_minor: minor, cr_minor: minor }, refusals: [], lines: [{ ledger: 'Motor vehicle', dr_minor: split[0], cr_minor: 0 }, { ledger: 'GST paid', dr_minor: split[1], cr_minor: 0 }, { ledger: 'Bank', dr_minor: 0, cr_minor: minor }] };
};
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country_code: 'AU', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ country: 'AU', asked: {}, tax: { registered: true, input_credit: true } }),
  '/api/books/health': () => Object.assign(books.health(), { currency: 'AUD', country: { country: { code: 'AU' } } }),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/ledger/1500': (S, range) => books.ledger('1500', 'Bank', [], Object.assign({ opening_minor: 1000000, closing_minor: 1000000 }, range)),
  '/api/books/bank/answers': () => ({ answers: [{ narration: 'EFTPOS WESTGATE FUEL', account_code: '6080', account_name: 'Motor vehicle', side: 'out', n: 7, last_date: '2026-12-01' }] }),

  '/api/books/bank/rules': (S) => ({ kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: true, conditions: S.written, posting: true })
};
const answer = (S) => (r) => {
  const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
  if (write && p === '/api/books/preview') { const body = r.request().postDataJSON() || {}; S.asked.push(body); const say = () => J(r, 200, preview(body.body || body)); return S.late ? new Promise((done) => setTimeout(done, S.late)).then(say) : say(); }
  if (write || !READS[p]) return J(r, 200, {});
  return J(r, 200, READS[p](S, { from: u.searchParams.get('from') || '2026-04-01', to: u.searchParams.get('to') || '2026-12-14' }));
};
const tidy = (words) => String(words || '').replace(/\s+/g, ' ').trim();
const ROW = '[data-testid="bkrl-row"]', OPEN = '[data-testid="bkrl-open"]', AMOUNT = '[data-testid="bkrl-amount"]';
const rowOf = (page, name) => page.locator(ROW).filter({ hasText: name }).first();

const walk = async (w) => {
  const { page, ctx, base } = w, S = { asked: [], written: RULES };
  await ctx.route('**/api/**', answer(S));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, JSON.stringify(Object.assign(JSON.parse(W.session('Fixture Owner', 'Fixture Shop')), { country: 'AU', currency: 'AUD' })));
  await page.setViewportSize({ width: 1138, height: 800 });
  page.on('dialog', (ask) => ask.accept().catch(() => {})); /* the browser's "leave?" when a step leaves a rule half written */
  const rulesPage = async () => { await page.goto(base + '/accounts.html#bankrules'); await page.reload(); await page.waitForSelector(ROW, { timeout: 20000 }); };
  const shot = (name) => page.screenshot({ path: 'e2e/shots/' + name + '.png', fullPage: true });
  const open = async (name) => { await rowOf(page, name).click(); await page.waitForSelector(AMOUNT, { timeout: 8000 }); };
  const type = async (text) => { await page.fill(AMOUNT, text); await page.locator(AMOUNT).press('Tab'); await page.waitForTimeout(700); };
  const inside = async () => tidy(await page.locator(OPEN).innerText().catch(() => ''));

  await rulesPage();
  const taxed = await page.evaluate(() => (bkwTaxKinds(bkToday()).find((one) => one.rate > 0) || {}).id);
  RULES[2].answer.tax_kind = taxed; /* the fuel rule carries the country's tax, as its pack names it */

  await w.step('L1', 'By ledger is the view seen first: 13 rows under their ledgers, 5 of them post by themselves', async () => {
    await rulesPage();
    const rows = await page.locator(ROW).count(), heads = (await page.locator('[data-testid="bkrl-ledger"]').allInnerTexts()).map(tidy);
    const posts = heads.reduce((sum, head) => sum + Number((head.match(/(\d+) of \d+ post/) || [0, 0])[1]), 0);
    await shot('by-ledger-1138');
    return { ok: rows === 13 && posts === 5 && heads.length === 4 && /^6080.*4 of 4 post by themselves · 3 posted so far/.test(heads[0]), saw: JSON.stringify({ rows, posts, heads }) };
  });
  await w.step('L2', 'a posting row says both: up to its amount it posts, above it waits', async () => {
    /* each amount with what happens at it: the n-th amount line beside the n-th pill */
    const steps = (name) => rowOf(page, name).evaluate((row) => {
      const said = (cell) => Array.from(cell.querySelectorAll('.bkrsg-line'), (one) => one.textContent.replace(/\s+/g, ' ').trim());
      const does = said(row.cells[row.cells.length - 1]);
      return said(row.cells[1]).map((amount, at) => amount + ' = ' + does[at]).join(' | ');
    });
    const west = await steps('WESTGATE FUEL'), highway = await steps('HIGHWAY FUEL'), paper = await steps('PAPER PLUS');
    return { ok: /^up to \S*200\.00 = posts by itself \| above \S*200\.00 = leaves it to you$/.test(west) && /^up to \S*80\.00 = posts by itself \| above \S*80\.00 = leaves it to you$/.test(highway) && paper === 'any amount = suggests', saw: JSON.stringify({ west, highway, paper }) };
  });
  await w.step('L3', 'a row opens with an empty amount (no statement read) and no entry until one is typed', async () => {
    await open('WESTGATE FUEL');
    const value = await page.inputValue(AMOUNT), legs = await page.locator('[data-testid="bkrl-leg"]').count();
    return { ok: value === '' && legs === 0 && S.asked.length === 0, saw: JSON.stringify({ value, legs, asked: S.asked.length }) };
  });
  await w.step('L4', '185.00 typed: the entry asked of the preview is shown with its total and tick, and it posts by itself', async () => {
    await type('185.00');
    const legs = (await page.locator('[data-testid="bkrl-leg"]').allInnerTexts()).map(tidy), said = await inside();
    await shot('by-ledger-open-1138');
    const sent = (S.asked.slice(-1)[0] || {}).body || S.asked.slice(-1)[0] || {};
    return { ok: sent.input_tax_minor === 1682 && sent.tax_invoice === 'not_asked' && legs.length === 3 && /168\.18/.test(legs[0]) && /16\.82/.test(legs[1]) && /Total ✓/.test(said) && /It posts by itself\./.test(said), saw: JSON.stringify({ legs, sent: S.asked.slice(-1), said: said.slice(0, 200) }) };
  });
  await w.step('L4b', 'at 730 high, the opened line and the total of its entry are both in view', async () => {
    await page.setViewportSize({ width: 1366, height: 730 });
    await rulesPage();
    await open('HIGHWAY FUEL');
    ENTRY[6000] = [5455, 545];
    await type('60.00');
    const at = await page.evaluate(() => ({ head: document.querySelector('#bk_body .bkrl tr.cbo-head').getBoundingClientRect().top, total: document.querySelector('[data-testid="bkrl-je"] tbody tr:last-child').getBoundingClientRect().bottom, high: window.innerHeight }));
    await page.screenshot({ path: 'e2e/shots/by-ledger-open-730.png' });
    await page.setViewportSize({ width: 1138, height: 800 });
    await rulesPage();
    await open('WESTGATE FUEL');
    await type('185.00');
    return { ok: at.head >= 0 && at.total <= at.high, saw: JSON.stringify(at) };
  });
  await w.step('L5','the two ways set the amount and mark the one that holds; above, it waits', async () => {
    await page.click('[data-testid="bkrl-above"]');
    await page.waitForTimeout(700);
    const above = { value: await page.inputValue(AMOUNT), mark: await page.getAttribute('[data-testid="bkrl-above"]', 'aria-pressed'), said: await inside() };
    const size = page.viewportSize();
    for (const [wide, high] of [[1366, 900], [390, 844]]) { /* the sentence as a person sees it, on a desk and a phone */
      await page.setViewportSize({ width: wide, height: high });
      await page.locator('[data-testid="bkrl-above"]').first().scrollIntoViewIfNeeded();
      await shot('ledger-above-' + wide);
    }
    await page.setViewportSize(size);
    await page.click('[data-testid="bkrl-up-to"]');
    await page.waitForTimeout(700);
    const upTo = { value: await page.inputValue(AMOUNT), mark: await page.getAttribute('[data-testid="bkrl-up-to"]', 'aria-pressed') };
    return { ok: /201\.00/.test(above.value) && above.mark === 'true' && /Above .*200\.00 it waits for your Yes\./.test(above.said) && /182\.73/.test(above.said) &&/200\.00/.test(upTo.value) && upTo.mark === 'true', saw: JSON.stringify({ above, upTo }).slice(0, 400) };
  });
  await w.step('L5b', 'a row held by the posting limit: above it the entry is still shown and the line waits', async () => {
    await open('HARBOUR INSURANCE');
    ENTRY[15100] = [13727, 1373];
    await page.click('[data-testid="bkrl-above"]');
    await page.waitForTimeout(700);
    const said = await inside(), legs = await page.locator('[data-testid="bkrl-leg"]').count();
    return { ok: legs === 3 && /Above .*150\.00 it waits for you\./.test(said), saw: said.slice(0, 300) };
  });
  await w.step('L5c', 'a box at 50.00 inside a rule at 200.00: 40.00 posts by itself, 60.00 waits above 50.00', async () => {
    const toll = rule(11, '6080', ['NORTHSIDE TOLL'], { post_to_minor: 5000 }, posting(20000, 0));
    S.written = RULES.concat([toll]);
    ENTRY[4000] = [3636, 364];
    await rulesPage();
    const row = tidy(await rowOf(page, 'NORTHSIDE TOLL').innerText());
    await open('NORTHSIDE TOLL');
    await type('40.00');
    const low = await inside();
    await type('60.00');
    const high = await inside(), mark = await page.getAttribute('[data-testid="bkrl-above"]', 'aria-pressed');
    S.written = RULES;
    await rulesPage();
    return { ok: /up to .*50\.00/.test(row) && /It posts by itself\./.test(low) && /[Aa]bove [^0-9]*50\.00/.test(high) && !/It posts by itself\./.test(high) && mark === 'true', saw: JSON.stringify({ row, low: low.slice(-160), high: high.slice(-200), mark }) };
  });
  await w.step('L6','one line open at a time; See the ledger and Change the rule are there', async () => {
    await open('STATIONERS');
    const opened = await page.locator(OPEN).count(), ledger = await page.locator('[data-testid="bkrl-ledger-open"]').count(), change = await page.locator('[data-testid="bkrl-change"]').count();
    return { ok: opened === 1 && ledger === 1 && change === 1, saw: JSON.stringify({ opened, ledger, change }) };
  });
  await w.step('L6b', 'at 1423 x 903 with three entry lines, every row opened shows its whole box: both presses at the foot are in view', async () => {
    await page.setViewportSize({ width: 1423, height: 903 });
    await rulesPage();
    const rows = await page.locator(ROW).count(), bad = [];
    for (let at = 0; at < rows; at++) {
      await page.locator(ROW).nth(at).click();
      await page.waitForSelector(AMOUNT, { timeout: 8000 });
      await type('185.00');
      const seen = await page.evaluate(() => {
        const foot = [...document.querySelectorAll('[data-testid="bkrl-open"] .cbpt-act button')];
        const cut = foot.filter((one) => { const box = one.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.bottom - 2); return !(box.bottom <= window.innerHeight && hit && one.contains(hit)); });
        return { presses: foot.length, cut: cut.length, legs: document.querySelectorAll('[data-testid="bkrl-leg"]').length, bottom: Math.round(Math.max(...foot.map((one) => one.getBoundingClientRect().bottom))), high: window.innerHeight };
      });
      if (seen.cut || seen.presses !== 2 || seen.legs !== 3) bad.push(Object.assign({ row: at }, seen));
      if (seen.cut && bad.length === 1) await page.screenshot({ path: 'e2e/shots/by-ledger-cut-1423.png' });
      if (at === rows - 1) await page.screenshot({ path: 'e2e/shots/by-ledger-last-1423.png' });
      await page.locator(ROW).nth(at).click();
    }
    await page.setViewportSize({ width: 1138, height: 800 });
    await rulesPage();
    return { ok: rows === 13 && !bad.length, saw: JSON.stringify({ rows, bad: bad.slice(0, 4), count: bad.length }) };
  });
  await w.step('L6c', 'a row far down with a tall head, the entry answering late: after "Above", then "Up to", the whole box is in view', async () => {
    const long = rule(12, '6200', ['ZEBRA TOLL ROAD AND HARBOUR BRIDGE PASS NORTHERN SECTION QUARTERLY ACCOUNT'], {}, posting(20000, 0));
    long.answer.tax_kind = taxed;
    S.written = RULES.concat([long]);
    S.late = 500;
    const seen = [];
    for (const room of [0, 120, 240, 360]) {
      await page.setViewportSize({ width: 1423, height: 903 });
      await rulesPage();
      const row = rowOf(page, 'ZEBRA TOLL');
      await row.evaluate((line, gap) => { line.scrollIntoView({ block: 'end' }); let pane = line.parentElement; while (pane && !(pane.scrollHeight > pane.clientHeight && /auto|scroll/.test(getComputedStyle(pane).overflowY))) pane = pane.parentElement; if (pane) pane.scrollTop -= gap; }, room);
      await row.click();
      await page.click('[data-testid="bkrl-above"]');
      await page.waitForSelector('[data-testid="bkrl-leg"]', { timeout: 8000 });
      await page.click('[data-testid="bkrl-up-to"]');
      await page.waitForTimeout(1400);
      seen.push(await page.evaluate(() => {
        const foot = [...document.querySelectorAll('[data-testid="bkrl-open"] .cbpt-act button')];
        const cut = foot.filter((one) => { const box = one.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.bottom - 2); return !(box.bottom <= window.innerHeight && hit && one.contains(hit)); });
        const head = document.querySelector('#bk_body .bkrl tr.cbo-head').getBoundingClientRect(), open = document.querySelector('[data-testid="bkrl-open"]').getBoundingClientRect();
        return { cut: cut.length, legs: document.querySelectorAll('[data-testid="bkrl-leg"]').length, head: Math.round(head.top), tall: Math.round(open.bottom - head.top), bottom: Math.round(Math.max(...foot.map((one) => one.getBoundingClientRect().bottom))) };
      }));
      await page.screenshot({ path: 'e2e/shots/by-ledger-late-' + room + '.png' });
      /* what is in the box grows once more after it was brought into view: the view has to follow */
      await page.evaluate(() => { const said = document.querySelector('[data-testid="bkrl-say"]'); said.style.paddingBottom = '48px'; });
      await page.waitForTimeout(400);
      seen[seen.length - 1].grown = await page.evaluate(() => [...document.querySelectorAll('[data-testid="bkrl-open"] .cbpt-act button')].filter((one) => { const box = one.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.bottom - 2); return !(box.bottom <= window.innerHeight && hit && one.contains(hit)); }).length);
    }
    S.written = RULES; S.late = 0;
    await page.setViewportSize({ width: 1138, height: 800 });
    await rulesPage();
    return { ok: seen.every((one) => !one.cut && !one.grown && one.legs === 3), saw: JSON.stringify(seen) };
  });
  await w.step('L7', 'on a phone each line stands inside the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await rulesPage();
    await open('WESTGATE FUEL');
    await type('185.00');
    const wide = await page.evaluate(() => Array.from(document.querySelectorAll('#bk_body .bkrl td, #bk_body .bkrl-in, #bk_body .bkrl-je')).filter((one) => one.getBoundingClientRect().right > window.innerWidth + 1).length);
    await shot('by-ledger-390');
    await page.setViewportSize({ width: 1138, height: 800 });
    return { ok: wide === 0, saw: 'parts past the edge: ' + wide };
  });
  await w.step('L8', 'By rule is chosen in View, and remembered after a reload', async () => {
    await rulesPage();
    await page.click('[data-testid="bkp-view"]');
    await page.getByText('By rule', { exact: true }).last().click();
    await page.waitForSelector('[data-testid="bkp-row"]', { timeout: 8000 });
    await page.reload();
    await page.waitForSelector('[data-testid="bkp-row"]', { timeout: 20000 });
    const ledgerRows = await page.locator(ROW).count();
    return { ok: ledgerRows === 0, saw: 'by-ledger rows after reload: ' + ledgerRows };
  });
  await w.step('N1', 'typing "wes" in a new rule offers WESTGATE FUEL, and a press makes a chip', async () => {
    await page.click('[data-testid="bkp-new"]');
    await page.waitForSelector('[data-testid="bkw-value1"]', { timeout: 8000 });
    await page.locator('[data-testid="bkw-value1"]').pressSequentially('wes');
    await page.waitForSelector('[data-testid="bkw-suggest-row"]', { timeout: 8000 }).catch(() => {});
    const offered = (await page.locator('[data-testid="bkw-suggest-row"]').allInnerTexts()).map(tidy);
    await shot('suggest-1138');
    if (offered.length) await page.locator('[data-testid="bkw-suggest-row"]').first().click();
    const state = await page.evaluate(() => ({ code: bkshStatementAccount().code, accounts: (BANK_PAGE.accts || []).length, read: Object.keys(BANK_ANSWERS.rows), said: BANK_ANSWERS.said })); /* diagnostics: what the page holds to name from */
    const after = tidy(await page.locator('body').innerText()), left = await page.inputValue('[data-testid="bkw-value1"]');
    return { ok: offered.length >= 1 && /WESTGATE FUEL/.test(offered[0]) && /7 lines/.test(offered[0]) && /WESTGATE FUEL/.test(after) && left === '', saw: JSON.stringify({ offered, left, state }) };
  });
  await w.step('N2', 'the list on a phone stands inside the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/accounts.html#bankrules'); /* a fresh rule: a name already in the rule is not offered again */
    await page.reload();
    await page.click('[data-testid="bkp-new"]', { timeout: 20000 });
    await page.locator('[data-testid="bkw-value1"]').pressSequentially('we');
    await page.waitForSelector('[data-testid="bkw-suggest"]', { timeout: 8000 }).catch(() => {});
    const box = await page.locator('[data-testid="bkw-suggest"]').boundingBox();
    await shot('suggest-390');
    return { ok: !!box && box.x >= 0 && box.x + box.width <= 391, saw: JSON.stringify(box) };
  });
  await w.step('N3', 'chips: fourteen names typed, "+ more" shows all, x takes one out, Undo brings it back, a press on a name takes it back into the box', async () => {
    await page.setViewportSize({ width: 1138, height: 800 });
    await page.goto(base + '/accounts.html#bankrules');
    await page.reload();
    await page.click('[data-testid="bkp-new"]', { timeout: 20000 });
    const box = page.locator('[data-testid="bkw-value1"]');
    for (let n = 1; n <= 14; n++) { await box.pressSequentially('TOLL ' + String.fromCharCode(64 + n) + 'X'); await box.press('Enter'); }
    const count = () => page.locator('[data-testid="bkw-chip1"]').count();
    const first = await count(), more = await page.locator('[data-testid="bkw-chip-more1"]').count();
    if (more) await page.click('[data-testid="bkw-chip-more1"]');
    const all = await count();
    await page.locator('[data-testid="bkw-chip-out1"]').first().click();
    const out = await count();
    await page.click('[data-testid="bkw-word-back1"]');
    const back = await count();
    await page.locator('[data-testid="bkw-chip-change1"]').nth(1).click();
    const changed = await count(), held = await box.inputValue();
    return { ok: more === 1 && first < 14 && all === 14 && out === 13 && back === 14 && changed === 13 && held === 'TOLL BX', saw: JSON.stringify({ first, more, all, out, back, changed, held }) };
  });
  await w.step('S1','after a statement is read, a line shows its last real amount', async () => {
    await page.setViewportSize({ width: 1138, height: 800 });
    await page.goto('about:blank'); /* N3 leaves a rule half written: a step inside the page would meet "Leave without saving?" and, at times, stay */
    await page.goto(base + '/accounts.html#bank');
    await page.waitForSelector('[data-testid="bank-file"]', { timeout: 20000 }).catch(async () => { throw new Error('no statement box, at ' + tidy(await page.locator('#bk_body').innerText()).slice(0, 120)); });
    await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await page.waitForTimeout(2500);
    if (await page.locator('[data-testid="bank-currency"]').count()) { await page.fill('[data-testid="bank-currency"]', 'AUD'); await page.click('[data-testid="bank-currency-go"]'); await page.waitForTimeout(1500); }
    await page.evaluate(() => { localStorage.setItem(bkbKey('bkrl:view'), JSON.stringify('ledger')); BKRL.view = ''; location.hash = 'bankrules'; });
    await page.waitForSelector(ROW, { timeout: 20000 }).catch(async () => { throw new Error('no rows, at ' + tidy(await page.locator('#bk_body').innerText()).slice(0, 120)); });
    await open('WESTGATE FUEL');
    await page.waitForTimeout(700);
    const value = await page.inputValue(AMOUNT);
    return { ok: value === '185.00', saw: 'amount "' + value + '"' };
  });
  await w.step('S1b', 'at 1423 x 903, a row low in the list whose amount is filled from the statement: one press opens it and both presses are in view', async () => {
    ENTRY[7550] = [6864, 686];
    const seen = [];
    for (const name of ['PAPER PLUS', 'WESTGATE FUEL']) {
      await page.setViewportSize({ width: 1423, height: 903 });
      await rowOf(page, name).click(); /* no typing: the box opens with the statement's own amount and fills by itself */
      await page.waitForSelector('[data-testid="bkrl-leg"]', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(900);
      seen.push(await page.evaluate(() => {
        const foot = [...document.querySelectorAll('[data-testid="bkrl-open"] .cbpt-act button')];
        const cut = foot.filter((one) => { const box = one.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.bottom - 2); return !(box.bottom <= window.innerHeight && hit && one.contains(hit)); });
        const open = document.querySelector('[data-testid="bkrl-open"]').getBoundingClientRect();
        return { presses: foot.length, cut: cut.length, legs: document.querySelectorAll('[data-testid="bkrl-leg"]').length, top: Math.round(open.top), bottom: Math.round(open.bottom), high: window.innerHeight };
      }));
      await page.screenshot({ path: 'e2e/shots/by-ledger-filled-' + seen.length + '.png' });
      await rowOf(page, name).click();
    }
    await page.setViewportSize({ width: 1138, height: 800 });
    return { ok: seen.every((one) => one.presses === 2 && !one.cut && one.legs === 3), saw: JSON.stringify(seen) };
  });
  await w.step('S2','Add a statement to its last step: the box says what the rules posted, OK leads on', async () => {
    const seen = [];
    await ctx.route('**/api/books/bank/**', (r) => {
      const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
      const file = { id: 'f1', account_id: 'acc-1500', period_from: '2026-12-07', period_to: '2026-12-08', currency: 'AUD', name: 'statement.csv', size: CSV.length, mime: 'text/csv', kind: 'bank_statement', source: 'owner', overlaps: false, added_at: '2026-12-31T00:00:00Z', reads: 0 };
      if (write && p === '/api/books/bank/statement-files') { seen.push('kept'); return J(r, 200, { file }); }
      if (!write && p === '/api/books/bank/statement-files') { /* the statements box: one account, the file once it is kept */
        const kept = seen.includes('kept') ? [file] : [];
        return J(r, 200, { currency: 'AUD', today: '2026-12-31', months: ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], accounts: [{ account_id: 'acc-1500', code: '1500', name: 'Bank', label: null }], cells: [], files: kept, total: kept.length, next: null, older: 0 });
      }
      if (!write && p === '/api/books/bank/statement-files/f1/file') { seen.push('read'); return r.fulfill({ status: 200, contentType: 'text/csv', body: CSV }); }
      if (write && p === '/api/books/bank/rules/post') {
        const sent = r.request().postDataJSON() || {}, line = (sent.lines || []).find((one) => /WESTGATE/.test(one.description));
        seen.push('post ' + (sent.lines || []).length);
        return J(r, 200, { posted: line ? [{ ref: line.ref, entry_id: 'e1', entry_no: 'MJ/26-27/0031', rule_id: RULES[2].id }] : [], waits: [] });
      }
      return r.fallback();
    });
    await page.goto(base + '/accounts.html#bank/add');
    await page.reload();
    await page.waitForSelector('[data-testid="bank-add-file"]', { state: 'attached', timeout: 20000 });
    await page.setInputFiles('[data-testid="bank-add-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    const keep = '[data-testid="bank-add-keep"]', asks = ['[data-testid="bank-add-confirm"]', '[data-testid="bank-currency-go"]', '[data-testid="bank-add-pick-go"]'];
    for (let turn = 0; turn < 5 && !(await page.locator(keep).count()); turn++) {
      await page.waitForSelector(asks.concat(keep).join(', '), { timeout: 15000 }).catch(async () => { throw new Error('no question, at ' + tidy(await page.locator('#bk_body').innerText()).slice(0, 200)); });
      if (await page.locator(asks[0]).count()) await page.click(asks[0]);
      else if (await page.locator(asks[1]).count()) { await page.fill('[data-testid="bank-currency"]', 'AUD'); await page.click(asks[1]); }
      else if (await page.locator(asks[2]).count()) { await page.selectOption('#bka_pick', '1500'); await page.click(asks[2]); }
    }
    await page.click(keep);
    await page.waitForSelector('[data-testid="bkrs-ok"]', { timeout: 20000 }).catch(async () => { throw new Error('no box (' + seen.join(', ') + '), at ' + tidy(await page.locator('#bk_body').innerText()).slice(0, 250)); });
    const box = tidy(await page.locator('[data-testid="bkrs-box"]').innerText()), posted = await page.locator('[data-testid="bkrs-posted"]').count();
    await shot('add-rules-posted');
    await page.click('[data-testid="bkrs-ok"]');
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => ({ hash: location.hash, box: document.querySelectorAll('[data-testid="bkrs-box"]').length, adding: BANK_ADD.on }));
    return { ok: posted === 1 && /2 lines read\./.test(box) && /1 posted by your rules/.test(box) && /185\.00/.test(box) && /rule: "WESTGATE FUEL"/.test(box) && !/more/.test(box) && after.box === 0 && after.adding === false, saw: JSON.stringify({ box: box.slice(0, 300), posted, seen, after }) };
  });
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1138, height: 800 } };
W.run('bank-rules-by-ledger-1231', walk);
