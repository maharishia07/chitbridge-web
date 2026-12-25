/* tests/acc509-bank-home-screen.test.cjs — ACC-509 (P1, the owner 10 Dec 2026, walk P-01 · P-02 · W-111): the Bank home (BKS014) and the statement header read cleanly.
 * Each check fails when its fix is taken out (the fix named in the message):
 *   1 a month box says what to do: Done · Check · Sign off · Add (Missing for a seat that may not add) · "N to answer"; before the books / not begun / in progress say nothing (bkcNoteOf)
 *   2 the chart's value labels stand level (valueLabels 'ends') and a long figure on the first or last month is held inside the frame (chart-draw-views.js upright)
 *   3 the Focus button's corner is left free on the Statements bar, so it never overprints Add statement / Hide
 *   4 the trail over a statement's lines is "← Bank" only (the band names the account and the period)
 *   5 "Right account?" is a press in the More menu, not a chip in the band head (a compact band; the public demo band keeps its chip)
 * HAND-COMPUTED  13 months x one note: signed 2026-08 -> "Done"; signed then books moved 2026-09 -> "Check"; kept, not signed 2026-10 -> "Sign off"; no statement 2026-11 -> "Add" (may add) / "Missing" (read-only); 2026-12 in progress -> "".
 *   A long figure: "A$1,234,567.89" is 14 characters, about 14 x 6.8 = 95 px at 11px mono; on the first of 13 months (x = 640/13/2 = 24.6) it would start at -23 px, so it is anchored at the frame's edge (x 0, text-anchor start).
 * OWNS the proof of cap-bank-chart.js bkcNoteOf · chart-draw-views.js levelAnchor (ends) · accounts-page.css #bk_stmts>.bks-bar · cap-bank-home.js bankHomeTrailHtml · bank-band.js toggleHtml/RIGHT_SLOT · cap-bank-opening.js bankBandActsHtml.   CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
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
    bankHomeMayAdd: () => mayAdd, bkcServerFiles: (account, month) => (month === '2026-12' ? [{ open_lines: 3 }] : null), bhcOpenOf: (files) => files[0].open_lines
  };
  vm.createContext(ctx);
  const owedIn = chart.split('\n').filter((text) => text.startsWith('const bkcOwedIn')).join('');
  vm.runInContext(owedIn + '\n' + fn(chart, 'bkcToAnswer') + fn(chart, 'bkcStateOf') + fn(chart, 'bkcNoteOf') + "const bkcSignWords = " + chart.slice(chart.indexOf('const bkcSignWords = ') + 21, chart.indexOf('\n', chart.indexOf('const bkcSignWords = '))) + "\nconst bkcLapsed = (account, month) => !!BKST.data && BKST.data.months.indexOf(month) >= 0 && bankHomeLapsed(BKST.data, account, month);this.note = bkcNoteOf;", ctx);
  return ctx.note;
}
ok('1 a month box says Done · Check · Sign off · Add, and nothing where nothing is owed', () => {
  const note = chartWorld(true), account = { code: '1500', account_id: 'acc-1500' };
  assert.strictEqual(note(account, '2026-08'), 'Done');
  assert.strictEqual(note(account, '2026-09'), 'Check');
  assert.strictEqual(note(account, '2026-10'), 'Sign off');
  assert.strictEqual(note(account, '2026-11'), 'Add');
  assert.strictEqual(note(account, '2026-06'), 'Done', 'signed off with no file kept is still Done');
  assert.strictEqual(note(account, '2026-12'), '3 to answer', 'the month the server keeps a count for says the count first');
  ['2026-07', '2027-01'].forEach((month) => assert.strictEqual(note(account, month), '', month + ' is before the books or not begun: no word'));
});
ok('1b a seat that may not add is told Missing, never an Add it cannot press (show-action rule)', () => {
  assert.strictEqual(chartWorld(false)({ code: '1500', account_id: 'acc-1500' }, '2026-11'), 'Missing');
});

/* 2 · level value labels, held inside the frame */
const ctx2 = { console, esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) };
ctx2.window = ctx2; vm.createContext(ctx2);
vm.runInContext(pub('engine', 'chart-draw.js'), ctx2); vm.runInContext(pub('app', 'chart-draw-views.js'), ctx2); vm.runInContext(pub('app', 'chart-draw-axis.js'), ctx2); vm.runInContext(pub('app', 'chart-draw-period.js'), ctx2); vm.runInContext(pub('app', 'chart-draw-table.js'), ctx2);
const months = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'];
const bigPoints = months.map((key, i) => ({ key, label: key.slice(5), value: i === 0 ? 123456789 : i === 12 ? 98765432 : 5000 + i, title: key }));
const fmt = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 });
ok('2 level labels: no rotated figure, the first and last long figures stay inside the 640 frame', () => {
  const svg = ctx2.CBDraw.series('line', bigPoints, { fmt, tid: 't', valueLabels: 'ends', shownKeys: { '2026-04': 1, '2027-04': 1, '2026-12': 1 } }); /* the mount sets shownKeys from endsOf; the unit passes the same */
  assert.ok(!/rotate\(-90/.test(svg), 'no figure is turned on its side');
  const texts = [...svg.matchAll(/<text x="([\d.-]+)"[^>]*text-anchor="(\w+)"[^>]*data-testid="t-value"[^>]*>([^<]*)</g)].map((m) => ({ x: Number(m[1]), anchor: m[2], text: m[3] }));
  assert.strictEqual(texts.length, 3);
  const first = texts.find((t) => /1,234,567/.test(t.text)), last = texts.find((t) => /987,654/.test(t.text));
  assert.ok(first.anchor === 'middle' && first.x - first.text.length * 3.4 >= 0, 'the first long figure stays inside the frame: ' + JSON.stringify(first));
  assert.ok(last.anchor === 'middle' && last.x + last.text.length * 3.4 <= 640, 'the last long figure stays inside the frame: ' + JSON.stringify(last));
});
ok('2c level labels give the room back: the chart is 30 + 150 + 22 = 202 high, not 84 + 150 + 22 = 256, so the months and their words fit the box (the notes row was cut off at 1366x768)', () => {
  const level = ctx2.CBDraw.series('line', bigPoints, { fmt, tid: 't', valueLabels: 'ends' }), upright = ctx2.CBDraw.series('line', bigPoints, { fmt, tid: 't' });
  assert.ok(/viewBox="0 0 640 202"/.test(level), 'level: ' + (level.match(/viewBox="[^"]*"/) || [])[0]);
  assert.ok(/viewBox="0 0 640 202"/.test(upright), 'a line on the axis writes its figures level, so it keeps no tall room either'); /* 25 Dec: amounts level, never across a line */
  assert.ok(Number(/viewBox="0 0 640 (\d+)"/.exec(ctx2.CBDraw.series('columns', bigPoints, { fmt, tid: 't' }))[1]) >= 256, 'upright figures on columns keep their tall room');
});
ok('2b the bank chart stands every figure UPRIGHT (FW6-11, Athi 23 Dec): no level labels that print over each other', () => {
  assert.ok(!/valueLabels: 'ends'/.test(chart), 'the bank chart does not pass valueLabels ends');
});

/* 3 · the Focus corner */
ok('3 bank-redesign-1217: the Bank home is a frame, not a box: no Statements bar, no Hide, no Focus square over the page corner, the one primary button is in the title row', () => {
  const home = pub('app', 'cap-bank-statements.js');
  assert.ok(!/class="bks-bar"/.test(home) && !/tx\('Hide'\)/.test(home), 'the old bar and its Hide are gone');
  assert.ok(!/CBFocusPop\.mark\('#bk_stmts'/.test(pub('app', 'cap-books-focus.js')), 'the box is not poppable any more');
  assert.ok(/title_act/.test(pub('app', 'bank-frame.js')) && /id="title_act"/.test(pageText('accounts.html')), 'Add a statement is drawn into the title row slot');
});

ok('3b an unreadable figure is a sentence in the small type, never "Could not read your books" at 32px (ten accounts filled the page with it)', () => {
  assert.ok(/function bkcHeroSay\(hero, text, said\)/.test(chart) && /classList\.toggle\('bkc-said', !!said\)/.test(chart));
  assert.strictEqual((chart.match(/if \(hero\) bkcHeroSay\(hero,/g) || []).length, 2,'both the unreadable reply and the refusal say it small');
  assert.ok(/\.bkc-big\.bkc-said\{font-size:14px/.test(pub('app', 'accounts-page.css')));
});
ok('3c the statement list: More stays beside the buttons from 761px (one action row), and the amber box does not repeat the running-balance break the facts already say', () => {
  assert.ok(/@media \(min-width:761px\)\{#bk_body \.bk-acts #bk_primary\{display:contents\}#bk_body \.bk-acts \.bk-menu\{order:2\}/.test(pub('app', 'accounts-page.css')));
  const opening = pub('app', 'cap-bank-opening.js');
  const ctx = { bankFigures: () => ({}), tx: (s) => s, bkbE: String, bankLaterNote: () => [] };
  vm.createContext(ctx);
  vm.runInContext(fn(opening, 'bankWarnings') + opening.match(/const bankWarnSaidByBand = .*;/)[0] + fn(opening, 'bankOpeningUnworkedHtml') + fn(opening, 'bankWarnHtml') + "this.said = bankWarnHtml({ warnings: ['line 3 (row 5) 2026-09-25: the balance 10901640 does not follow from the line before (expected 11050000 cents)', 'Check the lines'] });", ctx);
  assert.ok(!/does not follow/.test(ctx.said) && /Check the lines/.test(ctx.said), 'the break is left to the facts; other warnings stay: ' + ctx.said);
  ctx.bankFigures = () => null;
  vm.runInContext("this.said2 = bankWarnHtml({ warnings: ['the balance 1 does not follow from the line before'] });", ctx);
  assert.ok(/does not follow/.test(ctx.said2), 'no band drawn (no closing balance): the amber box still says it');
});

ok('3d phone and many accounts: figures stack unclipped at 390; the chart is the month list on a phone; the year picker is one row; ten accounts leave the body its height', () => {
  const band = pub('app', 'bank-band.css'), css = pub('app', 'accounts-page.css'), views = pub('app', 'chart-draw-views.js');
  assert.ok(/@media \(max-width:700px\)\{[^}]*\}[^]*\.bb-row2 \.bb-tiles\{grid-template-columns:1fr\}[^]*\.bb-row2 \.bb-tiles \.lk-fig-v\{overflow:visible;text-overflow:clip;white-space:normal/.test(band), 'tiles stack, nothing clipped');
  assert.ok(/const bkcPhoneView = \(\) => \(window\.innerWidth <= 560 && CBDraw\.remembered\('cb\.bank\.chartView', null\) === null \? 'table' : undefined\)/.test(chart) && /view: bkcPhoneView\(\)/.test(chart), 'phone: the month list first');
  assert.ok(!/#bk_stmts:has\(\.bkc-many\)\{overflow-y:auto\}/.test(css), 'ten accounts on a phone: no box scrolls inside itself (bank-redesign-1217: the page scrolls)');
  assert.ok(/#bk_stmts \.cb-cv-period\{flex-wrap:nowrap\}#bk_stmts \.cb-cv-period \.cb-cv-select\{flex:1 1 0;min-width:0\}/.test(css), 'the Bank year picker stays on one row');
  assert.ok(/\.cb-cv-period\{display:flex;gap:8px;align-items:center;flex-wrap:wrap/.test(views), 'every other chart keeps the shared wrap, so nothing scrolls sideways at 390');
  assert.ok(!/\.bkh-body\{flex:1 1 auto;min-height:120px;overflow:auto/.test(css) && !/#bk_stmts:has\(\.bkh-body\)\{display:flex/.test(css) && /\.bkc-hero\.bkc-many\{flex-direction:row/.test(css) && /\(many \? ' bkc-many' : ''\)/.test(chart), 'many accounts: compact figures; the body has no scroll cap of its own');
});

/* 4 · the trail */
ok('4 the trail over the lines is "← Bank" only: no account name, no month (the band says them once)', () => {
  const ctx = { tx: (s) => s, bkhE: String, BANK_PAGE: { acct: '1500', month: '2026-10', to: '2026-10-31', accts: [{ code: '1500', name: 'Business bank account' }] } };
  vm.createContext(ctx);
  vm.runInContext(fn(pub('app', 'cap-bank-home.js'), 'bankAsAtHtml') + fn(pub('app', 'cap-bank-home.js'), 'bankHomeTrailHtml') + 'this.html = bankHomeTrailHtml();', ctx);
  assert.ok(/← Bank/.test(ctx.html) && !/Business bank account|October|›/.test(ctx.html), ctx.html);
});

/* 5 · Right account? in More */
ok('5 a compact band has no Right account? chip in its head; the host More menu carries it as an item with the same count; the public demo band (not compact) keeps its chip', () => {
  const root = { esc: String, document: { addEventListener() {} } };
  vm.runInNewContext(pub('app', 'bank-band.js'), { globalThis: root, window: root, monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }); /* the band names its dates with the page's monthNames (develop, 14 Dec) */
  const band = root.CBBankBand, items = ['ok', 'ok', 'bad'].map((state, i) => ({ id: 'f' + i, state, text: 'x' }));
  const actions = '<div class="bk-acts"><div class="bk-pop" role="menu">' + band.RIGHT_SLOT + '<button role="menuitem">The statement and sign-off</button></div></div>';
  const base = { tid: 'bank-finish', account: 'Business bank account', from: '2026-10-01', to: '2026-10-31', count: 3, right: items, actions, currency: 'AUD' };
  const compact = band.html(Object.assign({}, base, { compact: true }));
  assert.strictEqual((compact.match(/data-testid="bank-finish-toggle"/g) || []).length, 1, 'compact: exactly one press');
  assert.ok(compact.indexOf('bank-finish-toggle') > compact.indexOf('bk-pop') && /✓ 2 · ✕ 1/.test(compact), 'the press is inside the More menu and counts the same list');
  assert.ok(!/<!--bb-right-->/.test(compact), 'the slot is filled, never left in the page');
  const plain = band.html(Object.assign({}, base));
  assert.ok(plain.indexOf('bank-finish-toggle') >= 0 && plain.indexOf('bank-finish-toggle') < plain.indexOf('bk-acts'), 'not compact (the public demo): the chip stays in the head');
  const item = band.toggleHtml(items, 'bank-finish', true);
  assert.ok(/role="menuitem"/.test(item) && /bankMoreToggle\(false\)/.test(item), 'as a menu item it closes the menu when pressed');
  assert.ok(/CBBankBand\.RIGHT_SLOT/.test(pub('app', 'cap-bank-opening.js')), 'the page puts the slot at the top of its More menu');
});
ok('2d level label thinning is for the drawn chart only: 5 level months give the TABLE 5 figures and their words, the chart 2 labels; a month with no figure is blank (a dash in the list)', () => {
  const five = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((key, i) => ({ key, label: key.slice(5), value: i === 5 ? null : 10000000, title: key })); /* the real mount path: it picks the end labels itself, the Table must not follow them */
  let rows = null; ctx2.CBList = { mount: (body, spec) => { rows = spec.rows(); } };
  const mountOf = (view) => { const host = { ownerDocument: null, addEventListener() {}, querySelector: () => ({}), innerHTML: '' }; ctx2.CBDraw.seriesMount(host, five, { fmt, tid: 't', valueLabels: 'ends', view, storage: { getItem: () => null, setItem() {} }, noteOf: (key) => 'w' + String(key).slice(-2) }); return host; };
  mountOf('table');
  assert.strictEqual(rows.filter((row) => row.amount).length, 5, 'the table shows every month that has a figure');
  assert.ok(rows.slice(0, 5).every((row) => /^w\d\d$/.test(row.note)), 'and its word'); assert.strictEqual(rows[5].amount, '', 'no figure from the server: blank (the list shows a dash)');
  assert.strictEqual((mountOf('line').innerHTML.match(/data-testid="t-value"/g) || []).length, 2, 'the chart carries the two end labels only'); /* the amounts at the side are the axis, not labels of months */
});
console.log(n + ' checks passed');

/* tests/fin218-month-figure.test.cjs — the figure a month says "to answer" is the button's figure (toAdd), not every open line.
 * HAND: August holds 3 lines to answer and 2 that wait for the owner (open 5); September holds 0 to answer and 2 that wait (open 2). */
{
const home = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8').replace(/\r\n/g, '\n');
const line = (name) => { const found = home.split('\n').find((text) => text.indexOf('const ' + name + ' = ') === 0); assert.ok(found, name + ' is there'); return found; };

const counts = { '2026-08': { toAdd: 3, open: 5 }, '2026-09': { toAdd: 0, open: 2 } };
const box = { BANK_PAGE: { counts: {}, parsed: { from: '2026-08-01', to: '2026-09-30' } }, bankLineCounts: (month) => counts[month] };
vm.createContext(box);
const said = vm.runInContext(line('bankOpenInMonth') + '\n' + line('bankOpenLinesInMonth') + '\n[bankOpenInMonth("2026-08"), bankOpenInMonth("2026-09"), bankOpenInMonth("2026-10"), bankOpenLinesInMonth("2026-09"), bankOpenLinesInMonth("2026-10")]', box);
assert.deepStrictEqual(JSON.parse(JSON.stringify(said)), [3, 0, null, 2, 0]);
console.log('ok  a month says what is to answer (3, never 5); waiting lines still hold back Sign off; a month not read is null, never 0');

/* HAND: 242 lines, 17 of them with a guess. While the statement is signed only the 17 are left in toAdd: that leftover was stored and came back as "17 lines to answer" after a re-opening. */
const sheet = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8').replace(/\r\n/g, '\n');
const at = sheet.indexOf('function bkshTodo()'), todo = sheet.slice(at, sheet.indexOf('\n}\n', at) + 3);
const kept = (signed) => {
  const sent = [];
  const world = { BKSH: { ctl: {} }, bankLineCounts: () => ({ toAdd: signed ? 17 : 242 }), bankStoreSignedNow: () => signed, bkstKeepCount: (code, to, open) => sent.push(open), bkshStatementAccount: () => ({ code: '1500' }), bkshBook: () => ({ to: '2026-12-18' }) };
  vm.createContext(world);
  vm.runInContext(todo + '\nbkshTodo()', world);
  return sent;
};
assert.deepStrictEqual(kept(null), [242]);
assert.deepStrictEqual(kept({ open_lines: 0 }), []);
console.log('ok  the count is kept while the statement is open, never while it is signed');
}

/* tests/fin218-count-by-file.test.cjs — FIN-218: the count of lines to answer is written to the file the page read, not to the first file that ends that day.
 * HAND: account a1 keeps a quarter q (1 Jul to 30 Sep) and its last month m (1 to 30 Sep), and one October file o. */
{
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-statements.js'), 'utf8').replace(/\r\n/g, '\n');
const at = source.indexOf('async function bkstKeepCount');
const cut = (from) => source.slice(from, source.indexOf('\n}\n', from) + 3);
const code = cut(source.indexOf('function bkstFileRead(')) + cut(at);
const file = (id, from, to) => ({ id, account_id: 'a1', period_from: from, period_to: to, open_lines: null });

async function written(fileId, to) {
  const sent = [];
  const box = {
    BKST: { data: { accounts: [{ code: '1500', account_id: 'a1' }], files: [file('q', '2026-07-01', '2026-09-30'), file('m', '2026-09-01', '2026-09-30'), file('o', '2026-10-01', '2026-10-31')] } },
    BANK_PAGE: { fileId }, bkbMayAct: () => true, api: async (name, call) => { sent.push([call.params.id, call.body.open_lines]); },
    toast: () => {}, cbRefusalSaid: () => '', tx: (words) => words
  };
  vm.createContext(box);
  await vm.runInContext(code + '\nbkstKeepCount("1500", "' + to + '", 0)', box);
  return sent;
}

(async () => {
  assert.deepStrictEqual(await written('m', '2026-09-30'), [['m', 0]]);
  console.log('ok  the month was read: the month gets the count, not the quarter that ends the same day');
  assert.deepStrictEqual(await written('q', '2026-09-30'), [['q', 0]]);
  console.log('ok  the quarter was read: the quarter gets it');
  assert.deepStrictEqual(await written(null, '2026-10-31'), [['o', 0]]);
  console.log('ok  no id and one file ends that day: that file');
  assert.deepStrictEqual(await written(null, '2026-09-30'), []);
  console.log('ok  no id and two files end that day: neither is written');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
}
