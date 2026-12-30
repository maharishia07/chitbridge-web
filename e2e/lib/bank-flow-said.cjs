'use strict';
/**
 * bank-flow-said.cjs - step 2 of the Bank flow says WHAT Accept will post before it is pressed, and a line it cannot say is never ticked.
 *
 * OWNS      saidWalk (the party line: its words, the question, the one request) · a proposal of a kind the page has no words for
 * CALLED BY e2e/walk-bank-rec.cjs (its B12 lines: the statement's line of 25 Sep, money in 4,200.00, names the party Unknown Traders)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path');
const sel = (t) => '[data-testid="' + t + '"]';
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const lineOf = (p) => p.locator(sel('bank-flow-line')).filter({ hasText: 'UNKNOWN TRADERS' });
const account = async (p) => flat(await lineOf(p).locator('.cbl-cell:nth-child(6)').innerText());

/** the proposal is turned into a kind nobody thought of, on the page's own live items */
async function unsaid({ p, ok }, width) {
  await p.evaluate(() => {
    BKSH.ctl.view().items.filter((item) => /UNKNOWN TRADERS/.test(item.line.narration)).forEach((item) => { item.event = Object.assign({}, item.event, { type: 'mystery' }); });
    bankStmtPaint();
  });
  await p.waitForTimeout(500);
  await p.click(sel('bank-flow-all'));
  await p.waitForTimeout(300);
  const tick = lineOf(p).locator(sel('bank-flow-tick'));
  ok('B12', (await tick.isDisabled()) && !(await tick.isChecked()), width + ': a line the page has no words for cannot be ticked, nor by Select all');
  ok('B12', (await lineOf(p).locator(sel('bank-flow-answer')).count()) === 1 && (await lineOf(p).locator(sel('bank-flow-change')).count()) === 0, width + ': it has Answer as the other open lines have (saw ' + await account(p) + ')');
}

/** the line says who, the question says how much in and out, and Accept sends exactly that */
async function accepted({ p, S, ok }) {
  const before = S.bodies.filter((x) => x.p === '/api/books/payments').length, written = S.bodies.length;
  await lineOf(p).locator(sel('bank-flow-tick')).check();
  await p.click(sel('bank-flow-accept'));
  await p.waitForSelector(sel('bank-flow-confirm-sums'), { timeout: 8000 });
  const sums = flat(await p.locator(sel('bank-flow-confirm-sums')).innerText());
  ok('B12', /Money in .*4,200\.00/.test(sums) && /Money out .*0\.00/.test(sums), 'the question says the money in and out of what is ticked (' + sums + ')');
  await p.getByRole('button', { name: 'Yes, add them' }).click({ timeout: 8000 });
  await p.waitForTimeout(4000);
  const sent = S.bodies.filter((x) => x.p === '/api/books/payments').slice(before), said = JSON.stringify(sent);
  const right = sent.length === 1 && /00000000-0000-4000-8000-000000000099/.test(said) && /4200/.test(said) && /"in"/.test(said);
  /* nothing sent says nothing by itself: every write after the press, what the page holds of the line, and the words on screen */
  const why = right ? '' : ' · writes ' + JSON.stringify(S.bodies.slice(written).map((x) => x.p)) + ' · ' + await p.evaluate(() => {
    const model = BKSH.ctl.view(), item = model.items.find((one) => /UNKNOWN TRADERS/.test(one.line.narration));
    return JSON.stringify({ ready: item && item.ready, why: item && item.why, blockers: item && item.blockers, party: item && item.party, event: item && item.event, result: item && (model.results || {})[item.key], posting: BKSH.posting, said: Array.from(document.querySelectorAll('[role="alert"], [role="status"], dialog[open], .pe-warn, .pe-bad')).map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean) });
  });
  ok('B12', right, 'Accept sends one receipt from Unknown Traders of 4,200.00 (' + said.slice(0, 300) + why.slice(0, 900) + ')');
}

/** `walk` = { open, S, ok, settle, toStepTwo } of the walk that runs it */
async function saidWalk(walk) {
  const { open, S, ok, toStepTwo } = walk;
  for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    let { ctx, p } = await open(S, { vp });
    await toStepTwo(p);
    const words = await account(p);
    ok('B12', /Received from Unknown Traders/.test(words), vp.width + ': the line that names a party says who the money is from (' + words + ')');
    await p.screenshot({ path: path.join(__dirname, '..', 'shots', 'bank-flow-said-' + vp.width + '.png') });
    await unsaid({ p, ok }, vp.width);
    await ctx.close();
    if (vp.width !== 1366) continue;
    ({ ctx, p } = await open(S, { vp }));
    await toStepTwo(p);
    await accepted({ p, S, ok });
    await ctx.close();
  }
}

module.exports = { saidWalk };
