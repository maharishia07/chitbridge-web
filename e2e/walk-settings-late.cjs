#!/usr/bin/env node
/**
 * e2e/walk-settings-late.cjs — SETTINGS: AN ANSWER THAT COMES AFTER THE TAB WAS LEFT is dropped.
 *
 * OWNS      Settings › Account with the sign-ins answered late, the person already on Print setup: no error on the page or in the console, nothing of Account painted into Print setup.
 * MIN walk
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · the PR's CI walk
 * OWNER     cb-qa
 * CARD      qa/ui-walk
 * Which api: a STAND-IN answering in the page with the contract's own examples (e2e/lib/contract.cjs).
 *   node e2e/walk-settings-late.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const J = C.json;
const LATE_MS = 2500;
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };

W.run('settings-late', async (w) => {
  const state = { late: 0 };
  const ctx = await w.browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route('**/api/**', async (r) => {
    const p = new URL(r.request().url()).pathname, m = r.request().method();
    const answer = example(m + ' ' + p);
    if (p === '/api/signin/sessions') {
      await new Promise((settled) => setTimeout(settled, LATE_MS));
      state.late++;
      return J(r, 200, answer || { sessions: [] });
    }
    if (answer) return J(r, 200, answer);
    return J(r, 404, { error: 'not found' });
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String((e && e.message) || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });

  await w.step('account-left', 'Account is opened, Print setup is chosen before the sign-ins answer: the late answer is dropped, no error, nothing of Account on Print setup', async () => {
    await page.goto(w.base + '/settings.html#/account');
    await page.waitForSelector('#sx_ses_bar', { state: 'attached', timeout: 30000 });
    await page.getByText('Print setup', { exact: true }).first().click();
    const left = state.late === 0; /* the tab is chosen: the sign-ins have not answered yet */
    await page.waitForSelector('#pr_paper', { state: 'attached', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(LATE_MS + 1500);
    const painted = await page.locator('#sx_ses_bar, #sx_dev_bar, [data-testid="sx-ses-count"]').count();
    await page.screenshot({ path: path.join(__dirname, 'shots', 'settings-late.png') }).catch(() => {});
    return { ok: left && state.late >= 1 && !errs.length && painted === 0, saw: 'left before the answer ' + left + ' · late answers ' + state.late + ' · parts of Account on the page ' + painted + ' · errors ' + (errs.join(' | ').slice(0, 300) || 'none') };
  });
  await ctx.close();
});
