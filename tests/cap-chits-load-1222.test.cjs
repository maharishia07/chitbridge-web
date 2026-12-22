/* cap-chits-load-1222.test.cjs — T1: the four chit-governance screens (register, three-way match, disputes, service clock) LOADED and CALLED (22 Dec 2026, cov-cap-1222)
 * OWNS      public/app/cap-register.js (bands, heat map, link, columns, closure statement), public/app/cap-match.js (difference and billed words, the gap note, the
 *           detail, the dispute draft and its send), public/app/cap-dispute.js (the roster helpers, the banner, and the Disputes queue through CBDispute.mount)
 *           and public/app/cap-service.js (the duration word, the two clocks, a pause row, the open and the first paint), each run in a vm under its REAL file name
 *           (the run recorder credits a vm-loaded script only under an absolute path), with the page's few neighbours stubbed and a hand-worked answer for each call.
 * CALLED BY the web CI run (node tests/cap-chits-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed.
 *           Not done here (inline in a .html, listed in the PR): RAIDA_KINDS and RAIDA_ENDINGS live in public/app.html and are stubbed below with the words the register shows.
 * CARD      03-disputes-service-and-register/raida-register-and-report
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const escJs = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const txf = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '{' + k + '}'));
/** a vm context has its own Object/Array: compare by value */
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 400));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '» in ' + String(html).slice(0, 400));
const later = () => new Promise((resolve) => setImmediate(resolve));
function run(file, extra) {
  const box = Object.assign({ console, esc, escJs, tx: (s) => s, txf, setTimeout, clearTimeout }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}
const RAIDA_KINDS = { risk: { icon: '⚠️', label: 'Risk' }, issue: { icon: '🔴', label: 'Issue' }, action: { icon: '➡️', label: 'Action' } };
const RAIDA_ENDINGS = { resolved: { label: 'Resolved' }, accepted: { label: 'Accepted' }, action: { label: 'Action' } };

(async () => {
  /* ───────── the register ───────── */
  const R = () => run('cap-register.js', { RAIDA_KINDS, RAIDA_ENDINGS });

  await say('register words: an icon, a label and an ending of a known kind come from the table; an unknown one gets a dot and its own key', () => {
    const r = R();
    assert.strictEqual(r.rgIcon('risk'), '⚠️');
    assert.strictEqual(r.rgIcon('zzz'), '•');
    assert.strictEqual(r.rgLabel('issue'), 'Issue');
    assert.strictEqual(r.rgLabel('zzz'), 'zzz');
    assert.strictEqual(r.rgEnding('accepted'), 'Accepted');
    assert.strictEqual(r.rgEnding('lapsed'), 'lapsed');
    assert.strictEqual(r.rgRespLabel('treat'), 'Treat');
    assert.strictEqual(r.rgRespLabel('ignore'), 'ignore');
    has(r.rgBand('Open', 3), 'Open · 3</div>');
    lacks(r.rgBand('Open', null), '·');
  });

  await say('rgBandOf: no band for an unrated entry; 15 and over is extreme, 10 high, 5 medium, under 5 low', () => {
    const r = R();
    assert.strictEqual(r.rgBandOf(0), null);
    assert.strictEqual(r.rgBandOf(25).label, 'Extreme');
    assert.strictEqual(r.rgBandOf(15).label, 'Extreme');
    assert.strictEqual(r.rgBandOf(14).label, 'High');
    assert.strictEqual(r.rgBandOf(10).label, 'High');
    assert.strictEqual(r.rgBandOf(9).label, 'Medium');
    assert.strictEqual(r.rgBandOf(5).label, 'Medium');
    assert.strictEqual(r.rgBandOf(4).label, 'Low');
    assert.strictEqual(r.rgBandOf(1).fg, 'var(--grey)');
    assert.strictEqual(r.rgBandOf(20).fg, 'var(--disp)');
  });

  await say('rgCell: likelihood × severity and the score in the band colour; an unrated cell is a dash', () => {
    const r = R();
    const cell = r.rgCell(3, 4, 12);
    has(cell, '>3×4</span>');
    has(cell, 'color:var(--disp)');
    has(cell, '>12</span>');
    has(r.rgCell(0, 0, 0), '—');
  });

  await say('rgHeat: open rated entries only, residual where both residual figures are set, 5 rows of 5 cells, counts coloured by their own band', () => {
    const r = R();
    const entries = [
      { open: true, likelihood: 4, severity: 5 },
      { open: true, likelihood: 4, severity: 5 },
      { open: true, likelihood: 2, severity: 3, residual_likelihood: 1, residual_severity: 1 },
      { open: true, likelihood: 3, severity: 3, residual_likelihood: 1 },
      { open: false, likelihood: 5, severity: 5 },
      { open: true, severity: 3 }
    ];
    const html = r.rgHeat(entries);
    /* 4×5 holds two (score 20, extreme); the third counts at its residual 1×1 (score 1, low); the fourth has only one residual figure so it stays at 3×3 (score 9, medium) */
    has(html, '<td class="rg-hc" style="color:var(--disp);font-weight:700">2</td>');
    has(html, '<td class="rg-hc" style="color:var(--grey);font-weight:700">1</td>');
    has(html, '<td class="rg-hc" style="color:var(--warn-2);font-weight:700">1</td>');
    assert.strictEqual(html.split('class="rg-hc"').length - 1, 25);
    assert.strictEqual(html.split('>·</td>').length - 1, 22);
    has(html, 'residual where set');
    assert.strictEqual(r.rgHeat([{ open: false, likelihood: 1, severity: 1 }]), '');
    lacks(r.rgHeat([{ open: true, likelihood: 1, severity: 1 }]), 'residual where set');
  });

  await say('rgLinkTo: a standalone entry says so; a chit entry links to the order under its particulars, else its subject, else "the order"', () => {
    const r = R();
    has(r.rgLinkTo({}), 'standalone');
    const link = r.rgLinkTo({ chit_id: 'c9', particulars: 'Pump <seal>' });
    has(link, 'openChit(&quot;c9&quot;)');
    has(link, 'Pump &lt;seal&gt; ↗');
    has(r.rgLinkTo({ chit_id: 'c9', subject: 'Roof' }), 'Roof ↗');
    has(r.rgLinkTo({ chit_id: 'c9' }), 'the order ↗');
  });

  await say('the register grid: fifteen columns, the header and the template in the one order', () => {
    const r = R();
    const keys = [...r.rgHead().matchAll(/data-col="(\w+)"/g)].map((m) => m[1]);
    assert.strictEqual(keys.join(','), 'id,type,what,inherent,response,treatment,residual,verify,owner,where,due,review,register,raised,status');
    assert.strictEqual(r.rgTpl(), '64px 108px minmax(200px,1.3fr) 86px 96px minmax(140px,1fr) 86px 92px 96px minmax(120px,1fr) 92px 92px minmax(130px,1fr) 92px 100px');
  });

  await say('scoped entries and the register rail: one register selected narrows the list; the rail counts open entries per register and shows a closed one ticked', () => {
    const r = R();
    r.RG.report = { full: true, entries: [{ subject_id: 's1', open: true }, { subject_id: 's1', open: false }, { subject_id: 's2', open: true }] };
    r.RG.subjects = [{ subject_id: 's1', name: 'Plant risks' }, { subject_id: 's2', name: 'Roof', closed_at: '2026-10-01' }];
    assert.strictEqual(r.rgEntries().length, 3);
    assert.strictEqual(r.rgScoped().length, 3);
    r.RG.sel = 's1';
    assert.strictEqual(r.rgScoped().length, 2);
    assert.strictEqual(r.rgSubjectName('s2'), 'Roof');
    assert.strictEqual(r.rgSubjectName('nope'), null);
    const rail = r.rgRegisterRail();
    has(rail, 'All registers <b>2</b>');
    has(rail, 'Plant risks <b>1</b>');
    has(rail, 'Roof <b>1</b> ✓');
    has(rail, 'class="on"');
    r.RG.subjects = [];
    assert.strictEqual(r.rgRegisterRail(), '');
    r.RG.subjects = null;
    assert.strictEqual(r.rgRegisterRail(), '');
  });

  await say('rgFail and rgWhy: the off register is said in words, else the failure\'s own words', () => {
    const r = run('cap-register.js', { RAIDA_KINDS, RAIDA_ENDINGS, registerOffWords: (e) => (e && e.code === 'CAPABILITY_OFF' ? 'The register is off.' : ''), MSG: { fail: (verb, e) => 'Could not ' + verb + ': ' + e.message } });
    assert.strictEqual(r.rgFail('save', { code: 'CAPABILITY_OFF' }), 'The register is off.');
    assert.strictEqual(r.rgFail('save', { message: 'boom' }), 'Could not save: boom');
    assert.strictEqual(r.rgWhy({ code: 'CAPABILITY_OFF' }, 'x'), 'The register is off.');
    assert.strictEqual(r.rgWhy({ message: 'boom' }, 'x'), 'boom');
    assert.strictEqual(r.rgWhy(null, 'fallback'), 'fallback');
  });

  await say('rgClosure: grouped by what came out of it, the abandoned apart, the open ones named behind the gate', () => {
    const r = R();
    r.RG.report = { full: true, entries: [
      { kind: 'risk', body: 'Pump seal', open: false, ending: 'closed', disposition: 'resolved', closed_note: 'replaced', closed_by: 'Asha', owner: 'Ravi' },
      { kind: 'issue', body: 'Late truck', open: false, ending: 'closed', disposition: 'accepted', evidence: { ref: 'DOC-7' } },
      { kind: 'action', body: 'Train staff', open: false, ending: 'closed', disposition: 'action' },
      { kind: 'risk', body: 'Mould', open: true },
      { kind: 'risk', body: 'Orphaned', open: false, ending: 'closed_by_order' }
    ] };
    const html = r.rgClosure();
    has(html, 'Closure statement for <b style="color:var(--on-card)">every register</b> — 5 recorded, 3 ended, 1 open.');
    has(html, 'Work came out of it · 1</div>');
    has(html, 'Carried knowingly · 1</div>');
    has(html, 'Settled · 1</div>');
    assert.ok(html.indexOf('Work came out of it') < html.indexOf('Carried knowingly') && html.indexOf('Carried knowingly') < html.indexOf('Settled'));
    has(html, 'replaced · Asha · owner Ravi');
    has(html, 'no note · evidence DOC-7');
    has(html, 'Nobody answered these</span> · 1</div>');
    has(html, '1 still open');
    has(html, '⚠️ Mould');
    lacks(html, 'register-close');
    r.RG.sel = 's1';
    r.RG.subjects = [{ subject_id: 's1', name: 'Plant' }];
    r.RG.report.entries.forEach((e) => { e.subject_id = 's1'; });
    r.RG.report.entries.pop(); r.RG.report.entries.splice(3, 1); /* nothing open, nothing abandoned */
    const closed = r.rgClosure();
    has(closed, 'register-close');
    lacks(closed, 'still open');
    has(closed, 'Closure statement for <b style="color:var(--on-card)">Plant</b>');
  });

  await say('rgClosure: not the full register, and an empty register, each say so', () => {
    const r = R();
    r.RG.report = { full: false, entries: [] };
    has(r.rgClosure(), 'Closure needs the full register (b185).');
    r.RG.report = { full: true, entries: [] };
    has(r.rgClosure(), 'Nothing recorded, so there is nothing to close out.');
  });

  /* ───────── the three-way match ───────── */
  const M = (extra) => run('cap-match.js', Object.assign({ inr: (n) => String(n), fmtMoney: (n, cur, dash) => (n == null ? dash : cur + ' ' + n), myCur: () => 'INR', UI: { nav: 'match' }, bgRenderApp() {}, renderApp() {} }, extra || {}));

  await say('matchOtherUnits and matchDiffWords: short and excess in the ordered unit, the other-unit counts beside them, billed-more last', () => {
    const m = M();
    assert.strictEqual(m.matchOtherUnits({ difference: 0 }), '');
    assert.strictEqual(m.matchOtherUnits({ counted_in_another_unit: true, other_units: [] }), '');
    assert.strictEqual(m.matchOtherUnits({ counted_in_another_unit: true, other_units: [{ unit: 'dozen', mine: 2, theirs: null }, { unit: 'box', mine: 4, theirs: 5 }] }), 'counted in another unit: dozen mine 2 / theirs — · counted in another unit: box mine 4 / theirs 5');
    assert.strictEqual(m.matchDiffWords({ difference: -3 }), 'short 3');
    assert.strictEqual(m.matchDiffWords({ difference: 2, billed_more: true }), 'excess 2 · Billed more than received');
    assert.strictEqual(m.matchDiffWords({ difference: 0 }), '');
    assert.strictEqual(m.matchDiffWords({ difference: -6, counted_in_another_unit: true, other_units: [{ unit: 'dozen', mine: 2, theirs: 0 }] }), 'short 6 · counted in another unit: dozen mine 2 / theirs 0');
  });

  await say('matchBilledWords and the Received cell: the billed quantity says its unit; a bill in another unit says so; nothing known says nothing, never 0', () => {
    const m = M();
    assert.strictEqual(m.matchBilledWords({ billed: 5, billed_unit: 'kg' }), 'billed 5 kg');
    assert.strictEqual(m.matchBilledWords({ billed: 0 }), 'billed 0');
    assert.strictEqual(m.matchBilledWords({ billed: null, billed_unit: 'box' }), 'billed in box');
    assert.strictEqual(m.matchBilledWords({}), '');
    const cell = m.matchReceivedCell({ received: 4, billed: 5, billed_unit: 'kg' });
    assert.ok(cell.startsWith('<td '));
    has(cell, '>4<div');
    has(cell, 'data-testid="match-billed">billed 5 kg</div></td>');
    lacks(m.matchReceivedCell({ received: 4 }), 'match-billed');
    has(m.matchBilledUnmatched({ billed_unmatched: 2 }), 'Billed lines not on your order: 2</div>');
    assert.strictEqual(m.matchBilledUnmatched({ billed_unmatched: 0 }), '');
    assert.strictEqual(m.matchBilledUnmatched({}), '');
  });

  await say('matchDiffCell: the words in warn colour with the door\'s reason after (escaped); an agreeing line says agrees in ok colour', () => {
    const m = M();
    const off = m.matchDiffCell({ difference: -1, reason: 'damaged <box>' });
    has(off, 'color:var(--warn);font-weight:700');
    has(off, '>short 1 · damaged &lt;box&gt;</td>');
    const ok = m.matchDiffCell({ difference: 0, reason: null });
    has(ok, 'color:var(--ok);font-weight:400');
    has(ok, '>agrees</td>');
  });

  await say('matchReceivedFig and matchFig: received tax in when the api carries it, before tax when it does not', () => {
    const m = M();
    const taxed = m.matchReceivedFig({ received_with_tax: 1180, received_total: 1000 });
    has(taxed, 'INR 1180');
    has(taxed, 'what your own door counted, tax in');
    const plain = m.matchReceivedFig({ received_with_tax: null, received_total: 1000 });
    has(plain, 'INR 1000');
    has(plain, 'what your own door counted, before tax');
    has(m.matchFig('Ordered', '99', 'note'), '>Ordered</div>');
  });

  await say('matchGapNote: worded from the api\'s money code; a round-off is calm, a gap is named only when every line closed, another currency is never compared', () => {
    const m = M();
    const agreed = [{ state: 'agreed' }, { state: 'agreed' }];
    const roundOff = m.matchGapNote({ lines: agreed, money_gap: -3, money_code: 'round_off' });
    has(roundOff, 'Their bill is 3 off: their round-off.');
    has(roundOff, 'color:var(--grey)');
    const more = m.matchGapNote({ lines: agreed, money_gap: 50, money_code: 'gap' });
    has(more, 'You counted 50 more than they billed.');
    has(more, 'color:var(--warn)');
    has(m.matchGapNote({ lines: agreed, money_gap: -50, money_code: 'gap' }), 'They billed 50 more than you counted.');
    assert.strictEqual(m.matchGapNote({ lines: [{ state: 'agreed' }, { state: 'open' }], money_gap: 50, money_code: 'gap' }), '');
    assert.strictEqual(m.matchGapNote({ lines: agreed, money_gap: 0, money_code: 'gap' }), '');
    assert.strictEqual(m.matchGapNote({ lines: agreed, money_gap: null, money_code: 'gap' }), '');
    has(m.matchGapNote({ lines: [{ state: 'open' }], money_gap: 9, money_code: 'currency_mismatch' }), 'Their bill is in another currency, so it is not compared.');
  });

  const ORDER = { chit_id: 'c1', party: 'Acme Supply', party_id: 'p1', at: '2026-10-03T09:00:00Z', subject: 'PO 7', verdict: 'differs', ordered_total: 1000, received_total: 800, received_with_tax: null, invoiced_total: 1000, invoiced_from: 'their chit', money_gap: 120, money_code: 'gap', billed_unmatched: 0, receipts: [{ no: 'R-1', their_bill_no: 'B-9' }, { no: 'R-2' }], lines: [{ name: 'Rice', unit: 'kg', ordered: 10, received: 8, difference: -2, state: 'agreed', billed: 8, billed_unit: 'kg', reason: 'sack torn' }, { name: 'Salt', unit: 'kg', ordered: 5, received: 5, difference: 0, state: 'agreed' }] };

  await say('matchDetail: one row a line, the three figures, the receipts, and the dispute button only on a differing order', () => {
    const m = M();
    const html = m.matchDetail(ORDER);
    assert.strictEqual(html.split('data-testid="match-line"').length - 1, 2);
    has(html, 'INR 1000');
    has(html, 'INR 800');
    has(html, 'their chit');
    has(html, 'R-1 (their bill B-9) · R-2');
    has(html, 'data-testid="match-dispute"');
    has(html, "matchDispute('c1')");
    has(html, "openChit('c1')");
    has(html, 'You counted 120 more than they billed.');
    const agrees = m.matchDetail(Object.assign({}, ORDER, { verdict: 'agreed', receipts: [] }));
    lacks(agrees, 'data-testid="match-dispute"');
    lacks(agrees, 'Receipts:');
    has(agrees, 'their chit');
    has(m.matchDetail(Object.assign({}, ORDER, { invoiced_from: null })), 'no bill of theirs yet');
  });

  await say('matchCard and matchScreen: the chips count the verdicts, the chosen state lists its orders, an open card shows its detail', () => {
    const m = M();
    m.MATCH.rows = [ORDER, Object.assign({}, ORDER, { chit_id: 'c2', verdict: 'differs', party: null }), Object.assign({}, ORDER, { chit_id: 'c3', verdict: 'agreed' })];
    const screen = m.matchScreen();
    has(screen, 'Does not agree <b>2</b></button>');
    has(screen, 'Agrees <b>1</b></button>');
    has(screen, 'Not arrived <b>0</b></button>');
    has(screen, 'Everything</button>');
    assert.strictEqual(screen.split('data-testid="match-order"').length - 1, 2);
    has(screen, 'a supplier');
    has(screen, '2026-10-03 · PO 7');
    has(screen, '<option value="90" selected>last 90 days</option>');
    m.MATCH.only = 'all';
    assert.strictEqual(m.matchScreen().split('data-testid="match-order"').length - 1, 3);
    m.MATCH.only = 'awaited';
    has(m.matchScreen(), 'Nothing in this state. Try another chip above.');
    m.MATCH.rows = [];
    has(m.matchScreen(), 'No purchase orders yet.');
    m.MATCH.rows = [ORDER]; m.MATCH.only = 'differs'; m.MATCH.open = 'c1';
    has(m.matchCard(ORDER), 'aria-expanded="true"');
    has(m.matchCard(ORDER), 'data-testid="match-line"');
    m.MATCH.open = null;
    lacks(m.matchCard(ORDER), 'data-testid="match-line"');
    has(m.matchCard(ORDER), 'Does not agree');
    m.MATCH.error = 'No answer'; m.MATCH.rows = [ORDER];
    has(m.matchScreen(), 'No answer');
  });

  await say('matchLoad: every page of the list into the rows, the error cleared; a failed read leaves no rows and says why', async () => {
    const asked = [];
    let fail = false;
    const m = M({ apiEveryPage: async (key, field, opts) => { asked.push([key, field, opts.query.days]); if (fail) throw new Error('down'); return { orders: [{ chit_id: 'c1' }] }; }, failWords: (e, w) => w + ': ' + e.message });
    await m.matchLoad();
    same(asked, [['matchList', 'orders', 90]]);
    assert.strictEqual(m.MATCH.rows.length, 1);
    await m.matchLoad();
    assert.strictEqual(asked.length, 1, 'rows already read are not read again');
    fail = true;
    await m.matchLoad(true);
    assert.strictEqual(m.MATCH.rows.length, 0);
    assert.strictEqual(m.MATCH.error, 'Could not read your orders: down');
    assert.strictEqual(m.MATCH.busy, false);
  });

  await say('matchDispute: the reason is drafted from what the screen sees, line by line, with the money gap after; matchDisputeSend holds a short reason back and sends the quantity dispute', async () => {
    const shown = [], toasts = [], posted = [];
    let reasonBox = { value: '  short  ' };
    const m = M({
      modal: (html) => shown.push(html), toast: (t) => toasts.push(t), closeModal() {}, document: { getElementById: () => reasonBox },
      api: async (key, opts) => { posted.push([key, opts]); return {}; }, apiEveryPage: async () => ({ orders: [] }), failWords: () => 'x'
    });
    m.MATCH.rows = [ORDER];
    m.matchDispute('c1');
    has(shown[0], 'Rice: ordered 10 kg, received 8, billed 8 kg (short 2) — sack torn');
    lacks(shown[0], 'Salt:');
    has(shown[0], 'We counted 120 more than billed.');
    has(shown[0], "matchDisputeSend('c1')");
    m.matchDispute('nope');
    assert.strictEqual(shown.length, 1);
    await m.matchDisputeSend('c1');
    same(toasts, ['Say a little more about what is wrong.']);
    assert.strictEqual(posted.length, 0);
    reasonBox = { value: 'Rice is two kilos short on the second pallet' };
    await m.matchDisputeSend('c1');
    assert.strictEqual(posted[0][0], 'matchDispute');
    same(posted[0][1], { params: { chit_id: 'c1' }, body: { category: 'quantity', reason: 'Rice is two kilos short on the second pallet', target_entity_id: 'p1' } });
    assert.strictEqual(toasts[1], 'Raised. It is on the order, and they can see it.');
    assert.strictEqual(m.MATCH.raising, false);
  });

  /* ───────── the disputes ───────── */
  const baseD = (extra) => Object.assign({ nm: (name, fallback) => name || fallback, cap: (s) => s.charAt(0).toUpperCase() + s.slice(1), chitIsSelf: (id) => id === 'me', UI: { dispSel: null, folder: 'task', disputeOpen: 0, adv: {} }, EP: {} }, extra || {});
  const PARTIES = [{ role: 'party', entity_id: 'me', display_name: 'Me Shop' }, { role: 'party', entity_id: 'x', display_name: "O'Neil", dispute_status: 'open' }, { role: 'party', entity_id: 'y', display_name: 'Done Co', dispute_status: 'resolved' }, { role: 'watcher', entity_id: 'w', display_name: 'Watcher' }];

  await say('dispute roster: the resolve buttons go to the open parties only, with the name carried quote-safe; no split gives one chit-wide Resolve; the raiser line names who is you', () => {
    const logged = [];
    const d = run('cap-dispute.js', baseD({ cblog: (level, words) => logged.push(level + ': ' + words) }));
    const parties = d.disputeParties({ participants: PARTIES });
    assert.strictEqual(parties.map((p) => p.entity_id).join(), 'x,y');
    const buttons = d.disputeResolveBtns(parties, 'c1', 'd1', true);
    assert.strictEqual(buttons.split('<button').length - 1, 1);
    has(buttons, "onclick=\"resolveDispute('c1','d1','x','O%27Neil')\">Resolve O'Neil</button>");
    has(buttons, 'class="db-res"');
    assert.strictEqual(d.disputeResolveBtns(parties, 'c1', 'd1', false), '');
    const single = d.disputeResolveBtns([], 'c1', 'd1', true, 'big');
    has(single, "class=\"big\" data-testid=\"dispute-resolve-open\" onclick=\"resolveDispute('c1','d1')\">Resolve</button>");
    const dispute = { raised_by_display_name: 'Acme', participants: PARTIES };
    assert.strictEqual(d.disputeRoster(dispute, parties, true), "Acme (raiser) (you) · Me Shop (you) · O'Neil · Done Co");
    assert.strictEqual(d.disputeRoster(dispute, parties, false), "Acme (raiser) · Me Shop (you) · O'Neil · Done Co");
    d.disputeLogFailure('raise', { message: 'boom' });
    d.disputeLogFailure('raise', null);
    same(logged, ['warn: disputes: raise — boom', 'warn: disputes: raise — no answer']);
  });

  await say('disputeBanner: counts the open ones and names the both-signed proof; resolved ones alone say so; none says nothing', () => {
    const d = run('cap-dispute.js', baseD());
    const open = { dispute_id: 'd1', status: 'open', category: 'quality', participants: PARTIES };
    const done = { dispute_id: 'd2', status: 'resolved', category: 'payment', participants: PARTIES };
    const html = d.disputeBanner({ proof: 'ok', disputes: [open, open, done] });
    has(html, '2 disputes open on this record');
    has(html, '⚖️ both-signed record');
    has(html, '<optgroup label="OPEN">');
    has(html, '<optgroup label="CLOSED">');
    has(html, "Payment · with O'Neil, Done Co · ✓ resolved");
    has(d.disputeBanner({ disputes: [done] }), 'Disputes (resolved)');
    lacks(d.disputeBanner({ disputes: [open] }), 'both-signed');
    has(d.disputeBanner({ disputes: [open] }), '1 dispute open on this record');
    assert.strictEqual(d.disputeBanner({ disputes: [] }), '');
    assert.strictEqual(d.disputeBanner(null), '');
  });

  await say('CBDispute.mount: the queue is read a page at a time, the count bar and the pager say the totals, a pager press reads the next page, a changed filter reads page 1 again', async () => {
    const asked = [], cfgs = [], host = {}, els = {}, list = { refresh() {}, destroy() {} };
    const element = (id) => els[id] || (els[id] = { innerHTML: '' });
    const reply = { rows: [{ dispute_id: 'd7', chit_id: 'c7', status: 'open', mine: true, auto_subject: 'Bill 12', category: 'quality', others: [{ display_name: 'Beta' }, {}], reason: 'Two short', created_at: '2026-10-03T08:00:00Z', resolution_note: '' }], total: 120, counts: { open: 3, resolved: 1 } };
    const opened = [];
    const d = run('cap-dispute.js', baseD({
      document: { getElementById: element },
      api: async (key, opts) => { asked.push([key, JSON.parse(JSON.stringify(opts.query))]); return reply; },
      CBList: { mount: (hostEl, cfg) => { cfgs.push(cfg); return list; } },
      CBLocale: { date: (ts) => String(ts).slice(0, 10) },
      CBSheet: { open: (id) => opened.push(id) }
    }));
    const el = element('host');
    await d.CBDispute.mount(el);
    same(asked[0], ['disputeQueue', { status: 'open', sort: 'old', page: 1, limit: 50 }]);
    has(els.dp_bar.innerHTML, '<span class="tk-count" data-testid="dp-count"><b>3</b> open · 1 resolved</span>');
    const cfg = cfgs[0];
    assert.strictEqual(cfg.columns.map((c) => c.key).join(), 'what,where,with,why,when,note');
    assert.strictEqual(cfg.defaultCols.join(), 'what,where,with');
    const row = reply.rows[0];
    const cell = (key) => cfg.columns.filter((c) => c.key === key)[0].cell(row);
    assert.strictEqual(cell('what'), '<b>Bill 12</b> <span class="sub">Quality</span>');
    assert.strictEqual(cell('where'), '<span class="tag amber" data-testid="dp-word-d7">Open</span> <span class="sub">You raised</span>');
    assert.strictEqual(cell('with'), 'Beta, a party');
    assert.strictEqual(cell('why'), 'Two short');
    assert.strictEqual(cell('when'), '2026-10-03');
    const resolved = { dispute_id: 'd8', status: 'resolved', mine: false };
    assert.strictEqual(cfg.columns[1].cell(resolved), '<span class="tag green" data-testid="dp-word-d8">Resolved</span> <span class="sub">Against you</span>');
    assert.strictEqual(cfg.columns[2].cell(resolved), 'everyone on the chit');
    assert.strictEqual(cfg.columns[0].cell({ purpose: 'A walk' }), '<b>A walk</b> <span class="sub">Other</span>');
    assert.strictEqual(cfg.columns[0].cell({}), '<b>Chit</b> <span class="sub">Other</span>');
    /* 120 rows at 50 a page = 3 pages; on page 1 Back is off */
    const pager = cfg.remote.foot();
    has(pager, '<span class="sub" data-testid="dp-page">Page 1 of 3</span>');
    has(pager, 'data-testid="dp-prev" disabled');
    lacks(pager, 'data-testid="dp-next" disabled');
    assert.strictEqual(cfg.remote.total(), 120);
    el.onclick({ target: { closest: () => ({ disabled: false, getAttribute: () => '1' }) } });
    await later();
    assert.strictEqual(asked[1][1].page, 2);
    el.onclick({ target: { closest: () => null } });
    await later();
    assert.strictEqual(asked.length, 2);
    cfg.remote.onQuery({ q: ' fan ', filt: { status: 'resolved', side: 'mine' }, sort: { key: 'new' } });
    await later();
    const q = asked[2][1];
    assert.strictEqual(q.status + '/' + q.side + '/' + q.sort + '/' + q.q + '/' + q.page, 'resolved/mine/new/fan/1');
    cfg.onOpen(row);
    same(opened, ['c7']);
  });

  await say('CBDispute.mount: a refused or failed read is said in words with a retry; an unset server says so; a row with no sheet is logged', async () => {
    const els = {}, logged = [];
    const element = (id) => els[id] || (els[id] = { innerHTML: '' });
    let outcome = { fail: { status: 404, message: 'x' } };
    const d = run('cap-dispute.js', baseD({
      document: { getElementById: element }, cblog: (level, words) => logged.push(level + ': ' + words),
      api: async () => { if (outcome.fail) throw outcome.fail; return outcome.ok; }, CBList: { mount: () => ({ refresh() {}, destroy() {} }) }
    }));
    const el = element('host');
    await d.CBDispute.mount(el);
    has(el.innerHTML, 'data-testid="dp-fail"');
    has(el.innerHTML, "Couldn't find the disputes");
    assert.ok(typeof els.dp_retry.onclick === 'function');
    outcome = { fail: new Error('offline') };
    await d.CBDispute.mount(el);
    has(el.innerHTML, "Couldn't read the disputes. Check the connection and try again.");
    assert.strictEqual(logged[logged.length - 1], 'error: disputes: the queue could not be read — offline');
    outcome = { ok: { code: 'DISPUTES_NOT_SET_UP' } };
    await d.CBDispute.mount(el);
    has(el.innerHTML, 'Disputes are not set up on this server yet.');
    d.CBDispute.open({ chit_id: 'c1', dispute_id: 'd1' });
    assert.strictEqual(logged[logged.length - 1], 'error: disputes: the chit sheet is not on this page');
  });

  /* ───────── the service clock ───────── */
  const S = (extra) => run('cap-service.js', Object.assign({ CBLocale: { datetime: (v) => 'DT:' + v }, modal: () => {}, closeModal() {}, toast() {}, MSG: { fail: (v, e) => v + ': ' + e.message } }, extra || {}));

  await say('svcDur: minutes under an hour, hours with minutes under a day, days with hours; the sign is dropped, nothing is zero', () => {
    const s = S();
    assert.strictEqual(s.svcDur(0), '0m');
    assert.strictEqual(s.svcDur(undefined), '0m');
    assert.strictEqual(s.svcDur(45 * 60000), '45m');
    assert.strictEqual(s.svcDur(60 * 60000), '1h');
    assert.strictEqual(s.svcDur(90 * 60000), '1h 30m');
    assert.strictEqual(s.svcDur(24 * 3600000), '1d');
    assert.strictEqual(s.svcDur(25 * 3600000), '1d 1h');
    assert.strictEqual(s.svcDur(-3600000), '1h');
  });

  await say('svcChip: the tone picks the colours, the text is escaped, no tone is the flat blue', () => {
    const s = S();
    const bad = s.svcChip('late', 'bad');
    has(bad, 'color:var(--disp);background:var(--danger-tint)');
    has(s.svcChip('a<b', 'ok'), 'color:var(--ok-2);background:var(--ok-tint)');
    has(s.svcChip('a<b', 'ok'), '>a&lt;b</span>');
    has(s.svcChip('x', 'warn'), 'var(--warn-2)');
    has(s.svcChip('x'), 'var(--blue-2)');
  });

  await say('svcClockBlock: no target says nothing is late; one view while the sides agree; both numbers side by side only when the contested one changes the outcome', () => {
    const s = S();
    has(s.svcClockBlock({ has_target: false }, {}), 'No priority set yet');
    const agreed = { respond_ms: 600000, respond_breached: false, resolve_ms: 7200000, resolve_breached: true, resolve_target_ms: 3600000 };
    const one = s.svcClockBlock({ has_target: true, as_agreed: agreed, contested_changes_outcome: false, disputed_pauses: 1 }, {});
    has(one, '>10m</div>');
    has(one, '>2h</div>');
    has(one, '>1h</div>');
    has(one, 'resolve breached');
    has(one, '1 pause rejected');
    lacks(one, 'response breached');
    lacks(one, 'The two sides do not agree');
    const both = s.svcClockBlock({ has_target: true, as_agreed: agreed, contested_changes_outcome: true, disputed_pause_ms: 5400000, contested: { resolve_ms: 1800000, resolve_breached: false } }, {});
    has(both, 'The two sides do not agree — 1h 30m of paused time is rejected');
    has(both, 'as agreed · every pause honoured');
    has(both, 'contested · rejected pauses removed');
    has(both, '>30m</div>');
    has(both, 'within target');
    has(both, 'breached');
  });

  await say('svcPauseRow: the other side\'s unanswered pause can be accepted or rejected, my own open one can only be ended, an answered one has no buttons', () => {
    const s = S();
    const theirs = s.svcPauseRow({ pause_id: 'p1', reason: 'late_part', paused_from: 'T1', paused_to: 'T2', accepted: null, mine: false, claimed_by_name: 'Acme', note: 'waiting' });
    has(theirs, 'late part');
    has(theirs, 'DT:T1 → DT:T2');
    has(theirs, 'claimed by Acme');
    has(theirs, 'not answered');
    has(theirs, "svcAnswer('p1',true)");
    has(theirs, "svcAnswer('p1',false)");
    has(theirs, '>waiting</div>');
    lacks(theirs, 'svcEndPause');
    const mine = s.svcPauseRow({ pause_id: 'p2', reason: 'x', paused_from: 'T1', paused_to: null, accepted: null, mine: true });
    has(mine, 'running');
    has(mine, 'still paused');
    has(mine, 'claimed by you');
    has(mine, "svcEndPause('p2')");
    lacks(mine, 'svcAnswer');
    const answered = s.svcPauseRow({ pause_id: 'p3', reason: 'x', paused_from: 'T1', paused_to: 'T2', accepted: false, mine: false });
    has(answered, 'rejected');
    lacks(answered, 'svcAnswer');
    has(answered, 'claimed by the other party');
  });

  await say('svcOpen: the reading panel first, then the untracked chit offers the pickers and the Start button, a tracked one the clock with its pauses and buttons, a refused read says why', async () => {
    const shown = [];
    let reply = { tracked: false, impacts: ['Low', 'High'], urgencies: ['Slow'] };
    let fail = null;
    const s = S({ modal: (html, flag, opts) => shown.push([html, opts && opts.pop]), api: async () => { if (fail) throw fail; return reply; } });
    await s.svcOpen('c1');
    has(shown[0][0], 'reading…');
    assert.strictEqual(shown[0][1], 'POP079');
    has(shown[1][0], 'Track as a service request');
    has(shown[1][0], '<option value="High">High</option>');
    has(shown[1][0], '<option value="Slow">Slow</option>');
    has(shown[1][0], 'Start the clock');
    assert.strictEqual(shown[1][1], 'POP207');
    reply = { tracked: true, clock: { has_target: false, priority: 'P2' }, record: { impact: 'High', urgency: 'Low' }, pauses: [{ pause_id: 'p1', reason: 'x', paused_from: 'T1', paused_to: null, mine: true }] };
    await s.svcOpen('c1');
    const clock = shown[3][0];
    has(clock, 'P2</span>');
    has(clock, 'High impact · Low urgency · running');
    has(clock, 'Pauses (1)');
    lacks(clock, 'Pause the clock');
    has(clock, 'Mark responded');
    has(clock, 'svcResolveAsk()');
    reply = { tracked: true, clock: { has_target: false, responded: true, resolved: true, paused_now: false }, record: {}, pauses: [] };
    await s.svcOpen('c1');
    const done = shown[5][0];
    has(done, 'None — the clock has run continuously.');
    has(done, '>resolved</div>');
    lacks(done, 'Mark responded');
    lacks(done, 'svcResolveAsk');
    lacks(done, 'svcPauseAsk');
    fail = new Error('no clock here');
    await s.svcOpen('c1');
    has(shown[shown.length - 1][0], 'no clock here');
    fail = { message: '' };
    await s.svcOpen('c1');
    has(shown[shown.length - 1][0], 'Could not read the service clock.');
  });

  await say('svcRespond: records the response for the open chit, says so, and reads the clock again', async () => {
    const calls = [], toasts = [];
    const s = S({ toast: (t) => toasts.push(t), api: async (key, opts) => { calls.push([key, opts.params.id]); return { tracked: false }; } });
    s.SVC.id = 'c5';
    await s.svcRespond();
    same(calls, [['svcRespond', 'c5'], ['svcGet', 'c5']]);
    same(toasts, ['Response recorded']);
    const failing = S({ toast: (t) => toasts.push(t), api: async () => { throw new Error('nope'); } });
    await failing.svcRespond();
    assert.strictEqual(toasts[1], 'record the response: nope');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
