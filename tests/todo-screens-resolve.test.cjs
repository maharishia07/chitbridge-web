/**
 * tests/todo-screens-resolve.test.cjs — every screen the api's To do names opens something (walk W-12, 2 Dec 2026).
 *
 * The failure: the api's "Open BAS" row sends action.screen 'gstclose'; the page's TODO_SCREEN held only 'gst' → 'gstclose', so the button
 * toasted "This starts after an update" and did nothing. The pattern: a screen the api names that IS already a tab here must open it, with no
 * second list to keep. A screen that lives in another small app (the counter, the catalogue) is TODO_HOME.
 *
 * Reads the api's own list when a ../chitbridge-api checkout is beside this repo (lib/books-todo.js: every `screen: '...'`), else the fixture
 * below (the 15 screens on api develop, 2 Dec 2026; it only grows by a person adding the new one — this test then names it). Each screen must
 * resolve by the page's own rule: TODO_HOME, else TODO_SCREEN, else a NAV tab id. Removing the NAV fallback (or a TODO_HOME entry) fails here.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, '..', 'public/accounts.html'), 'utf8');
const object = (name) => {
  const at = html.indexOf('const ' + name + ' = {');
  assert.ok(at >= 0, name + ' found');
  const body = html.slice(html.indexOf('{', at) + 1, html.indexOf('};', at));
  return [...body.matchAll(/(?:'([\w-]+)'|(\w+)):\s*'([\w-]+)'/g)].reduce((all, found) => { all[found[1] || found[2]] = found[3]; return all; }, {});
};
const TODO_SCREEN = object('TODO_SCREEN');
const TODO_HOME = object('TODO_HOME');
const nav = html.slice(html.indexOf('const NAV_MENU = ['), html.indexOf('const NAV_GROUPS'));
const tabs = [...nav.matchAll(/^\s*\['(\w+)',/gm)].map((found) => found[1]);
assert.ok(tabs.length > 20 && tabs.indexOf('gstclose') >= 0 && tabs.indexOf('todo') >= 0, 'NAV tabs read (' + tabs.length + ')');

const todoTab = html.slice(html.indexOf('function todoTab('), html.indexOf('/* an item the server could not check'));
assert.ok(/NAV_MENU\.some\(/.test(todoTab), 'todoTab falls back to the NAV tab ids');
const go = html.slice(html.indexOf('function todoGo('), html.indexOf('function todoButton('));
assert.ok(/TODO_HOME\[screen\]/.test(go) && /todoTab\(screen\)/.test(go), 'todoGo reads TODO_HOME then todoTab');

const FIXTURE = ['accruals', 'bank', 'catalogue', 'closing-stock', 'daybook', 'gst', 'gstclose', 'ledgers', 'periods', 'recurring', 'till', 'todo', 'waiting', 'year-close'];
let screens = FIXTURE;
const apiFile = path.join(__dirname, '..', '..', 'chitbridge-api', 'lib', 'books-todo.js');
if (fs.existsSync(apiFile)) {
  const fromApi = [...new Set([...fs.readFileSync(apiFile, 'utf8').matchAll(/\bscreen:\s*'([\w-]+)'/g)].map((found) => found[1]))].sort();
  if (fromApi.length) screens = fromApi;
}
const resolves = (screen) => TODO_HOME[screen] || TODO_SCREEN[screen] || (tabs.indexOf(screen) >= 0 ? screen : null);
const dead = screens.filter((screen) => !resolves(screen));
assert.deepStrictEqual(dead, [], 'every api To do screen opens something; dead: ' + dead.join(', '));
console.log('todo-screens-resolve: ok (' + screens.length + ' screens)');
