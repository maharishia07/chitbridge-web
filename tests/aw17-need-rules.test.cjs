/* tests/aw17-need-rules.test.cjs — AW-17 (walk 3 Dec 2026, sit-au, Dues): the Pedal Parts bill showed "1 no terms" and "1 overdue" together and the rule behind
 * "overdue" was nowhere on the screen. The server decides both (api lib/books-needs, ACC-412: no terms = due on the bill's date, so overdue too); every chip now
 * carries the RULE on its hover, from the one table BK_NEED. HAND: a party with no_terms 1 and overdue 1 → both chips, each with its rule sentence; the header line too.
 * GUARD: every reason the api sends (lib/books-needs KINDS) has a rule; a chip drawn without its title fails.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-needs.js'), 'utf8');
const sb = { tx: (s) => s, txf: (s, values) => s.replace(/\{(\w+)\}/g, (_, key) => values[key]), txn:(a, b, n) => (n === 1 ? a : b).replace('{count}', n), esc: (s) => String(s).replace(/"/g, '&quot;'), escJs: String, bkMountAttribute: () => '', bkMoney: (m) => 'A$' + (m / 100).toFixed(2), window: {} };
vm.createContext(sb);
vm.runInContext(require('./said-kit.cjs').SAID, sb);
vm.runInContext(src, sb);
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const titleOf = (html, tid) => {
  const at = html.indexOf('data-testid="' + tid + '"');
  assert.ok(at >= 0, tid + ' drawn');
  const tag = html.slice(html.lastIndexOf('<button', at), html.indexOf('>', at));
  const found = /title="([^"]*)"/.exec(tag);
  return found ? found[1] : '';
};

ok('a bill with no terms and overdue: both chips, each saying its rule', () => {
  const html = sb.bkNeedChips({ party_id: 'p1', needs: { bills: 1, no_terms: 1, overdue: 1 } });
  assert.ok(/due on its own date/.test(titleOf(html, 'need-no_terms-p1')), titleOf(html, 'need-no_terms-p1'));
  assert.ok(/Past its due date/.test(titleOf(html, 'need-overdue-p1')), titleOf(html, 'need-overdue-p1'));
});
ok('the header line says the rule too', () => {
  const parts = sb.bkNeedsChips({ parties: 1, no_terms: 1, overdue: 1, overdue_minor: 12000 }, 'pay', 'AUD', '').join(' ');
  assert.ok(/Past its due date/.test(titleOf(parts, 'needs-head-overdue')));
  assert.ok(/due on its own date/.test(titleOf(parts, 'needs-head-no_terms')));
  assert.strictEqual(titleOf(parts, 'needs-head-any'), '', 'the total has no rule of its own');
});
ok('GUARD: every reason the api can send has its rule', () => {
  const api = path.join(__dirname, '..', '..', 'chitbridge-api', 'lib', 'books-needs.js');
  const kinds = fs.existsSync(api) ? JSON.parse(/const KINDS = (\[[^\]]*\])/.exec(fs.readFileSync(api, 'utf8'))[1].replace(/'/g, '"')) : sb.BK_NEED_ORDER;
  if (!fs.existsSync(api)) console.log('  --  NOT CHECKED: the needs the server sends (no api beside this repo): only the screen\'s own list is checked');
  kinds.forEach((kind) => assert.ok(sb.BK_NEED[kind] && sb.BK_NEED[kind][2], kind + ' has no rule'));
});
ok('GUARD: every reason the api can send has its chip, not only its words', () => {
  const api = path.join(__dirname, '..', '..', 'chitbridge-api', 'lib', 'books-needs.js');
  const kinds = fs.existsSync(api) ? JSON.parse(/const KINDS = (\[[^\]]*\])/.exec(fs.readFileSync(api, 'utf8'))[1].replace(/'/g, '"')) : sb.BK_NEED_ORDER;
  kinds.forEach((kind) => assert.ok(sb.bkNeedChips({ party_id: 'p1', needs: { bills: 1, [kind]: 1 } }).includes('data-testid="need-' + kind + '-p1"'), kind + ' draws no chip'));
});
ok('a hold the owner overrode: the chip says who it waits for, the press opens that party on that reason', () => {
  const html = sb.bkNeedChips({ party_id: 'p1', needs: { bills: 1, overridden: 1, overdue_minor: 0 } });
  assert.ok(/waits for the auditor/.test(html), html);
  assert.ok(/bkNeedOpen\(event,'p1','overridden'\)/.test(html), html);
  assert.ok(/1[^0-9]*waiting for the auditor/.test(sb.bkNeedsChips({ parties: 1, overridden: 1 }, 'pay', 'AUD', '').join(' ')), 'the header line says it too');
});
ok('a reason this page does not know has its own plain chip, never nothing', () => {
  const html = sb.bkNeedChips({ party_id: 'p1', needs: { bills: 1, some_new_reason: 2, overdue_minor: 0 } });
  assert.ok(/data-testid="need-some_new_reason-p1"/.test(html) && /<b>2<\/b> needs a look/.test(html) && /some_new_reason/.test(titleOf(html, 'need-some_new_reason-p1')), html);
  assert.strictEqual(sb.bkNeedChips({ party_id: 'p1', needs: { bills: 1, overdue_minor: 500 } }), '', 'the counts beside the reasons are no reason');
});
console.log(n + ' passed');
