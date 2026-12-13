/* tests/acc509-bank-home-screen.test.cjs — ACC-509 (P1, Athi 10 Dec 2026, walk P-01 · P-02 · W-111): the Bank home (BKS014) and the statement header read cleanly.
 * Each check fails when its fix is taken out (the fix named in the message):
 *   1 a month box says what to do: Done · Check · Sign off · Add (Missing for a seat that may not add) · "N to answer"; before the books / not begun / in progress say nothing (bkcNoteOf)
 *   2 the chart's value labels stand level (valueLabels 'ends') and a long figure on the first or last month is held inside the frame (chart-draw-views.js upright)
 *   3 the Focus button's corner is left free on the Statements bar, so it never overprints Add statement / Hide
 *   4 the trail over a statement's lines is "← Bank" only (the band names the account and the period)
 *   5 "Right account?" is a press in the More menu, not a chip in the band's head
 * HAND-COMPUTED  13 months x one note: signed 2026-08 -> "Done"; signed then books moved 2026-09 -> "Check"; kept, not signed 2026-10 -> "Sign off"; no statement 2026-11 -> "Add" (may add) / "Missing" (read-only); 2026-12 in progress -> "".
 *   A long figure: "A$1,234,567.89" is 14 characters, about 14 x 6.8 = 95 px at 11px mono; on the first of 13 months (x = 640/13/2 = 24.6) it would start at -23 px, so it is anchored at the frame's edge (x 0, text-anchor start).
 * OWNS the proof of cap-bank-chart.js bkcNoteOf · chart-draw-views.js upright (ends) · accounts-page.css #bk_stmts>.bks-bar · cap-bank-home.js bankHomeTrailHtml · bank-band.js toggleHtml/rightInMore · cap-bank.js bankMoreHtml.   CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pub = (...p) => fs.readFileSync(path.join(__dirname, '..', 'public', ...p), 'utf8').split('\r\n').join('\n');
/** the source of one top-level function, cut from its `function name(` to the next line that is only `}` */
function fn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' is in the source');
  const end = src.indexOf('\n}\n', start);
  return src.slice(start, end + 3);
}
let n = 0;
const ok = (name, body) => { body(); n++; console.log('  ok ' + name); };

/* 1 · the words under a month */
const chart = pub('app', 'cap-bank-chart.js');
function chartWorld(mayAdd) {
  const states = { '2026-08': 'signed', '2026-09': 'signed', '2026-10': 'open', '2026-11': 'missing', '2026-12': 'current', '2026-07': 'before', '2027-01': 'future', '2026-06': 'unfiled' };
  const ctx = {
    tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    BKST: { data: { months: Object.keys(states) } }, bankHomeStateOf: (data, account, month) => states[month], bankHomeLapsed: (data, account, month) => month === '2026-09',
    bankHomeMayAdd: () => mayAdd, bkbLoad: () => ({ n: 3, acct: '1500', to: '2026-12-20' })
  };
  vm.createContext(ctx);
  vm.runInContext(fn(chart, 'bkcToAnswer') + fn(chart, 'bkcStateOf') + fn(chart, 'bkcNoteOf') + "const bkcLapsed = (account, month) => !!BKST.data && BKST.data.months.indexOf(month) >= 0 && bankHomeLapsed(BKST.data, account, month);this.note = bkcNoteOf;", ctx);
  return ctx.note;
}
ok('1 a month box says Done · Check · Sign off · Add, and nothing where nothing is owed', () => {
  const note = chartWorld(true), account = { code: '1500', account_id: 'acc-1500' };
  assert.strictEqual(note(account, '2026-08'), 'Done');
  assert.strictEqual(note(account, '2026-09'), 'Check');
  assert.strictEqual(note(account, '2026-10'), 'Sign off');
  assert.strictEqual(note(account, '2026-11'), 'Add');
  assert.strictEqual(note(account, '2026-06'), 'Done', 'signed off with no file kept is still Done');
  assert.strictEqual(note(account, '2026-12'), '3 to answer', 'the month the device counted lines for says the count first');
  ['2026-07', '2027-01'].forEach((month) => assert.strictEqual(note(account, month), '', month + ' is before the books or not begun: no word'));
});
ok('1b a seat that may not add is told Missing, never an Add it cannot press (show-action rule)', () => {
  assert.strictEqual(chartWorld(false)({ code: '1500', account_id: 'acc-1500' }, '2026-11'), 'Missing');
});

