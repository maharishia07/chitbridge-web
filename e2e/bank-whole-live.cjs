/* bank-whole-live.cjs - the whole Bank path in one go on a filled shop (switch bankflow,addbank): open Bank, add a statement, the account is found, answer the lines, back to Bank.
 * env: SHOP (json from seed.cjs), API, OUT. The shop it leaves behind is the one a person is shown.
 * HAND  Business bank account (••4417): 7 lines. In 5,200.00 + 1,150.00 = 6,350.00, out 1,800.00 + 420.00 + 260.00 + 95.00 + 15.00 = 2,590.00, closing 3,760.00. Nothing answered: books 0.00, difference 3,760.00.
 *       Savings account (••9032): 1 line in 4.20. Business card (••6620): no statement at first: "1 without a statement".
 *       Then the card's statement is added: 3 lines out, 88.00 + 132.00 + 47.50 = 267.50 (closing -267.50). All three answered with one account and accepted: books -267.50, difference "agrees", "done".
 *       So lines to answer: 8 before, 11 with the card's statement in, 8 after.
 * CALLED BY a SIT box (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP) { console.log('SKIP: SHOP (a json with token) is not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots', shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const DEVICE = process.env.CB_DEVICE_ID || 'sitfull-device-0001';
async function call(route, body) {
  const res = await fetch(process.env.API + route, { method: body ? 'POST' : 'GET', headers: Object.assign({ authorization: 'Bearer ' + shop.token, 'x-device-id': DEVICE }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
/* DEMO=1: the shop a person is shown, with balances brought in (Everyday 8,000.00 held, Savings 2,000.00 held, the card 500.00 owed), so the books are not 0.00; no presses at the end. SHOPNAME names it. */
const DEMO = process.env.DEMO === '1', SHOPNAME = process.env.SHOPNAME || 'Rig Australia shop';
const START = DEMO ? { '06200012344417': 8000, '06200055559032': 2000, '45640000006620': -500 } : {};
const csv = (digits, rows) => {
  let balance = START[digits] || 0;
  const lines = rows.map(([day, words, out, into]) => {
    balance += into - out;
    return [day, words, out ? out.toFixed(2) : '', into ? into.toFixed(2) : '', balance.toFixed(2)].join(',');
  });
  return 'Account No: ' + digits + '\nDate,Description,Debit,Credit,Balance\n' + lines.join('\n') + '\n';
};
const EVERYDAY = csv('06200012344417', [['02/11/2026', 'DAY SALES DEPOSIT', 0, 5200], ['04/11/2026', 'MURRAY RENT', 1800, 0], ['09/11/2026', 'PAPERCO STATIONERS', 420, 0], ['12/11/2026', 'HARBOUR TILES', 0, 1150],
  ['17/11/2026', 'WATTLE COURIER CO', 260, 0], ['23/11/2026', 'KETTLE LANE CLEANING', 95, 0], ['30/11/2026', 'ACCOUNT FEE', 15, 0]]);
