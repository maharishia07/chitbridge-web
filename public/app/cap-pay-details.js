/* public/app/cap-pay-details.js — a person's PAY DETAILS and the shop's PAY ITEMS: the People sheet's "Pay details" row, the People bar's "Pay items" button (PPL-53 slice 1).
 * ID        EMP001 (the People screen's codes B15 to B29, I08 to I17, S03 to S05)
 * OWNER     cb-people
 * RISK      privacy (what a person is paid; the api answers the owner and the in-house accountant only and re-checks every write)
 * OWNS      the seat probe (access) · the Pay details sheet: read view then a stepped edit (payView · payForm · changedFields · save) · the Pay items sheet (itemsView · saveItem) · refusalHtml (the one place a refusal is painted, with data-cb-error-code)
 * CALLED BY public/app/cap-employees.js (openPerson and paintBar call CBPayDetails.wire / .bar); loaded by public/employees.html after cap-employees.js
 * FLOW      sheet opens ──▶ access() = GET /api/people/pay-items (no person data) ──▶ the row is drawn open, or greyed with the server's sentence ──▶ press ──▶ GET /api/people/:id/pay ──▶ view ──▶ Change ──▶ four steps ──▶ PUT /api/people/:id/pay (only the fields changed) ──▶ view
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * Nothing is calculated here: the rate is shown and sent as the whole minor units the api keeps (CBMoney.toMinor / toMajor, the one unit move); no PAYG, net, super or sacrifice figure is drawn.
 * ⭐ NO TAX FILE NUMBER: no field takes one and no label asks for one. The api refuses a TFN-shaped value (PAY_TFN_REFUSED) and its sentence is painted as it came.
 * ⭐ THE COUNTRY'S WORDS are the pack's (helpers.js PACK_WORDS payFacts, packWord): this file types no country's name for a fact. Only the facts the api sent back under `pack` are drawn.
 * ⭐ THE BANK IS WRITE-ONLY: the api's last-four tails are shown; the two numbers are never prefilled, and are sent only when both are typed.
 * Host globals: CBEmployees.inPlace (call · sheet · actRow · openPerson) · CBMoney · packWord · bankCodeWord · fmtMoney · esc · tx · CBAction · CBAvatar.
 */
