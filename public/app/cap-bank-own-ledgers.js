/* cap-bank-own-ledgers.js - the shop's OWN expense and income ledgers, as the Bank line's answers list wants them (bank flow row 40, 16 Dec 2026)
 * ID        BKS014 (the Bank page; no control of its own)
 * OWNER     cb-finance
 * RISK      money (a list only: nothing is posted here; the engine composes the entry from the one the owner picks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNS      bkshOwnLedgers: the ledgers of the chart with no pack role (moved in, or added) whose nature is expense or income, each with the name of the group it sits under
 * CALLED BY cap-bank-sheet.js bkshOwnAccounts (the one list the engine reads as own_accounts); loaded before it by accounts.html
 * FLOW      the page's chart (bkshBook().accts) -> keep the active, role-less, non-group ledgers of an expense or income nature (and not under a group of the other nature) -> { code, name, kind, group_name }
 */
'use strict';
/** bank flow row 40: the shop's OWN expense and income ledgers (no pack role: moved in or added), each with the name of the group it sits under; the engine lists them as answers (bank-entry own_accounts kind) */
function bkshOwnLedgers() {
  const accts = bkshBook().accts || [], groupName = {}, groupNature = {};
  accts.forEach((item) => { if (item.is_group) { groupName[String(item.code)] = item.name; groupNature[String(item.code)] = item.nature; } });
  return accts.filter((item) => !item.is_group && item.active !== false && !item.role && (item.nature === 'expense' || item.nature === 'income') && (!groupNature[String(item.parent_code)] || groupNature[String(item.parent_code)] === item.nature)) /* a ledger under a tax or equity group is not a cost or an income of the business */
    .map((item) => ({ code: String(item.code), name: item.name, kind: item.nature, group_name: groupName[String(item.parent_code)] || '' }));
}
