/* MSC-007 / MSC-030: the Bank page shows the reader's own money in and out (parse().credit_total_minor / debit_total_minor) and never calls it complete while totals_missing names a line with no amount; the sign-off sends brs().exceptions_minor exactly as returned (exceptions_missing stays on the page and is NOT in the body: the api's contract for POST /bank/statements does not list it), is closed while a listed line has no amount, and leaves unmatched_lines out when the lines cannot be counted (never 0). An older engine draws what it drew before. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
const band = read('bank-band.js'), brs = read('cap-bank-brs.js'), store = read('cap-bank-store.js');
let checks = 0;
const check = (actual, expected, what) => { checks++; assert.strictEqual(actual, expected, what); };
const fn = (src, name) => { const at = src.indexOf('function ' + name + '('); assert(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3) + src.slice(at, at); };
const nested = (src, name) => { const at = src.indexOf('  function ' + name + '('); assert(at >= 0, name); return src.slice(at, src.indexOf('\n  }\n', at) + 5); };

// MSC-007 · hand case (INR): credits 10000 + 5000, one debit 2500 -> money in 15000, out 2500
const box = { root: { CBMoney: require('../public/engine/money.js') } }; /* the band's moneyUnit() reads root.CBMoney */
vm.createContext(box);
vm.runInContext(nested(band, 'totalsLine') + nested(band, 'totalsFromReader') + nested(band, 'moneyUnit'), box);
const fmt = (minor) => (minor / 100).toFixed(2), say = (s) => s;
const line = (parsed) => { box.parsed = parsed; box.fmt = fmt; box.say = say; box.currency = box.currency === undefined ? 'INR' : box.currency; return vm.runInContext('totalsLine(parsed, fmt, say, currency)', box); };
const lines = [{ credit_minor: 10000, debit_minor: 0 }, { credit_minor: 5000, debit_minor: 0 }, { credit_minor: 0, debit_minor: 2500 }];
check(line({ lines, credit_total_minor: 15000, debit_total_minor: 2500, totals_missing: [] }), 'Money in 150.00 · Money out 25.00', 'the reader totals, complete');
const incomplete = line({ lines, credit_total_minor: 15000, debit_total_minor: 2500, totals_missing: [{ row: 4, why: 'no amount on this line', balance_moved_minor: 50000 }] });
check(incomplete.includes('Not complete: no amount on row 4'), true, 'never complete while a line has no amount');
check(incomplete.includes('the balance moved by 500.00 in on row 4: is that the amount?'), true, 'the move is asked, not filled in');
check(line({ lines, credit_total_minor: 15000, debit_total_minor: 2500, totals_missing: [{ row: 4, why: 'no amount on this line', balance_moved_minor: -2500 }] }).includes('the balance moved by 25.00 out on row 4'), true, 'a move out is said out');
check(line({ lines, credit_total_minor: 15000, debit_total_minor: 2500, totals_missing: [{ row: 2, why: 'skipped' }] }).includes('Not complete: no amount on row 2'), true, 'a row with no balance beside it is named without a question');
check(line({ lines }), 'Money in 150.00 · Money out 25.00', 'an older engine (no totals): summed from the lines as before');
check(line({ lines: [] }), '', 'no lines, no line');
box.currency = null;
check(line({ lines }), '', 'CUR-1 D0: an older engine with no statement currency does not add the lines (nothing is read as the shop\'s)');
check(line({ lines, credit_total_minor: 15000, debit_total_minor: 2500, totals_missing: [] }), 'Money in 150.00 · Money out 25.00', 'the reader totals need no currency to be said');
box.currency = 'INR';

