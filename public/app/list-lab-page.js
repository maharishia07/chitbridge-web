/* app/list-lab-page.js — List Lab: the page's own code (third of three files): it mounts one list and draws the prototype bar.
 * ID        LLB001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      the List Lab page: which list and which state (rows, loading, empty, could not load) is mounted, the three button rows of the prototype bar, the head-height meter and its listeners
 * CALLED BY list-lab.html (<script src>, last of the page's own files, after app/list-lab-page-sample.js and app/list-lab-page-lists.js)
 * FLOW      page loads → paintProto() and mountCurrent() → a click on the bar re-mounts or re-themes → measure() reports the head height as a share of the window
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: it runs as one function; window.__labMeasure is its one published name.
 */
(function () {
  'use strict';
  var toastTimer;
  /** say one line in the toast for two seconds */
  function toast(words) {
    var box = document.getElementById('toast');
    box.textContent = words;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.hidden = true;
    }, 2200);
  }
  var LISTS_OF = window.ListLabLists({
    toast: toast,
    refresh: function () {
      app.refresh({});
    }
  });
  var LISTS = { daybook: ['Day book', LISTS_OF.daybook], dues: ['Dues', LISTS_OF.dues], big: ['Stock · bulk', LISTS_OF.big] };
  var current = 'daybook',
    protoState = 'normal',
    app = null;
  /** the list as the prototype bar asks for it: its state (loading or error), a retry, and the empty and error words */
  function declarationNow() {
    var declaration = LISTS[current][1]();
    declaration.state = function () {
      return protoState === 'loading' || protoState === 'error' ? protoState : null;
    };
    declaration.onRetry = function () {
      protoState = 'loading';
      app.refresh({});
      setTimeout(function () {
        protoState = 'normal';
        paintProto();
        app.refresh({});
      }, 700);
    };
    if (protoState === 'empty')
      declaration.rows = function () {
        return [];
      };
    declaration.empty = { title: 'Nothing recorded yet.', sub: 'Bills you make at the counter appear here by themselves.' };
    declaration.error = { title: 'The ' + LISTS[current][0].toLowerCase() + ' could not load.', sub: 'The server did not answer. Your entries are safe.' };
    return declaration;
  }
  /* UX-90: the avatar is the frame's (one avatar per page); the list's title row keeps its slot empty */
  /** mount the chosen list in the page and measure its head */
  function mountCurrent() {
    app = CBList.mount(document.getElementById('app'), declarationNow());
    measure();
  }
  /** the prototype bar: which list, which state, which theme, each a row of pressed buttons */
  function paintProto() {
    document.getElementById('pList').innerHTML = Object.keys(LISTS)
      .map(function (item) {
        return '<button data-cbsid="LLB001-B01" data-plist="' + item + '" aria-pressed="' + (current === item) + '">' + esc(LISTS[item][0]) + '</button>';
      })
      .join('');
    document.getElementById('pState').innerHTML = [
      ['normal', 'Rows'],
      ['loading', 'Loading'],
      ['empty', 'Empty'],
      ['error', 'Could not load']
    ]
      .map(function (item) {
        return '<button data-cbsid="LLB001-B02" data-pstate="' + item[0] + '" aria-pressed="' + (protoState === item[0]) + '">' + item[1] + '</button>';
      })
      .join('');
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.getElementById('pTheme').innerHTML =
      '<button data-cbsid="LLB001-B03" data-theme="light" aria-pressed="' + !dark + '">Light</button><button data-cbsid="LLB001-B04" data-theme="dark" aria-pressed="' + dark + '">Dark</button>';
  }
  /** report how much of the window the list's head takes, against the limit (20%, 30% on a phone) */
  function measure() {
    var list = document.querySelector('.cbl-list'),
      node = document.querySelector('.cbl-hdr'),
      barHeight = document.getElementById('proto').offsetHeight;
    if (!list) return;
    var top = list.getBoundingClientRect().top + (node ? node.offsetHeight : 0) - barHeight,
      percent = Math.round((top / (window.innerHeight - barHeight)) * 100),
      meter = document.getElementById('meter'),
      limit = window.innerWidth <= 640 ? 30 : 20;
    meter.textContent = 'head ' + percent + '% of the window (limit ' + limit + '%)';
    meter.className = 'meter ' + (percent <= limit ? 'ok' : 'bad');
  }
  /** a click on the bar: pick a list, pick a state, or switch the theme */
  function onBarClick(event) {
    var node = event.target.closest('[data-plist],[data-pstate],[data-theme]');
    if (!node) return;
    if (node.dataset.plist) {
      current = node.dataset.plist;
      mountCurrent();
    }
    if (node.dataset.pstate) {
      protoState = node.dataset.pstate;
      mountCurrent();
    }
    if (node.dataset.theme) {
      if (node.dataset.theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
    }
    paintProto();
    setTimeout(measure, 0);
  }
  document.addEventListener('click', onBarClick);
  window.addEventListener('resize', function () {
    setTimeout(measure, 0);
  });
  document.addEventListener('click', function () {
    setTimeout(measure, 0);
  });
  document.addEventListener('input', function () {
    setTimeout(measure, 0);
  });
  paintProto();
  mountCurrent();
  window.__labMeasure = measure;
})();
