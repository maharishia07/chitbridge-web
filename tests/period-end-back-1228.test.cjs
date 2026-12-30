/* tests/period-end-back-1228.test.cjs — Back to Period end opens the year and month that were left; from the menu it opens the first month that waits.
 * OWNS      the proof of periodEndKeep and of the month periodEndPage opens
 * CALLED BY ci.yml
 * FLOW      the real place-periodend.js in a stand-in page: a step pressed, the entry kept, the page painted again
 * CARD      16-finance/cb-accounts
 * ID        BKS031
 * OWNER     cb-finance
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'place-periodend.js'), 'utf8');
const opened = [], asked = [];
const months = [{ month: '2025-10', state: 'waiting' }, { month: '2025-11', state: 'done' }];
const history = { state: { cbWay: { n: 1 } }, replaceState(state) { history.state = state; } };
const ctx = { history, location: { hash: 'periodend' }, tx: (words) => words, esc: String, txf: (words) => words,
  api: async (name, options) => { asked.push(options.query); return { months, years: [] }; },
  document: { getElementById: () => ({}), addEventListener() {} },
  CBList: { mount: () => ({ open: (id) => opened.push(id) }) } };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(source, ctx);
(async () => {
  await ctx.periodEndPage({ innerHTML: '' });
  assert.deepStrictEqual(opened, ['2025-10'], 'from the menu: the first month that waits');
  ctx.periodEndOpen('lock', '2025-11');
  assert.deepStrictEqual([history.state.peMonth, history.state.cbWay.n], ['2025-11', 1], 'kept on the entry, the way back stamp stays');
  await ctx.periodEndPage({ innerHTML: '' });
  assert.strictEqual(opened[1], '2025-11', 'Back: the month left');
  history.state = null;
  await ctx.periodEndPage({ innerHTML: '' });
  assert.strictEqual(opened[2], '2025-10');
  console.log('period-end-back-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
