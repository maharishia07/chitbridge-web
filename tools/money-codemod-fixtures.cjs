/**
 * tools/money-codemod-fixtures.cjs — the hostile and plain fixtures of the money codemod, written before its matcher
 * OWNER     cb-maintainability
 * OWNS      the fixtures of tools/money-codemod.cjs: the hostile cases the review (docs/critique/MONEY-STD-SWAP-PLAN.md section 1) says the matcher must REFUSE, and the plain cases it must rewrite EXACTLY
 * FLOW      fixture code ──▶ tools/money-codemod.cjs planFile ──▶ compared with the exact rewritten text or the wanted refusal reason
 * CARD      qa/guards
 * CALLED BY tools/money-codemod.cjs --self-test (and tests/money-codemod.test.cjs in CI)
 *
 * A fixture is { name, code, repo?, file?, after: [exact rewritten text, one per rewritten site] } or { name, code, refuse: [reason fragments] } or { name, code, none: true } (no site at all,
 * for text the parser never sees as arithmetic). A refused fixture must produce NO rewrite. Written before the matcher (red first); a new doubt found on a real tree is added here, never fixed in the matcher alone.
 */
'use strict';
const refuse = (name, code, ...reasons) => ({ name, code, refuse: reasons });
const rewrite = (name, code, ...after) => Object.assign({ name, code, after });
const webCase = (fixture) => Object.assign({ repo: 'web', file: 'public/app/cap-x.js' }, fixture);

