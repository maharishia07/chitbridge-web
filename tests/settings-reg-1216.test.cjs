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
const shop = src('app/cap-shop.js') + src('app/cap-shop-autosave.js');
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
ok(/form\.country = regKeptOrFirst\(form\.country\);/.test(choices) && /kept && regPackOf\(kept\) \? kept : regFirstCountry\(\)/.test(choices) /* a pick kept over a reload stays, else the signal */ &&!/form\.country = '';\s*\n\s*form\.choicesErr/.test(choices), 'the suggested country (a real signal) is picked when the list arrives');
ok(/regSolo\(host\)/.test(reg) && /#side,\[data-testid="signin-door"\]\{display:none !important\}/.test(choices), 'registration in the small app\'s pane draws no side rail and no header Sign in');
/* Athi 16 Dec: "Not ready yet" entries are hidden from owners (and visitors); a firm or admin seat keeps them */
const man = { entries: [{ id: 'a' }, { id: 'b', ready: false }, { id: 'c', ready: false, ready_for: ['view=x'] }, { id: 'd', ready: true }] };
const forSeat = (person) => new Function('Object', fn(shell, 'manifestFor') + '; return manifestFor;')(Object)(man, person).entries.map((e) => e.id).join('');
ok(forSeat({ owner: true }) === 'acd' && forSeat(null) === 'acd', 'an owner or a visitor sees no not-ready entry (a host page with a ready sub-view stays)');
ok(forSeat({ owner: false }) === 'abcd', 'a firm or admin seat keeps them');
ok(/S\.manifest = manifestFor\(/.test(shell), 'the shell reads the manifest only through manifestFor');
/* Athi 16 Dec ABN-HOME: the tax number has ONE home, Country setup (api: the answer's tax_id_registers; PATCH profile refuses a differing gstn) */
const taxSrc = src('app/cap-country-tax.js');
const body = (kept, edit) => new Function('CSU', fn(taxSrc, 'csuKeepsNumber') + fn(taxSrc, 'csuTaxBody') + '; return csuTaxBody;')({ p: { tax_id_registers: kept } })(edit);
const au = { registered: false, number: '10000000008', scheme: 'regular' };
ok(body(false, au).number === '10000000008' && body(false, Object.assign({}, au, { registered: null })).registered === null, 'a business-number pack (tax_id_registers false) sends the number whether or not registered, and never forces the answer');
ok(body(true, au).number === null && body(true, Object.assign({}, au, { registered: true })).number === '10000000008', 'a registration-number pack keeps the old rule: number only when registered');
ok(/if \(!e\.registered && !csuKeepsNumber\(\)\) return '';/.test(fn(taxSrc, 'csuTaxNumberInput')), 'the box shows for a business-number pack whether or not registered');
const shopSrc = src('app/cap-shop.js');
ok(!/id="pf_gstn"/.test(shopSrc) && !/\['pf_gstn'/.test(shopSrc), 'Your business has no tax-number input and SHOP_FIELDS never sends gstn (pf_gstn is gone)');
const taxHome = (word, number) => new Function('esc', 'tx', fn(shopSrc, 'taxHomeHTML') + '; return taxHomeHTML;')((x) => String(x), (x) => x)(word, number, 'pf-tax-id', 'ACC002-I04');
ok(/<b>10000000008<\/b>/.test(taxHome('ABN', '10000000008')) && /Change in Country setup/.test(taxHome('ABN', '')) && /href="\/settings\.html#\/country"/.test(taxHome('ABN', '')), 'the number is shown read-only with the way to Country setup');
ok(/type === 'identity' && row\.tag === 'gstin' \? taxHomeHTML\(/.test(shopSrc), 'the identity vault tax row is the same read-only text');
/* Athi 16 Dec: no PATCH /entities/profile caller sends a gstn key (api refuses a differing one: 422 TAX_NUMBER_AT_COUNTRY_SETUP) */
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? (['engine', 'till', 'node_modules'].includes(d.name) ? [] : walk(path.join(dir, d.name))) : /\.(js|html)$/.test(d.name) && !/^strings-/.test(d.name) ? [path.join(dir, d.name)] : []);
const sources = walk(path.join(__dirname, '..', 'public')).map((file) => [file, fs.readFileSync(file, 'utf8')]);
const sends = sources.filter(([, text]) => /api\('saveProfile', \{ body: [^\n]*gstn/.test(text) || /\['pf_\w+', 'gstn'\]/.test(text));
ok(sends.length === 0, 'no api(saveProfile) call and no field list carries a gstn key' + sends.map(([file]) => ' ' + file).join(''));
const adminSrc = src('app/cap-admin.js');
ok(/Object\.assign\(_b, profFieldsBody\(PROF_FIELDS\[item\]\)\)/.test(adminSrc) && !/gstn/.test(fn(adminSrc, 'saveProfile')), 'the workshop saveProfile builds its body only from PROF_FIELDS (no gstn)');
console.log(ran + ' checks passed');
