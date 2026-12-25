/* home2-doors.js — CBHomeDoors: the doors of Home's "Do first" and the one number over them (its own file: home2.js sits at its file-size ceiling).
 * ID        LIB100
 * OWNER     cb-ux-locale
 * OWNS      which doors Do first has, what each counts, and the big digit.
 * CALLED BY public/app/home2.js (doorsOf, needsCount). A new line under Do first gives its door here, as `extra`, with its own key.
 * FLOW      the cards' doors -> the work figures' doors (new orders, tasks for you; above zero only) -> the extra doors -> the digit
 * CARD      26-reporting-mis-and-bi/home-facts
 * RISK      plain
 */
(function (root) {
  'use strict';
  /** the doors of the work figures: a figure above zero only */
  function figureDoors(figures, base, say) {
    var doors = [];
    if (Number(figures.orders_new) > 0) doors.push({ n: Number(figures.orders_new), t: figures.orders_new + ' ' + say('new orders'), h: base + '?view=orders_in' });
    if (Number(figures.tasks_mine) > 0) doors.push({ n: Number(figures.tasks_mine), t: figures.tasks_mine + ' ' + say('tasks for you'), h: base + '?view=tasks' });
    return doors;
  }
  /** every door of the Do-first row, in order: the cards', the work figures', the extra ones */
  function join(cardDoors, figures, base, say, extra) {
    return cardDoors.concat(figureDoors(figures || {}, base, say), extra || []);
  }
  /** the big digit */
  function count(doors) {
    return doors.reduce(function (sum, door) { return sum + (door.covered ? 0 : door.n || 1); }, 0);
  }
  root.CBHomeDoors = { join: join, count: count };
})(window);
