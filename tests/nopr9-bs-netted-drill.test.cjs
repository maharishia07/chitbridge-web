/**
 * tests/nopr9-bs-netted-drill.test.cjs — R5#7 (recheck R6, 29 Nov): the balance sheet's "GST payable to the ATO A$265.00" (GST collected less GST paid) opened only the GST collected ledger.
 * The line now carries its members (the server's net_of pair) and the drill reads EVERY member ledger, each saying its own balance; a plain line is untouched.
 * Hand figures: collected 2200 Cr A$300.00, paid 1700 Dr A$35.00: 300.00 - 35.00 = 265.00 (the line).
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-books.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-books-drill.js'), 'utf8'); /* the drill body moved to cap-books-drill.js (ACC-497b, 22 Dec): both files read as one */
const lift = (name, kind) => { const at = text.indexOf((kind || 'function') + ' ' + name + '('); assert.ok(at >= 0, name); let depth = 0, i = text.indexOf('{', at); for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(at, i + 1); };
const ctx = { esc: (v) => String(v).replace(/"/g, '&quot;'), escJs: String, tx: (w) => w, txn: (a, b, n, v) => (n === 1 ? a : b).replace('{count}', n), bkMountAttribute: () => '', bkDate: String, bkMoney: (m) => 'A$' + (m / 100).toFixed(2), bkDrCr: (m) => 'A$' + (Math.abs(m) / 100).toFixed(2) + (m < 0 ? ' Cr' : ' Dr'), bkCarriedWords: () => '', bkDrillEntryNo: () => '' /* moved to cap-books-tree.js (R8-10): the entry number's own test is r8-10 */ };
vm.createContext(ctx);
vm.runInContext(['bkDrillLink', 'bkDrillMembers', 'bkDrillMemberHTML', 'bkDrillFigure', 'bkDrillLinesOpen', 'bkDrillBody'].map((n) => lift(n)).join('\n'), ctx);
const pair = [{ code: '2200', name: 'GST collected' }, { code: '1700', name: 'GST paid' }];
const link = vm.runInContext('bkDrillLink', ctx)('2200', 'GST payable to the ATO', 'bs', '2026-07-01', '2026-11-29', 'bs', 'Balance sheet', pair);
const attr = /data-members="([^"]*)"/.exec(link);
assert.ok(attr, 'a netted line carries its members');
const btn = { getAttribute: (n) => (n === 'data-members' ? attr[1].replace(/&quot;/g, '"') : null) };
assert.strictEqual(JSON.stringify(vm.runInContext('bkDrillMembers', ctx)(btn, '2200').map((m) => m.code)), '["2200","1700"]', 'both ledgers are read');
/* FABLE-1130-13: the netted line carries NO single ledger's code (it nets 2200 and 2210); a plain line keeps its code */
assert.ok(!/bk-code/.test(link) && /GST payable to the ATO/.test(link), 'a netted line names no one code: ' + link);
assert.ok(/bk-code">1300 · /.test(vm.runInContext('bkDrillLink', ctx)('1300', 'Customers', 'bs', 'a', 'b', 'bs', 'Balance sheet')), 'a plain line keeps its code');
assert.ok(!/data-members/.test(vm.runInContext('bkDrillLink', ctx)('1300', 'Customers', 'bs', 'a', 'b', 'bs', 'Balance sheet')), 'a plain line is one ledger');
assert.strictEqual(JSON.stringify(vm.runInContext('bkDrillMembers', ctx)({ getAttribute: () => null }, '1300')), '[{"code":"1300"}]');
const body = (code, closing, name) => vm.runInContext('bkDrillBody', ctx)(code, { currency: 'AUD', lines: [{ date: '2026-10-12', what: 'Sale', cr_minor: 2000 }], total: 1, closing_minor: closing }, 'a', 'b', 'bs', 'Balance sheet', { name });
const html = body('2200', -30000, 'GST collected') + body('1700', 3500, 'GST paid');
assert.ok(/2200 · GST collected<\/b> · balance A\$300\.00 Cr/.test(html) && /1700 · GST paid<\/b> · balance A\$35\.00 Dr/.test(html), 'each member says its balance: 300.00 Cr less 35.00 Dr = the line 265.00');
/* the pair is the drill's eighth argument; what may follow it (REP-86: no code mark, the line's own figure) is not this guard's business */
const handsPair = (source) => /tx\('Balance sheet'\), pair(, [^()]*)?\) : esc\(bkBsLineName/.test(source);
assert.ok(handsPair(text), 'the balance sheet passes the net_of pair to the drill');
assert.ok(!handsPair(text.replace("tx('Balance sheet'), pair", "tx('Balance sheet'), null")), 'and the guard goes red when the pair is not passed');
console.log('nopr9-bs-netted-drill: ok');
