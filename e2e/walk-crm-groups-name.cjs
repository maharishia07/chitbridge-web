#!/usr/bin/env node
/**
 * e2e/walk-crm-groups-name.cjs - CRM > Groups shows a named group's name (FW24-C05 / MKT-30).
 *
 * OWNS      the proof that a named group's row draws its name when the answer lands after the list is mounted, on a browser with no column choice
 *           (list-ctl state() threw on the unchosen columns and the name cell was drawn blank), and that a cell that throws is warned, not silent.
 * CALLED BY by hand and the walk shards (walks.yml).
 * FLOW      serve this checkout -> stand-in api, segments answer late -> crm.html#/groups -> read the row
 * CARD      11-crm-and-marketing/marketing-app
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const crmApi = require('./lib/crm-api.cjs');
const J = C.json;

const SEGMENTS = {
  segments: [], groups_migrated: true, consent_migrated: true, channel: 'whatsapp', purpose: 'marketing',
  groups: [{ key: 'g-1', name: 'Regulars', count: 4, offers: 0, reach: { may: 4, not: 0, refused_by: [] } }]
};

async function route(r) {
  const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'INR' } });
  if (p === '/api/crm/followups' && m === 'GET') return J(r, 200, Object.assign(crmApi.followups([]), { may: crmApi.mayOf(r) }));
  if (p === '/api/crm/parties' && m === 'GET') return J(r, 200, crmApi.listPage([], { leads_migrated: true }));
  if (p === '/api/crm/segments' && m === 'GET') {
    await new Promise((done) => setTimeout(done, 700)); /* the list is mounted and painted before the answer lands */
    return J(r, 200, SEGMENTS);
  }
  return J(r, 404, { error: 'not found' });
}

W.run('crm-groups-name', async (w) => {
  const { page, ctx, base } = w;
  const warned = [];
  page.on('console', (msg) => { if (msg.type() === 'warning') warned.push(msg.text()); });
  await ctx.route('**/api/**', (r) => route(C.wrap(r)));
  await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', s); } } catch (_) {} }, W.session('Walk Owner', 'Fixture Shop'));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(base + '/crm.html#/groups');
  await w.step('G1', 'CRM > Groups -> the named group row shows its name and member count', async () => {
    await page.waitForSelector('[data-testid="crm-grp-count-g-1"]', { timeout: 15000 });
    await page.waitForTimeout(400);
    const name = (await page.locator('[data-testid="crm-grp-name-g-1"]').innerText()).replace('▸', ''); /* the first cell also holds the row's caret */
    const count = await page.locator('[data-testid="crm-grp-count-g-1"]').innerText();
    return { ok: name.trim() === 'Regulars' && count.trim() === '4', saw: 'name "' + name.trim() + '", members ' + count.trim() };
  });
  await w.step('G2', 'the list answers state() before any column was chosen', async () => {
    const got = await page.evaluate(() => { try { return { cols: GROUPS.api.state().cols }; } catch (e) { return { err: String(e.message) }; } });
    return { ok: !!got.cols && got.cols.indexOf('name') >= 0, saw: JSON.stringify(got) };
  });
  await w.step('G3', 'a cell that throws is drawn blank and warned once with its column key', async () => {
    await page.evaluate(() => {
      const box = document.createElement('div'); box.id = 'walk-list'; document.body.appendChild(box);
      CBList.mount(box, { key: 'walk-throws', rows: [{ id: 'a' }], columns: [{ key: 'boom', label: 'Boom', cell: () => { throw new Error('walk cell'); } }] });
    });
    await page.waitForTimeout(200);
    const hit = warned.filter((text) => text.indexOf('column boom') >= 0);
    return { ok: hit.length === 1, saw: hit.length + ' warning(s): ' + (hit[0] || '').slice(0, 80) };
  });
});
