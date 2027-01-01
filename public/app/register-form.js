/* register-form.js — THE REGISTER FORM: a new shop's User ID · e-mail → the code · the gov panel (reg-agree) → verify (FX-UX2, 2026-10-14).
 * OWNS      the new-shop form (CBRegistration.mount): User ID and e-mail, the code, the governance panel (reg-agree), verify; one form for both doors
 * CALLED BY public/app.html (#/register ──▶ CBRegistration.mount, app.html:4143; script tag app.html:1655) and public/settings.html (#/new ──▶ CBRegistration.mount, settings.html:229; script tag settings.html:152)
 * FLOW      mount(host, onDone) ──▶ paint the form ──▶ register (e-mail ──▶ code) ──▶ verify ──▶ onDone
 * CARD      28-platform-and-operations/register-form
 *
 * MOVED out of app.html (#/register) so CB Settings › New shop (settings.html#/new) mounts the SAME form — one form, one `reg-agree`, one
 * register / verify pair (api routes/entities.js registerNew · verify). A customer registering from the sign-in window never enters the
 * workshop (docs/design/INDEX-NOT-APP.md, SET3). The pattern is cap-country.js's (SET1): one renderer, two frames, never a second copy.
 *   CBRegistration.mount(host, onDone)   paint the form into host; onDone(verifyAnswer, userId) when the code is verified
 *   host null                             app.html's auth card at #root (app.html: CBRegistration.mount(null, regIn) — regIn keeps its old next step)
 * Host globals it reads (both pages have them): api · EP (register · ownerVerify · constitutions from CB_SHOP_EP) · tx · txf · esc · val ·
 * window.CBGov (engine/govcontext.js) · csuCountryName (app/cap-country.js — settings.html carries it; app.html loads it on demand, ensureCap). app.html's card only: onbBanner · modeRibbon · logo · STAGES · CFG.STAGE · go.
 * Flow step: R2R step 1 · country — registration is its door (docs/process/flows.json).
 */
'use strict';
var REG = { step: 'form', shop: '', name: '', email: '', busy: false, err: '' };
var REG_AT = { host: null, onDone: null }; /* host · onDone: a small app's pane (CB Settings › New shop) — null = app.html's auth card at #root */
/** the gate tick (SCR053-U01): the answer is kept and the form repaints, so Verify enables */
function regAgreeChanged(checked) {
  REG.agreed = checked === true;
  renderRegister();
}
/** W-03: the city a several-zone country asks (the pack's zones); kept in REG.zone and sent with verify */
function regZoneChanged(value) {
  REG.zone = value || '';
  renderRegister();
}
/** the pack's zones as a pick by city (the one name formatter, CBShopTime.zoneName); '' when the library's Select is not on the page */
function regZoneSelect(zones, offered) {
  if (!window.ui || typeof ui.select !== 'function') return '';
  var options = [{ value: '', label: 'Pick your city', words: true }].concat(
    zones.map(function (zone) {
      return { value: zone, label: CBShopTime.zoneName(zone) };
    })
  );
  return ui.select({ mount: 'SCR053-U06', label: 'Time zone', bare: true, id: 'r_zone', testid: 'reg-zone', value: REG.zone || offered || '', options: options, onChange: regZoneChanged }); /* AW-05: the offered zone shows picked; untouched, the server keeps its offer */
}
/** the form starts fresh (an opened form never carries a pending code); a provider ticket this tab holds prefills the e-mail and a suggested User ID */
function regReset() {
  REG = { step: 'form', shop: '', name: '', email: '', busy: false, err: '' };
  var held = regTicketOfTab();
  if (held) {
    /* prefilled from the provider's own claims: e-mail and a suggested User ID (nothing is made until the person confirms) */
    REG.sso = held;
    REG.email = String((held.hint && held.hint.email) || '');
    REG.name = String((held.suggestions && held.suggestions[0]) || '');
    REG.shop = '';
  }
  REG.base = { shop: REG.shop, name: REG.name, email: REG.email }; regAskProviders(); /* base = what the form was opened with: a field that left it is typed work */
  renderRegister();
}
/** W-47: "‹ Back" from the code step to the first step — the typed fields, the country and the zone stay; the pending code is dropped (the code box is repainted away, the tick is asked again) */
/** W3-03: the verify answer of an e-mail that ALREADY had a sign-in (api already_registered, only after the right code) → the sentence the person reads before going on, or '' */
function regExistingWords(reply) {
  const shop = reply && reply.entity && reply.entity.display_name ? String(reply.entity.display_name) : '';
  return !reply || reply.already_registered !== true ? '' : txf('This email already has a ChitBridge sign-in{shop}. You are signed in to it. No new business was made, and the name you typed was not used.', { shop: shop ? ' (' + shop + ')' : '' });
}
/** W3-03: park the form on the sentence when the answer says the e-mail already had a sign-in (true), else leave it (false) · Continue = the host's next step, same answer */
function regHoldOnExisting(state, reply) { const words = regExistingWords(reply); if (words) Object.assign(state, { step: 'existing', reply: reply, existingWords: words }); return !!words; }
/** the steps after the proof: the second contact (C10), or the host's next step once an existing sign-in's sentence was read (W3-03) */
function regLaterStep(state) { return state.step === 'second' ? regSecondGo(state) : regContinue(state); }
/** the code is right: the provider is linked (P1b: the mailbox proof of this very form is the proof of the account, once), then an existing sign-in is said, or the second contact is asked of EVERY new owner, e-mail code or provider alike (C10), or the host's next step runs (app.html's regIn: the session · a paired counter · #/country; CB Settings': keep the session, open Home) */
async function regAfterProof(state, reply) {
  await regSpendTicket(reply);
  if (regHoldOnExisting(state, reply)) return renderRegister();
  if (reply && reply.token) { Object.assign(state, { step: 'second', reply: reply, second: { phase: 'number' }, err: '' }); return renderRegister(); }
  if (REG_AT.onDone) return REG_AT.onDone(reply, state.name);
}
/** on from the contact step: the optional lock PIN comes first (OWNER-LOCK L1), then the host's next step */
function regContinue(state) {
  if (state.second && state.second.phase === 'number') { state.second.phase = 'lock'; state.err = ''; state.busy = false; return renderRegister(); }
  return REG_AT.onDone ? REG_AT.onDone(state.reply, state.name) : undefined;
}
function regBack() {
  REG.step = 'form';
  REG.agreed = false;
  REG.busy = false;
  REG.err = '';
  renderRegister();
}
/* SCREEN: Register (#/register) · module target: auth.js
   Real flow: POST EP.register {display_name, email} -> OTP -> POST EP.ownerVerify {email, otp} -> token + active entity (signed in).
   GAPS (API-side, for CLI): STEP 2 role/blueprint carry (not stored yet) · STEP 3 schema gate (fresh entity needs a default entity_schemas, else catalogue 404s). */
