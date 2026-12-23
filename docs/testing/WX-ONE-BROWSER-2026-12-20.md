# WX · one browser, one shop (e2e/one-person.cjs) · 20 Dec 2026

Found while reworking e2e/one-person.cjs (web #1377). Area: security / one-browser. Owner: cb-security. Each row is red in the walk and listed in e2e/known-lines.json until fixed. Review by 15 Jan 2027.

| id | what the person sees | root cause (read in the code) | walk lines |
|---|---|---|---|
| OB-1 | A co-assist of the SAME shop signs in on another tab; the owner's tab 2, which had just taken the browser over, is covered with "signed in as another shop" | public/app/device-id.js remembers the shop the page loaded with (shop.mine); the in-place take-over writes cb_sess in tab 2 with no storage event for itself, so the next same-shop write reads as another shop (SEC-85) | 5 · same shop, second person |
| OB-2 | On the one Home, another shop's open tab or unsent counter bills: no "close first" row, no counter notice, no facts (the Home sits on "Still loading") | index.html open_(): closeFirst and noticePaint write straight into SHELL.slots.alerts, then pairPaint() calls alertDrop('till-paired') (F-49, 21 Nov), whose alertsPaint() rewrites the slot from ALERTS (empty) and wipes them. Not a test race: the slot exists at mount (shell.js:1590) | 9 (three lines), 11a (three lines) |
| OB-3 (low) | After "start with a clean browser" a cb-shell-v8 cache is still there | one-person.js clearOut deletes caches then unregisters the service worker, but an unregistered worker keeps controlling the open page until it closes, and its network-first fetch re-fills the cache. Static shell only (v8 never caches the api) | 10 · no cache left |
| OB-4 (undiagnosed) | In a second browser context, after B signs in over A's counter with 2 unsent bills, till.html opened with A's key does not drain the queue to the stand-in (0 sent) | not read yet: either the vendored till page does not boot in that context on the runner (the test waits 30 s for refresh/S) or the drain has a real fault. Needs a look on a SIT box by the counter owner | 11e (two lines) |

Fix hints (not done here): OB-2 route the two rows through alert_ (or alertsPaint must keep rows it did not write); OB-3 unregister first, delete caches after, or have the worker skip put() when it has no registration.
