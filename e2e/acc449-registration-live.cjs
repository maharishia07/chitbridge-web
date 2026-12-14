/* acc449-registration-live.cjs - ACC-449 page half, the LOOKS: a firm seat reads the client's tax registration in the band of the client's books, against a REAL api (a SIT box's own api levelled to
 * api f4b467afc or later; seed: toolset/in-income-rig/firm-seed.cjs). env: API (the box host), SHOP (the cases json firm-seed wrote), OUT, CB_DEVICE_ID.
 * Per case (adviser and auditor, an India and an Australia client, and a client that gave no grant) and per viewport (1366x768 and 390x844): the band says the registration in words, holds no control and
 * no link, the api answer is cut to country / tax / asked, a write with the client's header is refused, the client without a grant is refused in place and says nothing of its registration. Shots into OUT.
 * Never production: lib/live-harbour.cjs refuses it. */
'use strict';
const { chromium } = require('@playwright/test'),
  fs = require('fs'),
  path = require('path');
const L = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || 'e2e/shots',
  cases = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')).cases;
const VIEWS = [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]];
let pass = 0,
  fail = 0;
const ok = (cond, message) => {
  if (cond) {
    pass++;
    console.log('  ok  ' + message);
  } else {
    fail++;
    console.log('  XX  ' + message);
  }
};
const slug = (text) => text.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
/** the api's own answer to the firm's call, with the client's header */
async function firmCall(testCase, method, body) {
  const res = await fetch(process.env.API + '/api/governance/country-setup', {
    method,
    headers: { authorization: 'Bearer ' + testCase.token, 'content-type': 'application/json', 'x-device-id': process.env.CB_DEVICE_ID || 'sitfull-device-0001', 'x-books-for': testCase.acting, 'x-books-role': testCase.role },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { base } = await L.serve(),
    browser = await chromium.launch();
  for (const testCase of cases) {
    console.log('=== ' + testCase.name);
    const read = await firmCall(testCase, 'GET'),
      write = await firmCall(testCase, 'PUT', { country: testCase.country });
    if (testCase.refused) {
      ok(read.status === 403 && /BOOKS_GRANT/.test((read.body && read.body.code) || ''), 'no grant: the read is refused (' + read.status + ' ' + ((read.body && read.body.code) || '') + ')');
      ok(!JSON.stringify(read.body).includes(String(testCase.number)), 'no grant: the refusal does not name the client\'s registration number');
    } else {
      const keys = Object.keys(read.body || {}).sort().join(',');
      ok(read.status === 200 && /^(asked,)?country,tax$|^asked,country,tax$/.test(keys), 'the api answer is cut to country, tax, asked: ' + keys);
      ok(read.body && read.body.tax && read.body.tax.number === testCase.number, 'the answer carries the registration number as held');
      ok(write.status === 403 && /BOOKS_FOR_READ_ONLY|BOOKS_FOR_NOT_HERE/.test((write.body && write.body.code) || ''), 'a write with the client header is refused (' + write.status + ' ' + ((write.body && write.body.code) || '') + ')');
    }
    for (const [label, viewport] of VIEWS) {
      const target = '/accounts.html?acting=' + testCase.acting + '&role=' + testCase.role + (testCase.role === 'auditor' ? '#bank' : '#daybook');
      const { ctx, page } = await L.open(browser, base, testCase.token, viewport, 'Rig firm', target, '[data-testid="ba-band"], [data-testid="acting-refused"]');
      const thrown = [];
      page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
      await page.waitForTimeout(testCase.refused ? 3000 : 1000);
      if (testCase.refused) {
        ok((await page.locator('[data-testid="acting-refused"]').count()) > 0, label + ': refused in place');
        ok((await page.locator('[data-testid="ba-registration"]').count()) === 0, label + ': no registration chip for a client that gave no grant');
        ok(!(await page.locator('body').innerText()).includes(String(testCase.number)), label + ': the page does not show the client\'s number');
      } else {
        const chip = page.locator('[data-testid="ba-registration"]');
        await chip.waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
        await page.waitForFunction(() => { const node = document.querySelector('[data-testid="ba-registration"]'); return node && node.textContent.length > 0; }, null, { timeout: 20000 }).catch(() => {});
        const text = (await chip.first().textContent().catch(() => '')) || '';
        console.log('  .. ' + label + ' chip :: ' + text);
        const tail = testCase.basis === 'accrual' ? ' · accrual basis' : testCase.country === 'AU' ? ' · basis not known' : ''; /* India has one basis: no basis is asked there */
        ok(text.indexOf('Tax registered · ') === 0 && text.endsWith(' ' + testCase.number + tail), label + ': the band says registered, the number, and the basis only where the country has the choice');
        ok((await chip.first().locator('button, a, input, select, [onclick]').count()) === 0, label + ': the chip holds no control and no link');
        ok(!/undefined|null|\bNaN\b/.test(text), label + ': no raw value in the words');
        ok((await page.locator('#ba_band [data-cb-error-code]').count()) === 0, label + ': no refusal shown in the band');
        const box = await chip.first().boundingBox();
        ok(!!box && box.x >= 0 && box.x + box.width <= viewport.width + 1, label + ': the chip fits the screen width');
      }
      await page.screenshot({ path: path.join(OUT, slug(testCase.name) + '-' + label + '.png') });
      ok(thrown.length === 0, label + ': no page error' + (thrown.length ? ': ' + thrown[0] : ''));
      await ctx.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
      await ctx.close();
    }
  }
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => {
  console.log('ERR ' + failure.stack);
  process.exit(1);
});
