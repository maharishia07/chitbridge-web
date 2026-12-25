/* UX-210/211/212 + ACC-412 (AE screen walk 27 Nov 2026): the shared controls carry the fixes. Source-level checks: the rules are in the shared files, not one page. */
const fs = require('fs'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (p) => fs.readFileSync(__dirname + '/../public/' + p, 'utf8');
const mark = read('app/cap-mark.js'), css = read('app/list-ctl-css.js'), needs = read('app/cap-books-needs.js'), books = read('app/cap-books.js'), acc = pageText('accounts.html');
const ok = (n) => console.log('  ok ' + n);
assert(/\.mk-many \.mk-ghost \.mk-w\{display:none\}/.test(mark) && /var MANY = 3/.test(mark)); ok('UX-210: past 3 unchecked rows the Check word is a symbol');
assert(/data-mk-all="1"/.test(mark) && /CBConfirm\(fill\(markKit\.MARK_WORDS\.checkAllAsk/.test(mark)); ok('UX-210: one bulk Check all shown, after a confirm');
assert(/cbDuesNavSync/.test(acc) && /id === 'dues' && duesHidden/.test(acc) && /navIdsShown\(ids, active, duesNavHid\)/.test(acc) && /window\.cbDuesNav\(\)/.test(books)); /* the menu filter is navIdsShown(ids, active, duesHidden) since the tax-close word; cap-books.js calls cbDuesNav behind a typeof guard */ ok('UX-211: Dues folds into the one side that holds the same list');
assert(/\.cbl \.cbl-row\.cbl-total:last-child\{position:static\}/.test(css)); ok('UX-212: the Total card is in the flow in card mode');
assert(!needs.includes('no_terms) >= Number') && books.includes("reason === 'overdue' && (!row.overdue") && books.includes("item.needs.overdue) > 0")); ok('ACC-412: overdue is the api flag, no web rule');
// the chip function itself
const vm = require('vm'), ctx = { window: {}, esc: (x) => x, tx: (x) => x, bkMountAttribute: () => '', escJs: (x) => x, console };
vm.createContext(ctx); vm.runInContext(require('./said-kit.cjs').SAID, ctx); vm.runInContext(needs, ctx);
const chips = (n) => ctx.bkNeedChips({ party_id: 'p', needs: n });
assert(/data-b="need-overdue"/.test(chips({ bills: 2, no_terms: 1, overdue: 1 }))); assert(!/data-b="need-overdue"/.test(chips({ bills: 2, no_terms: 2, overdue: 0 }))); /* the chip itself, not the word: the no-terms chip's hover rule (AW-17) says "overdue" */ ok('ACC-412: party chips follow the api overdue count');
console.log('ux-1137-small-fixes: all ok');
