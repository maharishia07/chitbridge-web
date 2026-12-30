#!/usr/bin/env node
/**
 * e2e/walk-bank-rec.cjs — BANK RECONCILIATION THROUGH THE RAIL, WALKED (round BR1: accounts.html#bank · app/cap-bank.js · app/cap-bank-rows.js (the lines and their actions) · engines bank-recon v1.44.1).
 * A fixture HDFC-shaped statement is read IN THE BROWSER and put against THREE things: the line ↔ the other party's payment chit (M30 advice, from
 * GET /api/books/bank/rail) ↔ the ledger entry. The API is a stand-in answering inside the page; every /api/books answer is held to the API contract.
 *
 *   B1  states: Settled by chit (Ravi's advice + my books) · Party told us ×2 (Kumar's advice by ref; one cash deposit = two customers' advices) ·
 *       Matched (my own cheque, no chit) · Suggested (a bank charge) · Needs you (nobody told us) — and "2 lines need you"
 *   B2  the statement never leaves: the only new request is GET /bank/rail with the two dates; no request carries a narration or the file
 *   B3  a settled line opens to who told us, the bills the chit settles and the chit itself (one popup); a note, then ✓ Accept (the note does not block),
 *       then ↶ Undo — the note is still there
 *   B4  Record from the chit: the pay sheet opens with their amount, How = bank, their reference, and THEIR bill ticked (the other bill 0); Record posts
 *       ONE payment through POST /payments with that allocation
 *   B5  ✉ Ask the party: the question names the date, the amount and the ref — POST /api/chits/send carries business_json.kind 'bank_query' and NO narration;
 *       the line turns Asked, the count drops to 1
 *   B6  their answer (their payment advice carrying our ref) settles the line: Party told us, the bill on their chit; a new line from the same payer with
 *       no chit is SUGGESTED by the rule learned in B4, shown with its source; Forget this rule → Needs you again
 *   B7  a view-only login: Ask and Record are SHOWN, greyed with the server's sentence
 *   B8  Accounts Home: the bank row counts the lines that need you, in the Home's own to-do row
 *   B9  rule 13 — light AND dark at 1366 and 390: AA contrast of every text, no inner sideways scroll, no clipped text, no floating control over the
 *       list, no link to app.html, the copy within the budget
 *
 * B14, the money warnings under the Bank list, is e2e/walk-bank-home-warnings.cjs (split 28 Dec: one file was cut at the shard's 240 s). The stand-in shop of both is e2e/lib/bank-rec-stand.cjs.
 *
 * ⚠ NOT THE DEFAULT PAGE: B1-B11, B13 and B0 walk the page a shop gets WHEN THE STATEMENTS BOX DOES NOT ANSWER (the stand-in gives no /bank/statement-files): the file is read
 *   on the device and "Answer the lines" opens the one-line screen. The page a shop normally gets is the Bank flow: B12 and B9 here, and walk-bank-choices.cjs.
 *
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-bank-rec.cjs
 * Screenshots: e2e/shots/walk-bank-rec-*.png
 */
