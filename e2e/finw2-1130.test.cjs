'use strict';
// @type: unit
/**
 * finw2-1130.test.cjs - WALK 25 Nov (sit-au, Moonee Espresso - demo), finance rows run on the page's own functions with hand figures.
 * OWNS      FW-30 Cash head: a late return is named with its own due date and "overdue" (BAS FY27 Q1 A$1,803.50 · due 28 Oct 2026 · overdue) and what no return holds
 *           is its own undated line (A$2,504.70); 1,803.50 + 2,504.70 = 4,308.20 (the old single "due date not recorded" line). Without `returns` the old line stays.
 * CALLED BY ci.yml (the unit checks): node e2e/finw2-1130.test.cjs
 * CARD      16-finance/cash-position-and-cash-flow
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-cash.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-returns.js'), 'utf8'); /* the GST chips live in the Returns module */
const grab = (name) => { const at = src.indexOf('function ' + name + '('); let depth = 0, i = src.indexOf('{', at); const start = at; for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; } return src.slice(start, i + 1); };
const sb = { tx: (s) => s, bkMoney: (m) => 'A$' + (m / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 }), bkDate: (d) => ({ '2026-10-28': '28 Oct 2026' })[d] || d, packWord: () => 'GST', shopDay: (d) => d, fcReturnChip: () => 'return chip' };
vm.createContext(sb);
['fcGstChips', 'fcLateReturnChip', 'fcOnNoReturnChip', 'fcEarlierChip'].forEach((n) => vm.runInContext(grab(n) + '\nthis.' + n + ' = ' + n + ';', sb));
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok  ' : '  XX  ') + m); if (!c) fails++; };
const reply = { currency: 'AUD', gst: { payable_minor: 432072, short: 'BAS', earlier: { payable_minor: 430820, before: '2026-10-01', counted: false,
  returns: [{ period: '2026-Q1', label: 'FY27 Q1', due_date: '2026-10-28', payable_minor: 180350, overdue: true }], overdue_minor: 180350, other_minor: 250470 } } };
