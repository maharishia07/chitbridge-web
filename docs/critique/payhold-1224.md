# Critique · payhold-1224 (cb-finance, 24 Dec 2026): the Pay sheet offers held (disputed) money as an advance

(a) What the brief assumes, checked against the code (web develop f3d880226, api develop f45a6ac6c)
- "payOpenTotal prefills the party's whole balance_minor": TRUE (`public/app/cap-books.js:1018`). The same figure is handed in by the CRM doors (`cap-crm.js:1173`, `cap-crm-record.js:1246`), so all three doors open with held money in the box.
- "nothing takes off the held bills, the rest falls to the advance sentence": TRUE (`cap-books.js:1405` payLeftSaid: amount less what the Apply boxes hold).
- "api #2117 leaves the held bill out and disables its box": TRUE (`lib/books-payment-advice.js` partyItems → `books-rail-held.heldPayableRows`; proposal row `disputed: true, apply_minor: 0`).
- "the read may lack the figure": HALF TRUE. The preview already answers `apply_minor` (what the asked amount settles on the bills not held): asked with the dues balance it IS what is payable now (Quillfield 0, Tallowood 110000). What it lacks: the held part as a figure with its bill numbers, and a question. `lib/books.js:853` openFor compares W1/W2 with `open_minor`, which counts the held bills, so 880.00 against a party whose only bill is held raises no warning and Record stays live; at Record payIntent sends allocate 'none' (every Apply box 0), so the server asks nothing either.

(b) Conflicts with standing rules and constructs
- One calculation: the prefill becomes the server's `apply_minor` of the opening question; nothing is subtracted in the browser. The held sentence reads one new server key, `held { minor, bills, words }`, built from the proposal's own rows (the engine's one flag).
- The server's may/why, a sentence the client branches on ships with a code: W1 `nothing_owed` and W2 `excess` keep their codes (the band and the acknowledge path already branch on them); only what "open" means (the bills not held) and the words (the dispute named) change.
- Contract: `held` is one additive key on POST /payments/preview, listed in api docs/contracts/web-api.json with `also_optional` so the web's stand-ins stay valid; a cost-blind payer gets it as null (dues-view allowlist, unchanged: fail closed).
- File-size rows: `cap-books.js` and api `lib/books.js` may not grow: new api code lives in `lib/books-pay-held.js`; the web change is line for line.
- Other areas: `lib/books-rail-held.js` (cb-rail) and the CRM doors (cb-crm) are NOT edited; the CRM doors are fixed through payOpen, which they call.

(c) Simpler way
- Web only (prefill from apply_minor) fixes the opening figure with no api change, but leaves the typed 880.00 a silent advance and makes the browser add up the held rows. Rejected: the question must be the server's (it also guards POST /payments).

(d) Risks
- W1/W2 now compare with the bills NOT held, on both sides: a customer whose invoice the shop itself marked disputed (books Hold) and who pays more than the rest is now asked (was silent). Tests that pin W1/W2 with a disputed bill are run on a box before the push.
- The opening read: when the dues row says part is disputed the box waits for the server's answer (one read, then one more for the payable amount); with nothing disputed it opens filled at once, as today.
- Twin landing: api first (the key and the question), web after; the web works against the old api (prefill right, no held sentence).

(e) VERDICT: BUILD WITH CHANGES · the prefill reads the preview's existing `apply_minor` (no new prefill figure) · api adds `held` and asks W1/W2 against the bills not held · CRM doors fixed through payOpen, their files untouched.
