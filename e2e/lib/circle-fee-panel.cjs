/**
 * e2e/lib/circle-fee-panel.cjs — C07 of the circle walk: read and drive the open panel of the bank FEE row (17 Dec 2026, r4).
 * OWNS     panelOf(rowId) (the panel is the row's NEXT SIBLING, class cbl-next: list-ctl.js, rows are a grid) · dump (shot + outerHTML + controls) · the proposal driver (answer the tax kind, accept "Looks like a bank charge", or press "A cost of the business" and fill its step 2).
 * CALLED BY e2e/walk-circle-fresh.cjs C07. Words come from the live DOM; nothing is typed that the panel does not offer.
 * @type: helper
 */
'use strict';
const panelOf = (rowId) => '[data-testid="' + rowId + '"] + .cbl-next';
/** which panels are open right now, named by the row each follows (R3-2: is line 1 open at first paint?) */
const openPanels = (page) => page.evaluate(() => [...document.querySelectorAll('.cbl-next')].filter((n) => n.offsetParent && !n.hidden).map((n) => { const r = n.previousElementSibling; return (r && (r.getAttribute('data-testid') || '') + ' "' + (r.innerText || '').replace(/\s+/g, ' ').slice(0, 30) + '"') || '?'; }));
const controls = (page, root) => page.evaluate((sel) => { const p = document.querySelector(sel); if (!p) return { html: 'NO PANEL', btns: [], sels: [] }; const vis = (e) => e.offsetParent !== null; return { html: p.outerHTML.replace(/\s+/g, ' ').slice(0, 5000), btns: [...p.querySelectorAll('button')].filter(vis).map((b) => (b.getAttribute('data-act') || '-') + '|' + (b.getAttribute('data-testid') || '-') + '|' + (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50) + (b.disabled ? '|disabled' : '')), sels: [...p.querySelectorAll('select')].filter(vis).map((s) => (s.getAttribute('data-act') || '-') + ':' + [...s.options].map((o) => o.textContent.trim()).join('/').slice(0, 120)) }; }, root);
async function dump(ctx, tag) {
  const { page, findings, snap, rowId } = ctx; const root = panelOf(rowId); const c = await controls(page, root);
  findings.push('C07 PANEL ' + tag + ' outerHTML: ' + c.html); findings.push('C07 PANEL ' + tag + ' buttons: ' + c.btns.join(' ; ') + ' · selects: ' + c.sels.join(' ; ')); await snap('c07-panel-' + tag); return c;
}
/** which option of the step-2 tax box the hand figure assumes: the country's own words, else what the page suggested, else the pack rate or "taxable" */
function taxOption(opts, chosen, T) {
  if (T.feeKind) return opts.find((o) => T.feeKind.test(o[1]));
  return opts.find((o) => o[0] && o[0] === chosen) || opts.find((o) => o[1].includes(T.rate + '%')) || opts.find((o) => /^taxable/i.test(o[1]));
}
/** step 2 of the flow: "A cost of the business: which account?": the bank-fee account, the tax kind, Next */
async function costDetails(ctx, root) {
  const { page, findings, quiet, T, picked } = ctx;
  const account = page.locator(root + ' select[data-act=kindacct-expense]:visible').first();
  if (!(await account.count())) return false;
  const read = (sel) => sel.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()]));
  const accounts = await read(account), fee = accounts.find((o) => /bank.*(fee|charge)/i.test(o[1])) || accounts.find((o) => /fees?|charges?/i.test(o[1]));
  if (!fee) { findings.push('C07 step 2 offers no bank fee account: ' + accounts.map((o) => o[1]).join(' / ')); return false; }
  await account.selectOption(fee[0]);
  const tax = page.locator(root + ' select[data-act=taxkind]:visible').first();
  if (await tax.count()) {
    const kinds = await read(tax), kind = taxOption(kinds, await tax.inputValue(), T);
    if (kind) await tax.selectOption(kind[0]);
    findings.push('C07 step 2 tax kind: ' + (kind ? kind[1] : 'none fits') + ' of ' + kinds.map((o) => o[1]).join(' / '));
  }
  picked.push('a cost, account ' + fee[1]);
  await page.locator(root + ' button[data-act=kind][data-pick="1"]:visible').first().click();
  await quiet();
  return true;
}
/** the flow's card "A cost of the business" (pressed by its test id: its two lines carry no space between them, so a text match never finds it), then step 2 */
async function costCard(ctx, root) {
  if (await costDetails(ctx, root)) return true;
  const card = ctx.page.locator(root + ' [data-testid=bd-pick-expense]:visible').first();
  if (!(await card.count())) return false;
  await card.click();
  await ctx.quiet();
  ctx.findings.push('C07 pressed the card "A cost of the business"');
  return costDetails(ctx, root);
}
/** accept the proposal: answer the tax kind when asked, press the button that says it is a bank fee/charge, until the panel offers nothing more to answer */
async function drive(ctx) {
  const { page, findings, quiet, T, picked, rowId } = ctx; const root = panelOf(rowId);
  for (let round = 0; round < 8; round++) {
    /* r4 run 2 (AE, NZ): the fee row's panel was open at the dump, then the page re-opened line 1 by itself (a late refresh after the opening balance was booked, toast "Saved as JV/..." still showing): reopen the fee row and say so (R3-2 evidence) */
    if (round === 0) { await quiet(); await page.waitForTimeout(1200); await quiet(); } /* r5: let the late list refresh after the opening balance finish before reading the panel */
    { const row = page.locator('[data-testid="' + rowId + '"]').first(); const aria0 = await row.getAttribute('aria-expanded').catch(() => null), seen0 = await page.locator(root + ':visible').count(); findings.push('C07 drive round ' + round + ': fee row aria-expanded=' + aria0 + ', visible panel sibling count=' + seen0); if (aria0 !== 'true' || !seen0) { findings.push('R3-2 evidence: the fee row is not open any more (round ' + round + ', aria-expanded=' + aria0 + ', visible panel ' + seen0 + '); panels open now: ' + (await openPanels(page)).join(' ; ') + ' · pressing its caret again'); const caret = row.locator('[data-caret]').first(); const wasOpen = (await row.getAttribute('aria-expanded').catch(() => null)) === 'true'; const press = async () => { if (await caret.count()) await caret.click().catch(() => {}); else await row.click().catch(() => {}); await quiet(); }; if (!wasOpen) await press(); else { await press(); await press(); /* open in name, no visible panel: close then open */ } await dump(ctx, 'reopened-' + round); } }
    if (await supplier(ctx)) continue; /* r6: the supplier-number box shows after the tax kind is answered; type the number BEFORE the generic 'Use this' press below can send an empty box */
    const sel = page.locator(root + ' select[data-act=taxkind1]:visible, select[data-act=taxkind1]:visible').first();
    if (await sel.count()) {
      const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()])); const want = T.feeKind && opts.find((o) => T.feeKind.test(o[1]));
      if (want) await sel.selectOption(want[0]).catch(() => {});
      const use = page.locator('button[data-act=taxuse]:visible').first();
      if (await use.count()) { findings.push('C07 proposal: tax kind answered ' + (want ? want[1] : 'as suggested') + ' of ' + opts.map((o) => o[1]).join(' / ')); await use.click().catch(() => {}); picked.push('tax kind ' + (want ? want[1] : 'suggested')); await quiet(); findings.push('R3-2 evidence after the tax-kind Use this, panels open: ' + (await openPanels(page)).join(' ; ')); continue; }
    }
    let c = await controls(page, root);
    if (c.html === 'NO PANEL') { /* r6: the page re-rendered between the state check above and this read (AE, NZ r5: aria-expanded=true, count=1, then NO PANEL): wait, then close-and-open the fee row and read again */
      findings.push('C07 drive round ' + round + ': panel vanished after the state check; waiting and reopening the fee row (aria-expanded=' + (await page.locator('[data-testid="' + rowId + '"]').first().getAttribute('aria-expanded').catch(() => null)) + ')');
      await page.waitForTimeout(1500); await quiet();
      for (let t = 0; t < 2 && (await controls(page, root)).html === 'NO PANEL'; t++) { const row = page.locator('[data-testid="' + rowId + '"]').first(); const caret = row.locator('[data-caret]').first(); const press = async () => { if (await caret.count()) await caret.click().catch(() => {}); else await row.click().catch(() => {}); await quiet(); await page.waitForTimeout(600); }; if ((await row.getAttribute('aria-expanded').catch(() => null)) === 'true') await press(); await press(); }
      c = await controls(page, root); findings.push('C07 drive round ' + round + ': after reopening, panel ' + (c.html === 'NO PANEL' ? 'STILL GONE' : 'back') + ' (buttons: ' + c.btns.join(' ; ') + ')'); if (c.html === 'NO PANEL') break; continue;
    }
    { const gb = page.locator(root + ' button[data-act=gst][data-v=' + (T.basisV || 'cash') + ']:visible').first(); /* r6 AE: the line says 'Is your VAT on a cash or an accrual basis?' (basisQuestion, bank-preview-ui-asks.js:76) and stays held until it is answered; setup left the basis at the pack default (T.basis null), so the walk answers CASH like AU */
      if (await gb.count()) { findings.push('C07 proposal: basis question answered ' + (T.basisV || 'cash')); picked.push('basis ' + (T.basisV || 'cash')); await gb.click().catch(() => {}); await quiet(); continue; } }
    const b = c.btns.map((x) => x.split('|')).filter((x) => !/disabled/.test(x[3] || ''));
    const pick = b.find((x) => /^yes, i hold it/i.test(x[2])) /* r6 AE: 'Do you hold the tax invoice?' must be answered Yes for the hand figure (input VAT on the fee) */ || b.find((x) => /bank (fee|charge|cost)|^(a )?(fee|charge)|merchant fee/i.test(x[2])) || b.find((x) => /add missing/i.test(x[2])) /* the proposal's own next step: "＋ Add missing" (the old walk matched /^\s*Add missing/ and the ＋ sign broke it) */ || b.find((x) => /^(yes|use this|that.?s right|accept|looks right|add)\b/i.test(x[2]) && !/something else|someone/i.test(x[2]));
    if (!pick && await costCard(ctx, root)) continue;
    if (!pick) { findings.push('C07 proposal: nothing more to press in the panel (buttons: ' + c.btns.join(' ; ') + ')'); break; }
    findings.push('C07 proposal: pressing "' + pick[2] + '" (' + pick[0] + ')'); picked.push(pick[2]);
    const el = pick[1] !== '-' ? page.locator(root + ' [data-testid="' + pick[1] + '"]:visible').first() : page.locator(root + ' button:visible').filter({ hasText: pick[2] }).first();
    await el.scrollIntoViewIfNeeded().catch(() => {}); await el.click().catch(() => {}); await quiet(); if (/add missing/i.test(pick[2])) { await page.waitForTimeout(800); break; } /* r6: Add missing opens the entry sheet; the caller finishes it */
  }
}
/** India: a rated purchase asks whose GST number carries the credit (bank-preview-ui-asks.js supplierInputs): type the made-up bank GSTIN and press Use this number, so the hand figure (tax credit on the fee) is the books' */
async function supplier(ctx) {
  const { page, findings, quiet, T, rowId } = ctx; let box = page.locator('input[data-act=supplierfield]:visible').first();
  if (!(await box.count()) && (await page.locator('input[data-act=supplierfield]').count())) { /* r5: the box is in the page but its panel is closed (the page re-opened line 1): open the fee row again */
    const row = page.locator('[data-testid="' + rowId + '"]').first(); if ((await row.getAttribute('aria-expanded').catch(() => null)) !== 'true') { const caret = row.locator('[data-caret]').first(); if (await caret.count()) await caret.click().catch(() => {}); else await row.click().catch(() => {}); await quiet(); findings.push('R3-2 evidence: the supplier-number box was hidden because the fee row was closed; reopened it'); }
    box = page.locator('input[data-act=supplierfield]:visible').first(); }
  if (!(await box.count()) || !T.supGstin) return false;
  await box.fill(T.supGstin).catch(() => {}); const use = page.locator('button[data-act=supplier]:visible').first();
  findings.push('C07 supplier number asked: typed ' + T.supGstin + ' and pressed Use this number'); if (await use.count()) { await use.click().catch(() => {}); await quiet(); ctx.picked.push('supplier number ' + T.supGstin); return true; } return false;
}
/** the entry sheet 'Add missing' opens has its own Add button; press it (true) or say nothing was open (false) */
async function pressSheetAdd(ctx) {
  const { page, findings, quiet } = ctx; const b = page.locator('[data-testid=bank-sheet-add]:visible:not([disabled])').first(); if (!(await b.count())) return false;
  findings.push('C07: the entry sheet is open; pressing its own Add button'); await b.click({ timeout: 15000 }).catch((e) => findings.push('C07 sheet add click: ' + String(e.message).split('\n')[0])); await quiet(); return true;
}
module.exports = { pressSheetAdd, panelOf, openPanels, dump, drive, supplier };
