#!/usr/bin/env node
/* signed-out-alone.cjs — requirement 23 (the owner, 27 Dec, network.html signed out: "it is having network in the left side panel, that is why i was confused").
 * Proves (exit 1 on any failure), for each page: signed out, the page holds NO menu entry at all (not only hidden), no section name, no switcher,
 * no kept practice hint painted, no second "Sign in above" block, one sign-in window; the same after a 401 on an open page.
 * Signed in, the three pages with a menu written in their own html get it back.
 * Stand-in API inside the page (ctx.route); nothing reaches a live server. */
'use strict';
const PAGES = [
  '/network.html', '/catalogue.html', '/operations.html', '/tasks.html', '/employees.html', '/settings.html',
  '/accounts.html', '/crm.html', '/finance.html', '/know-your-business.html', '/authority-forms.html'
];
/* the menu entries, wherever a page writes them */
const ENTRIES = '#nav a, #nav button, #nav .nav-group, .nav-btn[data-sec], [data-testid="skel-side"]';
const NAMES = '#side .brand-name, [data-testid="shell-switcher"], [data-testid="shell-screen-id"]';

(async () => {
  const out = { pass: 0, fail: 0 };
  const ok = (condition, words) => { if (condition) out.pass++; else out.fail++; console.log((condition ? '  ok  ' : '  XX  ') + words); };
  const { chromium } = require('@playwright/test');
  const { serve } = require('./lib/serve.cjs');
  const web = await serve(), browser = await chromium.launch();
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const TOKEN = b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-so', identity_type: 'entity', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.x';
  const SESSION = JSON.stringify({ token: TOKEN, role: 'entity', name: 'Priya', entity: 'Curlew Bay Trading', bridgeId: 'CBTEST1234' });

  async function open(width, file, stored, status) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: 'block' });
    await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
    await context.route('**/api/**', (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error: 'stand-in' }) }));
    await context.addInitScript(([session]) => {
      localStorage.setItem('cb_api_base', location.origin);
      localStorage.setItem('cb_practice_hint', '1:aaaaaaaaaaaa');
      if (session && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.setItem('cb_sess', session); }
    }, [stored]);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', (failure) => errors.push(String(failure.message)));
    await page.goto(web.url(file + '?api=' + encodeURIComponent(web.url(''))));
    await page.waitForTimeout(1500);
    return { context, page, errors };
  }
  async function alone(file, width, stored, status, how) {
    const { context, page, errors } = await open(width, file, stored, status);
    const label = file + ' @' + width + ' · ' + how;
    const found = await page.evaluate(([entries, names]) => ({
      entries: document.querySelectorAll(entries).length,
      names: Array.from(document.querySelectorAll(names)).map((node) => node.textContent.trim()).filter(Boolean),
      windows: document.querySelectorAll('[data-testid="signin-window"]').length,
      text: document.body.innerText
    }), [ENTRIES, NAMES]);
    ok(found.entries === 0, label + ' · no menu entry in the page (' + found.entries + ')');
    ok(found.names.length === 0, label + ' · no section name (' + found.names.join(', ') + ')');
    ok(found.windows === 1, label + ' · one sign-in window (' + found.windows + ')');
    ok(!/Sign in above|Curlew Bay|Priya|Your practice/.test(found.text), label + ' · no second block, no kept name');
    ok(errors.length === 0, label + ' · no script errors' + (errors.length ? ' — ' + errors[0] : ''));
    await context.close();
  }
  try {
    for (const file of PAGES) {
      for (const width of [1366, 390]) await alone(file, width, null, 404, 'signed out');
    }
    for (const file of ['/network.html', '/accounts.html', '/crm.html', '/finance.html']) {
      await alone(file, 1366, SESSION, 401, 'after a 401');
    }
    for (const file of ['/accounts.html', '/crm.html', '/finance.html']) {
      const { context, page } = await open(1366, file, SESSION, 404);
      ok(await page.evaluate(() => !!document.querySelector('#side .brand-name') && document.querySelector('#side').style.display === ''), file + ' · signed in · its side menu is there');
      await context.close();
    }
  } finally {
    await browser.close();
    web.srv.close();
  }
  console.log('\n  signed-out-alone: ' + out.pass + ' passed, ' + out.fail + ' failed');
  process.exit(out.fail ? 1 : 0);
})().catch((failure) => { console.error(failure); process.exit(1); });
