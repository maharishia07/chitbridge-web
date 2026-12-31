/* tests/lib/rules-buttons.cjs — the rules pages draw their buttons with the shared button (ui.action through bkrBtn): a check that draws one of them loads the real helper, never a stand-in.
 * CALLED BY tests/bank-rules-posted-list-1228.test.cjs · tests/bank-rules-tiles-1228.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const app = path.join(__dirname, '..', '..', 'public', 'app');
module.exports = () => {
  globalThis.window = globalThis.window || globalThis;
  ['ui.js', 'ui-shape.js'].forEach((name) => vm.runInThisContext(fs.readFileSync(path.join(app, name), 'utf8'), { filename: path.join(app, name) }));
  const one = fs.readFileSync(path.join(app, 'cap-bank-rules.js'), 'utf8').match(/^const bkrBtn = .*$/m)[0];
  vm.runInThisContext(one.replace('const bkrBtn', 'globalThis.bkrBtn'));
};
