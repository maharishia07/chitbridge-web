/* tests/firm-one-yes-1217.test.cjs — UNIT 04-network/ACC-176-AUDITOR-GRANT · walk 16 Dec 2026 realbooks row 15 (design 3.2: "Accept and choose access", web only)
 * Pure: books-grant-asks.js loaded with a fake window. The owner's Accept of a firm's request (i_am shop) hands over to the Give access sheet in one flow; the firm's end and a refusal do not.
 * MUTANTS (--mutants) undo the fix on a copy of the source and a rule must go red. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8');
global.esc = global.esc || ((s) => String(s));
const lift = (code, win) => new Function('window', code.replace(/\}\)\(typeof window[^\n]*$/, '})(window);'))(win);

/** mount the asks card with one waiting request, run `key` on it, finish the confirm; say which requests were handed to Give access */
async function answered(asksSrc, request, key) {
  const seen = { handed: [], run: null };
  const node = () => ({ setAttribute() {}, onclick: null, focus() {} });
  const win = { document: { getElementById: node }, CBBooksGrantWords: {}, tx: (s) => s };
  win.CBAction = { run: (_t, _fn, opts) => { seen.run = opts; } };
  win.CBList = { get: () => null, textHas: () => true };
  lift(asksSrc, win);
  let actions = null;
  const call = (m, p) => Promise.resolve(/asks/.test(p) ? { to_me: [request], by_me: [] } : {});
  await win.CBBooksGrantAsks.mount({ innerHTML: '' }, { call, sheet() {}, closeSheet() {}, mountList: (_h, cfg) => { actions = cfg.actions; }, afterAccept: (r) => seen.handed.push(r.edge_id) });
  actions.find((a) => a.id === key).run(request);
  seen.run.outcome();
  return seen;
}
const RULES = [
  (src) => answered(src, { edge_id: 'e1', i_am: 'shop', name: 'Harbour Ledger', bridge_id: 'B1' }, 'accept').then((seen) => assert.deepStrictEqual(seen.handed, ['e1'], 'the owner accepting a firm goes on to Give access on that firm')),
  (src) => answered(src, { edge_id: 'e2', i_am: 'firm', name: 'Client', bridge_id: 'B2' }, 'accept').then((seen) => assert.deepStrictEqual(seen.handed, [], 'the firm end only waits: no Give access sheet')),
  (src) => answered(src, { edge_id: 'e3', i_am: 'shop', name: 'X', bridge_id: 'B3' }, 'refuse').then((seen) => assert.deepStrictEqual(seen.handed, [], 'a refusal gives nothing'))
];
const member = read('books-grant-member.js');
const MEMBER_RULES = [
  () => {
    assert(/afterAccept: giveTo/.test(member), 'the asks card is handed giveTo');
    assert(/openGive\(firm\.bridge_id\)/.test(member), 'the sheet opens on the accepted firm');
    assert(/Connected, no access yet/.test(member), 'closed unfinished, the screen says connected with no access yet');
    assert(/giveForm\(parents, firm \? firm\.id : ''\)/.test(member), 'the firm is pre-picked in the Who box');
  }
];
(async () => {
  const src = read('books-grant-asks.js');
  for (const r of RULES) await r(src);
  MEMBER_RULES.forEach((r) => r());
  if (process.argv.includes('--mutants')) {
    const undone = src.replace("if (key === 'netApprove' && request.i_am === 'shop' && panel.o.afterAccept) return panel.o.afterAccept(request);", '');
    assert.notStrictEqual(undone, src, 'mutant anchor');
    let red = 0;
    for (const r of RULES) { try { await r(undone); } catch (_) { red++; } }
    assert(red >= 1, 'undoing the hand-over must turn a rule red');
  }
  console.log('firm-one-yes-1217 ok');
})().catch((e) => { console.error(e && e.message || e); process.exit(1); });