// MSC-030
const ctx = { bankStoreState: { view: { brs: null } } };
vm.createContext(ctx);
vm.runInContext(fn(brs, 'bankStoreListedItems') + store.slice(store.indexOf('const bankStoreMissingWords ='), store.indexOf('\n', store.indexOf('const bankStoreMissingWords =')) + 1) + 'function txf(text, values) { return text.replace(/\\{(\\w+)\\}/g, (m, key) => values[key]); }', ctx);
const exceptions = (worked) => { ctx.worked = worked; return JSON.parse(JSON.stringify(vm.runInContext('bankStoreListedItems(worked)', ctx))); };
// hand case (INR): books 111111, bank 261111, listed items 150000
let got = exceptions({ exceptions_minor: 150000, exceptions_missing: [], computed_bank_minor: 261111, book_balance_minor: 111111 });
check(got.minor, 150000, "the engine's net, sent as returned");
check(got.missing.length, 0, 'no missing lines');
got = exceptions({ exceptions_minor: 150000, exceptions_missing: [{ side: 'bank', id: 7, date: '2026-11-03', name: 'Cheque 17' }] });
check(got.missing[0].name, 'Cheque 17', 'the missing lines as returned');
got = exceptions({ computed_bank_minor: 261111, book_balance_minor: 111111 });
check(got.minor, 150000, 'an older engine: the net the page worked out before');
got = exceptions({ book_balance_minor: 111111 });
check(got.minor, undefined, 'a figure that is not a number is not known, never NaN');
ctx.bankStoreState.view.brs = { exceptions_missing: [{ side: 'books', id: 3, date: '2026-11-02', name: 'Payment to Rao' }, { side: 'bank', id: 7, date: '2026-11-03', name: null }] };
const words = vm.runInContext('bankStoreMissingWords()', ctx);
check(words.includes('2 listed lines have no amount (Payment to Rao, 7)'), true, 'the lines are named: ' + words);
ctx.bankStoreState.view.brs = { exceptions_missing: [] };
check(vm.runInContext('bankStoreMissingWords()', ctx), '', 'none missing, nothing said');

// bankStoreUnmatchedCount: lines not counted = not known (left out of the body), never 0
const countCtx = { BANK_PAGE: { counts: null } };
vm.createContext(countCtx);
vm.runInContext("const bankStoreLinesUnread = () => typeof BANK_PAGE !== 'undefined' && !!BANK_PAGE && !BANK_PAGE.counts;\nfunction bankStoreOpenLines() { return Number(BANK_PAGE.counts.needs_you) || 0; }\n" + fn(store, 'bankStoreUnmatchedCount'), countCtx);
check(vm.runInContext('bankStoreUnmatchedCount()', countCtx), undefined, 'lines not read: not known');
countCtx.BANK_PAGE.counts = { needs_you: 0 };
check(vm.runInContext('bankStoreUnmatchedCount()', countCtx), 0, 'lines read and none open: a known 0');
countCtx.BANK_PAGE.counts = { needs_you: 3 };
check(vm.runInContext('bankStoreUnmatchedCount()', countCtx), 3, 'lines read, 3 open');
/* the sign-off BODY carries only the keys the api's contract lists for POST /bank/statements (13 on develop; timing_items and file_sha256 come with api #1831 and the sign-off module): a key outside the list is refused by the walk (walk-bank-store F4) */
const bodyAt = read('cap-bank-store.js').indexOf('function bankStoreBody'), bodyText = read('cap-bank-store.js').slice(bodyAt, read('cap-bank-store.js').indexOf('\n}\n', bodyAt));
const bodyKeys = (bodyText.slice(bodyText.indexOf('return ')).match(/^ {4}(\w+):/gm) || []).map((line) => line.trim().replace(':', ''));
const apiKeys = ['account', 'period_from', 'period_to', 'opening_minor', 'closing_bank_minor', 'closing_books_minor', 'statement_end', 'unmatched_lines', 'exceptions_minor', 'difference_minor', 'currency', 'file_hash', 'closing_typed'];
check(bodyKeys.filter((key) => apiKeys.indexOf(key) < 0).join(','), '', 'no body key outside the api\'s list (exceptions_missing is not sent)');
check(bodyKeys.length, 13, 'the 13 keys of the api contract');
/* a name two bank files both declare is silently replaced by the later script (the first draft of the listed-items reader shared a name with the store's posted-not-accepted painter): every top-level function or const of the files loaded together is declared once */
const declared = {};
['cap-bank-store.js', 'cap-bank-brs.js'].forEach((file) => (read(file).match(/^(?:async )?function \w+|^const \w+ =/gm) || []).forEach((head) => { const name = head.replace(/^(?:async )?function |^const | =$/g, ''); declared[name] = (declared[name] || []).concat(file); }));
check(Object.keys(declared).filter((name) => declared[name].length > 1).join(','), '', 'no function or const is declared by both cap-bank-store.js and cap-bank-brs.js (or twice in one)');
console.log('\n  ✓ ' + checks + ' passed · ' + checks + ' checks');
