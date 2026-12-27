#!/usr/bin/env node
/**
 * e2e/walk-books-reports.cjs — ACC-176 WALKED, the auditor's STATEMENTS: the heads and first data row of every view, the trial balance, P&L and balance sheet the doors open (network.html → accounts.html), on a MOCKED api.
 *
 * OWNS      the proof that an auditor reads the owner's trial balance, profit and loss and balance sheet read only: comparatives and highlights, the period choice, the ledger window, a refused part said in words,
 *           the way back to Clients, the unbalanced line; fit at 1366×768 and 390×844.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · the PR's CI walk
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * The shop and the stand-in api: e2e/lib/books-grant-stand.cjs. Giving, ending and using access (and the Day book drill): e2e/walk-books-grant.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-books-reports.cjs
 */
'use strict';
const W = require('./lib/walk.cjs');
const K = require('./lib/books-grant-stand.cjs');
const { T, WIDE, NARROW, MEMBER } = K;

W.run('books-reports', async (w) => {
  const { page } = w;
  const { S, txt, has, noScroll, openNetwork, openBooks, doorPress, phoneDoor, cashWindow, contractStep, errorStep } = await K.start(w);
  const flatRow = (tid, code) => page.locator('tr', { has: page.locator(T(tid + '-open-' + code)) }).first().innerText().then((s) => s.replace(/\s+/g, ' ')).catch(() => '');
  const marked = (tid, what) => page.$$eval('[data-testid^="' + tid + '-open-"]', (els, w2) => els.filter((e) => (w2 === 'dot' ? !!e.closest('tr').querySelector('.bk-over-dot') : e.closest('tr').classList.contains('bk-over'))).map((e) => e.getAttribute('data-testid').replace(/^.*-open-/, '')), what); /* the account rows that carry the highlight (code list), by the dot and by the tint */
  const inScreen = (sel) => page.evaluate((s) => { const n = document.querySelector(s); return !!n && n.getBoundingClientRect().bottom <= window.innerHeight; }, sel);
  /* the earlier day is picked as a person picks it: the Trial balance opens without a comparison ("Show" → Vs last year), the Balance sheet beside a month ago ("A year ago") */
  const tbLastYear = async () => { await page.click(T('tbr-compare')); await page.click(T('tbr-compare-year')); await page.waitForSelector(T('tb-over-note'), { timeout: 10000 }); await page.waitForTimeout(300); };
  const bsYearAgo = async () => { await page.click(T('bsp-compare')); await page.click(T('bsp-compare-year')); await page.waitForFunction((sel) => /30 Jun 2025/.test((document.querySelector(sel) || {}).textContent || ''), T('bs-table'), { timeout: 10000 }); await page.waitForTimeout(300); };

  await page.setViewportSize(WIDE);
  await openNetwork(); await openBooks();
  /* W19 (Athi 16 Nov, "be more space cautious in each page"): on a client's books the STATIC header (crumb, name, read only tag, period slot, tabs) takes at most 15% of the viewport height and the DYNAMIC part (totals, filters, the list's own bar and head) at most another 5%, so the first data row starts at 20% or less under the app header; a list under ten rows has no search box. GUARD NAME: w19-first-data-top */
  /* W19 (Athi 16 Nov): the first data row of every client view by 20% (1366x768) / 30% (390x844) of the screen, measured from y = 0: ONE guard for both seats, e2e/lib/first-data-top.cjs (the accountant seat calls it from walk-books-adviser.cjs). The three statements are doors now and are not views of this page: the lib skips them. */
  await w.step('W19', 'the auditor · w19-first-data-top: every books view at 1366x768 and 390x844 starts its data by 20% / 30% of the viewport from y = 0 (a view above it is held at its measured ceiling, which only falls)', () => require('./lib/first-data-top.cjs').firstDataTop(page, { T, has, WIDE, NARROW, seat: 'auditor' }));
  /* the three statements are doors: their first data row is held to the SAME ceilings (20% / 30%, the held ceilings only fall) on the OWNER's screen the door opens in the seat */
  await w.step('W19o', 'the auditor · w19-first-data-top on the owner\'s trial balance, P&L and balance sheet the doors open: first data row by 20% / 30% of the viewport from y = 0', () => require('./lib/first-data-top.cjs').ownerFirstDataTop(page, { T, WIDE, NARROW, seat: 'auditor', openFirm: openBooks }));
  await page.setViewportSize(WIDE); await openBooks();
  await w.step('A4', 'the auditor · Profit and loss by keyboard: Tab to the door, Enter → the owner\'s P&L: income, expense and the profit', async () => {
    await doorPress('pl', T('pl-profit'), 'key');
    const facts = await txt(T('pl-profit')), rows = await txt(T('pl-table'));
    return { ok: /Profit/.test(facts) && /Rent/.test(rows) && /Sales/.test(rows), saw: facts + ' · ' + rows.slice(0, 70) };
  });
  await w.step('A4c', 'the auditor · P&L comparatives: Last year, Change (amount) and % beside each ledger; exactly Sales and Rent highlighted (the dot and the tint), Other income (under 1,000.00) and Wages (5%) not; the note states the rule; no sideways scroll', async () => {
    await page.click(T('plm-by'), { timeout: 10000 }); await page.click(T('plm-by-whole'), { timeout: 10000 }); await page.waitForSelector(T('pl-over-note'), { timeout: 10000 }); await page.waitForTimeout(300); /* last year stands beside the whole period, not beside the months */
    const head = await txt(T('pl-table')), dots = await marked('pl', 'dot'), tint = await marked('pl', 'tint'), note = await txt(T('pl-over-note')), a = await noScroll();
    const sales = await flatRow('pl', '4000'), wages = await flatRow('pl', '5100'), other = await flatRow('pl', '4100');
    return { ok: /last year/i.test(head) && /change/i.test(head) && dots.join() === '4000,5000' && tint.join() === '4000,5000' && /10,000/.test(sales) && /[+]25[.]0%/.test(sales) && /[+]5[.]0%/.test(wages) && /[+].*1,000/.test(wages) && !/●/.test(wages) && !/●/.test(other) && /Highlighted: change of 10% and .*1,000 or more/.test(note) && a.x, saw: 'dots ' + dots + ' tinted ' + tint + ' · ' + note + ' · Sales: ' + sales + ' · Wages: ' + wages + ' · no sideways ' + a.x };
  });
  await w.step('A4p', 'the auditor · Profit and loss: the row of choices is on the screen, the period is pressed there, this quarter is read with the seat\'s header and the figures follow', async () => {
    const box = await page.locator(T('plm-row')).boundingBox(), before = await txt(T('plm-profit')), since = S.calls.length;
    await page.click(T('pl_pick'), { timeout: 10000 }); await page.click(T('pl_pick-quarter:0'), { timeout: 10000 });
    await page.waitForFunction((sel) => /7,000/.test((document.querySelector(sel) || {}).textContent || ''), T('plm-profit'), { timeout: 10000 }).catch(() => {});
    const after = await txt(T('plm-profit')), asked = S.calls.slice(since).filter((c) => c.p === '/api/books/pl'), a = await noScroll();
    return { ok: !!box && box.y >= 56 && box.width > 300 && /15,200/.test(before) && /7,000/.test(after) && asked.length > 0 && asked.every((c) => c.h['x-books-for'] === MEMBER && /preset=quarter/.test(c.q)) && a.x, saw: 'row ' + JSON.stringify(box) + ' · ' + before + ' then ' + after + ' · asked ' + asked.map((c) => c.q) };
  });
  await w.step('A4f', 'the auditor · balance sheet: an earlier day that could not be read is said in the seat, never hidden; a real comparison is left to the table', async () => {
    await openBooks(); await doorPress('bs', T('bs-table'));
    const note = page.locator(T('bsf-net') + ' small'), failed = await note.isVisible(), said = await txt(T('bsf-net'));
    await bsYearAgo();
    return { ok: failed && /could not be read/.test(said) && !(await note.isVisible()), saw: said + ' · then, a year ago: comparison words on screen ' + (await note.isVisible()) };
  });
  await w.step('A4d','the auditor · trial balance: Last year (Dr/Cr), Change and % beside each account; only Cash is highlighted (+1,034.00 on 200.00), Sales (credit rose 34.00, so +34.00 Cr: F3, on its own side) is not; the note states the rule under the list', async () => {
    await openBooks(); await doorPress('tb', T('tb-balanced'));
    await tbLastYear();
    const head = await txt('table.bk-tbm'), dots = await marked('tb', 'dot'), tint = await marked('tb', 'tint'), note = await txt(T('tb-over-note')), a = await noScroll();
    const cash = await flatRow('tb', '1000'), sales = await flatRow('tb', '4000');
    return { ok: /30 Jun 2025/i.test(head) /* the earlier column is headed with its real day */ && /change/i.test(head) && dots.join() === '1000'&& tint.join() === '1000' && /200[.]00 Dr/.test(cash) && /[+]₹1,034[.]00/.test(cash) && /[+]517[.]0%/.test(cash) && /1,200[.]00 Cr/.test(sales) && /[+]₹34[.]00\sCr/.test(sales) && /[+]2[.]8%/.test(sales) && !/●/.test(sales) && /Highlighted: change of 10% and .*1,000 or more/.test(note) && a.x, saw: 'list head: ' + head.slice(0, 160) + ' · dots ' + dots + ' tinted ' + tint + ' · ' + note + ' · Cash: ' + cash + ' · Sales: ' + sales + ' · no sideways ' + a.x };
  });
  await w.step('D1b', 'the auditor drill · on the owner\'s trial balance a pressed row (Cash) opens the ledger window with this client\'s entries, read with the seat\'s header, and closes back to the report', cashWindow);
  await w.step('A4e', 'the auditor · balance sheet: Last year (a year ago), Change and % beside each account; Cash highlighted (+1,034.00 on 200.00), the loan (+20.00, 4.2%) not; the note states the rule', async () => {
    await openBooks(); await doorPress('bs', T('bs-table'));
    await bsYearAgo();
    const head = await txt(T('bs-table')), dots = await marked('bs', 'dot'), tint = await marked('bs', 'tint'), note = await txt(T('bs-over-note')), a = await noScroll();
    const cash = await flatRow('bs', '1000'), loan = await flatRow('bs', '2000');
    /* the balance sheet heads the year-ago column with its real day (30 Jun 2025): the same column as "Last year" */
    return { ok: /30 Jun 2025/.test(head) && /change/i.test(head) && /%/.test(head)&& dots.join() === '1000' && tint.join() === '1000' && /₹1,234[.]00\s+₹200[.]00\s+●\s*[+]₹1,034[.]00\s+[+]517[.]0%/.test(cash) && /₹500[.]00\s+₹480[.]00\s+[+]₹20[.]00\s+[+]4[.]2%/.test(loan) &&!/●/.test(loan) && /Highlighted: change of 10% and .*1,000 or more/.test(note) && a.x, saw: 'dots ' + dots + ' tinted ' + tint + ' · ' + note + ' · Cash: ' + cash + ' · Loan: ' + loan + ' · no sideways ' + a.x };
  });
  await w.step('A5', 'the auditor · a part the server refuses is said in words, not shown as an empty table', async () => {
    S.refuse = { path: '/api/books/bs', words: 'This part of the books is not open to an auditor.' };
    await openBooks(); await doorPress('bs', '.empty');
    const why = await txt('.empty'), tbl = await has(T('bs-table'));
    S.refuse = null;
    /* the owner's screen says a refused read in the one refusal of the roles (CBRoles: "Your seat cannot read the books. Ask the owner."), not the firm painter's own words */
    return { ok: /Balance sheet/.test(why) && /Your seat cannot read the books/.test(why) && !tbl, saw: why };
  });
  await w.step('A6', 'the auditor · fits 1366×768 with no page scroll, in the view and on the list', async () => {
    const owner = await noScroll(); await openBooks(); const a = await noScroll();
    return { ok: owner.y && owner.x && a.y && a.x, saw: 'owner screen: no vertical scroll ' + owner.y + ' · no sideways ' + owner.x + ' | the list: ' + a.y + ' / ' + a.x };
  });
  await w.step('A7', 'the auditor · the breadcrumb leads back to Clients, however the client was opened', async () => {
    await page.click(T('crumb-clients')); await page.waitForURL((u) => u.pathname === '/' && !u.searchParams.has('open'), { timeout: 10000 }).catch(() => {});
    const at = new URL(page.url());
    return { ok: at.pathname === '/' && !at.searchParams.has('open'), saw: 'address ' + at.pathname + at.search };
  });
  await page.setViewportSize(NARROW);
  await w.step('A8c', 'the auditor · 390×844: the P&L keeps Amount and Change, the note shows, a highlighted row is marked, no page scroll, no sideways scroll', async () => {
    await openBooks(); await phoneDoor('pl', T('pl-table')); await page.waitForTimeout(300);
    const a = await noScroll(), dots = await marked('pl', 'dot'), note = await has(T('pl-over-note')), noteIn = await inScreen(T('pl-over-note'));
    return { ok: a.y && a.x && dots.length === 2 && note && noteIn, saw: 'no vertical scroll ' + a.y + ' · no sideways ' + a.x + ' · dots ' + dots + ' · note ' + note + ' in the screen ' + noteIn };
  });
  await w.step('A8e', 'the auditor · 390×844: the P&L choices slide sideways: the period stands first, and Tab reaches the last choice and brings it inside the screen', async () => {
    await openBooks(); await phoneDoor('pl', T('pl-table')); await page.waitForTimeout(300);
    const ids = await page.$$eval('[data-testid="pl-bar"] button', (els) => els.filter((e) => e.offsetParent).map((e) => e.getAttribute('data-testid') || e.textContent.trim()));
    await page.locator('[data-testid="pl-bar"] button:visible').first().focus();
    const at = () => page.evaluate(() => { const n = document.activeElement, r = n.getBoundingClientRect(); return { id: n.getAttribute('data-testid') || n.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), wide: window.innerWidth }; });
    let now = await at();
    for (let i = 0; i < 12 && now.id !== ids[ids.length - 1]; i++) { await page.keyboard.press('Tab'); now = await at(); }
    return { ok: /pl_pick/.test(ids[0] || '') && now.id === ids[ids.length - 1] && now.left >= 0 && now.right <= now.wide, saw: 'choices ' + ids.join(' · ') + ' | focus on ' + JSON.stringify(now) };
  });
  await w.step('A8d','the auditor · 390×844: the trial balance and the balance sheet keep their Amount and Change, the note shows, one highlighted row is marked each, no page scroll, no sideways scroll', async () => {
    const seen = [];
    for (const [tab, tid, ready] of [['tb', 'tb', T('tb-balanced')], ['bs', 'bs', T('bs-table')]]) {
      await openBooks(); await phoneDoor(tab, ready); await page.waitForTimeout(500);
      await (tab === 'tb' ? tbLastYear() : bsYearAgo());
      const a = await noScroll(), dots = await marked(tid, 'dot'), noteIn = await inScreen(T(tid + '-over-note'));
      seen.push(tab + ': no vertical scroll ' + a.y + ' · no sideways ' + a.x + ' · dots ' + dots + ' · note in the screen ' + noteIn);
      if (!(a.y && a.x && dots.length === 1 && noteIn)) return { ok: false, saw: seen.join(' | ') };
    }
    return { ok: true, saw: seen.join(' | ') };
  });
  await w.step('D7', 'the auditor drill · 390×844: a pressed Cash row on the trial balance opens the ledger window, read with the seat\'s header, and closes back', async () => {
    await openBooks(); await phoneDoor('tb', T('tb-balanced')); await page.waitForTimeout(500);
    return cashWindow();
  });
  await w.step('D8', 'the auditor · a trial balance that does not balance says so on its own line, above the choices, in large words; one that balances has its chip in the row of choices', async () => {
    const at = () => page.evaluate(() => { const chip = document.querySelector('[data-testid="tb-balanced"]'), row = document.querySelector('[data-testid="tbr-row"]'), c = chip.getBoundingClientRect(), r = row.getBoundingClientRect(); return { words: chip.textContent.trim(), size: parseFloat(getComputedStyle(chip).fontSize), own: !!chip.closest('.tbr-alarm'), above: c.bottom <= r.top + 1, shown: c.width > 1 && c.top >= 0 && c.bottom <= window.innerHeight }; });
    await page.setViewportSize(WIDE); await openBooks(); await doorPress('tb', T('tb-balanced')); await page.waitForTimeout(400);
    const good = await at(); await page.screenshot({ path: require('path').join(__dirname, 'shots', 'd8-balanced-1366.png') });
    S.off = true; await openBooks(); await doorPress('tb', T('tb-balanced')); await page.waitForTimeout(400);
    const bad = await at(); await page.screenshot({ path: require('path').join(__dirname, 'shots', 'd8-not-balanced-1366.png') });
    S.off = false; await page.setViewportSize(NARROW);
    return { ok: /balances/.test(good.words) && !good.own && /does not balance/.test(bad.words) && bad.own && bad.above && bad.shown && bad.size > good.size, saw: 'balanced ' + JSON.stringify(good) + ' | not ' + JSON.stringify(bad) };
  });
  await contractStep();
  await errorStep();
});
