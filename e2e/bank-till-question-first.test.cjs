'use strict';
// @type: unit
/**
 * bank-till-question-first.test.cjs - W-58 (decided by the owner, 3 Dec 2026), the web half, no browser. In the bank add flow the question "Were these card takings already in your till?" comes FIRST; only when the answer is No (they are sales)
 * does the cash-or-accrual question follow. Yes = the settlement clears the card ledger and no basis question is ever asked.
 * FINDING   the sheet showed the card-sales question and the "Is your GST on a cash or an accrual basis?" box together, so the owner was asked about the tax basis of money that might not be a sale at all.
 * OWNS      the proof that (1) a line still carrying the unanswered till question is marked `tillAsked` from the owner's ticks, (2) the basis box is not drawn while such a line is the only one that needs it, and is drawn once the till question is answered No,
 *           (3) a line held for the basis draws the till question itself (sit-grund proof 3 Dec: a wait note without the question left no way forward).
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
const prev = src('app/bank-preview.js'), ui = src('app/bank-preview-ui.js'), asks = src('app/bank-preview-ui-asks.js');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

assert.ok(/item\.tillAsked = !!\(item\.ask && item\.ask\.answers && item\.ask\.answers\.length === 2 && !preview\.ticks\[projected\.ref\]\)/.test(prev), 'the item says its till question is unanswered until the owner ticks "No"');
ok('tillAsked: the engine asked and the owner has not said No');
const gate = ui.split("data-testid=\"bd-gst-basis\"")[0].split('items.some(').pop();
assert.ok(/needs === 'gst_basis' && !item\.tillAsked/.test(gate), 'the basis box needs a line that waits for the basis AND has no till question open');
ok('the basis box is not drawn while the till question is open');
/* the rule itself, as the page evaluates it */
const showsBasis = (items) => items.some((item) => item.needs === 'gst_basis' && !item.tillAsked);
assert.strictEqual(showsBasis([{ needs: 'gst_basis', tillAsked: true }]), false, 'till question open: no basis question yet');
assert.strictEqual(showsBasis([{ needs: 'gst_basis', tillAsked: false }]), true, 'answered No: the basis question follows');
assert.strictEqual(showsBasis([{ needs: 'gst_basis', tillAsked: true }, { needs: 'gst_basis', tillAsked: false }]), true, 'another line that only needs the basis still asks it');
ok('the order: till question first, basis only after No');
assert.ok(/item\.needs === 'gst_basis' && item\.tillAsked\) return cardSalesAsk\(ctx, item\)/.test(asks), 'a line held for the basis DRAWS the till question (a wait note without it left the sheet with no way forward)');
ok('the held line draws the till question itself');
console.log(ran + ' passed');