const SAVINGS = csv('06200055559032', [['30/11/2026', 'INTEREST', 0, 4.2]]);
const CARD = csv('45640000006620', [['06/11/2026', 'ORCHARD FUEL', 88, 0], ['13/11/2026', 'BLUE GUM PACKAGING', 132, 0], ['20/11/2026', 'ORCHARD FUEL', 47.5, 0]]);
/** the shop's own bank account and two more beside it, each with its last four digits kept */
async function accounts() {
  const list = async () => (await call('/api/books/accounts')).body.accounts || [];
  const main = (await list()).filter((one) => one.role === 'bank')[0];
  for (const name of ['Savings account', 'Business card']) {
    const made = await call('/api/books/accounts', { name, parent_code: main.parent_code });
    if (made.status >= 300) console.log('  .. ' + name + ' refused ' + made.status + ' ' + JSON.stringify(made.body).slice(0, 200));
  }
  const all = await list(), named = (name) => all.filter((one) => one.name === name)[0];
  const three = [main, named('Savings account'), named('Business card')];
  for (const [at, last4] of [[0, '4417'], [1, '9032'], [2, '6620']]) {
    const kept = await call('/api/books/bank/last4', { account_id: three[at].account_id, last4 });
    ok(kept.status === 200, three[at].name + ': the last four digits are kept (' + kept.status + ')');
  }
  if (DEMO) await openings(all, three);
  return three;
}
/** the balances brought in on the books' first day, the other side to the owner's capital */
async function openings(all, three) {
  const capital = all.filter((one) => !one.is_group && /capital/i.test(one.name))[0];
  const rows = [{ code: three[0].code, dr_minor: 800000 }, { code: three[1].code, dr_minor: 200000 }, { code: three[2].code, cr_minor: 50000 }];
  if (capital) rows.push({ code: capital.code, cr_minor: 950000 });
  const made = await call('/api/books/opening', { rows, date: '2026-07-01' });
  ok(made.status === 200, 'the opening balances are in (' + made.status + ' ' + JSON.stringify(made.body).slice(0, 200) + ')');
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
/** the Add a statement button, the file, and whatever the page asks until it keeps it; returns what was asked */
async function add(page, body, name, account) {
  const asked = [];
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.waitForSelector(id('bank-flow-add'), { timeout: 30000 });
  await page.click(id('bank-flow-add'));
  await page.waitForSelector(id('bank-add-file'), { state: 'attached', timeout: 20000 });
  await page.setInputFiles(id('bank-add-file'), { name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  const steps = [id('bank-add-keep'), id('bank-add-pick-go'), id('bank-add-confirm'), id('bank-currency-go')];
  for (let turn = 0; turn < 6 && !(await page.locator(steps[0]).count()); turn++) {
    await page.waitForSelector(steps.join(', '), { timeout: 30000 });
    if (await page.locator(steps[3]).count()) { asked.push('currency'); await page.click(steps[3]); }
    else if (await page.locator(steps[2]).count()) { asked.push('is this ' + account.name); await page.click(steps[2]); }
    else if (await page.locator(steps[1]).count()) {
      asked.push('which account');
      await page.selectOption(id('bka_pick'), String(account.code));
      await page.click(steps[1]);
    }
    await page.waitForTimeout(800);
  }
  await shot(page, 'add-' + name.replace('.csv', ''));
  await page.click(steps[0]);
  await page.waitForSelector(id('bank-add-guesses'), { timeout: 30000 });
  await page.click(id('bank-add-guesses'));
  await page.waitForTimeout(5000);
  return asked;
}
async function home(page, name) {
  await page.evaluate(() => { location.hash = '#bank'; });
  await page.reload();
  await page.waitForSelector(id('bank-flow-home'), { timeout: 40000 });
  await page.waitForFunction(() => !/…/.test((document.querySelector('.bfl-accounts') || {}).textContent || '…'), null, { timeout: 90000 }).catch(() => {});
  if (name) await shot(page, name);
  return flat(await page.locator('.bfl-accounts').innerText());
}
/** the card's lines answered as a person would: the fuel to the vehicle's account, the packaging to its own, each found by its words, ticked and accepted */
async function answer(page, card) {
  await page.click(id('bank-flow-answer-' + card.account_id));
  await page.waitForSelector(id('bank-flow-pick'), { timeout: 40000 });
  await page.waitForTimeout(3000);
  for (const [at, [words, wanted]] of [['FUEL', [/fuel/i, /motor|vehicle/i]], ['PACKAGING', [/packag/i, /purchase/i, /suppl|material/i]]].entries()) {
    await page.fill(id('bank-flow-find'), words);
    await page.waitForTimeout(1000);
    await page.click(id('bank-flow-all'));
    const offered = await page.locator(id('bank-flow-common-account') + ' option').evaluateAll((list) => list.filter((one) => one.value).map((one) => [one.value, one.textContent]));
    if (!at) console.log('  .. accounts offered: ' + offered.map((one) => flat(one[1])).join(' ; ').slice(0, 900));
    const pick = wanted.map((test) => offered.filter((one) => test.test(one[1]))[0]).filter(Boolean)[0] || offered[0];
    console.log('  .. ' + words + ' goes to ' + flat(pick[1]));
    await page.selectOption(id('bank-flow-common-account'), pick[0]);
    const kind = page.locator(id('bank-flow-common-tax_kind'));
    if (await kind.count() && !(await kind.inputValue())) await kind.selectOption({ index: 1 });
    await page.waitForTimeout(2000);
    await shot(page, '4-lines-answered-' + words.toLowerCase());
    await page.click(id('bank-flow-accept'));
    await page.waitForTimeout(2000);
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
    if (await confirm.count()) { await confirm.last().click(); await page.waitForTimeout(2500); }
    await page.getByRole('button', { name: 'Yes, add them', exact: true }).last().click();
    await page.waitForTimeout(9000);
  }
  await shot(page, '5-accepted');
}
/** every icon and button of the Bank pages pressed once, each drawing its page: the list's icons, an account, a month, each step of the month, the months beside */
async function press(page, seat, account) {
  const drew = async (what, testid) => {
    await page.waitForSelector(id(testid), { state: 'attached', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    ok((await page.locator(id(testid)).count()) > 0, seat + ': ' + what);
    await shot(page, seat + '-press-' + testid);
  };
  await home(page);
  await page.click(id('bank-flow-year'));
  await drew('the Statements by month icon', 'bank-flow-year-page');
  await home(page);
  if (await page.locator(id('bank-flow-new-account')).count()) {
    await page.click(id('bank-flow-new-account'));
    await page.waitForTimeout(3000);
    await shot(page, seat + '-press-new-account');
    await page.keyboard.press('Escape');
  }
  await home(page);
  await page.click(id('bank-flow-add'));
  await drew('the Add a statement button', 'bank-add-file');
  await home(page);
  await page.click(id('bank-flow-open-' + account.account_id));
  await drew('the account name', 'bank-flow-account');
  await page.click(id('bank-flow-month-2026-11'));
  await drew('November', 'bank-flow-month');
  for (const [step, testid] of [['statements', 'bank-flow-files'], ['all', 'bank-flow-check'], ['months', 'bank-flow-sign'], ['needs', 'bank-flow-pick']]) {
    await page.click(id('bank-flow-step-' + step));
    await drew('the step ' + step, testid);
  }
  for (const beside of ['bank-flow-before', 'bank-flow-after']) {
    if (await page.locator(id(beside) + ':not([disabled])').count()) {
      await page.click(id(beside));
      await drew(beside, 'bank-flow-month');
    }
  }
}
/** the same presses by the shop's accountant, under a grant the owner gives now */
async function asFirm(browser, base, account) {
  const firm = JSON.parse(fs.readFileSync(process.env.FIRM, 'utf8'));
  const send = async (route, token, body) => (await fetch(process.env.API + route, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'x-device-id': DEVICE, 'content-type': 'application/json' }, body: JSON.stringify(body) })).json().catch(() => ({}));
  const asked = await send('/api/network/connections', firm.token, { childBridgeId: shop.bridge, type: 'agency' });
  const edge = asked.id || (asked.edge && asked.edge.id);
  if (edge) await send('/api/network/connections/' + edge + '/approve', shop.token, {});
  await send('/api/books-grants', shop.token, { grantee: firm.entity, preset: 'adviser', posting: 'adviser_posts', purpose: 'accountant of the books', expires_at: '2027-03-31', consent: true });
  const { page } = await L.open(browser, base, firm.token, { width: 1366, height: 768 }, SHOPNAME, '/accounts.html?acting=' + shop.entity + '#bank', 'body');
  await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow,addbank'));
  await page.reload();
  await page.waitForTimeout(6000);
  page.on('pageerror', (failure) => ok(false, 'firm: page error ' + failure.message.slice(0, 200)));
  await press(page, 'firm', account);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const [main, savings, card] = await accounts();
  const { base } = await L.serve(), browser = await chromium.launch();
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, SHOPNAME, '/accounts.html#bank', 'body');
  const thrown = [];
  page.on('pageerror', (failure) => thrown.push(failure.message.slice(0, 200)));
  try {
    await page.evaluate(() => localStorage.setItem('cb_books_form', 'bankflow,addbank'));
    await page.reload();
    await page.waitForTimeout(6000);
    console.log('  .. everyday asked: ' + JSON.stringify(await add(page, EVERYDAY, 'everyday-nov.csv', main)));
    console.log('  .. savings asked: ' + JSON.stringify(await add(page, SAVINGS, 'savings-nov.csv', savings)));
    const before = await home(page, '1-bank');
    console.log('  .. ' + before);
    ok(/4417/.test(before) && /9032/.test(before) && /6620/.test(before), 'every account shows its last four digits');
    ok(/7 lines to answer/.test(before) && /1 line to answer/.test(before) && /8 to answer/.test(before) && /1 without a statement/.test(before), 'seven lines, one line, eight in the total, one account without a statement');
    ok(/3,760\.00/.test(before), 'the everyday account: bank 3,760.00 against books 0.00');
    const asked = await add(page, CARD, 'card-nov.csv', card);
    ok(asked.length === 0, 'the card statement names its account by its digits: nothing is asked (' + JSON.stringify(asked) + ')');
    await shot(page, '2-lines-after-add');
    const middle = await home(page, '3-bank-with-card');
    ok(/3 lines to answer/.test(middle) && /11 to answer/.test(middle) && /267\.50/.test(middle), 'the card has three lines to answer and 267.50 of difference');
    await answer(page, card);
    const after = await home(page, '6-bank-after');
    console.log('  .. ' + after);
    ok(/agrees/.test(after) && /done/.test(after) && /8 to answer/.test(after), 'back on Bank the card agrees and is done; eight are left');
    if (!DEMO) await press(page, 'owner', main);
    if (process.env.FIRM) await asFirm(browser, base, main);
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
    await shot(page, '99-stopped').catch(() => {});
  }
  ok(thrown.length === 0, 'no page error' + (thrown.length ? ': ' + thrown.join(' | ') : ''));
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
