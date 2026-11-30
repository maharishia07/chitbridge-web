/**
 * tests/sec-200-no-personal-email.test.cjs - SEC-200: no personal mailbox in tracked files. Test seats are @test.chitbridge, examples example.com.
 * The three desktop3 sims still sign in with the old address because the SIT/sim shop was registered with it; moving them needs a new
 * @test.chitbridge seat on that shop first (a SIT write), so they are the ONLY allowed files and the list may only shrink.
 * Run: node tests/sec-200-no-personal-email.test.cjs
 */
'use strict';
const cp = require('child_process'), path = require('path');
const root = path.join(__dirname, '..');
const OWED = ['e2e/sim-counter3.cjs', 'e2e/sim-desktop3.cjs', 'e2e/sim-resign3.cjs', 'LICENSE', 'tests/sec-200-no-personal-email.test.cjs'];
const hits = cp.execFileSync('git', ['grep', '-l', '-i', '-E', 'athi[.]narayanan|narayanan[.]74'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
const extra = hits.filter((file) => !OWED.includes(file));
if (extra.length) { console.log('FAIL personal mailbox in: ' + extra.join(', ')); process.exit(1); }
console.log('sec-200: ok (only the owed sims and the licence name remain: ' + hits.join(', ') + ')');
