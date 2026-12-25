/* said-kit.cjs — the shared words (public/app/day-book-kind.js CB_SAID, cbHeldNote) for a test that lifts one screen file into a sandbox: every page loads them before that file.
   OWNS SAID (their source text) · CALLED BY the tests that run a screen's source in vm */
'use strict';
const fs = require('fs'), path = require('path');
const text = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8').split('\r\n').join('\n');
const block = (start, end) => { const at = text.indexOf(start); if (at < 0) throw new Error('said-kit: not found in day-book-kind.js: ' + start); return text.slice(at, text.indexOf(end, at) + end.length); };
exports.SAID = block('var CB_SAID', '};') + '\n' + block('function cbHeldNote(', '}') + '\n';
exports.CB_SAID = require('vm').runInNewContext(exports.SAID + 'CB_SAID;'); /* for a strict test that evals the functions in its own scope */
