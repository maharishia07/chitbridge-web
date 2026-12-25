'use strict';
/**
 * tools/graph/test-links.cjs — which module a test reaches without requiring it: a path it names, a page it opens, a process it starts (CON-210, 25 Dec 2026).
 * OWNER     cb-qa
 * CARD      TO-CARD/maintainability
 * OWNS      linkNamedFiles (a path written as a string, or started by spawn( / spawnSync( / fork() · linkPageScripts (the scripts of a page it opens)
 * CALLED BY tools/graph/graph.cjs (every test file) · tests/trace-layer.test.cjs
 * FLOW      a test file's scan ──▶ names ──▶ the one file of that repo ──▶ a tested-by edge
 * A started name is linked only when exactly one file of that repo ends with it: two files of the same name link to neither.
 */
/** a test naming a module by path string → that module's file node (web: app/ engine/ tools/ scripts/; api: lib/ routes/ … tools/ scripts/) */
const FILE_NAMED = {
  web: [/(?:^|[\/'"\s])(?:public\/)?((?:app|engine)\/[\w.-]+\.js|cb-sw\.js)$/, /(?:^|[\/'"\s])((?:tools|scripts)\/[\w.\/-]+\.(?:cjs|js|mjs))$/],
  api: [
    /(?:^|[\/'"\s])((?:lib|routes|middleware|src|governance|tools|scripts)\/[\w.\/-]+?)(?:\.c?js)?$/,
    /(?:^|[\/'"\s])(tools\/tally-connector\/[\w.-]+\.html)$/
  ],
  engines: [/(?:^|[\/'"\s])((?:src|tools)\/[\w.\/-]+\.c?js)$/]
};
/** the node id a test's string names, or null — the name may come without its extension (path.join(API, 'lib', 'rail')), a web
 *  file may sit under public/, and a counter page is a screen node (INT7b) */
function fileNamedBy(repo, text, byId) {
  for (const pattern of FILE_NAMED[repo] || []) {
    const match = pattern.exec(text);
    if (!match) continue;
    const relPaths = [match[1], match[1] + '.js', match[1] + '.cjs'];
    const candidates = ['file:' + repo + ':public/', 'file:' + repo + ':', 'screen:' + repo + ':'].flatMap((prefix) =>
      relPaths.map((relPath) => prefix + relPath)
    );
    const found = candidates.find((id) => byId.has(id));
    if (found) return found;
  }
  return null;
}
/** a test that OPENS a page drives the scripts that page loads with <script src> (not the workshop app.html, whose caps load lazily) — INT7b */
function linkPageScripts(page, testFile, resolveWebSrc, edge) {
  if (!page || page.rel === 'public/app.html') return;
  for (const script of page.scripts || []) {
    const file = resolveWebSrc(page, script.src);
    if (file) edge(file.id, testFile.id, 'tested-by', 'page');
  }
}
/** every module a test names by path string gets a tested-by edge (READ-GUARD: the trace row of a tool or a lib) */
function linkNamedFiles(testFile, byId, edge) {
  const named = testFile.scan.strings.concat(testFile.scan.joinedPaths || []); /* a path.join(...) of string segments names a file too (INT7b) */
  for (const text of named) {
    const file = fileNamedBy(testFile.repo, text.text, byId);
    if (file) edge(file, testFile.id, 'tested-by', 'reads');
  }
  linkSpawned(testFile, byId, edge);
}

const CALL = /\b(?:spawn|spawnSync|fork)\s*\(/g;

/** where the call opened at `open` ends, counted on the code with strings blanked */
function closeOf(code, open) {
  let depth = 0;
  for (let at = open; at < code.length; at++) {
    if (code[at] === '(') depth++;
    else if (code[at] === ')' && --depth === 0) return at;
  }
  return code.length;
}

/** the script names written inside the file's spawn and fork calls */
function spawnedNames(scan) {
  const names = new Set();
  for (const call of scan.code.matchAll(CALL)) {
    const open = call.index + call[0].length - 1,
      close = closeOf(scan.code, open);
    for (const text of scan.strings) if (text.start > open && text.start < close && /[\w-]\.c?js$/.test(text.text)) names.add(text.text.replace(/^\.\//, ''));
  }
  return [...names];
}

function linkSpawned(testFile, byId, edge) {
  const prefix = 'file:' + testFile.repo + ':';
  for (const name of spawnedNames(testFile.scan)) {
    const found = [...byId.keys()].filter((id) => id.startsWith(prefix) && (id === prefix + name || id.endsWith('/' + name)));
    if (found.length === 1) edge(found[0], testFile.id, 'tested-by', 'spawns');
  }
}

module.exports = { linkPageScripts, linkNamedFiles, linkSpawned, spawnedNames };
