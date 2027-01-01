/* public/app/cap-pay-details.js — a persons PAY DETAILS and the shops PAY ITEMS: the People sheets "Pay details" row, the People bars "Pay items" button (PPL-53 slice 1).
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy (what a person is paid; the api answers the owner and the in-house accountant only and re-checks every write)
 * OWNS      the seat probe (access) · the Pay details sheet: read view then a stepped edit (payView · payForm · changedFields · save) · the Pay items sheet (itemsView · saveItem) · refusalHtml (the one place a refusal is painted, with data-cb-error-code)
 * CALLED BY public/app/cap-employees.js (openPerson and paintBar call CBPayDetails.wire / .bar); loaded by public/employees.html after cap-employees.js
 * FLOW      sheet opens ──▶ access() = GET /api/people/pay-items (no person data) ──▶ the row is drawn open, or greyed with the servers sentence ──▶ press ──▶ GET /api/people/:id/pay ──▶ view ──▶ Change ──▶ four steps ──▶ PUT /api/people/:id/pay (only the fields changed) ──▶ view
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * Nothing is calculated here: the rate is shown and sent as the whole minor units the api keeps (CBMoney.toMinor / toMajor, the one unit move); no PAYG, net, super or sacrifice figure is drawn.
 * ⭐ NO TAX FILE NUMBER: no field takes one and no label asks for one. The api refuses a TFN-shaped value (PAY_TFN_REFUSED) and its sentence is painted as it came.
 * ⭐ THE COUNTRYS WORDS are the packs (app/pay-words.js payrollWords): this file types no countrys name for a fact. Only the facts the api sent back under `pack` are drawn.
 * ⭐ THE BANK IS WRITE-ONLY: the apis last-four tails are shown; the two numbers are never prefilled, and are sent only when both are typed.
 * Host globals: CBEmployees.inPlace (call · sheet · actRow · openPerson) · CBPayWords · CBMoney · bankCodeWord · fmtMoney · esc · tx · CBAction · CBAvatar.
 */
