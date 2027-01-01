'use strict';
/* W3-03 (walk 3 Dec 2026): registering with an e-mail that already has a verified sign-in must never land the person in the OLD shop silently.
   The api (verify answer) says already_registered: true, only after the right code and only for the register panel; this form then shows ONE sentence naming the shop and
   one Continue button before the host's next step. Runs regExistingWords from public/app/register-form.js in a vm, and pins the wiring in the source.
   Run: node tests/w3-03-register-existing.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const src = fs.readFileSync(__dirname + '/../public/app/register-form.js', 'utf8');
const fn = /function regExistingWords\(reply\) \{[\s\S]*?\n\}\n/.exec(src);
ok(!!fn, 'regExistingWords exists in the register form');
const sb = { txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]) };
vm.createContext(sb); vm.runInContext(fn[0], sb);
const words = sb.regExistingWords;
const said = words({ already_registered: true, entity: { display_name: 'W3 Walk Cafe' } });
ok(/already has a sign-in \(W3 Walk Cafe\)/.test(said) && /No new business was made/.test(said), 'an existing shop is named, and the sentence says no new business was made');
ok(/already has a sign-in\./.test(words({ already_registered: true })),'no shop name in the answer: the sentence still says it, without a name');
ok(words({ entity: { display_name: 'X' } }) === '' && words({ already_registered: false }) === '' && words(null) === '' && words({ already_registered: 'yes' }) === '', 'a new shop (no flag, false, null, a non-true word) shows nothing: the form goes straight on as before');
ok(/step: 'existing'/.test(src) && src.includes('if (regHoldOnExisting(state, reply)) return renderRegister();') && src.includes('regExistingWords(reply)'), 'regAfterProof (was doRegister; the code is checked before the sentence) stops on the sentence before the host onDone when the answer says so');
ok(src.includes("if (regState.step === 'second' || regState.step === 'existing') return regLaterStep(regState)") && src.includes("function regLaterStep(state) { return state.step === 'second' ? regSecondGo(state) : regContinue(state); }") && src.includes('return REG_AT.onDone ? REG_AT.onDone(state.reply, state.name) : undefined;'), 'the Continue press hands the same answer to the host (the session was already made by the verify)');
ok(/meetsExisting \? `<div data-testid="reg-existing" role="status"/.test(src) && /esc\(regState\.existingWords\)/.test(src), 'the sentence is painted escaped (the shop name is a person\'s typing)');
ok(((src + fs.readFileSync(__dirname + '/../public/app/register-steps.js', 'utf8')).match(/data-cbsid="SCR053-B02"/g) || []).length === 1, /* the code and setup steps' button sits in register-steps.js (1 Jan 2027) */'the one button keeps the one register code (no code twice)');
console.log(n + ' passed');