/**
 * ⭐⭐ WHAT WE FILLED IN, AND WHERE EACH ANSWER CAME FROM. Five rows, one line of explanation, and a tick. The
 * shop does not type any of it; it only says whether we got it right.
 * ⚠️ AN UNKNOWN IS SHOWN AS AN UNKNOWN. Country decides tax and money, so a blank a person can see beats a
 * default they never saw. [[feedback-write-for-the-shopkeeper]]
 */
function govRows() {
  try {
    return (window.CBGov && CBGov.rows(govCtx())) || [];
  } catch (_) {
    return [];
  }
}
var _govCtx = null;
function govCtx() {
  /* ⚠️ READ ONCE. Re-deriving on every repaint would let the values move under the person while they read. */
  try {
    if (!_govCtx && window.CBGov) _govCtx = CBGov.read();
  } catch (_) {
    _govCtx = null;
  }
  return _govCtx;
}
/**
 * ⭐⭐ GOV-SPIN (Athi, 14 Oct): A REGIONAL SPIN STATES ITS COUNTRY, AND THE REGISTRANT ACCEPTS IT. GET /entities/constitutions (fetched before
 * this step paints) now carries `installation { country, name, timezone }` (b382) and `countries[]` — the packs a registrant may choose, each
 * with what it applies (currency · year · tax · format · languages). When the installation states a country it is offered FIRST, with its
 * source in words; the browser's guess is shown beside it only when it differs; another country only from the server's list (tighten-only),
 * else the panel says why. The ONE reg-agree accepts it; verify carries the choice (country_source) and the SERVER decides what is stored.
 * This file computes nothing: every value is the server's pack row or the browser's own Intl. No spin data (an older api) → the rows above.
 * Flow step: Onboarding · Register (docs/process/flows.json).
 */
