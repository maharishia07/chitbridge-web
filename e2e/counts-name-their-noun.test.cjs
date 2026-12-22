'use strict';
// @type: unit
/**
 * counts-name-their-noun.test.cjs - FW3-04 (Fable walk 22 Dec 2026): a count must say what it counts, and the same fact must be counted once.
 *
 * OWNS      the proof of the ONE counting helper cbCount (cb-words.js: "5 documents", "1 invoice"), the Home Do-first count that does not add a door the To do list already counts, the pay pattern that
 *           needs several payments before it judges, the list head's "1 notice" (never "1 notices") and its money notice that stays in sight on a phone, and the P&L / Balance sheet period heading helper.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      lift each function from its file into a vm -> feed it the walk's own figures -> read the answer; then read the callers' source
 * CARD      29-qa-test-tooling-ux-locale-and-design-system (words), 16-finance
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
/** one top-level function's source: from "function name(" to the first line that is just "}" (two spaces deep for a nested one) */
const lift = (source, name) => {
  const at = source.indexOf('function ' + name + '(');
  const nested = /^\s{2}function /.test(source.slice(source.lastIndexOf('\n', at) + 1, at + 9));
  const close = source.indexOf(nested ? '\n  }\n' : '\n}\n', at);
  return source.slice(at, close + (nested ? 5 : 3));
};

/* the one counting helper */
const words = app('cb-words.js'), kindSrc = app('day-book-kind.js');
const box = {}; vm.createContext(box);
vm.runInContext('var CBSTR = { en: {} };\nfunction cbLang(){ return "en"; }\nfunction bidiWrap(x){ return String(x); }\n' + lift(words, 'txn') + '\n' + kindSrc.slice(kindSrc.indexOf('var CB_NOUNS'), kindSrc.indexOf('function cbCount')) + lift(kindSrc, 'cbCount') + ';this.count = cbCount;', box);
check(box.count(5, 'document') === '5 documents' && box.count(1, 'invoice') === '1 invoice' && box.count(0, 'bill') === '0 bills' && box.count(2, 'dispute') === '2 disputes', 'cbCount says the number with its noun, in the right number');
check(box.count(3, 'nothing-like-it') === '3', 'an unknown noun says the bare figure, never a made-up plural');

/* the Reports page figures name what they count */
const mis = app('cap-mis.js');
const rowsText = mis.slice(mis.indexOf('var FM_ROWS'), mis.indexOf('/** The report rows once'));
const counted = rowsText.split(/\n {2}\{\n/).slice(1).filter((block) => /key: '(count|open|overdue|unread|closed|disputed)'/.test(block));
check(counted.length === 6 && counted.every((block) => /noun: '/.test(block)), 'every count row of Finance > Reports (documents, open, stuck, not read, closed, in dispute) names its noun');
check(/cbCount\(value, row\.noun\)/.test(mis), 'the figure the owner points at says "5 documents", through the one helper');

/* Home: the To do's rows and the door that is one of them are one count (walk: "5 Do first" beside "4 to do") */
const home = app('home2.js');
check(/door\.covered \? 0 : door\.n \|\| 1/.test(home) && /todoCounted = allCards\.some\(/.test(home) && /covered: todoCounted && idOf\(card\) === 'finance'/.test(home), 'a door the To do list already counts is drawn but added once (4 to do + the late-customer door = 4, not 5)');
const needsBox = {}; vm.createContext(needsBox); vm.runInContext(lift(home, 'needsCount') + ';this.needs = needsCount;', needsBox);
check(needsBox.needs([{ n: 4 }, { n: 1, covered: true }]) === 4 && needsBox.needs([{ n: 4 }, { n: 1 }]) === 5 && needsBox.needs([{ n: 2 }]) === 2, 'needsCount: covered = 0, an own door still counts');

/* the pay pattern needs several payments */
const pat = app('cap-books-paypattern.js');
const patBox = {}; vm.createContext(patBox);
vm.runInContext('var PAYPAT_MIN_PAID = 3;\n' + lift(pat, 'payPatternToneOf') + ';this.tone = payPatternToneOf;', patBox);
check(/const PAYPAT_MIN_PAID = 3;/.test(pat), 'the minimum is three paid invoices');
check(patBox.tone({ tone: 'well_beyond', paid: [{ days_late: -15 }] }) === 'too_few', 'ONE payment never reads "well beyond their own pattern"');
check(patBox.tone({ tone: 'well_beyond', paid: [{}, {}, {}] }) === 'well_beyond' && patBox.tone({ tone: 'no_history', paid: [] }) === 'no_history', 'three payments keep the server\'s judgement; none stays "no payment history yet"');
check(/code === 'too_few'/.test(pat), 'the "usually n days early" is not said below the minimum');

/* the list head */
const ctl = app('list-ctl.js'), cash = app('cap-finance-cash.js');
check(/T\(list, '1 notice'\)/.test(ctl) && !/T\(list, notes\.length \? '\{n\} notices'/.test(ctl), 'a head with one notice says "1 notice", never "1 notices"');
check(/item\.keep; \}\)\.map\(noteHTML\)/.test(ctl) && /keep: true, tid: 'fc-uncounted'/.test(cash) && /keep: true, tid: 'fm-money'/.test(mis), 'the Cash money notice (not counted) and the Reports money line are kept out of the phone fold');

/* the one period heading */
const books = app('cap-books.js');
const headBox = { bkDate: (d) => d, tx: (s) => s }; vm.createContext(headBox);
vm.runInContext(lift(books, 'bkSpan') + '\n' + lift(app('day-book-kind.js'), 'bkPeriodHead') + ';this.head = bkPeriodHead;', headBox);
check(headBox.head('2026-07-01', '2026-12-22') === '2026-07-01 – 2026-12-22' && headBox.head('2026-07-01', '2026-12-22', 'Financial year') === 'Financial year · 2026-07-01 – 2026-12-22', 'bkPeriodHead: a span, with the period\'s name in front when it has one');
check(/bkPeriodHead\(reply\.from, period\.through \|\| reply\.to\)/.test(books) && /bkPeriodHead\(from, to\)/.test(books) && /bkBooksStart\(\), from = /.test(books), 'the P&L range line and the Balance sheet year-profit line both head their period through the one helper');

/* BAS: the label is the form's own name, the server's how-it-was-read note opens with the row */
const period = app('cap-period.js');
check(/const labelCell = \(b\) => esc\(b\.label\) \+ peReturnClaimMark/.test(period) && /peBoxNoteHtml\(boxRow\) \+ none/.test(period) && /function peBoxNoteHtml\(/.test(app('cap-period-year.js')), 'BAS W1 / W2 are the ATO form names; the long note moved into the opened row');

/* the Day book: a bank row with no party names its ledger */
const kind = app('day-book-kind.js');
check(/dayBookCounterName\(entry, source\)/.test(kind), 'a bank-statement row with no party names the ledger it counted to');

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exitCode = failures ? 1 : 0;
