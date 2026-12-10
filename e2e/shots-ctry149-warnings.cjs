#!/usr/bin/env node
/**
 * e2e/shots-ctry149-warnings.cjs - CTRY-149: the pictures of the cash-basis warnings, at 1366 and 390 wide. NOT a pass/fail gate beyond "the words are on the screen".
 * STAND-IN API: the api (#1783, not merged) is not deployed here, so both answers are stubbed with its shape and the AU pack 1.0.9 words (engines v1.143.0): PUT /api/governance/country-setup answers `warnings: [{code, words}]`, and the BAS answer's `notes`
 * carry the same words (books-return-notes.notesOf). Nothing here proves the server side.
 *   shots: e2e/shots/ctry149-save-{1366,390}.png (Settings > Country after Save) · ctry149-bas-{1366,390}.png (BAS "How it was read" opened)
 *   node e2e/shots-ctry149-warnings.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const W = require('./lib/walk.cjs');
const J = (o) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
const WARN = [
  { code: 'cash_basis_ground_missing', words: 'No cash-basis ground is on file, or it is not one this pack knows. Pick the ground you rely on and ask your accountant.' },
  { code: 'cash_basis_limit', words: 'Your recorded sales look over the limit for the ground you chose (small_business_entity), for both the previous year and this year. This is a warning, not a refusal: aggregated turnover includes connected entities we cannot see. Ask your accountant.' }
];
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
/* the BAS stand-in of walk-returns.cjs (everything before its W.run), with the two warning sentences added to the answer's notes */
const rsrc = fs.readFileSync(path.join(__dirname, 'walk-returns.cjs'), 'utf8').split('W.run(')[0].replace(/^#!.*$/m, '').replace('notes: [simpler ?', 'notes: [WARN[0].words, WARN[1].words, simpler ?');
const mod = new Module(path.join(__dirname, 'walk-returns-part.cjs'), module); mod.filename = path.join(__dirname, 'walk-returns-part.cjs'); mod.paths = module.paths;
mod._compile('const WARN = ' + JSON.stringify(WARN) + ';\n' + rsrc + '\nmodule.exports = { open };', mod.filename);
const { open } = mod.exports;
const AU_ZONES = ['Australia/Sydney'];
const PROF = { migrated: true, done: true, required: false, country: { code: 'AU', name: 'Australia' }, currency: 'AUD', fy_start_month: 7, tax: { registered: true, number: '51824753556', scheme: 'GST' }, timezone: 'Australia/Sydney', zones: AU_ZONES,
  constituted: false, constituted_by: { products: false, chits: false, entries: false }, countries: [{ code: 'AU', name: 'Australia', currency: 'AUD', fy_start_month: 7, zones: AU_ZONES, locale: 'en-AU', books: true }],
  source: {}, pack: { id: 'AU', version: '1.0.9', books: true, code: null, why: null } };
W.run('ctry149', async (w) => {
  for (const [vw, vh] of [[1366, 768], [390, 844]]) {
    await w.step('S' + vw, 'Settings > Country: Save on cash with no ground -> the warnings are said under the form, with their codes (' + vw + ')', async () => {
      const ctx = await w.browser.newContext({ viewport: { width: vw, height: vh }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      await ctx.addInitScript(() => { window._firmLandingDone = true; });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await ctx.route('**/api/**', (r) => r.fulfill(J({ ok: true })));
      await ctx.route('**/api/governance/country-setup', (r) => r.fulfill(J(r.request().method() === 'PUT' ? Object.assign({}, PROF, { asks: [{ key: 'basis_ground', label: 'Why the cash basis may be used', kind: 'choice', options: [{ value: 'small_business_entity', label: 'Small business entity' }], why: 'Say which rule lets the shop report on the cash basis.', warnings: WARN }] }) : PROF)));
      const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
      await page.goto(w.base + '/app.html#/login'); await page.waitForSelector('#root', { timeout: 15000 });
      await page.evaluate((s) => { localStorage.setItem('cb_sess', s); history.replaceState(null, '', '/app.html#/country'); }, W.session('Walk Owner', 'Walk Shop'));
      await page.reload(); await page.waitForSelector('[data-testid="cs-rows"]', { timeout: 15000 });
      await page.evaluate(() => { const f = document.querySelector('[data-testid="cs-facts"]'); if (f) f.open = true; });
      await page.click('[data-testid="cs-save"]'); await page.waitForSelector('[data-testid="cs-warning"]', { timeout: 8000 });
      const lines = await page.$$eval('[data-testid="cs-warning"]', (x) => x.map((e) => e.getAttribute('data-cb-warning-code') + ': ' + e.textContent.trim()));
      const saved = await page.$('[data-testid="cs-saved"]');
      await page.locator('[data-testid="cs-warning"]').first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(OUT, 'ctry149-save-' + vw + '.png') });
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      await ctx.close();
      return { ok: lines.length === 2 && !!saved && !sideways && errs.length === 0 && /Ask your accountant/.test(lines[1]), saw: lines.join(' | ') + (sideways ? ' · SIDEWAYS SCROLL' : '') + (errs.length ? ' · ' + errs[0] : '') };
    });
    await w.step('B' + vw, 'Accounts > BAS: "How it was read" carries the same warning words as notes (' + vw + ')', async () => {
      const AU = await open(w, 'AU', 'Bondi Grocer', 'Australia/Sydney', { width: vw, height: vh });
      await AU.page.waitForSelector('[data-testid="pr-box-1A"]', { timeout: 15000 });
      await AU.page.evaluate(() => { const d = document.querySelector('[data-testid="pr-basis"]'); if (d) d.open = true; });
      const notes = await AU.page.$$eval('[data-testid^="pr-note-"]', (x) => x.map((e) => e.textContent.trim()));
      await AU.page.locator('[data-testid="pr-basis"]').scrollIntoViewIfNeeded();
      await AU.page.screenshot({ path: path.join(OUT, 'ctry149-bas-' + vw + '.png') });
      const sideways = await AU.page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      await AU.ctx.close();
      return { ok: notes.some((n) => n === WARN[0].words) && notes.some((n) => n === WARN[1].words) && !sideways, saw: notes.length + ' notes: ' + notes.map((n) => n.slice(0, 40)).join(' | ') + (sideways ? ' · SIDEWAYS' : '') };
    });
  }
});
