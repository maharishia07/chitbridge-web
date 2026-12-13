#!/usr/bin/env node
/**
 * e2e/walk-confirm-values.cjs - THE CONFIRM HANDS ITS FIELDS TO onOk (ACC-512 pattern, 2026-12-13): click proof of web #1142.
 * Black box: the real store page with a stand-in api. The buyer's name and e-mail are put in the confirm's boxes the way a browser AUTOFILL does
 * (the value is set, NO input or keydown event fires), then Place order is CLICKED. The order sent must carry that name and e-mail.
 * It must FAIL on develop (the old mirror-on-keystroke sent "Customer" and no e-mail) and pass here.
 *   NODE_PATH=<dir with playwright> node e2e/walk-confirm-values.cjs
 */
'use strict';
const W = require('./lib/walk.cjs');
const J = (o, status) => ({ status: status || 200, contentType: 'application/json', body: JSON.stringify(o) });
const STORE = { currency_code: 'INR', categories: ['Pulses'], products: [{ product_id: 'p2', name: 'Toor dal 1 kg', category: 'Pulses', price: 180 }] };

W.run('confirm-values', async (w) => {
  const { page, ctx } = w;
  const posts = [];
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) { /* no storage: the page shows its own sign-in */ } }, W.session('Fixture Owner'));
  await page.route('**/api/**', (r) => {
    const req = r.request(), u = req.url();
    if (req.method() === 'POST' && /network-store\/.*\/order/.test(u)) { posts.push(req.postDataJSON()); return r.fulfill(J({ ok: true, order_id: 'abcdef1234567890', item_count: 1, total: 180 })); }
    if (/network-store/.test(u)) return r.fulfill(J(STORE));
    return r.fulfill(J({}));
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(w.base + '/store.html?net=CBNET0001');
  await page.waitForSelector('.grid .card', { timeout: 15000 });
  await w.step('V1', 'Store: values set with no input event (autofill) reach the order when Place order is clicked', async () => {
    await page.locator('.card button').first().click();
    await page.waitForSelector('.cartbar.show button', { timeout: 5000 });
    await page.locator('.cartbar button').click();
    await page.waitForSelector('[data-testid="confirm"]', { timeout: 5000 });
    await page.evaluate(() => { document.getElementById('po_name').value = 'Autofill Asha'; document.getElementById('po_email').value = 'asha@example.com'; });
    await page.locator('[data-testid="confirm-ok"]').click();
    await page.waitForTimeout(600);
    const c = (posts[0] || {}).customer || {};
    return { ok: posts.length === 1 && c.name === 'Autofill Asha' && c.email === 'asha@example.com', saw: posts.length + ' order(s) · customer ' + JSON.stringify(c) };
  });
});
