/* register-country.js — THE COUNTRY STEP OF THE REGISTER FORM: the country is asked FIRST, from the server's list (REQ-COUNTRY-FIRST, Athi 30 Nov 2026).
 * ID        SCR053
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the fetch of GET /entities/constitutions before the form asks anything (regLoadChoices) · the country select (regCountryField) · "required" (regCountryWhy) · the default setup (regDefaultSetup)
 * CALLED BY public/app/register-form.js (renderRegister paints regCountryField; doRegister asks regCountryWhy) — loaded after it by app.html and settings.html
 * FLOW      first paint of the form ──▶ regLoadChoices (one GET, the device zone rides along) ──▶ REG.spin (the server's countries[]) ──▶ regCountryField ──▶ REG.country ──▶ POST register { country }
 * CARD      28-platform-and-operations/register-form
 *
 * Nothing is preselected and no list is built here: the options are the server's rows (api: registered packs, shown by the governance flag, inside the envelope). A list that does not load
 * is a sentence, never an empty or guessed select (fail loud). Host globals: REG · renderRegister · regFirstCountry · regCountryName (register-form.js) · api · tx · txf · esc · val · govCtx · cblog.
 * Flow step: R2R step 1 · country — registration is its door (docs/process/flows.json).
 */
'use strict';
var REG; /* the form's state: register-form.js owns and sets it (no initializer here, so loading this file never resets it) */
/** REQ-COUNTRY-FIRST: the country the form asks first comes from the SERVER's one list (GET /entities/constitutions countries[]); nothing is preselected, and no list is built here */
function regCountryWhy() {
  if (REG.choicesErr || !REG.spin) return tx('The countries are not loaded yet. Try again in a moment.');
  return REG.country ? '' : tx('Pick your country first.');
}
/** GREY-VERT: the default setup is never one that is not ready (the answer's `ready`; an older answer without it reads as ready) → its key, or null */
function regDefaultSetup(list) {
  const defaultSetup =
    list.find(function (x) {
      return x.is_default && x.ready !== false;
    }) ||
    list.find(function (x) {
      return x.ready !== false;
    }) ||
    null;
  return defaultSetup ? defaultSetup.key : null;
}
/** GET /entities/constitutions with the device's zone (each country row then carries the zone the server WILL store, countries[].offer); an answer with no country is a failure */
async function regFetchChoices() {
  /* STD2: the device's zone rides along, so each country row carries the zone the server WILL store (countries[].offer) */
  const deviceZone = (govCtx() && govCtx().timezone && govCtx().timezone.value) || '';
  const answer = await api('constitutions', deviceZone ? { query: { tz: deviceZone } } : undefined);
  if (!(answer && Array.isArray(answer.countries) && answer.countries.length)) throw new Error('the server offered no country');
  /* the country names and months are Country setup's (cap-country.js) — fetched on demand where the page does not carry it (app.html) */
  if (typeof csuCountryName !== 'function' && typeof ensureCap === 'function')
    await ensureCap('country').catch(function (e) {
      cblog('warn', 'register: Country setup unloaded — the panel shows country codes, not names: ' + (e && e.message));
    });
  return answer;
}
/** fetch the server's choices (setups and countries) BEFORE the form asks anything; no list = a sentence and a retry, never an empty or guessed one (fail loud) */
async function regLoadChoices() {
  if (REG.spin || REG.loading) return;
  REG.loading = true;
  try {
    const answer = await regFetchChoices();
    REG.verticals = (answer && answer.constitutions) || [];
    REG.constitution = regDefaultSetup(REG.verticals);
    /* GOV-SPIN: the installation's country and the packs a registrant may choose; the installation's and the browser's are only a suggestion */
    REG.spin = { installation: answer.installation || null, allowed: answer.allowed_countries || null, countries: answer.countries };
    REG.country = '';
    REG.choicesErr = '';
  } catch (e) {
    cblog('warn', 'register: the country list was not loaded — ' + (e && e.message));
    REG.verticals = [];
    REG.spin = null;
    REG.choicesErr = tx('We could not load the countries. Reload this page to try again.');
  }
  REG.loading = false;
  renderRegister();
}
/** the select's change: keep what was typed, then repaint */
function regCountryPicked(code) {
  REG.shop = val('r_shop');
  REG.name = val('r_name');
  REG.email = val('r_email');
  REG.country = code;
  REG.err = '';
  renderRegister();
}
/** step 1 of the form: the country, first. The select holds the server's list only; "Pick one" stays until a country is chosen (nothing is preselected) */
function regCountryField() {
  if (!REG.spin && !REG.loading && !REG.choicesErr) regLoadChoices(); /* the first paint starts the one fetch */
  if (REG.choicesErr) return '<div class="err" role="alert" data-testid="reg-country-err">' + esc(REG.choicesErr) + '</div>';
  if (!REG.spin) return '<div data-testid="reg-country-loading" style="color:var(--grey);margin-bottom:8px">' + esc(tx('Loading countries…')) + '</div>';
  const suggested = regFirstCountry();
  return (
    '<label class="fl" for="r_country">' + esc(tx('Country')) + '</label>' +
    '<select id="r_country" data-cbsid="SCR053-S01" class="inp" data-testid="reg-country" style="width:auto;max-width:100%;display:inline-block;padding:4px 8px" onchange="regCountryPicked(this.value)">' +
    (REG.country ? '' : '<option value="" selected>' + esc(tx('Pick one')) + '</option>') +
    REG.spin.countries
      .map(function (item) {
        return '<option value="' + esc(item.code) + '"' + (item.code === REG.country ? ' selected' : '') + '>' + esc(item.name || item.code) + '</option>';
      })
      .join('') +
    '</select>' +
    (suggested && !REG.country ? '<div data-testid="reg-country-suggest" style="font-size:var(--fs-1);color:var(--grey);margin-bottom:8px">' + esc(txf('Suggested: {c}', { c: regCountryName(suggested) })) + '</div>' : '')
  );
}
