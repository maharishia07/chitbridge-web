#!/usr/bin/env node
/**
 * e2e/walk-books-grant.cjs — ACC-176 WALKED: "Who can see my books" (the member) and "Open books" (the auditor), on a MOCKED api.
 *
 * OWNS      the proof of ACCESS to the books: (member) the grant list, the plain-words consent, Give access held until yes and asked in a confirm that names who, until when and read only,
 *           End access, Who looked; (auditor) "Open books" only on a store with a live grant, the "read only" band, the X-Books-For header on every read, no write control, the Day book drill, the lock line, a note's deep link.
 *           Fit at 1366×768 and 390×844 with no page scroll, a keyboard path through the auditor's screen.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · the PR's CI walk
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * The shop and the stand-in api: e2e/lib/books-grant-stand.cjs. The statements the doors open (accounts.html): e2e/walk-books-reports.cjs; the first data row of every view: e2e/walk-books-heads.cjs.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-books-grant.cjs
 */
'use strict';
const W = require('./lib/walk.cjs');
const K = require('./lib/books-grant-stand.cjs');
const { T, WIDE, NARROW, MEMBER, OTHER, BRAND, NOTE_ENTRY } = K;

W.run('books-grant', async (w) => {
  const { page, base } = w;
  const { S, txt, has, noScroll, openNetwork, openBooks, doorPress, contractStep, errorStep } = await K.start(w);
  const booksSection = async () => { await page.click(T('nw-books-door')); await page.waitForSelector(T('bg-give'), { timeout: 10000 }); await page.waitForTimeout(300); };

  /* ═══ the auditor ═══ */
  await page.setViewportSize(WIDE);
  await openNetwork();
  await w.step('A1', 'the auditor · My network · "Open books" only on the store with a live grant', async () => {
    const one = await has(T('nw-books-' + MEMBER)), two = await has(T('nw-books-' + OTHER));
    return { ok: one && !two, saw: 'Store One button: ' + one + ' · Store Two button: ' + two };
  });
  await w.step('A2', 'the auditor · keyboard: focus "Open books", Enter → the header line names Store One with the read only tag; the Trial balance door opens the owner\'s trial balance in the seat (same band, read only) and it is listed', async () => {
    await page.focus(T('nw-books-' + MEMBER)); await page.keyboard.press('Enter');
    await page.waitForSelector(T('bv-band'), { timeout: 10000 });
    const firmBand = await txt(T('bv-band'));
    const since = await doorPress('tb', T('bv-tb-bank')); /* acc17 / listreg 17 Nov: wait on a trial-balance-only element (the bank line), not a row the Day book also draws */
    const band = await txt(T('ba-band')), rows = await txt('table.bk-tbm');    const asked = S.calls.slice(since).filter((c) => c.p === '/api/books/trial-balance');
    const bankLine = await txt(T('bv-tb-bank')).catch(() => ''); /* RANK 9: the bank agreement of the day, under the trial balance, with its Open Bank button */
    return { ok: /Signed off to/.test(bankLine) && /Statement/.test(bankLine) && /nothing unexplained/.test(bankLine) && (await has(T('bv-tb-bank-open-acc-1000'))) && /Store One/.test(firmBand) && /read only/.test(firmBand) && /Store One/.test(band) && /read only/.test(band) && /Cash/.test(rows) && /1,234|1234/.test(rows) && asked.length > 0 && asked.every((c) => c.h['x-books-for'] === MEMBER), saw: firmBand.slice(0, 50) + ' → owner seat: ' + band.slice(0, 60) + ' · ' + rows.slice(0, 80) + ' · header sent ' + asked.length + '×' };
  });
  await w.step('A2b', 'FIN-145 · two bank accounts, one item in Suspense → the trial balance puts the A$75.00 exception under the account it was parked from, and none under the other', async () => {
    await openBooks(); S.twoBanks = true;
    try {
      await doorPress('tb', T('bv-tb-bank-acc-1510'));
      const main = await txt(T('bv-tb-bank-acc-1500')), savings = await txt(T('bv-tb-bank-acc-1510')), rows = await txt('table.bk-tbm'), caveats = await page.locator('[data-testid^="bv-tb-bank-caveat-"]').count();
      const parked = await page.locator(T('bv-tb-bank-acc-1500') + ' ' + T('bv-tb-bank-caveat-acc-1500')).count();
      return { ok: caveats === 1 && parked === 1 && /Main bank/.test(main) && /Reconciled with exceptions/.test(main) && /Includes A\$75\.00 of unreconciled items in suspense \(2900\): 1 item, oldest 2026-10-02/.test(main) && /75\.00 brought forward from/.test(main) && /Savings bank/.test(savings) && /nothing unexplained/.test(savings) && !/exceptions|suspense|75\.00/i.test(savings) && /Suspense/.test(rows) && /75\.00/.test(rows), saw: 'trial balance line: ' + (rows.match(/2900\s*\S?\s*Suspense[\s\S]{0,40}/) || ['no 2900 Suspense line'])[0].replace(/\s+/g, ' ') + ' · ' + caveats + ' caveat · ' + main.slice(0, 260) + ' ‖ ' + savings.slice(0, 160) };
    } finally { S.twoBanks = false; }
  });
  await w.step('A3', 'the auditor · the view has no write control (every button is Back or a report); the statements are doors, not writes', async () => {
    await openBooks();
    const names = await page.$$eval(T('bv-band') + ' button,' + T('bv-tabs') + ' button', (els) => els.map((e) => e.textContent.trim()));
    return { ok: names.every((n) => /Back|Clients|How we are doing|Ledgers|Trial|Profit|Balance|Day|owes|Closed|Months|Tax return|GSTR-3B|BAS|VAT return|Bank|Changed since/.test(n)) && !(await has('#nw_body [data-act]')), saw: names.join(' · ') };
  });
  /* the ledger drill and the entry sheet are the firm view's (a Day book entry -> its account line -> the ledger) */
  await page.setViewportSize(WIDE); await openBooks();
  await w.step('D1', 'the auditor drill · Day book entry → its Cash line → the ledger: opening, the line with its running balance, the period total and the closing', async () => {
    await page.click(T('bv-tab-daybook')); await page.waitForFunction((sel) => { const n = document.querySelector(sel); return n && /JV-/.test(n.textContent); }, T('bv-row-0'), { timeout: 10000 });
    await page.click(T('bv-row-0'), { position: { x: 24, y: 16 } }); await page.waitForSelector(T('bd-jl-1'), { timeout: 10000 }); /* the ledger is reached from an entry's account line now (the trial balance row opens its entries on the owner's screen: walk-books-reports D1b) */
    await page.click(T('bd-jl-0')); await page.waitForSelector(T('bd-line-0'), { timeout: 10000 });
    const title = await txt(T('bd-title')), facts = await txt(T('bd-facts')), line = await txt(T('bd-line-0'));
    const asked = S.calls.filter((c) => c.p === "/api/books/ledger/1000");
    return { ok: /1000 Cash/.test(title) && /Opening/.test(facts) && /Total debit/.test(facts) && /Closing/.test(facts) && /JV-0001/.test(line) && /1,234/.test(line) && asked.length > 0 && asked.every((c) => c.h['x-books-for'] === MEMBER && /limit=100/.test(c.q)), saw: title + ' · ' + facts + ' · ' + line };
  });
  await w.step('D2', 'the auditor drill · the ledger line opens its entry: who made it, when, each line account · party · Dr · Cr', async () => {
    await page.click(T('bd-line-0')); await page.waitForSelector(T('bd-jl-1'), { timeout: 10000 });
    const title = await txt(T('bd-title')), who = await txt(T('bd-who')), facts = await txt(T('bd-facts')), l0 = await txt(T('bd-jl-0')), l1 = await txt(T('bd-jl-1'));
    return { ok: /JV-0001/.test(title) && /^(Made by |Made automatically|Maker not recorded)/.test(who) /* V2-03: the one formatter (posted_by); this fixture entry carries no stamp, so "Maker not recorded" */ && /recorded/.test(who) && /Amount/.test(facts) && !(await has(T('bd-unbalanced'))) && /Cash/.test(l0) && /Walk-in buyer/.test(l0) && /Sales/.test(l1), saw: title + ' · ' + who + ' · ' + l0 + ' · ' + l1 };
  });
  await w.step('D3', 'the auditor drill · Back to the ledger; an entry line (Sales) opens the Sales ledger', async () => {
    await page.click(T('bd-back')); await page.waitForSelector(T('bd-line-0'), { timeout: 10000 });
    await page.click(T('bd-line-0')); await page.waitForSelector(T('bd-jl-1'), { timeout: 10000 });
    await page.click(T('bd-jl-1')); await page.waitForSelector(T('bd-fact-closing'), { timeout: 10000 });
    const title = await txt(T('bd-title'));
    return { ok: /4000 Sales/.test(title), saw: title };
  });
  await w.step('D4', 'the auditor drill · fits 1366×768 with the ledger open: no page scroll, no write or export control in the sheet', async () => {
    const a = await noScroll(), names = await page.$$eval('#nw_sheet button', (els) => els.map((e) => e.textContent.trim()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    return { ok: a.y && a.x && !names.some((n) => /csv|export|download|print|save|post|delete|edit|add/i.test(n)), saw: 'no vertical scroll ' + a.y + ' · no sideways ' + a.x + ' · buttons ' + names.join(' / ') };
  });
  await w.step('D5', 'the auditor drill · Day book: each entry shows its amount and opens to its journal lines', async () => {
    await page.click(T('bv-tab-daybook')); await page.waitForFunction((sel) => { const n = document.querySelector(sel); return n && /JV-/.test(n.textContent); }, T('bv-row-0'), { timeout: 10000 }); /* the Day book's own row, not the tab's previous list still on show */
    const row = await txt(T('bv-row-0'));
    await page.click(T('bv-row-0'), { position: { x: 24, y: 16 } }); /* the Entry cell: the middle of the row is the Evidence chip, which opens its own dialog */ await page.waitForSelector(T('bd-jl-1'), { timeout: 10000 });
    const title = await txt(T('bd-title'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    return { ok: /JV-0001/.test(row) && /1,234/.test(row) && /JV-0001/.test(title) && !(await has(T('bd-back'))), saw: row + ' · ' + title };
  });
  await page.setViewportSize(NARROW); await openNetwork();
  await w.step('A8', 'the auditor · 390×844: Open books → the band and the list fit, no page scroll, no sideways scroll', async () => {
    await page.click(T('nw-books-' + MEMBER)); await page.waitForSelector(T('bv-band'), { timeout: 10000 }); await page.waitForSelector(T('bv-row-0'), { timeout: 10000 });
    const a = await noScroll();
    return { ok: a.y && a.x, saw: 'no vertical scroll ' + a.y + ' · no sideways ' + a.x };
  });
  await w.step('D6', 'the auditor drill · 390×844: Day book entry → Cash ledger sheet fits, no page scroll', async () => {
    await page.click(T('bv-row-0'), { position: { x: 24, y: 16 } }); await page.waitForSelector(T('bd-jl-0'), { timeout: 10000 }); /* the ledger is opened from an entry's account line (the trial balance is the owner's screen: walk-books-reports D1b) */
    await page.click(T('bd-jl-0')); await page.waitForSelector(T('bd-line-0'), { timeout: 10000 });
    const a = await noScroll(), sheet = await page.evaluate(() => { const d = document.getElementById('nw_sheet').getBoundingClientRect(); return d.width <= window.innerWidth + 1 && d.height <= window.innerHeight + 1; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    return { ok: a.y && a.x && sheet, saw: 'no vertical scroll ' + a.y + ' · no sideways ' + a.x + ' · sheet inside the screen ' + sheet };
  });
  await w.step('A9', 'the auditor · Months: one lock line (Books start Jul 2025 · Locked to 31 Jan 2026 · Open: Feb 2026 (gap)); no month before Jul 2025 is listed', async () => {
    await openBooks();
    await page.selectOption(T('bv-tab-select'), 'periods'); await page.waitForSelector(T('bv-lock-lines'), { timeout: 10000 }); await page.waitForSelector(T('bv-row-0'), { timeout: 10000 });
    const lines = await page.getAttribute(T('bv-lock-lines'), 'data-full'), list = await txt(T('bv-list'));
    return { ok: /Books start Jul 2025/.test(lines) && /Locked to .*Jan.* 2026/.test(lines) && /Open: Feb 2026 \(gap\)/.test(lines) && !/2024/.test(list) && /July 2025/.test(list), saw: lines + ' | ' + list.slice(0, 80) };
  });
  /* AUD-RC-2 (18 Nov): the bell's row of a colleague's reply on my note on an entry of the running year opens the note WITH its thread, though the Day book does not list that entry (the note is read by its own id) */
  for (const [name, vp, theme] of [['1366', WIDE, 'light'], ['1366', WIDE, 'dark'], ['390', NARROW, 'light'], ['390', NARROW, 'dark']]) {
    await w.step('R2-' + name + '-' + theme, 'the auditor · bell deep link (&note=) to an entry the Day book does not list, at ' + name + ' ' + theme + ': the sheet opens titled with the entry words, shows the note and the colleague reply, never the empty-sheet words', async () => {
      await page.setViewportSize(vp); await page.evaluate((t) => { try { localStorage.setItem('cb_theme', t); } catch (_) {} }, theme);
      await page.goto(base + '/network.html?open=' + MEMBER + '&view=daybook&note=' + NOTE_ENTRY + '&nl=' + encodeURIComponent('PY/2026-27/000005'));
      await page.waitForSelector(T('fl-sheet'), { timeout: 15000 }); await page.waitForSelector(T('fl-thread') + ' *', { timeout: 10000 }).catch(() => {});
      const sheet = await txt(T('fl-sheet')), a = await noScroll();
      return { ok: sheet.indexOf('PY/2026-27/000005') >= 0 && /rc2 firm note on the running year/.test(sheet) && /rc2 colleague reply/.test(sheet) && !/Nothing saved/.test(sheet) && a.x && ((await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light')) === 'dark') === (theme === 'dark'), saw: sheet.slice(0, 200) + ' · no sideways ' + a.x };
    });
    await page.keyboard.press('Escape');
  }

  /* ═══ the member ═══ */
  await page.setViewportSize(WIDE);
  await openNetwork(); await booksSection();
  await w.step('M1', 'the member · My books › Access I gave: the grant, its purpose, until when and "Open"', async () => {
    const list = await txt(T('bg-list'));
    return { ok: /Acme Brand/.test(list) && /Open/.test(list), saw: list.slice(0, 120) };
  });
  await w.step('M2', 'the member · Give access: the plain-words consent shows; "Give access" stays greyed until yes is ticked', async () => {
    await page.click(T('bg-give')); await page.waitForSelector(T('bg-consent') + ' b', { timeout: 10000 });
    const consent = await txt(T('bg-consent')), before = await page.locator(T('bg-go')).isDisabled();
    await page.check(T('bg-yes')); const after = await page.locator(T('bg-go')).isDisabled();
    const until = await page.inputValue(T('bg-until')), months = Math.round((new Date(until + 'T12:00:00') - W.nowMs()) / 86400000 / 30.4);
    return { ok: /read your books/.test(consent) && /cannot/i.test(consent) && before && !after && months >= 11 && months <= 12, saw: 'greyed ' + before + ' → ' + after + ' · default end ' + until + ' (~' + months + ' months)' };
  });
  await w.step('M3', 'the member · untick costs → the consent says it will not see costs and margins, yes is cleared', async () => {
    await page.uncheck(T('bg-costs')); await page.waitForTimeout(400);
    const consent = await txt(T('bg-consent')), yes = await page.isChecked(T('bg-yes'));
    return { ok: /will not see your costs/.test(consent) && !yes, saw: consent.slice(-60) + ' · yes ' + yes };
  });
  await w.step('M3b', 'the member · W-20: the yes and the button stand together under the words, nothing over them; a refusal stays IN the open sheet, in the server words, nothing posted', async () => {
    const inView = async (sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }, sel);
    const yesIn = await inView(T('bg-yes')), goIn = await inView(T('bg-go'));
    S.refuseGive = true; await page.check(T('bg-yes')); await page.click(T('bg-go')); await page.waitForSelector(T('confirm'), { timeout: 5000 }); await page.click(T('confirm-ok')); await page.waitForTimeout(600);
    S.refuseGive = false;
    const stayed = await has(T('bg-form')), said = await txt(T('bg-out')), outIn = await inView(T('bg-out'));
    return { ok: yesIn && goIn && stayed && /cannot be given access/.test(said) && outIn && S.gives.length === 0, saw: 'yes in view ' + yesIn + ' · go ' + goIn + ' · sheet stayed ' + stayed + ' · said "' + said.slice(0, 60) + '" in view ' + outIn };
  });
  await w.step('M4', 'the member · Give access asks first (who, until when, read only); Cancel sends nothing; Yes sends ONE post with consent', async () => {
    await page.check(T('bg-yes')); await page.click(T('bg-go')); await page.waitForSelector(T('confirm'), { timeout: 5000 });
    const ask = await txt(T('confirm'));
    await page.click(T('confirm-cancel')); await page.waitForTimeout(300);
    const none = S.gives.length === 0;
    await page.click(T('bg-go')); await page.waitForSelector(T('confirm'), { timeout: 5000 }); await page.click(T('confirm-ok')); await page.waitForTimeout(600);
    const sent = S.gives[0] || {};
    return { ok: /Acme Brand/.test(ask) && /read only/i.test(ask) && /until/i.test(ask) && none && S.gives.length === 1 && sent.consent === true && sent.grantee === BRAND && sent.can_see_costs === false && !!sent.expires_at, saw: ask.slice(0, 110) + ' · posts ' + S.gives.length };
  });
  await w.step('M5', 'the member · Who looked: when, who, what — the refused look is said as refused', async () => {
    await page.click(T('bg-seg-looks')); await page.waitForSelector('[data-testid^="bg-visit-"]', { timeout: 10000 });
    await page.click('[data-testid^="bg-visit-"]'); await page.waitForSelector(T('bg-visit-pages'), { timeout: 5000 }); /* UX-220: one row per visit; the pages are its detail and a refused look is counted */
    const list = await txt(T('bg-list'));
    return { ok: /trial balance/i.test(list) && /[0-9]+ pages?/.test(list) && (await has(T('bg-visit-refused'))), saw: list.slice(0, 140) };
  });
  await w.step('M6', 'the member · End access asks first, then ends: the row says Ended', async () => {
    await page.click(T('bg-seg-given')); await page.waitForSelector('[data-testid^="bg-grant-"]', { timeout: 10000 });
    await page.click('[data-testid^="bg-grant-"]'); await page.waitForSelector(T('bg-end'), { timeout: 5000 });
    await page.click(T('bg-end')); await page.waitForSelector(T('confirm'), { timeout: 5000 });
    const ask = await txt(T('confirm')); await page.click(T('confirm-ok')); await page.waitForTimeout(700);
    const list = await txt(T('bg-list'));
    return { ok: /Acme Brand/.test(ask) && S.revokes.length === 1 && /Ended/.test(list), saw: ask.slice(0, 80) + ' · revokes ' + S.revokes.length + ' · ' + list.slice(0, 60) };
  });
  await contractStep();
  await w.step('M7', 'the member · fits 1366×768 and 390×844 with no page scroll', async () => {
    const a = await noScroll(); await page.setViewportSize(NARROW); await page.waitForTimeout(300); const b = await noScroll();
    return { ok: a.y && a.x && b.y && b.x, saw: 'wide ' + a.y + '/' + a.x + ' · narrow ' + b.y + '/' + b.x };
  });
  await errorStep();
});
