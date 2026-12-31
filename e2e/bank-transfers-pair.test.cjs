#!/usr/bin/env node
// @guard
// @type: unit
/**
 * bank-transfers-pair.test.cjs — the rows of "Transfers between own accounts" (requirement 5 step 1), by hand figures, no browser.
 * HAND  Everyday (A) and Savings (B) and a Card (C). A sends 3,000.00 on 2 Nov, B receives it on 3 Nov: one row to accept. A sends 100.00 twice on 5 Nov, B receives 100.00 twice: two rows, no line used twice.
 *       A sends 500.00 on 1 Nov and B receives 500.00 on 16 Nov (15 days): no pair. A's line says transfer to Savings, 2,500.00, nothing arrives: one side only. Says transfer, 2,500.00 out and 2,475.00 in: fee, never tickable.
 *       A move of 900.00 stands in the books seen on neither statement's B side: B's line now here ties to it (same_entry). A line already posted is never offered; a line that waits for the owner shows so and is not tickable.
 * CARD  16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
const assert = require('assert');
global.CBMoney = require('../public/engine/money.js');
global.CBUiMoney = require('../public/app/ui-money.js'); /* the fee is subtracted by the one money helper, as on the page */
const P = require('../public/app/bank-transfers-pair.js');

let checks = 0;
const eq = (got, want, what) => { assert.deepStrictEqual(got, want, what); checks++; };
const line = (ref, date, minor, out, words) => ({ ref, date, amount_minor: minor, out, words: words || '' });
const acc = (a, b, c) => [{ code: 'A', name: 'Everyday', lines: a }, { code: 'B', name: 'Savings', lines: b || [] }, { code: 'C', name: 'Card', lines: c || [] }];
const named = (one) => (/to savings/i.test(one.words) ? 'B' : /from everyday/i.test(one.words) ? 'A' : '');
const rows = (accounts, more) => P.rows(Object.assign({ accounts, namedIn: named, currency: 'AUD' }, more)); /* the page names the currency; the helper gives no figure without one */
const states = (list) => list.map((one) => one.state).sort();

const one = rows(acc([line('a1', '2026-11-02', 300000, true)], [line('b1', '2026-11-03', 300000, false)]));
eq([states(one), one[0].from, one[0].to, one[0].amount_minor], [['both'], 'A', 'B', 300000], 'one move, both sides');
eq(P.pair(one[0]), { from: 'A', to: 'B', out: { ref: 'a1', date: '2026-11-02', amount_minor: 300000 }, in: { ref: 'b1', date: '2026-11-03', amount_minor: 300000 } }, 'what the door takes');

const twins = rows(acc([line('a1', '2026-11-05', 10000, true), line('a2', '2026-11-05', 10000, true)], [line('b1', '2026-11-05', 10000, false), line('b2', '2026-11-05', 10000, false)]));
eq([twins.length, new Set(twins.map((r) => r.out.ref)).size, new Set(twins.map((r) => r.in.ref)).size], [2, 2, 2], 'two equal moves, each line once');

eq(rows(acc([line('a1', '2026-11-01', 50000, true)], [line('b1', '2026-11-16', 50000, false)])), [], '15 days is not one move, and unworded lines are not listed');
eq(rows(acc([line('a1', '2026-11-04', 50000, true)], [line('b1', '2026-11-03', 50000, false)])), [], 'money does not arrive before it left');

const alone = rows(acc([line('a1', '2026-11-07', 250000, true, 'Transfer to Savings')]));
eq([states(alone), alone[0].to, P.tickable(alone[0])], [['one'], 'B', false], 'one side only waits');

const fee = rows(acc([line('a1', '2026-11-08', 250000, true, 'Transfer to Savings')], [line('b1', '2026-11-09', 247500, false, 'Transfer from Everyday')]));
eq([states(fee), fee[0].amount_minor, fee[0].arrived_minor, P.tickable(fee[0]), P.pair(fee[0]).fee_minor], [['fee'], 250000, 247500, true, 2500], 'less arrived: a person may tick it, and the fee is said in figures');

const standing = { entry_id: 'e1', entry_no: 'MJ/1', posting_date: '2026-11-10', amount_minor: 90000, arrived_minor: 90000, from: 'A', to: 'B', out_seen: true, in_seen: false, state: 'other_side_not_seen' };
const join = rows(acc([], [line('b1', '2026-11-11', 90000, false)]), { moves: [standing] });
eq([states(join), P.pair(join[0])], [['join'], { from: 'A', to: 'B', in: { ref: 'b1', date: '2026-11-11', amount_minor: 90000 }, same_entry: 'e1' }], 'the other side of a standing move is tied to it');
eq(states(rows(acc([], []), { moves: [standing] })), ['one'], 'a standing move with one side seen and no line stays one side only');
const matched = Object.assign({}, standing, { in_seen: true, state: 'matched' });
eq(states(rows(acc([line('a1', '2026-11-10', 90000, true)], [line('b1', '2026-11-11', 90000, false)]), { moves: [matched] })), ['books'], 'the lines of a matched move are not offered again');

eq(rows(acc([line('a1', '2026-11-12', 7000, true)], [line('b1', '2026-11-12', 7000, false)]), { posted: ['a1', 'b1'] }), [], 'a posted line is never offered');
const waits = rows(acc([line('a1', '2026-11-13', 7000, true)], [line('b1', '2026-11-13', 7000, false)]), { waiting: (ref) => ref === 'a1' });
eq([states(waits), waits[0].to, P.tickable(waits[0])], [['waits'], 'B', false], 'held for the owner: shown so, not added a second time');

/* 150 ticked, 100 to a request: two requests, every pair answered; a part that fails keeps what the first recorded and says why */
const many = Array.from({ length: 150 }, (_, i) => i);
const sizes = [];
const answer = async (part) => { sizes.push(part.length); return { done: part.map((index) => ({ index })), held: [], refused: [] }; };
const failing = async (part) => { if (part[0] > 0) throw new Error('no connection'); return { done: part.map((index) => ({ index })), held: [], refused: [] }; };
(async () => {
  const all = await P.sendInParts(many, 100, answer);
  eq([sizes, all.done.length, all.refused.length], [[100, 50], 150, 0], 'rows 101 and up are sent too');
  const part = await P.sendInParts(many, 100, failing);
  eq([part.done.length, part.refused.map((one) => one.why)], [100, ['no connection']], 'a part that fails: the recorded stay counted');
  console.log('bank transfers pair: ' + checks + ' checks');
})().catch((failure) => { console.error(failure); process.exit(1); });
