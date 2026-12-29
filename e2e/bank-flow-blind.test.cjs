/* bank-flow-blind.test.cjs - requirement 21 on the Bank flow: a login without sight of costs reads accounts, amounts and statements; lines are said, never offered.
 * HAND  one account, one statement: the to-do reads as words (no button), the sentence stands once under the list, the steps say it in place of lines, check and sign-off.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function world(reply) {
  const box = {
    console, tx: (words) => words, txf: (words) => words, txn: (one, many, n) => String(n === 1 ? one : many).replace('{count}', n), bkstE: (value) => String(value),
    bkbReadOnly: () => false, bkaMay: () => true, bkhNotAsked: () => false, bhtAccount: () => null, bkQuiet: () => {}, api: reply,
    bksCostBlind: (failure) => !!failure && failure.status === 403
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app/bank-flow.js'), 'utf8'), box, { filename: 'bank-flow.js' });
  return (code) => vm.runInContext(code, box);
}
const data = "({ accounts: [{ account_id: 'a1', code: '1500' }], files: [{ account_id: 'a1', period_to: '2026-12-31' }] })";

test('refused the answers: words instead of buttons, one sentence, no lines', async () => {
  const run = world(async () => { throw Object.assign(new Error('no'), { status: 403 }); });
  let again = 0;
  await run('bflSight')(run(data), () => { again++; });
  assert.strictEqual(again, 1);
  assert.doesNotMatch(run("bflTodoPress({}, { account_id: 'a1' }, '3 lines to answer')"), /<button/);
  assert.match(run("bflStepBody({}, { account_id: 'a1' }, '2026-12', 'needs')"), /bank-flow-blind/);
  assert.match(run("bflStepBody({}, { account_id: 'a1' }, '2026-12', 'months')"), /bank-flow-blind/);
  assert.doesNotMatch(run('bflPrimaryHtml()'), /bank-flow-add/);
});

test('staff and viewer refused: either code is this refusal and the server’s own sentence is shown, never "could not reach"', () => {
  const source = fs.readFileSync(path.join(__dirname, '../public/app/cap-bank-store.js'), 'utf8');
  const block = source.slice(source.indexOf('const BKS_REFUSED'), source.indexOf('/** why a bank read failed'));
  const why = bksWords(block);
  assert.strictEqual(why({ status: 403, data: { code: 'OWNER_ONLY', may: false, why: 'Only the owner and the accountant read the bank.' } }), 'Only the owner and the accountant read the bank.');
  assert.strictEqual(why({ status: 403, data: { error: { code: 'COST_BLIND' }, message: 'You may not see costs.' } }), 'You may not see costs.');
  assert.strictEqual(why({ status: 500, data: { code: 'OWNER_ONLY' } }), null);
  assert.strictEqual(why({ status: 403, data: { code: 'GRANT_ROUTE_NOT_LISTED' } }), null);
});

/** the refusal block of cap-bank-store.js alone → failure => its sentence, or null when it is not this refusal */
function bksWords(block) {
  const box = vm.createContext({});
  vm.runInContext(block, box);
  return (failure) => (vm.runInContext('bksCostBlind', box)(failure) ? vm.runInContext('bksCostBlindSay', box)() : null);
}

test('answers read: nothing changes', async () => {
  const run = world(async () => ({ answers: [] }));
  await run('bflSight')(run(data), () => { throw new Error('no redraw'); });
  assert.match(run('bflPrimaryHtml()'), /bank-flow-add/);
});
