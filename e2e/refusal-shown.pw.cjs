'use strict';
/* e2e/refusal-shown.pw.cjs — laneRefusalShown proof, in the browser: a firm's practice-door refusal and a grant-screen refusal must SHOW their register code.
   OWNS     two real screens, each shown the api's problem answer for its call (the box's api answers are replaced on the wire with the same shape the api sends: status, code, detail, hint):
            (1) Home for a login known as a firm (cb_practice_hint): GET /api/books-grants/practice refused 403 BOOKS_GRANT_NOT_FOR_YOU,
            (2) My network > Who can see my books: GET /api/books-grants refused 403 BOOKS_GRANT_NOT_FOR_YOU.
            Prints one line each: whether a node carries data-cb-error-code, its code, the words, and whether the screen drew the empty state; a screenshot of each.
   CALLED BY by hand on a booked SIT box, in the playwright image on the browser host (not CI): env BASE (the box's web), TOKEN_FILE, DEVICE, OUT (screenshot dir). Output on stdout.
   FLOW     red = the box on web develop (no code on the screen) · green = the box on the PR branch (the register code and the server's sentence).
   CARD     29-qa-test-tooling-ux-locale-and-design-system */
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE, TOKEN = fs.readFileSync(process.env.TOKEN_FILE, 'utf8').trim(), DEVICE = process.env.DEVICE || 'refusal-dev', OUT = process.env.OUT || '/tmp';
const REFUSAL = { type: 'about:blank', title: 'Forbidden', status: 403, code: 'BOOKS_GRANT_NOT_FOR_YOU', detail: 'Your role cannot open other businesses books.', hint: 'Ask the partner to change your role.', message: 'Your role cannot open other businesses books.' };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.addInitScript(([token, device]) => {
    try {
      localStorage.setItem('cb_device_id', device);
      localStorage.setItem('cb_sess', JSON.stringify({ token: token }));
      localStorage.setItem('cb_practice_hint', '1:' + token.slice(-12)); /* a login the page knows as a firm */
    } catch (failure) { /* a page that cannot store: the lines below say so */ }
  }, [TOKEN, DEVICE]);
  const refuse = (route) => route.fulfill({ status: 403, contentType: 'application/problem+json', body: JSON.stringify(REFUSAL) });
  await page.route(/\/api\/books-grants\/practice(\?.*)?$/, refuse);
  await page.route(/\/api\/books-grants(\?.*)?$/, (route) => (route.request().method() === 'GET' ? refuse(route) : route.continue()));
  const seen = async (label, shot) => {
    const report = await page.evaluate(() => {
      const carrier = document.querySelector('[data-cb-error-code]:not([data-cb-error-code=""])');
      return { code: carrier ? carrier.getAttribute('data-cb-error-code') : null, words: carrier ? (carrier.textContent || '').trim().slice(0, 120) : null, practiceFrame: !!document.querySelector('[data-testid="practice-failed"], [data-testid="read-failed"]'), practiceDrawn: !!document.querySelector('#bp_practice') };
    });
    await page.screenshot({ path: OUT + '/' + shot + '.png' });
    console.log(label, JSON.stringify(report));
  };
  await page.goto(BASE + '/app.html', { waitUntil: 'load' });
  await page.waitForTimeout(7000);
  await seen('PRACTICE-DOOR', 'practice-door');
  await page.goto(BASE + '/network.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  const door = page.locator('[data-testid="nw-books-door"]');
  console.log('GRANT-DOOR', (await door.count()) ? 'found' : 'missing');
  if (await door.count()) { await door.first().click(); await page.waitForTimeout(3500); }
  await seen('GRANT-SCREEN', 'grant-screen');
  await browser.close();
})();
