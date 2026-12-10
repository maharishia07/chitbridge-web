/* register-country.js — THE COUNTRY STEP OF THE REGISTER FORM: the country is asked FIRST, from the server's list (REQ-COUNTRY-FIRST, Athi 30 Nov 2026).
 * ID        SCR053
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the fetch of GET /entities/constitutions before the form asks anything (regLoadChoices) · the country select (regCountryField) · "required" (regCountryWhy) · the default setup (regDefaultSetup)
 *           + the provider part of the form (P1b: regTicketOfTab · regAskProviders · regProviderDoor · regProviderClicked · regSpendTicket) and the form's own checks (regUserIdWhy · regFormWhy) — moved out of register-form.js to keep it under 500 lines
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

/* ── the provider part of the form (P1b): "Sign up with Google / Microsoft" and the provider ticket a person carries from the sign-in window ── */
var REG_LIVE = []; /* the provider keys the api says are ready (GET /api/signin/providers, live:true), asked once per page */
var REG_LIVE_ASKED = false;
/** P1b: a person who came from "Register a new business" on the connect-or-register screen carries the provider ticket (this tab only): the form is prefilled from it and the account made here spends it */
function regTicketOfTab() {
  try {
    var kept = window.sessionStorage.getItem('cb_sso_reg');
    var held = kept ? JSON.parse(kept) : null;
    return held && typeof held.ticket === 'string' && held.ticket ? held : null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('register: the provider ticket kept by this tab could not be read, the form starts empty', failure);
    return null;
  }
}
/** the api address the registration form calls (the page's own CFG), '' when there is none */
function regApiBase() {
  return typeof CFG !== 'undefined' && CFG && CFG.API_BASE ? CFG.API_BASE : '';
}
/** the registration form asks the api once which providers are ready, and repaints when "Sign up with Google" may be a real button */
function regAskProviders() {
  if (REG_LIVE_ASKED || typeof CBSignin === 'undefined' || !CBSignin.provider || typeof CBSignin.provider.liveKeys !== 'function') return;
  REG_LIVE_ASKED = true;
  CBSignin.provider.liveKeys(regApiBase(), function (keys) {
    REG_LIVE = keys;
    if (REG.step === 'form') renderRegister();
  });
}
/** a click on a live provider button: the browser goes to the provider (the same address the sign-in window uses) */
function regProviderClicked(node) {
  var key = node.getAttribute('data-provider');
  var address = typeof CBSignin !== 'undefined' && CBSignin.providerStart ? CBSignin.providerStart({ apiBase: regApiBase() }, key) : '';
  if (address) window.location.assign(address);
}
/** the provider's part of the registration form: { top: live provider button + "or" (or the line saying who we are signing up with), more: the greyed doors folded below, said } */
function regProviderDoor(R) {
  const here = typeof CBSignin !== 'undefined' ? CBSignin : null;
  if (R.sso) {
    const line = here && here.provider ? txf(here.provider.words.step.registering, { label: R.sso.label || '' }) : '';
    return { top: '', more: '', said: '<p class="cbsi-said" data-testid="reg-sso-said">' + esc(line) + '</p>' };
  }
  const parts = here && here.soonParts ? here.soonParts('register', [], REG_LIVE) : { top: '', more: '' };
  return { top: parts.top, more: parts.more, said: '' };
}
/** the ticket spent for the account this registration just proved (a failure is quiet: the business exists and Settings can connect the provider later) */
async function regSpendTicket(reply) {
  var held = regTicketOfTab();
  if (!held || !reply || !reply.token) return false;
  try {
    window.sessionStorage.removeItem('cb_sso_reg');
    const sent = await fetch(regApiBase() + '/api/signin/provider/connect', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + reply.token }, body: JSON.stringify({ ticket: held.ticket }) });
    return sent.ok;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('register: the provider could not be connected to the new business, it can be added under Settings', failure);
    return false;
  }
}

/* ── C10 (REQUIREMENT 5.6): every owner, whether registered by e-mail code or by a provider, must not lose recovery with one mailbox. After the mailbox proof and before Home the person is asked for a
      second contact, a mobile, confirmed by a code: the account-documents door every shop already has (PUT /api/identity/documents/PHONE, then /code, then /verify). ── */
