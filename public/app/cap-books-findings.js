/* app/cap-books-findings.js — CB ACCOUNTS · WHAT STANDS OUT (the owner, 25 Dec 2026): one read-only box at the top of How we are doing, four checks the books already make, each a press to the list that holds them.
 * OWNS      ovFindProfit · ovFindTaxLabel · OV_FIND_WORDS · ovFindMay · ovFindBillsPage · ovFindSupplier · ovFindAccount · ovFindBank · ovFindBoxHtml · ovFindingsPaint · ovFindGoDues · ovFindGoBank
 * CALLED BY cap-books-overview.js ovPaint (one line, when this file is there) · accounts.html late group "overview" · tests/books-form-switch.test.cjs
 * FLOW      supplier bills: booksDuesLoad → bkNeedsSum('pay') (the server's counts and overdue total) · bank lines: the bank page's Needs you lines → bgwFlags (the payments window's reader) ('dup', 'high') · press → the Payables list with that
 *           header chip pressed, or the payee's payments window on Suspicious
 * ⭐ NOTHING IS WORKED OUT HERE: no new rule, no sum, nothing asked of a new door, nothing stored. A check that could not be made is said as "not looked at here", never as nothing found.
 * CARD      26-reporting-mis-and-bi/charts
 * ID        BKS026
 * OWNER     cb-reports
 * RISK      ui (reads only; behind bookForm('findings'), off leaves the page as it was)
 */
