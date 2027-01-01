/* public/app/cap-settings-pay.js — CB Settings › Account › Pay runs: who approves a pay run, and the read-only facts behind it (PPL-59).
 * ID        ACC002
 * OWNER     cb-people
 * RISK      privacy (payroll is personal data; the api answers the owner only and re-checks every write)
 * OWNS      the Pay runs card: two rows (pay_run_owner_approves and pay_frequency, each written through CBSettings.policyRun, the ONE policy write), the next pay day (read-only, the server's), the three accounts a pay run posts to and the pack version, as plain read-only lines; nothing is computed here
 * CALLED BY public/app/cap-settings-provider.js (CBSettingsPay.mount, in the Account section, under the Lock PIN card); loaded by public/app/cap-settings-provider.js (mountPay)
 * FLOW      mount() ──▶ GET /api/entities/policy (policyGet; its owner-only `pay` key, absent for a staff seat: no card) ──▶ the card ──▶ the switch ──▶ CBSettings.policyRun ──▶ PATCH /api/entities/policy ──▶ the card is read again
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * Host globals: api · CBSettings · ui.select · ui.action · esc · tx.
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
  /** the two rows of the card: each is ONE policy flag, its select and its Save (written through the one policy write); the codes are the register's */
  var ROWS = [
    { flag: 'pay_run_owner_approves', id: 'sx_pay_flag', test: 'sx-pay-flag', save: 'sx_pay_save', saveTest: 'sx-pay-save', mount: 'ACC002-U41', saveMount: 'ACC002-U43', def: 'off', label: 'Pay runs need your OK', ask: 'Change who approves pay runs?', options: [['off', 'No: the bookkeeper posts them'], ['on', 'Yes: they wait for your OK']], says: { off: 'A pay run your bookkeeper saves goes straight into the books.', on: 'A pay run your bookkeeper saves waits for your OK. Only you see its names and pay.' } },
    { flag: 'pay_frequency', id: 'sx_pay_freq', test: 'sx-pay-freq', save: 'sx_pay_freq_save', saveTest: 'sx-pay-freq-save', mount: 'ACC002-U42', saveMount: 'ACC002-U44', def: 'unset', label: 'How often you pay', ask: 'Change how often you pay?', options: [['unset', 'Not set'], ['weekly', 'Weekly'], ['fortnightly', 'Every two weeks'], ['monthly', 'Monthly']] }
  ];
  /** what the chosen value means, in words under its select; a row with nothing to explain says nothing */
  function meaning(row, value) {
    return row.says ? words(row.says[value]) : '';
  }
  /** one row: the shared select (the painted value kept in data-orig) and its shared Save, hidden until the choice differs */
  function rowHtml(row, current) {
    var now = row.options.some(function (one) { return one[0] === current; }) ? current : row.def;
    var select = root.ui.select({ mount: row.mount, id: row.id, testid: row.test, label: row.label, value: now, data: { orig: now }, options: row.options.map(function (one) { return { value: one[0], label: one[1], words: true }; }) });
    var save = root.ui.action('save', { mount: row.saveMount, object: 'pay setting', effect: 'commit', confirmedBy: 'page', hidden: true, id: row.save, testid: row.saveTest });
    return '<div class="sx-row">' + select + ' ' + save + (row.says ? '<p class="sx-help" id="' + row.id + '_says" data-testid="' + row.test + '-says">' + root.esc(meaning(row, now)) + '</p>' : '') + '</div>';
  }
  /** the next pay day, as the server worked it out, in the page's own date format; nothing at all when the server sent none (no frequency, or no pay run yet) */
  function nextHtml(day) {
    if (!day) return '';
    var shown = root.CBLocale && root.CBLocale.date ? root.CBLocale.date(Date.parse(day + 'T00:00:00Z'), { day: 'numeric', month: 'short', year: 'numeric' }) : day;
    return '<p class="sx-help" data-testid="sx-pay-next">' + root.esc(words('Next pay day:') + ' ' + shown) + '</p>';
  }
  /** the whole card: the two rows, the next pay day and the facts */
  function cardHtml(found) {
    return (
      ROWS.map(function (row) { return rowHtml(row, found.flags[row.flag]); }).join('') + nextHtml(found.next_pay_date) + factsHtml(found)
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
  function onSave(row, select, save) {
    root.CBSettings.policyRun(save, row.flag, select.value, words(row.ask), {
      onFail: function (why) {
        sayOut(why, true);
      },
      outcome: function () {
        sayOut('Saved.');
        paint();
      }
    });
  }
  /** each Save shows only when its choice differs from the painted one */
  function wire() {
    ROWS.forEach(function (row) {
      var select = byId(row.id),
        save = byId(row.save);
      select.onchange = function () {
        save.style.display = select.value === select.getAttribute('data-orig') ? 'none' : '';
        var said = byId(row.id + '_says');
        if (said) said.textContent = meaning(row, select.value);
      };
      save.onclick = function () {
        onSave(row, select, save);
      };
    });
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
      host.innerHTML = cardHtml({ flags: answer.flags || {}, accounts: answer.pay.accounts, pack_version: answer.pay.pack_version, next_pay_date: answer.pay.next_pay_date });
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
