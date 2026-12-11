/**
 * guard-regex-class-backslash.cjs — a regex literal never spells a class without its backslash (CRM-264, 10 Dec 2026).
 *
 * The slip: `.replace(/s+/g, ' ')` was meant /\s+/g; without the backslash it matches the LETTER s, so "Example Customer Pty Ltd" was stored as
 * "Example Cu tomer Pty Ltd" (cap-crm-add.js addDoors, web #977 of 2 Dec; the same slip in focus-pop.js and in halfEmail's /S+@S+.S+/).
 * A class of bug, so one scan: every regex literal in public/**.js and public/**.html (vendor and *.min.js excluded) whose body has a run
 * `s+` `s*` `d+` `w+` `S+` `D+` `W+` (or `{n`) NOT preceded by a backslash, a letter, a digit, `_` or `[` fails. A real literal letter run ("ss+", "[s]+") is not seen.
 * To mean the letter on purpose, say `regex-letter-ok: <why>` on the same line.
 * Run: node e2e/guard-regex-class-backslash.cjs   (--self-test plants bad and good lines; the self-test must pass first)
 */
'use strict';
// @guard
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'public');
/* a regex literal opens after one of these (so a division or a path is not read as one) */
const OPEN = /(?:^|[(,=:!&|?;{}[]|\breturn\b)\s*\/(?![/*])((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n[])+)\/[gimsuy]*/g;
const BARE = /(^|[^\\A-Za-z0-9_[])[sdwSDW](?:[+*]|\{\d)/;
function scan(text, name) {
  const bad = [];
  text.split('\n').forEach((line, i) => {
    if (/regex-letter-ok/.test(line) || /^\s*(\/\/|\*|\/\*)/.test(line)) return;
    OPEN.lastIndex = 0;
    let m;
    while ((m = OPEN.exec(line))) {
      const body = m[1].replace(/\[(?:\\.|[^\]\\])*\]/g, '[]');
      if (BARE.test(body)) bad.push(name + ':' + (i + 1) + '  /' + m[1] + '/  ' + line.trim().slice(0, 100));
    }
  });
  return bad;
}
function files(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (d.name !== 'vendor' && d.name !== 'node_modules') files(p, out); }
    else if (/\.(js|html)$/.test(d.name) && !/\.min\.js$/.test(d.name)) out.push(p);
  });
  return out;
}
if (process.argv.includes('--self-test')) {
  const bad = scan("a = x.replace(/s+/g, ' ');\nb = /S+@S+.S+/.test(t);\nc = y.split(/d+/);\nd = z.match(/w*x/);", 'planted');
  const good = scan("a = x.replace(/\\s+/g, ' ');\nb = /\\S+@\\S+\\.\\S+/.test(t);\nc = /[sd]+/.test(t);\nd = /ss+/.test(t);\ne = a / s + 1;\nf = /s+/.test(t); /* regex-letter-ok: test */", 'planted');
  if (bad.length !== 4 || good.length !== 0) { console.log('guard-regex-class-backslash self-test FAILED: planted bad ' + bad.length + '/4, good flagged ' + good.length + '/0\n' + good.join('\n')); process.exit(1); }
  console.log('guard-regex-class-backslash self-test: 4 planted bare classes caught, the escaped forms and a marked line passed');
  process.exit(0);
}
const all = files(ROOT, []);
const found = all.reduce((acc, f) => acc.concat(scan(fs.readFileSync(f, 'utf8'), path.relative(ROOT, f).replace(/\\/g, '/'))), []);
if (found.length) { console.log('guard-regex-class-backslash: ' + found.length + ' regex literal(s) spell a class without its backslash (/s+/ matches the letter s). Write \\s \\S \\d \\w:\n' + found.join('\n')); process.exit(1); }
console.log('guard-regex-class-backslash: ' + all.length + ' public scripts and pages, no bare s+ d+ w+ in a regex literal');
