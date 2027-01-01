/**
 * e2e/bank-rules-refused.test.cjs - the rules read and its three answers that are not rows: a refusal (403), a failure (500) and "not set up" (kept:false).
 * The real public/app/cap-bank-rules.js with a stand-in api(). A refused login gets one quiet line in the server's words and no Try again.
 */
// @guard
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '../public/app/cap-bank-rules.js'), 'utf8');
const WHY = 'This login does not see costs.';

/** → what the page would hold and show after one read answered by `answer` */
async function read(answer) {
  const world = {
    api: async () => answer(), tx: (words) => words, esc: (words) => String(words), cbRefusalSaid: (failure, words) => words,
    bkQuiet: () => {}, bkbSave: () => {}, module: { exports: {} }
  };
  vm.createContext(world);
  world.window = world; /* the rules' buttons are the shared button: the real helper is loaded before them */
  ['ui.js', 'ui-shape.js'].forEach((name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app', name), 'utf8'), world, { filename: name }));
  vm.runInContext(SOURCE +'\nglobalThis.state = BANK_RULES; globalThis.load = bkrLoad; globalThis.shown = bkrUnreadHtml;', world);
  const live = await world.load();
  return { live, state: world.state, html: world.shown('t', 'again') };
}
const fail = (status, data) => () => { throw Object.assign(new Error(WHY), { status, data }); };

(async () => {
  const refused = await read(fail(403, { code: 'COST_BLIND', message: WHY }));
  assert.strictEqual(refused.live, null, '403: no rules');
  assert.strictEqual(refused.state.failed, false, '403 is not a failed read');
  assert.ok(refused.html.includes('data-testid="t-refused"') && refused.html.includes(WHY), '403: the server words, quietly');
  assert.ok(!refused.html.includes('<button') && !refused.html.includes('pe-bad'), '403: no Try again, no red card');

  const broken = await read(fail(500, {}));
  assert.strictEqual(broken.state.failed, true, '500 is a failed read');
  assert.ok(broken.html.includes('pe-bad') && broken.html.includes('t-retry'), '500: the card with Try again');

  const none = await read(() => ({ kept: false, rules: [], total: 0 }));
  assert.strictEqual(none.state.failed || none.state.refused, false, 'kept:false is neither');
  assert.strictEqual(none.html, '', 'kept:false: nothing is said');
  console.log('bank-rules-refused: all cases passed');
})();
