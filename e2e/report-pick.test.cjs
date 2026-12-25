/**
 * report-pick.test.cjs — ACC-473: the arrows around a report's pick, the customer switcher and the Balance sheet chart's month reading, run outside the browser.
 * public/app/cap-books-party.js (cbPickWrap · cbPickStep · cbPartyList · cbPartyPickHtml · cbPartyFind) and the same file (cbBsChartDay · cbBsChartValues), with the page's globals stubbed.
 * Run: node e2e/report-pick.test.cjs   (exit 1 on any failure)
 */
// UNIT      14/Accounting
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let failures = 0;
const check = (condition, message) => {
  console.log((condition ? '  ok ' : '  FAIL ') + message);
  if (!condition) failures++;
};
const select = { selectedIndex: 2, options: [1, 2, 3, 4], fired: 0, dispatchEvent() { this.fired++; } };
const picked = [];
const ctx = {
  console,
  Event: function Event(name) { this.name = name; },
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  tx: (s) => s,
  document: { getElementById: (id) => (id === 'pr_p' ? select : id === 'rp-pick-css' ? {} : id === 'cb_party_pick' ? { value: 'b' } /* ACC-486: Find reads the open customer from the switcher's select */ : null), head: { appendChild() {} }, createElement: () => ({}) },
  BK: { dues: {}, duesCur: 'NZD' },
  bkPartyKind: (pid) => (ctx.BK.dues[pid] && ctx.BK.dues[pid].side === 'supplier' ? 'supplier' : 'customer'),
  bkPartyLabel: (pid, name) => name || pid,
  bkMoney: (minor) => '$' + (minor / 100).toFixed(2),
  bkLtPickParty: (pid, control) => picked.push(pid + '@' + control),
  monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read('app/cap-books-party.js'), ctx);


console.log('the arrows');
const wrapped = ctx.cbPickWrap('<select id="pr_p"></select>', 'pr_p', { earlier: 'BKS016-B15', later: 'BKS016-B16' }, true);
check(wrapped.indexOf('<select') < wrapped.indexOf('<button'), 'the select comes first in the markup, so a label around it hands its click to the select');
check(wrapped.includes('data-cbsid="BKS016-B15"') && wrapped.includes('data-cbsid="BKS016-B16"'), 'both arrows carry their register code');
ctx.cbPickStep('pr_p', -1, true);
check(select.selectedIndex === 3 && select.fired === 1, 'a newest-first list: ‹ moves to the NEXT option and the screen\'s own change runs');
ctx.cbPickStep('pr_p', 1, true);
ctx.cbPickStep('pr_p', 1, true);
check(select.selectedIndex === 1 && select.fired === 3, '› moves back; each step fires the change once');
select.selectedIndex = 3;
ctx.cbPickStep('pr_p', -1, true);
check(select.selectedIndex === 3 && select.fired === 3, 'at the end of the list nothing moves and nothing fires');
ctx.cbPickStep('nope', 1, false);
check(true, 'a missing select is ignored');

const three = '<select id="pr_p"><option value="a" selected>a</option><option value="b">b</option></select>';
const drawn = () => ctx.cbPickWrap(three, 'pr_p', { earlier: 'BKS016-B15', later: 'BKS016-B16' }, true).match(/<button.*?<\/button>/g);
ctx.bookForm = () => false;
check(!drawn().join().includes(' disabled') && !drawn().join().includes('|'), 'part bas off: the arrows are as before');
ctx.bookForm = () => true;
const [earlier, later] = drawn();
check(earlier.includes('>‹</button>') && !earlier.includes(' disabled'), 'the newest of a newest-first list can still step earlier');
check(later.includes('>›|</button>') && later.includes(' disabled') && later.includes('aria-label="Later"'), 'at the end of the list the arrow is the stop mark, disabled, with its name kept');
delete ctx.bookForm;

