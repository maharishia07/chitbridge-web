'use strict';
/* CBList's optional row template (P-08, the owner 5 Dec: the Day book's A row is the reason BIG and the classification small): `gistHtml(row)` gives the gist line as trusted markup the caller has escaped;
   without it the line is the plain gist text, escaped, exactly as before. One small generic option, default unchanged.
   Run: node tests/list-gist-html.test.cjs */
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../public/app/list-ctl.js', 'utf8');
assert(src.includes('ctx.o.gistHtml ? ctx.o.gistHtml(ctx.row) : ctx.o.gist(ctx.row)'), 'the template is asked first, the plain gist otherwise');
assert(src.includes('(ctx.o.gistHtml ? ctx.gist : esc(ctx.gist))'), 'with a template the markup is kept; without it the text is escaped as before');
assert(/ctx\.gist = ctx\.o\.gist \|\| ctx\.o\.gistHtml/.test(src), 'a list with only a template still draws the line');
const books = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
assert(books.includes('gistHtml: function (e) { return window.CBDayView ? window.CBDayView.html('), 'the Day book hands CBList its row template');
console.log('  ok  CBList gistHtml: an optional row template, default unchanged');
