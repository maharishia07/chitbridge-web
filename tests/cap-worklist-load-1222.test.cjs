/* cap-worklist-load-1222.test.cjs — T1: the Work list (MY WORK across every chit) and its register section, LOADED and CALLED (22 Dec 2026, cov-05-1222)
 * OWNS      public/app/cap-worklist.js (grouping keys, row filters, roll-up, ordering, the screen's states, the parties line, the small button helpers) and
 *           public/app/cap-worklist-raida.js (the register section of the line card: load, open, close, entries, hints), both run in ONE vm under their REAL
 *           absolute file names (the run recorder credits a vm-loaded script only under an absolute path); the page's globals stubbed, every answer hand-worked.
 * CALLED BY the web CI run (node tests/cap-worklist-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: dates are built from today's date in the test (a far past day is overdue, a far future day is later), never a fixed "now".
 *           Not done here (inline in a .html): nothing; the line card (wlLineHTML, wlOpenLine) is a separate pass.
 * CARD      05-orders-and-workflow/tasks-and-orders
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 600));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '»');
const SEP = '␟';
const iso = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/** both files in one box, the page's globals around them; calls and toasts are recorded */
function page(extra) {
  const nodes = {}, log = { api: [], toast: [], paint: 0, quick: [] };
  const box = Object.assign({
    console, esc, escJs: (s) => String(s).replace(/"/g, '\\"'), tx: (s) => s, EP: {},
    CBLocale: { date: () => 'DATE' },
    document: { getElementById: (id) => nodes[id] || null },
    toast: (m) => log.toast.push(m),
    api: async (key, opts) => { log.api.push([key, opts]); return { ok: key }; },
    registerOffWords: (e) => (e && e.code === 'CAPABILITY_OFF' ? 'The register is off for your shop.' : ''),
    RAIDA_KINDS: { risk: { icon: '⚠', label: 'Risk', hint: 'may happen' } },
    RAIDA_ENDINGS: { resolved: { label: 'Resolved', hint: 'It is sorted' }, accepted: { label: 'Accepted', hint: 'We live with it' } },
    moneyCode: () => 'INR',
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  for (const f of ['cap-worklist.js', 'cap-worklist-raida.js']) {
    const full = path.join(APP, f);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  box.wlPaintCard = () => { log.paint++; };
  return { box, log, nodes };
}

(async () => {
  await say('the load registers the four reads of the card and the list read on the page\'s endpoint table', () => {
    const { box } = page();
    assert.strictEqual(box.EP.worklist.p, '/api/folders/worklist');
    assert.strictEqual(box.EP.wlChit.p, '/api/chits/:id');
    assert.strictEqual(box.EP.wlRaidaEnd.m, 'POST');
    assert.strictEqual(box.EP.wlRaida.p, '/api/chits/:id/raida');
  });

  await say('wlKeys: a person sees their day first, the owner sees who first; the other split and the product total follow', () => {
    const { box } = page();
    same(box.wlKeys(false), ['who', 'date', 'item']);
    same(box.wlKeys(true), ['date', 'who', 'item']);
    box.WL.primary = 'item';
    same(box.wlKeys(false), ['item', 'who']);
    box.WL.primary = 'date'; box.WL.then = null; box.WL.byItem = false;
    same(box.wlKeys(false), ['date']);
    box.WL.then = 'date';
    same(box.wlKeys(false), ['date'], 'a split by the key already first is no split');
  });

  await say('wlRows and wlDoneCount: done lines hide until asked for; a line carries who holds it, "Unassigned" without a name', () => {
    const { box } = page();
    const data = { people: [{ name: 'Asha', actor_id: 'a1', lines: [{ line_id: 1, state: 'open' }, { line_id: 2, state: 'done' }] }, { lines: [{ line_id: 3 }] }] };
    same(box.wlRows(data).map((r) => [r.line_id, r.who, r.actor_id]), [[1, 'Asha', 'a1'], [3, 'Unassigned', null]]);
    assert.strictEqual(box.wlDoneCount(data), 1);
    assert.strictEqual(box.wlDoneCount(null), 0);
    box.WL.showDone = true;
    assert.strictEqual(box.wlRows(data).length, 3);
  });

  await say('wlId and wlIds: one id per group and sub-group, the path joined by the separator; a missing day is its own group', () => {
    const { box } = page();
    assert.strictEqual(box.wlId(undefined, 'who', 'A'), 'who' + SEP + 'A');
    assert.strictEqual(box.wlId(['who', 'A'], 'date', 5), ['who', 'A', 'date', '5'].join(SEP));
    const rows = [{ who: 'A', due_date: '2026-01-02T08:00:00Z' }, { who: 'B' }, { who: 'A', due_date: '2026-01-02' }];
    same(box.wlIds(rows, ['who', 'date']), ['who' + SEP + 'A', ['who', 'A', 'date', '2026-01-02'].join(SEP), 'who' + SEP + 'B', ['who', 'B', 'date', ''].join(SEP)]);
    same(box.wlIds(rows, []), []);
  });

  await say('wlRollup and wlRollupText: lines, one unit summed to three places, mixed units said plainly, undated and overdue counted', () => {
    const { box } = page();
    const rows = [{ unit: 'kg', quantity: '2', due_date: '2000-01-01' }, { unit: 'kg', quantity: 1.5 }];
    same(box.wlRollup(rows), { lines: 2, qty: '3.5 kg', mixed: false, overdue: 1, undated: 1 });
    assert.strictEqual(box.wlRollupText(rows), '2 lines · 3.5 kg · 1 undated · <span style="color:var(--disp);font-weight:700">1 overdue</span>');
    same(box.wlRollup([{ unit: 'kg', quantity: 1 }, { unit: 'l', quantity: 2 }]), { lines: 2, qty: null, mixed: true, overdue: 0, undated: 2 });
    assert.strictEqual(box.wlRollupText([{ unit: 'kg', quantity: 1, due_date: '2999-01-01' }, { unit: 'l', quantity: 2, due_date: '2999-01-01' }]), '2 lines · mixed units');
    assert.strictEqual(box.wlRollupText([{ unit: '', quantity: 3, due_date: '2999-01-01' }]), '1 line · 3');
    assert.strictEqual(box.wlRollup([{ unit: 'kg', quantity: 'x', due_date: '2999-01-01' }]).qty, null);
  });

  await say('wlDateLabel: today, tomorrow, this week, later and overdue against today; no date says so', () => {
    const { box } = page();
    assert.strictEqual(box.wlDateLabel(''), 'No date');
    const rel = (n) => box.wlDateLabel(iso(n) + 'T10:00:00Z');
    same(rel(0), { text: 'DATE', rel: 'Today', overdue: false, today: true });
    assert.strictEqual(rel(1).rel, 'Tomorrow');
    assert.strictEqual(rel(5).rel, 'This week');
    assert.strictEqual(rel(40).rel, 'Later');
    assert.strictEqual(rel(-3).rel, 'Overdue');
    assert.strictEqual(rel(-3).overdue, true);
  });

  await say('the group keys: who, date, item and chit say what a group is called, where it sits and what colour it takes', () => {
    const { box } = page();
    const G = box.WLG;
    assert.strictEqual(G.who.of({}), 'Unassigned');
    assert.strictEqual(G.who.last('Unassigned'), true);
    assert.strictEqual(G.who.tone('Unassigned'), 'var(--grey)');
    assert.strictEqual(G.who.tone('Asha'), null);
    assert.strictEqual(G.who.label('A&B'), 'A&amp;B');
    assert.strictEqual(G.date.of({ due_date: '2026-03-04T10:00:00Z' }), '2026-03-04');
    assert.strictEqual(G.date.of({}), '');
    assert.strictEqual(G.date.label(''), 'No date');
    assert.strictEqual(G.date.last(''), true);
    has(G.date.label('2000-01-01'), 'DATE <span style="font-size:.86em;font-weight:600;color:var(--disp)">· Overdue</span>');
    assert.strictEqual(G.date.tone('2000-01-01'), 'var(--disp)');
    assert.strictEqual(G.date.tone('2999-01-01'), null);
    assert.strictEqual(G.date.tone(''), null);
    assert.strictEqual(G.item.of({ particulars: '  Rice ' }), 'Rice');
    assert.strictEqual(G.item.of({ particulars: '   ' }), '—');
    assert.strictEqual(G.chit.of({ chit_id: 'c9' }), 'c9');
    has(G.chit.label('c9', [{ subject: 'Order <1>', counterparty: 'Bob' }]), 'Order &lt;1&gt; <span style="font-size:.86em;font-weight:600;color:var(--grey)">· Bob</span>');
    assert.strictEqual(G.chit.label('c9', [{}]), 'chit');
    assert.strictEqual(box.wlWho(''), '');
    const mine = page({ ccIsSelf: (n) => n === 'Me' }).box;
    assert.strictEqual(mine.wlWho('Me'), '');
    has(mine.wlWho('Bob'), '· Bob');
  });

  await say('wlOrder: the unassigned and the undated sort last, the rest by their soonest due day, then by name', () => {
    const { box } = page();
    const buckets = { B: [{ due_date: '2026-05-01' }], A: [{ due_date: '2026-03-01T00:00:00Z' }], Unassigned: [{ due_date: '2020-01-01' }], C: [{}], Cc: [{}] };
    same(box.wlOrder(buckets, 'who'), ['A', 'B', 'C', 'Cc', 'Unassigned']);
    same(box.wlOrder({ '2026-02-01': [{ due_date: '2026-02-01' }], '': [{}], '2025-01-01': [{ due_date: '2025-01-01' }] }, 'date'), ['2025-01-01', '2026-02-01', '']);
    same(box.wlOrder({ b: [{}], a: [{}] }, 'item'), ['a', 'b']);
  });

  await say('wlLvl and wlHead: deeper groups get smaller type, the deepest style repeats; a head with an id toggles its group', () => {
    const { box } = page();
    assert.strictEqual(box.wlLvl(0).size, '16.5px');
    assert.strictEqual(box.wlLvl(2).size, '13px');
    assert.strictEqual(box.wlLvl(9).size, '12.5px');
    const withId = box.wlHead('Title', '3 lines', 'var(--disp)', 'who' + SEP + 'A');
    has(withId, 'onclick="wlToggle(&quot;who' + SEP + 'A&quot;)"');
    has(withId, 'cursor:pointer;');
    has(withId, 'color:var(--disp)">Title</span>');
    has(withId, '>3 lines</span></div>');
    const bare = box.wlHead('T');
    lacks(bare, 'onclick');
    has(bare, 'color:var(--ink,#1c2128)">T</span>');
  });

  await say('the toggles: group by, then split, total by product, show done and expand/collapse paint the screen and clear what was open', () => {
    const { box, nodes } = page();
    nodes.mainbody = { innerHTML: '' };
    box.WL.data = { migrated: true, people: [{ name: 'A', lines: [{ line_id: 1, particulars: 'Rice', due_date: '2999-01-01' }] }] };
    box.WL.open = { stale: true };
    box.wlPrimary('date');
    assert.strictEqual(box.WL.primary, 'date');
    same(box.WL.open, {});
    has(nodes.mainbody.innerHTML, 'Everyone\'s work');
    box.WL.then = 'date'; box.wlPrimary('date');
    assert.strictEqual(box.WL.then, null, 'the split by the key now first is dropped');
    box.wlThen('who');
    assert.strictEqual(box.WL.then, 'who');
    box.wlThen('who');
    assert.strictEqual(box.WL.then, null);
    box.wlByItem();
    assert.strictEqual(box.WL.byItem, false);
    box.wlByItem();
    assert.strictEqual(box.WL.byItem, true);
    box.wlDone();
    assert.strictEqual(box.WL.showDone, true);
    const ids = box.wlAllIds();
    assert.ok(ids.length > 0);
    box.wlAll(true);
    assert.strictEqual(Object.keys(box.WL.open).length, ids.length);
    box.wlAll(false);
    same(box.WL.open, {});
    const first = ids[0];
    box.wlToggle(first);
    assert.strictEqual(box.WL.open[first], true);
    ids.filter((x) => x.indexOf(first + SEP) === 0).forEach((x) => assert.strictEqual(box.WL.open[x], true));
    box.wlToggle(first);
    assert.strictEqual(box.WL.open[first], false);
  });

  await say('wlPaint stays out of the way when another screen is up', () => {
    const { box, nodes } = page({ UI: { nav: 'home' } });
    nodes.mainbody = { innerHTML: 'kept' };
    box.wlPaint();
    assert.strictEqual(nodes.mainbody.innerHTML, 'kept');
  });

  await say('worklistScreen: reading, error, not switched on, and the three empty answers each say their own sentence', () => {
    const { box } = page();
    box.WL.busy = true;
    has(box.worklistScreen(), 'reading your work…');
    box.WL.busy = false; box.WL.err = 'It broke <b>';
    has(box.worklistScreen(), 'It broke &lt;b&gt;');
    box.WL.err = null; box.WL.data = { migrated: false };
    has(box.worklistScreen(), 'Per-line assignment is not available here yet.');
    box.WL.data = { migrated: true, people: [] };
    const all = box.worklistScreen();
    has(all, 'No lines are assigned to anyone yet — open a chit and assign its lines.');
    has(all, 'Everyone\'s work');
    has(all, 'Every line assigned to your team, across every chit.');
    box.WL.data = { migrated: true, scoped_to_self: true, people: [] };
    const mine = box.worklistScreen();
    has(mine, 'Nothing is assigned to you right now.');
    has(mine, '>My work</div>');
    box.WL.due = '2026-01-01';
    has(box.worklistScreen(), '(filtered to 2026-01-01)');
    has(box.worklistScreen(), '>clear</span>');
    box.WL.due = '';
    box.WL.data = { migrated: true, people: [{ lines: [{ state: 'done' }, { state: 'done' }] }] };
    const hidden = box.worklistScreen();
    has(hidden, 'Everything here is done — 2 finished lines hidden. Tick “show 2 done” to see them.');
    has(hidden, 'show 2 done</label>');
  });

  await say('wlRender and wlRow: a closed group is its heading and roll-up; an open one shows its lines with the quantity, what is left, the due day and the done tick', () => {
    const { box } = page();
    const rows = [{ line_id: 'l1', who: 'Asha', particulars: 'Rice', quantity: 3, unit: 'kg', due_date: '2999-01-01' }];
    const shut = box.wlRender(rows, ['who'], 0, []);
    has(shut, 'onclick="wlToggle(&quot;who' + SEP + 'Asha&quot;)"');
    has(shut, '>1 line · 3 kg</span></div>');
    lacks(shut, 'wl-row');
    box.WL.open['who' + SEP + 'Asha'] = true;
    const open = box.wlRender(rows, ['who'], 0, []);
    has(open, 'data-testid="wl-row" data-state="open" onclick="wlLine(&quot;l1&quot;)"');
    has(open, '>Rice<span style="color:var(--grey);font-weight:400;font-size:var(--fs-2)"> · 3 kg</span>');
    has(open, '>chit</div>');
    has(open, '◍ DATE</div>');
    lacks(open, 'Asha</div>');
    const part = box.wlRow({ line_id: 'l2', particulars: 'Oil', quantity: 3, unit: 'kg', delivered: 2, left: 1 }, ['who', 'date'], 0);
    has(part, '<b style="color:var(--warn-2)">1 kg left</b> <span style="color:var(--grey)">&middot; 2 of 3</span>'.replace('&middot;', '\u00b7'));
    const all = box.wlRow({ line_id: 'l3', particulars: 'Oil', quantity: 3, unit: 'kg', delivered: 3, left: 0, state: 'done' }, ['who', 'date'], 0);
    has(all, '<b style="color:var(--ok-2)">all out</b>');
    has(all, 'data-state="done"');
    has(all, ';opacity:.5');
    has(all, '\u2713 </span>');
    const named = box.wlRow({ line_id: 'l4', subject: 'Order 9', quantity: 2, task: 'call' }, ['item', 'who'], 1);
    has(named, '>Order 9<span');
    has(named, '\u25cd call</div>');
  });

  await say('wlLoad: reads the list (for the chosen day when there is one), keeps the sentence of a failure, and always ends not busy', async () => {
    const { box, log, nodes } = page();
    nodes.mainbody = { innerHTML: '' };
    await box.wlLoad();
    same(log.api[0], ['worklist', {}]);
    same(box.WL.data, { ok: 'worklist' });
    assert.strictEqual(box.WL.busy, false);
    box.WL.due = '2026-02-03';
    await box.wlLoad();
    same(log.api[1], ['worklist', { query: { due_on: '2026-02-03' } }]);
    box.api = async () => { throw new Error('offline'); };
    await box.wlLoad();
    assert.strictEqual(box.WL.err, 'offline');
    box.api = async () => { throw {}; };
    await box.wlLoad();
    assert.strictEqual(box.WL.err, 'Could not read the work list.');
    assert.strictEqual(box.WL.busy, false);
    box.WL.err = null; box.api = async () => ({ migrated: true, people: [] });
    box.wlDue('2026-03-04');
    assert.strictEqual(box.WL.due, '2026-03-04');
    await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(box.WL.data.migrated, true);
    box.wlDue('');
    assert.strictEqual(box.WL.due, '');
  });

  await say('wlParties: each person once with their role, "(you)" for the shop itself, the warning when nobody else is on the chit', () => {
    const { box } = page();
    assert.strictEqual(box.wlParties(null), '');
    assert.strictEqual(box.wlParties({ header: { all_recipients: [] } }), '');
    const list = [{ entity_id: 'e1', role: 'to', display_name: 'Asha <A>', user_id: 'u1' }, { entity_id: 'e1', role: 'to', display_name: 'Asha <A>' }, { entity_id: 'e2', role: 'cc', display_name: 'Bob' }];
    const html = box.wlParties({ header: { all_recipients: list } });
    assert.strictEqual(html.split('<b>').length - 1, 2, 'a repeated person shows once');
    has(html, '<b>Asha &lt;A&gt;</b>');
    has(html, 'font-size:var(--fs-1)">u1</span>');
    lacks(html, '(you)');
    lacks(html, 'no other party');
    const me = page({ ccIsSelf: () => true }).box;
    const alone = me.wlParties({ header: { all_recipients: [list[2]] } });
    has(alone, '<b>Bob</b> <span style="color:var(--grey)">(you)</span>');
    has(alone, '⚠️ this chit has no other party — an external message would come back to you');
    const asked = page({ ccIsSelf: () => true, askedByLine: (via, o) => 'ASKED:' + via + ':' + o.at }).box;
    const said = asked.wlParties({ header: { all_recipients: [list[2]], summary_json: { via: 'rail' } } });
    has(said, '<div style="padding-top:2px">ASKED:rail:true</div>');
    lacks(said, 'no other party');
  });

  await say('wlMoney, wlStamp, wlBtn, wlFieldRow and wlSecHead: the small builders say exactly what the card shows', () => {
    const { box } = page();
    assert.strictEqual(box.wlMoney(null), '');
    assert.strictEqual(box.wlMoney(''), '');
    assert.strictEqual(box.wlMoney(250), 'INR 250');
    assert.strictEqual(page({ fmtMoney: (v, c) => c + '/' + v + '!' }).box.wlMoney(250), 'INR/250!');
    assert.strictEqual(box.wlStamp(''), '');
    assert.strictEqual(box.wlStamp('RAL002-B01'), ' data-cbsid="RAL002-B01"');
    assert.strictEqual(box.wlStamp('CMP014'), ' data-cbsid="CMP014" data-cbmount="RAL002-U114"');
    const primary = box.wlBtn('Save', 'wl-save', 'wlLineSave()', true, 'RAL002-B05');
    has(primary, '<button data-cbsid="RAL002-B05" class="btn pri" data-testid="wl-save" onclick="wlLineSave()"');
    has(primary, 'white-space:nowrap">Save</button>');
    has(box.wlBtn('Back', 'wl-back', 'x()', false), '<button class="btn" data-testid="wl-back"');
    assert.strictEqual(box.wlFieldRow('<i>F</i>', '<b>B</b>'), '<div style="display:flex;gap:8px;align-items:stretch;flex-wrap:wrap"><i>F</i><b>B</b></div>');
    box.WLL.tab = 'raida';
    const open = box.wlSecHead('raida', 'Register', '2 open', 'var(--warn-2)');
    has(open, 'data-testid="wl-sec-raida" onclick="wlSec(&quot;raida&quot;)"');
    has(open, '▾');
    has(open, 'var(--warn-2)">2 open</span>');
    box.WLL.tab = null;
    const shut = box.wlSecHead('raida', 'Register', '', null);
    has(shut, '<span class=arw>▸</span>');
    has(shut, 'color:var(--grey)"></span>');
  });

  /* ───────── cap-worklist-raida.js ───────── */
  const withRow = (extra) => { const p = page(extra); p.box.WLL.row = { chit_id: 'c1', line_id: 'l1', subject: 'Order 7', particulars: 'Rice' }; return p; };

  await say('wlRaidaLoad: asks for this line\'s register; an empty answer is an empty register on purpose; "off" and a real failure are different', async () => {
    const { box, log } = withRow();
    await box.wlRaidaLoad();
    same(log.api[0], ['wlRaida', { params: { id: 'c1' }, query: { line_id: 'l1' } }]);
    same(box.WLL.raida, { ok: 'wlRaida' });
    assert.strictEqual(log.paint, 1);
    box.api = async () => null;
    await box.wlRaidaLoad();
    same(box.WLL.raida, { entries: [], migrated: false });
    box.api = async () => { const e = new Error('x'); e.code = 'CAPABILITY_OFF'; throw e; };
    await box.wlRaidaLoad();
    assert.strictEqual(box.WLL.raidaOff, true);
    assert.strictEqual(box.WLL.raidaErr, false);
    box.WLL.raidaOff = false;
    box.api = async () => { throw new Error('down'); };
    await box.wlRaidaLoad();
    assert.strictEqual(box.WLL.raidaErr, true);
    const none = page();
    await none.box.wlRaidaLoad();
    assert.strictEqual(none.log.api.length, 0, 'no line open, nothing asked');
  });

  await say('wlRaidaOpen: ensures the register is loaded, then opens the form on this line with its labels; no form is a toast', async () => {
    const { box, log } = withRow();
    box.ensureCap = async (k) => { log.api.push(['ensureCap', k]); box.rgQuickAdd = (o) => log.quick.push(o); };
    await box.wlRaidaOpen();
    same(log.api[0], ['ensureCap', 'register']);
    same(log.quick[0], { chit_id: 'c1', line_id: 'l1', chit_label: 'Order 7', line_label: 'Rice', kind: 'risk', onSaved: 'wlRaidaAfterSave' });
    const bare = withRow();
    await bare.box.wlRaidaOpen();
    same(bare.log.toast, ['Could not open the risk form.']);
    const broken = withRow();
    broken.box.ensureCap = async () => { throw new Error('no network'); };
    await broken.box.wlRaidaOpen();
    same(broken.log.toast, ['no network']);
    const empty = page();
    await empty.box.wlRaidaOpen();
    same(empty.log.toast, []);
  });

  await say('wlRaidaAfterSave, wlRaidaClosing and wlRaidaDisp: a saved entry reloads the register; the close form and the ending toggle and repaint', async () => {
    const { box, log } = withRow();
    box.WLL.raida = { stale: 1 };
    await box.wlRaidaAfterSave();
    same(box.WLL.raida, { ok: 'wlRaida' });
    box.wlRaidaClosing('r1');
    assert.strictEqual(box.WLL.raidaClosing, 'r1');
    box.wlRaidaClosing('r1');
    assert.strictEqual(box.WLL.raidaClosing, null);
    box.wlRaidaDisp('accepted');
    assert.strictEqual(box.WLL.raidaDisp, 'accepted');
    assert.ok(log.paint >= 4);
  });

  await say('wlRaidaClose: sends the typed reason and the chosen ending (resolved unless chosen), reloads and says Closed; a failure says why', async () => {
    const { box, log, nodes } = withRow();
    nodes.wl_raida_why = { value: '  it fell over ' };
    box.WLL.raidaClosing = 'r1';
    await box.wlRaidaClose('r1');
    same(log.api[0], ['wlRaidaEnd', { params: { id: 'c1', rid: 'r1' }, body: { body: 'it fell over', disposition: 'resolved' } }]);
    same(log.toast, ['Closed']);
    assert.strictEqual(box.WLL.raidaClosing, null);
    box.WLL.raidaDisp = 'accepted';
    nodes.wl_raida_why = null;
    await box.wlRaidaClose('r2');
    same(log.api[2][1].body, { body: '', disposition: 'accepted' });
    assert.strictEqual(box.WLL.raidaDisp, null);
    box.api = async () => { const e = new Error('x'); e.code = 'CAPABILITY_OFF'; throw e; };
    await box.wlRaidaClose('r3');
    assert.strictEqual(log.toast[log.toast.length - 1], 'The register is off for your shop.');
    box.api = async () => { throw new Error('refused'); };
    await box.wlRaidaClose('r3');
    assert.strictEqual(log.toast[log.toast.length - 1], 'refused');
    box.api = async () => { throw {}; };
    await box.wlRaidaClose('r3');
    assert.strictEqual(log.toast[log.toast.length - 1], 'Could not close it.');
  });

  await say('the ending buttons and the closing form: the chosen ending is pressed (resolved by default) and each carries its hint', () => {
    const { box } = withRow();
    const first = box.wlRaidaEndingButtonsHtml();
    has(first, 'data-testid="wl-raida-disp-resolved" onclick="wlRaidaDisp(&quot;resolved&quot;)" title="It is sorted" aria-pressed="true"');
    has(first, 'data-testid="wl-raida-disp-accepted" onclick="wlRaidaDisp(&quot;accepted&quot;)" title="We live with it" aria-pressed="false"');
    box.WLL.raidaDisp = 'accepted';
    has(box.wlRaidaEndingButtonsHtml(), 'title="We live with it" aria-pressed="true"');
    const form = box.wlRaidaClosingFormHtml('r"1');
    has(form, 'id="wl_raida_why" data-testid="wl-raida-why" placeholder="What happened? (optional)"');
    has(form, 'onclick="wlRaidaClose(&quot;r\\"1&quot;)"');
    has(form, '>Close it</button>');
  });

  await say('an entry row: icon, text, kind and who; closed ones fade and strike through with their ending and note; inherited ones cannot be closed here', () => {
    const { box } = withRow();
    const open = box.wlRaidaRow({ raida_id: 'r1', kind: 'risk', body: 'Fire <b>', open: true, by: 'Asha', visibility: 'shared' });
    has(open, 'title="may happen">⚠</span>');
    has(open, 'line-height:1.5">Fire &lt;b&gt;</div>');
    has(open, '>Risk · <span style="color:var(--blue-2)">shared</span> · Asha</div>');
    has(open, 'data-testid="wl-raida-close" onclick="wlRaidaClosing(&quot;r1&quot;)"');
    lacks(open, 'opacity:.55');
    const closed = box.wlRaidaRow({ raida_id: 'r2', kind: 'odd', body: 'Gone', open: false, disposition: 'accepted', closed_note: 'fine <ok>' });
    has(closed, 'opacity:.55');
    has(closed, ';text-decoration:line-through">Gone</div>');
    has(closed, '>odd · Accepted — fine &lt;ok&gt;</div>');
    has(closed, '>•</span>');
    lacks(closed, 'wl-raida-close"');
    const plain = box.wlRaidaRow({ raida_id: 'r3', kind: 'risk', body: 'B', open: false });
    has(plain, 'Risk · closed</div>');
    const inherited = box.wlRaidaRow({ raida_id: 'r4', kind: 'risk', body: 'B', open: true, inherited: true });
    has(inherited, '<span title="Recorded against the whole order">from the order</span>');
    lacks(inherited, 'wl-raida-close"');
    box.WLL.raidaClosing = 'r1';
    has(box.wlRaidaRow({ raida_id: 'r1', kind: 'risk', body: 'B', open: true }), 'data-testid="wl-raida-close-go"');
    assert.strictEqual(box.wlRaidaCloseLinkHtml({ open: false }), '');
  });

  await say('wlRaidaSec: the heading hint reads the state (reading, off, could not read, none, N open); open only when the tab is chosen', () => {
    const { box } = withRow();
    box.WLL.raida = null;
    const shut = box.wlRaidaSec();
    has(shut, 'data-testid="wl-sec-raida"');
    has(shut, 'color:var(--grey)"></span></div>');
    lacks(shut, 'reading…');
    box.WLL.tab = 'raida';
    const reading = box.wlRaidaSec();
    has(reading, '>reading…</span></div>');
    has(reading, '<span class="spin"></span> reading…');
    box.WLL.raidaOff = true;
    has(box.wlRaidaSec(), 'The register is off for your shop.</div>');
    box.WLL.raidaOff = false; box.WLL.raidaErr = true;
    const err = box.wlRaidaSec();
    has(err, '>could not read</span>');
    has(err, 'this does NOT mean there is nothing on it');
    has(err, 'var(--disp)">could not read');
    box.WLL.raidaErr = false;
    box.WLL.raida = { migrated: false };
    has(box.wlRaidaSec(), 'not switched on for this environment yet (b182)');
    box.WLL.raida = { migrated: true, open: 0, entries: [] };
    const none = box.wlRaidaSec();
    has(none, '>none</span>');
    has(none, 'Nothing recorded against this line — which is usually the right answer.');
    has(none, 'data-testid="wl-raida-add" onclick="wlRaidaOpen()"');
    has(none, '＋ Record something');
    box.WLL.raida = { migrated: true, open: 2, entries: [{ raida_id: 'r1', kind: 'risk', body: 'One', open: true }, { raida_id: 'r2', kind: 'risk', body: 'Two', open: true }] };
    const some = box.wlRaidaSec();
    has(some, 'var(--warn-2)">2 open</span>');
    assert.strictEqual(some.split('data-testid="wl-raida-row"').length - 1, 2);
    lacks(some, 'Nothing recorded');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
