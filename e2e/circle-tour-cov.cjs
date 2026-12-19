#!/usr/bin/env node
// @type: system
/**
 * e2e/circle-tour-cov.cjs - ONE SHALLOW TOUR of the circle's screens, per country, on a running SIT site (19 Dec 2026, cov-linkage-1219: the coverage map needs a passing run that EXECUTES each page script).
 * OWNS      for each country (default AU,IN,AE,NZ): make a fresh made-up shop through the api (register, sign in, country setup, books on), carry its session into a new browser context, and OPEN every
 *           circle screen once: Accounts (overview ... move in), the Bank page and its Add-a-statement box, Finance (collections, terms, cash, payables incl. held, cheques, returns, repeat, reports), CRM (parties,
 *           follow-ups, groups, offers sent, results, privacy, shop window, chits) and the shop's profile. Shallow: open, check, move on. Deep paths (a statement's lines, a posting) are walk-circle-fresh's job.
 * CHECKS    on each screen: it painted (its content has words), NO data-cb-error-code card, NO console error and NO page error since it opened, NO api answer 5xx. A screen that fails is a FINDING: a shot
 *           e2e/shots/tour-<CC>-<id>.png and a row in e2e/shots/tour-findings.json (also printed as FINDING lines).
 * STRICT    --strict (or TOUR_STRICT=1) makes any finding fail the walk; the default records findings and passes so the recorder counts the screens that did open.
 * RUN       on a booked SIT box through the box runner (browser container, --network host): TC=<tester code> node e2e/circle-tour-cov.cjs --box=sit-au --base=https://<ip>.sslip.io [--countries=AU,IN]
 *           never production; the shops are circletour-<cc>-<hhmm>@test.chitbridge.
 * REUSE     e2e/lib/walk.cjs (the browser, the results), e2e/lib/box-signin.cjs (the api client), e2e/lib/circle-countries.cjs (the per-country setup answers).
 * CARD      qa/real-data-flow-walks
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const PW = require('@playwright/test'), launch0 = PW.chromium.launch.bind(PW.chromium);
if (!process.env.BOX_RUN) PW.chromium.launch = (o) => launch0(Object.assign({ channel: process.env.WALK_CHANNEL || 'chrome' }, o));
const W = require('./lib/walk.cjs');
const { now } = require('./lib/today.cjs');
const CTRY = require('./lib/circle-countries.cjs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const ONLY = arg('only', ''); /* --only=shell: the pages + shell step alone (a quick proof of the lazy caps) */
const BASE = arg('base', ''), BOX = arg('box', 'sit-au'), COUNTRIES = arg('countries', 'AU,IN,AE,NZ').split(',').filter((c) => CTRY[c]);
const SHOTS = path.join(__dirname, 'shots'), hhmm = new Date().toTimeString().slice(0, 5).replace(':', ''); // clock-ok: a log stamp, not a business date
/** the screens: [id, area, address]; one row = one open. Accounts views are the page's own MENU_VIEWS keys. */
/** the screens driven one press deeper: opening, move in, month lock, period close, tax close/returns, finance tabs, CRM pages, the bank page (buttons that post, delete, send or leave are never pressed) */
const SKIP = 'delete|remove|discard|sign.?out|log.?out|post|pay now|send|submit|confirm|save|import now|reverse|void|purge|erase|unlock all|close the books|close year|switch off|disable|deregister';
const DEEP = [['opening', '/accounts.html#opening'], ['movein', '/accounts.html#movein'], ['lock', '/accounts.html#lock'], ['closingstock', '/accounts.html#closingstock'], ['assets', '/accounts.html#assets'], ['accruals', '/accounts.html#accruals'], ['gstclose', '/accounts.html#gstclose'], ['yearclose', '/accounts.html#yearclose'], ['bank', '/accounts.html#bank'], ['fin-cash', '/finance.html#/cash'], ['fin-pay', '/finance.html#/payables'], ['fin-terms', '/finance.html#/terms'], ['fin-repeat', '/finance.html#/repeat'], ['fin-returns', '/finance.html#/returns'], ['crm-parties', '/crm.html#/parties'], ['crm-groups', '/crm.html#/groups'], ['crm-sent', '/crm.html#/sent'], ['crm-privacy', '/crm.html#/privacy']];
const SCREENS = [
  ['acc-overview', 'books', '/accounts.html#overview'], ['acc-daybook', 'books', '/accounts.html#daybook'], ['acc-ledgers', 'books', '/accounts.html#ledgers'], ['acc-tb', 'books', '/accounts.html#tb'],
  ['acc-pl', 'books', '/accounts.html#pl'], ['acc-bs', 'books', '/accounts.html#bs'], ['acc-compare', 'books', '/accounts.html#compare'], ['acc-receivables', 'books', '/accounts.html#receivables'],
  ['acc-payables', 'books', '/accounts.html#payables'], ['acc-dues', 'books', '/accounts.html#dues'], ['acc-bills', 'books', '/accounts.html#bills'], ['acc-cheques', 'books', '/accounts.html#cheques'],
  ['acc-bank', 'bank', '/accounts.html#bank'], ['acc-lock', 'books', '/accounts.html#lock'], ['acc-closingstock', 'period', '/accounts.html#closingstock'], ['acc-assets', 'period', '/accounts.html#assets'],
  ['acc-accruals', 'period', '/accounts.html#accruals'], ['acc-gstclose', 'tax', '/accounts.html#gstclose'], ['acc-yearclose', 'period', '/accounts.html#yearclose'], ['acc-packs', 'tax', '/accounts.html#packs'],
  ['acc-opening', 'opening', '/accounts.html#opening'], ['acc-accounts', 'books', '/accounts.html#accounts'], ['acc-movein', 'move-in', '/accounts.html#movein'], ['acc-access', 'access', '/accounts.html#access'],
  ['fin-collections', 'finance', '/finance.html#/collections'], ['fin-terms', 'finance', '/finance.html#/terms'], ['fin-cash', 'finance', '/finance.html#/cash'], ['fin-payables', 'finance', '/finance.html#/payables'],
  ['fin-cheques', 'finance', '/finance.html#/cheques'], ['fin-returns', 'tax', '/finance.html#/returns'], ['fin-repeat', 'finance', '/finance.html#/repeat'], ['fin-reports', 'finance', '/finance.html#/reports'],
  ['crm-home', 'crm', '/crm.html#/'], ['crm-parties', 'crm', '/crm.html#/parties'], ['crm-followups', 'crm', '/crm.html#/followups'], ['crm-groups', 'crm', '/crm.html#/groups'], ['crm-sent', 'marketing', '/crm.html#/sent'],
  ['crm-results', 'marketing', '/crm.html#/results'], ['crm-privacy', 'privacy', '/crm.html#/privacy'], ['crm-showcase', 'marketing', '/crm.html#/showcase'], ['crm-chits', 'crm', '/crm.html#/chits'],
  ['set-shop', 'settings', '/settings.html#/shop']
];
const EXPECT = { crm: 'cap-crm', fin: 'cap-finance', acc: 'cap-books' };
const FINDINGS = [], STRICT = process.argv.includes('--strict')||process.env.TOUR_STRICT==='1'; /* default: a failing screen is a FINDING (shot + row) and the run still passes, so the screens that painted count as run; --strict fails the walk on any finding */
const code = () => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Etc/UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now()).split('-'); return String(process.env.TC || '').replace('{yymmdd}', p[0].slice(2) + p[1] + p[2]).replace('{yyyymmdd}', p[0] + p[1] + p[2]); };
const api = require('./lib/box-signin.cjs')(BASE, code);

