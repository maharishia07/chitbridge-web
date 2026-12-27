#!/usr/bin/env node
// @type: system
/**
 * e2e/press-circle-box.cjs - THE ONE LAUNCHER for the auditor-circle press walks on a SIT box (qa lane press-circle-1215).
 * OWNS      the list CIRCLE_WALKS (the existing walks that reach the circle popups and control groups) and nothing else: it runs e2e/run-shard.cjs exactly as CI does
 *           (its preload e2e/lib/ready-manifest.cjs, its NODE_PATH, its slots) narrowed to that list through WALKS_ONLY. The box runner (toolset/sit-box-e2e.sh) can pass a
 *           file but no argument or environment, so the list lives here. Reads: PRESS_ONLY (comma list) narrows it further when the box runner is driven over ssh.
 * CALLED BY by hand on a booked SIT box, through toolset/sit-box-run.sh <box> e2e <ref> e2e/press-circle-box.cjs; never by CI (run-shard takes only walk-* and till-* files).
 * FLOW      env WALKS_ONLY = list -> node e2e/run-shard.cjs 1 1 -> every listed walk once -> the press-<walk>.json files land beside the shots.
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 */
'use strict';
const path = require('path'), { spawnSync } = require('child_process');
const CIRCLE_WALKS = ['walk-held-accept.cjs', 'walk-finance.cjs', 'walk-finance-money.cjs', 'walk-finance-keys.cjs', 'walk-repeat-supply.cjs', 'walk-bank-rec.cjs', 'walk-bank-home-warnings.cjs', 'walk-bank-store.cjs', 'walk-press-rec.cjs'];
const pick = process.env.PRESS_ONLY ? process.env.PRESS_ONLY.split(',').filter(Boolean) : CIRCLE_WALKS;
const r = spawnSync(process.execPath, [path.join(__dirname, 'run-shard.cjs'), '1', '1'], { stdio: 'inherit', env: Object.assign({}, process.env, { WALKS_ONLY: pick.join(',') }) });
process.exit(r.status === null ? 1 : r.status);
