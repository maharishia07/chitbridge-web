'use strict';
/**
 * FW4-07 / FW4-06 leftovers (walk 5, 23 Dec): the acting bar's role word comes from the ONE role helper (CBRoles.name), its crumb links and Back are 44 px at 390,
 * and the Query chip's turn is the SERVER's word (waiting_on), re-read right after a reply and worded "Answered: check it" for the seat that checks.
 * Run: node tests/fw4-07-answered-leftovers-1223.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const acting = app('books-acting.js'), mark = app('cap-mark.js'), sheet = app('cap-mark-sheet.js');

/* FW4-06: the role word is the helper's, never spelled in the bar */
assert.ok(/function roleWord\(role\) \{\s*return root\.CBRoles \? root\.CBRoles\.name\(role\)/.test(acting), 'roleWord reads CBRoles.name');
assert.ok(!/'accountant'|'auditor'\)/.test(acting.slice(acting.indexOf('function roleWord'), acting.indexOf('function switchBox'))), 'no role word is spelled in roleWord');
/* FW4-06: crumb links and Back are at least 44 px high at 390 (inside the max-width:700px block) */
const phone = acting.slice(acting.indexOf('@media (max-width:700px)'));
assert.ok(/\.ba-crumbs a\{[^}]*padding:13px 2px;margin:-13px -2px\}/.test(phone), 'crumb links reach 44 px by padding that a negative margin takes back, so the band keeps its height at phone width');
/* FW4-07: the turn is the server's word; no reply counting on the screen */
assert.ok(/var on = r\.waiting_on \|\| 'owner'/.test(mark) && !/message_count/.test(mark), 'turnOf reads waiting_on, never message_count');
assert.ok(/answeredCheck: 'Answered: check it'/.test(mark), 'the checker\'s word exists once');
assert.ok(/if \(turn === 'waiting'\) return markKit\.markText\(markKit\.MARK_WORDS\.answeredCheck\)/.test(sheet), 'the checker\'s chip says Answered: check it');
/* FW4-07: a reply repaints the chip now (no reload), without a false "Changed by" */
assert.ok(/addEventListener\('cb:rail'[^\n]*module === 'thread'[^\n]*control\.load\(/.test(sheet), 'the sheet re-reads the mark when a reply is sent');
assert.ok(/load: function \(ids\) \{ return loadMarks\(state, ids\)\.then\(function \(\) \{ fire\(state\); \}\); \}/.test(mark), 'control.load reads again and repaints without tellChanged');
const view = app('cap-daybook-view.js');
assert.ok(/mk\.turn\(id\) !== 'waiting' \|\| mk\.mayCheck\(id\)\) return ''/.test(view), 'the checker is not shown the Answer line');
console.log('ok fw4-07 leftovers');