console.log('the customer switcher');
ctx.BK.dues = {
  a: { party_id: 'a', name: 'Aroha Ltd', balance_minor: 50000, side: 'customer' },
  b: { party_id: 'b', name: 'Bay Traders', balance_minor: 120000, side: 'customer' },
  c: { party_id: 'c', name: 'Cedar Supply', balance_minor: 900000, side: 'supplier' },
  d: { party_id: 'd', name: 'Dune Cafe', balance_minor: 0, side: 'customer' }
};
const list = ctx.cbPartyList('a', '1200').map((row) => row.party_id);
check(list.join() === 'b,a,d', 'customers only, the one owing most first: ' + list.join());
const html = ctx.cbPartyPickHtml('a', '1200');
check(html.includes('data-cbsid="CMP041-S01"') && html.includes('data-cbsid="CMP040-I01"') && html.includes('CMP042-B29') && html.includes('CMP042-B30'), 'select, find box and both arrows carry their codes');
check(html.indexOf('Bay Traders') < html.indexOf('Aroha Ltd') && html.includes('<option value="a" selected>'), 'the open customer is the selected option; the list reads owing most first');
check(ctx.cbPartyPickHtml('', '1200') === '', 'no party, no switcher');
ctx.BK.dues = {};
check(ctx.cbPartyPickHtml('a', '1200') === '', 'before the Dues read has arrived there is no switcher (never an empty one)');
ctx.BK.dues = { b: { party_id: 'b', name: 'Bay Traders', balance_minor: 1, side: 'customer' } };
ctx.cbPartyFind({ value: ' bay traders ' }, '1200');
ctx.cbPartyFind({ value: 'bay' }, '1200');
/* ACC-486 (cap-books-party.js cbPartyFind): the exact name opens that customer; else the first customer whose words HOLD what was typed; a word nothing holds opens nothing */
ctx.cbPartyFind({ value: 'zzz' }, '1200');
check(picked.join() === 'b@1200,b@1200', 'Find opens the exact match, else the first customer holding the typed words, and nothing for a word no customer holds: ' + picked.join());

console.log('the Balance sheet chart');
check(vm.runInContext('cbBsChartDay("2026-11", "2026-12-06")', ctx) === '2026-11-30', 'a past month is read at its last day');
check(vm.runInContext('cbBsChartDay("2026-12", "2026-12-06")', ctx) === '2026-12-06', 'this month is read as at today');
check(vm.runInContext('cbBsChartDay("2028-02", "2028-12-06")', ctx) === '2028-02-29', 'a leap February ends on the 29th');
const replies = { '2026-04': { net_assets_minor: 100, total_assets_minor: 300, total_liabilities_minor: 200 }, '2026-05': { before_books: true, net_assets_minor: 0 } };
ctx.replies = replies;
check(JSON.stringify(vm.runInContext('cbBsChartValues(replies)', ctx)) === '{"2026-04":100,"2026-05":null}', 'net assets is the server\'s figure; a month before the books is blank, never zero');
vm.runInContext('BS_CHART.what = "owe"', ctx);
check(vm.runInContext('cbBsChartValues(replies)', ctx)['2026-04'] === 200, 'what we owe reads total_liabilities_minor of the same reply');
vm.runInContext('BS_CHART.what = "own"', ctx);
check(vm.runInContext('cbBsChartValues(replies)', ctx)['2026-04'] === 300, 'what we own reads total_assets_minor of the same reply');

console.log('no value inside an inline handler (data- attribute + this.dataset)');
const hostile = ctx.cbPickWrap('<select id="x\');alert(1);//"></select>', 'x\');alert(1);//', { earlier: 'BKS016-B15', later: 'BKS016-B16' }, true);
const handlers = [...hostile.matchAll(/onclick="([^"]*)"/g)].map((m) => m[1]);
check(handlers.length === 2 && handlers.every((h) => h === "cbPickStep(this.dataset.pick, Number(this.dataset.dir), this.dataset.reverse === 'true')"), 'both arrows carry one constant handler, whatever the select id is');
check(/data-dir="-1"/.test(hostile) && /data-dir="1"/.test(hostile) && /data-reverse="true"/.test(hostile), 'the direction and the reverse flag ride on data- attributes');
ctx.BK.dues = { a: { side: 'customer' }, b: { side: 'customer' } };
const pickHtml = ctx.cbPartyPickHtml('a', "x');alert(1);//");
check([...pickHtml.matchAll(/on(?:change|click)="([^"]*)"/g)].every((m) => !/'\s*\+|\$\{|alert/.test(m[1])) && /data-control="x'\);alert\(1\);\/\/"/.test(pickHtml), 'a control name with a quote stays inside its data-control attribute, never in the handler text');

if (failures) {
  console.log(failures + ' failed');
  process.exit(1);
}
console.log('all passed');
