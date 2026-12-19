'use strict';
// @type: unit
/**
 * tests/crm-helper-rules.test.cjs - the rule of five CRM page helpers, each cut out of the page's own file (no second copy).
 * OWNS      (1) show-action: crmViewOnlyBtn paints a greyed, disabled button WITH the sentence, crmViewWhy gives the server's code its page sentence, crmEdit follows the server's may.write once it has spoken, crmMaySet keeps only a real answer;
 *           (2) crmErrWords never shows the server's message: a 503 is a state, any other failure a fixed sentence; (3) crmStageChip names the stage in the shop's word.
 * CALLED BY package.json `check` through tests/
 * CARD      docs/specs/helpers/crm.md (docs repo)
 * Red when: a refused action is hidden or enabled, a refusal code shows the server's text, a failure paints e.message, or a stage shows its raw key.
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const crm = app('cap-crm.js'), leads = app('cap-crm-leads.js');
const NL = '\n';
/* one function, from its line to the first lone closing brace */
const fn = (src, name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name + ' not found'); return src.slice(i, src.indexOf(NL + '}' + NL, i) + 2); };
const line = (src, start) => { const i = src.indexOf(start); assert(i >= 0, start + ' not found'); return src.slice(i, src.indexOf(NL, i)); };
const cx = vm.createContext({ tx: (s) => s, esc: (s) => String(s), SESSION: { role: 'staff', token: '' }, crmTokenClaims: () => ({}), bkIsOwner: () => false, CRM: { may: null } });
vm.runInContext([line(crm, 'var CRM_MAY_WORD'), fn(crm, 'crmOwner'), fn(crm, 'crmMaySet'), fn(crm, 'crmViewWhy'), fn(crm, 'crmHat'), fn(crm, 'crmRole'), fn(crm, 'crmEdit'), fn(crm, 'crmViewOnlyBtn'), fn(crm, 'crmErrWords'), line(leads, 'var CRM_STAGE'), fn(leads, 'crmStageChip')].join(NL), cx);
const run = (code) => vm.runInContext(code, cx);

/* (1) show-action (DECISIONS.md, 9 Oct 2026): greyed WITH the sentence, never hidden */
const btn = cx.crmViewOnlyBtn('crm-add', '+ Add party', 'Your login can only view');
assert(/<button[^>]* disabled aria-disabled="true"[^>]*data-testid="crm-add">\+ Add party<\/button>/.test(btn), 'the refused action is drawn, disabled: ' + btn);
assert(/data-testid="crm-add-why">Your login can only view<\/span>/.test(btn), 'and its sentence sits beside it');
assert(/title="Your login can only view"/.test(btn), 'the sentence is also the title');
assert.strictEqual(cx.crmViewWhy(), 'Your login can only view', 'no answer yet: the view-only sentence');
run("CRM.may = { write: { may: false, code: 'comment_only' } };");
assert.strictEqual(cx.crmViewWhy(), 'Your login can only comment', "the server's code picks the page sentence");
run("CRM.may = { write: { may: false, code: 'SOMETHING_NEW', message: 'raw server text' } };");
assert.strictEqual(cx.crmViewWhy(), 'Your login can only view', 'an unknown code falls back, the server message is never shown');
run('CRM.may = { write: { may: true } };');
assert.strictEqual(cx.crmEdit(), true, 'server says may.write = an editor');
run("CRM.may = { write: { may: false, code: 'read_only' } };");
assert.strictEqual(cx.crmEdit(), false, 'server says may.write false = a viewer, whatever the token guessed');
run("CRM.may = null; crmTokenClaims = () => ({ access_level: 'viewer' });");
assert.strictEqual(cx.crmEdit(), false, 'before the server speaks, a viewer token is a viewer');
run('crmTokenClaims = () => ({});');
assert.strictEqual(cx.crmEdit(), true, 'before the server speaks, no level = an editor (the server still refuses)');
run('bkIsOwner = () => true; CRM.may = { write: { may: false } };');
assert.strictEqual(cx.crmEdit(), true, 'the owner always edits');
run('bkIsOwner = () => false; CRM.may = { write: { may: true } };');
cx.crmMaySet(null); cx.crmMaySet({}); cx.crmMaySet('x');
assert.deepStrictEqual(JSON.parse(JSON.stringify(run('CRM.may'))), { write: { may: true } }, 'crmMaySet ignores an empty or odd answer');
cx.crmMaySet({ write: { may: false, code: 'read_only' } });
assert.strictEqual(run('CRM.may.write.may'), false, 'crmMaySet keeps a real answer');

/* (2) DEC-105: the server's message never reaches the user */
const down = cx.crmErrWords({ status: 503, message: 'relation crm_calls does not exist' }, 'calls');
assert.strictEqual(down.title, 'Calls and follow-ups start after an update.', 'a 503 is a state');
const other = cx.crmErrWords({ status: 500, message: 'SELECT secret FROM x' }, 'your parties');
assert(!/SELECT|secret/.test(JSON.stringify(other)) && /your parties/.test(other.title), 'any other failure is a fixed sentence naming what failed');

/* (3) the stage is shown in the shop's word */
assert(/data-stage="demo">Demo</.test(cx.crmStageChip({ stage: 'demo' })) && /New lead</.test(cx.crmStageChip({ stage: 'lead' })), 'a stage shows its label, not its key');
assert.strictEqual(cx.crmStageChip(null), '', 'no lead = no chip');
console.log('  ok  crm-helper-rules: show-action, error words, stage chip');
