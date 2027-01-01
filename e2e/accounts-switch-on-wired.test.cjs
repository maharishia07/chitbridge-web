'use strict';
// @type: unit
/**
 * accounts-switch-on-wired.test.cjs - DW-07 (the owner's walk, 4 Dec): with the books off, pressing "Switch on" on Accounts must reach the ONE enable route.
 *
 * OWNS      the proof that the press is wired end to end: (1) the card's button (offCard) gets its click handler when the owner may switch and the setup is done, and the handler runs the
 *           confirm and then the one call; (2) CBLedger.run asks first, and only the confirm's OK sends: POST /api/books/enable through the page's api('booksEnable'); (3) the To do row's
 *           button (todo-switch-on) is wired to the same card; (4) a click that wires nothing (the handler line removed) is caught. The checklist's button is disabled on purpose while the country
 *           setup is still to do (step 1), and says why; that case is pinned too, so a greyed button is never mistaken for a dead one.
 * SCREEN    Accounts, books off (the off card, and the To do tab's "Not started yet · switch on")
 * CALLED BY ci.yml (the unit checks): node e2e/accounts-switch-on-wired.test.cjs
 * CARD      14-accounting/books-ledger
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('./lib/page-text.cjs');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8').split('\r\n').join('\n');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* ---- (2) the shared switch: CBLedger asks first, only the confirm sends, and what it sends is POST /api/books/enable ---- */
const shell = read('app/accounts-shell.js');
const switchFile = read('app/books-switch.js');
const start = switchFile.indexOf('var CBLedger = (function () {'), end = switchFile.indexOf('})();', start) + 5;
assert.ok(start > 0 && end > start, 'CBLedger is in books-switch.js');
const box = { tx: (x) => x, esc: (x) => String(x) };
vm.createContext(box);
vm.runInContext(switchFile.slice(start, end) + '\nthis.CBLedger = CBLedger;', box);
const calls = [], host = { api: (key, opts) => { calls.push([key, JSON.stringify(opts)]); return Promise.resolve({ ok: true }); } };
const events = []; let confirmOk = null;
const io = { ask: (title, body, okLabel, onOk) => { events.push('ask:' + okLabel); confirmOk = onOk; }, working: () => events.push('working'), call: (on) => box.CBLedger.call(host, on), done: () => events.push('done'), failed: () => events.push('failed') };
box.CBLedger.run(true, io);
assert.deepStrictEqual(events, ['ask:Switch on'], 'the press asks first and sends nothing');
assert.strictEqual(calls.length, 0, 'no request before the confirm');
ok('pressing Switch on asks first: the confirm is open, no request is sent yet');
(async () => {
  await confirmOk();
  assert.deepStrictEqual(calls, [['booksEnable', '{"body":{}}']], 'the confirm sends the one enable call');
  assert.deepStrictEqual(events, ['ask:Switch on', 'working', 'done']);
  ok('the confirm sends exactly one call: api("booksEnable", { body: {} })');
  assert.ok(/booksEnable:\s*\{\s*m:\s*'POST',\s*p:\s*'\/api\/books\/enable'/.test(shell), 'the route table maps booksEnable to POST /api/books/enable');
  ok('booksEnable is POST /api/books/enable (the one enable route)');

  /* ---- (1) and (3): the page wires the buttons ---- */
  const page = pageText('accounts.html');
  const wired = (text) => ({
    card: /const node = \$\('switchOn'\);\s*\n\s*if \(node && !pending\) node\.onclick = \(\) => switchOnRun\(node\);/.test(text),
    run: /function switchOnRun\(node\) \{\s*\n\s*CBLedger\.run\(true, \{[\s\S]*?call: \(on\) => CBLedger\.call\(\{ api: api \}, on\)/.test(text),
    todo: /todo-switch-on"\]'\);\s*\n\s*if \(switchOn\) switchOn\.onclick = \(\) => offCardChecked\(undefined, true\);/.test(text),
    /* first press: the To do press asks the question itself; the card it draws is not a second Switch on to find */
    asks: text.includes('if (pressed && !pending && node) switchOnRun(node);') && text.includes('async function offCardChecked(refusedItems, pressed, refusal)'),
    greyed: /switchButtonHTML\(greyed\)[\s\S]{0,300}\$\{greyed \? ' disabled aria-describedby="acc-switch-why"' : ''\}/.test(text) && /id="acc-switch-why"/.test(text)
  });
  const got = wired(page);
  assert.deepStrictEqual(got, { card: true, run: true, todo: true, asks: true, greyed: true }, JSON.stringify(got));
  ok('the off card wires its Switch on to switchOnRun, which runs the confirm and the one call');
  ok('the To do row\'s Switch on is wired (it opens the checked card)');
  ok('the checklist\'s button is greyed ON PURPOSE while the country setup is to do, with its reason beside it');

  /* ---- (4) a click that wires nothing is caught ---- */
  const unwired = page.replace("if (node && !pending) node.onclick = () => switchOnRun(node);", "");
  assert.notStrictEqual(unwired, page, 'the fixture removed the handler line');
  assert.strictEqual(wired(unwired).card, false, 'a card whose button wires nothing is caught');
  const noCall = page.replace("call: (on) => CBLedger.call({ api: api }, on),", "call: () => Promise.resolve(),");
  assert.notStrictEqual(noCall, page);
  assert.strictEqual(wired(noCall).run, false, 'a confirm that sends nothing is caught');
  const noTodo = page.replace("if (switchOn) switchOn.onclick = () => offCardChecked(undefined, true);", "");
  assert.notStrictEqual(noTodo, page);
  assert.strictEqual(wired(noTodo).todo, false, 'a To do button that wires nothing is caught');
  const noAsk = page.replace('if (pressed && !pending && node) switchOnRun(node);', '');
  assert.notStrictEqual(noAsk, page);
  assert.strictEqual(wired(noAsk).asks, false, 'a first press that only redraws the card (the lost first press) is caught');
  ok('MUTATION: the card handler, the call and the To do handler each removed are caught');
  console.log(ran + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
