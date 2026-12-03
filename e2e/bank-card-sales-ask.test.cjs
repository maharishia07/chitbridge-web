'use strict';
// @type: unit
/**
 * bank-card-sales-ask.test.cjs - W-56 (walk 3 Dec 2026), the web half, no browser. A card / EFTPOS settlement the books hold nothing to clear is proposed as SALES by the engine and ASKS first.
 * FINDING   Dr bank / Cr card clearing with no takings on the books left the sales out of income and BAS (G1/1A 0). The engine now asks "Are these sales already in your till or invoices?" (engines v1.117.0).
 * OWNS      the proof that the page (1) hands the engine the books' open card takings (the live getter, not a value frozen at mount), (2) paints the engine's question with BOTH answers (No = the tick that posts the sales; Yes = the existing card_settlement answer),
 *           (3) reduces the open takings across the lines of one statement (two settlements of 550 against 550 open: the second has nothing to clear), (4) carries `ask` from the engine's line to the item.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
const sheet = src('app/cap-bank-sheet.js'), prev = src('app/bank-preview.js'), asks = src('app/bank-preview-ui-asks.js'), line = src('app/bank-preview-line.js'), L = require('../public/app/bank-preview-line.js');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

assert.ok(/'card_sales',\s*\{\s*enumerable: true,\s*get: bkshCardSales\s*\}/.test(sheet) && !/card_sales: bkshCardSales\(\)/.test(sheet), 'card_sales is a live getter: a value read at mount is empty before the rail answers, and every settlement would be asked');
ok("the engine is handed the books' open card takings, read when each line is worked");
assert.ok(/ask: projected\.ask \|\| null/.test(line), "the line carries the engine's ask");
ok("the engine's ask reaches the item");
const asked = asks.split('function cardSalesAsk')[1].split('function')[0];
assert.ok(/data-act="tick"/.test(asked) && /data-act="kind"/.test(asked) && /data-kind="' \+ escapeHtml\(yes\.kind\)/.test(asked) && /if \(item\.ask && item\.ask\.answers && item\.ask\.answers\.length === 2\) return cardSalesAsk\(ctx, item\)/.test(asks), 'the question has No (the tick) and Yes (the card_settlement answer)');
assert.ok(/data-cbsid="BKS017-B09"[^>]*data-testid="bd-card-sales-no"/.test(asks) && /data-cbsid="BKS017-B19"[^>]*data-testid="bd-card-sales-yes"/.test(asks), 'the two buttons carry the codes of the controls they are (the tick, the kind choice), no new register row');
ok('the question is painted with both answers, each coded');
assert.ok(prev.includes('preview.cardUsed = 0') && prev.includes('Line.cardSalesLeft(suggestOpts.card_sales, preview.cardUsed)') && prev.includes('Line.cardUsed(preview, Line.lockHold(') && line.includes("proposal.what.kind === 'card_settlement'"), 'the running open takings across the lines of one statement');
ok('two settlements against one open takings: the second sees what is left');
/* the arithmetic of the reduction, from the source's own function */
const left = L.cardSalesLeft;
const preview = {};
L.cardUsed(preview, { event: { type: 'contra', from: 'card', to: 'bank' }, amount_minor: 55000, what: { kind: 'card_settlement' } });
assert.strictEqual(preview.cardUsed, 55000, 'a settlement against the card ledger uses its amount');
L.cardUsed(preview, { event: { type: 'walkin_day' }, amount_minor: 55000 });
assert.strictEqual(preview.cardUsed, 55000, 'a sales proposal uses none of the open takings');
assert.deepStrictEqual(left([{ code: '1520', open_minor: 55000 }], 55000), [{ code: '1520', open_minor: 0 }], 'a first settlement of 550.00 used all 550.00 open: nothing is left for the second');
assert.deepStrictEqual(left([{ code: '1520', open_minor: 55000 }], 0), [{ code: '1520', open_minor: 55000 }], "nothing used yet: the books' figure as it is");
assert.strictEqual(left(undefined, 100), undefined, 'a caller that sends no card_sales stays as before (the engine proposes the clearing)');
assert.deepStrictEqual(left([{ code: '1520', open_minor: 30000 }], 55000), [{ code: '1520', open_minor: 0 }], 'never below nothing');
ok('the reduction: 550.00 open, 550.00 used leaves 0; none used leaves 550.00; no card_sales stays absent');
console.log(ran + ' passed');
