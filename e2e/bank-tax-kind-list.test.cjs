'use strict';
// @type: unit
/**
 * bank-tax-kind-list.test.cjs - W-67 (walk on sit-x3, 5 Dec 2026): an India shop's Bank sheet offered only Nil-rated / Exempt / Non-GST for an ordinary purchase (no taxable kind), and "Use this account" with no kind looked dropped. No browser.
 * FINDING   the sheet's list fell back to the pack's own zero kinds when its engine copy had no taxKinds (a stale pin), and the refusal of an answer with no kind was said at the top of the sheet, behind the Add popup.
 * OWNS      the proof that (1) the tax kinds on the sheet and on the demo page come ONLY from the engine's one reader (CBBankEntry.taxKinds), with no fallback list of the pack's own, (2) the web copy of bank-entry carries that reader AND the rated engine it needs (a rated pack adds its dated rates: IN gst_18), (3) a refusal of the account / tax-kind answer is said ON THE LINE.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const chartOf = (file) => { const s = src(file), at = s.indexOf('function chartOf'); return s.slice(at, at + 900); }; /* the function and what follows it, enough to hold its body */

for (const file of ['app/bank-preview-ui-parts.js', 'app/bank-demo.js']) {
  const body = chartOf(file);
  assert.ok(/entry\.taxKinds\(pack, (day|dayText)\)/.test(body), file + ': the kinds come from CBBankEntry.taxKinds');
  assert.ok(!/Object\.keys\(kinds\)|supplyKinds/.test(body), file + ': no fallback list of the pack\'s own kinds');
}
ok('the sheet and the demo page list tax kinds from the engine\'s one reader only; no fallback of the pack\'s zero kinds');

const bundle = src('engine/bank-entry.js');
assert.ok(/CBBankEntryRated/.test(bundle) && /root\.window\.CBBankEntryRated\s*=/.test(bundle), 'the web copy of bank-entry carries the rated engine (a rated pack, India, lists its dated rates)');
assert.ok(/taxKinds:\s*taxKinds/.test(bundle), 'the web copy of bank-entry exports taxKinds');
ok('the web bank-entry carries taxKinds and the rated engine behind it (a stale pin would list India\'s zero kinds only)');

const ui = src('app/bank-preview-ui.js');
/* the slice ends at answerActions' own `return {` line: a bare 'return {' would stop inside useTax, whose refusals are `return { ok: false ...` */
const use = ui.slice(ui.indexOf('function useAccount'), ui.indexOf('    return {\n', ui.indexOf('function useTax')));
assert.ok(/function onLine\(said\)/.test(ui) && /return onLine\(said\)/.test(use), 'Use this account says its refusal on the line');
const useTax = use.slice(use.indexOf('function useTax'));
assert.ok(/if \(!kind\) return \{ ok: false, line: true, why: kindFirst\(taxWordOf\) \};/.test(useTax) && /return onLine\(cfg\.controller\(\)\.resolveLine\(key, \{ account: item\.event\.class, tax_kind: kind \}\)\)/.test(useTax), 'Use this (the tax kind alone) says its refusals on the line');
/* FIN-228: the sentence is held once, for both steps that ask for the kind */
assert.ok(/function kindFirst\(taxWordOf\) \{ return 'Choose what kind of ' \+ taxWordOf\(\) \+ ' this is first\.'; \}/.test(ui), 'the missing-kind sentence: "Choose what kind of <tax> this is first."');
ok('a refused account / tax-kind answer is said on the line (not at the top of the sheet behind the Add popup)');
console.log(ran + ' passed');
