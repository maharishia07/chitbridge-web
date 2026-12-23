'use strict';
// @type: unit
/**
 * home-repaint-quiet-1223.test.cjs - SPD-1223 (rehearsal P1-8b): Home repainted ~60 times a second at rest. The shell's MutationObserver (home2.js observeShell) answers every change in a panel with a repaint,
 * and paintSoon wrote its "Coming soon" line on EVERY repaint, so each repaint was the change that asked for the next. A repaint that finds the words unchanged must write nothing.
 * OWNS      paintSoon run three times over a stand-in panel: only the first run writes.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      public/app/home2.js (setText, paintSoon) -> stand-in panel and line that count their textContent writes
 * CARD      01-home-and-shell/home
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'home2.js'), 'utf8').split('\r\n').join('\n');
const cut = (from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a + from.length); assert.ok(a > 0 && b > a, from + ' is in home2.js'); return text.slice(a, b); };
const src = [cut('  function setText(', '  /** the group'), cut('  function paintSoon(', '  /** every group')].join('\n');
let writes = 0, content = '';
const line = { hidden: false, onclick: null, get textContent() { return content; }, set textContent(value) { writes++; content = value; } };
const card = { classList: { add() {}, contains: (name) => name === 'off' }, querySelector: () => null };
const panel = { classList: { contains: () => false, toggle() {} } };
const sandbox = { root: {}, cardsOf: () => [card], lineOf: () => line };
vm.createContext(sandbox);
vm.runInContext(src + '\n;this.api = { paintSoon: paintSoon };', sandbox);
sandbox.api.paintSoon(panel);
assert.strictEqual(writes, 1, 'the first repaint writes the line');
sandbox.api.paintSoon(panel);
sandbox.api.paintSoon(panel);
assert.strictEqual(writes, 1, 'a repaint that finds the same words writes nothing (else the observer repaints forever)');
console.log('home-repaint-quiet-1223: ok');
