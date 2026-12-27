'use strict';
/**
 * bank-home-warnings.cjs - the money warnings under the Bank list, walked: what the stand-in answers for each one, and the steps of B14.
 *
 * OWNS      warnBox (what the statements answer gains) · warnSigned (the sign-offs of the log) · warnRoute (the reads that are a warning, or fail, of their own) · warningsWalk (B14)
 * CALLED BY e2e/walk-bank-home-warnings.cjs (B14) · e2e/lib/bank-rec-stand.cjs (warnBox, warnSigned, warnRoute)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
/* what the server adds to the statements answer for one warning: card takings not settled, or an account whose books and signed statement are apart */
const warnBox = (warn) => ({
  card: { card_unsettled: { accounts: [{ account_id: 'acc-1900', code: '1900', name: 'Card settlements', currency: 'INR', balance_minor: 250000, aged_minor: 250000, since: '2026-09-02', age_days: 12 }] } },
  status: { unexplained: { count: 1, to: '2026-09-30', by_currency: [], accounts: [{ account_id: 'acc-1500', status: 'unexplained', why: 'unexplained', apart_minor: 35432, currency: 'INR', since: [], since_n: 0 }] } }
}[warn] || {});
/* September signed off, then an entry dated in it: the month no longer agrees */
const OVERTAKEN = { account_id: 'acc-1500', seq: 1, period_from: '2026-09-01', period_to: '2026-09-30', overtaken: true, difference_minor: 0, status: 'reconciled', currency: 'INR' };
const warnSigned = (warn) => (warn === 'record' ? [OVERTAKEN] : []);
/* one line parked in Suspense from the bank account */
const PARKED_ONE = { currency: 'INR', items_total: 1, parked: [{ ref: 'MJ/26-27/0009', entry_no: 'MJ/26-27/0009', date: '2026-09-08', narration: 'Unknown transfer', side: 'dr', open_minor: 4500, accounts: ['acc-1500'] }] };
const PARKED_NONE = { currency: 'INR', items_total: 0, parked: [], page: 1, limit: 200 };
const RULES_NONE = { kept: true, rules: [], total: 0, page: 1, limit: 200, conditions_kept: false, conditions: [], ordered: false, posting: false };
const failed = (what) =>[500, { error: 'Failed', message: 'stand-in: ' + what + ' could not be read' }];
/** → [status, body] for a read this warning answers its own way, else null */
function warnRoute(warn, path) {
  if (path === '/api/books/bank/log' && warn === 'unread') return failed('the sign-offs');
  if (path === '/api/books/suspense/items' && warn === 'parkedfail') return failed('the parked lines');
  if (path === '/api/books/suspense/items' && warn === 'parked') return [200, PARKED_ONE];
  if (path === '/api/books/suspense/items') return [200, PARKED_NONE]; /* the server always sends the currency and the count, also when nothing is parked */
  if (path === '/api/books/bank/rules') return [200, RULES_NONE]; /* the server always says whether it keeps rules */
  return null;
}

const sel = (t) => '[data-testid="' + t + '"]';
const WARNS = ['card', 'record', 'status', 'unread', 'parked', 'parkedfail'];
const AT = {
  card: sel('bank-home-card-unsettled-acc-1900'), record: sel('bank-home-signed-acc-1500'), status: sel('bank-home-status'),
  unread: sel('bank-home-signoffs-unread'), parked: sel('bank-suspense-strip'), parkedfail: sel('bank-home-warnings') + ' ' + sel('err-retry')
};

