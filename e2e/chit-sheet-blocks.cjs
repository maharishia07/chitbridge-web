/* e2e/chit-sheet-blocks.cjs — walk blocks of chit-sheet.cjs kept apart so that file stays under the size ceiling.
 * OWNS: the bill-step and accept-use blocks, the wide-screen Rung check, the window-scroll spy and the Open-page call spy.
 * CALLED BY: e2e/chit-sheet.cjs (each function takes `env`: ok, open, standIn, waitSheet, acts, sheetOpen, yesAccept, take, SHOP, TODAY).
 * chit-sheet-breaks.cjs names the walk block that guards each break; the take() calls here keep that numbering. */
'use strict';

/* the Rung by column only shows on a wide screen: open it wide and read the person cell of both rows */
async function wideRung(env) {
  const { ok, open, standIn } = env;
  const wide = await open(standIn(), 2200);
  const w1 = await wide.p.textContent('[data-testid="db-entry-JV/2026-27/000001"]'), w2 = await wide.p.textContent('[data-testid="db-entry-JV/2026-27/000002"]');
  /* who made it is the api's posted_by (V2-03), never the till's sign-in name: the owner is named nowhere (ACC-501), a staff member once with the role, and nobody is marked (owner) */
  ok(!/rung by|Maker not recorded|Made by|Books Shop/.test(w1) && /Mani \(staff\)/.test(w2) && !/[(]owner[)]/.test(w2), 'wide: the owner entry names no maker; Mani is "(staff)", never (owner) — got ' + w1.replace(/\s+/g, ' ').slice(0, 60) + ' | ' + w2.replace(/\s+/g, ' ').slice(0, 100));
  await wide.ctx.close();
}

/* the WINDOW does not move either: opening and closing the sheet never asks the page to scroll (a spy on window.scrollTo; the app shell scrolls inside, so the position itself cannot show it) */
async function windowScrollSpy(env, p) {
  const { ok, waitSheet, sheetOpen } = env;
  await p.evaluate(() => { window.__scrolls = []; window.scrollTo = function () { window.__scrolls.push([].slice.call(arguments)); }; });
  await p.locator('[data-testid="db-src-JV/2026-27/000001"]').evaluate((e) => e.click()); await waitSheet(p, 'C2/26-27/0002');
  await p.click('[data-testid="cs-close"]'); await p.waitForTimeout(250);
  const scrolls = await p.evaluate(() => window.__scrolls.length);
  ok(!(await sheetOpen(p)) && scrolls === 0, 'the page behind the sheet is never scrolled when the sheet opens and closes (window.scrollTo called ' + scrolls + ' times)');
}

/* the sheet closes BEFORE the page door is called: a spy on openChitPage records, at the moment of the call, whether the sheet is still open (sessionStorage survives the same-origin navigation) */
async function spyOnPageDoor(p) {
  await p.evaluate(() => { const real = window.openChitPage; window.openChitPage = function (id) { const d = document.getElementById('chitsheet'), body = d && d.querySelector('.cs-body'); sessionStorage.setItem('cs-page-call', JSON.stringify({ id: id, sheetOpen: !!(d && d.open), held: !!(body && body.innerHTML.trim()) })); return real.apply(this, arguments); }; });
}
async function checkPageDoorCall(env, p) {
  const pageCall = JSON.parse(await p.evaluate(() => sessionStorage.getItem('cs-page-call') || 'null'));
  env.ok(!!pageCall && pageCall.id === 'sb1' && !pageCall.sheetOpen && !pageCall.held, 'Open page closes the sheet first, then opens the chit page (the sheet is shut and empty when the page door is called) — got ' + JSON.stringify(pageCall));
}