'use strict';
var OV_FIND_WORDS = {
  dup: 'Possible duplicate payment',
  high: 'Much higher than usual for that payee',
  no_tax_invoice: 'Supplier bills with no tax invoice',
  overdue: 'Late supplier bills'
};
var OV_FIND_WAIT_MS = 100, OV_FIND_TRIES = 80;
/** the supplier side of the one Dues read (cap-books-needs.js owns the reasons): counts as the server sent them; looked false when there is no answer */
function ovFindSupplier() {
  if (!BK.duesRaw || !BK.duesRaw.needs || !(Date.now() - BK.duesAt < 30000)) return { looked: false, rows: [] }; /* never read, or the read just asked for failed: an old answer is not a look */
  var sum = bkNeedsSum('pay'), rows = [];
  if (sum.no_tax_invoice) rows.push({ kind: 'no_tax_invoice', count: sum.no_tax_invoice, total: null });
  if (sum.overdue) rows.push({ kind: 'overdue', count: sum.overdue, total: sum.overdue_minor });
  return { looked: true, rows: rows };
}
/** the account of the statement whose lines this page has read, or null: asked of the bank page's own test, not of the tab that is open (leaving the Bank closes the account) */
function ovFindAccount() {
  if (typeof bghPrimed !== 'function' || typeof bgwFlags !== 'function' || typeof bkshStatementAccount !== 'function') return null;
  var account = bkshStatementAccount();
  return account.code && bghPrimed(account) ? account : null;
}
/** the waiting statement lines the bank page holds, read with its own two rules; looked false when no statement's lines are loaded */
function ovFindBank() {
  var account = ovFindAccount();
  if (!account) return { looked: false, rows: [] };
  var later = bghLater(account), waiting = [].concat.apply([], bghGroups().needs.map(function (one) { return one.items; })).filter(function (item) { return !later.has(item.ref); }); /* the bank page's own Needs you */
  var lines = waiting.filter(bulkEligible);
  var flags = bgwFlags({ items: lines }); /* the ONE reader of held lines: the payments window's own, over its two rules (BGW_HOLDS) */
  var rows = BGW_HOLDS.map(function (code) {
    var payees = new Map(), count = 0;
    lines.forEach(function (item) {
      if (!(flags[item.key] || []).some(function (flag) { return flag.code === code; })) return;
      var words = bgpWordsOf(item);
      count += 1; /* sum-ok: a count of lines */
      payees.set(words, (payees.get(words) || 0) + 1); /* sum-ok: a count of lines */
    });
    return { kind: code, count: count, payees: Array.from(payees) };
  });
  /* a press lands on the account's Needs you tab, which draws lines only for a statement that was kept (bank-hub-tabs.js): one that was only read here gets no press */
  var held = typeof bhtNewestFile === 'function' && bkhAccountByCode(account.code);
  var kept = !!held && !!bhtNewestFile(held) && ovFindMay('bank');
  return { looked: true, rows: rows.filter(function (row) { return row.count; }).map(function (row) { return Object.assign(row, { kept: kept }); }) };
}
/** one press: a button with the words of where it goes */
function ovFindPress(code, testid, act, words) {
  return '<button type="button" class="bks-btn" data-cbsid="' + code + '" data-testid="' + testid + '" data-find="' + esc(act) + '" onclick="ovFindPressed(this)">' + esc(words) + '</button>';
}
/** one finding: the words (a bank one says the payee, or how many payees), how many, the total where the server already has one, and its one press. Several payees: the press opens the Needs you list, which holds all of them */
function ovFindRowHtml(row, written) {
  var bank = !!row.payees;
  var many = bank ? txn('{count} line', '{count} lines', row.count) : txn('{count} bill', '{count} bills', row.count);
  var total = row.total != null ? ' · <b data-testid="ov-find-total">' + esc(written(row.total)) + '</b>' : '';
  var payeeWords = '', press = '';
  if (bank) {
    var onlyPayee = row.payees.length === 1 ? row.payees[0][0] : '';
    payeeWords = row.payees.length > 1 ? txf('{count} payees', { count: row.payees.length }) : onlyPayee;
    press = row.kept ? ovFindPress('BKS026-B15', 'ov-find-open-' + row.kind, 'bank|' + onlyPayee, tx('Show the payments')) : '<small>' + esc(tx('This statement was not kept: see the lines in the Bank')) + '</small>';
  } else if (ovFindBillsPage()) press = ovFindPress('BKS026-B14', 'ov-find-open-' + row.kind, 'dues|' + row.kind, tx('Show the bills'));
  return '<li data-testid="ov-find-' + row.kind + '"><span class="ov-find-w">' + esc(tx(OV_FIND_WORDS[row.kind])) + (payeeWords ? ' <small>· ' + esc(payeeWords) + '</small>' : '') + '</span><span class="ov-find-n">' + esc(many) + total + '</span><span class="ov-find-go">' + press + '</span></li>';
}
/** the whole box from the two reads */
function ovFindBoxHtml(supplier, bank, written) {
  var rows = bank.rows.concat(supplier.rows), notes = '';
  if (!bank.looked) notes += '<p data-testid="ov-find-nobank">' + esc(tx('Bank statement lines: not looked at here')) + (ovFindMay('bank') ? ' ' + ovFindPress('BKS026-B16', 'ov-find-bank', 'open-bank', tx('Open the bank')) : '') + '</p>';
  if (!supplier.looked) notes += '<p data-testid="ov-find-nodues">' + esc(tx(ovFindBillsPage() ? 'Supplier bills: not looked at here (could not be read)' : 'Supplier bills: not looked at here')) + '</p>';
  if (!rows.length && bank.looked && supplier.looked) return '<p class="hint" data-testid="ov-find-none">' + esc(tx('Nothing stands out')) + '</p>'; /* one quiet line, no box */
  return '<style>.ov-find{border:1px solid var(--line-3,#d8ccb0);border-radius:8px;padding:8px 12px;margin:0 0 10px;color:var(--ink,#2a2418)}.ov-find h3{margin:0 0 4px;font:600 var(--fs-3,17px) var(--sans,sans-serif)}' +
    '.ov-find ul{list-style:none;margin:0;padding:0}.ov-find li{display:flex;gap:8px 14px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--line-3,#d8ccb0)}.ov-find-w{flex:1 1 220px}.ov-find-w small{color:var(--muted,#6f6450)}.ov-find p{margin:6px 0 0;font-size:var(--fs-1,12px);color:var(--muted,#6f6450)}</style>' +
    '<h3>' + esc(tx('What stands out')) + '</h3>' + (rows.length ? '<ul>' + rows.map(function (row) { return ovFindRowHtml(row, written); }).join('') + '</ul>' : '') + notes;
}
/** called by the overview's paint: the box is put first on the page, then filled when the Dues read is in */
function ovFindingsPaint(main) {
  if (typeof bookForm !== 'function' || !bookForm('findings') || !main) return Promise.resolve();
  var box = document.createElement('section');
  box.className = 'ov-find';
  box.setAttribute('data-testid', 'ov-findings');
  box.innerHTML = '<p>' + esc(tx('Looking…')) + '</p>';
  main.insertBefore(box, main.firstChild);
  return Promise.resolve(ovFindBillsPage() ? booksDuesLoad() : null).then(function () { /* a seat with neither list (the auditor) does not ask: the server would refuse, aloud, each time */
    var currency = (BK.duesRaw && BK.duesRaw.currency) || bkCur();
    box.innerHTML = ovFindBoxHtml(ovFindSupplier(), ovFindBank(), function (minor) { return bkMoney(minor, currency); });
    if (box.querySelector('[data-testid="ov-find-none"]')) box.className = ''; /* nothing found: no empty box */
  });
}
/** wait, a little at a time, for a thing the next screen draws */
function ovFindWhen(found, then, tries) {
  var thing = found();
  if (thing) return then(thing);
  if (tries < OV_FIND_TRIES) setTimeout(function () { ovFindWhen(found, then, tries + 1); }, OV_FIND_WAIT_MS); /* sum-ok: a count of tries */
}
/** does this seat's menu have the page: the one list the page itself navigates by (an acting seat's is cut by books-acting.js keepTabs), so no press leads nowhere */
function ovFindMay(tab) {
  return typeof MENU_VIEWS === 'undefined' || MENU_VIEWS.some(function (view) { return view[0] === tab; });
}
/** the list that holds the supplier bills for this seat: Payables, else Dues (both sides, the adviser's), else none (an auditor) */
function ovFindBillsPage() {
  return ovFindMay('payables') ? 'payables' : ovFindMay('dues') ? 'dues' : '';
}
/** that list, with the header chip of this reason pressed (the list's own control; where customers are late too, the overdue chip names its side) */
function ovFindGoDues(kind) {
  var page = ovFindBillsPage(), side = page === 'payables' ? 'pay' : null;
  location.hash = '#' + page;
  if (typeof placeOn === 'function' && placeOn('duesrow')) { /* the one-line Dues page narrows by its own Filter, not by a chip */
    return ovFindWhen(function () { return document.querySelector('[data-testid="duesrow-filter-' + kind + '"]'); }, function (choice) { choice.click(); }, 0); /* the top line's Filter: its own choice pressed */
  }
  var chipNow = function () {
    if (BK.duesSide !== side) return null;
    return document.querySelector('[data-testid="needs-head-' + kind + '-supplier"]') || document.querySelector('[data-testid="needs-head-' + kind + '"]');
  };
  ovFindWhen(chipNow, function (chip) {
    if (chip.getAttribute('aria-pressed') !== 'true') chip.click();
  }, 0);
}
/** the Bank page, its account on Needs you (the card's own door), this payee's payments window, its Suspicious filter (the window's own control) */
function ovFindGoBank(words) {
  var account = ovFindAccount();
  if (!account) return;
  location.hash = '#bank';
  ovFindWhen(function () {
    if (document.getElementById('ov_main') || typeof bankHubOpen !== 'function' || !bkhAccountByCode(account.code)) return null; /* the Bank page is not on yet */
    if (typeof bnoOpenFromList === 'function' && bnoOpenFromList(account.code)) return 'one-screen'; /* that page is the answer: there are no groups to wait for */
    if (String(BANK_HUB.acct) !== String(account.code) || BANK_HUB.tab !== 'needs') bankHubOpen(account.code, 'needs', ''); /* again if the Bank's own first paint put it back to the cards */
    return document.querySelector('[data-testid="bank-groups"]');
  }, function (found) {
    if (!words || found === 'one-screen') return;
    if (GROUP_BOARD.view !== 'payee') bgbView('payee');
    bgwOpen(words);
    ovFindWhen(function () { return document.querySelector('[data-testid="bank-group-show"][data-show="suspicious"]'); }, function (filter) { filter.click(); }, 0);
  }, 0);
}
/* ── LW25-16 and LW25-17: two things on the same page, behind the same part (off = as it was) ── */
/** the profit picture with a loss said: the P&L month chart's own part (columns from the 0 line, every figure on its bar, the word Loss), or null with the part off */
function ovFindProfit(points, currency, width) {
  if (typeof bookForm !== 'function' || !bookForm('findings') || !CBDraw.inside || !points.length) return null;
  var at = function (key) { return points.filter(function (point) { return point.key === key; })[0] || {}; };
  var look = CBDraw.inside.signLooks(points.map(function (point) { return point.key; }), function (key) { return at(key).value; });
  return {
    valueLabels: 'inside', width: width, colourOf: look.colourOf, lineColour: look.lineColour, side: look.side(),
    fmt: function (minor) { return bkMoney(minor, currency); },
    noteOf: function (key) {
      var side = look.wordOf(key) ? tx(look.wordOf(key)) : '';
      return [side, at(key).hatch ? tx('so far') : ''].filter(Boolean).join(' ');
    }
  };
}
/** the tax tile's label with its quarter, the return's own name as the server sends it */
function ovFindTaxLabel(word, taxLine) {
  return typeof bookForm === 'function' && bookForm('findings') && taxLine.period_label ? word + ' · ' + taxLine.period_label : word;
}
/** every press of the box goes through here */
function ovFindPressed(button) {
  var act = button.getAttribute('data-find'), cut = act.indexOf('|'), where = act.slice(0, cut), what = act.slice(cut + 1); /* sum-ok: a place in a word */
  if (where === 'dues') return ovFindGoDues(what);
  if (where === 'bank') return ovFindGoBank(what);
  location.hash = '#bank';
}
if (typeof module !== 'undefined') module.exports = { ovFindBillsPage, ovFindProfit, ovFindTaxLabel, ovFindBoxHtml, ovFindSupplier, ovFindBank, ovFindingsPaint };