const chips = sb.fcGstChips(reply).map((c) => c.text);
ok(chips.includes('BAS FY27 Q1 A$1,803.50 · due 28 Oct 2026 · overdue'), 'late return named with its date: ' + chips.join(' | '));
ok(chips.includes('GST owing, on no return A$2,504.70'), 'the rest is its own line: ' + chips.join(' | '));
ok(!chips.some((t) => /due date not recorded/.test(t)), 'no "due date not recorded" when the return is named');
const old = sb.fcGstChips({ currency: 'AUD', gst: { payable_minor: 432072, short: 'BAS', earlier: { payable_minor: 430820, before: '2026-10-01', counted: false } } }).map((c) => c.text);
ok(old.some((t) => /owing from before 2026-10-01 · A\$4,308\.20 · due date not recorded/.test(t)), 'no returns list: the old lump line stays: ' + old.join(' | '));
/* FW-38: the waiting grid's BILL NO falls back to the books' own reference (S068-22, the one Dues prints) when the chit holds no number; typed refs are never one */
const cells = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-waiting-cells.js'), 'utf8');
const at = cells.indexOf('function bkWaitNo('); let d = 0, j = cells.indexOf('{', at); for (; j < cells.length; j++) { if (cells[j] === '{') d++; else if (cells[j] === '}' && --d === 0) break; }
const sb2 = { bkWaitModel: (w) => w.model || null }; vm.createContext(sb2); vm.runInContext(cells.slice(at, j + 1) + ';this.bkWaitNo = bkWaitNo;', sb2);
ok(sb2.bkWaitNo({ ref: 'S068-22', job: 'bill' }) === 'S068-22', 'FW-38: no number on the chit -> the books ref S068-22');
ok(sb2.bkWaitNo({ ref: 'S068-22', model: { no: 'INV-7' } }) === 'INV-7', 'FW-38: the chit own number wins');
ok(sb2.bkWaitNo({ ref: 'walkin:C1:2026-11-01', job: 'day' }) === '' && sb2.bkWaitNo({ ref: 'ev:expense:abc' }) === '' && sb2.bkWaitNo({ ref: '3f2b8c1e-1111-4222-8333-444455556666' }) === '', 'FW-38: day refs, typed refs and ids are never a bill number');
/* FW-35: Dues (both sides) shows the two overdue figures apart: owed to us 350.00 + owed by us 34,030.50, never 34,380.50 */
const grabFrom = (file, name) => { const t = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'); const a = t.indexOf('function ' + name + '('); let n = 0, k = t.indexOf('{', a); for (; k < t.length; k++) { if (t[k] === '{') n++; else if (t[k] === '}' && --n === 0) break; } return t.slice(a, k + 1); };
const sb3 = { BK: { duesRaw: { needs: { customer: { overdue: 1, overdue_minor: 35000, parties: 1 }, supplier: { overdue: 1, overdue_minor: 3403050, parties: 1 } } } }, BK_NEED: {}, /* the hover rules are the page's own words: none here */ BK_NEED_ORDER: ['disputed', 'query', 'held', 'no_tax_invoice', 'no_terms', 'overdue'],
  tx: (x) => x, txn: (a) => a, esc: (x) => String(x), bkMoney: (m) => 'A$' + (m / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 }), bkMountAttribute: () => '' };
vm.createContext(sb3);
vm.runInContext(require('../tests/said-kit.cjs').SAID, sb3);
vm.runInContext(['bkNeedsSum'].map((n) => grabFrom('cap-books.js', n)).concat(['bkNeedRule', 'bkNeedsChip', 'bkNeedsOverdueParts', 'bkNeedsChips'].map((n) => grabFrom('cap-books-needs.js', n))).join(';') + ';this.bkNeedsSum=bkNeedsSum;this.bkNeedsChips=bkNeedsChips;', sb3);
const heads = sb3.bkNeedsChips(sb3.bkNeedsSum('all'), 'all', 'AUD', '').join(' ');
ok(/A\$350\.00<\/b> overdue from customers/.test(heads) && /A\$34,030\.50<\/b> overdue to suppliers/.test(heads) && !/34,380\.50/.test(heads), 'FW-35: two overdue chips, no 34,380.50: ' + heads.replace(/<[^>]+>/g, ''));
const one = sb3.bkNeedsChips(sb3.bkNeedsSum('pay'), 'pay', 'AUD', '').join(' ');
ok(/A\$34,030\.50<\/b> overdue</.test(one), 'FW-35: one side keeps its single overdue chip');
/* FW-36 / FW-37: source-level pins (the bank page is too tied to the DOM to lift whole): one writer of the Home count; a kept statement is never asked its currency; the ask is not repeated as a red refusal */
const bankSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8'), stmtSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-statements.js'), 'utf8');
/* GUARD (FIN-218, FIN-227): the count of bank lines to answer has ONE keeper, the server. Nothing is kept in the browser, its files are added up in one place, and only the statement screen writes it. */
const appDir = path.join(__dirname, '..', 'public', 'app'), appSrc = fs.readdirSync(appDir).filter((file) => file.endsWith('.js')).map((file) => [file, fs.readFileSync(path.join(appDir, file), 'utf8')]);
const filesWith = (pattern) => appSrc.filter((one) => pattern.test(one[1])).map((one) => one[0]).join(' ');
ok(filesWith(/bkb(Save|Load)\(\s*'todo'/) === '', 'FIN-218: no screen keeps or reads its own To do count in the browser');
ok(filesWith(/\+[^;\n]*\.open_lines\b|\.open_lines\b[^;\n?<>=]*\+/) === 'bank-hub-card.js', 'FIN-218: the server\'s open_lines counts are added up only in bank-hub-card.js');
const writers = appSrc.map((one) => [one[0], (one[1].match(/(?<!function )\bbkstKeepCount\(/g) || []).length]).filter((one) => one[1]);
const todoAt = appSrc.filter((one) => one[0] === 'cap-bank-sheet.js')[0][1].replace(/\r\n/g, '\n'), todoBody = todoAt.slice(todoAt.indexOf('function bkshTodo()'), todoAt.indexOf('\n}\n', todoAt.indexOf('function bkshTodo()')));
ok(writers.length === 1 && writers[0][0] === 'cap-bank-sheet.js' && writers[0][1] === 1 && /bkstKeepCount\(/.test(todoBody), 'FIN-227: bkstKeepCount is called only from bkshTodo');
ok(/BANK_PAGE\.kept \? bkbAcctCur\(\)/.test(bankSrc) && /BANK_PAGE\.kept = true;/.test(stmtSrc) && /BANK_PAGE\.kept = false;/.test(stmtSrc), 'FW-37: a kept statement takes the bank account currency, flag cleared after');
ok(/!out\.querySelector\('\[data-testid="bank-currency-ask"\]'\)\) peBad/.test(stmtSrc), 'FW-37: the currency question is never repeated as a red refusal');
process.exit(fails ? 1 : 0);
