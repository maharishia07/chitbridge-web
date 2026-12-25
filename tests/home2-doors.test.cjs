// @type: unit
/**
 * tests/home2-doors.test.cjs - REP-88 (walk-home, 26 Dec 2026): Home's "Do first" said "3 new orders" twice and counted them twice (6 for 3 orders and 2 tasks).
 *
 * OWNS      the rule of public/app/home2-doors.js, worked by hand: a thing is known by what it counts, not by its sentence; each thing is one door, the card's own door wins;
 *           the big digit adds what the doors count: new orders and tasks with their number, every other card ONE thing (its To do rows when it carries them), whatever number its sentence says:
 *           "2,400 items with no cost" would drown the rest, and "12 chits stuck" can be the same orders again.
 * CALLED BY ci.yml (offline pins): node tests/home2-doors.test.cjs
 * CARD      26-reporting-mis-and-bi/home-facts
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const box = { window: {} };
vm.createContext(box);
vm.runInContext(read('public/app/home2-doors.js'), box);
const doorsKit = box.window.CBHomeDoors;
let failed = 0;
const check = (ok, words) => { console.log((ok ? '  ok   ' : '  FAIL ') + words); if (!ok) failed++; };
const say = (words) => words;
const join = (cards, figures, extra) => doorsKit.join(cards, figures, '/tasks.html', say, extra);
const told = (doors) => doors.map((door) => door.t).join(' | ') + ' = ' + doorsKit.count(doors);
/* the cards as home2.js hands them over: what the card's facts said (lines) and its To do count when it carries one (rows) */
const tasksCard = { id: 'tasks', n: 1, t: '3 new orders', h: '/tasks.html', lines: [{ text: '3 new orders', value: 3, tone: 'dn' }] };
const lateCard = { id: 'finance', n: 1, t: 'Customers are late with 1,250.00', h: '/finance.html', lines: [{ text: 'Customers are late with {money}', value: 125000, tone: 'dn', money: { amount: 1250, currency: 'INR' } }] };
const billsCard = { id: 'bills', n: 1, t: '5 bills late', h: '/bills', lines: [{ text: '5 bills late', value: 5, tone: 'dn' }] };
const booksCard = { id: 'accounts', n: 4, rows: '4', t: '4 to do', h: '/accounts.html', lines: [{ text: '2 entries to fix', value: 2, tone: 'dn' }] };

let doors = join([tasksCard], { orders_new: 3, tasks_mine: 2 });
check(doors.length === 2 && doorsKit.count(doors) === 5, '3 new orders and 2 tasks: two doors, 5 (' + told(doors) + ')');
check(doors[0] && doors[0].h === '/tasks.html' && doors.filter((door) => door.t.indexOf('new orders') >= 0).length === 1, 'the card\'s own door wins: new orders once, to the card\'s page');
doors = join([], { orders_new: 0, tasks_mine: 2 });
check(doors.length === 1 && doorsKit.count(doors) === 2, 'no new orders, 2 tasks: one door, 2 (' + told(doors) + ')');
doors = join([lateCard], { orders_new: 3 });
check(doors.length === 2 && doorsKit.count(doors) === 4, '3 new orders and a late amount of 1,250.00: the amount is one thing, 4 (' + told(doors) + ')');
doors = join([billsCard], { orders_new: 3 });
check(doorsKit.count(doors) === 4, '3 new orders and "5 bills late": the card is one thing, 4 (' + told(doors) + ')');
const noCostCard = { id: 'catalogue', n: 1, t: '2,400 items with no cost', h: '/catalogue.html', lines: [{ text: '2,400 items with no cost', value: 2400, tone: 'dn' }] };
const stuckCard = { id: 'reports', n: 1, t: '12 chits stuck', h: '/reports.html', lines: [{ text: '12 chits stuck', value: 12, tone: 'dn' }] };
doors = join([tasksCard, noCostCard], { orders_new: 3, tasks_mine: 2 });
check(doors.length === 3 && doorsKit.count(doors) === 6, '3 new orders, 2 tasks and 2,400 items with no cost: 6 (' + told(doors) + ')');
doors = join([tasksCard, stuckCard], { orders_new: 3 });
check(doorsKit.count(doors) === 4, '3 new orders and 12 chits stuck: 4, the stuck ones are not counted again by their number (' + told(doors) + ')');
doors = join([booksCard, Object.assign({ covered: true }, lateCard)], {});
check(doorsKit.count(doors) === 4 && doors.length === 2, 'the To do count holds the finance row already: two doors, 4 (' + told(doors) + ')');
doors = join([tasksCard], { orders_new: 3 }, [{ key: 'orders_new', n: 3, t: 'orders again', h: '/x' }, { key: 'risk', n: 1, t: '1 risk to look at', h: '/risk' }]);
check(doors.length === 2 && doorsKit.count(doors) === 4, 'an extra door of the same key is not said again; a new key adds its door (' + told(doors) + ')');

const home = read('public/app/home2.js'), page = read('index.html');
check(/root\.CBHomeDoors\.join\(doors, figures,/.test(home) && /root\.CBHomeDoors\.count\(doors\)/.test(home), 'home2.js takes its doors and its digit from here');
check(page.indexOf('/app/home2-doors.js') > 0 && page.indexOf('/app/home2-doors.js') < page.indexOf('/app/home2.js"'), 'index.html loads it before home2.js');
check(/\.cbLines = lines/.test(read('public/app/shell-facts.js')), 'the card keeps the lines its facts said, so a count is read from data and never from the sentence');
if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all passed');
