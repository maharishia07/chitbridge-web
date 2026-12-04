/* e2e/assign-bar.test.cjs — public/app/assign-bar.js and public/app/actor-hat.js: who holds the work, the bulk buttons, and what the person reads when the server says no
 * OWNS      the unit proof for public/app/assign-bar.js (CBAssign.showsBar · heldBy · heldByText · hasHolders · bulk) and public/app/actor-hat.js (hatAssignable · jobAssignable · actorHatFields):
 *           the bar is shown to the owner or a manager only, a row with no holders key shows nothing, a refusal is the server's own sentence, a call that cannot be read says so in words,
 *           every label goes through the string layer (tx), and the styles it injects are tokens (cream and dark, 1366 and 390 wide, AA contrast, no colour of its own)
 * CALLED BY node e2e/assign-bar.test.cjs (offline, no browser: a fake window and a fake api; the browser walk of the same module is e2e/walk-assign-bulk.cjs)
 * FLOW      load the module into a fake window → call it with rows and a fake fetch → read what the page would show and which calls were made
 * CARD      01-rail-core-the-chit/assign
 * MIN walk (the browser walk of the module is e2e/walk-assign-bulk.cjs, 100 checks on a mocked api at 1366 and 390, light and dark; this file drives the same functions without a browser)
 * MIN cream-and-dark-1366-390
 * MIN aa-contrast
 * MIN could-not-read-words
 * MIN string-layer
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const BAR = 'public/app/assign-bar.js';
const LISTCTL = ['public/app/list-ctl-css.js', 'public/app/list-ctl-click.js', 'public/app/list-ctl-wire.js', 'public/app/list-ctl.js']; /* the unit's three parts load before it, in the page's order */
const HAT = 'public/app/actor-hat.js';
const PERSON = 'public/app/one-person.js';
const text = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let failures = 0;
const check = (ok, what) => {
  console.log((ok ? '  ok   ' : '  FAIL ') + what);
  if (!ok) failures++;
};
const SERVER_SENTENCE = 'Only the partner or a manager can assign clients.';

/** a fake window: storage, a document that remembers its result slot, a fetch that answers from `answers` and records every call */
function fakeWindow(session, answers) {
  const calls = [];
  const store = { cb_sess: JSON.stringify(session) };
  const slot = { className: '', hidden: true, innerHTML: '', style: '', setAttribute(name, value) { if (name === 'style') this.style = value; } };
  const quiet = [];
  const win = {
    localStorage: { getItem: (key) => (key in store ? store[key] : null) },
    location: { hostname: 'localhost' },
    document: { getElementById: (id) => (id === 'as_result' ? slot : null), head: { appendChild() {} }, createElement: () => ({}) },
    esc: (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    tx: (value) => 'T(' + value + ')',
    cbQuiet: (where, failure) => quiet.push(where + ':' + (failure && failure.message)),
    Promise,
    setTimeout: () => 0,
    clearTimeout() {},
    atob: (value) => Buffer.from(value, 'base64').toString('binary'),
    fetch: (url, init) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body) : null });
      const answer = answers.shift() || { ok: true, status: 200, json: () => Promise.resolve({}) };
      return Promise.resolve(answer);
    }
  };
  vm.runInNewContext(text(BAR), { window: win, globalThis: win }, { filename: BAR });
  vm.runInNewContext(text(PERSON), { window: win, globalThis: win }, { filename: PERSON }); /* the page loads one-person.js too (app.html, crm, employees, tasks): CBOnePerson.who is the ONE reading of a stored session */
  LISTCTL.forEach((file) => vm.runInNewContext(text(file), { window: win, globalThis: win }, { filename: file })); /* and list-ctl.js: the person popover reads every page of GET /api/actors through CBList.every (PG-3), a library every page that loads assign-bar.js also loads */
  return { win, calls, slot, quiet };
}
const reply = (ok, body) => ({ ok, status: ok ? 200 : 403, json: () => Promise.resolve(body) });
const tokenWith = (payload) => 'h.' + Buffer.from(JSON.stringify(payload)).toString('base64') + '.s';
const ownerWindow = (answers) => fakeWindow({ role: 'entity', token: 't' }, answers || []);
const heldRow = { id: 'a', role: 'adviser', holders: [{ name: 'X' }] };
/** the buttons do not return their promise: let the fake network and the reload run */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const poolOf = (opts, fake) => fake.win.CBAssign.bulk(opts).find((button) => button.id === 'pool');

