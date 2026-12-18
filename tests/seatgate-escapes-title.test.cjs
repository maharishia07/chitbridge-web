/* tests/seatgate-escapes-title.test.cjs — CBRoles.seatGate writes the refusal into a title attribute through the page's ONE esc (helpers.js), so & < > " ' are all safe: unit, refusal and fail closed.
 *
 * OWNS      the check that public/app/role-names.js seatGate(what): an owner gets '' (no gate); a seat gets ` disabled title="<the one refusal, esc'd>"`; a refusal text holding & < > " '
 *           can neither end the attribute nor start a tag; the escaper is helpers.js's own esc (lifted from its source, never a second copy here); a missing refusal falls back to the one "cannot open this" sentence.
 * CALLED BY scripts/guards.cjs · CI. No browser, no network.
 * FLOW      helpers.js esc (lifted) + role-names.js in a vm → hostile text through tx → seatGate → the attribute string compared
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => { console.log('ok  ' + name); ran++; };

/** helpers.js's own esc, lifted by its text so this test never holds a second escaper */
const helpers = APP('helpers.js');
const escSource = /function esc\(v\) \{[\s\S]*?\n\}/.exec(helpers);
assert.ok(escSource, 'helpers.js defines esc');
const HOSTILE = 'Ask A&B <b>"now"</b> it\'s late';
/** a page: the one esc, a tx that returns the hostile text, and the seat (or none) */
function page(session) {
  const ctx = { SESSION: session, tx: () => HOSTILE };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(escSource[0], ctx);
  vm.runInContext(APP('role-names.js'), ctx);
  return ctx;
}
const seat = page({ actorId: 'a1' });
const gate = vm.runInContext("CBRoles.seatGate('owner')", seat);
assert.ok(/^ disabled title="[^"]*"$/.test(gate), 'a seat gets disabled + one title attribute that the text cannot end early: ' + gate);
assert.ok(!/[<>']/.test(gate.slice(' disabled title="'.length, -1)), 'no raw < > or quote inside the title');
assert.ok(gate.includes('A&amp;B') && gate.includes('&lt;b&gt;') && gate.includes('&quot;now&quot;') && gate.includes('it&#39;s'), '& < > " and \' are each escaped by the one esc: ' + gate);
ok('a seat\'s gate title escapes & < > " \' through the one esc');

assert.strictEqual(vm.runInContext("CBRoles.seatGate('owner')", page({})), '', 'the owner has no gate');
assert.strictEqual(vm.runInContext("CBRoles.seatGate('owner')", page(undefined)), '', 'no session: no gate');
ok('the owner (no actor) gets an empty gate');

const unknown = vm.runInContext("CBRoles.seatGate('no-such-thing')", seat);
assert.ok(unknown.startsWith(' disabled title="') && unknown.includes('A&amp;B'), 'an unknown action falls back to the one refusal, still escaped');
ok('an unknown action keeps the fallback sentence, escaped');

const roleSource = APP('role-names.js');
assert.ok(!/\.replace\(\/"\/g/.test(roleSource), 'no private quote escaper left in role-names.js');
ok('role-names.js holds no escaper of its own');
console.log(ran + ' checks');
