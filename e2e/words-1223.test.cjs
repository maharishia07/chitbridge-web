'use strict';
// @type: unit
/**
 * words-1223.test.cjs - FW3-03 / FW3-04 / FW4-09 (Fable walk 22 Dec 2026, round 4): the words and counts left over, each through ONE helper.
 *
 * OWNS      the proof of cbWholeDays (an age is whole days) and bkPeriodFrom (a "so far" figure starts where the books do) lifted from day-book-kind.js into a vm, and the source guards that the
 *           callers read them: the Overview's Sold label, the Reports ages, the folder tiles; a plural through txn (never "1 lines"); one owing word on the Collections group line; the pager buttons' name;
 *           a door that adds one ›, never two.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      lift the helpers -> feed them the walk's own figures (0.1 days; books begin 1 Oct) -> read the answer; then read the callers' source
 * CARD      29-qa-test-tooling-ux-locale-and-design-system (words)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const lift = (source, name) => {
  const at = source.indexOf('function ' + name + '(');
  return source.slice(at, source.indexOf('\n}\n', at) + 3);
};
const kind = app('day-book-kind.js');
const box = {}; vm.createContext(box);
vm.runInContext(lift(kind, 'cbWholeDays') + '\n' + lift(kind, 'bkPeriodFrom'), box);

check(box.cbWholeDays(0.1) === 0 && box.cbWholeDays(12.6) === 13 && box.cbWholeDays('4.4') === 4, 'an age of 0.1 days reads 0, 12.6 reads 13 (whole days)');
check(box.cbWholeDays(null) === null && box.cbWholeDays(undefined) === null, 'nothing to measure stays nothing, never a 0');
check(box.bkPeriodFrom('2026-07-01', '2026-10-01') === '2026-10-01', 'books begin 1 Oct: the year so far starts 1 Oct, not 1 Jul');
check(box.bkPeriodFrom('2026-07-01', null) === '2026-07-01' && box.bkPeriodFrom('2026-07-01', '2026-03-01') === '2026-07-01', 'no later start given: the server\'s own start stands');

const books = app('cap-books.js');
check(/bkDate\(bkPeriodFrom\(period\.from, booksBegin\)\)/.test(books) && /bkSoldLabel\(answer\.period, salesFig\.begins\)/.test(app('cap-books-overview.js')), 'the Sold label starts from the books\' start through bkPeriodFrom');
check(/cbWholeDays\(m\.clock\.oldest_age_days\)/.test(app('cap-mis.js')) && /cbWholeDays\(m\.clock\.median_age_days\)/.test(app('cap-mis.js')), 'Finance Reports ages go through cbWholeDays');
check(/cbWholeDays\(clock\.oldest_age_days\)/.test(app('cap-folders-metrics.js')) && /cbWholeDays\(clock\.median_age_days\)/.test(app('cap-folders-metrics.js')), 'the folder tiles read the same helper');
check(!/Adds \{n\} lines/.test(app('bank-guess-yes.js')) && /txn\('Adds \{count\} line to your books/.test(app('bank-guess-yes.js')), '"Adds 1 lines" is gone: the sentence goes through txn');
const fin = app('cap-finance.js');
check(/function finGroupFig/.test(fin) && !/words \+ ' · ' \+ bkOwes/.test(fin), 'the Collections group line says the owing once');
check(/aria-label="' \+ text \+ '" data-testid/.test(app('list-ctl.js')), 'the shared pager buttons carry a name');
check(/replace\(\/\\s\*\[›»\]\+\\s\*\$\//.test(app('home2.js')), 'a Home door adds one ›, never a second');
check(!/Only a payment recorded in the last 24 hours and dated today is checked/.test(books), 'the long payment-window sentence is replaced');

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exitCode = failures ? 1 : 0;
