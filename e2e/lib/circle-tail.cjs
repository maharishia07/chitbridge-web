/**
* e2e/lib/circle-tail.cjs — the second half of e2e/walk-circle-fresh.cjs (C08..C25: the books views, CRM customer and supplier, Finance, the C21 hand-figure matrix, identity, Home cards, Day book at 390).
* OWNS     steps C08..C25 only; every helper (screen, snap, menu, openApp ...) comes in on ctx from the walk, state that changes between steps lives on ctx.ST.
* CALLED BY e2e/walk-circle-fresh.cjs (split out 17 Dec 2026: a new file is at most 500 lines, MNT-58).
*/
'use strict';
module.exports = async function circleTail(ctx) {
  const { fs, path, now, BASE, CC, T, taxOf, m2, FEE_NORATE, hhmm, TZ, SHOTS, testerCode, page, t0, findings, txt, body, settle, dock, n, made, screen, snap, reachDump, pickDocTax, typeName, menu, openApp, w, ST, quiet, PRE } = ctx;
  /* 8 ── THE BOOKS VIEWS, by the left menu */
  let DAYBOOK_DEFAULT_OK = true;
  /* Receivables and Payables are one menu entry, Dues, with the side chosen on the page */
  const go = async (mid, mlabel) => {
    if (mid !== 'receivables' && mid !== 'payables') return menu(mid, mlabel);
    await menu('dues', 'Dues');
    await page.click('[data-testid="duesrow-side"]', { timeout: 15000 }); await page.click('[data-testid="duesrow-side-' + (mid === 'payables' ? 'pay' : 'rcv') + '"]'); await quiet();
  };
  const pickDaybookView = async () => {
    /* "View as" is a button of the list's top row (a list box on the older head): the default view is read first, either way */
    const sel = page.locator('select:visible').first(), listed = await sel.count();
    const opts = listed ? await sel.locator('option').allInnerTexts() : []; const cur = listed ? await sel.evaluate((e) => e.options[e.selectedIndex] && e.options[e.selectedIndex].text).catch(() => '') : (await page.locator('[data-testid="db-viewas"]').first().innerText().catch(() => '')).trim();
    findings.push('C08 Day book "View as" default: ' + cur + (opts.length ? ' (options: ' + opts.join(' | ') + ')' : ''));
    { const t0 = await body(); const fee = new RegExp('(?<![\\d,])' + m2(T.fee).replace('.', '\\.')).test(t0), open = /(?<![\d,])5,000\.00/.test(t0); DAYBOOK_DEFAULT_OK = fee && open; findings.push((DAYBOOK_DEFAULT_OK ? 'APP CHECK ok' : 'APP: Day book DEFAULT view (' + cur + ') does not show each entry amount') + ' · fee entry ' + m2(T.fee) + ' on screen: ' + fee + ' · opening entry 5,000.00 on screen: ' + open); await snap('c08-daybook-default'); }
    const d = opts.find((o) => /^D\b/.test(o)); if (d && cur !== d) { await sel.selectOption({ label: d }).catch(() => {}); await quiet(); }
  };
  const view = (id, label, mid, mlabel, re) => screen(id, label + ' (left menu)', async () => { if (!/accounts\.html/.test(page.url())) { await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }).catch(() => {}); } await go(mid, mlabel); if (mid === 'daybook') await pickDaybookView(); const b = await body(); if (mid === 'overview') { await quiet(); const ob = await body(); const tile = CC !== 'AU' || /GST\s*1A\s*[\u2212\u2013\-]\s*1B/.test(ob); if (CC !== 'AU') findings.push('NOTE C14: the "GST 1A - 1B" note line is an AU BAS label (n/a-why: ' + CC + ' has no 1A/1B; its return is ' + T.retWord + '); the tile figure is read by the values pass instead'); findings.push((tile ? 'APP CHECK ok' : 'APP: the BAS owed tile on How we are doing has no "GST 1A − 1B" note line (cap-books-overview.js gstTile, AU pack 1.0.9)') + ' · BAS owed text: ' + (ob.match(/BAS owed[\s\S]{0,160}/i) || ['no BAS owed tile'])[0].replace(/\s+/g, ' ')); await snap('c14-bas-owed-tile'); const owedTxt = (ob.match(/BAS owed[\s\S]{0,160}/i) || [''])[0], hasFig = /\d[\d,]*\.\d\d/.test(owedTxt); if (!tile && !hasFig) findings.push('NOTE C14: label n/a (no figure): the BAS owed tile carries no return figure for the due-day period, so the GST 1A − 1B line is not drawn (web #1134 note)'); if (!tile && hasFig) return { ok: false, saw: 'APP: the BAS owed tile has no "GST 1A − 1B" note line; shot walk-circle-fresh-diag-NN-c14-bas-owed-tile · ' + ob.replace(/\s+/g, ' ').slice(0, 140) }; } if (mid === 'daybook' && !DAYBOOK_DEFAULT_OK) return { ok: false, saw: 'APP: the Day book default view does not show each entry amount (fee ' + m2(T.fee) + ' and opening 5,000.00 missing); shot walk-circle-fresh-diag-NN-c08-daybook-default' }; return { ok: re.test(b) && b.length > 30, saw: b.slice(0, 200) }; });
  await view('C08', 'Day book (View as)', 'daybook', 'Day book', /Day ?book|entries|Nothing|View as|shown|end of list/i);
  await view('C09', 'Ledgers', 'ledgers', 'Ledgers', /Ledger|account/i);
  await view('C10', 'Trial balance', 'tb', 'Trial balance', /Trial|debit|credit|Total/i);
  await view('C11', 'Profit and loss', 'pl', 'Profit and loss', /Profit|income|expense|sales/i);
  await view('C12', 'Balance sheet', 'bs', 'Balance sheet', /Balance|assets|liabilit/i);
  await view('C13', T.retMenu.replace(/ return$/, '') + ' return (Tax close & pay)', 'gstclose', 'Tax close & pay', /GST|BAS|return|period|tax/i);
  await view('C14', 'How we are doing (dashboard)', 'overview', 'How we are doing', /doing|sales|profit|week|month/i);
  await view('C15', 'Receivables', 'receivables', 'Receivables', /Receivable|owe|customer|Nobody|New sales invoice/i);

  /* 16 ── a new customer (CRM, by its door), then Receivables › New sales invoice */
  await screen('C16', 'Open CRM, add a new customer; back in Accounts › Receivables press New sales invoice', async () => {
    const how = await openApp('crm.html', /CRM|Customers|Parties/i);
    await page.waitForSelector('[data-testid=crm-add]', { timeout: 25000 }).catch(async () => { const p = page.locator('a:visible, button:visible').filter({ hasText: /^(Parties|Customers|People)/ }).first(); if (await p.count()) await p.click(); await page.waitForSelector('[data-testid=crm-add]', { timeout: 15000 }); });
    await page.getByTestId('crm-add').click(); await typeName(T.cust);
    const local = page.getByTestId('crm-add-local'); if (await local.count()) await local.click().catch(() => {});
    const role = page.getByTestId('crm-add-role-customer'); if (await role.isVisible().catch(() => false)) await role.click();
    const goBtn = page.getByTestId('crm-add-local-go'); if (await goBtn.isVisible().catch(() => false)) await goBtn.click(); await quiet();
    await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }); await go('receivables', 'Receivables');
    await page.getByTestId('en-door-sale_invoice').click(); await page.waitForSelector('[data-testid=doc-amount]', { timeout: 15000 });
    const party = page.locator('#bd_party'); const tag = await party.evaluate((e) => e.tagName).catch(() => '');
    if (tag === 'SELECT') { const opts = await party.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()])); const hit = opts.find((o) => o[1].indexOf(T.cust) >= 0); findings.push('C16 customer chosen BY NAME ' + T.cust + ': ' + (hit ? 'found option "' + hit[1] + '"' : 'NOT in the list (' + opts.map((o) => o[1]).join(' / ').slice(0, 160) + ')')); if (hit) await party.selectOption(hit[0]).catch(() => {}); } else { await party.click().catch(() => {}); await page.locator('[role=option]:visible').filter({ hasText: new RegExp(T.cust.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click().catch(() => {}); }
    await pickDocTax('C16'); await snap('c16-invoice-form'); await page.getByTestId('doc-amount').fill(m2(T.inv)); await page.waitForTimeout(400);
    await page.locator('button:visible').filter({ hasText: /^Save invoice/ }).first().click(); await quiet();
    const said = await txt('[data-testid=doc-said]'); const b = await body();
    made.invoice = !said;
    return { ok: !said, saw: '(CRM via ' + how + ') ' + (said ? 'form said: ' + said : 'saved') + ' · ' + b.slice(0, 160) };
  });
  await view('C17', 'Payables', 'payables', 'Payables', /Payable|owe|supplier|bill|No one/i);
  await screen('C18', 'CRM: add a new supplier; Accounts › Payables press New bill', async () => {
    await openApp('crm.html', /CRM|Customers|Parties/i);
    await page.waitForSelector('[data-testid=crm-add]', { timeout: 25000 });
    try {
      await page.getByTestId('crm-add').click({ timeout: 10000 }); await typeName(T.sup); await snap('c18-add-open');
      const local = page.getByTestId('crm-add-local'); if (await local.count()) await local.click({ timeout: 8000 }).catch(() => {});
      const role = page.getByTestId('crm-add-role-supplier'); if (await role.isVisible().catch(() => false)) await role.click({ timeout: 8000 });
      const goBtn = page.getByTestId('crm-add-local-go'); if (await goBtn.isVisible().catch(() => false)) await goBtn.click({ timeout: 8000 }); await quiet(); await snap('c18-added');
    } catch (e) { findings.push('SCRIPT C18: the CRM supplier add did not take by clicks (' + String(e.message).split('\n')[0].slice(0, 100) + '); the api fallback makes the supplier'); await snap('c18-add-failed'); await page.keyboard.press('Escape').catch(() => {}); }
    await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }); await go('payables', 'Payables');
    await page.getByTestId('en-door-supplier_bill').click(); await page.waitForSelector('[data-testid=doc-amount]', { timeout: 15000 });
    const party = page.locator('#bd_party'); const tag = await party.evaluate((e) => e.tagName).catch(() => '');
    if (tag === 'SELECT') { const opts = await party.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()])); const hit = opts.find((o) => o[1].indexOf(T.sup) >= 0); findings.push('C18 supplier chosen BY NAME ' + T.sup + ': ' + (hit ? 'found option "' + hit[1] + '"' : 'NOT in the list (' + opts.map((o) => o[1]).join(' / ').slice(0, 160) + ')')); if (hit) await party.selectOption(hit[0]).catch(() => {}); } else { await party.click().catch(() => {}); await page.locator('[role=option]:visible').filter({ hasText: /Example Supplies/ }).first().click().catch(() => {}); }
    await pickDocTax('C18'); await snap('c18-bill-form'); await page.getByTestId('doc-amount').fill(m2(T.bill)); await page.waitForTimeout(400);
    await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await quiet();
    let said = await txt('[data-testid=doc-said]'); let b = await body();
    const IDRE = new RegExp(T.idWord + '|tax number|supplier number', 'i'); /* 17 Dec: NZ now says "The supplier's tax number is needed to claim GST" (no IRD word) */
    if (IDRE.test(said || '')) {
      findings.push('APP (supplier ABN): the bill says "' + String(said).slice(0, 110) + '" although the supplier was just made in CRM; leaders ask it once on the supplier');
      const inputs = await page.evaluate(() => [...document.querySelectorAll('input:not([type=hidden]),textarea')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || '') + '|' + e.id + '|' + (e.getAttribute('placeholder') || '') + '|' + (e.getAttribute('aria-label') || '')).slice(0, 14));
      findings.push('BILL FORM inputs (testid|id|placeholder|aria): ' + inputs.join(' ; '));
      const abn = page.locator('input[data-testid*="abn" i], input[id*="abn" i], input[data-testid*="tax" i], input[id*="tax" i], input[data-testid*="number" i], input[id*="number" i], input[placeholder*="ABN" i], input[aria-label*="number" i], input[aria-label*="ABN" i]').first();
      { const more = page.locator('summary:visible, button:visible').filter({ hasText: /^\s*More\b/ }).first(); const boxOpen = await abn.isVisible().catch(() => false); findings.push('C18: after the refusal the supplier number box is ' + (boxOpen ? 'ALREADY VISIBLE (More opened by the page, web #1126); not pressing More again' : 'hidden; pressing More')); if (!boxOpen && await more.count()) { await more.click().catch(() => {}); await page.waitForTimeout(800); findings.push('NOTE (APP clarity): the bill form refuses with "Type it in the supplier number box above" but that box is folded behind "More" (one extra click, not named in the message)'); } }
      for (const num of T.supNums) {
        if (!(await abn.count())) { findings.push('SCRIPT C18: no ABN box found'); break; }
        let fillErr = ''; await abn.fill(num, { timeout: 8000 }).catch((e) => { fillErr = String(e.message).split('\n')[0].slice(0, 120); }); await page.keyboard.press('Tab').catch(() => {}); await page.waitForTimeout(500); { const val = await abn.inputValue().catch(() => 'n/a'); findings.push('C18 box (id ' + (await abn.getAttribute('id').catch(() => '?')) + ') value right before Save bill: "' + val + '"' + (fillErr ? ' · FILL FAILED (SCRIPT): ' + fillErr : '')); await snap('c18-abn-box-before-save'); }
        await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await quiet(); said = await txt('[data-testid=doc-said]'); b = await body();
        findings.push('C18 ABN ' + num + ' typed in the supplier number box; the form then says: ' + (said || 'nothing (saved)')); await snap('c18-abn-' + num.replace(/\s/g, ''));
        if (!IDRE.test(said || '')) break;
      }
    }
    if (!said) { ST.W_.bad = ST.W_.bad.filter((x) => !(x.includes('400 POST') && x.includes('books/events'))); ST.W_.cons = ST.W_.cons.filter((c) => !/status of 400/.test(c)); }
    made.bill = !said;
    return { ok: !said, saw: (said ? 'form said: ' + said : 'saved') + ' · ' + b.slice(0, 160) };
  });
  const apiMake = async (kind) => {
    await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 25000 }).catch(() => {}); await settle();
    let classes = [];
    if (kind === 'supplier_bill') { try { await go('payables', 'Payables'); await page.getByTestId('en-door-supplier_bill').click({ timeout: 8000 }); await page.waitForSelector('#bd_account', { timeout: 10000 }); classes = await page.evaluate(() => Array.from(document.querySelectorAll('#bd_account option')).map((o) => o.value).filter(Boolean)); await page.keyboard.press('Escape').catch(() => {}); } catch (e) { findings.push('SCRIPT: could not read the bill form account options: ' + String(e.message).split('\n')[0].slice(0, 80)); } }
    return page.evaluate(async ({ kind, classes, T }) => {
      const sale = kind === 'sale_invoice', name = sale ? T.cust : T.sup, out = {};
      try {
        let id = ''; out.identity = ''; out.partyId = ''; out.entity = '';
        try { const added = await api(sale ? 'custAdd' : 'supAdd', { body: { name } }); const m = (added && (added.customer || added.supplier)) || added || {}; id = m.customer_list_id || m.supplier_list_id || m.id || m.party_id || ''; out.identity = m.customer_identity_id || ''; out.partyId = m.party_id || ''; out.entity = m.supplier_entity_id || ''; out.added = JSON.stringify(m).slice(0, 140); } catch (e) { out.addErr = String(e && e.message || e).slice(0, 120); }
        if (!id) { const found = await api('crmParties', { query: { q: name, limit: 4 } }); const rows = (found && (found.parties || found.items || found.rows)) || []; const p = rows[0] || {}; id = p.customer_list_id || p.supplier_list_id || p.id || p.party_id || ''; out.partyId = p.party_id || out.partyId; out.identity = p.customer_identity_id || out.identity; out.found = JSON.stringify(p).slice(0, 140); }
        const body = { event: kind, client_ref: 'cwapi-' + kind + '-' + Date.now(), date: now().toISOString().slice(0, 10), price_includes_tax: 'true', lines: [{ name: sale ? 'Services' : 'Supplies', qty: 1, unit_price: sale ? T.inv : T.bill, gst_rate: T.rate }] }; // clock-ok: the unique client_ref reads the real clock
        const ids = [...new Set([id, out.identity, out.partyId, out.entity].filter(Boolean))]; out.tried = [];
        for (const pid of ids) for (const cls of (sale ? [''] : classes.length ? classes.slice(0, 8) : [''])) {
          const b = JSON.parse(JSON.stringify(body)); b.client_ref = body.client_ref + '-' + out.tried.length; b[sale ? 'customer' : 'supplier'] = pid; if (!sale) { b.supplier_gstin = T.supGstin; if (cls) b.class = cls; }
          try { const r = await api('booksEventPost', { body: b }); out.ok = true; out.reply = JSON.stringify(r).slice(0, 160); out.used = String(pid).slice(0, 8) + '/' + (cls || '-'); return out; }
          catch (e) { out.tried.push(String(pid).slice(0, 8) + '/' + (cls || '-') + ': ' + String((e && (e.detail || e.message || e.code)) || JSON.stringify(e)).slice(0, 110)); }
        }
        out.err = 'every try refused';
      } catch (e) { out.err = String((e && (e.message || e.detail)) || e).slice(0, 220); }
      return out;
    }, { kind, classes, T });
  };
  await screen('C16b', 'Invoice ' + m2(T.inv) + ' made via api (script) because C16 could not be driven by clicks', async () => {
    if (made.invoice) { await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); return { ok: true, saw: 'not needed: C16 saved it by clicks' }; }
    const r = await apiMake('sale_invoice'); made.invoice = !!r.ok; findings.push('SCRIPT: invoice made via api (script): ' + JSON.stringify(r));
    return { ok: !!r.ok, saw: 'made via api (script) ' + JSON.stringify(r).slice(0, 220) };
  });
  await screen('C18b', 'Bill ' + m2(T.bill) + ' made via api (script) because C18 could not be driven by clicks', async () => {
    if (made.bill) { await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); return { ok: true, saw: 'not needed: C18 saved it by clicks' }; }
    const r = await apiMake('supplier_bill'); made.bill = !!r.ok; findings.push('SCRIPT: bill made via api (script): ' + JSON.stringify(r));
    return { ok: !!r.ok, saw: 'made via api (script) ' + JSON.stringify(r).slice(0, 220) };
  });
  await screen('C19', 'CRM customer page (' + T.cust + ')', async () => {
    await openApp('crm.html', /CRM|Customers|Parties/i); await page.waitForSelector('[data-testid=crm-add]', { timeout: 25000 });
    await page.getByText(/Example Customer/).first().waitFor({ timeout: 20000 }).catch(() => {});
    const row = page.locator('a:visible, [data-testid^=crm-row]:visible, tr:visible, li:visible').filter({ hasText: /Example Customer/ }).first();
    if (await row.count()) await row.click({ timeout: 8000 }).catch(() => {}); await quiet(); await settle(); await snap('c19-customer'); const b = await body();
    return { ok: /Example Customer/.test(b) && b.length > 40, saw: b.slice(0, 200) };
  });
  await screen('C20', 'Finance: cash and dues', async () => {
    /* PROBE: is there ANY route a user can click to reach finance.html? every place is listed; a hit is an element whose link or words say Finance */
    const hit = (rows) => rows.filter((r) => /finance\.html/.test(r.h) || /^\s*(Finance|Cash and dues|Collections)\b/i.test(r.t));
    const routes = [];
    await page.goto(BASE + '/'); await quiet(); await settle(); await snap('c20-home');
    routes.push(['Home page', hit(await reachDump('home'))]);
    for (const g of ['Money', 'Customers', 'Sell']) { const hd = page.locator('[data-testid=ix2-row-' + ({ Money: 'money', Customers: 'customers', Sell: 'sell' })[g] + ']').first(); if (await hd.count()) { await hd.click().catch(() => {}); await quiet(); await snap('c20-row-' + g); routes.push(['Home row ' + g, hit(await reachDump('home-row-' + g))]); const all = page.getByText(new RegExp('^\\s*All of ' + g)).first(); if (await all.count() && await all.isVisible().catch(() => false)) { await all.click().catch(() => {}); await quiet(); await snap('c20-sheet-' + g); routes.push(['Home sheet All of ' + g, hit(await reachDump('home-sheet-' + g))]); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(500); } } }
    const sw = page.locator('header button:visible, [class*=top] button:visible, [class*=bar] button:visible').first();
    for (const tid of ['shell-menu', 'shell-apps', 'cb-main-menu', 'shell-switcher']) { const b = page.locator('[data-testid=' + tid + ']').first(); if (await b.count()) { await b.click().catch(() => {}); await page.waitForTimeout(1000); await snap('c20-' + tid); routes.push(['Top bar ' + tid, hit(await reachDump('topbar-' + tid))]); await page.keyboard.press('Escape').catch(() => {}); } }
    if (await sw.count()) { await sw.click().catch(() => {}); await page.waitForTimeout(1000); await snap('c20-topbar-first'); routes.push(['Top bar first button', hit(await reachDump('topbar-first'))]); await page.keyboard.press('Escape').catch(() => {}); }
    await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); await settle(); await snap('c20-accounts'); routes.push(['Accounts screen', hit(await reachDump('accounts'))]);
    await page.goto(BASE + '/crm.html'); await quiet(); await settle(); await snap('c20-crm'); routes.push(['CRM screen', hit(await reachDump('crm'))]);
    const found = routes.filter(([, h]) => h.length);
    findings.push(found.length ? 'FINANCE REACH: yes by clicking, via ' + found.map(([n, h]) => n + ' -> ' + h.map((r) => r.t + (r.h ? ' [' + r.h + ']' : '')).join(', ')).join(' | ') : 'APP P1 FINANCE NOT REACHABLE BY CLICKING: none of [' + routes.map(([n]) => n).join(', ') + '] holds a Finance link or word (finance.html); see the REACH lines and shots walk-circle-fresh-diag-*-c20-*.png');
    await page.goto(BASE + '/'); await quiet(); await settle();
    await openApp('finance.html', /Finance|Cash/i); await quiet();
    const c = page.locator('a:visible, button:visible, [role=tab]:visible').filter({ hasText: /^\s*Cash/i }).first(); if (await c.count()) { await c.click(); await quiet(); }
    await settle(); const b = await body();
    return { ok: b.length > 40 && /cash|due|owed|collect/i.test(b), saw: b.slice(0, 200) };
  });


  /* ══ VALUES PASS (Athi 10 Dec: "check all the values across all the system"): the figures are computed by hand from this walk's own inputs BEFORE any screen is read;
     each screen that must show a figure is then read and the cell says ✓ (the hand figure is on the screen) or ✗ (it is not). The compare helper's money reader (toolset/pathcheck/compare.cjs norm) is reused;
     a screen that does not have to show a figure is "·" (never a mismatch). A cell the walk could not reach says "n/r" (SCRIPT), never ✗. ══ */
  const CM = (() => { try { return require('C:/dev/toolset/pathcheck/compare.cjs'); } catch (_) { return null; } })();
  const moneyOf = (t) => [...new Set((String(t).match(/-?\(?\s?(?:A?\$)?\s?\d[\d,]*\.\d\d\)?/g) || []).map((m) => (CM ? CM.norm(m.replace(/[()\-]/g, ''), true) : m.replace(/[^\d.]/g, ''))))];
  const FEE_TAX_BOOKED = FEE_NORATE ? 0 : taxOf(T.fee), FEE_TAX = taxOf(T.fee), INV_TAX = taxOf(T.inv), BILL_TAX = taxOf(T.bill), IN_TAX = FEE_TAX + BILL_TAX;
  const HAND = [   /* id, what, hand value, computed here from the table (the statement lines are in statementFile(); the invoice and the bill are typed in C16 / C18); the same figures are written in the walk doc BEFORE the run */
    { id: 'F1', what: 'statement closing balance', v: (5000 + 1100 - 1650 - T.fee + 12.5 + T.inv).toFixed(2), on: made.statement ? ['Bank'] : [] },
    { id: 'F2', what: 'statement opening balance', v: (5000).toFixed(2), on: made.statement ? ['Bank'] : [] },
    { id: 'F3', what: 'bank fee entry total (Dr fees ' + m2(T.fee - FEE_TAX) + ' + Dr ' + T.taxWord + ' paid ' + m2(FEE_TAX) + ' = Cr bank ' + m2(T.fee) + ')', v: m2(T.fee), on: made.fee ? ['Day book'] : [] },
    { id: 'F3b', what: T.taxAccWord + ' at the end: fee ' + m2(T.fee) + ' x ' + T.rate + '/' + (100 + T.rate) + ' = ' + m2(FEE_TAX) + ' plus the bill ' + m2(T.bill) + ' x ' + T.rate + '/' + (100 + T.rate) + ' = ' + m2(BILL_TAX) + (T.halves ? ', in two equal halves (CGST = SGST)' : ''), v: m2(T.halves ? (FEE_TAX_BOOKED + BILL_TAX) / 2 : FEE_TAX_BOOKED + BILL_TAX), on: made.fee && made.bill ? ['Trial balance'] : [] },
    { id: 'F9', what: 'bank account 1500 after the fee (5,000.00 - ' + m2(T.fee) + ')', v: (5000 - T.fee).toFixed(2), on: made.fee && made.opening ? ['Trial balance'] : [] },
    { id: 'F4', what: 'invoice to Example Customer (tax incl.)', v: m2(T.inv), on: made.invoice ? ['Receivables', 'Day book', 'Ledger 1300', 'Trial balance', 'Balance sheet', 'How we are doing', 'CRM customer', 'Finance cash'] : [] },
    { id: 'F5', what: 'bill from Example Supplies (tax incl.)', v: m2(T.bill), on: made.bill ? ['Payables', 'Day book', 'Ledger 2100', 'Trial balance', 'Balance sheet', 'How we are doing', 'CRM supplier'] : [] },
    { id: 'F8', what: 'cash position after the invoice and the bill (' + m2(T.inv) + ' - ' + m2(T.bill) + ')', v: (T.inv - T.bill + (made.opening ? 5000 : 0) - (made.fee ? T.fee : 0)).toFixed(2), on: made.invoice && made.bill ? ['Finance cash'] : [] },
    { id: 'F6', what: T.taxWord + ' in the invoice (' + m2(T.inv) + ' x ' + T.rate + '/' + (100 + T.rate) + ')', v: m2(INV_TAX), on: [] },
    { id: 'F7', what: T.taxWord + ' in the bill (' + m2(T.bill) + ' x ' + T.rate + '/' + (100 + T.rate) + ')', v: m2(BILL_TAX), on: [] }
  ];
  if (T.halves) HAND.push({ id: 'F6h', what: 'IN equal-halves rule (ATHI-DECISIONS 2 Oct): invoice ' + T.taxWord + ' ' + m2(INV_TAX) + ' = Output CGST 2200 ' + m2(INV_TAX / 2) + ' + Output SGST 2201 ' + m2(INV_TAX / 2), v: m2(INV_TAX / 2), on: made.invoice ? ['Trial balance'] : [] });
  const SCREENS = ['Bank', 'Day book', 'Ledger 1300', 'Ledger 2100', 'Trial balance', 'Profit and loss', 'Balance sheet', T.retMenu, 'How we are doing', 'To do', 'Home', 'Receivables', 'Payables', 'CRM customer', 'CRM supplier', 'Finance cash'];
  const SEEN = {};   /* screen -> { amounts: [...], text } | { err } */
  const readHere = async () => { const t = await body(); return { amounts: moneyOf(t), text: t.slice(0, 200) }; };
  const toAcc = async () => { if (!/accounts\.html/.test(page.url())) await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }).catch(() => {}); };
  const viaMenu = async (name, id, label) => { try { await toAcc(); await go(id, label); if (id === 'daybook') await pickDaybookView(); if (name === 'Bank') { await quiet(); const home = await readHere(); const st = page.locator('button:visible, a:visible, [role=button]:visible, div:visible').filter({ hasText: /Business bank account|December 2026|Dec 2026/ }).first(); if (await st.count()) { await st.click({ timeout: 5000 }).catch(() => {}); await page.waitForSelector('[data-testid=bank-list],[data-testid=bank-res]', { timeout: 15000 }).catch(() => {}); await settle(); } const sheet = await readHere(); SEEN[name] = { amounts: [...new Set(home.amounts.concat(sheet.amounts).concat(PRE.bankText ? moneyOf(PRE.bankText) : []))], text: sheet.text }; } else { if (id === 'overview') { /* cc-reports 17 Dec: wait for the figures to paint (an amount, or a stated empty), no fixed sleep; keep the shot and any console error */ const painted = await page.waitForFunction(() => { const t = (document.getElementById('content') || document.body).innerText; return /\d[\d,]*\.\d\d/.test(t) || /nothing yet|no sales|no bills|no invoices|nobody/i.test(t); }, null, { timeout: 20000 }).then(() => true).catch(() => false); await snap('values-overview'); findings.push('C21 How we are doing (' + CC + '): figures painted ' + painted + ' · amounts on screen ' + JSON.stringify(moneyOf(await body())) + ' · console errors this step ' + JSON.stringify(ST.W_.cons.slice(0, 4))); } SEEN[name] = await readHere(); } } catch (e) { SEEN[name] = { err: String(e.message).split('\n')[0].slice(0, 90) }; } };
  await screen('C21', 'VALUES: hand figures first, then every screen that shows them is read and compared', async () => {
    await viaMenu('Bank', 'bank', 'Bank'); await viaMenu('Day book', 'daybook', 'Day book');
    for (const [nm, code] of [['Ledger 1300', '1300'], ['Ledger 2100', '2100']]) { try { await toAcc(); await menu('ledgers', 'Ledgers'); const row = page.getByText(new RegExp('^\\s*' + code + '\\b')).first(); await row.click({ timeout: 8000 }); await quiet(); await settle(); SEEN[nm] = await readHere(); } catch (e) { SEEN[nm] = { err: String(e.message).split('\n')[0].slice(0, 90) }; } }
    await viaMenu('Trial balance', 'tb', 'Trial balance'); await snap('values-trial-balance'); await viaMenu('Profit and loss', 'pl', 'Profit and loss'); await viaMenu('Balance sheet', 'bs', 'Balance sheet');
    await viaMenu(T.retMenu, 'gstclose', 'Tax close & pay'); await snap('values-return'); findings.push('RETURN screen text (' + T.retWord + '): ' + ((SEEN[T.retMenu] && SEEN[T.retMenu].text) || '').slice(0, 200)); await viaMenu('How we are doing', 'overview', 'How we are doing'); await viaMenu('To do', 'todo', 'To do');
    await viaMenu('Receivables', 'receivables', 'Receivables'); await viaMenu('Payables', 'payables', 'Payables');
    try { const home = page.locator('button:visible, a:visible').filter({ hasText: /^\s*⌂?\s*Home\s*$/ }).first(); await home.click({ timeout: 8000 }); await quiet(); await settle(); SEEN.Home = await readHere(); } catch (e) { SEEN.Home = { err: String(e.message).split('\n')[0].slice(0, 90) }; }
    for (const [nm, who] of [['CRM customer', 'Example Customer'], ['CRM supplier', 'Example Supplies']]) { try { await page.goto(BASE + '/crm.html'); await page.waitForSelector('[data-testid=crm-add]', { timeout: 20000 }); const row = page.locator('a:visible, [data-testid^=crm-row]:visible, tr:visible, li:visible').filter({ hasText: who }).first(); await row.click({ timeout: 8000 }); await quiet(); await settle(); SEEN[nm] = await readHere(); await snap('values-' + nm.replace(/s+/g, '-')); } catch (e) { SEEN[nm] = { err: String(e.message).split('\n')[0].slice(0, 90) }; } }
    try { await openApp('finance.html', /Finance|Cash/i); const c = page.locator('a:visible, button:visible, [role=tab]:visible').filter({ hasText: /^\s*Cash/i }).first(); if (await c.count()) { await c.click(); await quiet(); } await settle(); await page.waitForFunction(() => /\d[\d,]*\.\d\d/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {}); await snap('finance-cash'); { const t = await page.evaluate(() => document.body.innerText.replace(/[ 	]+/g, ' ').trim()).catch(() => ''); SEEN['Finance cash'] = { amounts: moneyOf(t), text: t.slice(0, 200) }; } } catch (e) { SEEN['Finance cash'] = { err: String(e.message).split('\n')[0].slice(0, 90) }; }
    let cells = 0, bad = 0, nr = 0; const lines = [];
    for (const sc of SCREENS) if (!SEEN[sc] || SEEN[sc].err) findings.push('VALUES screen not read: ' + sc + ' · ' + ((SEEN[sc] && SEEN[sc].err) || 'never visited'));
    const NEEDS = { F1: 'statement', F2: 'statement', F3: 'fee', F3b: 'fee', F9: 'fee', F4: 'invoice', F5: 'bill', F6: 'invoice', F7: 'bill', F8: 'bill' }, STEP = { statement: 'C06 (statement read)', fee: 'C07 (fee line)', invoice: 'C16 (invoice)', bill: 'C18 (bill)' };
    for (const h of HAND) if (NEEDS[h.id] && !made[NEEDS[h.id]]) { nr++; findings.push('VALUES ' + h.id + ' (' + h.what + ' = ' + h.v + ') not reached (script): ' + STEP[NEEDS[h.id]] + ' did not run or did not finish in this run'); }
    const cell = (h, sc) => { const r = SEEN[sc]; if (!h.on.includes(sc)) return { t: (r && r.amounts && r.amounts.includes(h.v)) ? h.v + ' (shown, not required)' : '·', k: '' }; cells++; if (!r || r.err) { nr++; return { t: 'n/r: ' + ((r && r.err) || 'not read'), k: 'nr' }; } if (r.amounts.includes(h.v)) return { t: h.v + ' ✓', k: 'ok' }; bad++; return { t: 'not shown ✗ (screen has ' + r.amounts.slice(0, 4).join(', ') + ')', k: 'bad' }; };
    const grid = HAND.map((h) => ({ h, row: SCREENS.map((sc) => cell(h, sc)) }));
    /* SCREEN LOG (19 Dec, MNT-43): each screen where a hand figure was FOUND names that read; credited only if this step passes (one bad or unread cell fails the step, so no screen is credited from a red matrix) */
    const SCR_CODE = { Bank: 'BKS014', 'Day book': 'BKS002', 'Ledger 1300': 'BKS003', 'Ledger 2100': 'BKS003', 'Trial balance': 'BKS004', 'Profit and loss': 'BKS005', 'Balance sheet': 'BKS006', 'How we are doing': 'BKS026', 'To do': 'BKS001', Receivables: 'BKS008', Payables: 'BKS009' }; SCR_CODE[T.retMenu] = 'BKS019';
    SCREENS.forEach((sc, i) => { const hit = grid.filter((g) => g.row[i].k === 'ok'); if (SCR_CODE[sc] && hit.length) w.screen(SCR_CODE[sc], sc + ': hand figure ' + hit.map((g) => g.h.id + ' ' + g.h.v).join(', ') + ' is on the screen'); });
    for (const g of grid) for (let i = 0; i < SCREENS.length; i++) if (g.row[i].k === 'bad') findings.push('VALUES ' + g.h.id + ' (' + g.h.what + ' = ' + g.h.v + ') not on ' + SCREENS[i] + ' — APP unless the screenshot shows the screen was not the one named (then SCRIPT); screen amounts: ' + (SEEN[SCREENS[i]].amounts || []).slice(0, 6).join(', '));
    ST.matrixHTML = '<h2 style="padding:8px 24px;margin:0">Values: hand figures x screens (✓ equal · ✗ not shown · n/r not reached by the script · · not required)</h2><div style="overflow:auto;padding:0 24px 24px"><table style="font-size:13px"><tr><td></td>' + SCREENS.map((x) => '<td><b>' + x + '</b></td>').join('') + '</tr>' + grid.map((g) => '<tr><td><b>' + g.h.id + '</b> ' + g.h.what + ' = ' + g.h.v + '</td>' + g.row.map((c) => '<td style="color:' + (c.k === 'ok' ? '#157347' : c.k === 'bad' ? '#b02a37' : c.k === 'nr' ? '#7a6a00' : '#888') + '">' + String(c.t).replace(/</g, '&lt;') + '</td>').join('') + '</tr>').join('') + '</table></div>';
    for (const g of grid) SCREENS.forEach((sc, i) => { if (ST.REC && g.row[i].k) ST.REC.value(g.h.id, g.h.what, g.h.v, sc, SEEN[sc] && SEEN[sc].amounts, g.row[i].k); });
    for (const g of grid) lines.push(g.h.id + ' ' + g.h.v + ': ' + SCREENS.map((sc, i) => sc + '=' + (g.row[i].k === 'ok' ? 'ok' : g.row[i].k === 'bad' ? 'BAD' : g.row[i].k === 'nr' ? 'n/r' : '·')).join(' '));
    fs.writeFileSync(path.join(SHOTS, 'walk-circle-fresh-values.txt'), lines.join('\n') + '\nfigures ' + HAND.length + ' · cells required ' + cells + ' · mismatches ' + bad + ' · not reached ' + nr + '\n');
    console.log('VALUES figures ' + HAND.length + ' · cells ' + cells + ' · mismatches ' + bad + ' · not reached ' + nr + '\n' + lines.join('\n'));
    return { ok: bad === 0 && nr === 0, saw: 'figures ' + HAND.length + ' · cells checked ' + cells + ' · mismatches ' + bad + ' · not reached (script) ' + nr + ' · matrix on the results page, rows in e2e/shots/walk-circle-fresh-values.txt' };
  });
  await screen('C22', 'Settings › Your identity: the copy icon sits on the value row (web #1124), no separate Copy row; shots at 1366 and 390', async () => {
    const out = [];
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await quiet();
    let how = 'Home > Setup';
    const setup = page.locator('[data-testid=ix2-foot-setup]').first();
    if (await setup.count()) { await setup.click().catch(() => {}); await quiet(); } else how = 'no Setup link on Home';
    let idLink = page.getByText(/^\s*Your identity\s*$/).first();
    if (!(await idLink.count())) { findings.push('NAV: Your identity not on Home › Setup; looking in the Settings menu (web #1129, SET-96)'); await page.goto(BASE + '/settings.html', { waitUntil: 'domcontentloaded' }); await quiet(); idLink = page.locator('a:visible, button:visible, [role=link]:visible, [role=menuitem]:visible').filter({ hasText: /^\s*Your identity\s*$/ }).first(); if (await idLink.count()) how = 'Settings menu'; }
    if (await idLink.count()) { await idLink.click().catch(() => {}); await quiet(); how += ' > Your identity'; }
    else if (await page.locator('a:visible, button:visible, [role=link]:visible').filter({ hasText: /^\s*Your business\s*$/ }).first().count()) { await page.locator('a:visible, button:visible, [role=link]:visible').filter({ hasText: /^\s*Your business\s*$/ }).first().click().catch(() => {}); await quiet(); how += ' > Your business (no menu entry named Your identity: SET-96)'; findings.push('NAV (SET-96): no "Your identity" entry in the Settings menu; reached through Your business'); const hv = await page.evaluate(() => { const h = Array.from(document.querySelectorAll('h1,h2,h3')).find((e) => /Your identity/.test(e.innerText || '')); if (!h) return 'heading not found'; const r = h.getBoundingClientRect(); return 'heading at y=' + Math.round(r.y) + ' of ' + innerHeight + (r.y > innerHeight - 40 ? ' (below the fold)' : ' (visible)'); }); findings.push('NAV (SET-96): Your identity ' + hv); }
    else { how += ' (Your identity not found by clicking: opened /settings.html#/shop)'; findings.push('NAV: Settings › Your identity not found by clicking from Home › Setup'); await page.goto(BASE + '/settings.html#/shop'); await quiet(); const i2 = page.getByText(/Your identity/).first(); if (await i2.count()) await i2.click().catch(() => {}); await quiet(); }
    await settle();
    const check = async (w) => {
      await page.setViewportSize({ width: w, height: w === 390 ? 844 : 800 }); await page.waitForTimeout(1200);
      await page.evaluate(() => { const p = document.getElementById('walkpanel'); if (p) p.style.display = 'none'; document.documentElement.style.width = '100%'; }); await page.waitForTimeout(500);
      const shot = path.join(SHOTS, 'walk-circle-fresh-identity-' + w + '.png'); await page.screenshot({ path: shot });
      const r = await page.evaluate(() => {
        const vis = (e) => e.offsetParent !== null || e.getClientRects().length;
        const nodes = Array.from(document.querySelectorAll('button,[role=button],a,[data-copy],[data-testid*=copy i],[aria-label*=copy i],[title*=copy i]')).filter(vis);
        const copies = nodes.filter((e) => /copy/i.test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.getAttribute('data-testid') || '')));
        const info = copies.map((e) => { const row = e.closest('tr,li,.row,[class*=row],div') || e.parentElement; return { label: ((e.getAttribute('aria-label') || e.getAttribute('title') || e.innerText || '') + '').trim().slice(0, 20), textOnly: /^copy$/i.test((e.innerText || '').trim()), rowText: ((row && row.innerText) || '').replace(/\s+/g, ' ').trim().slice(0, 80), sameRowAsValue: !!(e.parentElement && (e.parentElement.classList.contains('cbcopy-field') || e.parentElement.querySelector('input,textarea,select,output,[contenteditable]'))) }; });
        return { n: copies.length, info, all: document.querySelectorAll('.cbcopy').length, empty: document.querySelectorAll('.cbcopy[data-empty]').length, onIdentity: /Your identity/.test(document.body.innerText) }; /* 17 Dec r4: CBCopy hides an icon whose value box is empty (.cbcopy[data-empty]) and the page must be Your identity: report both so a stale selector is told from a page not reached */
      });
      const sep = r.info.filter((i) => i.textOnly && !i.sameRowAsValue);
      out.push(w + ': ' + r.n + ' copy control(s) [.cbcopy in DOM ' + r.all + ', hidden empty ' + r.empty + ', identity text on page ' + r.onIdentity + ']' + (r.n ? ' · ' + r.info.map((i) => '[' + i.label + (i.textOnly ? ' TEXT' : ' icon') + ' on row "' + i.rowText + '"]').join(' ') : '') + (sep.length ? ' · SEPARATE Copy row(s): ' + sep.length : '') + ' · shot ' + shot);
      return r.n > 0 && sep.length === 0 && r.info.every((i) => i.sameRowAsValue);
    };
    { const typed = await page.evaluate(() => { const i = [...document.querySelectorAll('#vaulthost input')].find((e) => e.offsetParent && (!e.type || e.type === 'text') && !e.value); if (!i) return 'no empty text box'; i.value = 'Example 000'; i.dispatchEvent(new Event('input', { bubbles: true })); return 'typed a made-up value in an empty box (not saved): CBCopy shows an icon only beside a value'; }); findings.push('C22 r4: ' + typed); await page.waitForTimeout(300); } /* r4: R3-4 was the script: every box was empty, so every .cbcopy carried data-empty */
    const ok1 = await check(1366), ok2 = await check(390);
    await page.setViewportSize({ width: 1366, height: 800 }).catch(() => {}); await page.evaluate(() => { const p = document.getElementById('walkpanel'); if (p) p.style.display = ''; }).catch(() => {});
    findings.push('C22 identity: ' + out.join(' || '));
    return { ok: ok1 && ok2, saw: how + ' · ' + out.join(' || ') };
  });
  /* ══ CIRCLE PROVE ROWS (laneCircleProve1211, 11 Dec: six rows a PR claimed to fix; each is now a permanent row, a verdict line PROVEN / STILL BROKEN in the findings) ══ */
  const strip = () => page.evaluate(() => { for (const id of ['walkpanel', '__walkdock']) { const e = document.getElementById(id); if (e) e.remove(); } document.documentElement.style.width = '100%'; if (document.body) { document.body.style.width = ''; document.body.style.marginRight = ''; } }).catch(() => {});
  const undock = async (w, h) => { ST.NODOCK = true; await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1000); await strip(); await page.waitForTimeout(600); };
  const redock = async () => { ST.NODOCK = false; await page.setViewportSize({ width: 1340, height: 800 }).catch(() => {}); await dock(); };
  const goHome = async () => { await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 }); await quiet(); if (ST.NODOCK) await strip(); await settle(); };

  /* ACC-513: books on and the bank step done, the Home Start here card must tick every step (or go) from the same facts */
  await screen('C23', 'Home: the Start here card after books on + a bank statement (ACC-513)', async () => {
    await goHome(); await quiet();
    const r = await page.evaluate(() => { const steps = [...document.querySelectorAll('[data-testid^="ix2-step-"]')].filter((e) => e.offsetParent); return { n: steps.length, undone: steps.filter((e) => !e.getAttribute('data-done')).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()), done: steps.filter((e) => e.getAttribute('data-done')).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()), next: ((document.querySelector('[data-testid=ix2-next]') || {}).innerText || '').trim(), card: ((document.querySelector('.df-t') || {}).parentElement || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 200) }; });
    await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc513-home.png') }).catch(() => {});
    const gone = r.n === 0, ok = gone || r.undone.length === 0;
    findings.push((ok ? 'PROVEN ' : 'STILL BROKEN ') + 'ACC-513: Home Start here card ' + (gone ? 'is gone (every step done)' : 'shows ' + r.n + ' step(s), done [' + r.done.join(' | ') + '], NOT done [' + r.undone.join(' | ') + '], next [' + r.next + ']') + ' · card text: ' + r.card);
    return { ok, saw: gone ? 'card gone' : 'done [' + r.done.join(' | ') + '] not done [' + r.undone.join(' | ') + '] next [' + r.next + ']' };
  });

  /* ACC-516: every open Home group card: its last link ("All of X") must sit inside the card and be the topmost thing at its centre; at 1366, 390 and the docked walk layout */
  const measureGroups = async (label) => {
    const heads = await page.locator('.ix-item:not([hidden]) .ix-row').count(), out = [];
    for (let i = 0; i < heads; i++) {
      const row = page.locator('.ix-item:not([hidden]) .ix-row').nth(i); const name = ((await row.innerText().catch(() => '')) + '').replace(/\s+/g, ' ').trim().slice(0, 24);
      await row.scrollIntoViewIfNeeded().catch(() => {}); await row.click().catch(() => {}); await quiet(); if (ST.NODOCK) await strip();
      const m = await page.evaluate((idx) => {
        const item = document.querySelectorAll('.ix-item:not([hidden])')[idx], dlg = document.querySelector('dialog[open]'); let panel = (item && item.querySelector('.ix-panel:not([hidden])')) || dlg; if (!panel) return { none: true, why: 'no open panel or sheet for this row' };
        const all = [...panel.querySelectorAll('a,button,span,div')].filter((e) => /^\s*All of /.test((e.innerText || '').trim()) && e.getClientRects().length).sort((a, b) => (a.innerText || '').length - (b.innerText || '').length)[0];
        if (!all) return { panel: panel.getBoundingClientRect().height | 0, noAll: true, text: (panel.innerText || '').replace(/\s+/g, ' ').slice(0, 80) };
        all.scrollIntoView({ block: 'nearest' }); const r = all.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, top = document.elementFromPoint(cx, cy), clips = [];
        for (let p = all.parentElement; p && p !== document.documentElement; p = p.parentElement) { const cs = getComputedStyle(p), pr = p.getBoundingClientRect(); if ((cs.overflowY !== 'visible' || cs.overflowX !== 'visible') && (r.bottom > pr.bottom + 1 || r.top < pr.top - 1 || r.right > pr.right + 1 || p.scrollHeight > p.clientHeight + 1)) clips.push((p.className || p.tagName) + ' ov=' + cs.overflowY + ' box=' + Math.round(pr.top) + '-' + Math.round(pr.bottom) + ' scrollH=' + p.scrollHeight + ' clientH=' + p.clientHeight); }
        const pr = panel.getBoundingClientRect();
        return { text: (all.innerText || '').trim().slice(0, 30), link: Math.round(r.top) + '-' + Math.round(r.bottom), w: Math.round(r.width), panelBox: Math.round(pr.top) + '-' + Math.round(pr.bottom), vh: innerHeight, topmostIsLink: !!(top && (top === all || all.contains(top) || top.contains(all))), outsidePanel: r.bottom > pr.bottom + 1, clips };
      }, i);
      out.push({ name, m });
    }
    const bad = out.filter((o) => o.m && !o.m.none && !o.m.noAll && (o.m.outsidePanel || !o.m.topmostIsLink || (o.m.clips && o.m.clips.length)));
    findings.push('ACC-516 ' + label + ': ' + out.map((o) => o.name + ' -> ' + JSON.stringify(o.m)).join(' || '));
    return { out, bad };
  };
  await screen('C24', 'Home: the last link of each open group card is not clipped, at 1366, 390 and docked (ACC-516)', async () => {
    const res = [];
    await undock(1366, 800); await goHome(); res.push(['1366', await measureGroups('1366x800')]); await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc516-1366.png') }).catch(() => {});
    await undock(390, 844); await goHome(); res.push(['390', await measureGroups('390x844')]); await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc516-390.png') }).catch(() => {});
    await redock(); await goHome(); res.push(['docked', await measureGroups('docked 1340x800 (app 75%)')]); await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc516-docked.png') }).catch(() => {});
    const bad = res.filter(([, r]) => r.bad.length), ok = !bad.length && res.every(([, r]) => r.out.some((o) => o.m && o.m.text));
    findings.push((ok ? 'PROVEN ' : 'STILL BROKEN ') + 'ACC-516: ' + (bad.length ? 'clipped/covered "All of" link at ' + bad.map(([w, r]) => w + ' in ' + r.bad.map((o) => o.name).join(', ')).join('; ') : 'every open group shows its All-of link inside the card, topmost, at 1366, 390 and docked'));
    return { ok, saw: bad.length ? 'clipped at ' + bad.map(([w, r]) => w + ': ' + r.bad.map((o) => o.name + ' ' + JSON.stringify(o.m)).join('; ')).join(' | ') : 'no clipped All-of link at 1366 / 390 / docked' };
  });

  /* UX-251: the Day book search at 390 must not move the list. The search tool shows from 10 rows (books-grant-list.js SEARCH_FROM), so a fresh shop may have none: then the demo seat's seeded month is measured (read only) */
  await screen('C25', 'Day book at 390: opening the search does not move the list (UX-251)', async () => {
    const br = w.ctx.browser(); let how = 'this shop';
    const probe = async (pg, tag) => {
      await pg.goto(BASE + '/accounts.html', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('#content', { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(2500);
      const nav = pg.locator('[data-testid="acc-nav-daybook"]').first();
      if (!(await nav.isVisible().catch(() => false))) { const mb = pg.locator('button:visible').filter({ hasText: /^\s*(Menu|☰|≡)\s*$/ }).first(); if (await mb.count()) { await mb.click().catch(() => {}); await pg.waitForTimeout(800); } }
      if (!(await nav.isVisible().catch(() => false))) { for (const h of await pg.locator('button:visible, [role=button]:visible').filter({ hasText: /^\s*(BOOKS|OUTSTANDINGS|PERIOD END|SETUP)\s*$/i }).all()) { await h.click().catch(() => {}); await pg.waitForTimeout(400); if (await nav.isVisible().catch(() => false)) break; } }
      await nav.click({ timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(3000);
      const find = () => pg.evaluate(() => { const c = [...document.querySelectorAll('#content button, #content [role=button], #content [data-testid]')].filter((e) => e.offsetParent && (/search/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('data-testid') || '') + ' ' + (e.getAttribute('title') || '')) || /^\s*(🔍|⌕)\s*$/.test(e.innerText || ''))); return c.slice(0, 6).map((e) => ({ tag: e.tagName, tid: e.getAttribute('data-testid') || '', aria: e.getAttribute('aria-label') || '', cls: String(e.className || '').slice(0, 40) })); });
      const cands = await find(); findings.push('UX-251 ' + tag + ' search candidates: ' + JSON.stringify(cands));
      const first = () => pg.evaluate(() => { const rows = [...document.querySelectorAll('#content tbody tr, #content [role=row], #content .cbl-row, #content [data-testid*=row]')].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 10); return rows.length ? { top: Math.round(rows[0].getBoundingClientRect().top), n: rows.length, txt: (rows[0].innerText || '').replace(/\s+/g, ' ').slice(0, 40) } : null; });
      const before = await first(); await pg.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-ux251-' + tag + '-closed.png') }).catch(() => {});
      if (!cands.length) return { reach: false, before };
      const sel = cands[0].tid ? '[data-testid="' + cands[0].tid + '"]' : cands[0].aria ? '[aria-label="' + cands[0].aria + '"]' : '#content button';
      await pg.locator('#content ' + sel).first().click().catch(() => {}); await pg.waitForTimeout(1200);
      const after = await first(), inp = await pg.evaluate(() => { const i = [...document.querySelectorAll('#content input[type=search], #content input[type=text], #content input:not([type])')].find((e) => e.offsetParent); if (!i) return null; const cs = getComputedStyle(i), r = i.getBoundingClientRect(); return { bg: cs.backgroundColor, border: cs.border, radius: cs.borderRadius, h: Math.round(r.height), w: Math.round(r.width), ph: i.placeholder, focused: document.activeElement === i }; });
      await pg.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-ux251-' + tag + '-open.png') }).catch(() => {});
      return { reach: true, before, after, inp, jump: before && after ? after.top - before.top : null };
    };
    await undock(390, 844);
    let r = await probe(page, 'shop');
    if (!r.reach) {   /* too few rows here: the demo seat of the box (seeded month), signed in by the box's own tester code, in its own context at 390 */
      how = 'demo seat cbt-au-retail (this shop has ' + (r.before ? r.before.n : 0) + ' rows, search shows from 10)';
      try {
        const dev = 'cbprove-' + hhmm, post = async (p, b) => { const x = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': dev }, body: JSON.stringify(b) }); let j = {}; try { j = await x.json(); } catch (_) {} return j; };
        await post('/api/signin/ask', { email: 'cbt-au-retail@test.chitbridge', mode: 'login' }); const v = await post('/api/signin/verify', { email: 'cbt-au-retail@test.chitbridge', mode: 'login', otp: testerCode() });
        const sess = v.session || (v.token ? { token: v.token, role: v.role || 'entity', shop: 'open' } : null);
        if (!sess) throw new Error('demo seat sign-in gave no token');
        const c2 = await br.newContext({ viewport: { width: 390, height: 844 }, locale: T.loc, timezoneId: TZ }); await c2.addInitScript(([d, s2]) => { try { localStorage.setItem('cb_device_id', d); localStorage.setItem('cb_sess', JSON.stringify(s2)); } catch (_) {} }, [dev, sess]);
        const p2 = await c2.newPage(); r = await probe(p2, 'demo'); await c2.close();
      } catch (e) { how += ' · demo seat failed: ' + String(e.message).slice(0, 120); }
    }
    await redock();
    const jump = r.jump, ok = r.reach && jump !== null && Math.abs(jump) <= 1;
    findings.push((r.reach ? (ok ? 'PROVEN ' : 'STILL BROKEN ') : 'NOT REACHED ') + 'UX-251 (' + how + '): first entry top before ' + (r.before && r.before.top) + ' after opening search ' + (r.after && r.after.top) + ' (jump ' + jump + ' px) · open input ' + JSON.stringify(r.inp));
    return { ok, saw: how + ' · jump ' + jump + ' px · before ' + JSON.stringify(r.before) + ' after ' + JSON.stringify(r.after) + ' · input ' + JSON.stringify(r.inp) };
  });

};
