/* e2e/cap-cmdb-way-out.test.cjs: the Configuration register panel (public/app/cap-cmdb.js) has a way out that saves nothing (ACC-466).
 * OWNS      the source proof that the panel's Close button and Escape both end in cmdbSet(false), through the one helper CBSheetKeys.exit
 * CALLED BY node e2e/cap-cmdb-way-out.test.cjs (offline; the browser walk of the panel is e2e/way-out-guard.cjs plus the Bank flow walks)
 * FLOW      read public/app/cap-cmdb.js as text → check the Close control, the Escape registration and its open/close pair
 * CARD      20-settings-governance-and-plan/cmdb
 * MIN walk (the guard e2e/way-out-guard.cjs scans every public file; this file pins the panel's own exit)
 * MIN cream-and-dark-1366-390 (the panel draws with theme tokens var(--card) and var(--line), so dark and 390 follow the theme)
 * MIN aa-contrast (no colour of its own beyond the tokens; the Close button keeps its title)
 * MIN could-not-read-words (storage that could not be written is swallowed: the register still opens)
 * MIN string-layer (the panel's words stay in the page's one string layer)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-cmdb.js'), 'utf8');
let failures = 0;
const check = (ok, what) => {
  console.log((ok ? '  ok   ' : '  FAIL ') + what);
  if (!ok) failures++;
};
check(/title="Close" onclick="cmdbSet\(false\)"/.test(src), 'the panel has a visible Close that saves nothing');
check(/CBSheetKeys\.exit\(/.test(src), 'Escape is registered through the one helper CBSheetKeys.exit');
check(/return !!document\.getElementById\('cbcmdbhost'\)/.test(src), 'the exit knows whether the panel is showing');
check(/close: function \(\) \{ cmdbSet\(false\); \}/.test(src), 'Escape ends in the same cmdbSet(false) as the Close button');
check(/cmdbExitWired/.test(src), 'the exit is registered once per page, not once per opening');
process.exit(failures ? 1 : 0);
