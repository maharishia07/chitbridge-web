'use strict';
// @type: unit
/**
 * page-text.test.cjs - the ONE page reader joins a page's html with its own scripts, and the guard sees a direct read (20 Dec 2026).
 *
 * OWNS      the proof that pageText('crm.html') is crm.html followed by app/crm-page*.js, that a page without own scripts is its html alone, that the
 *           three spellings of a page path give the same text, and that e2e/page-text-guard.cjs flags a direct read and passes a pageText read.
 * CALLED BY .github/workflows/ci.yml (the proofs list beside the guard) · by hand: node e2e/page-text.test.cjs
 * FLOW      read the real crm.html and its files -> compare with pageText -> run findDirect over two sample lines
 * CARD      qa/readability-guard
 */
const fs = require('fs'), path = require('path');
const { pageText, pageFiles } = require('./lib/page-text.cjs');
const { findDirect } = require('./page-text-guard.cjs');
const PUB = path.join(__dirname, '..', 'public');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };
const raw = (file) => fs.readFileSync(path.join(PUB, file), 'utf8').replace(/\r\n/g, '\n');

const crmFiles = pageFiles('crm.html').map((file) => path.relative(PUB, file).split(path.sep).join('/'));
check(crmFiles[0] === 'crm.html' && crmFiles.includes('app/crm-page.js') && crmFiles.includes('app/crm-page-globals.js'), 'crm.html is made of its html, app/crm-page.js and app/crm-page-globals.js: ' + crmFiles.join(' '));
check(crmFiles.slice(1).join() === crmFiles.slice(1).slice().sort().join(), 'the own scripts follow the html in name order');
check(pageText('crm.html') === crmFiles.map(raw).join('\n'), 'pageText(crm.html) is those files joined, LF line ends');
check(pageText('crm.html').includes('function signedOut') && !raw('crm.html').includes('function signedOut'), 'the page\'s own code is found through the helper though the html no longer holds it');
check(pageText('app.html') === raw('app.html'), 'a page with no own scripts is its html alone (app.html)');
check(pageText('public/crm.html') === pageText('crm.html') && pageText(path.join(PUB, 'crm.html')) === pageText('crm.html'), 'public/crm.html, crm.html and the absolute path give the same text');
check(!pageFiles('crm.html').some((file) => /cap-crm/.test(file)), 'it never takes a cap-crm*.js file (those are read by name)');

const direct = findDirect('x.cjs', "const page = read('public/accounts.html');\nconst ok = fs.readFileSync(path.join(__dirname, '..', 'public', 'settings.html'), 'utf8');");
check(direct.length === 2, 'the guard flags both direct reads (' + direct.length + ')');
check(findDirect('x.cjs', "const page = pageText('accounts.html');").length === 0, 'the guard passes a pageText read');
check(findDirect('x.cjs', " * read('accounts.html') in a comment").length === 0 && findDirect('x.cjs', "await go('/accounts.html');").length === 0, 'a comment line and a browser go() are not reads');

console.log(failures ? '\npage-text: ' + failures + ' FAIL' : '\npage-text: all ok');
process.exit(failures ? 1 : 0);