const HOSTILE = [
  // the review's own list (section 1)
  refuse('sort comparator', 'function f(rows, currency) { return rows.sort((a, b) => b.save_minor - a.save_minor); }', 'sort comparator'),
  { name: 'SQL text is no arithmetic', code: 'const q = `SELECT SUM(l.dr_minor - l.cr_minor) FROM l`;', none: true },
  refuse('string join', "function f(row, currency) { return 'Due ' + row.due_minor; }", 'string join'),
  refuse('B4 default inside a reduce', 'function f(rows, currency) { return rows.reduce((t, r) => t + (r.x_minor || 0), 0); }', 'B4 default'),
  refuse('B4 default on a plain sum', 'function f(t, r, currency) { return t + (r.x_minor || 0); }', 'B4 default'),
  refuse('B3 percent of an amount', 'function f(r, pct, currency) { return r.cost_minor * pct / 100; }', 'B3'),
  refuse('mixed units', 'function f(a, b, currency) { return a.total + b.tax_minor; }', 'mixed units'),
  refuse('reduce with no currency in scope', 'function f(rows) { return rows.reduce((t, r) => t + r.amount_minor, 0); }', 'no currency'),
  refuse('a sum across several shops', 'function f(stores, currency) { let t = 0; stores.forEach((s) => { s.rows.forEach((r) => { t += r.x_minor; }); }); return t; }', 'accumulator is not declared'),
  refuse('two rows, the currency check comes AFTER (api lib/books-action.js:331)', 'function same(left, right, currency) { return Number(left.total_minor) === Number(right.total_minor) && String(left.currency) === String(right.currency); }', 'two different rows'),
  // more doubts
  refuse('a sign test is a standard question, not a rewrite', 'function f(row, currency) { return row.x_minor > 0; }', 'Q1'),
  refuse('a longer chain is not half rewritten', 'function f(a, b, c, currency) { return a.x_minor - b.y_minor - c.z_minor; }', 'longer arithmetic', 'expression'),
  refuse('a difference that is then multiplied', 'function f(a, b, currency) { return (a.x_minor - b.y_minor) * 2; }', 'longer arithmetic'),
  refuse('inside a template string', 'function f(a, b, currency) { return `${a.x_minor - b.y_minor}`; }', 'template'),
  refuse('a difference compared with a figure', 'function f(a, b, c, currency) { return a.x_minor - b.y_minor > c.z_minor; }', 'not a number literal'),
  refuse('accumulator not 0', 'function f(rows, start, currency) { return rows.reduce((t, r) => t + r.x_minor, start); }', 'literal 0'),
  refuse('accumulator 10', 'function f(rows, currency) { return rows.reduce((t, r) => t + r.x_minor, 10); }', 'literal 0'),
  refuse('no initial value', 'function f(rows, currency) { return rows.reduce((t, r) => t + r.x_minor); }', 'no initial value'),
  refuse('a subtraction is not a sum', 'function f(rows, currency) { return rows.reduce((t, r) => t - r.x_minor, 0); }', 'plain acc'),
  refuse('two fields in one callback', 'function f(rows, currency) { return rows.reduce((t, r) => t + r.x_minor + r.y_minor, 0); }', 'plain acc'),
  refuse('the accumulator is read inside the loop', 'function g(rows, currency) { let t = 0; log(t); rows.forEach((r) => { t += r.x_minor; }); return t; }', 'used before or inside'),
  refuse('the accumulator is written after the loop', 'function f(rows, currency) { let t = 0; rows.forEach((r) => { t += r.x_minor; }); t = t - 1; return t; }', 'written after'),
  refuse('a loop with a condition', 'function f(rows, currency) { let t = 0; for (const r of rows) { if (r.open) t += r.x_minor; } return t; }', 'sum loop'),
  refuse('a loop over a Map iterator', 'function f(map, currency) { let t = 0; for (const r of map.values()) t += r.x_minor; return t; }', 'may not be an array'),
  refuse('an index loop', 'function f(rows, currency) { let t = 0; for (let i = 0; i < rows.length; i++) t += rows[i].x_minor; return t; }', 'sum loop'),
  refuse('a field of the accumulator', 'function f(rows, out, currency) { rows.forEach((r) => { out.x_minor += r.x_minor; }); }', 'accumulator is a field of an object'),
  refuse('currency declared after the site (temporal dead zone)', 'function f(a, b) { const d = a.x_minor - b.y_minor; const currency = a.currency; return d; }', 'no currency'),
  refuse('cur is the current element of a callback, not a currency', 'function f(rows) { return rows.reduce((t, cur) => t + cur.x_minor, 0); }', 'no currency'),
  refuse('a currency read with a guard may be undefined', 'function f(reply) { var currency = reply && reply.currency; return Number(reply.a_minor) === Number(reply.b_minor); }', 'may be undefined'),
  refuse('an optional chain', 'function f(a, b, currency) { return a?.x_minor - b.y_minor; }', 'expression'),
  refuse('a call result operand', 'function f(a, b, currency) { return norm(a.x_minor) - b.y_minor; }', 'mixed'),
  refuse('a compare of two rows with no currency proof', 'function f(a, b, currency) { return a.paid_minor > b.paid_minor; }', 'two different rows'),
  refuse('a compare of two rows, the check is in a different branch', 'function f(a, b, currency) { return a.paid_minor > b.paid_minor && a.currency === b.currency; }', 'two different rows'),
  refuse('a never-touch tax pack file', 'function f(a, b, currency) { return a.x_minor - b.y_minor; }', 'file: tax pack'),
  refuse('an FX path', 'function f(a, b, currency) { return a.x_minor - b.y_minor; }', 'file: mixed-currency'),
  refuse('an adopted engine copy', '// ADOPTED from chitbridge-engines money.js v1.2.3 - DO NOT EDIT HERE\nfunction f(a, b, currency) { return a.x_minor - b.y_minor; }', 'file: adopted'),
  refuse('a web file that never mentions CBMoney', 'function f(a, b, currency) { return a.x_minor - b.y_minor; }', 'CBMoney'),
  { name: 'a presence check is not a compare', code: 'function f(row) { return row.x_minor != null && row.y_minor === undefined; }', none: true },
  { name: 'major-unit arithmetic is not ours', code: 'function f(a, b, currency) { return a.total - b.paid; }', none: true },
];
// the file each hostile fixture lives in, where it is not the default
HOSTILE.find((f) => f.name === 'a never-touch tax pack file').file = 'lib/reg-in.js';
HOSTILE.find((f) => f.name === 'an FX path').file = 'lib/books-fx-payment.js';
Object.assign(HOSTILE.find((f) => f.name === 'a web file that never mentions CBMoney'), { repo: 'web', file: 'public/app/cap-x.js' });

