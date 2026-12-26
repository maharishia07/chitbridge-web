'use strict';
// FW5-02 (Fable walk r5, 23 Dec 2026): a remembered or guessed GST purchase was posted as "you hold the tax invoice" and nobody was asked.
// Both directions, worked by hand: the word taken from a rule posts tax_invoice 'not_asked' (no held mark on the api, the credit waits, GST Act 1999 s.29-10(3));
// the owner's own explicit answer on THIS line still posts 'held'. A rule is never rewritten and a first answer still asks. A no-tax line sends no word.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const load = (rel, box) => {
  const full = path.join(ROOT, 'public', 'app', rel);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
};

const lineBox = { console };
lineBox.window = lineBox;
lineBox.globalThis = lineBox;
lineBox.CBBankWords = { say: (key) => 'W:' + key };
lineBox.CBMoney = { addMinor: (a, b) => a + b, diffMinor: (a, b) => a - b, compareMinor: () => 0, sumMinor: () => 0 };
lineBox.CBUiMoney = { groupedText: (minor) => 'G' + minor };
lineBox.CBShopTime = { day: (ym) => ym };
vm.createContext(lineBox);
load('bank-preview-line.js', lineBox);
const Line = lineBox.CBBankPreviewLine;

const postBox = { console };
postBox.window = postBox;
postBox.globalThis = postBox;
vm.createContext(postBox);
load('party-id.js', postBox); /* accounts.html loads it before cap-bank-post.js */
load('cap-bank-post.js', postBox);
const Post = postBox.CBBankPost;

// 88.00 incl. GST: over the AU pack's "more than A$82.50", net 80.00, tax 8.00 (hand: 8800 / 11 = 800)
const rule = { id: 'out:books:power', tax_invoice: 'held' };
const waiting = { needs: 'tax_invoice', learned_id: 'out:books:power' };
const withWord = (word) => ({ event: { type: 'expense', class: 'power', date: '2026-12-08', amount: 80 }, ref: 'bank:x', tax: { tax_minor: 800, credit: true, direction: 'input', kind: 'gst', invoice: { required: true }, invoice_answer: word } });
const recon = { suggest: (_line, opts) => ({ needs: null, tax: withWord(opts.tax_invoice).tax, event: withWord('held').event }) };
const opts = { learned: [rule] };

// the word came from the rule: the proposal says so
const remembered = Line.withRuleInvoice(waiting, recon, {}, opts, undefined);
assert.strictEqual(remembered.tax.invoice_answer, 'not_asked', 'the rule built the credit line, and the proposal says nobody was asked on this purchase');
assert.strictEqual(remembered.tax.tax_minor, 800, 'the engine\'s own tax figure is carried');
// the owner answered on THIS line: untouched, no source
assert.strictEqual(Line.withRuleInvoice(waiting, recon, {}, opts, 'held'), waiting, 'an explicit answer on the line never goes through the rule');
// a rule with no word, and a line that waits for nothing, are unchanged
assert.strictEqual(Line.withRuleInvoice(waiting, recon, {}, { learned: [{ id: 'out:books:power' }] }, undefined), waiting);
assert.strictEqual(Line.withRuleInvoice({ needs: null }, recon, {}, opts, undefined).needs, null);

// the post: remembered -> not_asked; explicit -> held; none / no word send none
assert.strictEqual(Post.bodyOf(remembered, null, null).tax_invoice, 'not_asked', 'remembered posts not_asked');
assert.strictEqual(Post.bodyOf(remembered, null, null).input_tax_minor, 800, 'the credit line is still sent, the engine\'s own figure');
assert.strictEqual(Post.bodyOf(withWord('held'), null, null).tax_invoice, 'held', 'the owner\'s explicit yes posts held');
assert.strictEqual(Post.bodyOf(withWord('none'), null, null).tax_invoice, undefined, 'no invoice sends no word (and the api sends no tax)');

// the words the line shows
const partsSource = fs.readFileSync(path.join(ROOT, 'public', 'app', 'bank-preview-ui-parts.js'), 'utf8');
assert.ok(/not_asked: ', tax invoice not asked/.test(partsSource) && /held: ', you hold it'/.test(partsSource), 'the line says not asked, never "you hold it", for a remembered word');
console.log('fw5-02 web: ok');
