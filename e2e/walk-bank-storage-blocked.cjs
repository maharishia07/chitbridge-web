#!/usr/bin/env node
/**
 * e2e/walk-bank-storage-blocked.cjs — THE BANK SCREEN WITH BROWSER STORAGE THROWING (STORE-READ, 20 Dec 2026).
 * Runs the first part of walk-bank-rec.cjs (a statement loaded, its lines classified) with every saved-choice read throwing, as a
 * private-mode browser does: the screen must show its lines, not a blank. Run it as this file under NODE_PATH=e2e/node_modules.
 */
'use strict';
process.env.STORAGE_THROWS = '1';
require('./walk-bank-rec.cjs');
