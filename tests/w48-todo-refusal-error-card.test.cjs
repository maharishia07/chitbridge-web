'use strict';
/* W-48 (Walk 2 Dec 2026): a refusal on the To do read was painted as a bare sentence (bkErr). It is the ONE error card now: scrErr, carrying data-cb-error-code.
   Run: node tests/w48-todo-refusal-error-card.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const { pageText } = require('../e2e/lib/page-text.cjs');
const html = pageText('accounts.html');
const at = html.indexOf('async function accTodo'), end = html.indexOf('/* a table becomes one card per row');
assert(at > 0 && end > at, 'accTodo found');
const body = html.slice(html.indexOf('function todoFailed'), end);
assert(html.slice(at, end).includes('todoFailed(body, e)'), 'accTodo hands its failure to todoFailed');
assert(/scrErr\(e,/.test(body) && !/bkErr\(e\)/.test(body), 'the refusal goes through scrErr, never bkErr');
const helpers = fs.readFileSync(__dirname + '/../public/app/helpers.js', 'utf8');
const f = helpers.indexOf('function cardScreen'), fe = helpers.indexOf('/** apiRead');
const ctx = { esc: (v) => String(v), tx: (v) => v, errLine: () => '' };
vm.createContext(ctx);
vm.runInContext(helpers.slice(f, fe), ctx);
const card = ctx.scrErr({ code: 'RETURN_PERIOD_NEEDS_BALANCE_MONTH', message: 'A 6-monthly return needs a balance month.' }, 'the To do list', 'accTodoAgain()');
assert(card.includes('data-cb-error-code="RETURN_PERIOD_NEEDS_BALANCE_MONTH"') && card.includes('A 6-monthly return needs a balance month.'), 'the card carries the code and the sentence');
console.log('  ok  To do refusal: one error card with its code');
