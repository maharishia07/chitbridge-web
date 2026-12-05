/* register-country.js — THE COUNTRY STEP OF THE REGISTER FORM: the country is asked FIRST, from the server's list (REQ-COUNTRY-FIRST, Athi 30 Nov 2026).
 * ID        SCR053
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the fetch of GET /entities/constitutions before the form asks anything (regLoadChoices) · the country select (regCountryField) · "required" (regCountryWhy) · the default setup (regDefaultSetup)
 * CALLED BY public/app/register-form.js (renderRegister paints regCountryField; doRegister asks regCountryWhy) — loaded after it by app.html and settings.html
 * FLOW      first paint of the form ──▶ regLoadChoices (one GET, the device zone rides along) ──▶ the form's spin (the server's countries[]) ──▶ regCountryField ──▶ the form's country ──▶ POST register { country }
 * CARD      28-platform-and-operations/register-form
 *
 * Nothing is preselected and no list is built here: the options are the server's rows (api: registered packs, shown by the governance flag, inside the envelope). A list that does not load
 * is a sentence, never an empty or guessed select (fail loud). The form's state is passed in as `form`, never read as a global. Host globals: renderRegister · regFirstCountry · regCountryName (register-form.js) · api · tx · txf · esc · val · govCtx · cblog.
 * Flow step: R2R step 1 · country — registration is its door (docs/process/flows.json).
 */
'use strict';
/** REQ-COUNTRY-FIRST: the country the form asks first comes from the SERVER's one list (GET /entities/constitutions countries[]); nothing is preselected, and no list is built here */
function regCountryWhy(form) {
  if (form.choicesErr || !form.spin) return tx('The countries are not loaded yet. Try again in a moment.');
  return form.country ? '' : tx('Pick your country first.');
}
/** W-02: the one line under the country select — what the pack sets, from the server's row (countries[]): "Australia pack · AUD · FY July–June · GST (ABN)"; '' for no country or a row that says none of it */
function regPackLine(form) {
  const pk = form.country ? regPackOf(form.country) : null;
  if (!pk) return '';
  const year = regFyWords(pk.fy_start_month);
  return [txf('{c} pack', { c: regCountryName(form.country) }), pk.currency, year && txf('FY {y}', { y: year }), regTaxWords(pk.tax)].filter(Boolean).join(' · ');
}
/** the financial year as "July–June" from its first month (1–12); '' when the pack names none */
function regFyWords(start) {
  const months = start ? monthNames('long') : null;
  return months ? months[start - 1] + '–' + months[(start + 10) % 12] : '';
}
/** the pack's tax as "GST (ABN)": its name, then its number's kind in brackets */
function regTaxWords(tax) {
  return tax ? [tax.name || tax.scheme, tax.id && '(' + tax.id + ')'].filter(Boolean).join(' ') : '';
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
async function regLoadChoices(form) {
  if (form.spin || form.loading) return;
  form.loading = true;
  try {
    const answer = await regFetchChoices();
    form.verticals = (answer && answer.constitutions) || [];
    form.constitution = regDefaultSetup(form.verticals);
    /* GOV-SPIN: the installation's country and the packs a registrant may choose; the installation's and the browser's are only a suggestion */
    if (window.CBShopTime) CBShopTime.usePacks(answer.countries); /* engines v1.114.0: the regions are taught from the list the page fetched, BEFORE anything reads CBLocale.REGIONS or CBGov */
    form.spin = { installation: answer.installation || null, allowed: answer.allowed_countries || null, countries: answer.countries };
    form.country = '';
    form.choicesErr = '';
  } catch (e) {
    cblog('warn', 'register: the country list was not loaded — ' + (e && e.message));
    form.verticals = [];
    form.spin = null;
    form.choicesErr = tx('We could not load the countries. Reload this page to try again.');
  }
  form.loading = false;
  renderRegister();
}
/** W-02: the suggestion names its signal ("Suggested: India (your time zone)"), the installation's own country or what the browser reports; the caller shows none when there is no signal */
function regSuggestedWords(code) {
  var name = regCountryName(code);
  return txf('Suggested: {c}', { c: name }) + ' · ' + regCountrySource(code, regInstCountry(), name);
}
/** step 1 of the form: the country, first. The select holds the server's list only; "Pick one" stays until a country is chosen (nothing is preselected) */
function regCountryField(form) {
  if (!form.spin && !form.loading && !form.choicesErr) regLoadChoices(form); /* the first paint starts the one fetch */
  if (form.choicesErr) return '<div class="err" role="alert" data-testid="reg-country-err">' + esc(form.choicesErr) + '</div>';
  if (!form.spin) return '<div data-testid="reg-country-loading" style="color:var(--grey);margin-bottom:8px">' + esc(tx('Loading countries…')) + '</div>';
  const suggested = regFirstCountry();
  return (
    '<label class="fl" for="r_country">' + esc(tx('Country')) + '</label>' +
    '<select data-cbsid="SCR053-S01" class="inp" data-testid="reg-country" style="width:auto;max-width:100%;display:inline-block;padding:4px 8px" id="r_country" onchange="regCountryPicked(this.value)">' +
    (form.country ? '' : '<option value="" selected>' + esc(tx('Pick one')) + '</option>') +
    form.spin.countries
      .map(function (item) {
        return '<option value="' + esc(item.code) + '"' + (item.code === form.country ? ' selected' : '') + '>' + esc(item.name || item.code) + '</option>';
      })
      .join('') +
    '</select>' +
    (form.country ? '<div data-testid="reg-pack-line" style="font-size:var(--fs-1);color:var(--grey);margin-bottom:4px">' + esc(regPackLine(form)) + '</div><div data-testid="reg-country-lock" style="font-size:var(--fs-1);color:var(--grey);margin-bottom:8px">' + esc(tx('The country cannot be changed later.')) + '</div>' : '') +
    (suggested && !form.country ? '<div data-testid="reg-country-suggest" style="font-size:var(--fs-1);color:var(--grey);margin-bottom:8px">' + esc(regSuggestedWords(suggested)) + '</div>' : '')
  );
}
