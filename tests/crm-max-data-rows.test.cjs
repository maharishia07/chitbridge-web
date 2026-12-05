'use strict';
/* W-78 / W-80 (max-data walk, 5 Dec 2026): a 120-character party name takes two lines with the full name on hover, never a mid-word cut; the Groups list sorts names
   numerically (Group 2 before Group 10), its section says what it counts (segments, groups: 4 + 32 = the 36 shown), and the reach words read as a sentence.
   Source-pinned (red when undone). Run: node tests/crm-max-data-rows.test.cjs */
const assert = require('assert'), fs = require('fs');
const read = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8');
const css = read('crm-page.css'), crm = read('cap-crm.js'), grp = read('cap-crm-groups.js');
assert(/\.pcell \.nm\{[^}]*-webkit-line-clamp:2[^}]*white-space:normal[^}]*overflow-wrap:break-word/.test(css), 'the party name is a two-line clamp that breaks at words');
assert(/data-testid="crm-name" title="/.test(crm), 'the full party name is the title');
assert(/class="crm-grp-nm" title="'[\s\S]{0,40}-webkit-line-clamp:2/.test(grp) || /crm-grp-nm" title=[\s\S]{0,200}-webkit-line-clamp:2/.test(grp), 'the group name is a two-line clamp with the full name as title');
assert(/localeCompare\(String\(right\.name\), undefined, \{ numeric: true/.test(grp), 'the Groups name order is numeric');
assert(/crmPlural\(rows\.length, 'segment', 'segments'\)[\s\S]{0,40}crmPlural\(rows\.length, 'group', 'groups'\)/.test(grp), 'the section counts say segments and groups, not rows');
assert(/\{n\} left out/.test(grp) && !/\{n\} not'/.test(grp), 'the reach words say "left out", not "not —"');
console.log('  ok  W-78/W-80: 6 checks');
