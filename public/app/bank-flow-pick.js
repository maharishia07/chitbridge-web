/* app/bank-flow-pick.js — step 2 of the Bank flow: every line that is ready to go into the books, with a tick, "Select all", money in and money out of the ticked ones, and one Accept (FIN-264, the auditor's words 27 Dec).
 * OWNS      bflPickHtml (the block) · bflPickRows (which lines) · bflPickSums (in and out of the ticked) · bflTick · bflTickAll · bflAccept
 * CALLED BY bank-flow.js (step 2); tests e2e/bank-flow-live.cjs
 * FLOW      the statement's ready lines ──▶ ticks ──▶ Accept n ──▶ the same confirm and run as the Needs you tab (bank-bulk.js bulkRun) ──▶ the books are read again
 * ⭐ NOTHING NEW IS WORKED OUT OR POSTED HERE: ready = bulkWillPost, suspicious = the payee window's own flags (never ticked here), posting = bulkRun. The two totals are sums of the ticked lines' own minor amounts.
 *   Books and difference are NOT projected: they are read again after Accept.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (adds entries through the existing run)
 */
'use strict';
const BFL_PICK = { key: '', on: {} };
/** the lines of the month not in the books yet: { item, ready, held } — held = the payee window would hold it back (same amount twice in a day, or far above usual) */
function bflPickRows(month) {
  const sheet = typeof bulkSheet === 'function' ? bulkSheet() : null;
  if (!sheet || !sheet.ctl) return [];
  const view = sheet.ctl.view(), results = view.results || {};
  const open = (view.items || []).filter((item) => item && item.line && item.state !== 'closed' && !(results[item.key] && (results[item.key].ok || results[item.key].same)));
  const out = open.filter((item) => item.line.debit_minor > 0), latest = out.map((item) => String(item.line.date || '')).sort().pop() || '';
  const flags = typeof bgpFlags === 'function' ? bgpFlags(out, latest, out) : {};
  return open.filter((item) => String(item.line.date || '').startsWith(month))
    .map((item) => ({ item, ready: bulkWillPost(item), held: (flags[item.key] || []).some((flag) => BGW_HOLDS.indexOf(flag.code) >= 0) }))
    .sort((a, b) => String(a.item.line.date).localeCompare(String(b.item.line.date)));
}
const bflPickable = (row) => row.ready && !row.held;
/** money in and money out of the lines given (their own minor amounts, one statement = one currency) */
function bflPickSums(rows) {
  return rows.reduce((sum, row) => ({ in: sum.in + (row.item.line.credit_minor || 0), out: sum.out + (row.item.line.debit_minor || 0) }), { in: 0, out: 0 }); /* sum-ok: the ticked statement lines' own amounts */
}
function bflPickAccount(row) {
  const code = (row.item.event && row.item.event.class) || '';
  return code && typeof bgbAccountName === 'function' ? bgbAccountName(bulkChart(), code) || code : '';
}
function bflPickHtml(account, month) {
  const key = account.code + '|' + month;
  if (BFL_PICK.key !== key) Object.assign(BFL_PICK, { key, on: {} });
  const rows = bflPickRows(month);
  if (!rows.length) return '';
  const can = rows.filter(bflPickable), ticked = can.filter((row) => BFL_PICK.on[row.item.key]), sums = bflPickSums(ticked), money = (minor) => bkstE(bkMoney(minor, bulkCurrency()));
  const line = (row) => {
    const item = row.item, off = bflPickable(row) ? '' : ' disabled', words = bkstE(item.line.narration || '');
    const why = row.held ? tx('Suspicious: open the payee') : row.ready ? bflPickAccount(row) : tx('Needs an answer');
    return '<tr data-testid="bank-flow-line"><td><input type="checkbox" data-cbsid="CMP005" data-testid="bank-flow-tick" data-key="' + bkstE(item.key) + '" aria-label="' + words + '"' + off + (ticked.indexOf(row) >= 0 ? ' checked' : '') + ' onchange="bflTick(this.dataset.key,this.checked)"></td><td>' + bkstE(bkDate(item.line.date)) +
      '</td><td>' + words + '</td><td class="num">' + (item.line.credit_minor > 0 ? money(item.line.credit_minor) : '') + '</td><td class="num">' + (item.line.debit_minor > 0 ? money(item.line.debit_minor) : '') + '</td><td>' + bkstE(why) + '</td></tr>';
  };
  const press = (on, testid, words) => '<button type="button" data-cbsid="CMP005" class="bks-btn" data-testid="' + testid + '" onclick="bflTickAll(' + on + ')">' + bkstE(words) + '</button>';
  return '<section class="bfl-pick" data-testid="bank-flow-pick"><div class="bfl-tools">' + press(true, 'bank-flow-all', tx('Select all')) + press(false, 'bank-flow-none', tx('Select none')) + '</div>' +
    '<div class="bfl-scroll"><table class="bfl-table"><thead><tr><th></th><th>' + bkstE(tx('Date')) + '</th><th>' + bkstE(tx('Bank transaction')) + '</th><th class="num">' + bkstE(tx('Money in')) + '</th><th class="num">' + bkstE(tx('Money out')) + '</th><th>' + bkstE(tx('Account')) + '</th></tr></thead><tbody>' + rows.map(line).join('') + '</tbody></table></div>' +
    '<div class="bfl-foot"><span data-testid="bank-flow-picked">' + bkstE(txf('{n} of {total} selected', { n: ticked.length, total: rows.length })) + '</span><span data-testid="bank-flow-in">' + bkstE(tx('Money in')) + ' <b>' + money(sums.in) + '</b></span><span data-testid="bank-flow-out">' + bkstE(tx('Money out')) + ' <b>' + money(sums.out) + '</b></span>' +
    '<button type="button" data-cbsid="CMP005" class="bkp-pri" data-testid="bank-flow-accept"' + (ticked.length && !bulkSheet().posting ? '' : ' disabled') + ' onclick="bflAccept()">' + bkstE(ticked.length ? txf('Accept {count}', { count: ticked.length }) : tx('Accept')) + '</button></div></section>';
}
function bflTick(key, on) {
  if (on) BFL_PICK.on[key] = true;
  else delete BFL_PICK.on[key];
  bankStmtPaint();
}
function bflTickAll(on) {
  BFL_PICK.on = on ? Object.fromEntries(bflPickRows(BANK_HUB.month).filter(bflPickable).map((row) => [row.item.key, true])) : {};
  bankStmtPaint();
}
/** the same question and the same run as the Needs you tab's Add; the books are read again when the run ends */
function bflAccept() {
  const keys = bflPickRows(BANK_HUB.month).filter((row) => bflPickable(row) && BFL_PICK.on[row.item.key]).map((row) => row.item.key);
  if (!keys.length || bulkSheet().posting || (typeof bghMayAct === 'function' && !bghMayAct()) || typeof confirmAsk !== 'function') return;
  if (bulkAskFirst(bflAccept)) return;
  const body = '<p>' + bkstE(txn('Adds {count} line, each as its own entry.', 'Adds {count} lines, each as its own entry.', keys.length, {})) + '</p>';
  confirmAsk(tx('Add these lines?'), body, tx('Yes, add them'), () => {
    BFL_PICK.on = {};
    return bulkRun(keys);
  });
}
if (typeof module !== 'undefined') module.exports = { bflPickSums, bflPickable };