(async function main() {
  const owner = ownerWindow();
  const manager = fakeWindow({ role: 'actor', token: tokenWith({ hat: 'Manager' }) }, []);
  const assistant = fakeWindow({ role: 'actor', token: tokenWith({ hat: 'act' }) }, []);
  /* W3-16 (3 Dec): the stored session keeps no id (sign-in writes token, role, name, entity, bridgeId, duty), so Mine could never match a seat. "Who am I" is CBOnePerson.who, the signed claims of the token. */
  const signed = (identityId) => 'h.' + Buffer.from(JSON.stringify({ identity_id: identityId, identity_type: 'actor', parent_entity_id: 'shop-1', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64') + '.s';
  const seatA = fakeWindow({ role: 'actor', token: signed('actor-A'), name: 'A', entity: 'Firm', bridgeId: 'CBF', duty: 'duty' }, []).win.CBAssign;
  const seatB = fakeWindow({ role: 'actor', token: signed('actor-B'), name: 'B', entity: 'Firm', bridgeId: 'CBF', duty: 'duty' }, []).win.CBAssign;
  const pickedByA = [{ id: 'c1', holders: [{ actor_id: 'actor-A', name: 'A' }] }, { id: 'c2', holders: [] }, { id: 'c3', holders: [{ actor_id: 'actor-B', name: 'B' }] }];
  check(seatA.meId() === 'actor-A' && seatB.meId() === 'actor-B', "W3-16: a seat's session with NO id stored still knows who it is (from the token's claims)");
  check(pickedByA.filter((row) => seatA.heldFilter(pickedByA).match(row, 'mine')).map((row) => row.id).join() === 'c1', "W3-16: A's Mine counts the client A picked up (and not the pool's or B's)");
  check(pickedByA.filter((row) => seatB.heldFilter(pickedByA).match(row, 'mine')).map((row) => row.id).join() === 'c3', "W3-16 both ways: B's Mine does not show A's pick-up");
  check(fakeWindow({ role: 'actor', token: signed('actor-A'), user_id: 'login-handle' }, []).win.CBAssign.meId() === 'actor-A', 'W3-16: a login handle (user_id) is never taken for the id a holder column carries');
  check(fakeWindow({ role: 'actor', token: signed('actor-A'), actor_id: 'kept-id' }, []).win.CBAssign.meId() === 'kept-id', 'an id the session does keep is still read first');
  check(fakeWindow({ role: 'actor' }, []).win.CBAssign.meId() === '', 'nobody signed in: no id');
  /* RW-02 (Athi, 3 Dec): the firm OWNER holds clients like any staff, so it has an id: its own identity */
  const ownerSees = fakeWindow({ role: 'entity', token: signed('shop-1') }, []).win.CBAssign;
  check(ownerSees.meId() === 'shop-1', 'RW-02: the owner (role entity) knows its own id from the token');
  const clientRows = (holder) => [{ id: 'c1', holders: holder ? [{ actor_id: holder, name: 'Owner' }] : [] }, { id: 'c2', holders: [] }];
  const presetOf = (win, rows) => win.queue({ key: 'k', rows, said: true, everyone: true, plug: 'client', noun: 'client', subjectOf: (row) => row.id, roleOf: () => 'adviser' }).preset.filt;
  check(JSON.stringify(presetOf(ownerSees, clientRows(null))) === '{}', 'RW-02: an owner holding NOTHING opens on Everyone (Mine would be an empty view), not Mine');
  check(presetOf(ownerSees, clientRows('shop-1')).held === 'mine', "RW-02: an owner that holds a client opens on Mine, and Mine counts it");
  check(ownerSees.heldFilter(clientRows('shop-1')).match(clientRows('shop-1')[0], 'mine') === true && ownerSees.heldFilter(clientRows('shop-1')).match(clientRows('shop-1')[1], 'mine') === false, "RW-02: the owner's Mine counts the client it holds and not the pool's");
  /* RW-01: a plain task goes as chit_ids; a client's job as plug + role + subject_ids */
  const taskRun = ownerWindow([reply(true, { assigned: 1, skipped: [] })]);
  taskRun.win.CBAssign.bulk({ said: true, plug: 'task', subjectOf: (row) => row.id, roleOf: () => '', reload() {} }).find((button) => button.id === 'pool').run([{ id: 't1', holders: [{ name: 'X' }] }]);
  await settle();
  check(taskRun.calls.length === 1 && Array.isArray(taskRun.calls[0].body.chit_ids) && taskRun.calls[0].body.chit_ids[0] === 't1' && !('plug' in taskRun.calls[0].body) && !('role' in taskRun.calls[0].body) && !('subject_ids' in taskRun.calls[0].body), 'RW-01: assigning a plain task sends chit_ids (no plug, no role, no subject_ids): ' + JSON.stringify(taskRun.calls[0] && taskRun.calls[0].body));
  const clientRun = ownerWindow([reply(true, { assigned: 1, skipped: [] })]);
  clientRun.win.CBAssign.bulk({ said: true, plug: 'client', subjectOf: (row) => row.id, roleOf: () => 'adviser', reload() {} }).find((button) => button.id === 'pool').run([{ id: 'k1', holders: [{ name: 'X' }] }]);
  await settle();
  check(clientRun.calls[0].body.plug === 'client' && clientRun.calls[0].body.role === 'adviser' && clientRun.calls[0].body.subject_ids[0] === 'k1' && !('chit_ids' in clientRun.calls[0].body), 'RW-01 the other way: a client keeps plug + role + subject_ids');
  /* A2 (18 Nov): the bar is shown on the SERVER's verdict only; a token (hat Manager included) and a role are never read */
  check(owner.win.CBAssign.showsBar() === false && manager.win.CBAssign.showsBar() === false && assistant.win.CBAssign.showsBar() === false, 'with no server verdict nobody is shown the bar: the token and the role say nothing');
  check(manager.win.CBAssign.showsBar(true) === true && owner.win.CBAssign.showsBar(false) === false && assistant.win.CBAssign.showsBar(true) === true, "the server's verdict alone decides (a manager the server approves sees it, an owner it refuses does not)");
  check(manager.quiet.length === 0, 'no token is read, so nothing is logged');
  check(assistant.win.CBAssign.bulk({}).length === 0 && manager.win.CBAssign.bulk({ plug: 'p', said: true }).map((button) => button.id).join() === 'me,assign,handover,pool', 'bulk gives four buttons (Assign to me · Assign to… · Hand over · Back to pool) when the server said yes and none when it said nothing');
  check(assistant.win.CBAssign.bulk({ plug: 'p', take: true }).map((button) => button.id).join() === 'me', 'MTX-new-4: a seat the server lets only take (may_take) gets Assign to me alone');
  /* H3 (20 Nov): the one empty state of the work queue */
  const rowsQ = [{ holders: [] }, { holders: [] }, { holders: [{ actor_id: 'x', name: 'Ben' }] }];
  const qMgr = fakeWindow({ role: 'actor', token: tokenWith({ hat: 'Manager' }), actor_id: 'me1' }, []).win.CBAssign.queue({ key: 'k', rows: rowsQ, said: true, everyone: true, plug: 'p', noun: 'client', subjectOf: (r) => r, roleOf: () => '', reload: () => null });
  const qMine = qMgr.emptyFor({ filt: { held: 'mine' }, q: '', total: 3 }), qNone = qMgr.emptyFor({ filt: { held: 'none' }, q: '', total: 3 });
  check(!!qMine && /Nothing waiting for you/.test(qMine.title) && /2 unassigned/.test(qMine.sub) && /Pick up the next one/.test(qMine.actionLabel) && typeof qMine.run === 'function', 'Mine with nothing held says "Nothing waiting for you · 2 unassigned" with ONE action, Pick up the next one');
  check(!!qNone && /Nothing unassigned/.test(qNone.title) && !qNone.actionLabel, 'Unassigned with nothing says "Nothing unassigned" and offers nothing to press');
  check(qMgr.emptyFor({ filt: { held: 'mine', other: 'x' }, q: '', total: 3 }) === null && qMgr.emptyFor({ filt: { held: 'ben' }, q: '', total: 3 }) === null, 'another narrowing too, or a person filter: the list keeps its own words');
  const qView = assistant.win.CBAssign.queue({ key: 'k', rows: [{ holders: [] }], said: false, everyone: false, plug: 'p', noun: 'client', subjectOf: (r) => r, roleOf: () => '', reload: () => null }).emptyFor({ filt: { held: 'mine' }, q: '', total: 1 });
  check(!!qView && !qView.actionLabel && !qView.run, 'a seat the server does not let assign is told what is waiting but is offered no Pick up');
  check(!manager.win.CBAssign.bulk({ plug: 'p', said: true }).some((button) => button.id === 'open'), 'there is no Open jobs button: the server opens the job (I8)');

  check(owner.win.CBAssign.heldBy({ holders: [{ name: 'Anna <Lee>' }, { name: 'Ben' }] }) === 'Anna &lt;Lee&gt;, Ben', 'Held by lists the names the server sent, escaped');
  check(owner.win.CBAssign.heldBy({ holders: [] }) === '<span style="color:var(--grey,#5B5B5B)">T(Unassigned)</span>', 'an empty holders list reads Unassigned through the string layer (tx)');
  check(owner.win.CBAssign.heldBy({}) === '' && owner.win.CBAssign.heldByText(null) === '', 'a row with no holders key (the switch is off) shows nothing');
  check(owner.win.CBAssign.heldByText({ holders: [] }) === 'T(Unassigned)', 'the plain-text column says Unassigned through the string layer');
  check(owner.win.CBAssign.hasHolders([{}, { holders: [] }]) === true && owner.win.CBAssign.hasHolders([{}]) === false, 'hasHolders is true only when a row carries the key');

  const reloads = [];
  const opts = { said: true, plug: 'p', subjectOf: (row) => row.id, roleOf: (row) => row.role, reload: () => reloads.push(1) };
  const refused = ownerWindow([reply(false, { detail: SERVER_SENTENCE })]);
  poolOf(opts, refused).run([heldRow]);
  await settle();
  check(refused.slot.innerHTML.includes(SERVER_SENTENCE) && refused.slot.style.includes('--bad'), "a refused call shows the server's own sentence, in the bad tone");
  check(reloads.length === 1, 'the list reloads after a refusal');

  const unreadableAnswer = ownerWindow([{ ok: false, status: 500, json: () => Promise.reject(new Error('not json')) }]);
  poolOf(opts, unreadableAnswer).run([heldRow]);
  await settle();
  check(
    unreadableAnswer.slot.innerHTML.includes('T(Not done.)') && unreadableAnswer.quiet.some((line) => line.startsWith('assign:json')),
    'an answer that could not be read says "Not done." in words and goes to cbQuiet'
  );

  const skipSentence = 'No job is open for this client and role.';
  const partial = ownerWindow([reply(true, { assigned: 1, skipped: [{ reason: skipSentence }, { reason: skipSentence }] })]);
  poolOf(opts, partial).run([heldRow]);
  await settle();
  check(partial.slot.innerHTML.includes('2 · ' + skipSentence) && partial.slot.innerHTML.includes('T(1 T(client) back in the pool.)'), 'skips are grouped by the server sentence with a count, and the done count goes through tx');
  /* Athi 3 Dec: over the cap a hand-assign goes through and the server's own sentence is shown as a WARNING, never as an error */
  const overloadSentence = 'Priya already has 12 of a maximum 12 tasks. This makes 13: you are overloading them.';
  const overloaded = ownerWindow([reply(true, { assigned: 1, skipped: [], access_note: overloadSentence })]);
  poolOf(opts, overloaded).run([heldRow]);
  await settle();
  check(overloaded.slot.innerHTML.includes(overloadSentence) && overloaded.slot.style.includes('--warn') && !overloaded.slot.style.includes('--bad'), "the server's overload sentence is shown in the warning tone, not the bad one: " + overloaded.slot.style.slice(0, 120));
  check(!partial.slot.style.includes('--warn') && !/overloading/.test(partial.slot.innerHTML), 'a run with no note keeps its tone and says nothing about overloading');
  check(partial.calls[0].body.target_actor_id === null && partial.calls[0].body.subject_ids[0] === 'a', 'back to pool sends target null and the row subject ids');

  const noHolder = ownerWindow();
  await noHolder.win.CBAssign.bulk(opts).find((button) => button.id === 'handover').run([{ id: 'a', role: 'adviser', holders: [] }]);
  check(noHolder.slot.innerHTML.includes('T(Nothing ticked has a holder to hand over from.)') && noHolder.calls.length === 0, 'hand over with no holder among the ticked rows says so in words and calls nothing');

  const source = text(BAR);
  /* ASSIGN-W2 (A10): no style sheet and no <dialog> of its own; colours are theme tokens inline; the popover is the library popup (ui.dialog) */
  check(!/createElement\(['"](style|dialog)|showModal/.test(source), 'assign-bar.js injects no style sheet and builds no <dialog> of its own');
  const bareColours = [...source.matchAll(/(?:color|background|border-color):\s*(?!var\()[^;}'"]*/g)].filter((hit) => /#[0-9A-Fa-f]{3,6}/.test(hit[0]));
  check(bareColours.length === 0 && /var\(--card,#fff\)/.test(source), 'every colour is a design token (var(--x, fallback)): cream and dark follow the theme');
  check(/ui\.dialog\(/.test(source) && /POP212/.test(source), 'the person popover is ui.dialog (CMP002) with its register code');
  check(/min-height:44px/.test(source), 'the touch targets are 44px');

  /* the chip: the cell is the control, shown on the server's verdict only */
  const chipWin = ownerWindow();
  const chipOpts = { said: true, plug: 'client', noun: 'client', subjectOf: (row) => row.id, roleOf: (row) => row.role };
  const chipHtml = chipWin.win.CBAssign.chip({ id: 'a', role: 'adviser', holders: [{ name: 'Anna' }] }, chipOpts);
  check(/data-as-chip/.test(chipHtml) && /Anna ▾/.test(chipHtml) && /data-as-sub="a"/.test(chipHtml), 'a held row draws a chip with the name');
  check(/\+ T\(Assign to…\)/.test(chipWin.win.CBAssign.chip({ id: 'b', role: 'adviser', holders: [] }, chipOpts)), 'an empty row draws the action itself: + Assign to…');
  check(!/data-as-chip/.test(chipWin.win.CBAssign.chip({ id: 'a', role: 'adviser', holders: [] }, { ...chipOpts, said: false })), 'with no server verdict the cell is plain words, not a button');
  check(chipWin.win.CBAssign.chip({}, chipOpts) === '', 'a row with no holders key shows nothing');

  /* fixWeb02 row 3: a bulk assign over two roles, the first goes through and the second is refused: "1 assigned, 1 refused", the reason, and Undo for the one that went */
  const twoRoles = [{ id: 'a', role: 'adviser', holders: [{ name: 'X' }] }, { id: 'b', role: 'accountant', holders: [{ name: 'Y' }] }];
  const cut = ownerWindow([reply(true, { assigned: 1, skipped: [], previous: [{ chit_id: 'c1', subject_id: 'a', actor_id: null }] }), { ok: false, status: 403, json: () => Promise.resolve({ detail: SERVER_SENTENCE }) }]);
  await poolOf({ ...opts, roleOf: (row) => row.role }, cut).run(twoRoles);
  await settle();
  check(/assigned, 1 refused/.test(cut.slot.innerHTML), 'a part-done bulk assign says how many went and how many were refused: ' + cut.slot.innerHTML.slice(0, 160));
  check(cut.slot.innerHTML.includes(SERVER_SENTENCE) && /data-as-undo/.test(cut.slot.innerHTML), 'the refusal reason is shown AND Undo stays for the one that went');
  const refusedAll = ownerWindow([{ ok: false, status: 403, json: () => Promise.resolve({ detail: SERVER_SENTENCE }) }]);
  await poolOf({ ...opts, roleOf: (row) => row.role }, refusedAll).run(twoRoles);
  await settle();
  check(refusedAll.slot.innerHTML.includes(SERVER_SENTENCE) && !/refused/.test(refusedAll.slot.innerHTML) && !/data-as-undo/.test(refusedAll.slot.innerHTML), 'nothing went through: the plain refusal, no count, no Undo');
  /* fixWeb02 row 6: a network failure is said in words, never silent */
  const offline = ownerWindow([{ then: (resolve, reject) => reject(new Error('offline')) }]);
  await poolOf(opts, offline).run([heldRow]);
  await settle();
  check(/No connection, nothing was sent/.test(offline.slot.innerHTML) && offline.quiet.some((line) => /assign:network/.test(line)), 'no network: "No connection, nothing was sent." is said and counted in cbQuiet');

  /* Undo reads the holders the server returned */
  const undoWin = ownerWindow([reply(true, { assigned: 2, skipped: [], previous: [{ chit_id: 'c1', subject_id: 'a', actor_id: 'ben' }, { chit_id: 'c2', subject_id: 'b', actor_id: null }] }), reply(true, { assigned: 2 })]);
  await poolOf(opts, undoWin).run([heldRow, { id: 'b', role: 'adviser', holders: [{ name: 'Y' }] }]);
  await settle();
  check(/data-as-undo/.test(undoWin.slot.innerHTML), 'the result line carries Undo when the answer returned the previous holders');
  const noPrev = ownerWindow([reply(true, { assigned: 1, skipped: [] })]);
  await poolOf(opts, noPrev).run([heldRow]);
  await settle();
  check(!/data-as-undo/.test(noPrev.slot.innerHTML), 'no previous holders in the answer, no Undo');

  /* L12: the one vocabulary, the quick views and the filter by person */
  const views = owner.win.CBAssign.quickViews();
  check(views.items.map((v) => v.label).join('|') === 'T(Mine)|T(Unassigned)|T(Everyone)' && views.merge === true, 'quick views: Mine · Unassigned · Everyone');
  const rowsHeld = [{ holders: [{ actor_id: 'ben', name: 'Ben' }] }, { holders: [] }, { holders: [{ actor_id: 'anna', name: 'Anna' }] }];
  const filter = owner.win.CBAssign.heldFilter(rowsHeld);
  check(filter.options.map((o) => o[0]).join(',') === 'none,mine,anna,ben', 'the Held by filter lists Unassigned, Mine and each person who holds a client');
  check(rowsHeld.filter((r) => filter.match(r, 'none')).length === 1 && rowsHeld.filter((r) => filter.match(r, 'ben')).length === 1 && rowsHeld.filter((r) => filter.match(r, 'mine')).length === 0, 'the filter matches Unassigned and a person by the server holder id');

  const context = { accessLevelOf: (value) => (value === 'view' ? 'commenter' : 'editor') };
  vm.runInNewContext(text(HAT) + '\nthis.out = { hatAssignable, jobAssignable, actorHatFields };', context);
  const hatApi = context.out;
  check(hatApi.hatAssignable({ assignable: false, hat: 'act' }) === false && hatApi.hatAssignable({ assignable: true, hat: 'view' }) === true, "hatAssignable takes the server's flag over the hat");
  check(hatApi.hatAssignable('view') === false && hatApi.hatAssignable({ hat: 'act' }) === true, 'a bare hat, or an actor with no flag, falls back to the editor test');
  check(hatApi.jobAssignable({ jobAssignable: true }) === true && hatApi.jobAssignable({}) === false && hatApi.jobAssignable('x') === false, 'jobAssignable is true only when the server said so');
  const fields = hatApi.actorHatFields({ hat: 'manager', assignable: true, job_assignable: true });
  check(fields.hat === 'manager' && fields.assignable === true && fields.jobAssignable === true, 'actorHatFields maps the hat and both flags');
  const empty = hatApi.actorHatFields({});
  check(empty.hat === 'act' && empty.assignable === undefined && empty.jobAssignable === false, 'a row with none of them gets hat act, no assignable answer, and jobAssignable false');

  /* ASSIGN-W3 (18 Nov): Holds, My work, and a plug written by its own route (opts.write) */
  const holdsWin = ownerWindow([reply(true, { people: [{ actor_id: 'p1', name: 'Anna', total: 3, followups: 1, plugs: [{ plug: 'task', count: 2 }, { plug: 'followup', count: 1 }] }] }), reply(false, { detail: 'Only the partner or a manager can see this.' }), reply(true, { total: 2, plugs: [], rows: [] })]);
  const holdsOk = await holdsWin.win.CBAssign.holds();
  check(holdsOk.people.length === 1 && holdsOk.people[0].total === 3 && holdsWin.calls[0].url.endsWith('/api/chits/holds'), 'holds() reads GET /api/chits/holds and hands back the server counts');
  const holdsNo = await holdsWin.win.CBAssign.holds();
  check(holdsNo.people === null && holdsNo.why === 'Only the partner or a manager can see this.', "a seat that may not read holds gets the server's sentence and no people");
  const mine = await holdsWin.win.CBAssign.myWork(5);
  check(mine.total === 2 && holdsWin.calls[2].url.endsWith('/api/chits/my-work?limit=5'), 'myWork() reads GET /api/chits/my-work');
  const written = [];
  const writeWin = ownerWindow();
  const wopts = { plug: 'followup', noun: 'follow-up', said: true, subjectOf: (r) => r.id, roleOf: () => '', heldOf: (r) => !!r.held, reload: () => null, write: (ids, target) => { written.push([ids, target]); return Promise.resolve({ ok: true, assigned: ids.length, skipped: [], previous: ids.map((id) => ({ subject_id: id, actor_id: 'old' })) }); } };
  await writeWin.win.CBAssign.bulk(wopts).find((button) => button.id === 'pool').run([{ id: 'f1', held: true }, { id: 'f2', held: true }]);
  await settle();
  check(written.length === 1 && written[0][0].join() === 'f1,f2' && written[0][1] === null && writeWin.calls.length === 0, 'a plug with its own writer is written through opts.write, never through assign-bulk');

  /* the Held-by cell (Athi 21 Nov): initials chip when held, nothing when not; the keys find the row by its data */
  const cellOpts = { plug: 'client', said: true, subjectOf: (r) => r.id, roleOf: () => 'adviser' };
  const cellHeld = owner.win.CBAssign.heldCell({ id: 'c1', holders: [{ name: 'Priya Shah' }] }, cellOpts), cellFree = owner.win.CBAssign.heldCell({ id: 'c2', holders: [] }, cellOpts);
  check(/>PS<\/button>/.test(cellHeld) && /title="Priya Shah"/.test(cellHeld) && /data-as-held="1"/.test(cellHeld) && /as-ghost/.test(cellFree) && !/—|\+ /.test(cellFree) && />\s*<\/button>/.test(cellFree) && /data-as-held="0"/.test(cellFree), 'the Held by cell: an assigned row shows only the holders initials chip (press = reassign); an unassigned row shows nothing, a ghost control on hover, focus or tap');
  check(!/data-as-chip/.test(owner.win.CBAssign.heldCell({ id: 'c3', holders: [] }, Object.assign({}, cellOpts, { said: false }))), 'with no server verdict the cell carries no assign facts');
  /* WALKFIX-1119 (walk 19 Nov, W3 · W7 · W8): the person popover, driven through a fake popup host */
  const PEOPLE = { actors: [{ actor_id: 'p1', display_name: 'Priya Shah', job_assignable: true, open_load: 0, suggested: true }, { actor_id: 'v1', display_name: 'Vera View', job_assignable: false, assign_blocked: 'view_only' }], suggested: 'p1' };
  /** a window with a popup host: ui.dialog keeps what it was given, modal/closeModal count, and two bodies stand on the page (a decoy sheet first, then the popup's own) */
  function popupWindow(answers, firm) {
    const fake = ownerWindow(answers);
    const seen = { dialog: null, closed: 0, decoyHits: 0, handler: null };
    const popupBody = { addEventListener(kind, fn) { if (kind === 'click') seen.handler = fn; }, querySelector: (sel) => (/assign-note/.test(sel) ? { value: '' } : null) };
    const decoy = { addEventListener() { seen.decoyHits++; }, querySelector: () => null };
    const anchor = { closest: (sel) => (sel === '.mbody' ? popupBody : null) };
    fake.win.document.querySelector = (sel) => (sel === '[data-as-people]' ? anchor : /modalhost|dialog[open]/.test(sel) ? decoy : null);
    fake.win.ui = { dialog: (spec) => { seen.dialog = spec; } };
    fake.win.modal = () => {};
    fake.win.closeModal = () => { seen.closed++; };
    if (firm) fake.win.CBPractice = { isFirm: () => true };
    return Object.assign(fake, { seen });
  }
  const popOpts = { plug: 'client', noun: 'client', said: true, subjectOf: (r) => r.id, roleOf: () => 'adviser', reload: () => null };
  const popup = popupWindow([reply(true, PEOPLE), reply(true, { assigned: 1, skipped: [], previous: [] })]);
  popup.win.CBAssign.bulk(popOpts).find((button) => button.id === 'assign').run([{ id: 'c1' }]);
  await settle();
  const popBody = popup.seen.dialog ? popup.seen.dialog.body : '';
  check(/data-testid="assign-person-p1"/.test(popBody) && !/assign-person-v1/.test(popBody), 'W7 the person who may hold is listed; the view-only person is not a choice');
  check(/data-testid="assign-viewonly"/.test(popBody) && /Vera View is view-only — change what they can do to assign/.test(popBody), 'W7 the view-only person is NAMED with what to change, not silently missing');
  /* walk 19 Nov: the api's own reason (assign_blocked: 'view_only', api #1378) names the person, with no access_level sent; a person blocked for another reason is not called view-only */
  const REASONED = { actors: [{ actor_id: 'p1', display_name: 'Priya Shah', job_assignable: true, open_load: 0 }, { actor_id: 'v2', display_name: 'Wes Watcher', job_assignable: false, assign_blocked: 'view_only' }, { actor_id: 'o1', display_name: 'Olly Off', job_assignable: false, assign_blocked: 'switched_off', access_level: 'viewer' }] };
  const reasoned = popupWindow([reply(true, REASONED), reply(true, { assigned: 1, skipped: [], previous: [] })]);
  reasoned.win.CBAssign.bulk(popOpts).find((button) => button.id === 'assign').run([{ id: 'c1' }]);
  await settle();
  const reasonedBody = reasoned.seen.dialog ? reasoned.seen.dialog.body : '';
  check(/Wes Watcher is view-only — change what they can do to assign/.test(reasonedBody) && !/Olly Off is view-only/.test(reasonedBody), 'W7 the server reason names the view-only person; another reason is not called view-only');
  check(popup.seen.handler !== null && popup.seen.decoyHits === 0, 'W8 the click handler stands on the body that holds the list, not on another sheet that happens to come first');
  popup.seen.handler({ target: { closest: () => ({ hasAttribute: () => false, getAttribute: (name) => (name === 'data-as-pick' ? 'p1' : null) }) } });
  await settle();
  const assignCall = popup.calls.find((call) => /assign-bulk$/.test(call.url));
  check(popup.seen.closed === 1 && assignCall && assignCall.body.target_actor_id === 'p1' && assignCall.body.subject_ids.join() === 'c1', 'W8 pressing the person row closes the popup and assigns: POST assign-bulk with that person and the ticked client');
  check(popup.slot.innerHTML.includes('Priya Shah') && popup.slot.innerHTML.includes('assigned to'), 'W8 and the result line says who now holds it');
  const refusing = popupWindow([reply(true, PEOPLE)]);
  refusing.win.closeModal = () => { throw new Error('boom'); };
  refusing.win.CBAssign.bulk(popOpts).find((button) => button.id === 'assign').run([{ id: 'c1' }]);
  await settle();
  refusing.seen.handler({ target: { closest: () => ({ hasAttribute: () => false, getAttribute: () => 'p1' }) } });
  await settle();
  check(/Not done/.test(refusing.slot.innerHTML) && refusing.quiet.some((line) => /assign:pick/.test(line)), 'W8 a failure while assigning is said in words (never a dialog that just stays open)');
  const nobody = popupWindow([reply(true, { actors: [] })]);
  nobody.win.CBAssign.bulk(popOpts).find((button) => button.id === 'assign').run([{ id: 'c1' }]);
  await settle();
  const nobodyBody = nobody.seen.dialog.body;
  check(nobodyBody.includes('No one in your team yet') && nobodyBody.includes('<a href="/employees.html"') && nobodyBody.includes('data-testid="assign-add-person"') && nobodyBody.includes('>T(Add a person)</a>'), 'W3 an empty list says no one is there yet, with Add a person linking to employees.html');
  const firmNobody = popupWindow([reply(true, { actors: [] })], true);
  firmNobody.win.CBAssign.bulk(popOpts).find((button) => button.id === 'assign').run([{ id: 'c1' }]);
  await settle();
  check(/No one in your practice yet/.test(firmNobody.seen.dialog.body), 'W3 a practice reads "No one in your practice yet"');
  check(!/assign-empty/.test(popBody), 'W3 the empty words are not shown when someone can hold the work');

  console.log(failures ? '\nFAIL ' + failures : '\nall ok');
  process.exit(failures ? 1 : 0);
})();
/* A2 + A5 (18 Nov), on the source itself: no token read, and the person picker starts on a prompt with Assign off */
(function sourceChecks() {
  const src = text(BAR);
  check(!/atob|payload\.hat|hatOfToken/.test(src), 'assign-bar.js reads no token and no hat');
  check(/b\.style\.display = off \? 'none' : 'flex'/.test(src), 'the search hides a row by its display as well as [hidden] (the row has an inline display:flex that beats [hidden])');
  check(!/selected disabled/.test(src), 'the popover pre-chooses nobody: every person is one press');
})();
