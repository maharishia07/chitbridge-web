/* tests/page-load-doing-1228.test.cjs — How we are doing not read: the one failure card, its Try again reading the page again.
 * OWNS      the proof of doSay in app/place-doing.js
 * CALLED BY ci.yml
 * FLOW      doSay's own lines with the page's state set to failed
 * CARD      14-accounting/books
 * ID        BKS026
 * OWNER     cb-reports
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'place-doing.js'), 'utf8').replace(/\r\n/g, '\n');
const from = source.indexOf('function doSay()'), to = source.indexOf('\n}', from) + 2;
assert.ok(from > 0 && to > from, 'doSay is where it was');
const ctx = { DOING: { state: 'failed', error: { message: 'No connection' } }, tx: (words) => words, esc: String,
  scrErr: (failure, title, retry) => 'ERR|' + title + '|' + retry };
vm.createContext(ctx);
vm.runInContext(source.slice(from, to), ctx);
assert.strictEqual(vm.runInContext('doSay()', ctx), '<div data-testid="do-error">ERR|the overview|doLoad()</div>');
console.log('page-load-doing-1228: ok');
