'use strict';
// @type: unit
/**
 * setupfacts-one-fact.test.cjs - walk 5 Dec 2026 W-03 · W-04 · W-11, the web half, no browser. One business fact, one home, every reader through it.
 * FINDING   W-03 Country setup closed the tax row after "Registered" with no number box; W-04 Your identity ignored the number Your business saved;
 *           W-11 the bank sheet asked the GST basis again although Country setup holds it (asked.basis), and a line said "asked above" with nothing above.
 * OWNS      (1) a registered shop with no number keeps the tax row open, both directions; (2) the bank sheet passes gst_basis ONLY for 'cash' or 'accrual' from the one countrySetup read, unset stays asked, an in-sheet answer wins;
 *           (3) a one-line sheet draws the basis question itself; (4) empty identity rows take the column.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
const fn = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' exists'); let depth = 0, i = text.indexOf('{', at); const start = at; for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(start, i + 1); };
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const country = src('app/cap-country.js');
const answered = new Function('CSU', fn(country, 'csuAnswered') + '; return csuAnswered;');
const csu = (edit, extra) => Object.assign({ edit, answered: {}, p: { done: true }, open: {} }, extra);
assert.strictEqual(answered(csu({ registered: true, number: '' }))('tax'), false, 'registered, no number: still being answered');
assert.strictEqual(answered(csu({ registered: true, number: '12345679016' }))('tax'), true, 'registered with a number: answered, row closes');
assert.strictEqual(answered(csu({ registered: false, number: '' }))('tax'), true, 'not registered needs no number');
ok('W-03: the tax row stays open while registered with no number (both directions)');

const sheet = src('app/cap-bank-sheet.js');
const optOf = (said) => new Function('BKSH', fn(sheet, 'bkshGstBasisOpt') + '; return bkshGstBasisOpt;')({ gstBasis: said })();
assert.deepStrictEqual(optOf('cash'), { gst_basis: 'cash' });
assert.deepStrictEqual(optOf('accrual'), { gst_basis: 'accrual' });
assert.deepStrictEqual(optOf(undefined), {}, 'unset stays unset: asked, never defaulted');
assert.deepStrictEqual(optOf('monthly'), {}, 'anything but cash or accrual is not a basis');
assert.deepStrictEqual(optOf(null), {});
ok('W-11: the stored basis reaches the engine only when set');
assert.ok(/BKSH\.gstBasis = \(answer\.asked \|\| \{\}\)\.basis/.test(fn(sheet, 'bkshRegistered')), 'read from the SAME countrySetup answer, no second fetch');
assert.ok(/\.\.\.bkshInputCredit\(\), \.\.\.bkshGstBasisOpt\(\)/.test(sheet), 'suggestOpts carries it');
assert.ok(!/api\('countrySetup',\s*\{[^}]*body/.test(sheet), 'the sheet never writes the basis back');
const prev = src('app/bank-preview.js');
assert.ok(/Object\.assign\(\{\}, opts\.suggestOpts, preview\.answers,/.test(prev), 'an answer given in the sheet is merged AFTER the stored one and wins');
ok('W-11: an in-sheet answer wins; the sheet only reads');

const asks = src('app/bank-preview-ui-asks.js');
assert.ok(/if \(\(ctx\.cfg\.only && ctx\.cfg\.only\(\)\) \|\| !ctx\.basisAbove\) return ctx\.basisQuestion\(\)/.test(asks) && /needs === 'gst_basis'\) return basisWait\(ctx\)/.test(asks), 'a one-line sheet asks the basis on the line itself (and so does a view that drew no box above, since #1143: never "asked above" with nothing above)');
assert.ok(/Waiting for your ' \+ ctx\.taxWordOf\(\) \+ ' basis, asked above/.test(asks), 'the list keeps the pointer: its box IS above');
ok('W-11: the line asks where it says');

const shopJs = src('app/cap-shop.js');
assert.ok(/if \(held\) return fillEmptyIdentityRows\(held, shop\)/.test(shopJs) && /gstin: shop\.gstn, address: shop\.address/.test(shopJs), 'Your identity takes the column when its rows are empty');
ok('W-04: Your identity shows the number Your business saved');

/* W-02: "Suggested: <country>" comes only from a real signal (the installation's country, else the browser's zone or language when the server serves it) and is hidden when there is none */
const reg = src('app/register-form.js'), regCountry = src('app/register-country.js');
const firstCountry = (spin, inst, browser) => new Function('REG', 'regInstCountry', 'regBrowserCountry', 'regPackOf', fn(reg, 'regFirstCountry') + '; return regFirstCountry();')({ spin }, () => inst, () => browser, (code) => ((spin && spin.countries) || []).filter((row) => row.code === code)[0] || null);
assert.strictEqual(firstCountry({ countries: [{ code: 'AU' }] }, '', ''), '', 'no signal: no suggestion');
assert.strictEqual(firstCountry({ countries: [{ code: 'AU' }] }, '', 'IN'), '', 'a browser country the server does not serve is not suggested');
assert.strictEqual(firstCountry({ countries: [{ code: 'AU' }, { code: 'IN' }] }, '', 'IN'), 'IN', 'a real browser signal the server serves is suggested');
assert.strictEqual(firstCountry({ countries: [{ code: 'AU' }, { code: 'IN' }] }, 'AU', 'IN'), 'AU', 'the installation states its country first');
assert.ok(/suggested && !form\.country/.test(regCountry) && /regSuggestedWords\(suggested\)/.test(regCountry), 'shown only before a pick and only with a suggestion');
assert.ok(/regCountrySource\(code, regInstCountry\(\), name\)/.test(regCountry), 'the suggestion names its signal');
const gov = src('engine/govcontext.js');
assert.ok(/return \{ value: '', from: '' \};/.test(gov) && !/value: 'IN'/.test(gov), 'the browser read never invents a country (no default India)');
ok('W-02: the suggestion has a real signal, names it, and is hidden when there is none');

