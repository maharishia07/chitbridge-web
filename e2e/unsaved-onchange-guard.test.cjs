#!/usr/bin/env node
'use strict';
/**
 * e2e/unsaved-onchange-guard.test.cjs - a typed-not-left value must not leave silently (UNS-REAL-7, -8, -9, 19 Dec 2026).
 *
 * OWNS      the one rule behind three real findings: a text, number, date or textarea box whose only mark is a blur-time `change` (onchange=) is invisible to a screen's dirty test
 *           until the person leaves the box, so Back, reload and the menu said nothing while a value stood typed. Every such box in a circle file (a file that holds a unit of
 *           e2e/fixtures/unsaved-baseline.json) must carry, in the 1200 characters before it, `unsaved-blur-ok: <cell>` (a cell name in e2e/fixtures/unsaved-real-cells.json that
 *           walks it on a real screen) or `unsaved-blur-ok: filter <why>` (a picker that only re-reads, nothing to save). Selects, check boxes, radios and file pickers commit when chosen and are not asked about.
 * CALLED BY .github/workflows/ci.yml (offline guards); by hand: this file with --list prints the open sites
 * FIX       prefer CBUnsaved.watch(host) (it notes the person's own `input` as well as `change`) and a circle-leave cell; then name the cell in the marker.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (name, cond, more) => { if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  FAIL ' + name + (more ? '\n       ' + more : '')); } };
const COMMITS_ON_CHOICE = ['checkbox', 'radio', 'file', 'hidden', 'button', 'submit', 'range', 'color', 'image', 'reset'];
const MARK = /unsaved-blur-ok:\s*([A-Za-z0-9_-]+)(?:[ \t]+([^*\n]*))?/g;

/** every typed-box site with a blur-time change: { line, type, marker } (a tag may run over lines; the type may come before or after onchange) */
function sites(text) {
  const out = []; const re = /<(input|textarea)\b[^<>]*?\bonchange\s*=/g; let m;
  while ((m = re.exec(text))) {
    const end = text.indexOf('>', m.index); const tag = text.slice(m.index, end < 0 ? m.index + 600 : end);
    const type = m[1] === 'textarea' ? 'textarea' : ((/\btype\s*=\s*["']?([a-z-]+)/i.exec(tag) || [])[1] || 'text').toLowerCase();
    if (COMMITS_ON_CHOICE.indexOf(type) >= 0) continue;
    const before = text.slice(Math.max(0, m.index - 1200), m.index); let mk = null, x; MARK.lastIndex = 0;
    while ((x = MARK.exec(before))) mk = { word: x[1], rest: (x[2] || '').trim() };
    out.push({ line: text.slice(0, m.index).split('\n').length, type, marker: mk });
  }
  return out;
}
/** a site is answered when its marker names a real cell, or says `filter` with a reason */
function answered(site, cells) {
  if (!site.marker) return false;
  if (site.marker.word === 'filter') return site.marker.rest.length >= 8;
  return !!cells[site.marker.word];
}

/* ---- 1. the scanner on made-up text ---- */
const cells = { 'books-x': ['a'] };
const t = (s) => sites(s).map((x) => answered(x, cells));
ok('a select, check box, radio and file picker are not asked about', sites('<select onchange="a()"><input type="checkbox" onchange="b()"><input type="radio" onchange="c()"><input type="file" onchange="d()">').length === 0);
ok('a bare text box with onchange and no marker is a site', t('<input class="inp" onchange="a()">').join() === 'false');
ok('a date box over several lines is a site (type after onchange)', t('<input\n class="x"\n onchange="a()"\n type="date">').join() === 'false');
ok('a textarea with onchange is a site', t('<textarea onchange="a()"></textarea>').join() === 'false');
ok('a marker naming a real cell answers it', t('/* unsaved-blur-ok: books-x */ <input type="date" onchange="a()">').join() === 'true');
ok('a marker naming no cell does not', t('/* unsaved-blur-ok: nothing-here */ <input type="date" onchange="a()">').join() === 'false');
ok('a filter marker with a reason answers it, without one it does not', t('/* unsaved-blur-ok: filter a report date only re-reads */ <input type="date" onchange="a()">').join() === 'true' && t('/* unsaved-blur-ok: filter */ <input type="date" onchange="a()">').join() === 'false');
ok('a marker more than 1200 characters away does not count', t('/* unsaved-blur-ok: books-x */' + ' '.repeat(1300) + '<input onchange="a()">').join() === 'false');

/* ---- 2. the product ---- */
const baseline = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/unsaved-baseline.json'), 'utf8'));
const realCells = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/unsaved-real-cells.json'), 'utf8')).cells;
const files = [...new Set(JSON.stringify(baseline).match(/public\/app\/[A-Za-z0-9_-]+\.js(?=::)/g) || [])].sort();
const allowed = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/unsaved-onchange-open.json'), 'utf8')).open;
const openBy = {};
for (const rel of files) {
  const p = path.join(ROOT, rel); if (!fs.existsSync(p)) continue;
  for (const s of sites(fs.readFileSync(p, 'utf8'))) if (!answered(s, realCells)) (openBy[rel] = openBy[rel] || []).push(s.line + ' (' + s.type + ')');
}
const total = Object.keys(openBy).reduce((n, k) => n + openBy[k].length, 0);
if (process.argv.includes('--list')) console.log('SITES ' + total + '\n' + Object.keys(openBy).map((k) => k + ' ' + openBy[k].join(', ')).join('\n'));
const grown = Object.keys(openBy).filter((k) => openBy[k].length > (allowed[k] || 0));
const shrunk = Object.keys(allowed).filter((k) => (openBy[k] || []).length < allowed[k]);
ok('no NEW typed box with a blur-time change in a circle file lacks a walked cell or a filter reason (' + files.length + ' files)', grown.length === 0, grown.map((k) => k + ' has ' + openBy[k].length + ', allowed ' + (allowed[k] || 0) + ': lines ' + openBy[k].join(', ')).join(' | '));
ok('the open list only shrinks: lower e2e/fixtures/unsaved-onchange-open.json when a box is walked or marked', shrunk.length === 0, shrunk.join(', '));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
