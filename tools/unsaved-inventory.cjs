#!/usr/bin/env node
'use strict';
/* tools/unsaved-inventory.cjs - the command line of the unsaved-leave measure; the scanner and the numbers are in e2e/lib/unsaved-inventory.cjs.
 * OWNS      the arguments only: --json FILE, --md FILE, --baseline, --summary
 * CALLED BY by hand and by the docs feed toolset/coverage/unsaved-feed.cjs (docs repo)
 * FLOW      node tools/unsaved-inventory.cjs [--json F] [--md F] [--baseline] [--summary] ──▶ e2e/lib/unsaved-inventory.cjs main(argv)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * OWNER     cb-ux-locale
 */
require('../e2e/lib/unsaved-inventory.cjs').main(process.argv);