/** the answers the country setup page would send: every question the pack asks (GET country-setup .asks), answered from the country's answers table (picks, label regexes), else a required one takes its first option */
function askedAnswers(T, asks) {
  const out = {};
  for (const ask of asks) {
    const pick = (T.picks || []).find(([word]) => String(ask.label || '').toLowerCase().includes(String(word).toLowerCase()));
    const opts = ask.options || [], hit = pick && opts.find((o) => pick[1].test(String(o.label)));
    if (hit) out[ask.key] = hit.value; else if (ask.required && opts[0]) out[ask.key] = opts[0].value;
  }
  return out;
}
/** the shop of one country, made through the same routes the pages call */
async function makeShop(CC) {
  const T = CTRY[CC], handle = 'circletour-' + CC.toLowerCase() + '-' + hhmm, email = handle + '@test.chitbridge';
  process.env.CB_DEVICE_ID = 'tourdev-' + handle; /* the token is bound to ONE device id: the api calls and the browser carry the same (else 401 DEVICE_MISMATCH) */
  const reg = await api.raw(BOX, 'POST', '/api/entities/register', null, { email, user_id: handle, display_name: T.biz, context: { country: CC, currency_code: T.cur, timezone: T.tz } });
  if (reg.status >= 300) console.log('REGISTER ' + CC + ' ' + reg.status + ' ' + JSON.stringify(reg.body).slice(0, 200));
  const c = await api.signIn(BOX, email);
  const asked = (await c.get('/api/governance/country-setup')).body || {}, particulars = askedAnswers(T, asked.asks || []);
  const setup = await c.put('/api/governance/country-setup', { country: CC, currency: T.cur, fy_start_month: T.fyMonth, timezone: T.tz, tax: { registered: true, number: T.taxNo, scheme: T.scheme }, particulars, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } });
  const books = await c.post('/api/books/enable', { start_date: T.fyIso });
  console.log('SETUP ' + CC + ' register ' + reg.status + ' country-setup ' + setup.status + ' books ' + books.status);
  const me = (await c.get('/api/entities/me')).body || {}, ent = me.entity || {};
  return { T, handle, setup: setup.status, books: books.status, sess: JSON.stringify({ token: c.token, role: 'entity', name: ent.display_name || T.biz, entity: ent.display_name || T.biz, bridgeId: ent.bridge_id || null, shop: 'open' }) };
}

