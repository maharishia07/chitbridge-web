'use strict';
/* guard-raw-fetch.cjs — laneRefusalShown (5 Dec 2026): a screen that calls fetch() itself bypasses api() and so loses the refusal's code, hint and request id
   (core.js refusalFacts → CB_LAST_REFUSAL → the card / toast / data-cb-error-code). The ONE way for such a file to keep them is to throw cbRefusalError(res, body) (accounts-shell.js).
   A public/app/*.js file with a raw fetch( must either call cbRefusalError( / cbRefusalRead( / refusalFacts( or sit in e2e/raw-fetch.allow.json with its reason.
   The list only shrinks: an entry whose file no longer fetches, or now converts its refusals, fails here until it is removed.
   Usage: node e2e/guard-raw-fetch.cjs   (exit 1 on a new raw fetch, or on a stale allow entry) */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'app');
const SHARED = new Set(['core.js', 'cb-words.js']); /* these own the path */
const allow = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-fetch.allow.json'), 'utf8')).files;
const isComment = (line) => /^\s*(\/\/|\*|\/\*)/.test(line);
/** the files that call fetch( on a code line, each with whether it converts its refusals */
function scan() {
  const out = {};
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !SHARED.has(f))) {
    const text = fs.readFileSync(path.join(dir, name), 'utf8');
    if (!text.split('\n').some((line) => !isComment(line) && /\bfetch\(/.test(line))) continue;
    out[name] = /\b(cbRefusalError|cbRefusalRead|refusalFacts)\(/.test(text);
  }
  return out;
}
if (require.main === module) {
  const found = scan(), bad = [];
  for (const [name, converts] of Object.entries(found)) if (!converts && !allow[name]) bad.push(name + ': a raw fetch() with no cbRefusalError(res, body): the refusal loses its code. Throw cbRefusalError, or go through api().');
  for (const name of Object.keys(allow)) if (!(name in found) || found[name]) bad.push(name + ': listed in raw-fetch.allow.json but it ' + (name in found ? 'converts its refusals now' : 'no longer calls fetch') + ': remove the entry.');
  console.log('raw fetch() files outside api() and not converted: ' + Object.keys(found).filter((n) => !found[n]).length + ' (allowed ' + Object.keys(allow).length + ')');
  if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
  console.log('ok');
}
module.exports = { scan };
