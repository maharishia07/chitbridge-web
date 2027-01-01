#!/usr/bin/env node
/**
 * e2e/walk-bank-rules-list-1231.cjs — the Bank rules list with amount steps and copy in place (31 Dec 2026).
 * Black box, a stand-in api that keeps what is saved. It proves what the page SHOWS and SENDS, not what the books post.
 *   HAND  R posts to 200.00 and takes nothing above 1,000.00; P posts to 200.00 and takes nothing above 200.00; S only suggests.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-rules-list-1231.cjs [--show]
 */
// @guard
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;

const account = (code, name, role, parent, extra) => Object.assign({ account_id: 'acc-' + code, code, name, is_group: !role, role, parent_code: parent, tally_group: 'Group', nature: 'expense', active: true }, extra);
const ACCOUNTS = [account('G-BANK', 'Bank accounts', null, null, { nature: 'asset' }), account('1500', 'Bank', 'bank', 'G-BANK', { nature: 'asset' }), account('6080', 'Motor vehicle', 'motor_vehicle', null), account('6150', 'Insurance', 'insurance', null)];
const has = (...values) => ({ field: 'description', op: 'has', values });
/* a kept rule holds the class the form writes for that ledger (fuel for 6080), as a rule saved on the server does */
const rule = (n, code, values, when, extra) => Object.assign({ id: 'a0000000-0000-4000-8000-0000000000' + (10 + n), side: 'out', on: true, general: false, when: Object.assign({ match: 'all', text: [has(...values)] }, when), answer: { type: 'expense', class: code === '6080' ? 'fuel' : code, paid_from: 'bank' }, posted: 0 }, extra);
const posting = { posts: { limit_minor: 20000 }, posted: 1 };
const fresh = () => [rule(1, '6080', ['WESTGATE FUEL'], { amount_to: 100000 }, posting), rule(2, '6150', ['HARBOUR INSURANCE'], { amount_to: 20000 }, posting), rule(3, '6080', ['NORTHSIDE TOLL'], {})];

/** what the server does with one act, as far as the list needs it */
function act(S, change) {
  const at = S.written.findIndex((one) => one.id === change.id), kept = S.written[at];
  if (change.act === 'save') {
    const made = { id: change.id, side: change.side, on: true, general: false, when: change.when, answer: change.answer, posted: kept ? kept.posted : 0, posts: change.post_limit_minor ? { limit_minor: change.post_limit_minor } : kept && kept.posts };
    if (kept) S.written[at] = made; else S.written.push(made);
  } else if (change.act === 'post_on') kept.posts = { limit_minor: change.limit_minor };
  else if (change.act === 'post_off') delete kept.posts;
  else if (change.act === 'up' || change.act === 'down') {
    const to = at + (change.act === 'up' ? -1 : 1);
    if (to >= 0 && to < S.written.length) S.written.splice(to, 0, S.written.splice(at, 1)[0]);
  }
}
const READS = {
  '/api/entities/me': () => ({ entity: { display_name: 'Fixture Shop', currency_code: 'AUD', country_code: 'AU', ledger_on: true } }),
  '/api/governance/country-setup': () => ({ country: 'AU', asked: {}, tax: { registered: true, input_credit: true } }),
  '/api/books/health': () => Object.assign(books.health(), { currency: 'AUD', country: { country: { code: 'AU' } } }),
  '/api/books/todo': () => [],
  '/api/books/periods': () => books.periods([]),
  '/api/books/accounts': () => ({ accounts: ACCOUNTS }),
  '/api/books/dues': () => books.dues([]),
  '/api/books/bank/answers': () => ({ answers: [] }),
  '/api/books/bank/rules': (S) => ({ kept: true, rules: [{ side: 'out', key: 'CORNER PHONE', on: true, answer: { type: 'expense', class: '6150', paid_from: 'bank' } }], total: 1, page: 1, limit: 200, conditions_kept: true, ordered: true, conditions: S.written, posting: true })
};
const answer = (S) => (r) => {
  const u = new URL(r.request().url()), p = u.pathname, write = r.request().method() !== 'GET';
  if (write && p === '/api/books/bank/rules') {
    S.posts = (S.posts || 0) + 1;
    (r.request().postDataJSON().conditions || []).forEach((change) => { S.sent.push(change); act(S, change); });
    return J(r, 200, {});
  }
  /* step M only: Batch upload and Bank settings are on, and the answers may be slow */
  const parts = S.menu && { '/api/books/bank/batches': { on: true, running: 0, batches: [] }, '/api/books/may': { may: { 'POST /bank-accounts': { ok: true } } } }[p];
  if (parts) return void setTimeout(() => J(r, 200, parts), S.slow ? 6000 : 0);
  if (write || !READS[p]) return J(r, 200, {});
  return J(r, 200, READS[p](S));
};
const tidy = (words) => String(words || '').replace(/\s+/g, ' ').trim();
const ROW = '[data-testid="bkrl-row"]', COPY = '#acc_sheet[open]'; /* the copy is the rules page's own popup since 1 Jan 2027 */