const PLAIN = [
  // the review's two rewrite fixtures (api lib/books-cashflow-opening.js:18 and lib/books-dep-parts.js:101)
  rewrite('opening balance sum', 'function openingOf(ledgers, currency) { return ledgers.reduce((total, ledger) => total + ledger.balance_minor, 0); }', 'sumMinor(ledgers, currency, (ledger) => ledger.balance_minor)'),
  rewrite('cost less accumulated', 'function netOf(item, currency) { return item.cost_minor - item.accumulated_minor; }', 'diffMinor(item.cost_minor, item.accumulated_minor, currency)'),
  rewrite('a function-expression reduce keeps its style', 'function f(rows, currency) { return rows.reduce(function (t, r) { return t + r.x_minor; }, 0); }', 'sumMinor(rows, currency, function (r) { return r.x_minor; })'),
  rewrite('Number() on the field is kept', 'function f(rows, currency) { return rows.reduce((t, r) => t + Number(r.x_minor), 0); }', 'sumMinor(rows, currency, (r) => Number(r.x_minor))'),
  rewrite('the field first', 'function f(rows, currency) { return rows.reduce((t, r) => r.x_minor + t, 0); }', 'sumMinor(rows, currency, (r) => r.x_minor)'),
  rewrite('a plus', 'function f(a, b, cur) { return a.x_minor + b.y_minor; }', 'addMinor(a.x_minor, b.y_minor, cur)'),
  rewrite('Number() operands are kept', 'function f(a, b, currency) { return Number(a.x_minor) - Number(b.y_minor); }', 'diffMinor(Number(a.x_minor), Number(b.y_minor), currency)'),
  rewrite('a difference tested against zero', 'function f(a, b, currency) { return a.x_minor - b.y_minor > 0; }', 'diffMinor(a.x_minor, b.y_minor, currency)'),
  rewrite('a currency from an outer function', 'function outer(currency) { return function (a, b) { return a.x_minor - b.y_minor; }; }', 'diffMinor(a.x_minor, b.y_minor, currency)'),
  rewrite('a compare of one row', 'function f(row, currency) { return row.paid_minor >= row.total_minor; }', 'compareMinor(row.paid_minor, row.total_minor, currency) >= 0'),
  rewrite('strict equality on one row', 'function f(row, currency) { return row.paid_minor === row.total_minor; }', 'compareMinor(row.paid_minor, row.total_minor, currency) === 0'),
  rewrite('a compare of two rows after the currency check', 'function f(left, right, currency) { return left.currency === right.currency && left.total_minor === right.total_minor; }', 'compareMinor(left.total_minor, right.total_minor, currency) === 0'),
  rewrite('a forEach sum loop', 'function f(rows, currency) { let t = 0; rows.forEach((r) => { t += r.x_minor; }); return t; }', 't = sumMinor(rows, currency, (r) => r.x_minor);'),
  rewrite('a for-of sum loop', 'function f(rows, currency) { let t = 0; for (const r of rows) t += r.x_minor; return t; }', 't = sumMinor(rows, currency, (r) => r.x_minor);'),
  rewrite('a for-of loop over a filtered list', 'function f(rows, currency) { var t = 0; for (const r of rows.filter((x) => x.open)) { t += r.x_minor; } return t; }', 't = sumMinor(rows.filter((x) => x.open), currency, (r) => r.x_minor);'),
  rewrite('the first currency name wins and the other is listed', 'function f(rows, currency, cur) { return rows.reduce((t, r) => t + r.x_minor, 0); }', 'sumMinor(rows, currency, (r) => r.x_minor)'),
  rewrite('a currency taken from a call', 'function f(shop, a, b) { const currency = books.curOf(shop); return a.x_minor - b.y_minor; }', 'diffMinor(a.x_minor, b.y_minor, currency)'),
  rewrite('a bare local pair', 'function f(paid_minor, due_minor, currency) { return due_minor - paid_minor; }', 'diffMinor(due_minor, paid_minor, currency)'),
  rewrite('an api file that already holds the door as a namespace', "const MoneyOps = require('./books-money-ops');\nfunction f(a, b, currency) { return a.x_minor - b.y_minor; }", 'MoneyOps.diffMinor(a.x_minor, b.y_minor, currency)'),
  rewrite('an api file that already destructures the door', "const { sumMinor } = require('./books-money-ops');\nfunction f(rows, currency) { return rows.reduce((t, r) => t + r.x_minor, 0); }", 'sumMinor(rows, currency, (r) => r.x_minor)'),
  webCase(rewrite('web reaches CBMoney and keeps the blank-is-0 rule', 'function f(a, b, currency) { return CBMoney.decimals(currency) && a.x_minor - b.y_minor; }', "CBMoney.diffMinor(a.x_minor, b.y_minor, currency, { blank: 'zero' })")),
  webCase(rewrite('web sum', 'var CB = CBMoney; function f(rows, currency) { return rows.reduce(function (t, r) { return t + r.x_minor; }, 0); }', "CBMoney.sumMinor(rows, currency, function (r) { return r.x_minor; }, { blank: 'zero' })")),
];

module.exports = { FIXTURES: HOSTILE.concat(PLAIN) };
