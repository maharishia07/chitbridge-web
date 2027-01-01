#!/usr/bin/env node
/* bank-kept-files.test.cjs - critic A4: the statements answer's `files` is ONE page of the list, so every figure of the Bank page is worked from all kept statements (cap-bank-home.js bkhKept).
 * Cases: 30 statements over 3 accounts · a search that finds nothing · the next page · an older unsigned statement · a server that sends no `kept`. Guard: no other code reads data.files.
 * Run: node tests/bank-kept-files.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', 'public', 'app');
const source = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else fail++; console.log((cond ? '  ok  ' : '  XX  ') + what); };

/** the one-line const or the whole function of that name, as written in the file */
function lift(name, id) {
  const text = source(name);
  const found = text.match(new RegExp('^const ' + id + ' = .*$', 'm')) || text.match(new RegExp('^function ' + id + '\\([\\s\\S]*?^}', 'm'));
  if (!found) throw new Error(id + ' is not in ' + name);
  return found[0];
}
const page = vm.runInNewContext([
  lift('cap-bank-home.js', 'bkhKept'), lift('bank-flow.js', 'bflFiles'), lift('bank-flow.js', 'bflFilesOf'),
  lift('bank-hub-card.js', 'bhcOpenOf'), lift('bank-hub-card.js', 'bhcUnsigned'), lift('bank-hub-card.js', 'bhcServerOpen'), lift('bank-hub-card.js', 'bhcFiles'),
  '({ kept: bkhKept, files: bflFiles, filesOf: bflFilesOf, open: bhcServerOpen, count: bhcFiles })'
].join('\n'), {});

const ACCOUNTS = [{ account_id: 'a1' }, { account_id: 'a2' }, { account_id: 'a3' }];
const MONTHS = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
const statement = (account, month, open) => ({ id: account.account_id + '-' + month, account_id: account.account_id, period_from: month + '-01', period_to: month + '-28', open_lines: open });
const ALL = MONTHS.slice().reverse().flatMap((month) => ACCOUNTS.map((account) => statement(account, month, 1)));
const answer = (files, kept) => Object.assign({ files }, kept ? { kept } : {});

function counts(data, what, each) {
  ACCOUNTS.forEach((account) => {
    ok(page.files(data, account).length === each, what + ' · ' + account.account_id + ' has ' + each + ' statements (' + page.files(data, account).length + ')');
    ok(page.filesOf(data, account, '2026-01').length === 1, what + ' · ' + account.account_id + ' January has its statement');
  });
}
ok(ALL.length === 30, '30 statements over 3 accounts');
counts(answer(ALL.slice(0, 25), ALL), 'first page of 25', 10);
counts(answer([], ALL), 'a search that finds nothing', 10);
counts(answer(ALL.slice(25), ALL), 'the next page', 10);
ok(page.open(answer([], ALL), ACCOUNTS[0]).open === 10, 'the lines to answer are every statement\'s, whatever the list shows');

const older = statement(ACCOUNTS[0], '2025-03', 4);
const withOlder = answer(ALL.slice(0, 25), ALL.concat(older));
ok(page.files(withOlder, ACCOUNTS[0]).length === 11, 'an older unsigned statement is counted');
ok(page.open(withOlder, ACCOUNTS[0]).open === 14, 'its open lines still hold the account');

ok(page.count(Object.assign({ months: MONTHS, older: 1 }, withOlder), ACCOUNTS[0]) === 11, 'an older file is counted once, though kept holds it and older counts it');

const old = answer(ALL.slice(0, 25));
ok(page.kept(old) === old.files, 'a server that sends no kept: the page reads its files');
ok(page.kept(null).length === 0, 'no answer yet: nothing');

/* the guard: `files` of the answer is the paged list; only the list itself reads it */
const ALLOWED = [/bank-stmts-pageof/, /rows: \(\) => \(BKST\.data \? BKST\.data\.files : \[\]\)/, /^ \*/, /^const bkhKept = /];
/* a reader in another file asks typeof first and names `files` only for a check that loads it alone: that one form is not a stray */
const ASKED = /typeof bkhKept === 'function' \? bkhKept\([^?]*?\) : (pageData && pageData|BKST\.data|bhtBankState\(\)\.data|data)\.files/g;
ok(source('bank-flow.js').match(ASKED) !== null, 'the guard knows the form the readers use');
const strays = fs.readdirSync(APP).filter((name) => name.endsWith('.js')).flatMap((name) => source(name).split('\n')
  .map((line, at) => ({ line: line.replace(/\r$/, '').replace(ASKED, ''), at: name + ':' + (at + 1) }))
  .filter((row) => /\b(data|pageData)\.files\b/.test(row.line) && !ALLOWED.some((allowed) => allowed.test(row.line))));
ok(strays.length === 0, 'no other code reads data.files' + (strays.length ? ' — ' + strays.map((row) => row.at).join(' · ') : ''));

console.log('\n  bank-kept-files: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