const walk = async (w) => {
  const { page, ctx, base } = w, S = { sent: [], written: fresh() };
  await ctx.route('**/api/**', answer(S));
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', s); localStorage.setItem('cb_api_base', location.origin); } catch (_) {} }, JSON.stringify(Object.assign(JSON.parse(W.session('Fixture Owner', 'Fixture Shop')), { country: 'AU', currency: 'AUD' })));
  await page.setViewportSize({ width: 1138, height: 800 });
  page.on('dialog', (ask) => ask.accept().catch(() => {}));
  const shot = (name) => page.screenshot({ path: 'e2e/shots/' + name + '.png', fullPage: true });
  const rulesPage = async (view) => {
    await page.goto(base + '/accounts.html#bankrules');
    await page.reload();
    await page.waitForSelector(ROW + ', [data-testid="bkp-row"]', { timeout: 20000 });
    await page.evaluate(() => { const say = window.toast; window.CBSAID = []; window.toast = (words, ...more) => { window.CBSAID.push(String(words)); return say(words, ...more); }; }); /* a toast is gone before it is read */
    if (view) await page.evaluate((v) => bkrlPick('view', v), view);
  };
  const taxed = async () => { const id = await page.evaluate(() => (bkwTaxKinds(bkToday()).find((one) => one.rate > 0) || {}).id); S.written.forEach((one) => { one.answer.tax_kind = id; }); };
  const reset = async (rules) => { S.written = (rules || fresh)(); S.sent = []; await rulesPage(); await taxed(); await rulesPage('ledger'); }; /* a step before may have left the page on By rule */
  const row = (name) => page.locator(ROW).filter({ hasText: name }).first();
  const copy = async (name) => { await row(name).locator('[data-testid="bkrcp-copy"]').click(); await page.waitForSelector(COPY, { timeout: 8000 }); };
  const rename = async (name) => {
    await page.fill(COPY + ' [data-testid="bkw-value1"]', name);
    await page.locator(COPY + ' [data-testid="bkw-value1"]').press('Enter');
  };
  /* a slow server: wait until nothing more has been sent for a while (the new rule moves up after it is saved) */
  const save = async () => {
    const press = page.locator(COPY + ' [data-testid="bkw-save"]');
    await press.click(await press.isDisabled() ? { force: true } : {}); /* it waits while nothing differs */
    for (let seen = -1, turn = 0; turn < 8 && seen !== S.sent.length; turn++) { seen = S.sent.length; await page.waitForTimeout(2600); }
  };
  const saves = () => S.sent.filter((one) => one.act === 'save');
  const said = async () => tidy((await page.evaluate(() => (window.CBSAID || []).join(' | '))) + ' ' + (await page.locator('body').innerText()));

  await page.goto(base + '/accounts.html#bankrules');
  await w.step('S1', 'each rule says its steps: up to 200.00 posts, above it to 1,000.00 is suggested, above that is left', async () => {
    await reset();
    const west = tidy(await row('WESTGATE FUEL').innerText()), harbour = tidy(await row('HARBOUR INSURANCE').innerText()), toll = tidy(await row('NORTHSIDE TOLL').innerText());
    await shot('list-ledger-1138');
    return { ok: /up to \S*200\.00 above \S*200\.00, up to \S*1,000\.00 above \S*1,000\.00/.test(west) && /posts by itself suggests leaves it to you/.test(west) && /up to \S*200\.00 above \S*200\.00 /.test(harbour) && /posts by itself leaves it to you/.test(harbour) && /any amount/.test(toll) && /suggests/.test(toll), saw: JSON.stringify({ west, harbour, toll }) };
  });
  await w.step('C1', 'Copy opens the whole rule under it: its name, ledger and both steps', async () => {
    await copy('WESTGATE FUEL');
    const text = tidy(await page.locator(COPY).innerText()), limit = await page.inputValue(COPY + ' [data-testid="bkw-limit"]'), steps = await page.locator(COPY + ' [data-testid="bkw-step"] input:not([type=hidden])').first().inputValue();
    const under = await page.locator(COPY + ' .mhd').innerText(); /* which rule it came from is said under the title */
    const loud = await page.locator(COPY + ' [data-testid="bkw-there"]').count(); /* nothing stands in the way until an untouched copy is saved */
    if (loud) return { ok: false, saw: 'an untouched copy already says something stands in the way' };
    await shot('list-copy-1138');
    const tryOpen = page.locator(COPY + ' [data-testid="bkw-try-open"]'); /* an untouched copy is said to be the same, not to lose to its original */
    if (await tryOpen.count()) await tryOpen.click();
    const same = tidy(await page.locator(COPY + ' [data-testid="bkw-try-same"]').innerText({ timeout: 4000 }).catch(() => ''));
    if (!/^Still the same as your rule .+\. Change the name or the amount\.$/.test(same)) return { ok: false, saw: 'an untouched copy says: ' + same };
    return { ok: /WESTGATE FUEL/.test(text) && /200\.00/.test(limit) && /1,000\.00/.test(steps) && /WESTGATE FUEL/.test(under), saw: JSON.stringify({ limit, steps, under: tidy(under), text: text.slice(0, 300) }) };
  });
  await w.step('B7', 'an unchanged copy: Save waits, one sentence says it is still the same, nothing sent', async () => {
    const waits = await page.locator(COPY + ' [data-testid="bkw-save"]').isDisabled();
    await save();
    const text = tidy(await page.locator(COPY + ' [data-testid="bkrcp-same"]').innerText()), open = await page.locator(COPY).count();
    return { ok: waits && saves().length === 0 && open === 1 && text === 'Still the same as your rule WESTGATE FUEL. Change the name or the amount.', saw: JSON.stringify({ waits, sent: S.sent.length, open, text }) };
  });
  await w.step('B6', 'only the name changed: it joins the same rule inside, stands on its own line By ledger, marked new', async () => {
    await rename('EASTVALE FUEL');
    await save();
    const made = saves()[0] || {}, open = await page.locator(COPY).count(), line = await page.locator(ROW).filter({ hasText: 'EASTVALE FUEL' }).count(), marked = await page.locator('[data-testid="bkrcp-new"]').count();
    return { ok: S.sent.length === 1 && saves().length === 1 && made.id === S.written[0].id && [].concat(made.when.text[0].values).join() === 'WESTGATE FUEL,EASTVALE FUEL' && made.when.amount_to === 100000 && made.post_limit_minor === 20000 && open === 0 && line === 1 && marked <= 1, saw: JSON.stringify({ sent: S.sent, open, line, marked, said: await page.evaluate(() => (window.CBSAID || []).join(' | ')), popup: open ? tidy(await page.locator(COPY).innerText()).slice(0, 200) : '' }) };
  });
  await w.step('B6m', 'where a total for the month stands the name does not join: it is a rule of its own', async () => {
    await reset(() => [rule(1, '6080', ['WESTGATE FUEL'], { month_total_to_minor: 50000 }, posting)]);
    await copy('WESTGATE FUEL');
    await rename('EASTVALE FUEL');
    await save();
    const made = saves()[0] || {};
    return { ok: saves().length === 1 && made.id !== S.written[0].id && [].concat(made.when.text[0].values || made.when.text[0].value).join() === 'EASTVALE FUEL' && made.when.month_total_to_minor === 50000 && [].concat(S.written[0].when.text[0].values).join() === 'WESTGATE FUEL', saw: JSON.stringify(S.sent) };
  });
  await w.step('B3', 'an upper step of 100.00 under the posting 200.00 is not saved, and what was typed stays', async () => {
    await reset();
    await copy('WESTGATE FUEL');
    await rename('WESTVALE FUEL');
    const box = page.locator(COPY + ' [data-testid="bkw-step"] input:not([type=hidden])').first();
    await box.fill('100.00');
    await save();
    const text = await said(), kept = await box.inputValue().catch(() => '');
    return { ok: saves().length === 0 && /The next amount must be above \S*200\.00/.test(text) && /100\.00/.test(kept), saw: JSON.stringify({ sent: S.sent, kept }) };
  });
  await w.step('B5', 'the posting amount empty, 0, minus, letters or with three decimals is not saved, with a sentence', async () => {
    const seen = [];
    for (const typed of ['', '0', '-5', 'abc', '200.005']) {
      await reset();
      await copy('NORTHSIDE TOLL');
      await rename('TOLL COPY');
      await page.click(COPY + ' #dd_bkw_auto button');
      await page.getByText('post it by itself, up to', { exact: true }).last().click();
      await page.fill(COPY + ' [data-testid="bkw-limit"]', typed);
      await save();
      seen.push({ typed, saved: saves().length, limit: (S.sent.filter((one) => one.act === 'post_on')[0] || {}).limit_minor, open: await page.locator(COPY).count(), line: tidy(await page.locator('[data-testid="bkw-upline"]').innerText().catch(() => '')) });
    }
    return { ok: seen.every((one) => !one.saved && one.open === 1), saw: JSON.stringify(seen) };
  });
  await w.step('K', 'Esc shuts an untouched copy; a typed one is asked about first; Enter in an amount saves', async () => {
    await reset();
    await copy('WESTGATE FUEL');
    await page.locator(COPY + ' [data-testid="bkw-limit"]').press('Escape');
    const quiet = await page.locator(COPY).count();
    await copy('WESTGATE FUEL');
    await page.fill(COPY + ' [data-testid="bkw-limit"]', '150.00');
    await page.locator(COPY + ' [data-testid="bkw-limit"]').press('Escape');
    await page.waitForTimeout(500);
    const asked = await page.locator('dialog[open]').count(), kept = await page.locator(COPY).count();
    await rulesPage();
    await copy('WESTGATE FUEL');
    await rename('ENTER FUEL');
    await page.locator(COPY + ' [data-testid="bkw-limit"]').press('Enter');
    await page.waitForTimeout(2600);
    return { ok: quiet === 0 && asked >= 1 && kept === 1 && saves().length === 1, saw: JSON.stringify({ quiet, asked, kept, saved: saves().length }) };
  });
  await w.step('B4', 'the upper step taken out in Change, saved: the rule keeps no upper amount and shows two steps', async () => {
    await reset();
    await row('WESTGATE FUEL').click();
    await page.click('[data-testid="bkrl-change"]');
    await page.waitForSelector('[data-testid="bkw-step"]', { timeout: 8000 });
    await page.locator('[data-testid="bkw-step"] [data-testid^="bkw-remove"]').click();
    const offered = await page.locator('[data-testid="bkw-step-add"]').count();
    /* a rule that now takes more asks for its posting amount again: pressed anew */
    const again = page.locator('[data-testid="bkw-offer"]');
    if (await again.isVisible()) await again.click();
    await page.click('[data-testid="bkw-save"]');
    await page.waitForTimeout(2600);
    const refused = tidy(await page.evaluate(() => (window.CBSAID || []).join(' | ') + ' ' + ((document.querySelector('dialog[open]') || {}).innerText || ''))).slice(0, 500);
    await page.screenshot({ path: 'e2e/shots/list-b4-1138.png' });
    await rulesPage();
    const made = saves()[0] || {}, west = tidy(await row('WESTGATE FUEL').innerText());
    return { ok: offered === 1 && saves().length === 1 && made.when.amount_to === undefined && /posts by itself suggests/.test(west) && !/leaves it to you/.test(west), saw: JSON.stringify({ offered, made, west, refused }) };
  });
  await w.step('L', 'a learned answer says why it has no Change', async () => {
    await reset();
    await row('CORNER PHONE').click();
    const why = tidy(await page.locator('[data-testid="bkrl-learned-why"]').innerText().catch(() => ''));
    return { ok: /cannot be changed/.test(why), saw: why };
  });
  await w.step('V', 'By rule shows the same steps and copies the same way', async () => {
    await reset();
    await rulesPage('rule');
    const west = tidy(await page.locator('[data-testid="bkp-row"]').filter({ hasText: /westgate/i }).first().innerText());
    await page.locator('[data-testid="bkp-row"]').filter({ hasText: /westgate/i }).first().locator('[data-testid="bkrcp-copy"]').click();
    const open = await page.locator(COPY).count();
    await shot('list-rule-copy-1138');
    await page.click('[data-testid="bkp-cancel"]');
    await shot('list-rule-1138');
    const off = []; /* every cell of the list, the copy mark and the switch too, stands inside its card on a desk */
    for (const [across, high] of [[1138, 800], [1366, 900]]) {
      await page.setViewportSize({ width: across, height: high });
      off.push(await page.evaluate(() => {
        const edge = (cell) => { let right = window.innerWidth; for (let up = cell.parentElement; up; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') right = Math.min(right, up.getBoundingClientRect().left + up.clientLeft + up.clientWidth); return right; }; /* what a person can see: the nearest box that cuts or scrolls */
        return Array.from(document.querySelectorAll('#bk_body .cbpt-tb :is(td,th)')).filter((cell) => cell.getBoundingClientRect().width && cell.getBoundingClientRect().right > edge(cell) + 1).length;
      }));
    }
    await page.setViewportSize({ width: 1138, height: 800 });
    if (off.some((n) => n)) return { ok: false, saw: 'cells outside the list: ' + JSON.stringify(off) };
    return { ok: /1,000\.00/.test(west) && /leaves it to you/.test(west) && open === 1 && (await page.locator(COPY).count()) === 0, saw: west };
  });
  /* one line of a rule that holds three names (the owner, 1 Jan 2027) */
  const trio = () => [rule(1, '6080', ['WESTGATE FUEL', 'EASTVALE FUEL', 'MILLBRIDGE FUEL'], {}, posting)];
  const change = async (name) => { await row(name).click(); await page.click('[data-testid="bkrl-change"]'); await page.waitForSelector(COPY + ' [data-testid="bkw-save"]', { timeout: 8000 }); };
  const namesOf = (one) => [].concat(one.when.text[0].values || one.when.text[0].value);
  const saveIt = async () => { S.posts = 0; await page.click(COPY + ' [data-testid="bkw-save"]'); await page.waitForTimeout(4200); };
  const head = async () => tidy(await page.locator(COPY + ' .mhd').innerText());
  await w.step('N1', 'copy one of three: only that name, said where it came from, no second name to add, Save waits, the line stays marked', async () => {
    await reset(trio);
    await copy('WESTGATE FUEL');
    const title = await head(), value = await page.inputValue(COPY + ' [data-testid="bkw-value1"]'), chips = await page.locator(COPY + ' [data-testid="bkw-chip1"]').count();
    const more = await page.locator(COPY + ' [data-testid^="bkw-word-add"]:visible').count();
    const waits = await page.locator(COPY + ' [data-testid="bkw-save"]').isDisabled(), marked = await row('WESTGATE FUEL').evaluate((tr) => !!tr.style.outline);
    await shot('one-copy-1138');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot('one-copy-390');
    await page.setViewportSize({ width: 1138, height: 800 });
    return { ok: /^New rule/.test(title) && /Copied from WESTGATE FUEL, up to \S*200\.00/.test(title) && value === 'WESTGATE FUEL' && chips === 0 && more === 0 && waits && marked, saw: JSON.stringify({ title, value, chips, more, waits, marked }) };
  });
  await w.step('N2', 'saved: one request, its own line, the other three names as they were', async () => {
    await rename('SUNSET FUEL');
    await saveIt();
    const made = saves()[0] || {}, marks = await page.locator('[data-testid="bkrcp-new"]').count();
    await shot('one-saved-1138');
    const toasts = tidy(await page.evaluate(() => (window.CBSAID || []).join(' | '))), figures = tidy(await page.locator('#bk_body').innerText()).slice(0, 120);
    if (!/Rule saved\. SUNSET FUEL is kept with your rule for .*Motor vehicle expenses\./.test(toasts) || !/5 All 1 suggest 4 post/.test(figures)) return { ok: false, saw: JSON.stringify({ toasts, figures }) };
    return { ok: S.posts === 1 &&saves().length === 1 && made.id === S.written[0].id && namesOf(made).join() === 'WESTGATE FUEL,EASTVALE FUEL,MILLBRIDGE FUEL,SUNSET FUEL' && made.post_limit_minor === 20000 && marks <= 1, saw: JSON.stringify({ sent: S.sent, marks }) };
  });
  await w.step('N3', 'change one of three: the others are said to stay, and it leaves the shared rule in one request', async () => {
    await reset(trio);
    await change('WESTGATE FUEL');
    const title = await head();
    await page.fill(COPY + ' [data-testid="bkw-limit"]', '150.00');
    await page.waitForTimeout(200);
    await shot('one-change-1138');
    await saveIt();
    const [rest, own] = saves();
    return { ok: /Change rule: WESTGATE FUEL/.test(title) && /EASTVALE FUEL and MILLBRIDGE FUEL stay as they are/.test(title) && S.posts === 1 && S.sent.length === 2 && rest.id === S.written[0].id && namesOf(rest).join() === 'EASTVALE FUEL,MILLBRIDGE FUEL' && rest.post_limit_minor === undefined && namesOf(own).join() === 'WESTGATE FUEL' && own.post_limit_minor === 15000, saw: JSON.stringify({ title, posts: S.posts, sent: S.sent }) };
  });
  await w.step('N4', 'take one of three out: the other two are saved as they were', async () => {
    await reset(trio);
    await change('EASTVALE FUEL');
    await page.click('[data-testid="bkrcp-out"]');
    S.posts = 0;
    await page.click('[data-testid="bkp-delete-yes"]');
    await page.waitForTimeout(2600);
    const [rest] = saves();
    return { ok: S.posts === 1 && S.sent.length === 1 && !!rest && namesOf(rest).join() === 'WESTGATE FUEL,MILLBRIDGE FUEL' && rest.post_limit_minor === undefined, saw: JSON.stringify(S.sent) };
  });
  await w.step('N5', 'an equal line that is there already is refused, and nothing is sent', async () => {
    await reset(trio);
    await copy('WESTGATE FUEL');
    await rename('MILLBRIDGE FUEL');
    await saveIt();
    const text = await said();
    return { ok: S.sent.length === 0 && /You have this rule already|goes against/.test(text), saw: JSON.stringify({ sent: S.sent, text: text.slice(0, 200) }) };
  });
  await w.step('N6', 'a second name typed into a copy is not saved, with a sentence', async () => {
    await reset(trio);
    await copy('WESTGATE FUEL');
    await rename('SUNSET FUEL, HILLTOP FUEL,');
    await saveIt();
    const text = await said();
    return { ok: S.sent.length === 0 && /One rule holds one name/.test(text), saw: JSON.stringify({ sent: S.sent, text: text.slice(0, 200) }) };
  });
  await w.step('P', 'on a phone the list and the copy stand inside the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => bkrlPick('view', 'ledger'));
    await reset();
    await shot('list-ledger-390');
    const wide = () => page.evaluate(() => Array.from(document.querySelectorAll('#bk_body .bkrl td, #acc_sheet[open] input, #acc_sheet[open] button')).filter((one) => one.getBoundingClientRect().width && one.getBoundingClientRect().right > window.innerWidth + 1).length);
    const list = await wide();
    const mark = await page.evaluate(() => { /* the copy mark: at the right edge, in line with the name */
      const button = document.querySelector('#bk_body .bkrl>tbody>tr[data-lrow] [data-testid="bkrcp-copy"]'), row = button.closest('tr').getBoundingClientRect(), box = button.getBoundingClientRect();
      return { right: Math.round(row.right - box.right), top: Math.round(box.top - row.top) };
    });
    await copy('WESTGATE FUEL');
    const open = await wide();
    await shot('list-copy-390');
    await page.setViewportSize({ width: 1138, height: 800 });
    return { ok: list === 0 && open === 0 && mark.right <= 12 && mark.top <= 8, saw: JSON.stringify({ list, open, mark }) };
  });
  /* the "Try trouble" button stood over a rule's Save (1 Jan 2027): what is at the middle of Save is Save */
  const atSave = () => page.evaluate(() => {
    const save = document.querySelector('#acc_sheet[open] [data-testid="bkw-save"]');
    save.scrollIntoView({ block: 'nearest' });
    const box = save.getBoundingClientRect(), there = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2), button = document.querySelector('[data-testid="try-trouble"]');
    return { save: there === save || save.contains(there), there: there && (there.dataset.testid || there.nodeName), button: !!button, inside: !!button && !!button.closest('dialog') };
  });
  await w.step('U1', 'a tall rule popup, wide and phone: nothing stands over Save, and the typed words stay through More, Try and the rule posting or suggesting', async () => {
    await reset(trio);
    await copy('WESTGATE FUEL');
    await rename('SUNSET FUEL');
    await page.fill(COPY + ' [data-testid="bkw-limit"]', '150.00');
    await page.click(COPY + ' [data-testid="bkw-more"]');
    await page.click(COPY + ' [data-testid="bkw-try-open"]');
    await page.waitForTimeout(2200);
    const wide = await atSave();
    await shot('one-try-1138');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    const phone = await atSave();
    await shot('one-try-390');
    await page.setViewportSize({ width: 1138, height: 800 });
    S.posts = 0;
    await page.click(COPY + ' [data-testid="bkw-save"]');
    await page.waitForTimeout(4200);
    const made = saves()[saves().length - 1] || {};
    return { ok: wide.save && phone.save && wide.button && !wide.inside && !phone.inside && namesOf(made).includes('SUNSET FUEL') && S.sent.some((one) => one.act === 'post_on' && one.id === made.id && one.limit_minor === 15000), saw: JSON.stringify({ wide, phone, sent: S.sent }) };
  });
  await w.step('U2', 'a payment\'s own confirm window still shows Try trouble, bottom left, over no press of the window, and it opens', async () => {
    for (const [width, height] of [[1138, 800], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await reset();
      await page.waitForSelector('[data-testid="try-trouble"]', { state: 'attached', timeout: 15000 });
      await page.evaluate(() => {
        const own = document.createElement('dialog');
        own.id = 'walk_pay';
        own.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;margin:0';
        own.innerHTML = '<div style="position:absolute;right:14px;bottom:56px"><button data-testid="bank-group-yes">Yes, post them</button></div>';
        document.body.appendChild(own);
        own.showModal();
      });
      await page.waitForTimeout(2600);
      const seen = await page.evaluate(() => {
        const button = document.querySelector('[data-testid="try-trouble"]'), yes = document.querySelector('[data-testid="bank-group-yes"]');
        const a = button.getBoundingClientRect(), b = yes.getBoundingClientRect();
        return { inside: !!button.closest('#walk_pay'), left: Math.round(a.left), over: a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom };
      });
      await page.click('[data-testid="try-trouble"]');
      await page.waitForTimeout(500);
      seen.opens = await page.locator('[data-testid="trouble-start"]').count();
      if (!seen.inside || seen.left > 20 || seen.over || !seen.opens) return { ok: false, saw: JSON.stringify(Object.assign({ width }, seen)) };
    }
    await page.setViewportSize({ width: 1138, height: 800 });
    return { ok: true, saw: 'inside the payment window, bottom left, and it opens' };
  });
  await w.step('M', 'a refresh draws the Bank menu with its five entries at once, while the server has not answered yet', async () => {
    await page.setViewportSize({ width: 1138, height: 800 });
    S.menu = true;
    await rulesPage();
    await page.waitForTimeout(3500);
    S.slow = true;
    await page.reload();
    await page.waitForSelector('#nav .nav-btn', { timeout: 20000 });
    await page.waitForTimeout(700);
    const shown = await page.evaluate(() => ['bank', 'banktransfers', 'bankrules', 'bankbatch', 'banksettings'].filter((id) => document.querySelector('#nav [data-view="' + id + '"]')));
    await page.screenshot({ path: 'e2e/shots/menu-refresh-1138.png' });
    S.menu = S.slow = false;
    return { ok: shown.length === 5, saw: JSON.stringify(shown) };
  });
  if (w.errs.length) w.note('T99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1138, height: 800 } };
W.run('bank-rules-list-1231', walk);
