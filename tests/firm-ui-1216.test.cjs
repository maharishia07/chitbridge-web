/* tests/firm-ui-1216.test.cjs — UNIT 04-network/ACC-176-AUDITOR-GRANT (the firm's screens, walk 16 Dec 2026 rows 9 · 11 · 12 · 14 · 16 · 19)
 * Pure: modules loaded with a fake window, no browser. Each rule fails when its fix is undone: MUTANTS undo each fix on a copy of the source and the rule must go red.
 * MIN walk (the browser side: e2e/walk-firm-connect.cjs, e2e/walk-books-grant.cjs)
 * MIN string-layer (every sentence goes through tx) */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sources = () => ({
  asks: read('public/app/books-grant-asks.js'), member: read('public/app/books-grant-member.js'), shell: read('public/app/shell.js'), manifest: read('public/app/manifest.json'),
  employees: read('public/app/cap-employees.js'), copy: read('public/app/cap-employees-copy.js'), modal: read('public/app/modal-host.js'), practice: read('public/app/books-practice.js'), mine: read('public/app/books-practice-mine.js')
});
const lift = (code, win) => new Function('window', code.replace(/\}\)\(typeof window[^\n]*$/, '})(window);'))(win);
const between = (code, from, to) => { const a = code.indexOf(from), b = code.indexOf(to, a); assert(a >= 0 && b > a, 'anchor missing: ' + from); return code.slice(a, b); };
const rule = (name, fn) => (src) => { try { fn(src); return null; } catch (e) { return name + ': ' + String(e && e.message || e).split('\n')[0]; } };
const shellOf = (src) => {
  const ctx = { window: {}, console, esc: (s) => String(s) };
  ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src.shell, ctx);
  return { ctx, shell: ctx.CBShell || ctx.window.CBShell };
};

