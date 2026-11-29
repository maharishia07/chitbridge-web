/**
 * tests/nopr9-bas-labels-keep-period.test.cjs — R5#8 (recheck R6, 29 Nov): choosing Labels (Simpler / Full BAS) put the period box back on the default quarter (Q1 chosen -> Q2).
 * One rule: peReturnPick drops the chosen period ONLY for a pick that changes which periods exist (frequency, stagger); Labels and Emirate keep it. Run peReturnPick with stubs and read PE_RET.q.period.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-period.js'), 'utf8');
const lift = (name, kind) => { const at = text.indexOf(kind + ' ' + name); assert.ok(at >= 0, name); const open = text.indexOf('{', at); let depth = 0, i = open; for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(at, i + 1); };
const ctx = { PE_RET: { r: null, q: {} }, peSetupKeep: async () => null, peRetRemember() {}, peEl: () => null, peOwner: () => true };
vm.createContext(ctx);
vm.runInContext(text.slice(text.indexOf('const PE_RET_PERIOD_RESETS'), text.indexOf('\n', text.indexOf('const PE_RET_PERIOD_RESETS'))) + '\n' + lift('peReturnPick', 'async function'), ctx);
(async () => {
  for (const [pick, value, keeps] of [['simpler', '0', true], ['emirate', 'dubai', true], ['frequency', 'monthly', false], ['stagger', '2', false]]) {
    ctx.PE_RET.q = { period: '2026-Q1' };
    await vm.runInContext('peReturnPick', ctx)(pick, value);
    assert.strictEqual(ctx.PE_RET.q.period, keeps ? '2026-Q1' : undefined, pick + ' ' + (keeps ? 'keeps' : 'drops') + ' the chosen period');
    assert.strictEqual(ctx.PE_RET.q[pick], value);
  }
  console.log('nopr9-bas-labels-keep-period: ok');
})();