(function (root) {
  'use strict';
  var STEPS = ['pay', 'when', 'bank', 'facts'];
  var BASIS_WORD = { salary: 'Salary', hourly: 'Hourly' };
  var PER_WORD = { salary: 'a year', hourly: 'an hour' };
  var FREQ_WORD = { weekly: 'Every week', fortnightly: 'Every two weeks', monthly: 'Every month' };
  var ROLE_WORD = { wages: 'Counts as wages', wages_payable: 'Owed to staff, not tax withheld', super_payable: 'Owed on to the fund' };
  var seat = null; /* the one probe answer, read once per page */
  var form = { step: 0, pay: null, person: null };

  function T(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  function esc(text) {
    return root.esc(text);
  }
  function host() {
    return root.CBEmployees.inPlace;
  }
  function el(id) {
    return root.document.getElementById(id);
  }
  function country() {
    return (root.CBAvatar && root.CBAvatar.shopCountry && root.CBAvatar.shopCountry()) || '';
  }
  /** the shop's currency (the pack's own); '' when it cannot be told yet */
  function currency() {
    var pack = root.shopReg && root.shopReg(country());
    return (pack && pack.currency) || '';
  }

  /* ── the one refusal painter: the api's own sentence and its code, stamped for the error register ── */
  function refusalHtml(failure, testid) {
    var code = (failure && failure.code) || 'PAY_DETAILS_FAILED';
    var words = (failure && failure.status && failure.status < 500 && failure.message) || T('That did not go through. Try again.');
    return '<p class="sub" role="alert" data-cb-error-code="' + esc(code) + '" data-testid="' + (testid || 'pay-refusal') + '">' + esc(words) + '</p>';
  }

  /* ── who may: one probe that reads no person ── */
  function access() {
    if (!seat) {
      seat = host().call('GET', '/api/people/pay-items').then(
        function (answer) { return { ok: true, items: answer.items || [] }; },
        function (failure) { seat = null; return { ok: false, why: failure.status === 403 ? failure.message : T('Pay details cannot be read just now.'), failure: failure }; }
      );
    }
    return seat;
  }
  /** the entry row of the person sheet and the Pay items button, each open or greyed with the server's sentence */
  function entryHtml(id, icon, label, answer, code) {
    return host().actRow(id, icon, T(label), answer.ok ? { ok: true } : { ok: false, why: answer.why }, '', code);
  }
  function wire(person) {
    var acts = root.document.querySelector('#emp_sheet .emp-acts');
    if (!acts) return;
    access().then(function (answer) {
      if (!el('emp_sheet') || el('emp_pay')) return;
      acts.insertAdjacentHTML('beforeend', entryHtml('emp_pay', '💵', 'Pay details', answer, 'EMP001-B15'));
      if (answer.ok && el('emp_pay')) el('emp_pay').onclick = function () { openPay(person); };
    });
  }
  function bar(node) {
    access().then(function (answer) {
      if (!node || el('emp_items')) return;
      node.insertAdjacentHTML('beforeend', '<span class="emp-add">' + entryHtml('emp_items', '🧾', 'Pay items', answer, 'EMP001-B16') + '</span>');
      if (answer.ok && el('emp_items')) el('emp_items').onclick = function () { openItems(answer.items); };
    });
  }

  /* ── pay details: read ── */
  function openPay(person) {
    form = { step: 0, pay: null, person: person };
    host().sheet(titleHtml(person) + '<div class="loadwrap"><span class="spin"></span> ' + esc(T('Loading')) + '</div>');
    host().call('GET', '/api/people/' + encodeURIComponent(person.id) + '/pay').then(
      function (answer) {
        if (!answer.available) return host().sheet(titleHtml(person) + '<p class="sub" data-testid="pay-unavailable">' + esc(answer.said || T('Pay details cannot be saved yet.')) + '</p>' + backHtml());
        form.pay = answer.pay;
        payView();
      },
      function (failure) { host().sheet(titleHtml(person) + refusalHtml(failure) + backHtml()); wireBack(); }
    );
  }
  function titleHtml(person) {
    return '<h2 data-testid="pay-name">' + esc(person.name) + '</h2><div class="sub">' + esc(T('Pay details')) + '</div>';
  }
  function backHtml() {
    return '<p><button data-cbsid="EMP001-B17" type="button" class="act quiet" id="pay_back" data-testid="pay-back">' + esc(T('Back')) + '</button></p>';
  }
  function wireBack() {
    if (el('pay_back')) el('pay_back').onclick = function () { host().openPerson(form.person.id); };
  }
  /** a minor-unit rate in the shop's currency: the unit move is CBMoney's, the painting fmtMoney's */
  function rateWords(minor, basis) {
    var cur = currency();
    var major = cur && root.CBMoney ? root.CBMoney.toMajor(Number(minor), cur) : Number(minor);
    return root.fmtMoney(major, cur || undefined) + ' ' + T(PER_WORD[basis] || '');
  }
  function bankLine(bank) {
    if (!bank) return T('No bank account kept');
    return esc(root.bankCodeWord(country())[0]) + ' ' + esc(bank.routing_masked) + ' · ' + esc(T('Account')) + ' ' + esc(bank.account_masked);
  }
  function factLines(pay) {
    var words = root.packWord('payFacts', country()) || {};
    return Object.keys(pay.pack || {}).filter(function (key) { return words[key]; }).map(function (key) {
      var value = pay.pack[key];
      var shown = value === true ? T('Yes') : value === false ? T('No') : esc(value);
      return '<li data-testid="pay-fact-' + esc(key) + '"><span>' + esc(T(words[key])) + '</span> · ' + shown + '</li>';
    }).join('');
  }
  function payView() {
    var pay = form.pay;
    var body = !pay
      ? '<p class="sub" data-testid="pay-none">' + esc(T('No pay details kept for this person yet.')) + '</p>'
      : '<ul class="sx-count" data-testid="pay-view">' +
        '<li data-testid="pay-rate">' + esc(T(BASIS_WORD[pay.pay_basis])) + ' · ' + esc(rateWords(pay.rate_minor, pay.pay_basis)) + '</li>' +
        '<li data-testid="pay-when">' + esc(T(FREQ_WORD[pay.frequency])) + ' · ' + esc(T('from')) + ' ' + esc(pay.start_date) + (pay.end_date ? ' ' + esc(T('to')) + ' ' + esc(pay.end_date) : '') + '</li>' +
        '<li data-testid="pay-bank">' + bankLine(pay.bank) + '</li>' +
        (pay.fund_name ? '<li data-testid="pay-fund">' + esc(pay.fund_name) + (pay.fund_ref ? ' · ' + esc(pay.fund_ref) : '') + '</li>' : '') +
        factLines(pay) + '</ul>';
    host().sheet(titleHtml(form.person) + body + '<div id="pay_out" class="emp-out" role="status" data-testid="pay-out"></div><p>' +
      '<button data-cbsid="EMP001-B18" type="button" class="act" id="pay_change" data-testid="pay-change">' + esc(T(pay ? 'Change' : 'Add pay details')) + '</button> ' +
      '<button data-cbsid="EMP001-B17" type="button" class="act quiet" id="pay_back" data-testid="pay-back">' + esc(T('Back')) + '</button></p>');
    wireBack();
    el('pay_change').onclick = function () { form.step = 0; payForm(); };
  }

  /* ── pay details: the stepped edit (one question group per step, guess first) ── */
  function field(id, code, label, html) {
    return '<label class="sub" for="' + id + '">' + esc(T(label)) + '</label>' + html.replace('<input', '<input data-cbsid="' + code + '"').replace('<select', '<select data-cbsid="' + code + '"');
  }
  function option(value, now, text) {
    return '<option value="' + esc(value) + '"' + (value === now ? ' selected' : '') + '>' + esc(T(text)) + '</option>';
  }
  function majorOf(pay) {
    var cur = currency();
    return pay && cur && root.CBMoney ? String(root.CBMoney.toMajor(Number(pay.rate_minor), cur)) : '';
  }
  function stepPay(pay) {
    var basis = (pay && pay.pay_basis) || 'salary';
    return field('pay_basis', 'EMP001-S03', 'How are they paid?', '<select id="pay_basis" class="inp" data-testid="pay-basis">' + option('salary', basis, 'Salary') + option('hourly', basis, 'Hourly') + '</select>') +
      field('pay_rate', 'EMP001-I08', 'Rate (a year for salary, an hour for hourly)', '<input id="pay_rate" class="inp" inputmode="decimal" data-testid="pay-rate-in" value="' + esc(majorOf(pay)) + '">');
  }
  function stepWhen(pay) {
    var freq = (pay && pay.frequency) || 'fortnightly';
    return field('pay_freq', 'EMP001-S04', 'How often are they paid?', '<select id="pay_freq" class="inp" data-testid="pay-freq">' + Object.keys(FREQ_WORD).map(function (key) { return option(key, freq, FREQ_WORD[key]); }).join('') + '</select>') +
      field('pay_start', 'EMP001-I09', 'Pay starts on', '<input id="pay_start" class="inp" type="date" data-testid="pay-start" value="' + esc((pay && pay.start_date) || '') + '">') +
      field('pay_end', 'EMP001-I10', 'Last pay day (leave empty while they work)', '<input id="pay_end" class="inp" type="date" data-testid="pay-end" value="' + esc((pay && pay.end_date) || '') + '">');
  }
  function stepBank(pay) {
    var kept = pay && pay.bank ? '<p class="sub" data-testid="pay-bank-kept">' + bankLine(pay.bank) + ' · ' + esc(T('Type both numbers to replace it.')) + '</p>' : '';
    return kept + field('pay_routing', 'EMP001-I11', root.bankCodeWord(country())[0], '<input id="pay_routing" class="inp" autocomplete="off" data-testid="pay-routing">') +
      field('pay_account', 'EMP001-I12', 'Account number', '<input id="pay_account" class="inp" autocomplete="off" data-testid="pay-account">') +
      field('pay_fund', 'EMP001-I13', 'Fund name', '<input id="pay_fund" class="inp" data-testid="pay-fund-in" value="' + esc((pay && pay.fund_name) || '') + '">') +
      field('pay_fundref', 'EMP001-I14', 'Member number at the fund', '<input id="pay_fundref" class="inp" data-testid="pay-fundref" value="' + esc((pay && pay.fund_ref) || '') + '">');
  }
  function stepFacts(pay) {
    var words = root.packWord('payFacts', country()) || {};
    var keys = Object.keys((pay && pay.pack) || {}).filter(function (key) { return words[key]; });
    if (!keys.length) return '<p class="sub" data-testid="pay-facts-later">' + esc(T("The country's pay facts can be set after the first save.")) + '</p>';
    return keys.map(function (key, index) {
      var value = pay.pack[key];
      var input = typeof value === 'boolean'
        ? '<input type="checkbox" id="pay_fact_' + esc(key) + '" data-fact="' + esc(key) + '" data-kind="flag"' + (value ? ' checked' : '') + ' data-testid="pay-fact-in-' + esc(key) + '">'
        : '<input class="inp" id="pay_fact_' + esc(key) + '" data-fact="' + esc(key) + '" data-kind="text" value="' + esc(value) + '" data-testid="pay-fact-in-' + esc(key) + '">';
      return '<p>' + field('pay_fact_' + key, index === 0 ? 'EMP001-I15' : 'EMP001-I16', words[key], input) + '</p>';
    }).join('');
  }
  var STEP_VIEW = { pay: [stepPay, 'Pay'], when: [stepWhen, 'When'], bank: [stepBank, 'Bank and fund'], facts: [stepFacts, 'Country facts'] };
  function payForm() {
    var name = STEPS[form.step], last = form.step === STEPS.length - 1;
    host().sheet(titleHtml(form.person) + '<p class="sub" data-testid="pay-step">' + esc(T('Step') + ' ' + (form.step + 1) + '/' + STEPS.length + ' · ' + T(STEP_VIEW[name][1])) + '</p>' +
      '<div data-testid="pay-form">' + STEP_VIEW[name][0](form.pay) + '</div><div id="pay_out" class="emp-out" role="status" data-testid="pay-out"></div><p>' +
      '<button data-cbsid="EMP001-B19" type="button" class="act quiet" id="pay_prev" data-testid="pay-prev">' + esc(T(form.step ? 'Back' : 'Cancel')) + '</button> ' +
      '<button data-cbsid="EMP001-B20" type="button" class="act" id="pay_next" data-testid="pay-next">' + esc(T(last ? 'Save' : 'Next')) + '</button></p>');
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
  function rateMinor(text) {
    var cur = currency();
    if (!/^\d{1,12}(\.\d{1,3})?$/.test(String(text).trim())) return { refuse: T('The rate is a number such as 85000 or 38.50.') };
    if (!cur || !root.CBMoney) return { refuse: T("We cannot tell your shop's currency yet, so the rate cannot be saved.") };
    return { minor: root.CBMoney.toMinor(Number(text), cur) };
  }
  /** only what the person changed → { body } or { refuse } (the api keeps the rest; a bank goes only when both numbers are typed) */
  function changedFields() {
    var pay = form.pay || {}, body = {}, pack = {};
    var basis = typedOr('pay_basis', pay.pay_basis), freq = typedOr('pay_freq', pay.frequency), start = typedOr('pay_start', pay.start_date);
    var rate = typedOr('pay_rate', majorOf(pay));
    if (basis !== pay.pay_basis) body.pay_basis = basis;
    if (freq !== pay.frequency) body.frequency = freq;
    if (start !== pay.start_date) body.start_date = start;
    var end = typedOr('pay_end', pay.end_date || '') || null;
    if (end !== (pay.end_date || null)) body.end_date = end;
    var minor = rateMinor(rate);
    if (minor.refuse) return { refuse: minor.refuse };
    if (minor.minor !== Number(pay.rate_minor)) body.rate_minor = minor.minor;
    return bankAndFund(body, pack, pay);
  }
  function bankAndFund(body, pack, pay) {
    var routing = String(typedOr('pay_routing', '')).trim(), account = String(typedOr('pay_account', '')).trim();
    if (routing || account) {
      if (!routing || !account) return { refuse: T('Type both bank numbers, or neither.') };
      body.bank = { routing: routing, account: account };
    }
    var fund = typedOr('pay_fund', pay.fund_name || '') || null, ref = typedOr('pay_fundref', pay.fund_ref || '') || null;
    if (fund !== (pay.fund_name || null)) body.fund_name = fund;
    if (ref !== (pay.fund_ref || null)) body.fund_ref = ref;
    Object.keys(pay.pack || {}).forEach(function (key) {
      var now = typedOr('pay_fact_' + key, pay.pack[key]);
      if (now !== pay.pack[key]) pack[key] = typeof pay.pack[key] === 'boolean' ? !!now : now;
    });
    if (Object.keys(pack).length) body.pack = pack;
    return Object.keys(body).length ? { body: body } : { refuse: T('Nothing was changed.') };
  }
  function save(button) {
    var change = changedFields();
    if (change.refuse) { el('pay_out').textContent = change.refuse; return; }
    root.CBAction.run(button, function () { return host().call('PUT', '/api/people/' + encodeURIComponent(form.person.id) + '/pay', change.body); }, {
      key: 'pay-save',
      done: T('Saved.'),
      onFail: function (words, failure) { el('pay_out').innerHTML = refusalHtml(failure); },
      outcome: function (answer) { form.pay = answer.pay; form.typed = null; payView(); }
    });
  }

  /* ── pay items: the shop's list, each on or off and renamed ── */
  function itemRow(item) {
    return '<li class="emp-act" data-testid="pay-item-' + esc(item.item_key) + '"><label class="sub"><input type="checkbox" data-cbsid="EMP001-I17" id="pi_on_' + esc(item.item_key) + '"' + (item.enabled ? ' checked' : '') + '> ' + esc(T('In use')) + '</label> ' +
      '<input class="inp" data-cbsid="EMP001-I17" id="pi_name_' + esc(item.item_key) + '" value="' + esc(item.label) + '" style="max-width:200px" aria-label="' + esc(T('Name')) + '"> ' +
      '<span class="sub">' + esc(T(ROLE_WORD[item.ledger_role] || '')) + '</span> ' +
      '<button data-cbsid="EMP001-B21" type="button" class="act quiet" id="pi_save_' + esc(item.item_key) + '" data-testid="pay-item-save-' + esc(item.item_key) + '">' + esc(T('Save')) + '</button></li>';
  }
  function openItems(items) {
    host().sheet('<h2>' + esc(T('Pay items')) + '</h2><p class="sub">' + esc(T('The kinds of pay your shop uses. Switch one off or rename it.')) + '</p><ul class="sx-count" style="list-style:none;padding:0" data-testid="pay-items">' + items.map(itemRow).join('') + '</ul><div id="pi_out" class="emp-out" role="status" data-testid="pay-items-out"></div>');
    items.forEach(function (item) {
      el('pi_save_' + item.item_key).onclick = function () { saveItem(item, el('pi_save_' + item.item_key)); };
    });
  }
  function saveItem(item, button) {
    var body = { enabled: el('pi_on_' + item.item_key).checked, label: el('pi_name_' + item.item_key).value.trim() };
    root.CBAction.run(button, function () { return host().call('PUT', '/api/people/pay-items/' + encodeURIComponent(item.item_key), body); }, {
      key: 'pay-item-' + item.item_key,
      done: T('Saved.'),
      onFail: function (words, failure) { el('pi_out').innerHTML = refusalHtml(failure, 'pay-items-refusal'); },
      outcome: function (answer) { seat = null; Object.assign(item, answer.item); }
    });
  }

  root.CBPayDetails = { wire: wire, bar: bar, refusalHtml: refusalHtml };
})(typeof window !== 'undefined' ? window : globalThis);
