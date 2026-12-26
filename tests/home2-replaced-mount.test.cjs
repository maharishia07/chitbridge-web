// @guard
/**
 * tests/home2-replaced-mount.test.cjs - HOME-FIN-CARD-2 (WALK-HOME-FIN-MISSING-1, back on develop after #1225): a Home 2 whose shell mount the page has replaced adopts nothing.
 *
 * The cause: the in-page sign-in mounts the shell again on the SAME element. The signed-out mount's Home 2 (out: true) stays alive on document cb:me and window resize; when /me lands it
 * ran adopt() and took the NEW mount's freshly painted cards out of `.cbsh-more` into its own detached rows. The live page then had no Finance spot ("Nothing needs you", no figure) and nothing asked again.
 * The rule: adopt() asks the shell it was mounted on (`shell.live()`, the one live-mount mark of CBShellFacts) and stops when that mount is gone.
 * No browser: the unit's own `replaced` is run on the shapes a shell gives, and the three places that carry the rule are pinned (adopt's first line, the shell api's live, the facts mark).
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const box = { document: { addEventListener() {} }, localStorage: { getItem: () => null } };
box.window = box;
vm.createContext(box);
vm.runInContext(read('public/app/home2-first.js'), box);
vm.runInContext(read('public/app/home2-doors.js'), box);
vm.runInContext(read('public/app/home2.js'), box);
const replaced = box.CBHome2.replaced;
let ran = 0;
const check = (name, fn) => { fn(); ran++; console.log('  ok   ' + name); };

check('a shell whose mount is gone is replaced', () => assert.strictEqual(replaced({ live: () => false }), true));
check('a live shell, a shell with no live() (a test shell) and no shell are not replaced', () => {
  assert.strictEqual(replaced({ live: () => true }), false);
  assert.strictEqual(replaced({}), false);
  assert.strictEqual(replaced(null), false);
});
check('adopt() stops first when its mount is replaced (undo the line and the old Home 2 takes the new cards)', () => {
  const home2 = read('public/app/home2.js');
  assert.ok(/function adopt\(home\) \{\s*if \(replaced\(home\.shell\)\) return;\s*adoptCards\(home\);/.test(home2));
});
check('the shell api hands out live() from the facts mark, and the facts mark counts mounts', () => {
  assert.ok(/live: function \(\) \{ return facts\.live\(\); \}/.test(read('public/app/shell.js')));
  assert.ok(/ctx\.el\.cbMountNo = \(ctx\.el\.cbMountNo \|\| 0\) \+ 1/.test(read('public/app/shell-facts.js')));
});
console.log('home2-replaced-mount: ' + ran + ' ok');