(function (root) {
  'use strict';
  var SELECTED = ' selected', CHECKED = ' checked';
  var EMPTY = String(); /* the empty text, named so no quote pair sits inside the markup lines */
  var STEPS = ['pay', 'when', 'bank', 'facts'];
  var BASIS_WORD = { salary: 'Salary', hourly: 'Hourly' };
  var PER_WORD = { salary: 'a year', hourly: 'an hour' };
  var FREQ_WORD = { weekly: 'Every week', fortnightly: 'Every two weeks', monthly: 'Every month' };
  var ROLE_WORD = { wages: 'Counts as wages', wages_payable: 'Owed to staff, not tax withheld', super_payable: 'Owed on to the fund' };
  var seat = null; /* the one probe answer, read once per page */
  var form = { step: 0, pay: null, person: null };

  function spoken(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  function safe(text) {
    return root.esc(text);
  }
  function host() {
    return root.CBEmployees.inPlace;
  }
  function el(id) {
    return root.document.getElementById(id);
  }
  function country() {
    return (root.CBAvatar && root.CBAvatar.booksCountry && root.CBAvatar.booksCountry()) || EMPTY;
  }
  /** the shops currency (the pack of the country); empty when it cannot be told yet */
  function currency() {
    var pack = root.shopReg && root.shopReg(country());
    return (pack && pack.currency) || EMPTY;
  }

  /* ── the one refusal painter: the apis own sentence and its code, stamped for the error register ── */
  function refusalHtml(failure, testid) {
    var code = (failure && failure.code) || 'PAY_DETAILS_FAILED';
    var words = (failure && failure.status && failure.status < 500 && failure.message) || spoken('That did not go through. Try again.');
    return '<p class="sub" role="alert" data-cb-error-code="' + safe(code) + '" data-testid="' + (testid || 'pay-refusal') + '">' + safe(words) + '</p>';
  }

  /* ── who may: one probe that reads no person ── */
  function access() {
    if (!seat) {
      seat = host().call('GET', '/api/people/pay-items').then(
        function (answer) { return { ok: true, items: answer.items || [] }; },
        function (failure) { seat = null; return { ok: false, why: failure.status === 403 ? failure.message : spoken('Pay details cannot be read just now.'), failure: failure }; }
      );
    }
    return seat;
  }
  /** how each person is paid ({ id: 'salary' | 'hourly' }) for the pay run sheet; null when the server does not say */
  function paidBy() {
    return host().call('GET', '/api/people/pay-items?with=basis').then(function (answer) { return answer.basis || null; }, function () { return null; });
  }
  /** the entry row of the person sheet and the Pay items button, each open or greyed with the servers sentence */
  function entryHtml(id, icon, label, answer, code) {
    return host().actRow(id, icon, spoken(label), answer.ok ? { ok: true } : { ok: false, why: answer.why }, EMPTY, code);
  }
  function wire(person) {
    var acts = root.document.querySelector('#emp_sheet .emp-acts');
    if (!acts) return;
    access().then(function (answer) {
      if (!el('emp_sheet') || el('emp_pay')) return;
      acts.insertAdjacentHTML('beforeend', entryHtml('emp_pay', '💵', 'Pay details', answer, 'EMP001-B16'));
      if (answer.ok && el('emp_pay')) el('emp_pay').onclick = function () { openPay(person); };
    });
  }
  function bar(node) {
    access().then(function (answer) {
      if (!node || el('emp_items')) return;
      node.insertAdjacentHTML('beforeend', '<span class="emp-add">' + entryHtml('emp_items', '🧾', 'Pay items', answer, 'EMP001-B17') + '</span>');
      if (answer.ok && el('emp_items')) el('emp_items').onclick = function () { openItems(answer.items); };
    });
  }

  /* ── pay details: read ── */
  function openPay(person) {
    form = { step: 0, pay: null, person: person };
    host().sheet(titleHtml(person) + '<div class="loadwrap"><span class="spin"></span> ' + safe(spoken('Loading')) + '</div>');
    host().call('GET', '/api/people/' + encodeURIComponent(person.id) + '/pay').then(
      function (answer) {
        if (!answer.available) return host().sheet(titleHtml(person) + '<p class="sub" data-testid="pay-unavailable">' + safe(answer.said || spoken('Pay details cannot be saved yet.')) + '</p>' + backHtml());
        form.pay = answer.pay;
        payView();
      },
      function (failure) { host().sheet(titleHtml(person) + refusalHtml(failure) + backHtml()); wireBack(); }
    );
  }
  function titleHtml(person) {
    return '<h2 data-testid="pay-name">' + safe(person.name) + '</h2><div class="sub">' + safe(spoken('Pay details')) + '</div>';
  }
  function backHtml() {
    return '<p><button data-cbsid="EMP001-B18" type="button" class="act quiet" id="pay_back" data-testid="pay-back">' + safe(spoken('Back')) + '</button></p>';
  }
  function wireBack() {
    if (el('pay_back')) el('pay_back').onclick = function () { host().openPerson(form.person.id); };
  }
  /** a minor-unit rate in the shops currency: the unit move is CBMoneys, the painting fmtMoneys */
  function rateWords(minor, basis, cur) {
    var dash = '\u2014';
    if (!cur || !root.CBMoney) return dash; /* no currency, no figure: a minor-unit number is never shown as a major one */
    return root.fmtMoney(root.CBMoney.toMajor(Number(minor), cur), cur) + ' ' + spoken(PER_WORD[basis] || EMPTY);
  }
  /** the currency of a kept rate: the api own rate_currency when it sends one, else the shop currency (the one shop-currency helper, the pack of the country) */
  function rateCurrency(kept) {
    return (kept && kept.rate_currency) || currency();
  }
  function bankLine(bank) {
    if (!bank) return spoken('No bank account kept');
    return safe(root.bankCodeWord(country())[0]) + ' ' + safe(bank.routing_masked) + ' · ' + safe(spoken('Account')) + ' ' + safe(bank.account_masked);
  }
  /** one kept fact: its name on the left, its value on the right */
  function fact(testid, label, shown) {
    return '<div data-testid="' + testid + '"><span class="sub">' + safe(spoken(label)) + '</span><span>' + shown + '</span></div>';
  }
  function dayOf(iso) {
    return safe(root.CBPayRun && root.CBPayRun.dayWords ? root.CBPayRun.dayWords(iso) : iso);
  }
  function factLines(kept) {
    var words = root.CBPayWords.payrollWords(country());
    return Object.keys(kept.pack || {}).filter(function (key) { return words[key]; }).map(function (key) {
      var value = kept.pack[key];
      var shown = value === true ? spoken('Yes') : value === false ? spoken('No') : safe(value);
      return fact('pay-fact-' + safe(key), words[key], shown);
    }).join(EMPTY);
  }
  function keptHtml(kept) {
    var when = safe(spoken(FREQ_WORD[kept.frequency])) + ', ' + safe(spoken('from')) + ' ' + dayOf(kept.start_date) + (kept.end_date ? ' ' + safe(spoken('to')) + ' ' + dayOf(kept.end_date) : EMPTY);
    return '<div class="pay-facts" data-testid="pay-view">' + fact('pay-rate', BASIS_WORD[kept.pay_basis], safe(rateWords(kept.rate_minor, kept.pay_basis, rateCurrency(kept)))) + fact('pay-when', 'Paid', when) +
      fact('pay-bank', 'Bank', bankLine(kept.bank)) + (kept.fund_name ? fact('pay-fund', 'Fund', safe(kept.fund_name) + (kept.fund_ref ? ', ' + safe(kept.fund_ref) : EMPTY)) : EMPTY) + factLines(kept) + '</div>';
  }
  function payView() {
    var kept = form.pay;
    var body = !kept ? '<p class="sub" data-testid="pay-none">' + safe(spoken('No pay details kept for this person yet.')) + '</p>' : keptHtml(kept);
    host().sheet(titleHtml(form.person) + body + '<div id="pay_out" class="emp-out" role="status" data-testid="pay-out"></div><p>' +
      '<button data-cbsid="EMP001-B19" type="button" class="act" id="pay_change" data-testid="pay-change">' + safe(spoken(kept ? 'Change' : 'Add pay details')) + '</button> ' +
      '<button data-cbsid="EMP001-B18" type="button" class="act quiet" id="pay_back" data-testid="pay-back">' + safe(spoken('Back')) + '</button></p>');
    wireBack();
    el('pay_change').onclick = function () { form.step = 0; payForm(); };
  }

  /* ── pay details: the stepped edit (one question group per step, guess first) ── */
  /** one labelled control: the label, then the controls own markup (each controls markup carries its register code) */
  function field(id, label, html) {
    return '<label class="sub" for="' + id + '">' + safe(spoken(label)) + '</label>' + html;
  }
  function option(value, now, text) {
    return '<option value="' + safe(value) + '"' + (value === now ? SELECTED : EMPTY) + '>' + safe(spoken(text)) + '</option>';
  }
  function majorOf(kept) {
    var cur = rateCurrency(kept);
    return kept && cur && root.CBMoney && Number.isSafeInteger(kept.rate_minor) ? String(root.CBMoney.toMajor(Number(kept.rate_minor), cur)) : EMPTY;
  }
  function stepPay(kept) {
    var basis = (kept && kept.pay_basis) || 'salary';
    var basisBox = '<select data-cbsid="EMP001-S03" id="pay_basis" class="inp" data-testid="pay-basis">' + option('salary', basis, 'Salary') + option('hourly', basis, 'Hourly') + '</select>';
    var rateBox = '<input data-cbsid="EMP001-I08" id="pay_rate" class="inp" inputmode="decimal" data-testid="pay-rate-in" value="' + safe(majorOf(kept)) + '">';
    return field('pay_basis', 'How are they paid?', basisBox) + field('pay_rate', 'Rate (a year for salary, an hour for hourly)', rateBox);
  }
  function stepWhen(kept) {
    var freq = (kept && kept.frequency) || 'fortnightly';
    var freqOptions = Object.keys(FREQ_WORD).map(function (key) { return option(key, freq, FREQ_WORD[key]); }).join(EMPTY);
    var freqBox = '<select data-cbsid="EMP001-S04" id="pay_freq" class="inp" data-testid="pay-freq">' + freqOptions + '</select>';
    var startBox = '<input data-cbsid="EMP001-I09" id="pay_start" class="inp" type="date" data-cbdate data-testid="pay-start" value="' + safe((kept && kept.start_date) || EMPTY) + '">';
    var endBox = '<input data-cbsid="EMP001-I10" id="pay_end" class="inp" type="date" data-cbdate data-testid="pay-end" value="' + safe((kept && kept.end_date) || EMPTY) + '">';
    return field('pay_freq', 'How often are they paid?', freqBox) + field('pay_start', 'Pay starts on', startBox) + field('pay_end', 'Last pay day (leave empty while they work)', endBox);
  }
  function stepBank(kept) {
    var note = kept && kept.bank ? '<p class="sub" data-testid="pay-bank-kept">' + bankLine(kept.bank) + ' · ' + safe(spoken('Type both numbers to replace it.')) + '</p>' : EMPTY;
    var routingBox = '<input data-cbsid="EMP001-I11" id="pay_routing" class="inp" autocomplete="off" data-testid="pay-routing">';
    var accountBox = '<input data-cbsid="EMP001-I12" id="pay_account" class="inp" autocomplete="off" data-testid="pay-account">';
    var fundBox = '<input data-cbsid="EMP001-I13" id="pay_fund" class="inp" data-testid="pay-fund-in" value="' + safe((kept && kept.fund_name) || EMPTY) + '">';
    var refBox = '<input data-cbsid="EMP001-I14" id="pay_fundref" class="inp" data-testid="pay-fundref" value="' + safe((kept && kept.fund_ref) || EMPTY) + '">';
    return note + field('pay_routing', root.bankCodeWord(country())[0], routingBox) + field('pay_account', 'Account number', accountBox) + field('pay_fund', 'Fund name', fundBox) + field('pay_fundref', 'Member number at the fund', refBox);
  }
  /** one country fact as its control: a tick for a flag, a text box for a value (the api judges the value) */
  function factBox(key, value) {
    var named = ' id="pay_fact_' + safe(key) + '" data-testid="pay-fact-in-' + safe(key) + '"';
    if (typeof value === 'boolean') return '<input data-cbsid="EMP001-I15" type="checkbox"' + named + (value ? CHECKED : EMPTY) + '>';
    return '<input data-cbsid="EMP001-I16" class="inp"' + named + ' value="' + safe(value) + '">';
  }
  function stepFacts(kept) {
    var words = root.CBPayWords.payrollWords(country());
    var keys = Object.keys((kept && kept.pack) || {}).filter(function (key) { return words[key]; });
    if (!keys.length) return '<p class="sub" data-testid="pay-facts-later">' + safe(spoken("The pay facts of the country can be set after the first save.")) + '</p>';
    return keys.map(function (key) { return '<p>' + field('pay_fact_' + key, words[key], factBox(key, kept.pack[key])) + '</p>'; }).join(EMPTY);
  }
  var STEP_VIEW = { pay: [stepPay, 'Pay'], when: [stepWhen, 'When'], bank: [stepBank, 'Bank and fund'], facts: [stepFacts, 'Country facts'] };
  function payForm() {
    var name = STEPS[form.step], last = form.step === STEPS.length - 1;
    var prevWord = spoken(form.step ? 'Back' : 'Cancel'), nextWord = spoken(last ? 'Save' : 'Next');
    host().sheet(titleHtml(form.person) + '<p class="sub" data-testid="pay-step">' + safe(spoken('Step') + ' ' + (form.step + 1) + '/' + STEPS.length + ' · ' + spoken(STEP_VIEW[name][1])) + '</p>' +
      '<div data-testid="pay-form">' + STEP_VIEW[name][0](form.pay) + '</div><div id="pay_out" class="emp-out" role="status" data-testid="pay-out"></div><p>' +
      '<button data-cbsid="EMP001-B20" type="button" class="act quiet" id="pay_prev" data-testid="pay-prev">' + safe(prevWord) + '</button> ' +
      '<button data-cbsid="EMP001-B21" type="button" class="act" id="pay_next" data-testid="pay-next">' + safe(nextWord) + '</button></p>');
    el('pay_prev').onclick = function () { keepStep(); if (form.step) { form.step -= 1; payForm(); } else payView(); };
    el('pay_next').onclick = function () { keepStep(); if (!last) { form.step += 1; payForm(); } else save(el('pay_next')); };
  }

  /* what was typed is kept across steps in form.typed, so Back loses nothing */
  function keepStep() {
    form.typed = form.typed || {};
    root.document.querySelectorAll('#emp_sheet [data-testid="pay-form"] input, #emp_sheet [data-testid="pay-form"] select').forEach(function (input) {
      form.typed[input.id] = input.type === 'checkbox' ? input.checked : input.value;
    });
  }
  /** the value typed for a control, or `fallback` when its step was never opened */
  function typedOr(id, fallback) {
    return form.typed && form.typed[id] !== undefined ? form.typed[id] : fallback;
  }
  /** the rate typed in major units → whole minor units, or { refuse } in words (no tax, no maths: one unit move) */
  function rateMinor(text, cur) {
    if (!/^\d{1,12}(\.\d{1,3})?$/.test(String(text).trim())) return { refuse: spoken('The rate is a number such as 85000 or 38.50.') };
    if (!cur || !root.CBMoney) return { refuse: spoken("We cannot tell the currency of your shop yet, so the rate cannot be saved.") };
    return { minor: root.CBMoney.toMinor(Number(text), cur) };
  }
  /** only what the person changed → { body } or { refuse } (the api keeps the rest; a bank goes only when both numbers are typed) */
  function changedFields() {
    var kept = form.pay || {}, body = {};
    var plain = [['pay_basis', 'pay_basis', kept.pay_basis], ['pay_freq', 'frequency', kept.frequency], ['pay_start', 'start_date', kept.start_date], ['pay_end', 'end_date', kept.end_date || null]];
    plain.forEach(function (row) {
      var now = typedOr(row[0], row[2] === null ? EMPTY : row[2]) || (row[1] === 'end_date' ? null : row[2]);
      if (now !== row[2]) body[row[1]] = now;
    });
    var shownText = majorOf(kept), typedText = typedOr('pay_rate', shownText);
    if (typedText === shownText) return bankAndFund(body, kept); /* the rate was not touched: nothing to convert or send */
    var minor = rateMinor(typedText, rateCurrency(kept));
    if (minor.refuse) return { refuse: minor.refuse };
    body.rate_minor = minor.minor;
    return bankAndFund(body, kept);
  }
  /** the bank typed, if any → a refusal sentence, or empty (both numbers or neither; they are sent only when both are typed) */
  function bankPart(body) {
    var routing = String(typedOr('pay_routing', EMPTY)).trim(), account = String(typedOr('pay_account', EMPTY)).trim();
    if (!routing && !account) return EMPTY;
    if (!routing || !account) return spoken('Type both bank numbers, or neither.');
    body.bank = { routing: routing, account: account };
    return EMPTY;
  }
  /** the fund fields that differ from what is kept */
  function fundPart(body, kept) {
    var fund = typedOr('pay_fund', kept.fund_name || EMPTY) || null, ref = typedOr('pay_fundref', kept.fund_ref || EMPTY) || null;
    if (fund !== (kept.fund_name || null)) body.fund_name = fund;
    if (ref !== (kept.fund_ref || null)) body.fund_ref = ref;
  }
  /** the country facts that differ from what is kept (a flag stays a true or false) */
  function factsPart(body, kept) {
    var changed = {};
    Object.keys(kept.pack || {}).forEach(function (key) {
      var now = typedOr('pay_fact_' + key, kept.pack[key]);
      if (now !== kept.pack[key]) changed[key] = typeof kept.pack[key] === 'boolean' ? !!now : now;
    });
    if (Object.keys(changed).length) body.pack = changed;
  }
  function bankAndFund(body, kept) {
    var refused = bankPart(body);
    if (refused) return { refuse: refused };
    fundPart(body, kept);
    factsPart(body, kept);
    return Object.keys(body).length ? { body: body } : { refuse: spoken('Nothing was changed.') };
  }
  function save(button) {
    var change = changedFields();
    if (change.refuse) { el('pay_out').textContent = change.refuse; return; }
    root.CBAction.run(button, function () { return host().call('PUT', '/api/people/' + encodeURIComponent(form.person.id) + '/pay', change.body); }, {
      key: 'pay-save',
      done: spoken('Saved.'),
      onFail: function (words, failure) { el('pay_out').innerHTML = refusalHtml(failure); },
      outcome: function (answer) { form.pay = answer.pay; form.typed = null; payView(); }
    });
  }

  /* ── pay items: the shops list, each on or off and renamed ── */
  function itemRow(item) {
    var key = safe(item.item_key), inUse = spoken('In use'), nameWord = spoken('Name'), saveWord = spoken('Save');
    var on = '<input data-cbsid="EMP001-I17" type="checkbox" id="pi_on_' + key + '"' + (item.enabled ? CHECKED : EMPTY) + '>';
    var name = '<input data-cbsid="EMP001-I18" class="inp" id="pi_name_' + key + '" value="' + safe(item.label) + '" aria-label="' + safe(nameWord) + '">';
    var save = '<button data-cbsid="EMP001-B22" type="button" class="act quiet" id="pi_save_' + key + '" data-testid="pay-item-save-' + key + '">' + safe(saveWord) + '</button>';
    return '<li class="pay-item" data-testid="pay-item-' + key + '"><label class="sub">' + on + ' ' + safe(inUse) + '</label>' + name + '<span class="sub">' + safe(spoken(ROLE_WORD[item.ledger_role] || EMPTY)) + '</span>' + save + '</li>';
  }
  function openItems(items) {
    host().sheet('<h2>' + safe(spoken('Pay items')) + '</h2><p class="sub">' + safe(spoken('The kinds of pay your shop uses. Switch one off or rename it.')) + '</p><ul class="pay-items" data-testid="pay-items">' + items.map(itemRow).join(EMPTY) + '</ul><div id="pi_out" class="emp-out" role="status" data-testid="pay-items-out"></div>');
    items.forEach(function (item) {
      el('pi_save_' + item.item_key).onclick = function () { saveItem(item, el('pi_save_' + item.item_key)); };
    });
  }
  function saveItem(item, button) {
    var body = { enabled: el('pi_on_' + item.item_key).checked, label: el('pi_name_' + item.item_key).value.trim() };
    root.CBAction.run(button, function () { return host().call('PUT', '/api/people/pay-items/' + encodeURIComponent(item.item_key), body); }, {
      key: 'pay-item-' + item.item_key,
      done: spoken('Saved.'),
      onFail: function (words, failure) { el('pi_out').innerHTML = refusalHtml(failure, 'pay-items-refusal'); },
      outcome: function (answer) { seat = null; Object.assign(item, answer.item); }
    });
  }

  root.CBPayDetails = { wire: wire, bar: bar, paidBy: paidBy, refusalHtml: refusalHtml, rateWords: rateWords, rateCurrency: rateCurrency };
})(typeof window !== 'undefined' ? window : globalThis);
