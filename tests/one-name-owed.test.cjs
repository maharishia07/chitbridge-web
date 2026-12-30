/* tests/one-name-owed.test.cjs — FIN-274 (30 Dec 2026): ONE NAME, ONE FIGURE. "Customers owe you" is what customers owe (1,000.00), money paid ahead said apart (100.00), on every page; never the 900.00 net
 * under that name. GUARD: every file that says the name is listed here with the reader it takes the figure from; a new place, or a listed one that stops reading it, turns this red. The values themselves
 * are compared on a real database (api tests/dues-credit-side.realstack CS-4b: How we are doing = the Dues read). OPEN, the one exception: the Home card still says the net; it waits for the owner's yes.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '..', 'public', 'app');
const API = path.join(__dirname, '..', '..', 'chitbridge-api', 'lib');
const NAME = /Customers owe you/;

/* file → what it must hold to show the name rightly; null = a heading or a label with no amount of its own, or each party's own row */
const PAGES = {
  'place-doing.js': /ovStanding\(total\)/, /* How we are doing: the api's owed_minor through the one reader, paid ahead said apart */
  'place-duesrow.js': null, /* Dues: the heading over the age boxes, its paid-ahead line below */
  'place-risk-credit.js': /net\.owed_minor/, /* Risk & Compliance: the Dues read's own owed */
  'books-grant-list.js': null /* a firm's "Who owes whom" heading over the parties' own rows */
};
const OPEN = { 'home-facts-finance.js': /Customers owe you \{money\} net/ };

const code = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[^]*?\*\/|^\s*\/\/.*$/gm, '');
const saying = (dir) => fs.readdirSync(dir).filter((file) => file.endsWith('.js') && !file.startsWith('strings-') && NAME.test(code(dir, file)));

const found = saying(WEB);
assert.deepStrictEqual(found.filter((file) => !(file in PAGES)), [], 'a new place says "Customers owe you": list it here with the reader of its figure');
Object.keys(PAGES).forEach((file) => {
  assert.ok(found.includes(file), file + ' no longer says the name: take it off the list');
  if (PAGES[file]) assert.ok(PAGES[file].test(code(WEB, file)), file + ' no longer reads what customers owe from ' + PAGES[file]);
});
assert.ok(/ovStanding\(answer\.to_collect\)\.minor/.test(code(WEB, 'cap-books-overview.js')), 'the older overview\'s "To collect" tile reads the same figure');

if (fs.existsSync(API)) {
  assert.deepStrictEqual(saying(API).filter((file) => !(file in OPEN)), [], 'the api says "Customers owe you" in a new place');
  Object.keys(OPEN).forEach((file) => assert.ok(OPEN[file].test(code(API, file)), file + ' no longer says the net under the name: Home is mended, take the exception off and hold it to the same figure'));
  console.log('one-name-owed: ok · OPEN, waiting for the owner: the Home card (' + Object.keys(OPEN).join(', ') + ') says the net');
} else console.log('one-name-owed: ok (web only: no api beside it)');