/** the sentence the server's refusal carries, or '' (the page then says its own) */
async function regSecondWords(answer) {
  try {
    const said = await answer.json();
    return String(said.detail || said.message || '');
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('register: the second contact refusal had no readable body', failure);
    return '';
  }
}
/** one call to the account-documents door with the new account's session: { ok, words } (words only when it refused) */
async function regSecondCall(path, method, body) {
  try {
    const answer = await fetch(regApiBase() + '/api/identity/documents/PHONE' + path, { method: method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + REG.reply.token }, body: JSON.stringify(body) });
    if (answer.ok) return { ok: true, words: '' };
    return { ok: false, words: await regSecondWords(answer) };
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('register: the second contact call did not reach the server', failure);
    return { ok: false, words: '' };
  }
}
/** the second-contact step's html: the mobile box, then the code box; "Not now" goes on to Home (the number can be added later under Account) */
function regSecondHtml(state) {
  const step = state.second || { phase: 'number' };
  const asking = step.phase === 'number';
  const box = asking
    ? ui.field({ mount: 'SCR053-U07', kind: 'text', id: 'r_mobile', testid: 'reg-second-mobile', label: tx('Mobile number'), placeholder: '+61 400 000 000', autocomplete: 'tel', inputmode: 'tel', maxlength: 20 })
    : ui.field({ mount: 'SCR053-U08', kind: 'text', id: 'r_mobile_code', testid: 'reg-second-code', label: txf('Code sent to {e}', { e: step.number }), placeholder: '6-digit code', autocomplete: 'one-time-code', inputmode: 'text', maxlength: 12 });
  const said = tx('Add a mobile number as a second way back into your business. If you ever lose access to your e-mail or your Google account, this is how you get back in.');
  return '<div data-testid="reg-second" role="status" style="margin:8px 0 14px">' + esc(said) + '</div>' + box +
    (state.err ? '<div class="err" role="alert">' + esc(state.err) + '</div>' : '') +
    '<button data-cbsid="SCR053-B03" class="btn gold" id="r_go" data-testid="reg-second-go" ' + (state.busy ? 'disabled' : '') + '>' + esc(asking ? tx('Send the code') : tx('Confirm the number')) + '</button>' +
    ' <button data-cbsid="SCR053-B04" class="btn" id="r_later" data-testid="reg-second-later" type="button">' + esc(tx('Not now')) + '</button>';
}
/** the number step: save the number and ask its code (the page says why when the server refuses) */
async function regSecondAsk(state, typed) {
  const saved = await regSecondCall('', 'PUT', { value: typed, consent: true });
  const sent = saved.ok ? await regSecondCall('/code', 'POST', {}) : saved;
  state.busy = false;
  if (!sent.ok) state.err = sent.words || tx('We could not send a code to that number. Check it, or choose Not now and add it later under Account.');
  else state.second = { phase: 'code', number: typed };
  return renderRegister();
}
/** the code step: confirm the number, then on to Home */
async function regSecondConfirm(state, typed) {
  const confirmed = await regSecondCall('/verify', 'POST', { code: typed });
  state.busy = false;
  if (confirmed.ok) return regContinue(state);
  state.err = confirmed.words || tx('That code did not match. Try again.');
  return renderRegister();
}
/** the button of the second-contact step: the number, then its code */
async function regSecondGo(state) {
  const asking = !state.second || state.second.phase === 'number';
  const typed = String(val(asking ? 'r_mobile' : 'r_mobile_code') || '').trim();
  state.err = typed ? '' : tx(asking ? 'Type your mobile number, with the country code.' : 'Type the code we sent.');
  if (!typed) return renderRegister();
  state.busy = true;
  renderRegister();
  return asking ? regSecondAsk(state, typed) : regSecondConfirm(state, typed);
}

/* ── the form's own checks: the sentence for the first thing wrong, said before the round trip ── */
/** the sentence that refuses a User ID typed at sign-up, or '' when it is fine (the same rule as the server, said before the round trip) */
function regUserIdWhy(uid) {
  if (uid.indexOf('@') >= 0) {
    return 'A User ID cannot contain "@". That separator makes an employee sign-in — ravi@yourbusiness.';
  }
  if (uid.indexOf('.') >= 0) {
    return 'A User ID cannot contain ".". That separator makes a network store — yourbusiness.clothing.';
  }
  if (uid.length < 8) {
    return 'A User ID is at least 8 characters. "' + uid + '" is ' + uid.length + '.';
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(uid) || /-$/.test(uid)) {
    /* ⚠ SAY WHICH CHARACTER. "letters, numbers and dashes" makes the person re-read their own typing to find
       what offended; the first bad character is something we already know. */
    var badch = (uid.match(/[^a-z0-9-]/) || [])[0];
    return badch
      ? badch === ' '
        ? 'A User ID cannot contain a space. Use a dash instead — corner-hardware.'
        : 'A User ID cannot contain "' + badch + '". Letters, numbers and dashes only — the rest are kept for internal use.'
      : 'A User ID starts and ends with a letter or number — not a dash.';
  }
  return '';
}
/** the sign-up form's own checks: the sentence for the first thing wrong, or '' (business name, User ID, email address) — said before the round trip */
function regFormWhy(shop, name, email) {
  /* A-F-01: the shop's name prints on every bill and is the name everywhere — asked here, not left to the User ID */
  if (shop.length < 2) return 'Type your business name (2 letters or more) — it prints on every bill.';
  if (!name || !email) return 'A User ID and an email address are required.';
  /* ⚠️ THE SAME RULE AS THE SERVER, SAID BEFORE THE ROUND TRIP — not INSTEAD of it. handleLib.checkRoot is the
       authority (routes/entities.js refuses on its own); this only spares someone a wasted OTP request. It is
       deliberately the same three sentences, so a person never sees two different explanations of one rule. */
  /* WALK S S-F-01: an address no code can reach is refused here, in words, before the register call (the shared ui.field.emailWhy) */
  return regUserIdWhy(name.trim().toLowerCase()) || ui.field.emailWhy(email) || '';
}
