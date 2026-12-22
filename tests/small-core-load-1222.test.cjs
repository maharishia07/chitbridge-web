/* small-core-load-1222.test.cjs — T1: four small scripts, LOADED and CALLED (22 Dec 2026, cov-06-1222)
 * OWNS      public/app/units.js (the unit names and their trade codes), public/app/actor-hat.js (who can be given work), public/app/modal-dialog.js (a dialog's
 *           label, first focus and Tab trap) and public/app/bank-demo-sample.js (the demo bank file), each run in a vm under its REAL absolute file name
 *           (the run recorder credits a vm-loaded script only under an absolute path), with a fake page where one is needed; every answer worked by hand.
 * CALLED BY the web CI run (node tests/small-core-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network. Not done here (inline in a .html): nothing; none of the four needs a page's inline code.
 * CARD      06-catalogue-pim/units · 01-rail-core-the-chit/assign · 29-qa-test-tooling-ux-locale-and-design-system/modal · 16-bank/demo
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
function run(file, extra) {
  const box = Object.assign({ console, tx: (s) => s }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}

(async () => {
  /* ───────── units.js ───────── */
  await say('unitOf: any spelling, case, trade code or trailing full stop finds the one unit; nothing known gives null', () => {
    const u = run('units.js').CBUnits;
    assert.strictEqual(u.unitOf('KGS'), 'kg');
    assert.strictEqual(u.unitOf('Kilograms'), 'kg');
    assert.strictEqual(u.unitOf('  Kilo. '), 'kg');
    assert.strictEqual(u.unitOf('g'), 'gram');
    assert.strictEqual(u.unitOf('MT'), 'tonne');
    assert.strictEqual(u.unitOf('l'), 'litre');
    assert.strictEqual(u.unitOf('PCS'), 'piece');
    assert.strictEqual(u.unitOf('m'), 'metre');
    assert.strictEqual(u.unitOf('Sq. Ft'), 'sqft');
    assert.strictEqual(u.unitOf('k-g'), 'kg', 'punctuation is dropped on the second try');
    assert.strictEqual(u.unitOf('QTL'), 'quintal');
    assert.strictEqual(u.unitOf('boxes'), 'box');
    assert.strictEqual(u.unitOf(''), null);
    assert.strictEqual(u.unitOf(null), null);
    assert.strictEqual(u.unitOf('furlong'), null);
  });

  await say('uqcOf and rec20Of: the tax-return code and the UN/ECE code of the unit, whatever it was called; null when unknown', () => {
    const u = run('units.js').CBUnits;
    assert.strictEqual(u.uqcOf('kilograms'), 'KGS');
    assert.strictEqual(u.uqcOf('tonnes'), 'MTS');
    assert.strictEqual(u.uqcOf('litres'), 'LTR');
    assert.strictEqual(u.uqcOf('drums'), 'DRM');
    assert.strictEqual(u.uqcOf('dozen'), 'DOZ');
    assert.strictEqual(u.rec20Of('kg'), 'KGM');
    assert.strictEqual(u.rec20Of('bags'), 'BG');
    assert.strictEqual(u.rec20Of('sq m'), 'MTK');
    assert.strictEqual(u.rec20Of('barrel'), 'BLL');
    assert.strictEqual(u.uqcOf('zzz'), null);
    assert.strictEqual(u.rec20Of(undefined), null);
    assert.strictEqual(Object.keys(u.UNITS).length, 22);
  });

  /* ───────── actor-hat.js ───────── */
  await say('actor-hat: an actor row carries its hat, stored level, assignable flag and job flag; an explicit flag wins over the level; only an editor is assignable by level', () => {
    const h = run('actor-hat.js', { accessLevelOf: (p) => p && p.level });
    same(h.actorHatFields({ hat: 'buy', access_level: 'editor', assignable: false, job_assignable: true }), { hat: 'buy', access_level: 'editor', assignable: false, jobAssignable: true });
    same(h.actorHatFields({}), { hat: 'act', jobAssignable: false });
    same(h.actorHatFields({ assignable: 'yes', job_assignable: 1 }), { hat: 'act', jobAssignable: false });
    assert.strictEqual(h.hatAssignable({ assignable: true, level: 'viewer' }), true);
    assert.strictEqual(h.hatAssignable({ assignable: false, level: 'editor' }), false);
    assert.strictEqual(h.hatAssignable({ level: 'editor' }), true);
    assert.strictEqual(h.hatAssignable({ level: 'viewer' }), false);
    assert.strictEqual(h.hatAssignable('editor'), false);
    assert.strictEqual(h.hatAssignable(null), false);
    assert.strictEqual(h.jobAssignable({ jobAssignable: true }), true);
    assert.strictEqual(h.jobAssignable({ jobAssignable: 1 }), false);
    assert.strictEqual(h.jobAssignable(null), false);
    assert.strictEqual(h.assignSlotHTML(), '');
    h.window.CBAssign = { slotHTML: () => '<slot/>' };
    assert.strictEqual(h.assignSlotHTML(), '<slot/>');
  });

  /* ───────── modal-dialog.js ───────── */
  const item = (over) => Object.assign({ disabled: false, hidden: false, type: 'text', tab: null, classes: [], getAttribute(n) { return n === 'tabindex' ? this.tab : null; }, classList: { contains: (c) => (over && over.classes || []).includes(c) }, focus() { this.focused = true; } }, over || {});
  const boxOf = (kids, active) => ({ attrs: {}, kids, focused: false, setAttribute(n, v) { this.attrs[n] = v; }, contains(el) { return el === this || this.kids.includes(el); }, querySelectorAll(sel) { this.sel = sel; return this.kids; }, focus() { this.focused = true; } });

  await say('modalFocusables: the selector asks for links, buttons and fields; disabled, hidden, tabindex -1 and hidden inputs are left out', () => {
    const m = run('modal-dialog.js', { document: { addEventListener() {} } });
    const a = item({}), b = item({ disabled: true }), c = item({ hidden: true }), d = item({ tab: '-1' }), e = item({ type: 'hidden' }), f = item({ tab: '0' });
    const box = boxOf([a, b, c, d, e, f]);
    const got = m.modalFocusables(box);
    assert.strictEqual(box.sel, 'a[href],button,input,select,textarea,summary,[tabindex]');
    assert.strictEqual(got.length, 2);
    assert.ok(got[0] === a && got[1] === f);
  });

  await say('modalTabTarget: Tab wraps from the last to the first, Shift+Tab from the first to the last, and an outside focus comes in; mid-list is left to the browser', () => {
    const m = run('modal-dialog.js', { document: { addEventListener() {} } });
    const a = item({}), b = item({}), c = item({}), outside = item({});
    const box = boxOf([a, b, c]);
    assert.ok(m.modalTabTarget(box, [], a, false) === box, 'nothing to focus: stay on the box');
    assert.ok(m.modalTabTarget(box, [a, b, c], outside, false) === a);
    assert.ok(m.modalTabTarget(box, [a, b, c], outside, true) === c);
    assert.ok(m.modalTabTarget(box, [a, b, c], box, false) === a);
    assert.ok(m.modalTabTarget(box, [a, b, c], box, true) === c);
    assert.ok(m.modalTabTarget(box, [a, b, c], a, true) === c);
    assert.ok(m.modalTabTarget(box, [a, b, c], c, false) === a);
    assert.strictEqual(m.modalTabTarget(box, [a, b, c], b, false), null);
    assert.strictEqual(m.modalTabTarget(box, [a, b, c], a, false), null);
    assert.strictEqual(m.modalTabTarget(box, [a, b, c], c, true), null);
  });

  await say('modalDialogOpen: the dialog is labelled by its title (given an id), else "Dialog"; focus goes to the first field that is not the close mark, else the box; focus already inside stays', () => {
    const state = { active: null };
    const m = run('modal-dialog.js', { document: { addEventListener() {}, get activeElement() { return state.active; } } });
    const close = item({ classes: ['mx'] }), field = item({});
    const box = boxOf([close, field]);
    const title = { id: '' };
    const host = { querySelector: (s) => (s === '.modal' ? box : s === '.mhd .t' ? title : null) };
    m.modalDialogOpen(host);
    assert.strictEqual(title.id, 'modal-title');
    assert.strictEqual(box.attrs['aria-labelledby'], 'modal-title');
    assert.strictEqual(field.focused, true);
    assert.ok(!close.focused);
    const own = { id: 'mine' };
    const h2 = { querySelector: (s) => (s === '.modal' ? box : s === 'h1,h2,h3' ? own : null) };
    m.modalDialogOpen(h2);
    assert.strictEqual(box.attrs['aria-labelledby'], 'mine');
    const bare = boxOf([close]);
    m.modalDialogOpen({ querySelector: (s) => (s === '.modal' ? bare : null) });
    assert.strictEqual(bare.attrs['aria-label'], 'Dialog');
    assert.strictEqual(bare.focused, true, 'only the close mark: the box itself takes focus');
    const inside = boxOf([field]);
    field.focused = false; state.active = field;
    m.modalDialogOpen({ querySelector: (s) => (s === '.modal' ? inside : null) });
    assert.strictEqual(field.focused, false, 'focus is already inside');
    m.modalDialogOpen({ querySelector: () => null });
  });

  await say('the Tab trap: registered on keydown; other keys and a closed host are ignored; Tab at the end of the open dialog is sent round', () => {
    let handler = null;
    const state = { active: null };
    const a = item({}), b = item({});
    const box = boxOf([a, b]);
    const host = { style: { display: 'block' }, querySelector: () => box };
    const doc = { addEventListener: (n, f) => { if (n === 'keydown') handler = f; }, getElementById: (id) => (id === 'modalhost' ? host : null), get activeElement() { return state.active; } };
    run('modal-dialog.js', { document: doc });
    assert.strictEqual(typeof handler, 'function');
    let stopped = 0;
    const ev = (over) => Object.assign({ key: 'Tab', shiftKey: false, preventDefault: () => stopped++ }, over);
    state.active = b;
    handler(ev({ key: 'a' }));
    assert.strictEqual(stopped, 0);
    handler(ev());
    assert.strictEqual(stopped, 1);
    assert.strictEqual(a.focused, true);
    a.focused = false; state.active = a;
    handler(ev({ shiftKey: true }));
    assert.strictEqual(b.focused, true);
    stopped = 0; state.active = a;
    handler(ev());
    assert.strictEqual(stopped, 0, 'mid-list: the browser moves on');
    host.style.display = 'none';
    handler(ev());
    assert.strictEqual(stopped, 0);
  });

  /* ───────── bank-demo-sample.js ───────── */
  await say('the demo bank file hangs together: twelve lines, each balance is the one before less the debit plus the credit, closing 18280.75, and the books side matches two lines', () => {
    const s = run('bank-demo-sample.js').CBBankDemoSample;
    const lines = s.SAMPLE_CSV.split('\n');
    assert.strictEqual(lines[0], 'Date,Description,Debit Amount,Credit Amount,Balance');
    const rows = lines.slice(1).map((l) => l.split(','));
    assert.strictEqual(rows.length, 12);
    const cents = (t) => (t === '' ? 0 : Math.round(parseFloat(t) * 100));
    let balance = s.OPENING_MINOR, debits = 0, credits = 0;
    rows.forEach((r) => { balance = balance - cents(r[2]) + cents(r[3]); debits += cents(r[2]); credits += cents(r[3]); assert.strictEqual(balance, cents(r[4]), r[1]); });
    assert.strictEqual(s.OPENING_MINOR, 1850000);
    assert.strictEqual(debits, 578960);
    assert.strictEqual(credits, 557035);
    assert.strictEqual(balance, 1828075);
    assert.strictEqual(rows[9][1], rows[10][1], 'the two same-day Bunnings lines are a deliberate duplicate');
    assert.strictEqual(rows[9][2], rows[10][2]);
    same(s.SAMPLE_BOOKS.map((b) => [b[0], b[1], b[2]]), [['2026-10-02', 0, 24200], ['2026-10-12', 170500, 0]]);
    assert.strictEqual(s.SAMPLE_BOOKS[0][2], cents(rows[0][2]), 'the electricity entry is the first bank debit');
    assert.strictEqual(s.SAMPLE_BOOKS[1][1], cents(rows[3][3]), 'the strata entry is the first bank credit');
    same(s.PARTIES.map((p) => p.kind), ['supplier', 'customer', 'customer', 'customer']);
    assert.strictEqual(s.LOANS[0].ref, 'LOAN-1');
    assert.ok(s.LOANS.every((l) => l.outstanding_minor <= l.opening_minor));
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
