/* tests/folders-thread-lists-follow-pages.test.cjs: the folder lists, the message inbox and a chit's thread (api answers ONE default page, PG finish batch 2, 4 Dec 2026) are read to the end by every screen.
 * HAND CASES: foldersList, folderChits, folderAllRules, msgInbox, misMsgs and the chit's `messages` are each read through apiEveryPage over their rows key; no screen reads them with a bare api(key);
 * the thread reader (rail-thread.js readThread) asks page and limit and stops at the server's total, oldest first as before. Reads the screen sources (the loop itself is held by api-every-page). */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public', 'app');
const source = fs.readdirSync(dir).filter((name) => name.endsWith('.js')).map((name) => fs.readFileSync(path.join(dir, name), 'utf8')).join('\n');
const code = source.replace(/\/\*[\s\S]*?\*\//g, '');
const READS = [['foldersList', 'folders'], ['folderChits', 'chits'], ['folderAllRules', 'rules'], ['msgInbox', 'messages'], ['misMsgs', 'messages'], ['messages', 'messages']];
let fail = 0;
for (const [key, rows] of READS) {
  try {
    assert.ok(new RegExp("apiEveryPage\\(\\s*'" + key + "'\\s*,\\s*'" + rows + "'").test(source), key + ' is read through apiEveryPage over ' + rows);
    const bare = new RegExp("\\bapi\\(\\s*'" + key + "'").test(code);
    assert.ok(!bare, key + ' has no bare api() read');
    console.log('  ok  ' + key);
  } catch (e) { fail++; console.log('  FAIL ' + key + '\n      ' + e.message); }
}
try {
  const thread = fs.readFileSync(path.join(dir, 'rail-thread.js'), 'utf8'), kit = fs.readFileSync(path.join(dir, 'rail-thread-words.js'), 'utf8');
  assert.ok(/threadKit\.readAll = async function \(single, filters, ask\)/.test(kit) && /page: page, limit: THREAD_PAGE/.test(kit) && /rows\.length >= reply\.total/.test(kit), 'readAll pages to the total');
  assert.ok(/var list = await threadKit\.readAll\(options\.subject, filters,/.test(thread), 'load() reads through threadKit.readAll');
  console.log('  ok  rail-thread readAll');
} catch (e) { fail++; console.log('  FAIL rail-thread\n      ' + e.message); }
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