/* 2 · level value labels, held inside the frame */
const ctx2 = { console, esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) };
ctx2.window = ctx2; vm.createContext(ctx2);
vm.runInContext(pub('engine', 'chart-draw.js'), ctx2); vm.runInContext(pub('app', 'chart-draw-views.js'), ctx2);
const months = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'];
const bigPoints = months.map((key, i) => ({ key, label: key.slice(5), value: i === 0 ? 123456789 : i === 12 ? 98765432 : 5000 + i, title: key }));
const fmt = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 });
ok('2 level labels: no rotated figure, the first and last long figures stay inside the 640 frame', () => {
  const svg = ctx2.CBDraw.series('line', bigPoints, { fmt, tid: 't', valueLabels: 'ends', shownKeys: { '2026-04': 1, '2027-04': 1, '2026-12': 1 } }); /* the mount sets shownKeys from endsOf; the unit passes the same */
  assert.ok(!/rotate\(-90/.test(svg), 'no figure is turned on its side');
  const texts = [...svg.matchAll(/<text x="([\d.-]+)"[^>]*text-anchor="(\w+)"[^>]*data-testid="t-value"[^>]*>([^<]*)</g)].map((m) => ({ x: Number(m[1]), anchor: m[2], text: m[3] }));
  assert.strictEqual(texts.length, 3);
  const first = texts.find((t) => /1,234,567/.test(t.text)), last = texts.find((t) => /987,654/.test(t.text));
  assert.ok(first.anchor === 'start' && first.x === 0, 'the first long figure starts at the frame edge: ' + JSON.stringify(first));
  assert.ok(last.anchor === 'end' && last.x === 640, 'the last long figure ends at the frame edge: ' + JSON.stringify(last));
});
ok('2b the bank chart asks for level labels, so the Reports charts and this one read alike', () => {
  assert.ok(/valueLabels: 'ends'/.test(chart), "the bank chart passes valueLabels: 'ends'");
});

/* 3 · the Focus corner */
ok('3 the Statements bar leaves the top-right corner to the Focus button (48 px > the button\'s 40)', () => {
  const css = pub('app', 'accounts-page.css');
  assert.ok(/#bk_stmts>\.bks-bar\{padding-inline-end:48px\}/.test(css));
  assert.ok(/left = Math\.min\(rect\.right, root\.innerWidth\) - 40/.test(pub('app', 'focus-pop.js')), 'the button still sits 40 px in from the box edge');
});

/* 4 · the trail */
ok('4 the trail over the lines is "← Bank" only: no account name, no month (the band says them once)', () => {
  const ctx = { tx: (s) => s, bkhE: String, BKB: { acct: '1500', month: '2026-10', to: '2026-10-31', accts: [{ code: '1500', name: 'Business bank account' }] } };
  vm.createContext(ctx);
  vm.runInContext(fn(pub('app', 'cap-bank-home.js'), 'bankHomeTrailHtml') + 'this.html = bankHomeTrailHtml();', ctx);
  assert.ok(/← Bank/.test(ctx.html) && !/Business bank account|October|›/.test(ctx.html), ctx.html);
});

/* 5 · Right account? in More */
ok('5 the band head carries no Right account? chip when the host puts it in More; More carries it as a menu item with the same count', () => {
  const root = { esc: String, document: { addEventListener() {} } };
  vm.runInNewContext(pub('app', 'bank-band.js'), { globalThis: root, window: root });
  const band = root.CBBankBand, items = ['ok', 'ok', 'bad'].map((state, i) => ({ id: 'f' + i, state, text: 'x' }));
  const base = { tid: 'bank-finish', account: 'Business bank account', from: '2026-10-01', to: '2026-10-31', count: 3, right: items, statement: 'A$1.00', books: 'A$1.00', difference: 'A$0.00', total: 3, inBooks: 3, currency: 'AUD' };
  assert.ok(/data-testid="bank-finish-toggle"/.test(band.html(Object.assign({}, base))), 'default: the chip is in the head (the public demo is unchanged)');
  assert.ok(!/bank-finish-toggle/.test(band.html(Object.assign({}, base, { rightInMore: true }))), 'rightInMore: no chip in the head');
  const item = band.toggleHtml(items, 'bank-finish', true);
  assert.ok(/role="menuitem"/.test(item) && /data-bb-toggle/.test(item) && /✓ 2 · ✕ 1/.test(item), item);
  const ctx = { tx: (s) => s, bkbE: String, CBBankBand: band, bankStoreState: { mode: 'local' }, bankMoreSignAgain: () => '' };
  vm.createContext(ctx);
  vm.runInContext(fn(pub('app', 'cap-bank.js'), 'bankMoreHtml') + 'this.more = bankMoreHtml(null, false, "", right);', Object.assign(ctx, { right: items }));
  assert.ok(/bk-pop[^]*data-bb-toggle[^]*bank-finish-toggle/.test(ctx.more), 'the press is inside the More menu');
  const none = { tx: (s) => s, bkbE: String, CBBankBand: band, bankMoreSignAgain: () => '', right: null };
  vm.createContext(none); vm.runInContext(fn(pub('app', 'cap-bank.js'), 'bankMoreHtml') + 'this.more = bankMoreHtml(null, false, "", right);', none);
  assert.ok(!/data-bb-toggle/.test(none.more), 'no facts, no press');
  assert.ok(/right, rightInMore: true/.test(pub('app', 'cap-bank.js')), 'the page asks the band to leave the chip out');
});
console.log(n + ' checks passed');