'use strict';
const K = require('./lib/bank-rec-stand.cjs');
const { SHOTS, CSV, CSV2, SECRETS, P, advice, VIEWER, READ_ONLY, stand, sel, settle } = K;
/* ACC-509 option A: a statement opens on the summary; the walks that read its lines press "See all lines" first */
const seeAll = async (page) => { await page.waitForSelector('[data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 }); if (await page.locator('[data-testid="bank-summary-all"]').count()) await page.click('[data-testid="bank-summary-all"]'); await page.waitForSelector('[data-testid="bank-list"].cbl [data-status]', { timeout: 10000 }); };
const path = require('path'), { measure } = require('./lib/theme-measure.cjs');
const SL = require('./lib/screen-log.cjs').hook('walk-bank-rec');   /* the screen log (MNT-43): a check that READ a value on a whole screen, named by its code */

(async () => {
  const run = await K.start('walk-bank-rec');
  const { open, ok, threw } = run;
  const hash16 = (t) => require('crypto').createHash('sha256').update(t).digest('hex').slice(0, 16);
  const load = async (pg, csv) => { if (await pg.locator('[data-testid="bank-change"]').isVisible() && !(await pg.locator('#bk_preset').isVisible())) await pg.click('[data-testid="bank-change"]'); /* the form folds once a statement is on screen */ await pg.selectOption('#bk_preset', 'hdfc'); await pg.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(csv || CSV) }); await pg.waitForFunction((h) => typeof BANK_PAGE !== 'undefined' && BANK_PAGE.file && BANK_PAGE.file.hash === h, hash16(csv || CSV), { timeout: 10000 }); /* the file is read (its hash is async): until then the PREVIOUS statement's list still shows and the next wait passes on it, before the currency question appears (a race that fails on a slower runner) */ await pg.waitForSelector('[data-testid="bank-currency"], [data-testid="bank-summary-all"], [data-testid="bank-list"].cbl [data-status]', { timeout: 10000 }); if (await pg.locator('[data-testid="bank-currency"]').count()) { await pg.fill('[data-testid="bank-currency"]', 'INR'); await pg.click('[data-testid="bank-currency-go"]'); } await seeAll(pg); };
  const st = (pg, s) => pg.locator('[data-testid="bank-list"] [data-status="' + s + '"]').count();
  const rowOf = (i) => '[data-testid="bank-row-s' + i + '"]';
  const openRow = async (pg, i) => { await settle(pg); await pg.click(rowOf(i) + ' [data-caret]'); await pg.waitForSelector('[data-testid="bank-next-s' + i + '"]', { timeout: 5000 }); };
  const statusOf = (pg, i) => pg.getAttribute('[data-testid="bank-chip-s' + i + '"]', 'data-status');

  const S = stand();
  let { ctx, p } = await open(S);
  await load(p);

  if (process.env.DEBUG_BR) { console.log(JSON.stringify(await p.evaluate(() => ({ rail: BANK_PAGE.rail && { n: (BANK_PAGE.rail.chits || []).length, failed: BANK_PAGE.rail.failed, keys: Object.keys(BANK_PAGE.rail) }, ep: !!EP.booksBankRail }))), JSON.stringify(S.bodies).slice(0, 300)); }
  /* ── B1 ── */
  const c = {}; for (const k of ['settled', 'told', 'matched', 'suggested', 'bank-only']) c[k] = await st(p, k);
  ok('B1', c.settled === 1 && c.told === 2 && c.matched === 1 && c.suggested === 1 && c['bank-only'] === 1, 'settled 1 · told 2 · matched 1 · suggested 1 · needs you 1 ' + JSON.stringify(c));
  SL.read('SCR012', 'the bank lines count settled 1, told 2, matched 1, suggested 1, bank-only 1', c.settled === 1 && c.told === 2 && c.matched === 1 && c.suggested === 1 && c['bank-only'] === 1);
  ok('B1', (await statusOf(p, 0)) === 'settled' && (await statusOf(p, 1)) === 'told' && (await statusOf(p, 2)) === 'told' && (await statusOf(p, 3)) === 'matched', 'Ravi settled · Kumar told (ref) · the cash deposit told by two advices · my cheque matched');
  ok('B1', (await p.locator('[data-testid="bank-notice"]').count()) === 0, 'one count: the head carries no second "lines need you" number (the chips and the band count them)');
  await p.screenshot({ path: path.join(SHOTS, 'walk-bank-rec-lines.png') });
  if (process.env.STORAGE_THROWS) { ok('BLK', threw.length === 0, 'storage blocked: the Bank screen shows its lines and the page threw nothing ' + JSON.stringify(threw)); console.log('storage-blocked walk: ' + run.count.pass + ' pass · ' + run.count.fail + ' fail'); await run.stop(); }

  /* ── B2 ── */
  const railReq = S.reqs.filter((r) => /\/api\/books\/bank\/rail/.test(r.u));
  ok('B2', railReq.length === 1 && /\?from=2026-09-01&to=2026-09-25$/.test(railReq[0].u), 'one rail read, the statement\'s two dates only (' + (railReq[0] && railReq[0].u.split('?')[1]) + ')');
  let leaks = S.reqs.filter((r) => SECRETS.some((s) => (r.u + r.h + r.d).indexOf(s) >= 0));
  const writes = () => S.bodies.filter((x) => /^\/api\/(books|chits)\//.test(x.p));
  ok('B2', leaks.length === 0 && writes().length === 0, 'no request carries a narration or the file; nothing written yet' + (leaks.length ? ' — ' + leaks[0].u : ''));

  /* ── B3 ── */
  await openRow(p, 0);
  const n0 = await p.textContent('[data-testid="bank-next-s0"]');
  ok('B3', /Told by/.test(n0) && /Ravi Stores/.test(n0) && /B-101/.test(n0) && /B-102/.test(n0), 'the settled line says who told us and the bills their chit settles');
  await p.click('[data-testid="bank-open-chit-c-ravi"]'); await p.waitForTimeout(400);
  ok('B3', S.opened.indexOf('c-ravi') >= 0, 'Open the chit opens THEIR chit in the one popup (GET /api/chits/c-ravi)');
  await p.keyboard.press('Escape').catch(() => {}); await p.evaluate(() => { try { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); } catch (_) {} });
  if (!(await p.locator('[data-testid="bank-next-s0"]').count())) await openRow(p, 0);
  await p.click('[data-next="s0"] [data-testid="bank-note"]');
  await p.fill('[data-testid="bank-note-text"]', 'Ravi paid two bills at once');
  await p.click('[data-testid="bank-note-save"]');
  await p.waitForSelector('[data-testid="bank-notes-s0"]', { timeout: 5000 }).catch(() => {});
  if (!(await p.locator('[data-testid="bank-next-s0"]').count())) await openRow(p, 0);
  await p.click('[data-next="s0"] [data-testid="bank-accept"]');
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid="bank-chip-s0"]'); return e && e.getAttribute('data-status') === 'accepted'; }, null, { timeout: 5000 }).catch(() => {});
  ok('B3', (await statusOf(p, 0)) === 'accepted', 'one tap: ✓ Accept with a note open — the note does not block it');
  if (!(await p.locator('[data-testid="bank-next-s0"]').count())) await openRow(p, 0);
  await p.click('[data-next="s0"] [data-testid="bank-undo"]');
  await p.waitForSelector('[data-testid="en-reason"]', { timeout: 4000 }).catch(() => {}); await p.fill('[data-testid="en-reason"]', 'Wrong line').catch(() => {}); await p.click('dialog[open] [data-testid="confirm-ok"]').catch(() => {}); /* Undo asks first: the Day book's Reverse question with its reason (walk row 48) */
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid="bank-chip-s0"]'); return e && e.getAttribute('data-status') === 'settled'; }, null, { timeout: 5000 }).catch(() => {});
  if (!(await p.locator('[data-testid="bank-next-s0"]').count())) await openRow(p, 0);
  ok('B3', (await statusOf(p, 0)) === 'settled' && /Ravi paid two bills at once/.test(await p.textContent('[data-testid="bank-next-s0"]')), '↶ Undo takes the accept back and KEEPS the note');

  /* ── B4 ── */
  await openRow(p, 1);
  await p.click('[data-next="s1"] [data-testid="bank-record"]');
  await p.waitForSelector('[data-testid="alloc-1"]', { timeout: 8000 });
  await p.waitForTimeout(300);
  const pay = await p.evaluate(() => ({ amt: document.getElementById('pay_amt').value, mode: document.getElementById('pay_mode').value, ref: document.getElementById('pay_ref').value,
    a0: document.getElementById('alloc_0').value, a1: document.getElementById('alloc_1').value, title: document.getElementById('pay_title').textContent }));
  ok('B4', /4,200\.00|4200\.00/.test(pay.amt) && pay.mode === 'bank' && pay.ref === 'N55501' && /Kumar/.test(pay.title), 'the pay sheet opens with their amount, How = bank, their ref (' + JSON.stringify(pay) + ')');
  ok('B4', (pay.a0 === '' || /^0(\.00)?$/.test(pay.a0)) && /4,200\.00|4200\.00/.test(pay.a1), 'THEIR bill (B-140) takes the amount; the older bill B-139 stays 0 — not oldest-first');
  ok('B4', S.bodies.filter((x) => x.p === '/api/books/payments').length === 0, 'nothing posted until Record');
  await p.click('[data-testid="pay_record"]');
  await p.click('dialog[open] [data-testid="confirm-ok"]', { timeout: 5000 }).catch(() => {}); /* R102b: Record asks first */
  await p.waitForTimeout(800);
  const rec = S.bodies.filter((x) => x.p === '/api/books/payments');
  ok('B4', rec.length === 1 && rec[0].body.mode === 'bank' && rec[0].body.reference === 'N55501' && JSON.stringify(rec[0].body.allocations) === JSON.stringify([{ against_ref: 'bill-B-140', amount_minor: 420000 }]),
    'ONE payment through POST /payments, allocated to their bill (' + JSON.stringify(rec[0] && rec[0].body.allocations) + ')');
  await p.evaluate(() => { try { closeModal(); } catch (_) {} });

  /* ── B5 ── */
  await openRow(p, 5);
  await p.click('[data-next="s5"] [data-testid="bank-ask"]');
  await p.waitForSelector('[data-testid="bank-ask-title"]');
  await p.selectOption('#bk_askto', P.unk.id);
  const words = await p.textContent('[data-testid="bank-ask-words"]');
  ok('B5', /^INR 4,200\.00 came into Mayur Bhavan's bank on 25 Sep 2026, ref N99912 — which bill is it for\?/.test(words.trim()), 'the question: the amount, the day, the ref ("' + words.trim().slice(0, 80) + '…")');
  await p.click('[data-testid="bank-ask-send"]');
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid="bank-chip-s5"]'); return e && e.getAttribute('data-status') === 'asked'; }, null, { timeout: 6000 }).catch(() => {});
  const sent = S.bodies.filter((x) => x.p === '/api/chits/send');
  const sb = sent[0] && sent[0].body;
  ok('B5', sent.length === 1 && sb.purpose === 'general' && sb.business_json.kind === 'bank_query' && sb.recipients[0].entity_id === P.unk.id &&/^bankask:2026-09-25\|in\|420000\|N99912$/.test(sb.client_ref), 'ONE chit through POST /api/chits/send: kind bank_query, to the party, client_ref bankask:<key>');
  leaks = S.reqs.filter((r) => SECRETS.some((s) => (r.u + r.h + r.d).indexOf(s) >= 0));
  ok('B5', leaks.length === 0, 'the ask carries the date, the amount and the ref — never the narration' + (leaks.length ? ' — ' + leaks[0].u + ' ' + leaks[0].d.slice(0, 120) : ''));
  ok('B5', (await statusOf(p, 5)) === 'asked', 'the line is Asked');

  /* ── B6 ── */
  S.chits.push({ chit_id: 'q-1', direction: 'sent', status: 'delivered', created_at: '2026-10-13T06:00:00.000Z', party: P.unk, business_json: { kind: 'bank_query', currency: 'INR', bank_query: sb.business_json.bank_query }, line_items: [] });
  S.chits.push(advice('c-unk', P.unk, 420000, 'N99912', '2026-09-25', [['U-7', 420000]]));
  S.reqs.length = 0;
  await load(p, CSV2);   /* the same device (its rules and marks), the next statement */
  await p.waitForFunction(() => !!document.querySelector('[data-testid="bank-chip-s6"]'), null, { timeout: 8000 });
  await openRow(p, 5);
  const n5 = await p.textContent('[data-testid="bank-next-s5"]');
  ok('B6', (await statusOf(p, 5)) === 'told' && /Unknown Traders/.test(n5) && /U-7/.test(n5), 'their answer (their advice with our ref) settles the line: Party told us, bill U-7 — for both books');
  await openRow(p, 6);
  const n6 = await p.textContent('[data-testid="bank-next-s6"]');
  ok('B6', (await statusOf(p, 6)) === 'suggested' && /you said a line with "KUMAR SONS" was Kumar & Sons/i.test(n6) && /Learned from/.test(n6), 'a new Kumar line with no chit is SUGGESTED by the rule learned in B4, with its source');
  await p.click('[data-next="s6"] [data-testid="bank-forget"]');
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid="bank-chip-s6"]'); return e && e.getAttribute('data-status') === 'bank-only'; }, null, { timeout: 5000 }).catch(() => {});
  ok('B6', (await statusOf(p, 6)) === 'bank-only', 'Forget this rule → the line needs you again (a rule is only ever a suggestion)');
  await ctx.close();

  /* ── B7 ── */
  S.who = 'viewer';
  ({ ctx, p } = await open(S, { who: VIEWER }));
  await load(p);
  await openRow(p, 1);
  const rv = await p.evaluate(() => { const b = document.querySelector('[data-next="s1"] [data-testid="bank-record"]'); return b ? { dis: b.disabled, title: b.getAttribute('title') } : null; });
  await openRow(p, 4);
  const av = await p.evaluate(() => { const b = document.querySelector('[data-next="s4"] [data-testid="bank-ask"]'); return b ? { dis: b.disabled, title: b.getAttribute('title') } : null; });
  ok('B7', rv && rv.dis && rv.title === READ_ONLY && av && av.dis && av.title === READ_ONLY, 'a view-only login SEES Record and Ask, greyed with the server\'s sentence (' + JSON.stringify([rv, av]) + ')');
  await ctx.close(); S.who = 'owner';

  /* ── B8 ── */
  S.todo = [{ kind: 'bank_lines', count: 2, words: '2 bank lines are still to answer. Open Bank and answer them.', action: { label: 'Open Bank', screen: 'bank', call: 'GET /api/books/bank/statement-files' }, items: [] }]; /* FIN-218: the server's row. Real items when QA-226 is in (the contract does not list open_lines and uncounted yet) */
  ({ ctx, p } = await open(S, { keep: true, hash: 'todo' }));
  await p.waitForSelector('[data-testid="todo-row-bank_lines"]', { timeout: 10000 }).catch(() => {});
  const home = await p.locator('[data-testid="todo-row-bank_lines"]').count() ? (await p.textContent('[data-testid="todo-row-bank_lines"]')).replace(/\s+/g, ' ').trim() : '';
  ok('B8', /2 bank lines are still to answer\. Open Bank and answer them\..*Open Bank$/.test(home), 'Accounts Home: the server\'s bank row in the Home\'s own to-do row ("' + home + '")');
  await p.click('[data-testid="todo-go-bank_lines"]').catch(() => {}); await p.waitForTimeout(500);
  ok('B8', /#bank$/.test(p.url()) || (await p.locator('[data-testid="bank-file"]').count()) === 1, 'its button opens Bank');
  await ctx.close();

  /* ── B10 · B5-05 the file's currency is asked, never the account's · B5-07 a statement belongs to the account it was read for ── */
  ({ ctx, p } = await open(S, {}));
  if (await p.locator('[data-testid="bank-change"]').isVisible() && !(await p.locator('#bk_preset').isVisible())) await p.click('[data-testid="bank-change"]'); /* the form folds once a statement is on screen */ await p.selectOption('#bk_preset', 'hdfc');
  await p.setInputFiles('[data-testid="bank-file"]', { name: 'statement.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  /* FIN-111 (B5-05): a file that does not say its currency is asked, prefilled with the account's (one press), never read as the account's unasked */
  await p.waitForSelector('[data-testid="bank-currency"]', { timeout: 10000 });
  ok('B10', (await p.inputValue('[data-testid="bank-currency"]')).length === 3, 'FIN-111: the file is silent on currency, so the question shows, prefilled with the account value');
  await p.click('[data-testid="bank-currency-go"]');
  await seeAll(p);
  if (!(await p.locator('#bk_acct').isVisible())) await p.click('[data-testid="bank-change"]'); /* the form folds once a statement is on screen: open it to pick another account */
  await p.selectOption('#bk_acct', '1501');
  await p.waitForSelector('[data-testid="bank-acct-changed"]', { timeout: 5000 });
  ok('B10', (await p.locator('[data-testid="bank-list"]').count()) === 0 && (await p.locator('[data-testid="bank-res"] *').count()) === 0, 'B5-07: changing the bank account clears the statement, its marks and the reconciliation, and asks for the file again');
  await ctx.close();

  /* ── B11 · the Bank page's own buttons, each pressed for what it must do (MAP-new-1, slice 1: Bank details, the cancels, the reconciliation tab) ──
     a press without a check is not worth counting: every press below says what it did on the screen or in what was written */
  ({ ctx, p } = await open(S, {}));
  await load(p);
  await p.evaluate(() => { window.__printed = 0; window.print = function () { window.__printed++; }; });
  const dlg = () => p.locator('dialog[open]');
  /* the band's account checks sit behind More (B19) and their menu item (CMP065 toggle) */
  const openAccountChecks = async () => { await p.click('[data-testid="bank-more"]'); await p.locator('[data-bb-toggle]').first().click(); };
  /* B27 Bank details opens the dialog (POP092) · B28 Save with a wrong last 4 says why and stays open · B29 Cancel keeps nothing */
  /* the right-hand account checks fold in the band: its toggle (CMP065) opens them, and Bank details is among them */
  await openAccountChecks();
  ok('B11', await p.locator('[data-testid="bank-details-open"]').isVisible(), 'CMP065: the band toggle opens the account checks that hold Bank details');
  await p.click('[data-testid="bank-details-open"]');
  await p.waitForSelector('dialog[open] #bk_dlast4', { timeout: 5000 });
  ok('B11', /Bank details of this account/.test(await dlg().innerText()), 'B27: Bank details opens its dialog');
  await p.fill('#bk_dlast4', '12a4');
  await p.click('dialog[open] [data-cbsid="BKS014-B28"]');
  const bad = await p.locator('[data-testid="bank-details-bad"]').count() ? (await p.textContent('[data-testid="bank-details-bad"]')).trim() : '';
  ok('B11', bad.length > 10 && (await dlg().count()) === 1, 'B28: Save with a wrong last 4 digits stays open and says why ("' + bad.slice(0, 60) + '")');
  await p.click('dialog[open] [data-cbsid="BKS014-B29"]');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 4000 }).catch(() => {});
  const kept = () => p.evaluate(() => Object.keys(localStorage).filter((k) => /acctdetails/.test(k)).map((k) => localStorage.getItem(k)).join('|'));
  ok('B11', (await dlg().count()) === 0 && !/1234/.test(await kept()), 'B29: Cancel closes the dialog and keeps nothing');
  if (!(await p.locator('[data-testid="bank-details-open"]').isVisible())) await openAccountChecks();
  await p.click('[data-testid="bank-details-open"]');
  await p.waitForSelector('dialog[open] #bk_dlast4', { timeout: 5000 });
  await p.fill('#bk_dlast4', '1234');
  await p.click('dialog[open] [data-cbsid="BKS014-B28"]');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 4000 }).catch(() => {});
  ok('B11', (await dlg().count()) === 0 && /1234/.test(await kept()), 'B28: Save with the right last 4 digits closes the dialog and keeps them on this device');
  /* B21 Load another statement opens the file form again, with the file chooser and the preset */
  await p.click('[data-testid="bank-change"]');
  ok('B11', await p.locator('#bk_preset').isVisible(), 'B21: Load another statement opens the file form');
  /* B03 / B05 the two Cancels: nothing is written, the line is unchanged */
  const w0 = writes().length;
  await openRow(p, 0);
  await p.click('[data-next="s0"] [data-testid="bank-note"]');
  await p.waitForSelector('[data-testid="bank-note-text"]', { timeout: 5000 });
  await p.fill('[data-testid="bank-note-text"]', 'a note nobody keeps');
  await p.click('dialog[open] [data-cbsid="BKS014-B03"]');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 4000 }).catch(() => {});
  if (!(await p.locator('[data-testid="bank-next-s0"]').count())) await openRow(p, 0);
  ok('B11', (await dlg().count()) === 0 && !/a note nobody keeps/.test(await p.textContent('[data-testid="bank-next-s0"]')) && writes().length === w0, 'B03: Cancel the note closes the sheet, the note is not on the line, nothing is written');
  await openRow(p, 4);   /* line 5 is already told by B6's answer (the stand-in S is shared): line 4 still needs you, as in B7 */
  await p.click('[data-next="s4"] [data-testid="bank-ask"]');
  await p.waitForSelector('[data-testid="bank-ask-title"]', { timeout: 5000 });
  await p.click('dialog[open] [data-cbsid="BKS014-B05"]');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 4000 }).catch(() => {});
  ok('B11', (await dlg().count()) === 0 && (await statusOf(p, 4)) !== 'asked' && S.bodies.filter((x) => x.p === '/api/chits/send').length === sent.length, 'B05: Cancel the message closes the sheet, the line is not Asked, no chit is sent');
  /* B19 More → B01 the reconciliation tab → B25 Print → B22 Back to the lines */
  await p.click('[data-testid="bank-more"]');
  await p.click('[data-testid="bank-tab-brs"]');
  await p.waitForSelector('[data-testid="bank-brs-print"]', { timeout: 6000 }).catch(() => {});
  ok('B11', (await p.locator('[data-testid="bank-brs-print"]').count()) === 1, 'B01: the reconciliation tab shows its Print and Back buttons');
  await p.click('[data-testid="bank-brs-print"]').catch(() => {});
  ok('B11', (await p.evaluate(() => window.__printed)) === 1, 'B25: Print the reconciliation asks the browser to print once');
  await p.click('[data-testid="bank-tab-lines"]').catch(() => {});
  await p.waitForSelector('[data-testid="bank-list"]', { timeout: 5000 }).catch(() => {});
  ok('B11', (await p.locator('[data-testid="bank-list"]').count()) === 1 && (await p.locator('[data-testid="bank-brs-print"]').count()) === 0, 'B22: Back to the lines shows the lines again and leaves the reconciliation');
  await ctx.close();

  /* ── B13 · the statements box did not answer: the summary and the one-line screen, each button pressed for what it must do (MAP-new-1, slice 2) ── */
  S.noParty = true; /* B78 needs a line with no party picked: an id the page does not take as one (CBPartyId.named) */
  ({ ctx, p } = await open(S, {}));
  await load(p);
  const ofWords = async () => ((await p.locator(sel('bank-line-of')).count()) ? (await p.textContent(sel('bank-line-of'))).trim() : '');
  const listN = () => p.locator(sel('bank-list') + '.cbl [data-status]').count();
  const nAll = await listN();
  await p.click(sel('bank-all-summary'));   /* B79 */
  await p.waitForSelector(sel('bank-summary-answer'), { timeout: 6000 }).catch(() => {});
  ok('B13', (await p.locator(sel('bank-summary-answer')).count()) === 1 && (await listN()) === 0, 'B79: "Summary" leaves the list and shows the summary with its one button (' + nAll + ' lines were listed)');
  await p.click(sel('bank-more')); /* bank-redesign-1218: Details sits in the one ... menu */
  await p.click(sel('bank-summary-details-open'));   /* B73 */
  const dOpen = await p.getAttribute(sel('bank-summary-details-open'), 'aria-expanded');
  const dTotals = (await p.locator(sel('bank-summary-totals')).isVisible()) ? (await p.textContent(sel('bank-summary-totals'))).trim() : '';
  ok('B13', dOpen === 'true' && dTotals.length > 5, 'B73: Details opens the totals under the summary ("' + dTotals.replace(/[0-9]/g, '#').slice(0, 50) + '")');
  await p.click(sel('bank-more'));
  await p.click(sel('bank-summary-details-open'));
  ok('B13', (await p.getAttribute(sel('bank-summary-details-open'), 'aria-expanded')) === 'false' && !(await p.locator(sel('bank-summary-totals')).isVisible()), 'B73: Details again folds them');
  await p.click(sel('bank-summary-all'));   /* B74 */
  await p.waitForSelector(sel('bank-list') + '.cbl [data-status]', { timeout: 6000 }).catch(() => {});
  ok('B13', (await listN()) === nAll && nAll >= 6, 'B74: "See all lines" lists every line again (' + (await listN()) + ' of ' + nAll + ')');
  await p.click(sel('bank-all-summary'));
  await p.waitForSelector(sel('bank-summary-answer'), { timeout: 6000 });
  await p.click(sel('bank-summary-answer'));   /* B72 */
  await p.waitForSelector(sel('bank-line-screen'), { timeout: 6000 }).catch(() => {});
  const first = await ofWords();
  ok('B13', /\b1\b/.test(first) && (await p.locator(sel('bank-line-prev')).isDisabled()), 'B72: "Answer the lines" is not a dead press without the box: it opens the first line (' + first + ') with Previous held');
  await p.click(sel('bank-line-next'));   /* B77 */
  const second = await ofWords();
  ok('B13', second !== first && /\b2\b/.test(second) && (await p.locator(sel('bank-line-prev')).isEnabled()), 'B77: Next moves to the second line (' + second + ') and frees Previous');
  await p.click(sel('bank-line-prev'));   /* B76 */
  ok('B13', (await ofWords()) === first && (await p.locator(sel('bank-line-prev')).isDisabled()), 'B76: Previous returns to the first line (' + (await ofWords()) + ')');
  /* the Add button is held until the line has an answer ready: step on to the first line that has one */
  for (let i = 0; i < 3 && !(await p.locator(sel('bank-line-add')).isEnabled()); i++) await p.click(sel('bank-line-next'));
  const was = await ofWords();
  ok('B13', await p.locator(sel('bank-line-add')).isEnabled(), 'B78: a line with its answer ready has Add this line live (' + was + ')');
  const wr = writes().length;
  await p.click(sel('bank-line-add'), { timeout: 5000 }).catch(() => {});   /* B78: a held button fails the check above, not the whole walk */
  await p.waitForFunction(() => /Not added:/.test((document.querySelector('[data-testid="bank-line-host"]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  /* this line is the bank-only one (no party yet): the owner's Add is refused with the words that say why, and nothing is written (the refusal sentence only: no row words in the log) */
  const said = (await p.locator(sel('bank-line-host')).count()) ? (((await p.textContent(sel('bank-line-host'))).match(/Not added: [^.]*\./) || [''])[0]) : '';
  ok('B13', said.length > 12 && writes().length === wr, 'B78: "Add this line" with no party picked is refused with its words and writes nothing ("' + said + '")');
  await p.click(sel('bank-line-back')).catch(() => {});   /* B75 */
  await p.waitForSelector(sel('bank-summary-answer') + ',' + sel('bank-summary-all'), { timeout: 6000 }).catch(() => {});
  ok('B13', (await p.locator(sel('bank-line-screen')).count()) === 0 && (await p.locator(sel('bank-summary-all')).count()) === 1, 'B75: "Summary" leaves the line screen for the summary');
  /* B18 Add to your books opens the sheet (POP092) · B17 Close keeps the page and writes nothing */
  await p.click(sel('bank-summary-all'));
  await p.waitForSelector(sel('bank-list') + '.cbl [data-status]', { timeout: 6000 });
  const sheetBtn = p.locator(sel('bank-sheet-open'));
  const w1 = writes().length;
  if (await sheetBtn.count() && await sheetBtn.isEnabled()) {
    await sheetBtn.click();   /* B18 */
    await p.waitForSelector(sel('bank-sheet-title'), { timeout: 6000 }).catch(() => {});
    ok('B13', (await p.locator('dialog[open]').count()) === 1 && /Add to your books/.test(await p.locator('dialog[open]').innerText()), 'B18: "Add to your books" opens the sheet');
    await p.click(sel('bank-sheet-close'));   /* B17 */
    await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 }).catch(() => {});
    await p.waitForSelector(sel('bank-list') + '.cbl [data-status]', { timeout: 10000 }).catch(() => {});   /* closing the sheet reads the statement again: the rows are back when it is done, not at the instant the dialog goes */
    ok('B13', (await p.locator('dialog[open]').count()) === 0 && writes().length === w1 && (await listN()) >= 6, 'B17: Close on the sheet closes it, the list stays, nothing is written');
  } else {
    ok('B13', false, 'B18: the Add to your books button is on the list and live (' + (await sheetBtn.count()) + ' found)');
  }
  await ctx.close();
  S.noParty = false;

  /* ── B12 · step 2 as a shop gets it: the list, a line's card, the next line's card, an account picked in the row. The one-line screen with Previous / Next is no longer
     reached by any press here (bank-window.js bwnDoor: every "Answer" door ends on step 2). A real Add and Accept are walk-bank-choices' last steps ── */
  S.box = true;
  const toStepTwo = async (pg) => {
    await pg.locator('[data-testid^="bank-flow-open-"]').first().click();
    await pg.click(sel('bank-flow-month-2026-09'));
    await pg.waitForSelector(sel('bank-flow-month'), { timeout: 15000 });
    if (await pg.locator(sel('bank-flow-step-needs')).count()) await pg.click(sel('bank-flow-step-needs'));
    await pg.waitForSelector(sel('bank-flow-line'), { timeout: 15000 });
    await settle(pg);
  };
  const doorWords = sel('bank-flow-answer') + ', ' + sel('bank-flow-change');
  const answerable = (pg) => pg.locator(sel('bank-flow-line')).filter({ has: pg.locator(doorWords) });
  const narration = async (pg, i) => (await answerable(pg).nth(i).locator('.cbl-cell:nth-child(3)').textContent()).trim();
  const openCard = async (pg, i) => { await answerable(pg).nth(i).locator(doorWords).click(); await pg.waitForTimeout(600); };
  const cards = (pg) => pg.evaluate(() => { const c = document.querySelectorAll('.bfl-card-row'); return { n: c.length, under: c.length ? c[0].closest('.cbl-next').previousElementSibling.textContent : '' }; });
  ({ ctx, p } = await open(S, {}));
  await toStepTwo(p);
  const lines = await answerable(p).count();
  ok('B12', lines >= 2, 'step 2 lists the lines that wait, each with its own press (' + lines + ')');
  const w2 = writes().length;
  await openCard(p, 0);
  const card = await cards(p);
  ok('B12', card.n === 1 && card.under.includes(await narration(p, 0)) && (await p.locator(sel('bank-row-add')).count()) === 1 && (await p.locator(sel('bank-line-later')).count()) === 1, 'a press on a line opens its answer card under it, with Add and Ask me later (' + card.n + ' card)');
  await openCard(p, 1);
  const moved = await cards(p);
  ok('B12', moved.n === 1 && moved.under.includes(await narration(p, 1)), 'the next line\'s press moves the card to that line: one card at a time');
  await openCard(p, 1);
  ok('B12', (await cards(p)).n === 0, 'the same press again shuts the card');
  /* the row's own box: with its tax kind known the pick is laid on the line and the box gives way to the account's name, so the row is read again by its place */
  const boxOf = sel('bank-flow-own-account');
  const at = await p.locator(sel('bank-flow-line')).evaluateAll((rows, own) => rows.findIndex((r) => r.querySelector(own)), boxOf);
  const line = p.locator(sel('bank-flow-line')).nth(at);
  let picked = '', named = '';
  if (at >= 0) {
    picked = (await line.locator(boxOf).selectOption({ index: 1 }))[0];
    named = (await line.locator(boxOf + ' option').nth(1).textContent()).trim();
    await p.waitForTimeout(600);
  }
  const stays = !!picked && ((await line.locator(boxOf).count()) ? (await line.locator(boxOf).inputValue()) === picked : (await line.locator('.cbl-cell:nth-child(6)').innerText()).includes(named));
  ok('B12', stays && writes().length === w2, 'an account picked in the row stays on that line, and nothing is written by opening or picking (' + picked + ' ' + named + ')');
  await ctx.close();

  /* B14, the money warnings under the Bank list, is e2e/walk-bank-home-warnings.cjs */
  await require('./lib/bank-flow-said.cjs').saidWalk({ open, S, ok, settle, toStepTwo });

  /* ── B9 · rule 13 ── */
  for (const theme of ['cream', 'dark']) for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    const tag = theme + '-' + vp.width;
    ({ ctx, p } = await open(S, { theme, vp }));
    await toStepTwo(p);
    await openCard(p, 0);
    await p.waitForTimeout(300);
    const th = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
    const m = (await p.evaluate(measure)).filter((x) => !x.grad && x.ratio < x.need);
    ok('B9', m.length === 0, tag + ' (' + th + '): AA contrast for every text' + (m.length ? ' — ' + m.slice(0, 3).map((x) => '"' + x.text + '" ' + x.ratio + ' < ' + x.need + ' (' + x.tag + ')').join(' · ') : ''));
    const g = await p.evaluate(() => {
      const host = document.querySelector('[data-testid="bank-flow-month"]'), list = host.querySelector('.bfl-lines') || host;
      const clipped = Array.from(host.querySelectorAll('*')).filter((e) => { const cs = getComputedStyle(e); if (!e.childNodes.length || e.closest('.cbl-hc,.sr-only,select,input,textarea')) return false;
        return (cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis') && e.scrollWidth > e.clientWidth + 1 && /\S/.test(e.textContent); }).map((e) => e.textContent.trim().slice(0, 30));
      const lr = list.getBoundingClientRect();
      const floats = Array.from(document.querySelectorAll('body *')).filter((e) => { const cs = getComputedStyle(e); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return false;
        if (e.closest('dialog,#toast,.side,header,.top,.toast')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left < lr.right && r.right > lr.left && r.top < lr.bottom && r.bottom > lr.top; }).map((e) => e.tagName + '.' + e.className);
      const words = Array.from(host.querySelectorAll('.bfl-card-row span, .pe-note')).map((e) => e.textContent.trim()).filter((t) => t.split(/\s+/).length > 22);
      return { dsw: document.documentElement.scrollWidth, iw: innerWidth, lsw: list.scrollWidth, lcw: list.clientWidth, clipped, floats, app: document.querySelectorAll('a[href*="app.html"]').length, words };
    });
    ok('B9', g.dsw <= g.iw && g.lsw <= g.lcw + 1, tag + ': nothing scrolls sideways (page ' + g.dsw + '/' + g.iw + ', list ' + g.lsw + '/' + g.lcw + ')');
    ok('B9', g.clipped.length === 0, tag + ': no clipped text' + (g.clipped.length ? ' — ' + g.clipped.slice(0, 3).join(' · ') : ''));
    ok('B9', g.floats.length === 0 && g.app === 0, tag + ': no floating control over the list, no link to app.html' + (g.floats.length ? ' — ' + g.floats.join(' ') : ''));
    ok('B9', g.words.length === 0, tag + ': the copy is within the budget (22 words a line)' + (g.words.length ? ' — "' + g.words[0].slice(0, 80) + '"' : ''));
    await p.screenshot({ path: path.join(SHOTS, 'walk-bank-rec-' + tag + '.png') });
    await ctx.close();
  }

  await run.finish();
})().catch((e) => { console.log('  XX  the harness stopped: ' + (e && e.stack || e)); process.exit(1); });