const RULES = [
  /* row 12: the accepting end of a request reads the sentence for ITS end (i_am from the server): the firm waits to SEE books, the shop gives access */
  rule('row 12 Accept words follow i_am', (src) => {
    const win = { document: undefined };
    lift(src.asks, win);
    const ask = win.CBBooksGrantAsks, text = ask.answerText.netApprove;
    assert.strictEqual(ask.answerBody(text, { i_am: 'firm' }), 'You are connected. You cannot see their books until they give access.');
    assert.strictEqual(ask.answerBody(text, { i_am: 'shop' }), 'You are connected. Next you choose what they may see.');
    assert.strictEqual(ask.answerBody(ask.answerText.netDecline, { i_am: 'firm' }), ask.answerText.netDecline.body, 'a decline has one sentence for both ends');
    assert(/answerBody\(text, request\)/.test(src.mine), 'the firm Home strip reads the same helper');
  }),
  /* row 14: who posts sits above the consent words; the stale hint clears; the pick survives a re-read of the words */
  rule('row 14 Give access: who posts above the yes, hint clears', (src) => {
    const form = between(src.member, 'function giveForm', 'function openGive');
    assert(form.indexOf('id="bg_posting"') >= 0, 'the who-posts box is in the form');
    assert(form.indexOf('id="bg_posting"') < form.indexOf('id="bg_consent"'), 'bg_posting above the long consent words');
    assert(form.indexOf('id="bg_posting"') < form.indexOf('id="bg_yes"'), 'bg_posting above the yes tick');
    const nodes = { bg_out: { textContent: 'Say who posts, then tick yes.', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }, bg_go: { setAttribute() {} }, bg_yes: { checked: true }, bg_who: { value: 'f1' }, bg_preset: { value: 'adviser' } };
    const posted = { value: 'adviser_posts' };
    const code = between(src.member, '  function tickYes()', '  /** read the consent words') + between(src.member, '  function sayInSheet', '  /** send the grant');
    const fn = new Function('$', 'words', 'pickedPosting', code + 'return { tickYes: tickYes, sayInSheet: sayInSheet };')((id) => nodes[id], (s) => s, () => posted.value);
    fn.tickYes();
    assert.strictEqual(nodes.bg_out.textContent, '', 'both answered: the hint is gone');
    assert.strictEqual(nodes.bg_go.disabled, false, 'both answered: the button is on');
    nodes.bg_yes.checked = false; posted.value = null;
    fn.sayInSheet('Say who posts, then tick yes.');
    assert.strictEqual(nodes.bg_out.textContent, 'Say who posts, then tick yes.', 'a hint said now stays until the form changes');
    assert(/postingHtml\(choices, 'bg_post', pickedPosting\('bg_post'\)(?: \|\| \(panel\.asked && panel\.asked\.access\.posting\))?\)/.test(src.member), 'a re-read of the words keeps the pick (and only then what the accountant asked for)');
  }),
  /* row 16: People is ready for a practice seat; a code that was not delivered is said in the warning colour */
  rule('row 16 People not-ready tag and failure tone', (src) => {
    const { ctx, shell } = shellOf(src), entries = JSON.parse(src.manifest).entries;
    const people = entries.filter((e) => e.id === 'employees')[0], other = entries.filter((e) => e.ready === false && e.id !== 'employees' && !e.ready_firm)[0];
    assert.strictEqual(people.ready_firm, true, 'the manifest says People is ready for a firm');
    assert.strictEqual(shell.readyAt(people, {}), false, 'a shop owner still sees the tag');
    ctx.window.CBPractice = { isFirm: () => true };
    assert.strictEqual(shell.readyAt(people, {}), true, 'a practice seat sees no tag');
    assert.strictEqual(shell.readyAt(other, {}), false, 'another not-ready entry keeps its tag for a practice');
    const el = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
    const copy = {}; lift(src.copy, copy); const f = copy.CBEmployeesCopy;
    f.sayDelivery(el, 'The e-mail could not be sent. Reset the code to try again.', { delivery: 'failed' });
    assert.strictEqual(el.attrs['data-tone'], 'error'); assert(/could not be sent/.test(el.textContent));
    f.sayDelivery(el, 'The code went to a@example.com.', { delivery: 'sent' });
    assert.strictEqual(el.attrs['data-tone'], undefined, 'a delivered code is not an error');
    assert.strictEqual(f.codeTone({ delivery: 'none' }), 'error');
    assert(/data-testid="emp-added-code"' \+ \(Copy\.codeTone\(reply\)/.test(src.employees), 'the Added sheet uses the same tone');
  }),
  /* row 11 (first half): Add a client opens a ready door of the Network page, so it carries no Not-ready tag; row 9: an empty practice invites the first client */
  rule('row 11/9 Add a client door and empty practice', (src) => {
    const { shell } = shellOf(src), net = JSON.parse(src.manifest).entries.filter((e) => e.id === 'network')[0];
    assert.strictEqual(shell.readyAt(net, { search: '', hash: '#add' }), true, '#add is ready');
    assert.strictEqual(shell.readyAt(net, { search: '', hash: '#asks' }), true, '#asks is ready');
    assert.strictEqual(shell.readyAt(net, { search: '', hash: '' }), false, 'the page itself stays not ready');
    assert.strictEqual(shell.readyAt(net, { search: '?open=abc', hash: '' }), true, 'a client books stay ready');
    assert(/practice_empty \? 'Add your first client'/.test(src.practice), 'an empty practice says Add your first client');
  }),
  /* row 19: a footer button on a page whose own CSS does not style .mfoot (Home) is the app's one look */
  rule('row 19 modal footer buttons are styled', (src) => {
    assert(/#modalhost \.mfoot button\{[^}]*border:1px solid[^}]*border-radius:9px/.test(src.modal), 'the host CSS styles #modalhost .mfoot button');
    assert(/#modalhost \.mfoot button\.pri\{/.test(src.modal), 'and its primary');
  })
];
const MUTANTS = [
  ['row 12 undone', 'asks', "request && request.i_am === 'firm' && text.bodyFirm", 'false && text.bodyFirm'],
  ['row 14 posting back below', 'member', '<div id="bg_posting" class="bg-consent" role="group" hidden data-testid="bg-posting"></div>\' +\n', ''],
  ['row 14 hint kept', 'member', "$('bg_out').textContent = ''; /*", '/*'],
  ['row 16 shell tag back', 'shell', 'entry.ready_firm === true && ', 'false && '],
  ['row 16 green failure', 'copy', "reply.delivery === 'failed' || ", ''],
  ['row 11 hash ignored', 'shell', " + String(where.hash || '')).indexOf(piece)", " + '').indexOf(piece)"],
  ['row 9 words back', 'practice', "'Add your first client'", "'No clients yet'"],
  ['row 19 unstyled again', 'modal', '#modalhost .mfoot button{min-height', '#modalhost .mfootX button{min-height']
];
const failures = (src) => RULES.map((r) => r(src)).filter(Boolean);
const base = failures(sources());
console.log('  ' + (base.length ? 'FAIL' : 'ok  ') + ' the rules on the real sources: ' + (base.length ? base.join(' | ') : 'all pass'));
let bad = base.length;
for (const [name, file, from, to] of MUTANTS) {
  const src = sources();
  if (!src[file].includes(from)) { console.log('  FAIL mutant "' + name + '" does not apply (the text moved)'); bad++; continue; }
  src[file] = src[file].replace(from, () => to);
  const red = failures(src);
  console.log('  ' + (red.length ? 'ok  ' : 'FAIL') + ' mutant "' + name + '" is caught' + (red.length ? '' : ' — NOT caught'));
  if (!red.length) bad++;
}
process.exit(bad ? 1 : 0);
