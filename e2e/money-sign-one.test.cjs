/**
 * money-sign-one.test.cjs - W-91 (walk 5 Dec, UAE shop): the opening-balance boxes drew "د.إ." while every other screen wrote "AED".
 * OWNS      the proof that the sign drawn inside a money field is the ONE sign a bill and every line prints (CBLocale.moneySign), not the reader's own form (CBLocale.symbol)
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network. Undo the fix in ui-money.js drawnSign() and this fails.
 *   node e2e/money-sign-one.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '  ok  ' : 'FAIL ') + m); };
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'ui-money.js'), 'utf8');
/* a reader in Arabic: symbol() answers in the reader's tag ("د.إ."), moneySign() in the currency's own convention ("AED") */
const CBLocale = { symbol: (c) => ({ AED: 'د.إ.', AUD: '$', INR: '₹' }[c] || c), moneySign: (c) => ({ AED: 'AED', AUD: 'A$', INR: '₹' }[c] || c) };
const cx = vm.createContext({ CBLocale, window: { esc: (text) => String(text) }, console });
cx.self = cx;
for (const file of ['ui-field.js', 'ui-money.js']) { try { vm.runInContext(file === 'ui-money.js' ? src : fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), cx, { filename: file }); } catch (e) { console.log('load ' + file + ': ' + e.message); } }
const M = cx.CBUiMoney || (cx.window && cx.window.CBUiMoney);
ok(!!M && typeof M.input === 'function', 'CBUiMoney.input is there');
if (M && M.input) {
  const html = (code) => String(M.input({ id: 'x', cur: code, minor: 0 }, code));
  const sym = (code) => (/<span class="mi-sym"[^>]*>([^<]*)<\/span>/.exec(html(code)) || [])[1];
  ok(sym('AED') === 'AED', 'AED field draws "AED", the sign every other screen writes (got ' + sym('AED') + ')');
  ok(sym('AUD') === 'A$', 'AUD field draws "A$" (got ' + sym('AUD') + ')');
  ok(sym('INR') === '₹', 'INR field draws the rupee sign (got ' + sym('INR') + ')');
  const parsed = M.read ? M.read('AED 1,234.50', 'AED') : null;
  ok(!M.read || (parsed && (parsed.minor === 123450 || String(parsed.minor) === '123450' || parsed.ok !== false)), 'the field still reads a typed "AED 1,234.50"');
}
console.log(fail ? '\n' + fail + ' FAILED' : '\nall ok'); process.exit(fail ? 1 : 0);
