'use strict';
// @type: unit
/**
 * bank-speed-1223.test.cjs - SPD-1223 (the auditor's complaint of 23 Dec: a 2,000-line statement took 8-10 s to open and 2 s for Needs you). Each fix is pinned by a COUNT that grows with the lines when the fix is undone:
 * the controller's items are found through ONE index (not a scan per line), the statement check's per-line map is made once, a day and an amount are written once per shape, the hub read leaves the reader unpainted,
 * and Needs you / All lines draw a page of rows while the counts and filters read the whole list.
 * OWNS      bkshItemByKey (cap-bank-sheet-lock.js) · alreadyByLine (bank-preview-check.js) · bulkPhrase (bank-bulk.js) · CBShopTime.day · bghWindow (bank-guess-tabs.js) · the hubQuiet pins in cap-bank.js and bank-guess-tabs.js · the Home repaint pin
 * CALLED BY ci.yml (the unit checks); measured on SIT with e2e budget lines in docs: hub open 2,000 lines 7.6-10.4 s -> 1.9-2.0 s, Needs you 1.9-2.2 s -> 0.24 s
 * FLOW      public/app files read as text and run in a vm over stand-ins that COUNT their reads
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const cut = (text, from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a + from.length); assert.ok(a >= 0 && b > a, from + ' is there'); return text.slice(a, b); };
const N = 3000;

/* 1. the items are found through one index: N lookups read each item's key once (a scan reads N x N / 2) */
{
  let reads = 0;
  const items = Array.from({ length: N }, (_, i) => ({ get key() { reads++; return 'k' + i; } }));
  const sandbox = { WeakMap, Map };
  vm.createContext(sandbox);
  vm.runInContext(cut(app('cap-bank-sheet-lock.js'), 'const BKSH_BY_KEY', '/** the item of a key on the sheet') + '\n;this.by = bkshItemByKey;', sandbox);
  for (let i = 0; i < N; i++) assert.ok(sandbox.by(items).get('k' + i), 'the item of k' + i);
  assert.ok(reads <= N + 5, 'N lookups read the keys once, not once per lookup (read ' + reads + ')');
  const first = [{ key: 'a', n: 1 }, { key: 'a', n: 2 }];
  assert.strictEqual(sandbox.by(first).get('a').n, 1, 'the first item of a key wins, as the scan did');
  assert.notStrictEqual(sandbox.by([{ key: 'a' }]), sandbox.by(first), 'a new items array is a new index (a projection again is never stale)');
}
/* 2. the statement check's per-line map is made once with the check */
{
  const Check = require(path.join(__dirname, '..', 'public', 'app', 'bank-preview-check.js'));
  let reads = 0;
  const per_line = Array.from({ length: N }, (_, i) => ({ i, get why() { reads++; return 'done ' + i; } }));
  const check = { already: { per_line } };
  for (let i = 0; i < N; i++) assert.strictEqual(Check.alreadyByLine(check)[i], 'done ' + i);
  assert.strictEqual(reads, N, 'the map reads each line once, not once per ask (read ' + reads + ')');
  assert.notStrictEqual(Check.alreadyByLine({ already: { per_line: [] } }), Check.alreadyByLine(check), 'another check is another map');
}
/* 3. the phrase of a narration is asked of the engine once */
{
  let asked = 0;
  const sandbox = { CBBankRecon: { phrase: (words) => { asked++; return String(words).toUpperCase(); } }, Map, String };
  vm.createContext(sandbox);
  vm.runInContext(cut(app('bank-bulk.js'), 'const BULK_PHRASES', '/** a money-out line') + '\n;this.phrase = bulkPhrase;', sandbox);
  for (let i = 0; i < 500; i++) assert.strictEqual(sandbox.phrase('shell ' + (i % 5)), 'SHELL ' + (i % 5));
  assert.strictEqual(asked, 5, 'five distinct narrations, five asks (asked ' + asked + ')');
}
/* 4. a day is written once per shape and tag */
{
  global.window = global;
  require(path.join(__dirname, '..', 'public', 'app', 'shop-time.js'));
  const proto = Date.prototype.toLocaleDateString;
  let written = 0;
  Date.prototype.toLocaleDateString = function () { written++; return proto.apply(this, arguments); };
  try {
    const first = global.CBShopTime.day('2026-12-01');
    for (let i = 0; i < 200; i++) assert.strictEqual(global.CBShopTime.day('2026-12-01'), first);
    assert.strictEqual(written, 1, 'one day, one write (wrote ' + written + ')');
    assert.notStrictEqual(global.CBShopTime.day('2026-12-01', { month: 'long', year: undefined, day: undefined }), first, 'another shape is another text');
    assert.strictEqual(global.CBShopTime.day('2026-12-01', { month: 'long' }) !== global.CBShopTime.day('2026-12-01', { month: 'long', day: undefined }), true, 'an unset part is not the same shape as a part left to the default');
  } finally { Date.prototype.toLocaleDateString = proto; }
}
/* 4b. the words of a day or an amount are written once per paint, never kept between paints */
{
  const tabs = app('bank-guess-tabs.js'), sandbox = { Map };
  vm.createContext(sandbox);
  vm.runInContext(cut(tabs, '/** SPD-1223: the words of a day', '/** the number on a tab') + cut(tabs, 'let BGH_HELD', 'function bghGroupsMade') + '\n;this.words = bghWords; this.hold = bghHold;', sandbox);
  let made = 0;
  sandbox.hold(() => { for (let i = 0; i < 100; i++) sandbox.words('d', '2026-12-01', () => ++made); });
  assert.strictEqual(made, 1, 'inside one paint a day is written once (made ' + made + ')');
  for (let i = 0; i < 3; i++) sandbox.words('d', '2026-12-01', () => ++made);
  assert.strictEqual(made, 4, 'outside a paint nothing is kept (a changed language or zone is never stale)');
}
/* 5. Needs you and All lines draw a page and say how many more; the open row is always drawn */
{
  const tabs = app('bank-guess-tabs.js');
  const sandbox = { bghRow: () => ({ key: sandbox.open }), open: '', bkstE: (t) => t, txf: (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]), tx: (t) => t, CBList: { moreControl: (t, key, drawn, total, step) => '<div data-testid="cbl-more-' + key + '"><button data-cbsid="CMP037-B05" data-cbl-more>' + t('\u2193 Show {n} more', { n: Math.min(step, total - drawn) }) + '</button> <span>' + drawn + ' ' + t('of') + ' ' + total + '</span></div>' }, bankStmtPaint: () => { sandbox.painted++; }, painted: 0 };
  vm.createContext(sandbox);
  vm.runInContext(cut(tabs, 'const BGH_PAGE', '/** the Needs you tab') + '\n;this.win = bghWindow; this.more = bghMore; this.drawn = BGH_DRAWN; this.page = BGH_PAGE;', sandbox);
  const list = Array.from({ length: 1000 }, (_, i) => ({ key: 'k' + i }));
  let said = sandbox.win(list, 'needs');
  assert.strictEqual(said.list.length, sandbox.page, 'a page of rows is drawn');
  assert.ok(/300 of 1000/.test(said.more) && /Show 300 more/.test(said.more) && /CMP037-B05/.test(said.more) && !/BKS014-B88/.test(said.more), 'the rest is said by the shared Show-n-more control');
  const listCtl = app('list-ctl.js');
  assert.ok(/moreControl: moreControl/.test(listCtl) && (listCtl.match(/data-cbsid="CMP037-B05"/g) || []).length === 1, 'the control is drawn by ONE helper in list-ctl.js (the shared list calls it too)');
  assert.ok(/CBList\.moreControl\(txf/.test(tabs), 'the hub tabs use that helper, not a button of their own');
  sandbox.open = 'k650';
  assert.ok(sandbox.win(list, 'needs').list.some((item) => item.key === 'k650'), 'the open row is drawn wherever it is');
  sandbox.open = '';
  sandbox.more('needs');
  assert.strictEqual(sandbox.win(list, 'needs').list.length, 2 * sandbox.page, 'Show 300 more draws another page');
  assert.strictEqual(sandbox.painted, 1, 'and paints the page again');
  assert.strictEqual(sandbox.win(list.slice(0, 20), 'all').more, '', 'a short list has no pager');
  assert.ok(/bulkRows\(now\)/.test(tabs) && /bulkBarHtml\(now\)/.test(tabs), 'the filters and the bar still read the whole list');
}
/* 6. the hub read leaves the reader unpainted, and any later paint of it paints whole */
{
  assert.ok(/function bankPaint\(\) \{\n  const res = BANK_PAGE\.hubQuiet \? null : bkbEl\('bk_res'\);/.test(app('cap-bank.js')), 'bankPaint paints nothing while the hub reads a file');
  const tabs = app('bank-guess-tabs.js');
  assert.ok(/bankHubQuiet\(true\);[\s\S]*bankStmtReadFile[\s\S]*finally \{\n    bankHubQuiet\(false\);/.test(tabs) && /function bankHubQuiet\(on\) \{ BANK_PAGE\.hubQuiet = on; \}/.test(app('cap-bank.js')), 'the flag is set for the read and always let go (through the reader file\'s own setter)');
  assert.ok(/function bankHubPageHtml\(\) \{\n  return typeof bghHold === 'function' \? bghHold\(bhtPageHtml\)/.test(app('bank-hub-tabs.js')), 'the page makes its groups once');
}
console.log('bank-speed-1223: ok');
