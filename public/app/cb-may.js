/**
 * cb-may.js — CBMay: an action control is live only when the server says this seat may call it (REQ-ACTION-GRANT, docs PR #170).
 *
 * ID        BKS016
 * OWNER     cb-ux-locale
 * RISK      security
 * OWNS      the ONE web reader of the server's per-action answer GET /api/books/may?screen= (`{ may: { "VERB /path": { ok, why, show, depends? } } }`): load · read · gate · of · button · drop.
 *           No screen asks who the seat is (SESSION.role, bkIsOwner, peOwner): it asks CBMay.of(key). The server still checks every write; this decides only what a screen OFFERS.
 * CALLED BY public/accounts.html and public/network.html (script tag) · cap-period.js (peBtn, the asset, BAS and accrual screens) · cap-period-accruals.js · books-grant-member.js · e2e/action-grant.test.cjs
 * FLOW      screen opens → CBMay.read(screen) (one read per session, shop, acting seat and screen; kept 5 minutes; any refused write drops it) → CBMay.of(key) → button(key, html) draws live, greyed WITH the sentence, or not at all
 *           first paint: before the answer arrives, or if it cannot be read, of() is { ok:false } with a sentence, so a control is never drawn live on a guess (fail closed)
 * CARD      28-platform-and-operations/api-standard
 */
'use strict';
const CB_MAY_MAX_AGE_MS = 5 * 60 * 1000;
/* the opening of the first control in the html handed in: the markup itself (and its code, data-cbsid) stays where the screen wrote it */
const CB_MAY_OPEN = /<(button)(?=[\s>])/;
const CB_MAY_WAITING = 'Checking what you may do';
const CB_MAY_FAILED = 'Could not check what you may do';
const cbMayKept = {}; /* "<seat>|<screen>" -> { at, may } */
const cbMayFailed = {}; /* "<seat>|<screen>" -> true after an unreadable answer */

/** the books a firm seat works in, as part of who is asking ('' for a seat in its own books) */
function cbMayActingKey() {
  const acting = typeof CBBooksActing !== 'undefined' && CBBooksActing.current ? CBBooksActing.current() : null;
  return acting ? String(acting.store && acting.store.id) + '>' + String(acting.role) : '';
}
/** who is asking: the session token and the books it acts in, so one seat's answer is never shown to another (a different sign-in or client drops it) */
function cbMaySeatKey() {
  const session = typeof SESSION !== 'undefined' && SESSION ? SESSION : {};
  return String(session.token || session.entityId || '') + '>' + cbMayActingKey();
}
const cbMaySlot = (screen) => cbMaySeatKey() + '|' + screen;
const cbMayFresh = (entry) => !!entry && Date.now() - entry.at < CB_MAY_MAX_AGE_MS;

