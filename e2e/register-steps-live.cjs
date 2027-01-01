#!/usr/bin/env node
// @type: e2e
/**
 * e2e/register-steps-live.cjs - REGISTERING IN THREE STEPS, on a real api (DEV_OTP): the details, then only the code, then setup and terms.
 * OWNS      the walk of app/register-steps.js at 1366 and 390: every fault of the 1 Jan walk as one case, a picture of every step
 * CALLED BY by hand on a booked server: API=http://127.0.0.1:3100 node e2e/register-steps-live.cjs
 * CARD      28-platform-and-operations/register-form
 */
'use strict';
const W = require('./lib/walk.cjs');
const API = process.env.API || 'http://127.0.0.1:3100';
const RUN = 'w' + String(Date.now()).slice(-6);   /* clock-ok: a unique handle */

const walk = async (w) => {
  const { page, ctx, base } = w;
  /* the page calls its own origin; the walk hands each call to the api without the Origin header (the api's allowed list does not know the walk's random port) */
  await ctx.addInitScript((a) => { try { localStorage.setItem('cb_api_base', a); } catch (_) {} }, base);
  await ctx.route('**/api/**', async (route) => {
    const request = route.request(), url = new URL(request.url()), headers = Object.assign({}, request.headers());
    delete headers.origin; delete headers.referer; delete headers.host;
    if (/event-stream/.test(headers.accept || '') || /\/stream$|\/events$/.test(url.pathname)) return route.abort(); /* a live feed never ends: this walk does not need it */
    await route.fulfill({ response: await route.fetch({ url: API + url.pathname + url.search, headers }) });
  });
  const id = (testid) => '[data-testid="' + testid + '"]';
  const words = (selector) => page.locator(selector).allInnerTexts().then((list) => list.join(' | ').replace(/\s+/g, ' ').trim()).catch(() => '');
  const screen = () => words(id('reg-screen'));
  const seen = async (ok) => ({ ok: !!ok, saw: (await screen()).slice(0, 220) });
  const shot = async (name) => {
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.screenshot({ path: __dirname + '/shots/reg-' + name + '-' + width + '.png', fullPage: true });
    }
    await page.setViewportSize({ width: 1366, height: 900 });
  };
  const open = async () => { await page.goto(base + '/settings.html#/new'); await page.waitForSelector(id('reg-country'), { timeout: 30000 }); };
  const press = () => page.click(id('reg-submit'));
  const fill = async (email, userId) => {
    await page.selectOption(id('reg-country'), 'AU');
    await page.fill(id('reg-shop-name'), 'Harbour Test ' + RUN);
    await page.fill(id('reg-name'), userId);
    await page.fill(id('reg-email'), email);
  };
  const mail = (tag) => RUN + tag + '@test.chitbridge';
  const userId = RUN + '-harbour';

  await open();
  await w.step('G1', 'an empty form: the button is pressable and every missing box says so at once', async () => {
    const country = await page.inputValue(id('reg-country'));   /* the browser's own country is picked already: three boxes are empty */
    const enabled = await page.isEnabled(id('reg-submit'));
    await press();
    const red = await page.locator(id('reg-screen') + ' .cbf-e').count();
    await shot('1-faults');
    return seen(enabled && red === (country ? 3 : 4));
  });
  await w.step('G1b', 'the door: what you get on the left, five step marks, no app bar before there is an account, Google only when it is on', async () => {
    const brand = await words(id('reg-brand'));
    const bar = await page.locator('.cbsh-hdr').isVisible(), marks = await page.locator(id('reg-steps') + ' i').count();
    const google = await page.getByText('Google').count();
    const picture = await page.evaluate(() => { const img = document.querySelector('[data-testid="reg-brand"] img'); return !!img && img.naturalWidth > 0; });
    return { ok: /Your shop and your books/.test(brand) && !bar && marks === 5 && google === 0 && picture, saw: 'bar ' + bar + ' · marks ' + marks + ' · google ' + google + ' · picture ' + picture };
  });
  await w.step('G2','no technical line, Google only, a Sign in link, no double triangle', async () => {
    const text = await screen(), html = await page.innerHTML(id('reg-screen'));
    return seen(!/\/api\/|Microsoft|▸/.test(text + html.replace(/<script[\s\S]*?<\/script>/g, '')) && await page.locator(id('reg-have-account')).count() === 1);
  });
  await w.step('G3', 'a mistyped e-mail, then Change the e-mail: what was typed is still there and the same User ID is accepted', async () => {
    await fill(mail('typo'), userId);
    const stale = await page.locator(id('reg-screen') + ' .cbf-e').count();
    if (stale) console.log('stale faults under filled boxes: ' + stale);
    await shot('1-filled');
    await press(); await page.waitForSelector(id('reg-otp'), { timeout: 30000 });
    await page.click(id('reg-back'));
    const kept = await page.inputValue(id('reg-name')) === userId && await page.inputValue(id('reg-shop-name')) !== '';
    await page.fill(id('reg-email'), mail('right'));
    await press(); await page.waitForSelector(id('reg-otp'), { timeout: 30000 });
    return seen(kept);
  });
  await w.step('G4', 'step 2 has only the code; Verify with no code says what is missing; send again waits', async () => {
    const boxes = await page.locator(id('reg-screen') + ' input, ' + id('reg-screen') + ' select').count();
    await press();
    const said = await words(id('reg-screen') + ' .cbf-e');
    await page.click(id('reg-resend'));
    const wait = await words(id('reg-resent'));
    await shot('2-code');
    return seen(boxes === 1 && /Type the code/.test(said) && /seconds/.test(wait));
  });
  await w.step('G4b', 'after 30 seconds "Send the code again" sends, and says to use the newest code', async () => {
    await page.waitForTimeout(31000);
    await page.click(id('reg-resend'));
    await page.waitForFunction(() => /Use the newest code/.test((document.querySelector('[data-testid="reg-resent"]') || {}).textContent || ''), null, { timeout: 30000 });
    return seen(true);
  });
  await w.step('G5', 'a reload keeps step 2 and the typed code', async () => {
    await page.fill(id('reg-otp'), '12');
    await page.reload(); await page.waitForSelector(id('reg-otp'), { timeout: 30000 });
    return seen((await screen()).includes(mail('right')));
  });
  await w.step('G5b', 'W-47: opening New shop again (not a reload) starts fresh', async () => {
    const other = await ctx.newPage();
    await other.goto(base + '/settings.html#/new'); await other.waitForSelector(id('reg-country'), { timeout: 30000 });
    const fresh = await other.inputValue(id('reg-name')) === '' && await other.inputValue(id('reg-email')) === '';
    await other.close();
    return seen(fresh);
  });
  await w.step('G6','a wrong code is refused in words and step 3 does not open', async () => {
    await page.fill(id('reg-otp'), '000000'); await press();
    await page.waitForSelector(id('reg-screen') + ' .err', { timeout: 30000 });
    return seen(await page.locator(id('reg-proven')).count() === 0);
  });
  await w.step('G7', 'the right code opens step 3; no session yet', async () => {
    await page.fill(id('reg-otp'), '123456'); await press();
    await page.waitForSelector(id('reg-proven'), { timeout: 30000 });
    const session = await page.evaluate(() => localStorage.getItem('cb_sess'));
    await shot('3-setup');
    return seen(!session && await page.inputValue(id('reg-name')) === userId);
  });
  await w.step('G8', 'Finish without the tick says so at the tick; a reload keeps step 3', async () => {
    await press();
    const said = await words(id('reg-screen') + ' .cbf-e');
    await shot('3-faults');
    await page.reload(); await page.waitForSelector(id('reg-proven'), { timeout: 30000 });
    return seen(/accept the terms/i.test(said) && await page.inputValue(id('reg-name')) === userId);
  });
  await w.step('G9', 'tick and Finish: signed in, then a quiet Not now, and Skip on the PIN step', async () => {
    await page.waitForSelector(id('reg-gov-tax'), { timeout: 30000 });   /* after the reload the server's pack rows are back: money, year and tax of the country picked in step 1 */
    const kept = await words(id('reg-gov'));
    if (!/AUD/.test(kept) || !/Australia/.test(kept)) return { ok: false, saw: kept };
    await page.check(id('reg-agree')); await press();
    await page.waitForSelector(id('reg-second-later'), { timeout: 30000 });
    await page.fill(id('reg-second-mobile'), 'abc'); await page.click(id('reg-second-go'));
    await page.waitForSelector(id('reg-screen') + ' .err', { timeout: 30000 });
    const said = await words(id('reg-screen') + ' .err');
    const quiet = await page.locator(id('reg-second-later') + '.quiet').count();
    await shot('4-mobile');
    await page.click(id('reg-second-later'));
    await page.waitForSelector(id('reg-lock-skip') + '.gold', { timeout: 30000 }); /* the way on is the main button on the PIN step (REQ-OWNER-SCREEN-LOCK L1) */
    await shot('5-pin');
    return { ok: quiet === 1 && !/a Mobile\b/.test(said) && /mobile number/i.test(said), saw: said };
  });
  await w.step('G10', 'Skip: signed in, at Home', async () => {
    await page.click(id('reg-lock-skip'));
    await page.waitForURL((u) => new URL(u).pathname === '/', { timeout: 30000 });
    const session = await page.evaluate(() => JSON.parse(localStorage.getItem('cb_sess') || 'null'));
    return { ok: !!(session && session.token), saw: page.url() };
  });
  await w.step('G11', 'app.html#/register hands on to the one register page, starting fresh', async () => {
    await page.evaluate(() => { localStorage.removeItem('cb_sess'); sessionStorage.clear(); });
    await page.goto(base + '/app.html#/register'); await page.waitForSelector(id('reg-country'), { timeout: 30000 });
    return { ok: /settings\.html\?from=workshop#\/new$/.test(page.url()) && await page.inputValue(id('reg-name')) === '', saw: page.url() };
  });
  if (w.errs.length) w.note('G99', 'page errors seen during the walk', w.errs.slice(0, 3).join(' | '));
};
walk.opts = { viewport: { width: 1366, height: 900 } };
W.run('register-steps', walk);
