'use strict';
// @type: unit
/**
 * bank-ready-whole.test.cjs - W-12 (walk 5 Dec 2026), no browser. The Bank page's header said "Ready to add 2" while its Add button said "No line is ready to add yet": the button read the count of the ONE line a per-line dialog answers alone (preview.only).
 * OWNS      the proof that (1) readyItems(preview, true) counts every ready line whatever `only` is set, (2) the default (the dialog's own count) still follows `only`, (3) the page's counts (bankLineCounts) read the whole-statement count, (4) closing the sheet lets `only` go.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const reach = require('../public/app/bank-preview-reach.js');
const readyItems = reach.readyItems || (global.CBBankPreviewReach && global.CBBankPreviewReach.readyItems);
assert.ok(readyItems, 'readyItems is exported');
const preview = { only: 'k3', results: { k2: { ok: true } }, items: [
  { key: 'k1', ready: true }, { key: 'k2', ready: true }, { key: 'k3', ready: false }, { key: 'k4', ready: true }
] };
assert.deepStrictEqual(readyItems(preview).map((i) => i.key), [], 'the dialog count follows its one line (k3 is not ready: nothing)');
assert.deepStrictEqual(readyItems(preview, true).map((i) => i.key), ['k1', 'k4'], 'the page count is every ready line not yet added, whatever `only` is');
preview.only = '';
assert.deepStrictEqual(readyItems(preview).map((i) => i.key), ['k1', 'k4'], 'no line alone: both counts agree');
const sheet = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8');
assert.ok(/function bankLineCounts\(month\)[\s\S]*?readyCount\(true\)/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-rows.js'), 'utf8')), 'bankLineCounts (the sentence and the Add button) asks for the whole-statement count');
assert.ok(/function bkshClose\(\)[\s\S]*?ctl\.only\(''\)/.test(sheet), 'closing the sheet lets the one-line scope go');
const add = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-statements-add.js'), 'utf8');
assert.ok(/async function bankAddChoose\(file\)/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-add-page.js'), 'utf8')) && /bkstKeep\(/.test(add), 'W-07: the Add page (bank-add-page.js) takes the file the person chose and keeps it through bkstKeep');
console.log('ok bank-ready-whole: 7 checks');
