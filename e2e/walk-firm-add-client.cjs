#!/usr/bin/env node
/**
 * e2e/walk-firm-add-client.cjs — NET-131: the whole way with two seats: a firm asks a business for access, the business says yes on its own page. On a STAND-IN api.
 *
 * OWNS      the proof that the firm's Add a client sheet sends the typed name and the two choices and then waits; that the owner's #asks opens the answer page filled with them, with Yes and No; that one press sends one
 *           write with ask_id, the firm as grantee and the costs said outright; that a No shows on the firm's side and Close uses its own door; no sideways scroll at 390.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · CARD 04-network/connections-and-invitations
 * Which api: a STAND-IN with one memory both seats read. The server's rules are the api's own tests (net-131, on a real database).
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-firm-add-client.cjs
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const WIDE = { width: 1366, height: 768 }, NARROW = { width: 390, height: 844 };
const FIRM = 'b0000000-0000-4000-8000-000000000009';
const YEAR = () => new Date(W.nowMs() + 364 * 86400000).toISOString();
const CHOICES = { post: { preset: 'adviser', posting: 'adviser_posts' }, prepare: { preset: 'adviser', posting: 'owner_approves' }, look: { preset: 'auditor' } };

W.run('firm-add-client', async (w) => {
  const { page, ctx, base } = w;
  /* one memory, two seats: what the firm sends is what the owner reads */
  const S = { seat: 'firm', writes: [], asks: [], refused: [], n: 0 };
  const J = (r, status, body) => C.json(r, status, body);
  const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : {}; };
  const access = (a) => Object.assign({ may: a.may, can_see_costs: a.costs, expires_at: YEAR() }, CHOICES[a.may]);
  const lists = () => ({
    to_me: S.seat === 'owner' ? S.asks.map((a) => ({ edge_id: a.id, kind: 'firm', i_am: 'shop', name: 'Acme Books Pty Ltd', bridge_id: 'CB0ACME001', country: 'AU', asked_at: a.at, access: access(a), grantee: FIRM })) : [],
    by_me: S.seat === 'firm' ? S.asks.map((a) => ({ edge_id: a.id, kind: 'firm', i_am: 'firm', name: a.typed, bridge_id: null, country: null, asked_at: a.at, access: access(a) })) : [],
    refused: S.seat === 'firm' ? S.refused.map((a) => ({ edge_id: a.id, name: a.typed, asked_at: a.at, answered_at: a.at })) : []
  });

  await ctx.route(base + '/api/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
    if (p === '/api/books/may') return J(r, 200, books.may({ owner: true }));
    let body = null; try { body = q.postData() ? JSON.parse(q.postData()) : null; } catch (_) {}
    if (m !== 'GET') S.writes.push(S.seat + ' ' + m + ' ' + p + (body ? ' ' + JSON.stringify(body) : ''));
    if (p === '/api/network-offers') { const ex = example('GET /api/network-offers'); ex.store = Object.assign({}, ex.store, { networks: [] }); ex.may_design = { ok: false, why: 'Only the owner designs a network.' }; return J(r, 200, ex); }
    if (p === '/api/network-design/stores') return J(r, 200, { stores: [] });
    if (p === '/api/network/asks') return J(r, 200, lists());
    if (p === '/api/network/connections' && m === 'POST') { const a = { id: 'e' + (++S.n), typed: body.childHandle, may: body.access.may, costs: body.access.costs, at: new Date(W.nowMs()).toISOString() }; S.asks.push(a); return J(r, 200, { id: a.id, state: 'requested', child_id: null }); }
    if (/\/api\/network\/connections\/[^/]+\/decline$/.test(p)) { const a = S.asks.filter((x) => x.id === p.split('/')[4])[0]; S.asks = S.asks.filter((x) => x !== a); if (a && S.seat === 'owner') S.refused.push(a); return J(r, 200, { id: p.split('/')[4], state: 'declined' }); }
    if (/\/api\/network\/connections\/[^/]+\/close$/.test(p)) { S.refused = S.refused.filter((x) => x.id !== p.split('/')[4]); return J(r, 200, { id: p.split('/')[4], state: 'declined' }); }
    if (p === '/api/network/firm-invites') return J(r, 200, { invites: [] });
    if (p === '/api/books-grants/consent') return J(r, 200, { headline: 'Let your firm act in your books', can_read: ['your trial balance'], cannot: ['change your settings'], costs: 'It will not see your costs and margins.', rights: 'You can end it any time.', posting_choices: u.searchParams.get('preset') === 'adviser' ? [{ value: 'owner_approves', words: 'You approve each post' }, { value: 'adviser_posts', words: 'Your accountant posts for you' }] : [] });
    if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: [], received: [], parents: [] });
    if (p === '/api/books-grants' && m === 'POST') { S.asks = S.asks.filter((x) => x.id !== body.ask_id); return J(r, 201, { grant_id: 'c0000000-0000-4000-8000-000000000001' }); }
    if (p === '/api/books-grants/log') return J(r, 200, { looks: [], visits: [] });
    if (p === '/api/notifications') return J(r, 200, u.searchParams.get('count') === '1' ? { count: 0, asks: 0, total: 0, seen_at: null } : { notifications: [], count: 0, total: 0, page: 1, limit: 30, seen_at: null });
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: S.seat === 'firm' ? 'Acme Books Pty Ltd' : 'Blue Gum Garage', country_code: 'AU', currency_code: 'AUD', is_practice: S.seat === 'firm' }, is_practice: S.seat === 'firm' });
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const txt = (sel) => page.locator(sel).first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const has = (sel) => page.locator(sel).count().then((n) => n > 0);
  const wrote = (re) => S.writes.filter((x) => re.test(x));
  const narrow = async () => { await page.setViewportSize(NARROW); await page.waitForTimeout(200); const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); await page.setViewportSize(WIDE); return fits; };
  const open = async (seat, hash) => { S.seat = seat; await page.goto(base + '/network.html' + hash); await page.reload(); await page.waitForSelector(T('nw-body'), { timeout: 20000 }); await page.waitForTimeout(400); };
  const ask = async (name, may, costs) => {
    await open('firm', '#add'); await page.waitForSelector(T('ac-form'), { timeout: 15000 });
    await page.fill(T('ac-name'), name); await page.selectOption(T('ac-may'), may); await page.click(T('ac-costs-' + costs));
    await page.click(T('ac-ask')); await page.waitForSelector(T('ac-waiting'), { timeout: 5000 });
  };

  await page.setViewportSize(WIDE);
  await w.step('A1', 'the firm: nothing is chosen for it, and Ask with nothing chosen sends nothing', async () => {
    await open('firm', '#add'); await page.waitForSelector(T('ac-form'), { timeout: 15000 });
    const may = await page.locator(T('ac-may')).inputValue(), ticked = await page.locator('input[name="ac_costs"]:checked').count();
    await page.click(T('ac-ask'));
    const said = await txt(T('ac-out')), link = await page.locator(T('ac-link')).inputValue(), fits = await narrow();
    return { ok: may === '' && ticked === 0 && /name/i.test(said) && wrote(/connections/).length === 0 && /settings\.html#\/new$/.test(link) && fits, saw: said + ' | ' + link };
  });
  await w.step('A2', 'the firm asks: the typed name and both choices go, then it waits and sees none of the books', async () => {
    await ask('bluegum', 'prepare', 'no');
    const sent = wrote(/firm POST \/api\/network\/connections [{]/)[0] || '', wait = await txt(T('ac-waiting'));
    await page.click(T('ac-done'));
    return { ok: /"childHandle":"bluegum"/.test(sent) && /"may":"prepare"/.test(sent) && /"costs":false/.test(sent) && /Waiting for an answer/.test(wait) && /none of its books/.test(wait), saw: sent + ' | ' + wait };
  });
  await w.step('A3', 'the owner: #asks opens the answer page with what was asked, the costs on their own line, the fields folded under Change, Yes and No', async () => {
    await open('owner', '#asks'); await page.waitForSelector(T('bg-asked'), { timeout: 15000 }); await page.waitForSelector(T('bg-post-owner_approves'), { state: 'attached', timeout: 5000 }); /* drawn under Change, which is shut */
    const said = await txt(T('bg-asked')), costs = await txt(T('bg-asked-costs')), fits = await narrow();
    const filled = { preset: await page.locator(T('bg-preset')).inputValue(), costs: await page.isChecked(T('bg-costs')), posting: await page.isChecked(T('bg-post-owner_approves')), folded: !(await page.isVisible(T('bg-preset'))), tick: await page.isVisible(T('bg-yes')), yes: await txt(T('bg-go')), no: await txt(T('bg-cancel')) };
    return { ok: /Acme Books Pty Ltd/.test(said) && /I prepare, the owner approves/.test(said) && /does not ask to see your costs/.test(costs) && filled.preset === 'adviser' && !filled.costs && filled.posting && filled.folded && !filled.tick && filled.yes === 'Yes' && filled.no === 'Refuse' && fits, saw: said + ' | ' + JSON.stringify(filled) };
  });
  await w.step('A3b', 'the owner reaches the folded fields: Change is pressed, the choices show, one is changed and changed back, at both widths', async () => {
    const press = () => page.click(T('bg-details') + ' > summary');
    const shown = async () => ({ preset: await page.isVisible(T('bg-preset')), posting: await page.isVisible(T('bg-post-owner_approves')) });
    const seen = {};
    for (const [at, size] of [['wide', WIDE], ['narrow', NARROW]]) {
      await page.setViewportSize(size); await press(); const open = await shown();
      await page.click(T('bg-costs')); const changed = await page.isChecked(T('bg-costs'));
      await page.click(T('bg-costs')); const back = !(await page.isChecked(T('bg-costs')));
      await press(); const shut = await shown();
      seen[at] = { open: open.preset && open.posting, changed, back, shut: !shut.preset && !shut.posting };
    }
    await page.setViewportSize(WIDE);
    return { ok: Object.values(seen).every((one) => one.open && one.changed && one.back && one.shut), saw: JSON.stringify(seen) };
  });
  await w.step('A4','the owner says yes once: one write, with the ask and the costs said outright, and no connect call of its own', async () => {
    await page.click(T('bg-go'));
    await page.waitForSelector(T('confirm'), { timeout: 5000 }); await page.click(T('confirm-ok')); await page.waitForTimeout(700);
    const sent = wrote(/owner POST \/api\/books-grants [{]/), one = sent[0] || '';
    return { ok: sent.length === 1 && /"ask_id":"e1"/.test(one) && /"preset":"adviser"/.test(one) && /"posting":"owner_approves"/.test(one) && /"can_see_costs":false/.test(one) && /"consent":true/.test(one) && one.indexOf('"grantee":"' + FIRM + '"') > 0 && wrote(/\/approve( |$)/).length === 0 && !(await has(T('bg-form'))), saw: one };
  });
  await w.step('A5', 'a second ask answered No: the firm reads it and Close uses its own door', async () => {
    await ask('wattle', 'look', 'yes'); await page.click(T('ac-done'));
    S.refused.push(S.asks.pop()); /* the owner's No, as the server keeps it */
    await open('firm', '#asks'); await page.waitForSelector(T('ba-list'), { timeout: 15000 });
    const before = await txt(T('ba-list'));
    if (!(await has(T('ba-close-no')))) await page.click(T('ba-ask-no'));
    await page.waitForSelector(T('ba-close-no'), { timeout: 5000 }); await page.click(T('ba-close-no')); await page.waitForTimeout(700);
    return { ok: /The answer was no/i.test(before) && /wattle/.test(before) && wrote(/firm POST \/api\/network\/connections\/e2\/close/).length === 1 && wrote(/decline/).length === 0 && !/wattle/.test(await txt(T('ba-list'))), saw: before.slice(0, 200) };
  });
  await w.step('A6', 'the form left untouched closes without a question; a typed name is asked about first, and Stay keeps it', async () => {
    await open('firm', '#add'); await page.waitForSelector(T('ac-form'), { timeout: 15000 });
    await page.press(T('ac-name'), 'Escape'); await page.waitForTimeout(300);
    const quiet = !(await has('#cb_confirm[open]')) && !(await has(T('ac-name') + ':visible'));
    await open('firm', '#add'); await page.waitForSelector(T('ac-form'), { timeout: 15000 });
    await page.locator(T('ac-name')).pressSequentially('quandong'); await page.press(T('ac-name'), 'Escape');
    const asked = await page.waitForSelector('#cb_confirm[open]', { timeout: 5000 }).then(() => true, () => false);
    if (asked) await page.click('#cb_confirm ' + T('confirm-cancel'));
    const kept = await page.locator(T('ac-name')).inputValue().catch(() => '');
    return { ok: quiet && asked && kept === 'quandong' && wrote(/quandong/).length === 0, saw: JSON.stringify({ quiet, asked, kept }) };
  });
});