/* the step of a bill I received is read from MY state_log bill_step row on a fresh open, never from the shared status (the seller's): the two disagree both ways */
async function billStepBlocks(env) {
  const { ok, open, standIn, waitSheet, acts, take, SHOP, TODAY } = env;
  const openBill = async (S) => { const o = await open(S); await o.p.click('[data-testid="db-src-JV/2026-27/000002"]'); await waitSheet(o.p, 'AM-81'); return o; };
  if (take()) {
    const S = standIn(); S.chits.sb1.state_log.push({ action: 'bill_step', code: 'B-2100', step: 'accepted', mine: true, action_by_display_name: SHOP, created_at: TODAY + 'T04:30:00.000Z' });
    const { ctx, p } = await openBill(S);
    ok(S.chits.sb1.header.current_status === 'pending' && /Accepted/.test(await p.textContent('[data-testid="cs-step"]')) && (await acts(p)).indexOf('accept') < 0, 'a bill my own bill_step row says accepted reads Accepted and offers no Accept, while the shared status still says pending');
    await ctx.close();
  }
  if (take()) {
    const S = standIn(); S.chits.sb1.header.current_status = 'accepted';
    const { ctx, p } = await openBill(S);
    ok(/To accept/.test(await p.textContent('[data-testid="cs-step"]')) && (await acts(p)).indexOf('accept') >= 0, 'a shared status of accepted (the seller) does not move my step: no bill_step of mine, so still To accept with Accept offered');
    await ctx.close();
  }
}