function regPackOf(code) {
  var countries = REG.spin && Array.isArray(REG.spin.countries) ? REG.spin.countries : [];
  for (var index = 0; index < countries.length; index++) if (countries[index] && countries[index].code === code) return countries[index];
  return null;
}
function regInstCountry() {
  return (REG.spin && REG.spin.installation && REG.spin.installation.country) || '';
}
function regBrowserCountry() {
  var g = govCtx();
  return (g && g.country && g.country.value) || '';
}
/** STD2: the country's name is Country setup's one reader (cap-country.js csuCountryName), asked of the server's rows this form holds */
function regCountryName(code) {
  return typeof csuCountryName === 'function' ? csuCountryName(code, (REG.spin && REG.spin.countries) || []) : code || '';
}
/** STD2: what the SERVER will store and record for a country if it is accepted (GET /entities/constitutions?tz= → countries[].offer) — painted, never computed here */
function regOfferOf(code) {
  var pk = regPackOf(code);
  return (pk && pk.offer) || null;
}
/** the first country offered: the installation's, else the browser's when the server may serve it, else none (the panel says so) */
function regFirstCountry() {
  var inst = regInstCountry(),
    br = regBrowserCountry();
  if (inst && regPackOf(inst)) return inst;
  if (br && (!REG.spin || !REG.spin.countries || regPackOf(br))) return br;
  return '';
}
/** a language's English name, and its own name beside it — isolated in <bdi lang dir=auto> so the browser's bidi gives a right-to-left script its
    direction and the row never flips ([[project-arabic-rtl]]). STD2: no hand-kept RTL list here (CBLocale.dir answers only for the page's own language) */
