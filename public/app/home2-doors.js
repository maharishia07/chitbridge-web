/* home2-doors.js — CBHomeDoors: the doors of Home's "Do first" and the one number over them (its own file: home2.js sits at its file-size ceiling).
 * ID        LIB100
 * OWNER     cb-ux-locale
 * OWNS      which doors Do first has, what each counts, and the big digit. A thing is known by what it counts (its key), never by its sentence: each key is one door, the card's own door wins,
 *           the digit is the sum of what the doors count. A card counts its To do rows, else the whole number its line carries as `value`; a line that carries `money` is an AMOUNT and is one thing.
 * CALLED BY public/app/home2.js (doorsOf, needsCount). A new line under Do first gives its door here, as `extra`, with its own key.
 * FLOW      the cards' doors -> the work figures' doors (new orders, tasks for you; above zero only) -> the extra doors -> the digit
 * CARD      26-reporting-mis-and-bi/home-facts
 * RISK      plain
 */
(function (root) {
  'use strict';
  /** the line a card says on its door: its first needs-you line, else its first (the one home2.js factOf reads) */
  function shownLine(lines) {
    var list = lines || [];
    return list.filter(function (line) { return line && line.tone === 'dn'; })[0] || list[0] || {};
  }
  /** how many things a card's door stands for, from data only */
  function countOf(door) {
    if (door.rows) return door.n;
    var line = shownLine(door.lines), value = Number(line.value);
    return !line.money && value >= 1 && value === Math.floor(value) ? value : 1;
  }
  /** what a card's door counts: the Tasks card that says the new orders is the new orders; any other card is its own thing */
  function keyOf(door, figures) {
    var newOrders = Number(figures.orders_new);
    return door.id === 'tasks' && newOrders > 0 && Number(shownLine(door.lines).value) === newOrders ? 'orders_new' : 'card:' + door.id;
  }
  /** the doors of the work figures: a figure above zero only */
  function figureDoors(figures, base, say) {
    var doors = [];
    if (Number(figures.orders_new) > 0) doors.push({ key: 'orders_new', n: Number(figures.orders_new), t: figures.orders_new + ' ' + say('new orders'), h: base + '?view=orders_in' });
    if (Number(figures.tasks_mine) > 0) doors.push({ key: 'tasks_mine', n: Number(figures.tasks_mine), t: figures.tasks_mine + ' ' + say('tasks for you'), h: base + '?view=tasks' });
    return doors;
  }
  /** every door of the Do-first row, in order: the cards', the work figures', the extra ones; a key already there is not said again */
  function join(cardDoors, figures, base, say, extra) {
    var given = figures || {}, seen = {};
    var cards = cardDoors.map(function (door) { return Object.assign({}, door, { key: keyOf(door, given), n: countOf(door) }); });
    return cards.concat(figureDoors(given, base, say), extra || []).filter(function (door) {
      if (seen[door.key]) return false;
      seen[door.key] = true;
      return true;
    });
  }
  /** the big digit */
  function count(doors) {
    return doors.reduce(function (sum, door) { return sum + (door.covered ? 0 : door.n || 1); }, 0); /* sum-ok: a count of the things waiting, never money */
  }
  root.CBHomeDoors = { join: join, count: count };
})(window);