/* Accept with a use choice: "Let my catalogue decide" sends no /use; Goods in sends it, then accepts; Open page is the one way out */
async function acceptUseBlocks(env) {
  const { ok, open, standIn, waitSheet, yesAccept, take } = env;
  /* "Let my catalogue decide": accepted without a /use call */
  if (take()) {
    const S = standIn(); const { ctx, p } = await open(S);
    await p.click('[data-testid="db-src-JV/2026-27/000002"]'); await waitSheet(p, 'AM-81');
    await p.click('[data-testid="cs-act-accept"]'); await p.click('[data-testid="cs-use-auto"]'); await yesAccept(p);
    await p.waitForFunction(() => /Accepted/.test((document.querySelector('[data-testid="cs-step"]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    ok(S.useCalls.length === 0 && S.statusCalls.length === 1 && S.statusCalls[0].body.status === 'accepted', '"Let my catalogue decide" → accepted with no /use call');
    await ctx.close();
  }
  /* Goods in asks what the goods are for, then accepts */
  if (take()) {
    const S = standIn(); const { ctx, p } = await open(S);
    await p.click('[data-testid="db-src-JV/2026-27/000002"]'); await waitSheet(p, 'AM-81');
    await p.click('[data-testid="cs-act-goodsin"]'); await p.click('[data-testid="bill-use-resale"]'); await yesAccept(p);
    await p.waitForFunction(() => /Accepted/.test((document.querySelector('[data-testid="cs-step"]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    ok(S.useCalls.length === 1 && S.useCalls[0].body.use === 'resale' && S.statusCalls.length === 1 && S.statusCalls[0].body.status === 'accepted', 'Goods in → what it is for (PUT /use) then accepted');
    /* Open page: the one way out — the chit PAGE in CB CRM (crm.html#/chit/<id>, CRM2), in the SAME tab so Back returns (NAV-MAP 13; accounts.html openChitPage sets location.href), never the workshop */
    await spyOnPageDoor(p);
    await p.click('[data-testid="cs-act-page"]');
    await p.waitForURL(/[\/]crm[.]html#[\/]chit[\/]sb1$/, { timeout: 8000 }).catch(() => {});
    await checkPageDoorCall(env, p);
    ok(/[\/]crm[.]html#[\/]chit[\/]sb1$/.test(p.url()), 'Open page leaves the sheet for the chit page in CRM (/crm.html#/chit/sb1), the same tab — the only navigation (' + p.url().replace(/^https?:[\/][\/][^\/]+/, '') + ')');
    await ctx.close();
  }
}

/* SHELL-BOOT-SEL (21 Dec): a chit the person opens before the shell's own first list load lands must STAY. The stand-in's list is empty, so the old boot load
   (loadList: empty list → sel = null, detail = null) wiped it. Fails without UI._byId pinning in openChit + chitIsPinned() in loadList/openTabWithWork. */
async function openDuringBoot(env) {
  const { ok, open, standIn } = env;
  const { ctx, p } = await open(standIn());
  await p.goto(p.url().split('/accounts.html')[0] + '/app.html#/app'); await p.waitForSelector('[data-testid="nav-task"]', { timeout: 20000 });
  await p.evaluate(() => { openChit('ch1'); return loadList(); });   /* the click lands, then the boot's foreground list load (empty) finishes after it */
  await p.waitForFunction(() => UI.sel === 'ch1' && UI.detail && !UI.detail._loading, null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => { UI._tabAutoDone = false; UI.rollup = []; return openTabWithWork(); }).catch(() => {});   /* the first-visit tab pick must leave it too */
  const st = await p.evaluate(() => ({ sel: UI.sel, id: UI.detail && UI.detail.id }));
  ok(st.sel === 'ch1' && st.id === 'ch1', 'a chit opened before the boot list load finishes stays open (UI.sel ' + st.sel + ', UI.detail ' + st.id + ')');
  await ctx.close();
}

/* the one-row Day book says the maker in the What cell's title and in the opened entry (ACC-501: nothing for the owner's own), not in a column of its own */
async function makerSaid(p, no) {
  const row = '[data-testid="db-entry-' + no + '"]', opened = '[data-next="' + no + '"]';
  const title = await p.getAttribute(row + ' .dbr-what', 'title');
  await p.locator(row + ' [data-caret]').click();
  await p.waitForSelector(opened);
  const by = (await p.locator(opened + ' [data-testid="db-posted-by"]').allTextContents()).join(' ');
  await p.locator(row + ' [data-caret]').click();
  return { title: String(title), by };
}
/* the Document column: what a reader who never chose columns sees, and the Columns chooser switching it on */
async function documentColumn(env) {
  const { ok, open, standIn } = env;
  const fresh = await open(standIn(), 1360, true);
  const doc = fresh.p.locator('[data-testid="db-head-JV/2026-27/000002"]');
  const where = await doc.evaluateAll((all) => all.map((e) => e.tagName + '.' + e.className + ' in ' + e.parentElement.className + ' shown ' + (e.getClientRects().length > 0)));
  const heads = await fresh.p.locator('.cbl-head').first().textContent().catch(() => 'no head');
  ok(where.length === 0, 'the one-row Day book opens without the Document column — got ' + JSON.stringify(where) + ' · head ' + heads);
  await fresh.p.click('[data-testid="cbl-view-menu-daybook-rows"]'); /* the one-row Day book keeps the chooser inside its View menu */
  await fresh.p.click('[data-testid="cols-btn-daybook-rows"]');
  await fresh.p.check('input[data-col="bill"]');
  await doc.first().waitFor({ state: 'attached', timeout: 8000 }).catch(() => {});
  ok(await doc.count() === 1, 'the Columns chooser switches the Document column on');
  await fresh.ctx.close();
}
async function makerAndDocument(env, p) {
  const { ok } = env;
  const own = await makerSaid(p, 'JV/2026-27/000001'), other = await makerSaid(p, 'JV/2026-27/000002');
  ok(own.by === '' && !/rung by|Maker not recorded|Made by|Books Shop/.test(own.title), 'by == the shop\'s own name → the owner\'s entry names no maker (V2-03/ACC-501: posted_by role owner says nothing) — got ' + own.title + ' | ' + own.by);
  ok(/Made by Mani/.test(other.title) && /Made by Mani/.test(other.by) && !/[(]owner[)]/.test(other.title + other.by), 'another person is named, in the title and the opened entry, and is not marked (owner) — got ' + other.title + ' | ' + other.by);
  await documentColumn(env);
}

/* what a person needs after the sheet closes: the row they pressed is in sight and holds the focus (the scroll number itself may move by a row) */
async function openerKept(env, p, scroller, before, words) {
  const after = await scroller.evaluate((e) => e.scrollTop);
  const seen = await p.locator('[data-testid="db-src-JV/2026-27/000001"]').evaluate((a) => {
    const r = a.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { inSight: r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && !!hit && (a === hit || a.contains(hit)), focus: document.activeElement === a };
  });
  env.ok(seen.inSight && seen.focus, words + ' — got ' + JSON.stringify(seen) + ' · scroll ' + before + ' -> ' + after);
}

module.exports = { openerKept, makerAndDocument,openDuringBoot,wideRung, windowScrollSpy, spyOnPageDoor, checkPageDoorCall, billStepBlocks, acceptUseBlocks };
