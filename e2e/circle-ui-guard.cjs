'use strict';
/* OWNS: stored source guards for the circle UI rules (the owner 5 Dec: "check if the UI is not proper"); each fails when its fix is undone.
   W-40 the shared "Not ready yet" chip is never cut by an ellipsis ·
   W-48 the Add-rate example comes from the shop's own rates, never a fixed rupee example · W-61 a new shop's Start here has one primary and
   not-ready cards sit behind one "Coming soon" line · spacing: one gap scale (--sp-1..6, shell --sh-sp-1..6).
   CALLED BY: CI (node e2e/circle-ui-guard.cjs).  FLOW: read the source files, assert each rule, exit 1 on any failure. */
const fs = require('fs'), path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
let bad = 0;
const check = (name, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) bad++; };
const shell = read('shell.js'), home = read('home2.js'), first = read('home2-first.js'), fx = read('cap-fx.js'); /* the Start here card is drawn by home2-first.js (firstRunHTML moved there, HOME-AFTER-SIGNIN-1) */
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const hint = (shell.match(/\.cbsh-hint\{[^}]*\}/) || [''])[0];
check('W-40 the not-ready chip has no ellipsis and does not shrink', hint && !/text-overflow:ellipsis/.test(hint) && /flex:none/.test(hint));
check('W-48 no fixed rate example in the Add-rate form', !/placeholder="83\.25"/.test(fx) && /function fxExample\(/.test(fx));
check('W-61 not-ready cards sit behind one Coming soon line (home2 paintSoon + .ix-soon-item)', /function paintSoon\(/.test(home) && /ix-soon-item/.test(index));
check('W-61 Start here carries one primary Next', /df-next/.test(first) && /\.df-next\{/.test(index));
check('spacing: the shell has the one gap scale --sh-sp-1..6 and index.html the --sp scale', /--sh-sp-6:var\(--sp-6,32px\)/.test(shell) && /--sp-6:32px/.test(index));
check('spacing: the not-ready chip margin is a step of the scale', /\.cbsh-hint\{display:inline-block;margin-left:var\(--sh-sp-2\)/.test(shell));
const sides = read('sides.js');
check('Home footer counts connections only: the shop rules group is not counted (OWN_GROUPS.rules)', sides.includes("OWN_GROUPS = { rules: 1 }") && sides.includes('OWN_GROUPS[item.key]'));
const rhythm = read('rhythm.css');
check('rhythm: at <= 600 px every button, field and menu item has the 44 px floor (or --act-h when taller), except Home, the bank band actions and the report pickers whose walks fix the first screen', /@media \(max-width:600px\)/.test(rhythm) && rhythm.includes('textarea):not(.ix *,.bb *,#toast *,[class*="bp-"],[class*="bp-"] *,[data-testid^="practice-row-"] *,#bk_body .supacts:has(#tb_asof,#pl_pick,#bs_pick) :is(button,select,input)') && rhythm.includes('{min-height:max(44px,var(--act-h,44px))!important}'));
check('rhythm: adjacent menu items and action rows keep the 8 px step', /\.nav,[^{]*\{gap:var\(--sp-2\)!important\}/.test(rhythm));
check('rhythm: the one shell pulls the floor into every page (@import in shell.js CSS)', shell.includes('@import url(/app/rhythm.css);'));
check('W-41: the Print setup save bar is the shared sticky action bar', /class="pr-savebar cb-actionbar"/.test(read('cap-print.js')) && /\.cb-actionbar\{position:sticky;bottom:0/.test(rhythm));
check('rhythm: a checkbox or radio label row is the 44 px target (except the practice list rows, which keep their own sizes: 46e01e001, 5 Dec)', rhythm.includes('label:has(input[type=checkbox]):not([data-testid^="practice-row-"] *),label:has(input[type=radio]):not([data-testid^="practice-row-"] *){display:inline-flex') && /label:has\(input\[type=radio\]\)[^}]*min-height:max\(44px,var\(--act-h,44px\)\)!important/.test(rhythm));
check('rhythm: links that act as controls and file pickers have the floor too', rhythm.includes('a:is([data-testid="crm-back"],[data-testid^="fm-"]') && !rhythm.includes('a[data-testid]:not(') && rhythm.includes('input[type=file]{min-height:max(44px,var(--act-h,44px))!important'));
process.exit(bad ? 1 : 0);