/* W-01: the time zone is pre-filled whenever it can be known: the device zone rides to the server, the server's offer (the zone it will store) preselects the city pick; only then "Pick your city" */
assert.ok(/query: \{ tz: deviceZone \}/.test(regCountry), 'the device zone is sent so each country row carries the zone the server will store');
assert.ok(/return \{ value: \(pack\.offer \|\| \{\}\)\.timezone \|\| ''/.test(fn(reg, 'regOfferedZone')) && /regZoneRow\(pack, regOfferedZone\(pack\)\)/.test(reg), 'the row takes the server offer (regOfferedZone, the one read of pack.offer.timezone)');
assert.ok(/regZoneSelect\(zoneList, zone\.value\)/.test(reg) && /value: REG\.zone \|\| offered \|\| ''/.test(reg), 'the offered zone shows picked in the city select');
ok('W-01: the offered zone preselects the city; "Pick your city" only when nothing is known');

/* A2 (the designer's pick, mock 03): the questions first, the facts folded to one line, the tax number inside "Registered" with the pack's own label, one Save */
const rows = fn(country, 'csuRowsHTML');
assert.ok(rows.indexOf('csuTaxRow(') < rows.indexOf('csuFactsFold(') && rows.indexOf('csuAskRows(') < rows.indexOf('csuFactsFold('), 'the tax questions come before the folded facts');
const fold = fn(country, 'csuFactsFold');
assert.ok(/csuCountryMoneyRows\(/.test(fold) && /csuYearRow\(/.test(fold) && /csuTimezoneRow\(/.test(fold) && /<details/.test(fold) && /cs-facts-line/.test(fold), 'the four facts sit behind one summary line, rows kept for their testids');
assert.ok(/!e\.country \|\| !e\.currency \|\| !e\.fy/.test(fold), 'the fold is open while a fact is still unknown');
const taxSrc = src('app/cap-country-tax.js');
assert.ok(/for="cs-tax-number"[^]*taxIdWord\(e\.country\)/.test(fn(taxSrc, 'csuTaxNumberInput')), "the number box carries the pack's own word as its label");
/* drawn, not just read: the body builder run with its helpers stood in draws exactly one Save when the step is open, and the Open button instead of it when the step is later */
const drawBody = (later) => new Function('CSU', 'esc', 'tx', 'csuConstituted', 'csuFirstSetup', 'csuAssumedHTML', 'csuRowsHTML', 'csuWarningsHTML', fn(country, 'csuBodyHTML') + '; return csuBodyHTML;')({ later, host: null, taxErr: false, saved: false }, (x) => String(x), (x) => x, () => false, () => true, () => '', () => '', () => '')({ registered: true }, {});
const savesIn = (html) => (html.match(/\sid="cs-save"/g) || []).length;
assert.ok(savesIn(drawBody(false)) === 1 && /\sid="cs-save"/.test(drawBody(false)) && !/id="cs-open"/.test(drawBody(false)), 'an open step draws one Save and no Open button');
assert.ok(savesIn(drawBody(true)) === 0 && /\sid="cs-open"/.test(drawBody(true)), 'a later visit draws the Open button and no Save');
/* the id attribute only: the bare pattern id="cs-save" also matched inside data-testid="cs-save" and counted one button twice */
assert.strictEqual((country.match(/\sid="cs-save"/g) || []).length, 1, 'one Save');
assert.ok(/CSU\.later\s*\?\s*'<button[^']*id="cs-open"[^]*?:\s*'<button[^']*\sid="cs-save"/.test(country), 'the one Save sits in the other branch of the Open-the-app / Save choice, so a page draws one of the two, never both');
const line = new Function('csuZoneNames', 'csuMonthNames', 'csuCountryName', 'tx', 'txf', fn(country, 'csuFactsLine') + '; return csuFactsLine;')(() => ({ 'Australia/Sydney': 'Sydney' }), () => ['January', 'February', 'March', 'April', 'May', 'June', 'July'], (code) => ({ AU: 'Australia' })[code], (x) => x, (x, v) => x.replace('{m}', v.m));
assert.strictEqual(line({ country: 'AU', currency: 'AUD', fy: 7, timezone: 'Australia/Sydney' }), 'Australia · AUD · year from July · Sydney');
assert.strictEqual(line({ country: '', currency: '', fy: 0, timezone: '' }), '', 'nothing known: nothing invented');
ok('A2: tax first, facts folded to one line, the number inside Registered with the pack label, one Save');
/* W-60: Register "Check these" shows 4 facts; formats, language and a known zone fold behind "More details"; no device row; not-ready setups behind "Other setups"; one ⓘ */
const split = new Function(fn(reg, 'regSplitRows') + '; return regSplitRows;')();
const keys = (list) => list.map((row) => row.key).join(',');
const cut = split([{ key: 'country' }, { key: 'currency' }, { key: 'year' }, { key: 'tax' }, { key: 'moneylooks' }, { key: 'dates' }, { key: 'language' }, { key: 'timezone', value: 'Auckland' }]);
assert.strictEqual(keys(cut.main), 'country,currency,year,tax', 'four facts on the panel');
assert.strictEqual(keys(cut.more), 'moneylooks,dates,language,timezone', 'formats, language and a known zone behind More details');
assert.strictEqual(keys(split([{ key: 'timezone', value: '<select id="r_zone">' }]).main), 'timezone', 'a zone still to pick stays: it is an answer');
assert.ok(!/item\.key === 'device'\) out\.push/.test(reg), 'no "This device" row');
assert.ok(/regOtherSetups\(later\)/.test(fn(reg, 'regVerticalChooser')) && !/border:1px dashed/.test(reg), 'not-ready setups sit behind Other setups, no dashed card');
assert.strictEqual(['govPanel', 'regVerticalChooser', 'regSetupTile', 'regOtherSetups'].map((name) => (fn(reg, name).match(/>ⓘ</g) || []).length).reduce((a, b) => a + b, 0), 1, 'at most one ⓘ on the setup and Check these panels');
ok('W-60: four facts, More details, no device row, Other setups, one ⓘ');

/* W-62: no strip of two links and two "Not ready yet" chips under Save */
assert.ok(!/csuLinksHTML\(e\) \+\s*'<\/div>'/.test(fn(country, 'csuBodyHTML')), 'the links are not a strip under Save');
assert.ok(/csuLinksHTML\(e\)/.test(fn(country, 'csuFactsFold')), 'they ride inside the folded facts');
ok('W-62: no link strip under Save');
console.log(ran + ' passed');
