'use strict';
// @type: unit
/**
 * settings-reg-1216.test.cjs - walk 16 Dec 2026 rows 26 (Settings) and 27 (Register / landing), the web half, no browser. Each check fails when its fix is undone.
 * OWNS      (26) a Settings save re-reads the header (CBShell.headerChanged -> cb:header) from the shop card, the autosave and Country setup; the cash-basis ground is asked once;
 *           (27) no "See it work · coming" door, no foot words signed out, the suggested country is picked, no "Printed on every bill" for a firm, a one-screen page has no side rail, no header "Sign in" mid-registration.
 * CALLED BY ci.yml (the unit checks)
 * CARD      20-settings-governance-and-plan
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
let ran = 0;
const ok = (c, m) => { assert(c, m); ran++; console.log('ok  ' + m); };

/* 26 · a rename or a tax number saved in Settings shows in the header now */
const shell = src('app/shell.js');
ok(/doc\.addEventListener\('cb:header', readHeader\)/.test(shell) && /headerChanged: function \(\) \{ doc\.dispatchEvent\(new root\.Event\('cb:header'\)\)/.test(shell), 'the shell re-reads the header on cb:header; CBShell.headerChanged says it');
const shop = src('app/cap-shop.js');
ok((shop.match(/CBShell\.headerChanged\(\)/g) || []).length === 2, 'the Your business autosave and its Save button both tell the header');
ok(/CBShell\.headerChanged\(\)/.test(src('app/cap-country.js')), 'Country setup (the tax number, GST registration) tells the header: the Trade-ready ticks follow');

/* 26 · the cash-basis ground is asked once: the question row, never a second picker in the warning box */
ok(!/cs-warn-pick/.test(src('app/cap-country-tax.js')) && !/cs-warn-pick/.test(src('app/cap-country.js')), 'no second ground picker (cs-warn-pick) anywhere');

/* 27 */
const home = src('app/home2.js');
ok(!/ix2-door-tour/.test(home) && !/The guided tour is coming/.test(home), 'no disabled "See it work · coming" door: a feature not ready is invisible');
ok(/\(out \? '' : cfg\.foundation\.map\(footWordHTML\)\.join\(''\)\)/.test(home), 'Labs · Standards · Setup are not drawn signed out');
const fn = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0, i = text.indexOf('{', at); for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(at, i + 1); };
const reg = src('app/register-form.js');
const hint = (verticals, constitution) => new Function('REG', 'tx', fn(reg, 'regShopHint') + '; return regShopHint();')({ verticals, constitution }, (s) => s);
ok(/Printed on every bill/.test(hint([{ key: 'a' }], 'a')), 'a shop is told its name prints on every bill');
ok(!/bill/.test(hint([{ key: 'f', declares_firm: true }], 'f')), 'a declared firm is not');
ok(/\$\{esc\(regShopHint\(\)\)\}/.test(reg), 'the form paints the hint through regShopHint');
const choices = src('app/register-country.js');
ok(/form\.country = regFirstCountry\(\);/.test(choices) && !/form\.country = '';\s*\n\s*form\.choicesErr/.test(choices), 'the suggested country (a real signal) is picked when the list arrives');
ok(/solo: isNew/.test(src('settings.html')) && /avatar: isNew \? \{ noDoor: true \}/.test(src('settings.html')), 'registration asks for no side rail and no header Sign in');
ok(/if \(sk\.solo\) side\.style\.display = 'none'/.test(src('app/page-frame.js')), 'the frame honours solo');
ok(/el\.innerHTML = o\.noDoor \? ''/.test(src('app/avatar.js')), 'the avatar honours noDoor');
console.log(ran + ' checks passed');