/** read the screen's answer once; `fetcher(screen)` is the page's own api call, so its auth, acting header and error capture apply. Never rejects: an unreadable answer is kept as "could not check". */
function cbMayLoad(screen, fetcher) {
  const key = cbMaySlot(screen);
  cbMaySweep(); /* a seat or acting books that are gone leave no answer behind */
  if (cbMayFresh(cbMayKept[key])) return Promise.resolve(cbMayKept[key].may);
  return Promise.resolve()
    .then(() => fetcher(screen))
    .then((reply) => {
      const may = (reply && reply.may) || reply;
      if (!may || typeof may !== 'object') throw new Error('no may answer');
      cbMayKept[key] = { at: Date.now(), may };
      delete cbMayFailed[key];
      return may;
    })
    .catch((error) => {
      console.warn('cb-may: could not read what this seat may do on ' + screen + ' (' + (error && error.message) + '); every control stays greyed');
      cbMayFailed[key] = true;
      return {};
    });
}
/** the screens read for this seat that name the action */
function cbMayNaming(prefix, actionKey) {
  return Object.keys(cbMayKept).filter((name) => name.indexOf(prefix) === 0 && cbMayFresh(cbMayKept[name]) && cbMayKept[name].may[actionKey]);
}
/** the answer for one action, searched across the screens read for this seat: { ok, why, show, depends } (never live without an answer) */
function cbMayOf(actionKey) {
  const prefix = cbMaySeatKey() + '|';
  const names = cbMayNaming(prefix, actionKey);
  if (names.length) {
    const answer = cbMayKept[names[0]].may[actionKey];
    return { ok: answer.ok === true, why: answer.why || '', show: answer.show !== false, depends: answer.depends === true };
  }
  const unreadable = Object.keys(cbMayFailed).some((name) => name.indexOf(prefix) === 0);
  return { ok: false, why: unreadable ? CB_MAY_FAILED : CB_MAY_WAITING, show: true, depends: false };
}
/** the control's html as the seat may have it: '' when not drawn (show false), the first button disabled with `title` and a visible reason line when greyed, else with data-may only */
function cbMayButton(actionKey, html, asLine) {
  if (!actionKey || actionKey === '-') return html; /* a control that calls nothing (Cancel) */
  const answer = cbMayOf(actionKey);
  if (!answer.show) return '';
  const mark = ' data-may="' + esc(actionKey) + '"';
  if (answer.ok) return html.replace(CB_MAY_OPEN, '<$1' + mark);
  const grey = html.replace(CB_MAY_OPEN, '<$1' + mark + ' disabled aria-disabled="true" title="' + esc(answer.why) + '"');
  return asLine === false ? grey : grey + '<span class="may-why" data-testid="may-why">' + esc(answer.why) + '</span>';
}
/** the page's own read of one screen: the api() of core.js (accounts.html only: network.html reads through CBMay.load with its own fetcher) carries the session and the acting header */
function cbMayRead(screen) {
  return cbMayLoad(screen, () => globalThis.api('booksMay', { query: { screen } }));
}
/** read the screen, then say why the READ itself is refused: '' when the seat may read, else the server's sentence, or `own` (the screen's words) once the server has answered */
function cbMayGate(screen, actionKey, own) {
  return cbMayRead(screen).then(() => {
    const answer = cbMayOf(actionKey);
    if (answer.ok) return '';
    return answer.why === CB_MAY_WAITING || answer.why === CB_MAY_FAILED ? answer.why : own;
  });
}
/** forget every answer that does not belong to the seat asking now (another sign-in, another client's books, another role in them) */
function cbMaySweep() {
  const prefix = cbMaySeatKey() + '|';
  [cbMayKept, cbMayFailed].forEach((table) => Object.keys(table).filter((name) => name.indexOf(prefix) !== 0).forEach((name) => delete table[name]));
}
/** a call of these screens was answered 403: the server and the map disagree, so every answer of this seat is forgotten and the next paint asks again (a refused control can not stay live for 5 minutes) */
function cbMayRefused(error) {
  if (error && error.status !== 403) return;
  const prefix = cbMaySeatKey() + '|';
  [cbMayKept, cbMayFailed].forEach((table) => Object.keys(table).filter((name) => name.indexOf(prefix) === 0).forEach((name) => delete table[name]));
}
/** how many answers are kept (tests) */
const cbMayCount = () => Object.keys(cbMayKept).length;
/** a refused write was answered 403: forget the screen's answer so the next paint asks again */
function cbMayDrop(screen) {
  delete cbMayKept[cbMaySlot(screen)];
  delete cbMayFailed[cbMaySlot(screen)];
}
/** tests only: forget everything */
function cbMayReset() {
  Object.keys(cbMayKept).forEach((name) => delete cbMayKept[name]);
  Object.keys(cbMayFailed).forEach((name) => delete cbMayFailed[name]);
}

const CBMay = { load: cbMayLoad, read: cbMayRead, gate: cbMayGate, of: cbMayOf, button: cbMayButton, drop: cbMayDrop, refused: cbMayRefused, count: cbMayCount, reset: cbMayReset, WAITING: CB_MAY_WAITING, FAILED: CB_MAY_FAILED };
if (typeof EP !== 'undefined' && !EP.booksMay) EP.booksMay = { m: 'GET', p: '/api/books/may' }; /* the page's route table (core.js): one entry, read by api('booksMay') */
if (typeof module !== 'undefined' && module.exports) module.exports = CBMay;
