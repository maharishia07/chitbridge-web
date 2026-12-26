#!/usr/bin/env node
/* walk-ctp-why.cjs — THE "NOT DELIVERED" LINE SAYS WHY (RAIL-247, the page half), painted on both seats.
 * Pattern: detail-page.cjs — the stand-in answers every /api/** call inside the page, a static server on a free OS port. Nothing reaches a live server.
 *   sender of an order (the chit page's line) · buyer and seller of a quotation (the chit page's line and the Rounds line), at 1366 and 390 wide
 * Screenshots: e2e/shots/ctp-why-*.png
 */
'use strict';
const path = require('path'), fs = require('fs');
const PUB = path.join(__dirname, '..', 'public');
const SHOTS = path.join(__dirname, 'shots');
const J = (r, status, o) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
const ID = '30000000-0000-4000-8000-000000000031';
const UNREACHED = { why: 'the far installation could not be reached — nothing was sent', failed: false, count: 1, words: 'Not yet confirmed to the other side' };
const REFUSED = { why: 'not applied on the other side: the other installation did not take it', failed: true, count: 2, words: 'Could not be confirmed to the other side' };

function chit(seat, quote, mark) {
  const me = seat === 'seller' ? { entity_id: 'ent-books', display_name: 'Books Shop' } : null;
  const sender = me ? { entity_id: 'ent-pumps', display_name: 'Delhi Pumps' } : { entity_id: 'ent-books', display_name: 'Books Shop' };
  const receiver = me || { entity_id: 'ent-spice', display_name: 'Sydney Spice' };
  const business = quote ? { deal_type: 'rfq', jurisdiction: { document: 'quotation', seller_country: 'AU', buyer_country: 'IN', seller_installation: 'au-1', buyer_installation: 'in-1' } } : {};
  return {
    header: { chit_id: ID, purpose: 'order', manual_subject: 'ORD-31', current_status: 'pending', created_at: '2026-12-26T05:00:00Z', entity_id: 'ent-books',
      sender_entity_id: sender.entity_id, sender_entity_display_name: sender.display_name,
      all_recipients: [Object.assign({ role: 'sender' }, sender), Object.assign({ role: 'receiver' }, receiver)],
      summary_json: { line_item_count: 1, currency_code: 'INR', purpose: 'order' }, business_json: business },
    detail: { currency_code: 'INR', line_items: [{ particulars: 'Pump', quantity: 3, unit: 'piece', price: 100, total: 300 }] },
    attachments: [], state_log: [], amendments: [], ctp_unconfirmed: mark,
  };
}

async function run() {
  const { chromium } = require('@playwright/test');
  const { standIn, route: booksRoute } = require('./books-web.cjs');
  const { serve } = require('./lib/serve.cjs');
  const out = { pass: 0, fail: 0 };
  const ok = (c, m) => { if (c) out.pass++; else out.fail++; console.log((c ? '  ok  ' : '  XX  ') + m); };
  const S = standIn(), web = await serve(PUB), b = await chromium.launch(), errs = [];
  let now = chit('sender', false, UNREACHED);
  const route = (r) => {
    const p = new URL(r.request().url()).pathname, m = r.request().method();
    if (p === '/api/chits/' + ID && m === 'GET') return J(r, 200, now);
    if (p === '/api/chits/' + ID + '/proposals' && m === 'GET') return J(r, 200, { proposals: [], migrated: true });
    if (p === '/api/entities/me' && m === 'GET') return J(r, 200, { entity: { entity_id: 'ent-books', display_name: 'Books Shop', currency_code: 'INR' } });
    return booksRoute(S, r);
  };
  const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const SESS = JSON.stringify({ token: b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-books', identity_type: 'entity', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.x', role: 'entity', name: 'Books Shop', entity: 'Books Shop' }); /* clock-ok: the expiry of a made-up session token, not a day the walk reads */
  try {
    for (const [wide, high] of [[1366, 800], [390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: wide, height: high }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await ctx.route(/railway\.app/, (r) => r.abort());
      await ctx.route('**/api/**', route);
      await ctx.route('**/config.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} window._firmLandingDone = true; }, SESS);
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errs.push(String(e.message)));
      await p.goto(web.url('/app.html#/app'));
      await p.waitForSelector('[data-testid="icon-avatar"]', { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(500);
      const open = async (answer) => {
        now = answer;
        await p.evaluate((id) => { UI.detail = null; openChit(id); }, ID);
        await p.waitForSelector('#detailpane [data-testid="chit-ctp-unconfirmed"]', { timeout: 15000 }).catch(() => {});
        await p.waitForTimeout(900);
      };
      const text = async (id) => ((await p.locator('#detailpane [data-testid="' + id + '"]').count()) ? (await p.locator('#detailpane [data-testid="' + id + '"]').first().innerText()).trim() : '');
      const shot = (name) => { fs.mkdirSync(SHOTS, { recursive: true }); return p.screenshot({ path: path.join(SHOTS, 'ctp-why-' + name + '-' + wide + '.png') }); };

      await open(chit('sender', false, UNREACHED));
      const sent = await text('chit-ctp-unconfirmed');
      ok(/Waiting for .+ — not delivered yet · Their server does not answer\. It is tried again by itself\./.test(sent), wide + ' · sender of an order: ' + sent);
      await shot('sender');
      await open(chit('sender', false, REFUSED));
      const refused = await text('chit-ctp-unconfirmed');
      ok(/Could not be confirmed to the other side · 2 changes · Their server did not take it\. Ask them\./.test(refused), wide + ' · tries spent: ' + refused);
      await shot('refused');
      for (const [seat, where] of [['buyer', 'au-1'], ['seller', 'in-1']]) {
        await open(chit(seat, true, UNREACHED));
        await p.waitForSelector('#detailpane [data-testid="quote-unconfirmed"]', { timeout: 15000 }).catch(() => {});
        const top = await text('chit-ctp-unconfirmed'), rounds = await text('quote-unconfirmed');
        ok(top.indexOf('Waiting for ' + where) >= 0 &&/does not answer/.test(top), wide + ' · ' + seat + ', the chit page names ' + where + ': ' + top);
        ok(rounds.indexOf(top) >= 0, wide + ' · ' + seat + ', the Rounds line says the same: ' + rounds);
        const step = await text('quote-step-reached');
        ok(step.indexOf('Waiting for ' + where) >= 0, wide + ' · ' + seat + ', the step list names ' + where + ' too: ' + step);
        await shot(seat);
      }
      ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, wide + ' · nothing scrolls sideways');
      await ctx.close();
    }
    const real = errs.filter((e) => !/Failed to fetch|NetworkError|Load failed|aborted/i.test(e));
    ok(real.length === 0, 'no page error' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
  } finally { await b.close(); web.close(); }
  return out;
}

run().then((r) => { console.log('\n  ' + r.pass + ' passed, ' + r.fail + ' failed'); process.exit(r.fail ? 1 : 0); }).catch((e) => { console.error(e); process.exit(1); });
