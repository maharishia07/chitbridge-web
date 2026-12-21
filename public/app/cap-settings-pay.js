/* public/app/cap-settings-pay.js — CB Settings › Account › Pay runs: who approves a pay run, and the read-only facts behind it (PPL-59).
 * ID        ACC002
 * OWNER     cb-people
 * RISK      privacy (payroll is personal data; the api answers the owner only and re-checks every write)
 * OWNS      the Pay runs card: the one switch (pay_run_owner_approves, written through CBSettings.policyRun, the ONE policy write), the three accounts a pay run posts to and the pack version, as plain read-only lines; nothing is computed here
 * CALLED BY public/app/cap-settings-provider.js (CBSettingsPay.mount, in the Account section, under the Lock PIN card); loaded by public/app/cap-settings-provider.js (mountPay)
 * FLOW      mount() ──▶ GET /api/entities/policy (policyGet; its owner-only `pay` key, absent for a staff seat: no card) ──▶ the card ──▶ the switch ──▶ CBSettings.policyRun ──▶ PATCH /api/entities/policy ──▶ the card is read again
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * Host globals: api · CBSettings · esc · tx.
 */
'use strict';
(function (root) {
  var CARD_ID = 'sx_pay_card';
  /** the string layer: the words through tx when the page has it */
  function words(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  function byId(id) {
    return root.document.getElementById(id);
  }
  /** one read-only fact line: the account's code and name under the words of its job */
  function accountLine(account) {
    var jobs = { wages: 'Wages (cost)', payg_withholding_payable: 'Tax withheld (owed)', wages_payable: 'Net pay (owed)' };
    return '<li data-testid="sx-pay-acc-' + root.esc(account.role) + '"><span>' + root.esc(words(jobs[account.role] || account.role)) + '</span> · ' + root.esc(account.code + ' ' + account.name) + '</li>';
  }
  /** the facts: the accounts a pay run posts to and the tax pack version, or the plain sentence that the books are not on yet */
  function factsHtml(found) {
    var lines = found.accounts.length ? '<ul class="sx-count" data-testid="sx-pay-accounts">' + found.accounts.map(accountLine).join('') + '</ul>' : '<p class="sx-help" data-testid="sx-pay-accounts">' + root.esc(words('The books are not switched on yet, so no pay accounts are chosen.')) + '</p>';
    return lines + '<p class="sx-help" data-testid="sx-pay-pack">' + root.esc(words(found.pack_version ? 'Tax rules in use: version ' + found.pack_version + '.' : 'Tax rules in use: the latest version.')) + '</p>';
  }
  /** the whole card: the switch (a select, like the other rules) and the facts */
  function cardHtml(found) {
    var on = found.pay_run_owner_approves === 'on';
    return (
      '<p class="sx-help">' + root.esc(words('On: a pay run your Bookkeeper saves waits for your OK. Only you see its names and pay.')) + '</p>' +
      '<div class="sx-row"><label for="sx_pay_flag"><span>' + root.esc(words('Pay runs need your OK')) + '</span> <select data-cbsid="ACC002-S06" id="sx_pay_flag" data-testid="sx-pay-flag" data-orig="' + (on ? 'on' : 'off') + '">' +
      '<option value="off"' + (on ? '' : ' selected') + '>' + root.esc(words('Bookkeeper posts')) + '</option><option value="on"' + (on ? ' selected' : '') + '>' + root.esc(words('You OK first')) + '</option></select></label>' +
      ' <button data-cbsid="ACC002-B15" type="button" class="btn gold" id="sx_pay_save" data-testid="sx-pay-save" style="display:none">' + root.esc(words('Save')) + '</button></div>' +
      factsHtml(found)
    );
  }
  /** the line under the card: what happened */
  function sayOut(text, isBad) {
    var out = byId('sx_pay_out');
    if (!out) return;
    out.textContent = text ? words(text) : '';
    out.style.color = isBad ? 'var(--danger,#b00020)' : '';
  }
  /** Save asks first, then writes through the one policy write; the card is read again after */
  function onSave(flag, save) {
    root.CBSettings.policyRun(save, 'pay_run_owner_approves', flag.value, words('Change who approves pay runs?'), {
      onFail: function (why) {
        sayOut(why, true);
      },
      outcome: function () {
        sayOut('Saved.');
        paint();
      }
    });
  }
  /** Save shows only when the choice differs from the painted one */
  function wire() {
    var flag = byId('sx_pay_flag'),
      save = byId('sx_pay_save');
    flag.onchange = function () {
      save.style.display = flag.value === flag.getAttribute('data-orig') ? 'none' : '';
    };
    save.onclick = function () {
      onSave(flag, save);
    };
  }
  /** the card, its heading and its line, removed */
  function dropCard(host) {
    var out = byId('sx_pay_out');
    if (host.previousSibling) host.parentNode.removeChild(host.previousSibling);
    host.parentNode.removeChild(host);
    if (out) out.parentNode.removeChild(out);
  }
  /** read the pay settings and draw the card; a refusal (a staff seat) leaves no card at all */
  function paint() {
    var host = byId(CARD_ID);
    if (!host) return Promise.resolve();
    return Promise.resolve(root.api('policyGet', { query: { with: 'pay' } })).then(function (answer) {
      if (!answer || !answer.pay) return dropCard(host); /* a staff seat's policy read has no `pay` key: nothing of the card shows */
      if (root.CBUnsaved && !host.getAttribute('data-watched')) {
        root.CBUnsaved.watch(host); /* a switch changed and not saved asks first, like every policy row (once per card) */
        host.setAttribute('data-watched', '1');
      }
      host.innerHTML = cardHtml({ pay_run_owner_approves: (answer.flags || {}).pay_run_owner_approves, accounts: answer.pay.accounts, pack_version: answer.pay.pack_version });
      wire();
    }, function () {
      host.innerHTML = '<p class="sx-help" data-testid="sx-pay-unread">' + root.esc(words('Could not read the pay settings. Try again in a moment.')) + '</p>'; /* a failed read says so in words; only a staff seat's answer (no pay key) shows nothing */
    });
  }
  /** put the card under the Lock PIN card (or the Google row), once per paint of the section, then fill it */
  function mount() {
    var anchor = byId('sx_lock_out') || byId('sx_prov_out');
    if (!anchor || byId(CARD_ID) || !root.CBSettings) return Promise.resolve();
    anchor.insertAdjacentHTML('afterend', '<h2 class="sx-h2">' + root.esc(words('Pay runs')) + '</h2><div id="' + CARD_ID + '" data-testid="sx-pay-card"></div><div class="sx-out" id="sx_pay_out" role="status"></div>');
    return paint();
  }
  root.CBSettingsPay = { mount: mount };
})(window);
