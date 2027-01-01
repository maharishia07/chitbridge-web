/* e2e/books-start-live.cjs - the Switch on box in a real browser against a real api on a SIT box (walk W2-70, W2-74). Not named walk-: GitHub's runner has no api and no SHOPS, so run-shard leaves it; run by hand on a booked box.
 * W2-74: a day before the books' first year, and a day that does not exist, are refused AT THE DAY FIELD, what was typed stays, the books stay off; a good day is the stored day.
 * W2-70: a shop with no Country setup sees what is still to do at once; nothing spins.
 * env: API (loopback), OUT, SHOPS (json { ready, bare }: tokens made by the walk's own api), CB_DEVICE_ID. Never production (e2e/lib/live-harbour.cjs refuses it). */
'use strict';
const fs = require('fs');
const { chromium } = require('@playwright/test');
const { serve, open, call } = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || '.';
const shops = JSON.parse(fs.readFileSync(process.env.SHOPS, 'utf8'));
let bad = 0;
const check = (name, pass, seen) => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + ' · ' + seen); };
const DAY = '[data-testid="ledger-start-date"]', OK = '[data-testid="confirm-ok"]', BOX = '[data-testid="confirm"]', ON = '[data-testid="acc-switch-on"]';
const books = async (token) => (await call('GET', '/api/books/backfill', token)).body;

(async () => {
  const { srv, base } = await serve();
  const browser = await chromium.launch();
  const size = { width: 1366, height: 800 };
  try {
    const ready = await open(browser, base, shops.ready, size, 'Harbour Lane Repairs', '/accounts.html', ON);
    const page = ready.page;
    const press = async (typed, shot) => {
      if (!(await page.locator(BOX).count())) await page.click(ON);
      await page.waitForSelector(DAY);
      await page.fill(DAY, typed);
      await page.click(OK);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: OUT + '/' + shot + '.png' });
      const shown = (await page.locator(BOX).count()) ? await page.textContent(BOX) : '';
      const held = (await page.locator(DAY).count()) ? await page.$eval(DAY, (el) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get.call(el)) : '';
      return { shown: shown.replace(/\s+/g, ' '), held };
    };
    for (const [typed, words, shot, kept] of [['30/06/2026', 'cannot start before', 'w2-74-last-year', '30 Jun 2026'], ['31/02/2027', 'not a day', 'w2-74-no-such-day', '31/02/2027']]) {
      const seen = await press(typed, shot);
      const stored = await books(shops.ready);
      check(typed + ' is refused at the field, the day typed stays, books off', seen.shown.includes(words) && seen.held === kept && !stored.enabled, 'box "' + seen.shown.slice(0, 220) + '" · field "' + seen.held + '" · enabled ' + stored.enabled);
    }
    await page.click('[data-testid="confirm-cancel"]');
    const first = await press('31/02/2027', 'w2-74-first-thing-typed'); /* an untouched box: the unreadable day must not become "today" */
    check('31/02/2027 typed into a fresh box does not open the books from today', first.shown.includes('not a day') && !(await books(shops.ready)).enabled, 'box "' + first.shown.slice(0, 220) + '"');
    await page.click('[data-testid="confirm-cancel"]');
    await press('01/12/2026', 'w2-74-good-day');
    const stored = await books(shops.ready);
    check('01/12/2026 switches on and is the stored day', stored.enabled && stored.start_day === '2026-12-01', 'enabled ' + stored.enabled + ' · start_day ' + stored.start_day);
    await page.goto(base + '/accounts.html#accounts', { waitUntil: 'domcontentloaded' });
    const line = await page.waitForSelector('[data-testid="biz-books-start"] >> text=Your books start on', { timeout: 20000 }).then((el) => el.textContent(), () => '');
    await page.screenshot({ path: OUT + '/w2-75-start-line.png' });
    check('the start day is shown under Setup', !!line, line || 'no line');
    await ready.ctx.close();

    const began = Date.now(); // clock-ok: how long the page took, a duration and no day
    const bare = await open(browser, base, shops.bare, size, 'Bare Shop', '/accounts.html', '[data-testid="acc-switch-why"], ' + ON);
    await bare.page.waitForTimeout(1500);
    const took = Date.now() - began; // clock-ok: the same duration
    const greyed = await bare.page.$eval(ON, (el) => el.disabled).catch(() => null);
    const body = (await bare.page.textContent('body')).replace(/\s+/g, ' ');
    await bare.page.screenshot({ path: OUT + '/w2-70-no-setup.png' });
    check('no Country setup: what is to do is shown at once, nothing spins', greyed === true && !/Working…|Reading data/.test(await bare.page.innerText('body')), 'button disabled ' + greyed + ' · ' + took + ' ms · ' + body.slice(body.indexOf('Before your books'), body.indexOf('Before your books') + 220));
    console.log('page errors: ' + JSON.stringify(bare.page.__threw.slice(0, 6)));
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(bad ? 'RED ' + bad : 'GREEN');
  process.exit(bad ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
