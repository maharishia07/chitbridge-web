/* tests/msc-002-parties-check.test.cjs: MSC-002 (money standard, class A). A control account's "parties agree / differ by" is the SERVER's parties_check
 * (GET /ledger/:account?parties_check=1 → { agree, amount_minor, entries }), asked for on the first ledger read; when the server sends none the page says nothing about the parties and never compares them itself.
 * HAND CASE (INR): Receivables closing 150.00 · the parties' balances add up to 150.00 (page's own comparison would say "agree") · server: differs by 5.00, 1 entry has no party.
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
function part(name) { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, 'found ' + name); return src.slice(at, src.indexOf('\n}\n', at) + 3); }
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } };
const ctx = { tx: (s) => s, bkDrCr: (m) => (m / 100).toFixed(2), BK_CTRL: { 1100: 1 }, bkLtParties: () => [{ balance_minor: 10000 }, { balance_minor: 5000 }] };
vm.createContext(ctx);
vm.runInContext(part('bkLgPartiesCheck') + part('bkLgFigs'), ctx);
const figs = (reply) => vm.runInContext('bkLgFigs', ctx)(Object.assign({ opening_minor: 0, closing_minor: 15000, lines: [{ party_id: 'p' }, { narration: 'no party' }] }, reply), 'INR', { code: 1100 });

t('the server says the parties agree: "✓ parties agree"', () => {
  const out = figs({ parties_check: { agree: true } });
  assert.ok(/✓ parties agree/.test(out.text) && out.check.agree === true);
});
t('the server says they differ by 5.00 over 1 entry: the difference is the server\'s (the page\'s own sum would have said agree)', () => {
  const out = figs({ parties_check: { agree: false, amount_minor: 500, entries: 1 } });
  assert.ok(!/parties agree/.test(out.text));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(out.check)), { agree: false, amount: 500, n: 1 });
});
t('the server sends no parties_check (an older api): nothing is said about the parties, and no comparison of our own', () => {
  const out = figs({});
  assert.strictEqual(out.check, null);
  assert.ok(!/parties agree/.test(out.text), 'no invented "✓ parties agree"');
});
t('the first ledger read of a control account asks for it (?parties_check=1)', () => {
  assert.ok(/ctrl \? \{ parties_check: 1 \} : \{\}/.test(src));
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
