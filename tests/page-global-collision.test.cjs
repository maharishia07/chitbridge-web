'use strict';
/* tests/page-global-collision.test.cjs — NO TWO SCRIPTS OF ONE PAGE ASSIGN THE SAME window GLOBAL (CRM-255).
 * UNIT      cross-cutting page wiring: one name per thing. The pane (app/cap-rewards.js) and the vendored engine (engine/rewards.js) both
 *           set window.CBRewards on app.html; the later script silently replaced the first and "CBRewards.load is not a function" threw.
 * OWNS      every public/*.html: the local <script src> files are read in order and each `window.X =` / `root.X =` / `globalThis.X =`
 *           assignment is collected; a name assigned by two different files fails, naming the page and both files. (Comments in the
 *           HTML are ignored; a file that assigns the same name twice is one file, fine.)
 * CALLED BY npm run check. No browser, no network.
 * Run: node tests/page-global-collision.test.cjs */
const fs = require('fs');
const path = require('path');
const PUB = path.join(__dirname, '..', 'public');
const ASSIGN = /\b(?:window|root|globalThis)\.([A-Za-z_$][\w$]*)\s*=(?!=)/g;
/* the other ways to define a window global, all counted as a definition: window['x'] = · Reflect.set / Reflect.defineProperty / Object.defineProperty(window, 'x' · Object.assign(window, { x: … }) */
const ASSIGN_BRACKET = /\b(?:window|root|globalThis)\[\s*['"]([A-Za-z_$][\w$]*)['"]\s*\]\s*=(?!=)/g;
const ASSIGN_CALL = /\b(?:Reflect\.(?:set|defineProperty)|Object\.defineProperty)\(\s*(?:window|root|globalThis)\s*,\s*['"]([A-Za-z_$][\w$]*)['"]/g;
const ASSIGN_MANY = /\bObject\.assign\(\s*(?:window|root|globalThis)\s*,\s*\{([^}]*)\}/g;
/** every window global a script text defines, by any of those forms */
function definedNames(text) {
  const names = [];
  for (const re of [ASSIGN, ASSIGN_BRACKET, ASSIGN_CALL]) for (const m of text.matchAll(re)) names.push(m[1]);
  for (const m of text.matchAll(ASSIGN_MANY)) for (const key of m[1].matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*:/g)) names.push(key[1]);
  return names;
}

/** shell.js holds `renderApp` behind a setter ON PURPOSE (app/shell.js: a language pack calls renderApp(); the page assigns its own AFTER the frame is drawn and the setter chains the frame's words after it): the page's own assignment is the documented way in, not a second owner. Only a page-own script (app/<page>-page*.js) may do it. */
const HELD_BEHIND_SETTER = { renderApp: '/app/shell.js' };
function heldBehindSetter(name, files) {
  const holder = HELD_BEHIND_SETTER[name];
  return !!holder && files.has(holder) && [...files].every((file) => file === holder || /^\/app\/[a-z]+-page[\w-]*\.js$/.test(file));
}

/* ONE OWNER, SEVERAL FILES (Athi's yes of 30 Dec 2026, until 31 Jan 2027, RG-KEEP-KIT): files that only ADD to a shared kit, `root.X = root.X || {}`, replace nothing of each other's. One file that
 * assigns the name any other way makes it a collision again. */
const SHARED = /\b(window|root|globalThis)\.([A-Za-z_$][\w$]*)\s*=\s*\1\.\2\s*\|\|\s*\{\s*\}/g;
/** whether every definition of the name in this text is of the shared-kit form */
const onlyAdds = (text, name) => [...text.matchAll(SHARED)].filter((m) => m[2] === name).length === definedNames(text).filter((one) => one === name).length;

function collisions(html, read) {
  const srcs = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script[^>]*\ssrc="(\/[^"?]+)[^"]*"/g)].map((m) => m[1]);
  const seen = {};
  for (const s of srcs) {
    const text = read(s);
    if (text == null) continue;
    for (const name of definedNames(text)) (seen[name] = seen[name] || new Set()).add(s);
  }
  return Object.entries(seen).filter(([name, files]) => files.size > 1 && !heldBehindSetter(name, files) && ![...files].every((file) => onlyAdds(read(file), name))).map(([name, files]) => name + ' <- ' + [...files].join(' + '));
}

// the check itself must catch the CRM-255 shape
const fake = { '/a.js': 'root.CBRewards = api;', '/b.js': 'root.CBRewards = API;', '/c.js': 'window.Other = 1; window.Other = 2;' };
for (const [form, text] of [['Reflect.set', "Reflect.set(window, 'CBRewards', 1);"], ['Object.defineProperty', "Object.defineProperty(window, 'CBRewards', { value: 1 });"], ['window[]', "window['CBRewards'] = 1;"], ['Object.assign', 'Object.assign(window, { a: 1, CBRewards: 2 });']]) {
  if (!definedNames(text).includes('CBRewards')) { console.error('self-check failed: ' + form + ' is not seen as a definition'); process.exit(1); }
}
const html = '<script src="/a.js"></script><!-- <script src="/z.js"></script> --><script src="/b.js"></script><script src="/c.js"></script>';
const caught = collisions(html, (s) => fake[s]);
if (caught.length !== 1 || !/^CBRewards <- \/a\.js \+ \/b\.js$/.test(caught[0])) { console.error('self-check failed', caught); process.exit(1); }

/* the shared-kit form is one owner only while every file keeps to it */
const kit = { '/a.js': 'var kit = (root.CBKit = root.CBKit || {});', '/b.js': 'var kit = (root.CBKit = root.CBKit || {});', '/c.js': 'root.CBKit = api;' };
const page = (...names) => names.map((name) => '<script src="' + name + '"></script>').join('');
if (collisions(page('/a.js', '/b.js'), (s) => kit[s]).length !== 0 || collisions(page('/a.js', '/b.js', '/c.js'), (s) => kit[s]).length !== 1) { console.error('self-check failed: the shared-kit form is too wide or too narrow'); process.exit(1); }

if (!heldBehindSetter('renderApp',new Set(['/app/shell.js', '/app/network-page.js'])) || heldBehindSetter('renderApp', new Set(['/app/shell.js', '/app/cap-x.js'])) || heldBehindSetter('CBRewards', new Set(['/app/shell.js', '/app/network-page.js']))) { console.error('self-check failed: the setter-held hook exemption is too wide or too narrow'); process.exit(1); }

let bad = 0, pages = 0;
for (const h of fs.readdirSync(PUB).filter((f) => f.endsWith('.html'))) {
  pages++;
  const found = collisions(fs.readFileSync(path.join(PUB, h), 'utf8'), (s) => {
    const f = path.join(PUB, s);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  });
  for (const c of found) { bad++; console.error('FAIL  ' + h + ': ' + c); }
}
if (bad) process.exit(1);
console.log('ok  ' + pages + ' pages: no window global is assigned by two scripts of one page');