function regLangHTML(code) {
  var text = code, ownName = '';
  try {
    text = new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
  } catch (_) { /* browser feature missing: the default applies */ }
  try {
    ownName = new Intl.DisplayNames([code], { type: 'language' }).of(code) || '';
  } catch (_) { /* browser feature missing: the default applies */ }
  var label = esc(text) + (ownName && ownName.toLowerCase() !== text.toLowerCase() ? ' <bdi dir="auto" lang="' + esc(code) + '">' + esc(ownName) + '</bdi>' : '');
  return REG_LANGS_READY.indexOf(code) < 0 ? '<span style="color:var(--grey)" data-testid="reg-lang-coming-' + esc(code) + '">' + label + ' · ' + esc(tx('coming')) + '</span>' : label;
}
/** AE-F-21: the screens are English today; a language the pack lists but the app does not offer yet is shown greyed "coming", never promised (the readiness rule) */
var REG_LANGS_READY = ['en'];
/** the pack's languages, the ones the app offers first */
function regLangsOrdered(list) {
  var all = (list || []).slice();
  return all.filter(function (c) { return REG_LANGS_READY.indexOf(c) >= 0; }).concat(all.filter(function (c) { return REG_LANGS_READY.indexOf(c) < 0; }));
}
/** how money and dates print in the pack's format: two plain rows' values from the ONE sample formatter (helpers.js formatSample, shared with Country setup — W-46) */
function regFormatSample(locale, currency) {
  var sample = formatSample(currency, locale);
  return { money: '<bdi dir="auto">' + esc(sample.money) + '</bdi>', date: '<bdi dir="auto">' + esc(sample.date) + '</bdi>' };
}
/** the tax's display name the api sends (countries[].tax.name: Consumption tax, not JCT), else its scheme */
function taxNameOf(countryRow) {
  return countryRow.tax && (countryRow.tax.name || countryRow.tax.scheme);
}
/** where the picked country came from, in the panel's words: not picked yet · the installation's · the browser's · chosen */
function regCountrySource(c, inst, name) {
  var g = govCtx();
  if (!c) return tx('you set this after signing in');
  if (c === inst) return txf('This ChitBridge runs in {c}', { c: name });
  return c === regBrowserCountry() ? (g && g.country && g.country.from) || tx('your browser') : tx('you chose it');
}
/** the Time zone row: a several-zone country always offers the pick by city (W-03; AW-05 walk 3 Dec: Sydney was shown fixed, no Perth), the offered zone preselected; one zone is said */
function regZoneRow(packRow, zone) {
  var zoneList = Array.isArray(packRow.zones) ? packRow.zones : [],
    asksCity = zoneList.length > 1 ? regZoneSelect(zoneList, zone.value) : '';
  return {
    key: 'timezone', what: tx('Time zone'),
    value: asksCity || esc(zone.value ? CBShopTime.zoneName(zone.value) : zoneList.length > 1 ? tx('set in Country setup, next') : ''), /* a several-zone country is never "not known": the city is asked here, or said to be asked next */
    from: asksCity || (!zone.value && zoneList.length > 1) ? '' : zone.from,
    known: !!(asksCity || zone.value || zoneList.length > 1)
  };
}
/** the pack's three facts a registrant checks besides the country: money, year starts, tax (with its return) */
function regPackFacts(pack) {
  var list = [taxNameOf(pack), pack.tax && pack.tax.id].filter(Boolean).join(' · '), year = pack.fy_start_month ? monthNames('long')[pack.fy_start_month - 1] || String(pack.fy_start_month) : '';
  return [
    { key: 'currency', what: tx('Money'), value: esc(pack.currency || ''), from: '', known: !!pack.currency },
    { key: 'year', what: tx('Year starts'), value: esc(year), from: '', known: !!pack.fy_start_month },
    { key: 'tax', what: tx('Tax'), value: esc(list), from: pack.tax && pack.tax.return ? txf('returns: {r}', { r: pack.tax.return }) : '', known: !!list }
  ];
}
/** the pack's formats and language, as rows (they fold behind "More details") */
function regFormatFacts(pack) {
  var looks = pack.locale ? regFormatSample(pack.locale, pack.currency) : { money: '', date: '' }, langs = pack.languages;
  return [
    { key: 'moneylooks', what: tx('Money format'), value: looks.money, from: '', known: !!(pack.locale && looks.money) },
    { key: 'dates', what: tx('Date format'), value: looks.date, from: '', known: !!(pack.locale && looks.date) },
    { key: 'language', what: tx('Language'), value: regLangsOrdered(langs).slice(0, 2).map(regLangHTML).join(' · '), from: '', known: !!(langs && langs.length) }
  ];
}
/** the zone the server offers for this country (STD2), with the words for where it came from */
function regOfferedZone(pack) {
  return { value: (pack.offer || {}).timezone || '', from: (pack.offer || {}).from || tx('you pick it after signing in') };
}
/** the Register step-2 rows: what the chosen country's pack applies (currency, tax, year start, zone, format, language) */
function regSpinRows() {
  var chosenCountry = REG.country, pack = regPackOf(chosenCountry), name = regCountryName(chosenCountry);
  var out = [{ key: 'country', what: tx('Country'), value: esc(name), from: regCountrySource(chosenCountry, regInstCountry(), name), known: !!chosenCountry }];
  return pack ? out.concat(regPackFacts(pack), regFormatFacts(pack), [regZoneRow(pack, regOfferedZone(pack))]) : out; /* W-60: no "This device" row: the screen size is not something to check */
}
/** the line beside the country: the browser's differing guess, the choice the server allows, or why there is none */
function regCountryChoice() {
  var inst = regInstCountry(),
    br = regBrowserCountry(),
    h = '';
  if (inst && br && br !== inst) h += '<div data-testid="reg-gov-browser">' + esc(txf('Your browser says {c}', { c: regCountryName(br) })) + '</div>';
  return h;
}
/** W-60: the rows split into the four facts (plus a zone still to pick: an answer) and the ones folded behind "More details" (formats, language, a known zone) */
function regSplitRows(rows) {
  var stays = function (item) { return ['country', 'currency', 'year', 'tax'].indexOf(item.key) >= 0 || (item.key === 'timezone' && /<select|<div|<button/.test(String(item.value))); };
  return { main: rows.filter(stays), more: rows.filter(function (item) { return !stays(item); }) };
}
/** W-60: "More details ▸" — the folded rows, painted as the same rows (same testids) */
function regMoreDetails(more) {
  if (!more.length) return '';
  return '<details class="reg-more" data-testid="reg-more"><summary data-testid="reg-more-open" style="cursor:pointer;color:var(--blue);font-weight:600;margin-top:6px">' + esc(tx('More details')) + ' ▸</summary>' +
    more.map(function (item) {
      return '<div class="govrow' + (item.known ? '' : ' unknown') + '" data-testid="reg-gov-' + item.key + '"><span class="gw">' + esc(item.what) + '</span><span class="gv">' + (item.known ? item.value : esc(tx('not known'))) + '</span>' + (item.known && item.from ? '<span class="gf">' + esc(item.from) + '</span>' : '') + '</div>';
    }).join('') +
    '</details>';
}
/** the "what your country sets" panel: the pack's rows (or the governance rows before the server answers), with the heading and its ⓘ */
function govPanel() {
  var spin = !!(REG.spin && Array.isArray(REG.spin.countries) && REG.spin.countries.length);
  var rows = spin
    ? regSpinRows()
    : govRows().map(function (item) {
        return { key: item.key, what: item.what, value: esc(item.value), from: item.from, known: item.known };
      });
  rows = rows.filter(function (item) { return item.key !== 'device'; }); /* W-60: the device row is gone from both readings */
  if (!rows.length) return '';
  var split = regSplitRows(rows);
  /* walk 2026-10-16: ONE heading; what it means (and that a "not known" row is set after sign-in) behind ⓘ — never a line under every row */
  var reason = regInstCountry()
    ? tx('They set your tax and money. Set any “not known” one after you sign in.')
    : tx('Filled in from your browser. Change any of them after you sign in.');
  return (
    '<div class="govbox" data-testid="reg-gov">' +
    '<div class="govhd">' +
    esc(tx('Check these')) +
    ' <span title="' +
    esc(reason) +
    '" style="cursor:help;font-weight:400">ⓘ</span></div>' +
    split.main
      .map(function (item) {
        return (
          '<div class="govrow' +
          (item.known ? '' : ' unknown') +
          '" data-testid="reg-gov-' +
          item.key +
          '">' +
          '<span class="gw">' +
          esc(item.what) +
          '</span>' +
          '<span class="gv">' +
          (item.known ? item.value : esc(tx('not known'))) +
          '</span>' +
          (item.known && item.from
            ? '<span class="gf">' + esc(item.from) + '</span>'
            : '') /* R4: a row with no note of its own paints none; "set it after sign-in" is the heading's ⓘ, once */ +
          (spin && item.key === 'country' ? '<div class="gf">' + regCountryChoice() + '</div>' : '') +
          '</div>'
        );
      })
      .join('') +
    regMoreDetails(split.more) +
    '</div>' +
    /* ⚠️⚠️ THE GATE. Not a notice — a question about the country that decides their tax. GOV-SPIN: the same one control accepts the country. */
    ui.field({ mount: 'SCR053-U01', kind: 'checkbox', id: 'r_agree', testid: 'reg-agree', label: 'These are right, and I accept the terms of use.', value: !!REG.agreed, onChange: regAgreeChanged })
  );
}
/** what verify sends: the browser's context, with the country the person ACCEPTED and where it came from (the server re-decides the source) */
function regPayload() {
  if (!window.CBGov) return undefined;
  var payload = CBGov.payload(govCtx());
  if (REG.spin && REG.country) {
    var pk = regPackOf(REG.country);
    /* the source the SERVER said it will record (countries[].offer.source); an older api sent none → 'chosen' (verify re-decides it from the facts) */
    payload.country = REG.country;
    payload.country_source = (regOfferOf(REG.country) || {}).source || 'chosen';
    if (pk && pk.currency) payload.currency_code = pk.currency;
    if (REG.zone && pk && Array.isArray(pk.zones) && pk.zones.indexOf(REG.zone) >= 0) payload.timezone = REG.zone; /* W-03: the city the person picked, one of the pack's */
  }
  return payload;
}
/** the code step's html (W3-03: for an e-mail that already had a sign-in the sentence replaces the fields and the one button goes on); `who` names the shop and User ID */
function regCodeStep(regState, who) {
  if (regState.step === 'second') return regSecondHtml(regState); /* C10: the second contact, a stop before Home */
  const meetsExisting = regState.step === 'existing';
  let form = meetsExisting ? `<div data-testid="reg-existing" role="status" style="margin:8px 0 14px">${esc(regState.existingWords)}</div>` : `<div ${who}>${regState.shop ? esc(regState.shop) + ' · ' : ''}${esc(tx('User ID'))} <b>${esc(regState.name)}</b> · <a data-cbsid="SCR053-C01" data-testid="reg-back" role="button" tabindex="0" onclick="regBack()" onkeydown="if(event.key==='Enter'||event.key===' ')regBack()">‹ ${esc(tx('Back'))}</a></div>
     ${regVerticalChooser()}
     ${govPanel()}
     ${ui.field({ mount: 'SCR053-U04', kind: 'text', id: 'r_otp', testid: 'reg-otp', value: regState.code || '', label: txf('Code sent to {e}', { e: regState.email }), placeholder: '6-digit code', autocomplete: 'one-time-code', inputmode: 'text', maxlength: 320 })}
     ${regState.err ? `<div class="err" role="alert">${esc(regState.err)}</div>` : ''}`;
  return form + `<button data-cbsid="SCR053-B02" class="btn gold" id="r_go" data-testid="reg-submit" ${regState.busy || !regState.agreed ? 'disabled' : ''}>${regState.busy ? '<span class="spin"></span> Verifying…' : meetsExisting ? esc(tx('Continue')) + ' <span class=arw>→</span>' : 'Verify &amp; enter <span class=arw>→</span>'}</button>`;
}
/** SET-REG-27: the Business-name hint; "Printed on every bill" is true of a shop, not of a declared firm */
function regShopHint() { return (REG.verticals || []).some((item) => item.key === REG.constitution && item.declares_firm) ? tx('You can change it any time') : tx('Printed on every bill · you can change it any time'); }
/** the form step's html: country, business name, User ID, e-mail, the one button */
function regFormStep(regState) {
    /* ⭐⭐ THE REGISTRATION SCREEN ASKS FOR THE USER ID, NOT A NAME (Athi, 2026-08-19: the id is the permanent one; the display name is any name, changeable in IAM).
       The banned characters are the namespace grammar, which is why the hint names them: acmetraders = an ENTITY (what you register here) · ravi@acmetraders = an EMPLOYEE ·
       acmetraders.clothing = a NETWORK node. Only the entity registers; employees are created by the business, network stores minted by their parent, customers register at a storefront. */
    const door = regProviderDoor(regState);
    return `${door.top}${door.said}${typeof onbBanner === 'function' ? onbBanner() : ''}${regCountryField(REG)}${ui.field({ mount: 'SCR053-U05', kind: 'text', id: 'r_shop', testid: 'reg-shop-name', label: 'Business name', autocomplete: 'organization', placeholder: 'Acme Traders', maxlength: 255, value: regState.shop })}
       <div data-testid="reg-shop-hint" style="font-size:var(--fs-1);color:var(--grey);margin:-2px 0 8px">${esc(regShopHint())}</div>
       ${ui.field({ mount: 'SCR053-U02', kind: 'text', id: 'r_name', testid: 'reg-name', label: 'User ID', autocomplete: 'username', placeholder: 'acmetraders', value: regState.name, attrs: { autocapitalize: 'off', spellcheck: 'false' } })}
       <div data-testid="reg-name-hint" style="font-size:var(--fs-1);color:var(--grey);margin:-2px 0 8px">${txf('8+ letters, numbers or dashes · {fixed}', { fixed: '<b>' + esc(tx("can't be changed later")) + '</b>' })}
         <span data-testid="reg-name-why" tabindex="0" style="cursor:help" title="${esc(tx('No spaces, no @ . ~ (kept for staff, network stores and suppliers). The User ID is only for signing in; your business name is the line above.'))}">ⓘ</span></div>
       ${ui.field({ mount: 'SCR053-U03', kind: 'email', id: 'r_email', testid: 'reg-email', label: 'Email', placeholder: 'you@yourshop.example', value: regState.email })}
       ${regState.err ? `<div class="err" role="alert">${esc(regState.err)}</div>` : ''}
       <button data-cbsid="SCR053-B01" class="btn gold" id="r_go" data-testid="reg-submit" ${regState.busy ? 'disabled' : ''}>${regState.busy ? '<span class="spin"></span> ' + esc(tx('Registering…')) : esc(tx('Register')) + ' <span class=arw>→</span>'}</button>
       ${door.more}
    `;
}
function regMoved() { return CBUnsaved.domDirty(REG_AT.host || document.getElementById('root')) || (REG.step === 'form' && ['shop', 'name', 'email'].some(function (key) { return (REG[key] || '') !== ((REG.base || {})[key] || ''); })); } /* typed and not yet sent: a box that left what was painted, or (a country pick repaints) a User ID, Email or Business name that left what the form opened with */
/** the code as typed is kept before a repaint: choosing the city, a setup or the tick repaints the step and must never empty the box */
function regKeepCode(regState) {
  const box = document.getElementById('r_otp');
  if (regState.step === 'form') regState.code = '';
  else if (box) regState.code = box.value;
}
/** paint the Register form for the current step: the first step's fields, or the code step */
function renderRegister() {
  const regState = REG;
  regKeepCode(regState);
  const who = 'style="font-size:var(--fs-2);color:var(--grey);margin-bottom:8px"';
  const form = regState.step === 'form' ? regFormStep(regState) : regCodeStep(regState, who);
  /* ⭐ FX-UX2: a small app's pane — the same form, under the page's own heading; "Sign in" is Home's one sign-in window (never #/login) */
  if (REG_AT.host) {
    REG_AT.host.innerHTML =
      '<div class="cs" data-testid="reg-screen"><h2 class="shop-h" data-testid="reg-title">' +
      esc(tx('Register your business')) +
      '</h2>' +
      '<div class="body">' +
      form +
      '</div></div>'; /* R6 (WALK-REG 2026-10-16): "Sign in" is the top bar's — once, not again under the button */
  } else
    document.getElementById('root').innerHTML =
      modeRibbon() +
      `
  <div class="auth"><div class="card">
    <div class="top">${logo()}<h1>${esc(tx('Register your business'))}</h1></div>
    <div class="body">
      ${form}
      <div class="hint"><b>${STAGES[CFG.STAGE].label}</b> — emailed code via <span class="mono">${EP.register.p}</span>.</div>
      <div class="swap">Have an account <a data-cbsid="SCR053-C02" onclick="go('#/login')">${tx('Sign in')}</a></div>
    </div>
  </div></div>`;
  if (window.CBUnsaved) CBUnsaved.form({ key: 'register-form', dirty: regMoved }); const node = document.getElementById('r_go'); /* typed words ask first (Discard · Stay), once per form */
  if (node) node.onclick = doRegister;
  const later = document.getElementById('r_later');
  if (later) later.onclick = function () { regContinue(REG); };
  document.querySelectorAll('[data-testid="reg-screen"] [data-cbsi="provider"], #root [data-cbsi="provider"]').forEach(function (button) {
    button.onclick = function () { regProviderClicked(button); };
  });
}
/** the Country select's change: keep what was typed, then repaint */
function regCountryPicked(code) {
  REG.shop = val('r_shop');
  REG.name = val('r_name');
  REG.email = val('r_email');
  REG.country = code;
  REG.err = '';
  renderRegister();
}
/** the form step's own check: keeps what was typed in REG (a refusal repaints from it) and says true when the form is refused, its sentence in formState.err */
function regFormRefused(formState, typedShop, typedName, typedEmail) {
  formState.shop = (typedShop || '').trim();
  formState.name = typedName;
  formState.email = typedEmail; /* W3-01: a refusal repaints the form from REG, so the User ID and Email stay as typed, never emptied */
  const refusal = regCountryWhy(REG) || regFormWhy(formState.shop, typedName, typedEmail);
  if (refusal) {
    formState.err = refusal;
    return true;
  }
  formState.name = typedName.trim().toLowerCase();
  formState.email = typedEmail.trim();
  return false;
}
/** the Register button: check the form, send it, then move to the code step (or, on the code step, verify and sign in); a refusal is shown in the form */
async function doRegister() {
  const regState = REG;
  if (regState.step === 'second' || regState.step === 'existing') return regLaterStep(regState); /* W3-03 / C10: the sentence was read, or the second contact is due */
  const typedShop = val('r_shop'),
    typedName = val('r_name'),
    typedEmail = val('r_email'),
    typedCode = val('r_otp');
  if (regState.step === 'form' && regFormRefused(regState, typedShop, typedName, typedEmail)) return renderRegister();
  regState.err = regState.step === 'otp' && !typedCode ? tx('Type the code we sent to your email.') : '';
  if (regState.err) return renderRegister();
  regState.busy = true;
  renderRegister();
  try {
    if (regState.step === 'form') {
      /* user_id is the permanent one; display_name is the business name typed above (A-F-01) and is free to change after. */
      /* ⭐ FX-AU1: the guess the governance panel SHOWED travels with the registration — the server names it in the write that creates the
         shop (routes/entities.registerNew), so the column default never decides a Sydney shop is Indian. Verify still sends it (COALESCE). */
      const response = await api('register', {
        body: { user_id: regState.name, display_name: regState.shop || regState.name, email: regState.email, country: regState.country, context: window.CBGov ? CBGov.payload(govCtx()) : undefined }
      });
      regState.email = (response && response.email) || regState.email;
      regState.busy = false;
      regState.step = 'otp';
      return renderRegister();
    }
    /**
     * ⭐⭐ THE GOVERNANCE LAYER TRAVELS WITH THE VERIFICATION — one round trip, and it arrives at the moment the
     * identity becomes real rather than as a second call that can fail on its own.
     * ⚠️ `agreed_at` IS THE EVIDENCE, not the tick. A boolean says somebody ticked a box; a timestamp says when.
     */
    const reply = await api('ownerVerify', {
      body: { email: regState.email, otp: typedCode, constitution: regState.constitution || undefined, context: regPayload(), agreed_at: new Date().toISOString() }
    });
    regState.busy = false;
    return regAfterProof(regState, reply);
  } catch (e) {
    regState.busy = false;
    regState.err = tx('Could not register: ') + failWords(e, tx('try again in a moment.')); /* reviews11 GF-18 M6: a server's words only through failWords; the sink escapes (EL-18 M7) */
    renderRegister();
  }
}
/** the setup chooser at sign-up: the ready setups as tiles, the not-ready ones behind "Other setups" (W-60); "None fits" tailors or contacts the team */
function regVerticalChooser() {
  const list = REG.verticals || [];
  if (!list.length) return '';
  const ready = list.filter(function (item) { return item.ready !== false; });
  const later = list.filter(function (item) { return item.ready === false; });
  return (
    '<div style="margin:10px 0 4px"><div class="fl" title="' + esc(tx('You can change it later.')) + '">' + esc(tx('Choose your setup')) + '</div>' +
    ready.map(regSetupTile).join('') +
    regOtherSetups(later) +
    '<div style="font-size:var(--fs-1);color:var(--grey);margin:2px 0 4px">' +
    txf('None fits? {tailor} · {contact}', {
      tailor: '<a data-cbsid="SCR053-C04" onclick="regTailor();return false" style="color:var(--blue);cursor:pointer;font-weight:600">' + tx('Tailor one') + '</a>',
      contact: '<a data-cbsid="SCR053-C05" onclick="regContact();return false" style="color:var(--blue);cursor:pointer;font-weight:600">' + tx('Contact the team') + '</a>'
    }) +
    '</div>' +
    '</div>'
  );
}
/** a setup: the ONE element SCR053-C03 in its two states: choosable (a tile, what it includes on hover; no ⓘ: the panel keeps one) or not ready (a plain disabled line, never a dashed card) */
function regSetupTile(item) {
  const isPicked = (REG.constitution || '') === item.key, head = '<div data-cbsid="SCR053-C03" data-testid="reg-vertical-' + esc(item.key) + '"';
  if (item.ready === false) return head + ' aria-disabled="true" data-ready="no" style="color:var(--grey);padding:4px 11px">' + esc(regSetupLabel(item)) + ' · <span class="no" data-testid="reg-vertical-off-' + esc(item.key) + '">' + esc(tx('Being finished · not ready yet')) + '</span></div>';
  return head + ' onclick="REG.constitution=\'' + escJs(item.key) + '\';renderRegister()" title="' + esc(txf('Includes: {caps}', { caps: (item.capabilities || []).join(' · ') || 'core' })) + '"' +
    ' style="border:1px solid ' + (isPicked ? 'var(--blue)' : 'var(--line)') + ';background:' + (isPicked ? 'var(--blue-tint)' : 'var(--card)') +
    ';color:var(--on-card);border-radius:9px;padding:9px 11px;margin-bottom:7px;cursor:pointer"><div data-testid="reg-vertical-why" style="font-weight:700;font-size:var(--fs-2);color:var(--ink)">' + (isPicked ? '● ' : '○ ') + esc(regSetupLabel(item)) + '</div></div>';
}
/** W-60: setups the api says are not ready sit behind "Other setups ▸" as plain lines, never an empty dashed card; none cannot be chosen */
function regOtherSetups(later) {
  if (!later.length) return '';
  return '<details class="reg-other" data-testid="reg-other-setups" style="margin-bottom:7px"><summary style="cursor:pointer;color:var(--blue);font-weight:600">' + esc(tx('Other setups')) + ' ▸</summary>' + later.map(regSetupTile).join('') + '</details>';
}
/** R3 (WALK-REG 2026-10-16): a setup's name in a shopkeeper's words — the default is "Standard", a vertical is its own name
    (service-desk → Service desk); never the server's internal label ("Base constitution — any currency", "… vertical"). Painted only. */
