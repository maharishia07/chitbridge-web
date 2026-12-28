/* app/cap-bank-own-ledgers.js — the shop's OWN expense and income ledgers, as the Bank line's answers list wants them (bank flow row 40, 16 Dec 2026)
 * OWNS      bkshOwnAccounts (the bank ledgers besides this statement's, then the ones below) · bkshOwnLedgers: the ledgers of the chart with no pack role (moved in, or added) whose nature is expense or income, each with the name of the group it sits under
 * CALLED BY cap-bank-sheet.js, through bkshOwnAccounts (the one list the engine reads as own_accounts); loaded before it by accounts.html
 * FLOW      the page's chart (bkshBook().accts) -> keep the active, role-less, non-group ledgers of an expense or income nature (and not under a group of the other nature) -> { code, name, kind, group_name }
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS015
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
/** bank flow row 40: the shop's OWN expense and income ledgers (no pack role: moved in or added), each with the name of the group it sits under; the engine lists them as answers (bank-entry own_accounts kind) */
function bkshOwnLedgers() {
  const accts = bkshBook().accts || [], groupName = {}, groupNature = {};
  accts.forEach((item) => { if (item.is_group) { groupName[String(item.code)] = item.name; groupNature[String(item.code)] = item.nature; } });
  return accts.filter((item) => !item.is_group && item.active !== false && !item.role && (item.nature === 'expense' || item.nature === 'income') && (!groupNature[String(item.parent_code)] || groupNature[String(item.parent_code)] === item.nature)) /* a ledger under a tax or equity group is not a cost or an income of the business */
    .map((item) => ({ code: String(item.code), name: item.name, kind: item.nature, group_name: groupName[String(item.parent_code)] || '' }));
}
/** the shop's own bank-group ledgers other than this statement's (a savings account it added): the 'moved between my own accounts' answer may name them; the engine knows the pack's own already */
function bkshOwnAccounts() {
  const own = String(bkshStatementAccount().code || bkshBook().acct);
  return bkbBanks(bkshBook().accts || []).filter((item) => String(item.code) !== own).map((item) => ({ code: String(item.code), name: item.name })).concat(bkshOwnLedgers());
}