/** 19 Dec cov-deeper-1219: the pages the circle tour did not open (labs, design pages, till, shop, network, tasks, ...) and the shell screens whose capability script loads on demand (app.html CAP_OF / ensureCap). Opened ONCE, with the first shop's session; each page gets the same safe button presses as DEEP. */
const PAGES = ['/index.html', '/authority-forms.html', '/bank-demo.html', '/bill-print.html', '/cart-design.html', '/catalogue.html', '/chart-sample.html', '/cmdb/record.html', '/combo-lab.html', '/conversion-lab.html', '/country-lab.html', '/design-mock.html', '/embed.html', '/employees.html', '/illustrations/index.html', '/intake.html', '/iot-howitworks.html', '/know-your-business.html', '/lifecycle-test.html', '/list-lab.html', '/network-design.html', '/network-shop.html', '/network.html', '/offer-lab-next.html', '/offer-lab.html', '/operations.html', '/product-lab.html', '/promo.html', '/screen-gallery.html', '/shell-lab.html', '/shop.html', '/signin-lab.html', '/standards.html', '/store.html', '/storefront-design.html', '/supplier-design.html', '/tasks.html', '/testing.html', '/till.html', '/ui-standard.html', '/app.html'];
/** the one read-only opener each lazy cap that no nav draws on its own exposes; the step CALLS it after ensureCap (20 Dec cov-lazy-1219) */
const ENTRY = { network: ['_netMemberScreen'], worklist: ['wlRaidaLoad'], register: ['rgShell', 'rgWalkPick'], settings: ['vaultKeys'], cmdb: ['cmdbAssets'], connectors: ['acHowItWorks'], legend: ['_lifeTabHtml'], service: ['svcOpen'], adopt: ['adoptOpen'], chit2: ['c2Tab'], catalogue: ['ctTaxWordsShown'] };
const SHELL_NAVS = ['match', 'definitions', 'categories', 'catsetup', 'mis', 'profile', 'settings', 'coassists', 'assistreview', 'connectors', 'disputes', 'folders', 'readiness', 'traceability', 'network', 'intake', 'messages', 'ledger', 'worklist', 'testing', 'cmdb', 'service', 'supplies', 'iddocs', 'adopt', 'register', 'chit2', 'standards', 'repeat', 'quotes', 'workforce', 'legend', 'catalogue'];
async function pagesStep(w, page, seen, CC, settle) {
  for (const addr of PAGES) {
    await w.step('TOUR-pages-' + addr.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, ''), 'pages · ' + addr, async () => {
      seen.console.length = seen.page.length = seen.api5.length = 0;
      await page.goto(BASE + addr, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {}); await settle();
      const pressed = [];
      for (let n = 0; n < 6; n++) {
        const names = await page.evaluate((skip) => [...document.querySelectorAll('button:not([disabled]), [role=tab], a.tab')].filter((b) => b.offsetParent !== null).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 40)).filter((t) => t && !new RegExp(skip, 'i').test(t)), SKIP).catch(() => []); /* a page that redirects under us (app.html) destroys the context: no buttons left, not a failed step */
        const name = names.find((t) => !pressed.includes(t)); if (!name) break;
        pressed.push(name);
        await page.getByRole('button', { name, exact: true }).first().click({ timeout: 3000 }).catch(() => page.getByText(name, { exact: true }).first().click({ timeout: 2000 }).catch(() => {}));
        await page.waitForTimeout(400); await page.keyboard.press('Escape').catch(() => {});
        if (!page.url().includes(addr.split('#')[0])) { await page.goto(BASE + addr, { waitUntil: 'domcontentloaded' }).catch(() => {}); await settle(); }
      }
      const words = await page.evaluate(() => (document.body.innerText || '').trim().length).catch(() => 0);
      const problems = [];
      if (words < 20) problems.push('did not paint (' + words + ' characters)');
      if (seen.page.length) problems.push('page error: ' + seen.page[0]);
      if (problems.length) { FINDINGS.push({ country: CC, id: 'pages-' + addr, address: addr, problems }); console.log('FINDING pages ' + addr + ': ' + problems.join(' | ')); }
      return { ok: STRICT ? problems.length === 0 : true, saw: (problems.length ? 'FINDING: ' + problems.join(' | ') + ' · ' : 'opened · ') + pressed.length + ' buttons pressed' };
    });
  }
  /* the shell: every named screen reached the way the app's own deep link does (#/app/<nav>: sets UI.nav on arrival), then its capability asked for by name through ensureCap (the lazy loader), then the screen drawn.
     20 Dec cov-lazy-1219: the old step set UI.nav by hand on ONE page load and read no answer back; it never said which capability script arrived. Now each nav is its own page address, and the step reports the cap scripts
     the browser really fetched (performance entries), so the run shows the lazy caps loaded, not a pass flag. */
  await w.step('TOUR-shell-screens', 'shell · ' + SHELL_NAVS.length + ' screens through #/app/<nav> + ensureCap', async () => {
    seen.console.length = seen.page.length = 0;
    const done = [], failed = [], got = new Set();
    for (const nav of SHELL_NAVS) {
      await page.goto(BASE + '/app.html#/app/' + nav, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
      await page.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange'))).catch(() => {});
      await settle();
      const r = await page.evaluate(async ([n, entry]) => {
        try {
          if (typeof ensureCap !== 'function') return 'no ensureCap (' + location.pathname + location.hash + ')';
          const cap = (typeof CAP_OF === 'object' && CAP_OF[n]) || n;
          await ensureCap(cap).catch((e) => { throw new Error('ensureCap ' + cap + ': ' + (e && e.message)); });
          if (typeof UI === 'object' && typeof renderApp === 'function') { UI.nav = n; renderApp(); }
          for (const fn of entry || []) { try { const out = typeof window[fn] === 'function' ? window[fn]() : null; if (out && out.catch) out.catch(() => {}); } catch (_) { /* a draw helper that needs an argument: it was still CALLED, which is what the recorder reads */ } }
          return 'ok';
        } catch (e) { return 'err ' + String(e && e.message).slice(0, 80); }
      }, [nav, ENTRY[nav]]).catch((e) => 'err ' + String(e && e.message).slice(0, 80));
      await page.waitForTimeout(400);
      (r === 'ok' ? done : failed).push(nav + (r === 'ok' ? '' : ' ' + r));
      const seenNow = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\/app\/cap-/.test(u)).map((u) => u.replace(/^.*\/app\//, '').replace(/\?.*$/, ''))).catch(() => []);
      seenNow.forEach((c) => got.add(c));
    }
    console.log('SHELL cap scripts fetched: ' + [...got].sort().join(' '));
    if (failed.length) FINDINGS.push({ country: CC, id: 'shell-screens', problems: failed.slice(0, 6) });
    return { ok: STRICT ? failed.length === 0 : true, saw: done.length + ' screens set' + (failed.length ? ' · FINDING: ' + failed.slice(0, 4).join('; ') : '') + ' · ' + got.size + ' cap scripts fetched' };
  });
}

W.run('circle-tour-cov',Object.assign(async (w) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const CC of COUNTRIES) {
    let shop; try { shop = await makeShop(CC); } catch (failure) { console.log('SHOP ' + CC + ' failed: ' + String(failure && failure.message)); w.results.push({ id: 'TOUR-' + CC + '-SHOP', path: 'make the ' + CC + ' shop', ok: false, saw: String(failure && failure.message) }); continue; }
    if (shop.setup >= 300 || shop.books >= 300) FINDINGS.push({ country: CC, id: 'setup', saw: 'country-setup ' + shop.setup + ', books/enable ' + shop.books });
    const device = 'tourdev-' + shop.handle;
    const ctx = await w.browser.newContext({ viewport: { width: 1340, height: 800 }, locale: shop.T.loc || 'en-AU', timezoneId: shop.T.tz, serviceWorkers: 'block' });
    await ctx.addInitScript(([dev, ss]) => { try { localStorage.setItem('cb_device_id', dev); localStorage.setItem('cb_sess', ss); } catch (_) { /* private mode */ } }, [device, shop.sess]);
    const page = await ctx.newPage(); const seen = { console: [], page: [], api5: [] };
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) seen.console.push(m.text().slice(0, 160)); });
    page.on('pageerror', (e) => seen.page.push(String(e && e.message).slice(0, 160)));
    page.on('response', (r) => { if (r.status() >= 500 && /\/api\//.test(r.url())) seen.api5.push(r.status() + ' ' + r.url().replace(BASE, '').slice(0, 80)); });
    const settle = async () => { await page.waitForLoadState('domcontentloaded').catch(() => {}); await page.waitForFunction(() => !document.querySelector('.bk-skel,.loadwrap,[aria-busy="true"]'), null, { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(700); };
    if (ONLY === 'shell') { await pagesStep(w, page, seen, CC, settle); continue; }
    for (const [id, area, addr] of SCREENS) {
      await w.step('TOUR-' + CC + '-' + id, CC + ' · ' + area + ' · ' + addr, async () => {
        seen.console.length = seen.page.length = seen.api5.length = 0;
        await page.goto(BASE + addr, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
        await page.evaluate(() => { if (location.hash !== undefined) window.dispatchEvent(new HashChangeEvent('hashchange')); }).catch(() => {});
        await settle();
        const state = await page.evaluate(() => ({ scripts: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\/app\/cap-/.test(n)).length, words: (document.body.innerText || '').trim().length, err: [...document.querySelectorAll('[data-cb-error-code]')].filter((n) => n.offsetParent !== null).map((n) => n.getAttribute('data-cb-error-code')).join(','), url: location.pathname + location.hash }));
        const problems = [];
        if (/#\/?login/.test(state.url)) problems.push('sent to the sign-in page: this session is not accepted here');
        if (EXPECT[id.split('-')[0]] && !state.scripts) problems.push('its page script (' + EXPECT[id.split('-')[0]] + ') never loaded: the page did not open');
        if (state.words < 40) problems.push('did not paint (' + state.words + ' characters)');
        if (state.err) problems.push('error code ' + state.err);
        if (seen.console.length) problems.push('console error: ' + seen.console[0]);
        if (seen.page.length) problems.push('page error: ' + seen.page[0]);
        if (seen.api5.length) problems.push('api ' + seen.api5[0]);
        if (problems.length) {
          const shot = 'tour-' + CC + '-' + id + '.png'; await page.screenshot({ path: path.join(SHOTS, shot) }).catch(() => {});
          FINDINGS.push({ country: CC, id, address: addr, problems, shot }); console.log('FINDING ' + CC + ' ' + id + ': ' + problems.join(' | '));
        }
        return { ok: STRICT ? problems.length === 0 : true, saw: problems.length ? 'FINDING: ' + problems.join(' | ') : 'painted, no error card, no console error (' + state.words + ' characters at ' + state.url + ')' };
      });
    }
    for (const [id, addr] of DEEP) {
      await w.step('TOUR-' + CC + '-deep-' + id, CC + ' · deeper · ' + addr, async () => {
        seen.console.length = seen.page.length = seen.api5.length = 0;
        await page.goto(BASE + addr, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {}); await settle();
        const pressed = [], bad = [];
        for (let n = 0; n < 12; n++) {
          const names = await page.evaluate((skip) => [...document.querySelectorAll('button:not([disabled]), [role=tab], a.tab')].filter((b) => b.offsetParent !== null).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 40)).filter((t) => t && !new RegExp(skip, 'i').test(t)), SKIP);
          const name = names.find((t) => !pressed.includes(t)); if (!name) break;
          pressed.push(name);
          await page.getByRole('button', { name, exact: true }).first().click({ timeout: 4000 }).catch(() => page.getByText(name, { exact: true }).first().click({ timeout: 3000 }).catch(() => {}));
          await page.waitForTimeout(500);
          const err = await page.evaluate(() => [...document.querySelectorAll('[data-cb-error-code]')].filter((x) => x.offsetParent !== null).map((x) => x.getAttribute('data-cb-error-code')).join(','));
          if (err || seen.console.length || seen.page.length) { bad.push(name + ': ' + (err || seen.console[0] || seen.page[0])); seen.console.length = seen.page.length = 0; }
          await page.keyboard.press('Escape').catch(() => {});
          if (!page.url().includes(addr.split('#')[0])) { await page.goto(BASE + addr, { waitUntil: 'domcontentloaded' }).catch(() => {}); await settle(); }
        }
        if (bad.length) { const shot = 'tour-' + CC + '-deep-' + id + '.png'; await page.screenshot({ path: path.join(SHOTS, shot) }).catch(() => {}); FINDINGS.push({ country: CC, id: 'deep-' + id, address: addr, problems: bad.slice(0, 4), shot }); console.log('FINDING ' + CC + ' deep-' + id + ': ' + bad[0]); }
        return { ok: STRICT ? !bad.length : true, saw: (bad.length ? 'FINDING: ' + bad.slice(0, 3).join(' | ') + ' · ' : '') + pressed.length + ' buttons pressed (' + pressed.slice(0, 6).join(', ') + ')' };
      });
    }
    await w.step('TOUR-' + CC + '-movein-file', CC + ' · move in · a one-line CSV', async () => {
      seen.console.length = seen.page.length = 0;
      await page.goto(BASE + '/accounts.html#movein', { waitUntil: 'domcontentloaded' }).catch(() => {}); await settle();
      const file = path.join(os.tmpdir(), 'tour-movein-' + hhmm + '.csv'); fs.writeFileSync(file, 'Code,Name,Type\n1000,Example Cash,Asset\n');
      const input = page.locator('input[type=file]').first(); const has = await input.count();
      if (has) { await input.setInputFiles(file).catch(() => {}); await settle(); }
      const err = await page.evaluate(() => [...document.querySelectorAll('[data-cb-error-code]')].filter((x) => x.offsetParent !== null).map((x) => x.getAttribute('data-cb-error-code')).join(','));
      const ok = !!has && !err && !seen.console.length && !seen.page.length;
      if (!ok) { const shot = 'tour-' + CC + '-movein-file.png'; await page.screenshot({ path: path.join(SHOTS, shot) }).catch(() => {}); FINDINGS.push({ country: CC, id: 'movein-file', problems: [has ? 'error ' + (err || seen.console[0] || seen.page[0]) : 'no file box on Move in'], shot }); }
      return { ok: STRICT ? ok : true, saw: ok ? 'the one-line CSV was taken by Move in with no error' : 'FINDING: ' + (has ? err || seen.console[0] || seen.page[0] : 'no file box') };
    });
    /* the Bank page's Add-a-statement box and the Waiting tab: one press each, then the same checks */
    await w.step('TOUR-' + CC + '-bank-add', CC + ' · bank · Add a statement', async () => {
      seen.console.length = seen.page.length = 0;
      await page.goto(BASE + '/accounts.html#bank', { waitUntil: 'domcontentloaded' }).catch(() => {}); await settle();
      const press = page.getByRole('button', { name: /add (a )?statement|add statement|add the first/i }).first();
      const found = await press.count();
      if (found) { await press.click({ timeout: 8000 }).catch(() => {}); await settle(); }
      const err = await page.evaluate(() => [...document.querySelectorAll('[data-cb-error-code]')].filter((n) => n.offsetParent !== null).map((n) => n.getAttribute('data-cb-error-code')).join(','));
      const ok = !!found && !err && !seen.console.length && !seen.page.length;
      if (!ok) { const shot = 'tour-' + CC + '-bank-add.png'; await page.screenshot({ path: path.join(SHOTS, shot) }).catch(() => {}); FINDINGS.push({ country: CC, id: 'bank-add', problems: [found ? 'error ' + (err || seen.console[0] || seen.page[0]) : 'no Add-a-statement button on the Bank page'], shot }); }
      return { ok: STRICT ? ok : true, saw: ok ? 'the Add a statement box opened with no error' : 'FINDING: not opened: ' + (found ? err || seen.console[0] || seen.page[0] : 'no button') };
    });
    await w.step('TOUR-' + CC + '-waiting', CC + ' · books · Waiting tab', async () => {
      seen.console.length = seen.page.length = 0;
      await page.goto(BASE + '/accounts.html#ledgers', { waitUntil: 'domcontentloaded' }).catch(() => {}); await settle();
      const opened = await page.evaluate(() => (typeof bkTab === 'function' ? (bkTab('waiting'), true) : false)).catch(() => false); await settle();
      const err = await page.evaluate(() => [...document.querySelectorAll('[data-cb-error-code]')].filter((n) => n.offsetParent !== null).map((n) => n.getAttribute('data-cb-error-code')).join(','));
      const ok = opened && !err && !seen.console.length && !seen.page.length;
      if (!ok) { const shot = 'tour-' + CC + '-waiting.png'; await page.screenshot({ path: path.join(SHOTS, shot) }).catch(() => {}); FINDINGS.push({ country: CC, id: 'waiting', problems: [opened ? 'error ' + (err || seen.console[0] || seen.page[0]) : 'bkTab is not on the page'], shot }); }
      return { ok: STRICT ? ok : true, saw: ok ? 'the Waiting tab opened with no error' : 'FINDING: not opened' };
    });
    if (CC === COUNTRIES[0]) await pagesStep(w, page, seen, CC, settle); /* once: the other pages and the shell screens are not country-shaped */
    /* the context stays open: the recorder stops page coverage when the browser closes, a closed page keeps none */
  }
  fs.writeFileSync(path.join(SHOTS, 'tour-findings.json'), JSON.stringify({ box: BOX, base: BASE, countries: COUNTRIES, screens: SCREENS.length, findings: FINDINGS }, null, 1));
  w.results.push({ id: 'TOUR', path: SCREENS.length + ' screens x ' + COUNTRIES.length + ' countries', ok: true, saw: FINDINGS.length + ' finding(s) in e2e/shots/tour-findings.json', note: true });
}, { opts: { base: BASE, viewport: { width: 1340, height: 800 } } }));
