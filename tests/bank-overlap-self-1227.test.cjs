'use strict';
/* A kept statement opened on the page is never "earlier" than itself: a file kept with the whole month as its period (the api, a feed) holds lines 3 to 15, and all its lines were dropped as already listed, so sign off stood on an empty statement. */
const test = require('node:test');
const assert = require('node:assert');
const { boApply, boEarlierFiles } = require('../public/app/bank-overlap.js');

const LINES = [{ date: '2026-12-03', n: 'one' }, { date: '2026-12-15', n: 'two' }];
const TEXT = 'the kept text';
const month = { id: 'f1', account_id: 'a', name: 'sum-a.csv', period_from: '2026-12-01', period_to: '2026-12-31', added_at: '2026-12-27T01:00:00Z' };
const tools = (texts) => ({ textOf: async (file) => texts[file.id], parse: (text) => ({ ok: true, lines: text === TEXT ? LINES : [LINES[0]] }), fpOf: (line) => line.n, say: (words) => words, quiet: (where, failure) => { throw failure; } });
const run = (current, files, texts) => boApply({ lines: LINES }, { account_id: 'a' }, Object.assign({ name: 'sum-a.csv', from: '2026-12-03', to: '2026-12-15' }, current), { files }, tools(texts));

test('a kept file opened by its id keeps all its lines, though its period is wider than they are', async () => {
  const done = await run({ id: 'f1', text: TEXT }, [month], { f1: TEXT });
  assert.strictEqual(done.parsed.lines.length, 2);
  assert.strictEqual(done.words, '');
});

test('the remembered copy (no id) finds itself by its text and keeps all its lines', async () => {
  const done = await run({ id: null, text: TEXT }, [month], { f1: TEXT });
  assert.strictEqual(done.parsed.lines.length, 2);
});

test('a line in a file added before is still dropped; one added after this file is not earlier', async () => {
  const before = Object.assign({}, month, { id: 'f0', name: 'week.csv', added_at: '2026-12-26T01:00:00Z' });
  const after = Object.assign({}, month, { id: 'f2', name: 'later.csv', added_at: '2026-12-28T01:00:00Z' });
  const older = await run({ id: 'f1', text: TEXT }, [before, month], { f0: 'other', f1: TEXT });
  assert.strictEqual(older.parsed.lines.length, 1);
  for (const id of ['f1', null]) {
    const newer = await run({ id, text: TEXT }, [month, after], { f1: TEXT, f2: 'other' });
    assert.strictEqual(newer.parsed.lines.length, 2);
  }
});

test('an id the list does not hold falls back to name and period', () => {
  const exact = Object.assign({}, month, { id: 'f9', period_from: '2026-12-03', period_to: '2026-12-15' });
  assert.deepStrictEqual(boEarlierFiles([exact], 'a', { id: 'gone', name: 'sum-a.csv', from: '2026-12-03', to: '2026-12-15' }), []);
});
