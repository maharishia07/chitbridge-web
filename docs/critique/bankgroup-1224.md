# Critique before build: bankgroup-1224 (cb-finance, 24 Dec 2026)

Three faults on Bank > Needs you > Group by Payee > an open group (seen on sit-grund, Demo Courier Services).

## (a) What the brief assumes, checked against the code
1. CARRY-OVER: true. `GROUP_BOARD.account` and `.kind` are set by `bgbSet` and never cleared: not by `bgbToggle` (bank-group-board.js:85), not by `bgbRun` (:167), not by `bgbView` (:81).
2. GUESS NOT IN THE BOX: true, and worse. `bgbAnswerHtml` (:119) shows `GROUP_BOARD.account || group.guess` as selected but the state stays empty, so a guess that IS a chart role looks chosen while Accept stays dead. The header prints the raw key (`group.guess`, :57).
3. "The account already carries its tax treatment": PARTLY true. The only per-account source is the pack's `bank.charge_classes` (role + kind; AU: bank_account_fees input_taxed, bank_charges taxable; engine/tax.js). Other expense classes carry none. The single-line flow suggests the kind from the line's words (`CBBankEntry.suggestTaxKind`, bank-preview-line.js:263).
4. The engine's guess for ACCOUNT KEEPING FEE is `bank_charges` (bank-recon.js debitWordSuggestion_, the plain charge words win before `chargeWordOf_`), while the pack's own table (`CBBankEntry.chargeClass`) says bank_account_fees, input-taxed. Pre-filling the raw guess and following its account would preselect Taxable on a bank account fee: the same wrong claim, now suggested by us.
5. "Purchase words in the pack": false. `tax.supplyKinds` rows carry `name` and `short` only, and `CBBankEntry.taxKinds` hands out `name`. No pack has purchase words.

## (b) Conflicts with standing rules
None with one calculation: nothing here computes; the entries and tax stay the engine's (`resolveMany`), the confirm keeps the per-line tax sum. The confirm body and the one runner are unchanged (pinned by e2e/bank-group-board.test.cjs).

## (c) Simpler way
One suggestion reader in bank-groups.js (beside `bgpGuessOf`), called when a group opens; the board keeps its two fields. No new file, no new control, no new state store.

## (d) Risks
Money: a pre-filled answer makes Accept one press away, so the suggestion must be the pack's (chargeClass first), named in words above Accept, and still pass the existing confirm. calendar-1224 (#1473, after Sunday) edits the same reset lines in the board: it rebases on this. calsplit-1224 owns the line rows: not touched.

## (e) VERDICT: BUILD WITH CHANGES
- The group's suggestion is the pack's charge class when every line agrees (the engine's ONE reader), else the controller's guess; the tax kind is the charge class's, else the words' suggestion, else the account's own kind when the pack gives one. Lines that disagree: nothing chosen.
- The tax-kind words are NOT changed (the pack has no purchase words): handed to cb-country / engines.
- The engine guess order (item 4) is handed to engines; this PR does not edit vendored engine files.
