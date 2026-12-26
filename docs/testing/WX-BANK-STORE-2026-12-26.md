# WX · Bank marks walk (e2e/walk-bank-store.cjs), 26 Dec 2026

The walk's stand-in ledger now says on each line whether the bank line made the entry (FIN-239). The contract check then reports one fault. Web develop does not reach this line: its walk sends no `bank_line`. Run on a test server from the walk's own stand-in api.

| id | what is seen | root cause (read in the code) | walk lines |
|---|---|---|---|
| BS-1 | the contract check says the ledger answer sends `lines[].evidence.bank_line` and the contract does not list it | the api sends the key on purpose (lib/books-evidence.js, SRC-1; the ledger's items in lib/bank-rec-log.js) and the web reads it (public/app/cap-bank-line-undo.js, FIN-239); docs/contracts/web-api.json does not name it yet. Ends with api bundle 2 (the contract key) and the next vendor step | lines[].evidence.bank_line: the answer sends it, the contract does not list it |
