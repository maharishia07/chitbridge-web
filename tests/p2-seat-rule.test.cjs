/* tests/p2-seat-rule.test.cjs — Fable walk AU R4 (auditor lens, 28 Nov 2026) P2-2 · P2-6 · P2-7 · P2-8: the SEAT RULE (DISCIPLINES 3b) in the shared controls.
 * HAND: an auditor's grant reads only, so (P2-7) "＋ Entry", "Reverse this entry" and "Credit note" are drawn GREYED with the one sentence (CBBooksActing.seatRefusal), never live, and the entry sheet
 * says it before any request; (P2-6) a seat inside a client's books is shown no "close the day" notice (its link left the client for the firm's own till) and an auditor no to-do chores;
 * (P2-2) every tab the auditor's menu keeps is a row of accounts.html NAV, so its title, crumb and highlight are its own (no fall-back to the first row, "Trial balance");
 * (P2-8) the evidence pill always carries its words.
 * GUARD: P2SEAT_MUTATE=live (a write control drawn live for a refused seat) · =chores · =pill each go red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const M = process.env.P2SEAT_MUTATE || '';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };

let acting = read('public/app/books-acting.js');
const base = { tx: (s) => s, esc: String, CBBooksGrantApi: { HEADER: 'X-Books-For', ROLE_HEADER: 'X-Books-Role' } };
const sb = Object.assign({}, base); sb.window = sb; vm.createContext(sb); vm.runInContext(acting, sb);
const A = sb.CBBooksActing;
ok('seatRefusal: a sentence for the auditor, none for the adviser, the owner and no seat', () => {
  assert.strictEqual(A.seatRefusal(), '');
  A.enter({ id: 's1', name: 'One' }, 'auditor'); assert.ok(/read only/i.test(A.seatRefusal()), A.seatRefusal());
  A.enter({ id: 's1', name: 'One' }, 'adviser'); assert.strictEqual(A.seatRefusal(), '');
  A.leave(); assert.strictEqual(A.seatRefusal(), '');
});
ok('ownerChores: only the owner (or no firm seat) is shown "close the day"', () => {
  assert.strictEqual(A.ownerChores(), true);
  A.enter({ id: 's1', name: 'One' }, 'adviser'); assert.strictEqual(A.ownerChores(), false);
  A.enter({ id: 's1', name: 'One' }, 'auditor'); assert.strictEqual(A.ownerChores(), false);
  A.leave();
});

const cap = read('public/app/cap-books.js');
const fn = (name) => { const at = cap.indexOf('function ' + name + '('); assert.ok(at >= 0, name); const end = cap.indexOf(String.fromCharCode(10) + '}' + String.fromCharCode(10), at); return cap.slice(at, end + 2); };
function seatWorld(role) {
  const ctx = Object.assign({}, base); ctx.window = ctx; vm.createContext(ctx); vm.runInContext(acting, ctx);
  if (role) ctx.CBBooksActing.enter({ id: 's1', name: 'One' }, role);
  ctx.enOpen = () => {}; ctx.esc = String; ctx.tx = (s) => s; ctx.bkMountAttribute = () => ''; ctx.bkDbStep = () => null; ctx.bkDbPeriodRoot = null; ctx.SESSION = { role: 'entity' };
  let src = fn('bkSeatChores') + fn('bkSeatWhy') + fn('bkDvStepSlot');
  if (M === 'live') src = src.replace("function bkSeatWhy() {", "function bkSeatWhy() { return '';");
  if (M === 'chores') src = src.replace("day: !acting || acting.ownerChores()", "day: true");
  vm.runInContext(src, ctx);
  return ctx;
}
function stepSlot(role) {
  const ctx = seatWorld(role); const el = { innerHTML: '', querySelectorAll() { return [{}, {}, {}]; } };
  ctx.bkDvStepSlot({ preset: 'fy' }, { from: '2026-07-01', to: '2026-11-29' })(el);
  return el.innerHTML;
}
ok('P2-7: "＋ Entry" is greyed with the sentence for the auditor, live for the owner and the adviser', () => {
  const aud = stepSlot('auditor'), own = stepSlot('entity'), adv = stepSlot('adviser');
  const btn = (h) => (h.match(/<button[^>]*data-testid="db-add"[^>]*>/) || [''])[0];
  assert.ok(/ disabled /.test(btn(aud)) && /aria-disabled="true"/.test(btn(aud)) && /title="Read only/.test(btn(aud)), btn(aud));
  assert.ok(!/disabled/.test(btn(own)) && !/disabled/.test(btn(adv)), btn(own) + btn(adv));
  assert.ok(/data-cbsid="CMP007-B01"/.test(btn(aud)), 'the screen code stays');
});
ok('P2-6: the "not closed yet" and to-do notices are left out for a seat that cannot act on them', () => {
  const chores = (role) => seatWorld(role).bkSeatChores();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(chores('auditor'))), { day: false, todo: false });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(chores('adviser'))), { day: false, todo: true });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(chores(null))), { day: true, todo: true });
  assert.ok(cap.includes('bkDvChoreNotices(sales, stripDay, todoCounts, chores)') && cap.includes('!sales.day_closed && chores.day') && cap.includes('chores.todo ? notices.concat'), 'the head asks bkSeatChores');
});
ok('P2-7 guard: every write control of the Day book asks the seat rule', () => {
  ['db-add', 'db-credit', 'db-reverse', 'lg-reverse'].forEach((tid) => {
    const at = cap.indexOf(tid), near = cap.slice(Math.max(0, at - 900), at + 900);
    assert.ok(at > 0 && /bkSeatWhy|addWhy/.test(near), tid + ' does not ask the seat rule');
  });
  const entry = read('public/app/cap-entry.js');
  assert.ok(/function enSeatDenied[^]*?CBBooksActing.seatRefusal()/.test(entry) && /async function enOpen[^]*?enSeatDenied()[^]*?await Promise.all/.test(entry), 'the entry sheet says it before any request');
});
ok('P2-2: every tab the auditor keeps is a row of the accounts page menu, so none falls back to the first row', () => {
  const html = read('public/accounts.html');
  const tabs = (acting.match(/AUDITOR_TABS = \[([^\]]*)\]/) || [])[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  tabs.forEach((t) => assert.ok(html.includes("['" + t + "', '"), t + ' has no NAV row'));
  assert.ok(/\['daybook', 'Day book'/.test(html) && /\['ledgers', 'Ledgers'/.test(html));
});
ok('P2-8: the evidence pill always carries words', () => {
  let src = read('public/app/cap-evidence.js');
  if (M === 'pill') src = src.replace("chipMark(look) + ' ' + esc(look.word)", "chipMark(look) + (look.tone === 'quiet' ? '' : ' ' + esc(look.word))");
  const ctx = { tx: (s) => s, esc: String, document: undefined }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  const ev = ctx.CBEvidence.use({ raw() {} });
  const chip = (evidence) => ev.chip({ entry_id: 'e1', entry_no: 'JE-1', evidence });
  ['none', 'nodoc'].forEach((k) => { const h = chip(k === 'none' ? { count: 0, doc: 'd1' } : { count: 0 }); assert.ok(/>[^<]*(No file|No receipt)<\/button>/.test(h) || /(No file|No receipt)\s*<\/button>/.test(h), h); });
  assert.ok(/Evidence 2\s*<\/button>/.test(chip({ count: 2, doc: 'd1' })));
});
console.log(n + ' passed');