/** the account's page carries the same parked line, and its press opens the parked list */
async function parkedPress(p, ok, width) {
  await p.click(sel('bank-flow-open-acc-1500'));
  await p.waitForSelector(sel('bank-flow-account'), { timeout: 8000 });
  ok('B14', (await p.locator(AT.parked).count()) === 1, width + ': the account\'s page carries the same parked line');
  await p.click(AT.parked);
  await p.waitForTimeout(600);
  ok('B14', (await p.evaluate(() => location.hash)) === '#bank/suspense', width + ': its press opens the parked list');
  ok('B14', (await p.locator(sel('bank-suspense-list')).count()) === 1, width + ': and the parked lines are shown');
  await p.goBack();
  await p.waitForSelector(sel('bank-flow-account'), { timeout: 8000 }).catch(() => {});
  ok('B14', /^#bank\/acct\/[^/]+\/statements$/.test(await p.evaluate(() => location.hash)) && (await p.locator(sel('bank-flow-account')).count()) === 1, width + ': the browser\'s Back returns to the account');
}

/** one width, one case: the warning named is under the list and no other; '' = none at all */
async function oneCase({ open, S, ok, settle }, vp, warn) {
  S.warn = warn;
  const { ctx, p } = await open(S, { vp });
  await p.waitForSelector(sel('bank-flow-home'), { timeout: 15000 });
  if (warn) await p.waitForSelector(AT[warn], { timeout: 8000 }).catch(() => {});
  await settle(p);
  const seen = [];
  for (const key of WARNS) if (await p.locator(AT[key]).count()) seen.push(key);
  ok('B14', seen.join() === warn, vp.width + ': ' + (warn ? 'the ' + warn + ' warning is under the list, and only it' : 'with nothing to warn of, no warning is drawn') + ' (' + seen.join() + ')');
  if (warn) {
    const under = await p.evaluate(() => document.querySelector('[data-testid="bank-home-warnings"]').getBoundingClientRect().top >= document.querySelector('.bfl-accounts').closest('.bfl-scroll').getBoundingClientRect().bottom - 1);
    ok('B14', under, vp.width + ': ' + warn + ' · the warning is below the list, nothing is pushed down above it');
  }
  if (warn === 'record') ok('B14', (await p.locator(sel('bank-home-warn-acc-1500-2026-09')).count()) === 1, vp.width + ': the month that no longer agrees has its press');
  if (warn === 'parked') await parkedPress(p, ok, vp.width);
  await ctx.close();
}

/** is the node drawn inside the window */
const inSight = (p, selector) => p.evaluate((wanted) => { const node = document.querySelector(wanted); if (!node) return false; const at = node.getBoundingClientRect(); return at.height > 0 && at.top >= 0 && at.bottom <= window.innerHeight; }, selector);

/** what the server refuses is said in sight on an account's pages. The sign-off's refusal is handed to the page's own handler on step 4 (the stand-in does not bring a month to a live Sign off button) */
async function saidWalk({ open, S, ok, settle }, vp) {
  S.warn = 'parked';
  const { ctx, p } = await open(S, { vp });
  await p.waitForSelector(sel('bank-flow-home'), { timeout: 15000 });
  await p.click(sel('bank-flow-open-acc-1500'));
  await p.waitForSelector(sel('bank-flow-account'), { timeout: 8000 });
  await p.click(sel('bank-flow-month-2026-09'));
  await p.click(sel('bank-flow-step-months'));
  await settle(p);
  await p.evaluate(() => bswFailed('1500', '2026-09-30', { code: 'BANK_SIGNOFF_SUSPENSE', message: '1 line is parked in Suspense for this month, so it cannot be signed off.' }));
  await p.waitForTimeout(600);
  ok('B14', await inSight(p, sel('bank-signoff-refused')), vp.width + ': step 4 · a refused sign-off is said in sight');
  await p.click(sel('bank-signoff-see-parked'));
  await p.waitForSelector(sel('bank-suspense-list'), { timeout: 8000 }).catch(() => {});
  ok('B14', (await p.locator(sel('bank-suspense-list')).count()) === 1, vp.width + ': "See what is parked" opens the list');
  await p.evaluate(() => bankHubShow('1500', 'statements', ''));
  await p.waitForSelector(sel('bank-flow-account'), { timeout: 8000 }).catch(() => {});
  await p.route(/\/api\/books\/bank\/statement-files\/[^/]+\/file(\?|$)/, /* the press asks .../file?use=read: a glob that ends at /file does not match it */(route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Failed","message":"stand-in: not opened"}' }));
  await p.click(sel('bank-flow-statements') + ' summary');
  await p.click(sel('bank-hub-read-f1'));
  await p.waitForSelector(sel('pe-refused'), { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(600);
  ok('B14', await inSight(p, sel('pe-refused')), vp.width + ': "Earlier statements" · a statement that cannot be opened says so, in sight');
  await ctx.close();
}

/** B14 · the money warnings stand under the Bank list (they stood on the old home): there with the warning in the data, absent without. `walk` = { open, S, ok, settle } of the walk that runs it */
async function warningsWalk(walk) {
  for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    for (const warn of [''].concat(WARNS)) await oneCase(walk, vp, warn);
    await saidWalk(walk, vp);
  }
  walk.S.warn = '';
}

module.exports = { warnBox, warnSigned, warnRoute, warningsWalk };
