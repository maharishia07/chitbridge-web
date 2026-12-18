'use strict';
// @type: unit
/**
 * home-todo-count.test.cjs - FW-06 (d), 18 Dec 2026: Home never says "Nothing waiting" while To do has rows.
 *
 * OWNS      the proof of shell-facts.js askTodo: the Accounts card sends figures.todo ('ask' | 'none'); on 'ask' the page asks GET /api/books/todo?count=1 ONCE, after every card has answered,
 *           and says "N to do" / "Nothing to do" from the answer; a slow ask shows "Checking To do..." only after 400 ms; a 500 or 15 s shows the dash, never a claim;
 *           the line is in the first paint (same slot, no layout shift) and carries data-read pending until it lands; no request on an auditor / no-money seat; the literal "Nothing waiting" is not in Home's files.
 * CALLED BY ci.yml (the unit checks): node e2e/home-todo-count.test.cjs
 * FLOW      load shell-facts.js into a vm with a fake spot and fake timers -> read() -> stub get() -> look at the slot, the requests, the Needs-you calls
 * CARD      26-reporting-mis-and-bi (Home facts), 14-accounting (To do)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

/** a page with one Accounts card; `answers` maps a url to a function returning a promise */
function page(answers) {
  const timers = []; let now = 0;
  const root = { Promise, setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn, live: true }); return timers.length - 1; }, clearTimeout: (id) => { if (timers[id]) timers[id].live = false; }, document: {} };
  root.window = root; vm.createContext(root); vm.runInContext(app('shell-facts.js'), root);
  const attrs = {}, cardAttrs = {};
  const slotAttrs = {}; const slot = { textContent: '', innerHTML: '', setAttribute: (k, v) => { slotAttrs[k] = v; }, getAttribute: (k) => (k in slotAttrs ? slotAttrs[k] : null) };
  const spot = {
    html: '', innerHTML: '', parentNode: { setAttribute: (k, v) => { cardAttrs[k] = v; }, removeAttribute: (k) => { delete cardAttrs[k]; } },
    setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => (k in attrs ? attrs[k] : null),
    querySelector: (sel) => { if (!/shell-todo/.test(sel) || !/shell-todo/.test(spot.innerHTML)) return null; for (const k of Object.keys(slotAttrs)) delete slotAttrs[k]; if (!spot._fresh) return slot; return slot; }
  };
  Object.defineProperty(spot, 'innerHTML', { get() { return this.html; }, set(value) { this.html = value; if (/shell-todo/.test(value)) { for (const k of Object.keys(slotAttrs)) delete slotAttrs[k]; slotAttrs['data-read'] = 'pending'; slot.textContent = ''; slot.innerHTML = ''; } } });
  spot.querySelector = (sel) => (/shell-todo/.test(sel) && /shell-todo/.test(spot.html) ? slot : null);
  const asked = [], needsCalls = [], badges = [];
  const card = { id: 'accounts', state: 'built', facts: '/api/facts/accounts', name: 'Accounts' };
  const ctx = {
    el: { setAttribute() {}, removeAttribute() {} }, person: { id: 1 }, S: { manifest: true }, shown: () => [card], $: () => spot, routeOf: () => '#', W: { factsFailed: 'Could not read' },
    get: (url) => { asked.push(url); return answers[url](); },
    noteNeeds: (c, state) => { needsCalls.push(state); return state; },
    cardState: (reply, lines) => reply.state || (lines.length ? 'in_use' : ''),
    paintBadges: () => badges.push(1), factsHTML: (c, lines, state) => '<b>' + state + '</b>', lineHTML: () => '', trendHTML: () => ''
  };
  const lib = root.CBShellFacts, words = { state: { needs_you: 'Needs you', in_use: 'In use', not_started: 'Not started' }, setUp: 'Set up', todoChecking: 'Checking To do…', todoNone: 'Nothing to do', todoCount: (n) => n + ' to do', moreTitle: () => '', moreWord: 'more' };
  lib.painters(words, (x) => x);
  const facts = lib.create(ctx);
  const tick = async (ms) => { now += ms; for (const t of timers) if (t.live && t.at <= now) { t.live = false; t.fn(); } for (let i = 0; i < 30; i++) await Promise.resolve(); };
  return { facts, spot, slot, asked, needsCalls, badges, cardAttrs, tick, slotAttrs };
}
const reply = (todo, state) => ({ state: state || 'in_use', lines: [], figures: { todo } });
const later = () => { let go; const promise = new Promise((ok, no) => { go = { ok, no }; }); return { promise, go }; };