function regSetupLabel(setup) {
  if (setup.is_default) return tx('Standard (any business)');
  if (setup.declares_firm && setup.label) return tx(setup.label); /* the api marks a declared firm and words it itself (constitution row label) */
  const words = String(setup.vertical || setup.key || '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return words ? tx(words.charAt(0).toUpperCase() + words.slice(1)) : setup.label || setup.key;
}
function regTailor() {
  if (typeof toast === 'function') toast(tx('Pick the closest for now — we tailor it with you later.'));
}
function regContact() {
  try {
    window.location.href = 'mailto:team@chitandbridge.com?subject=' + encodeURIComponent('Tailor a setup for ' + (REG.name || 'my business'));
  } catch (_) {
    if (typeof toast === 'function') toast('Email team@chitandbridge.com to wire a custom setup.');
  }
}

var CBRegistration = {
  mount: function (host, onDone) {
    REG_AT.host = host || null; regSolo(host);
    REG_AT.onDone = onDone || null;
    regReset(); /* W-47: opening the form (the sidebar's New shop, a new visit) starts fresh — a pending code is never carried over */
  }
};
try {
  window.CBRegistration = CBRegistration;
} catch (failure) {
  if (typeof cbQuiet === "function") cbQuiet("register: the registration form could not be published on window", failure);
}
