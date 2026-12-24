#!/usr/bin/env node
/* screen-read-accounts.cjs - the Accounts views of the screen column (MNT-43 screen log): cb-accounts.cjs's own stand-in and views, stopped after a figure or name
   served by the stand-in is read off each. A file of its own so the exit code, which the screen log credits a read by, is about these reads only.
   RUN on a box (toolset/sit-box-run.sh e2e); no api, no database.
   OWNER cb-qa. */
// @type: system
'use strict';
process.env.CBA_SCREENS_ONLY = '1';
require('./cb-accounts.cjs');