(async () => {
  /* 1. the slow answer: nothing is claimed while it is out; "Checking To do..." only after 400 ms; then the count and the strip */
  const wait = later();
  let p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask')), '/api/books/todo?count=1': () => wait.promise });
  p.facts.read(); await p.tick(0);
  check(/shell-todo/.test(p.spot.html) && p.slotAttrs['data-read'] === 'pending', 'the line is in the first paint and carries data-read pending');
  check(p.asked.filter((u) => /todo/.test(u)).length === 1, 'the count is asked once, after the card answered');
  check(p.slot.textContent === '', 'nothing is shown before 400 ms (not "Nothing waiting", not "Checking")');
  const firstHtml = p.spot.html;
  await p.tick(450);
  check(p.slot.textContent === 'Checking To do…', 'after 400 ms a muted "Checking To do…" fills the same slot');
  wait.go.ok({ rows: 1, nothing_waiting: false });
  await p.tick(0);
  check(p.slot.textContent === '1 to do' && p.slotAttrs['data-read'] === 'ok', 'the answer replaces it in place: "1 to do", data-read ok');
  check(p.needsCalls[p.needsCalls.length - 1] === 'needs_you' && p.cardAttrs['data-needs-n'] === '1' && p.badges.length >= 2, 'noteNeeds says needs_you, data-needs-n is 1, the badges are painted again');
  check(/flex:0 0 8em/.test(firstHtml) && /flex:0 0 8em/.test(p.spot.html), 'the slot has the same reserved width before and after (no layout shift)');
  check(!/Nothing waiting/.test(firstHtml + p.spot.html + p.slot.textContent), 'the words "Nothing waiting" never appear');

  /* 2. only cash bills waiting: a row the Day book calls quiet -> "1 to do" and the card is NOT moved to needs_you */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask')), '/api/books/todo?count=1': () => Promise.resolve({ rows: 1, nothing_waiting: true }) });
  p.facts.read(); await p.tick(0);
  check(p.slot.textContent === '1 to do' && p.needsCalls[p.needsCalls.length - 1] === 'in_use', 'one quiet row says "1 to do" and the card stays in use');
  /* 3. no rows */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask')), '/api/books/todo?count=1': () => Promise.resolve({ rows: 0, nothing_waiting: true }) });
  p.facts.read(); await p.tick(0);
  check(p.slot.textContent === 'Nothing to do' && p.cardAttrs['data-needs-n'] === undefined, 'no rows say "Nothing to do" and no count is carried');
  /* 4. a 500 shows the dash, and is asked again on the next paint */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask')), '/api/books/todo?count=1': () => Promise.reject({ status: 500 }) });
  p.facts.read(); await p.tick(0);
  check(p.slotAttrs['data-read'] === 'failed' && /—/.test(p.slot.innerHTML) && !/to do|Nothing/.test(p.slot.textContent + p.slot.innerHTML), 'a 500 shows the dash, no claim');
  /* 5. a stuck answer: 15 s gives up with the dash */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask')), '/api/books/todo?count=1': () => new Promise(() => {}) });
  p.facts.read(); await p.tick(0); await p.tick(15100);
  check(p.slotAttrs['data-read'] === 'failed' && /—/.test(p.slot.innerHTML), 'more than 15 s shows the dash, never "Checking" for ever');
  /* 6. the auditor and no-money seats: todo none, not one request, no slot */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('none')) });
  p.facts.read(); await p.tick(0);
  check(!p.asked.some((u) => /todo/.test(u)) && !/shell-todo/.test(p.spot.html), 'figures.todo none: no /todo request and no slot');
  p = page({ '/api/facts/accounts': () => Promise.resolve({ lines: [], figures: {} }) });
  p.facts.read(); await p.tick(0);
  check(!p.asked.some((u) => /todo/.test(u)), 'a card with no figures.todo asks nothing');
  /* 7. not started: nothing to count */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask', 'not_started')) });
  p.facts.read(); await p.tick(0);
  check(!p.asked.some((u) => /todo/.test(u)), 'a card that is not started does not ask');
  /* 8. one ask per page load, however many paints (the firm's one card, a second read) */
  p = page({ '/api/facts/accounts': () => Promise.resolve(reply('ask')), '/api/books/todo?count=1': () => Promise.resolve({ rows: 2, nothing_waiting: false }) });
  p.facts.read(); await p.tick(0); p.facts.read(); await p.tick(0);
  check(p.asked.filter((u) => /todo/.test(u)).length === 1, 'two paints of Home ask the count once (factsOnce)');

  /* 9. the guard: Home's own files never carry the literal; the practice tiles never call /todo */
  const homeFiles = fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((n) => /^(shell|home)[\w-]*\.js$/.test(n));
  check(homeFiles.length >= 3 && homeFiles.every((n) => !/Nothing waiting\b(?! for you| here)/.test(app(n))), 'no "Nothing waiting" literal in Home files (' + homeFiles.length + ' files)');
  check(!/books\/todo/.test(app('books-practice.js')), 'the practice tiles never ask /todo per client');
  console.log(failures ? failures + ' FAILED' : 'all ok');
  process.exitCode = failures ? 1 : 0;
})();
