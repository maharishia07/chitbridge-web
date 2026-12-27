/**
 * public/app/shell-facts.js — CBShell Home: how the cards' facts are read and how the areas lead by them
 *
 * OWNS      the cards' read queue (FACTS_PARALLEL at a time, a SERVER_BUSY asked again after the server's Retry-After) · one ask per card URL per page load · the areas' order by the data (leadByData) · a firm's lazy read (whenSeen) · isFirm and practiceFirst; moved out of shell.js mount() (2026-11-17, size ratchet; behaviour unchanged)
 * CALLED BY app/shell.js (mount → CBShellFacts.create(ctx) once per mount; loaded by every page that loads shell.js, on the line before it) · tests/firm-home-budget.test.cjs
 * FLOW      create(ctx) → read(onlyId) waits for the practice → each built card with a facts URL → once(url) → queue → get(url) → paintFacts draws the card's lines and trend → leadByData orders the areas once every card has answered
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/shell
 *
 * Decides nothing about money or access: it asks the URLs the manifest names and paints what shell.js's own painters make of the answers.
 */
(function (root) {
  'use strict';
  /* l16 home-fix: the api sheds over its in-flight cap (503 SERVER_BUSY; pool 10 x 1.6 = 16) and Home asked for ~20 cards at once, so the cards read "—" on every load. */
  var FACTS_PARALLEL = 4,
    FACTS_RETRIES = 3;
  /* R-HOME (l16 polish g): Labs and Setup stay last whatever the data says */
  var LEAD_LAST = { labs: 1, setup: 1 };

  /* the practice read comes first (books-practice.js settled): a firm's Home hides the shop cards and asks only for the cards it draws */
  function practiceFirst() {
    return root.CBPractice && root.CBPractice.settled ? root.CBPractice.settled() : root.Promise.resolve();
  }
  function isFirm() {
    return !!(root.CBPractice && root.CBPractice.isFirm && root.CBPractice.isFirm());
  }

  /** how an area ranks: needs you (2) over in use (1) over not started (0); Money, once it holds any money fact, leads outright (R48 + the 30-second rule); Labs and Setup last */
  function areaScore(sec) {
    var area = sec.getAttribute('data-area');
    if (LEAD_LAST[area]) return -1;
    var rank = sec.querySelector('[data-state="needs_you"]') ? 2 : sec.querySelector('[data-state="in_use"]') ? 1 : 0;
    return area === 'money' && rank ? 30 : rank * 10; /* the books hold money facts -> Money leads, by the data and not by trade */
  }
  /** the areas lead by the DATA, not the trade; stable: areas the data does not tell apart keep the manifest's order; set ONCE, when every card has answered or failed */
  /**
   * WALK S S-F-04 (Athi: same status more than 3 times = a group, not a label on every row): once every card has answered, when MORE THAN 3 cards are "not started"
   * the per-card "Not started" chip and "Set up ›" are not drawn — ONE group line says "Not set up yet · N areas" with ONE action, a link into the first of them
   * (the same Home card link, HOM001-B01). Three or fewer keep their own chip. A firm's lazy Home is left alone.
   */
  var GROUP_OVER = 3;
  function groupSetUp(ctx) {
    var holder = ctx.$('.cbsh-more');
    if (!holder || isFirm() || ctx.running || ctx.queue.length) return;
    var waiting = [].slice.call(holder.querySelectorAll('.cbsh-box .st[data-state="not_started"]')).map(function (chip) { return chip.closest('.cbsh-box'); });
    var line = ctx.$('[data-testid="shell-notstarted-group"]');
    if (waiting.length <= GROUP_OVER) {
      holder.removeAttribute('data-ns-grouped');
      if (line) line.remove();
      return;
    }
    holder.setAttribute('data-ns-grouped', '1');
    var first = waiting[0].getAttribute('href') || '#';
    var html = '<span class="ns-t">' + esc(translate(wording.notStartedGroup)) + '</span><span class="ns-n">' + esc(wording.notStartedCount(waiting.length)) + '</span><a class="ns-go" data-cbsid="HOM001-B01" data-testid="shell-notstarted-next" href="' + esc(first) + '">' + esc(translate(wording.setUp)) + ' ›</a>';
    if (!line) {
      line = root.document.createElement('div');
      line.className = 'cbsh-nsgroup';
      line.setAttribute('data-testid', 'shell-notstarted-group');
      holder.insertAdjacentElement('beforebegin', line);
    }
    line.innerHTML = html;
  }
  function leadByData(ctx) {
    groupSetUp(ctx);
    var holder = ctx.$('.cbsh-more');
    if (!holder) return;
    if (isFirm()) return; /* l16 firmhome: a firm's Home is led by its practice and reads cards as they come into view, so the areas are not reshuffled under the reader */
    if (ctx.running || ctx.queue.length) return; /* a card that is still waiting (or was shed) must not reshuffle the sections per load */
    var secs = [].slice.call(holder.querySelectorAll(':scope > .cbsh-sec'));
    var ordered = secs
      .map(function (sec, index) { return { sec: sec, index: index, score: areaScore(sec) }; })
      .sort(function (first, second) { return second.score - first.score || first.index - second.index; });
    if (ordered.some(function (item, index) { return item.sec !== secs[index]; })) ordered.forEach(function (item) { holder.appendChild(item.sec); });
  }

  /* P1-5 (18 Nov): the ONE text of a refused answer the header uses. A problem body (RFC 9457: detail · title, and params.retry_after_seconds on a 429) says its own words; a name that arrives as an object says its name — never String(object) ("[object Object]"). core.js's errWords is the page's reader of the same slots; the shell may mount without core.js, so it reads them here. */
  function wordsOf(value) {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value !== 'object') return String(value);
    return wordsOf(value.detail) || wordsOf(value.message) || wordsOf(value.title) || wordsOf(value.name) || wordsOf(value.error) || '';
  }
  /** one card read; a SERVER_BUSY is asked again after the server's own Retry-After (at most FACTS_RETRIES times) */
  function factsGet(ctx, url, left) {
    return ctx.get(url).catch(function (err) {
      if (!err || err.status !== 503 || !(left > 0)) throw err;
      return new Promise(function (go) {
        root.setTimeout(go, (err.retryAfter || 2) * 1000);
      }).then(function () {
        return factsGet(ctx, url, left - 1);
      });
    });
  }
  /** the cards are read FACTS_PARALLEL at a time; the last one to finish lets the areas lead by the data */
  function factsNext(ctx) {
    while (ctx.running < FACTS_PARALLEL && ctx.queue.length) {
      var queued = ctx.queue.shift();
      ctx.running += 1;
      factsGet(ctx, queued.url, FACTS_RETRIES).then(queued.ok, queued.no).then(function () {
        ctx.running -= 1;
        factsNext(ctx);
        if (!ctx.running && !ctx.queue.length) {
          leadByData(ctx);
          settled(ctx);
        }
      });
    }
  }
  /** FW-06 (d): the To do count is asked once every card has answered, never inside the cards' queue: what waited for that moment runs now */
  function settled(ctx) {
    var later = (ctx.afterCards || []).splice(0);
    later.forEach(function (run) { run(); });
  }
  function afterCards(ctx, run) {
    if (!ctx.running && !ctx.queue.length) run();
    else (ctx.afterCards = ctx.afterCards || []).push(run);
  }
  function factsRead(ctx, url) {
    return new Promise(function (ok, no) {
      ctx.queue.push({ url: url, ok: ok, no: no });
      factsNext(ctx);
    });
  }
  /* l16 firmhome: ONE ask per card URL per page load (several cards share a URL, and Home draws its areas again once the practice has answered); a failed ask is forgotten so the next paint asks again */
  function factsOnce(ctx, url, direct) {
    if (!ctx.cache[url])
      ctx.cache[url] = (direct ? factsGet(ctx, url, FACTS_RETRIES) : factsRead(ctx, url)).catch(function (err) {
        delete ctx.cache[url];
        throw err;
      });
    return ctx.cache[url];
  }

  /* a firm's Home asks a card's facts when the card comes into view (the practice fills the first screen; the cards are below it, or on another phone tab): a card nobody has scrolled to is not asked for */
  function whenSeen(spot, fn) {
    var observer = new root.IntersectionObserver(
      function (list) {
        if (!list.some(function (item) { return item.isIntersecting; })) return;
        observer.disconnect();
        fn();
      },
      { rootMargin: '100px' }
    );
    observer.observe(spot);
  }
  /** AF-F-03: a card the server greyed for this seat (may.ok false) is its sentence only; '' for every other answer */
  function noMoneyHTML(reply) {
    if (!reply || !reply.may || reply.may.ok !== false) return '';
    return '<span class="f" data-testid="shell-no-money" style="color:var(--sh-mut,#6b7280)">' + esc(translate(String(reply.may.say || ''))) + '</span>';
  }
  /** CC row 20: a card that says how many things wait on the owner (GET /api/books/todo?count=1 → rows, the rows of Accounts > To do) carries that ONE count on its element, so Home's Do first counts it the same; no figure = no mark (the door counts one) */
  function markNeedsCount(spot, rowCount) {
    var card = spot.parentNode, rows = rowCount == null ? NaN : Number(rowCount);
    if (!card || !card.setAttribute) return;
    if (rows >= 1) card.setAttribute('data-needs-n', String(Math.floor(rows)));
    else if (card.removeAttribute) card.removeAttribute('data-needs-n');
  }
  /* FW-06 (d): Home never says "nothing waiting" itself. The server sends figures.todo = 'ask' | 'none' (a code, never prose); on 'ask' the page asks the To do's own count after every card has answered and says what it finds in a slot that is there from the first paint (no layout shift) */
  var TODO_URL = '/api/books/todo?count=1', TODO_SLOW_MS = 400, TODO_GIVE_UP_MS = 15000;
  var TODO_WORDS = { checking: 'Checking To do…', none: 'Nothing to do', count: function (rows) { return rows + ' to do'; } };
  function wantsTodo(reply) {
    return !!reply && reply.state !== 'not_started' && !!reply.figures && reply.figures.todo === 'ask';
  }
  function todoSlotHTML() {
    return '<span class="f cbsh-todo" data-testid="shell-todo" data-read="pending" style="flex:0 0 8em;text-align:right;color:var(--sh-mut,#6b7280)"></span>';
  }
  /** the To do's own words for its answer: "N to do" (a row, even one the Day book calls quiet), or "Nothing to do" */
  function todoWords(answer) {
    var rows = Number(answer.rows) || 0;
    return rows >= 1 ? translate(TODO_WORDS.count(rows)) : translate(TODO_WORDS.none);
  }
  /** the count has landed: the slot says it, the Do first count and the needs-you strip follow (the same four steps a card's own answer takes) */
  function todoLanded(ctx, card, spot, reply, lines, answer) {
    var slot = spot.querySelector('[data-testid="shell-todo"]');
    if (!slot) return; /* the card was drawn again meanwhile */
    var needs = answer.nothing_waiting === false,
      state = ctx.noteNeeds(card, ctx.cardState(needs ? Object.assign({}, reply, { state: 'needs_you' }) : reply, lines), ctx.routeOf);
    ctx.paintBadges(ctx.el);
    markNeedsCount(spot, answer.rows);
    spot.innerHTML = ctx.factsHTML(card, lines, state, ctx.lineHTML) + todoSlotHTML() + ctx.trendHTML(reply.figures && reply.figures.trend);
    slot = spot.querySelector('[data-testid="shell-todo"]');
    slot.textContent = todoWords(answer);
    slot.setAttribute('data-read', 'ok');
    leadByData(ctx);
  }
  function todoFailed(ctx, spot) {
    var slot = spot.querySelector('[data-testid="shell-todo"]');
    if (!slot) return;
    slot.setAttribute('data-read', 'failed');
    slot.innerHTML = '<span title="' + esc(ctx.W.factsFailed) + '">—</span>';
  }
  /** one ask (factsOnce, outside the queue); a failure or more than 15 s shows the dash; "Checking To do…" appears only after 400 ms */
  function askTodo(ctx, card, spot, reply, lines) {
    var slot = spot.querySelector('[data-testid="shell-todo"]'), over = false, timer, giveUp;
    if (!slot) return;
    var slow = root.setTimeout(function () { if (slot.getAttribute('data-read') === 'pending') slot.textContent = translate(TODO_WORDS.checking); }, TODO_SLOW_MS);
    giveUp = new root.Promise(function (ok, no) { timer = root.setTimeout(function () { over = true; no(new Error('slow')); }, TODO_GIVE_UP_MS); });
    var stop = function () { root.clearTimeout(slow); root.clearTimeout(timer); };
    root.Promise.race([factsOnce(ctx, TODO_URL, true), giveUp]).then(
      function (answer) {
        stop();
        if (!over && answer && typeof answer.rows === 'number') todoLanded(ctx, card, spot, reply, lines, answer);
        else todoFailed(ctx, spot);
      },
      function () {
        stop();
        delete ctx.cache[TODO_URL]; /* a failed or slow ask is forgotten, as factsOnce does */
        todoFailed(ctx, spot);
      }
    );
  }
  /** a card's answer into its spot: its lines, its state badge and trend; a failed read says so with a dash */
  function paintFacts(ctx, card, spot) {
    factsOnce(ctx, card.facts)
      .then(function (reply) {
        var refused = noMoneyHTML(reply);
        if (refused) {
          spot.innerHTML = refused; /* AF-F-03: the books refuse this seat the figures: greyed with the server's sentence, no figure, no "Set up" invite */
          spot.setAttribute('data-read', 'ok');
          return;
        }
        var lines = (reply && reply.lines) || [],
          state = ctx.noteNeeds(card, ctx.cardState(reply, lines), ctx.routeOf),
          asks = wantsTodo(reply);
        if (spot.parentNode) spot.parentNode.cbLines = lines; /* Do first counts a card by its data (home2-doors.js), never by its sentence */
        ctx.paintBadges(ctx.el);
        markNeedsCount(spot, null);
        spot.innerHTML = ctx.factsHTML(card, lines, state, ctx.lineHTML) + (asks ? todoSlotHTML() : '') + ctx.trendHTML(reply && reply.figures && reply.figures.trend);
        leadByData(ctx);
        spot.setAttribute('data-read', 'ok'); /* HOME-AFTER-SIGNIN-1: this card's facts have answered AND are painted (its state is on the page): Home's first sentence waits for every card, and "nothing started" is read from these states */
        if (asks) afterCards(ctx, function () { askTodo(ctx, card, spot, reply, lines); });
      })
      .catch(function () {
        spot.setAttribute('data-read', 'failed');
        spot.innerHTML = '<span class="f" title="' + esc(ctx.W.factsFailed) + '">—</span>';
      });
  }
  /* HOME-FIN-CARD-1: ONE mount owns the Home element at a time. index.html mounts the shell again at an in-page sign-in, on the SAME element, while the signed-out mount's manifest read is still out;
     that older mount then redrew the areas over the new mount's painted cards (empty spots, "Nothing needs you", never read again). A mount is live until the element is mounted again. */
  function live(ctx) { return !ctx.el || ctx.el.cbMountNo === ctx.mountNo; }
  /** read every built card's facts (or one card's, onlyId), after the practice has answered; a firm's cards are read when they come into view */
  function readFacts(ctx, onlyId) {
    if (!live(ctx)) return; /* HOME-FIN-CARD-1: a mount the page has since replaced reads and paints nothing */
    if (!onlyId && ctx.el && ctx.el.removeAttribute) ctx.el.removeAttribute('data-facts-pass'); /* a new full pass: what the last login's pass said is gone */
    if (!ctx.person || !ctx.S.manifest) return;
    (onlyId ? root.Promise.resolve() : practiceFirst()).then(function () {
      if (!live(ctx)) return;
      var lazy = !onlyId && isFirm() && !!root.IntersectionObserver;
      ctx.shown().forEach(function (card) {
        if (!card || card.state !== 'built' || card.ready === false || !card.facts || (onlyId && card.id !== onlyId)) return;
        var spot = ctx.$('[data-testid="shell-facts-' + card.id + '"]');
        if (!spot) return;
        if (lazy)
          whenSeen(spot, function () {
            paintFacts(ctx, card, spot);
          });
        else paintFacts(ctx, card, spot);
      });
      if (!onlyId && ctx.el && ctx.el.setAttribute) ctx.el.setAttribute('data-facts-pass', '1'); /* the FULL pass only: one card's refresh says nothing about the others */ /* every drawn card has been asked (or queued for its view): a card with no spot after this is not on Home (Home's claims read this) */
    });
  }


  /* the words and translator shell.js hands over once (painters): the cards' painters below read them */
  var wording, translate;
  /* ── a Home card's STATE (walk 17 Oct, Athi: "represent the status, active / not active") ── the server's facts `state` when it says;
     until every card does, a line marked tone 'dn' is needs_you and any other line in_use; no lines, no state */
  function cardState(answer, lines) {
    if (answer && wording.state[answer.state]) return answer.state;
    if (!lines.length) return '';
    return lines.some(function (line) {
      return line && line.tone === 'dn';
    })
      ? 'needs_you'
      : 'in_use';
  }
  function stateHTML(state) {
    return (
      '<span class="st ' +
      state +
      '" data-testid="shell-state" data-state="' +
      state +
      '">' +
      (state === 'not_started' ? '○ ' : '● ') +
      esc(translate(wording.state[state])) +
      '</span>'
    );
  }
  /* a card's facts on its tile: NOT STARTED says so and invites (never "No X yet" — the tile is already the link); otherwise ONE line, and
     two or more → a +n badge with every line in the drop-down (.more) */
  function factsHTML(card, lines, state, nestedLineHTML) {
    var badge = state ? stateHTML(state) : '';
    if (state === 'not_started') return badge + '<span class="f ns">' + esc(translate(wording.setUp)) + ' ›</span>';
    if (lines.length < 2) return badge + lines.map(nestedLineHTML).join('');
    return (
      badge +
      nestedLineHTML(lines[0]) +
      '<span class="more-n" title="' +
      esc(wording.moreTitle(lines.length)) +
      '">+' +
      (lines.length - 1) +
      ' ' +
      esc(translate(wording.moreWord)) +
      '</span><span class="more" data-testid="shell-more-' +
      esc(card.id) +
      '">' +
      lines.map(nestedLineHTML).join('') +
      '</span>'
    );
  }
  /**
   * RPT2: the Till card's teaser — the server's figures.trend (8 weeks' sales, the engine's change vs last year) as a sparkline + words, a door
   * into Reports › Trend. Nothing from the server → nothing drawn (omit, never 0); CBDraw absent (a page without it) → nothing.
   */
  /** the change against last year in words: an arrow, the percent in the reader's locale, "vs last year" ('' when the engine sent none) */
  function trendChangeWords(change) {
    if (change == null) return '';
    var locale = root.CBLocale,
      amount = locale && locale.number ? locale.number(Math.abs(change), { maximumFractionDigits: 1 }) : String(Math.abs(change));
    return (change > 0 ? '↑ +' : change < 0 ? '↓ −' : '= ') + amount + '% ' + translate(wording.vsLastYear);
  }
  function trendHTML(trend) {
    if (!trend || !root.CBDraw) return '';
    var words = trendChangeWords(trend.vs_last_year_pct);
    var spark = root.CBDraw.spark(trend.spark, {
      width: 64,
      height: 16,
      stroke: 'var(--sh-green-d,#2d6a4f)',
      aria: translate(wording.salesWeeks) + (words ? ', ' + words : ''),
      tid: 'shell-fact-spark'
    });
    if (!spark) return '';
    return (
      '<span class="f trendf"><span class="act trend" role="link" tabindex="0" data-href="/finance.html#/reports/trend/week" data-testid="shell-fact-trend">' +
      spark +
      esc(words) +
      '</span></span>'
    );
  }
  /* a fact line's words: the server names an amount or a moment ({money} {time} {date} {when}) and sends it as data (money:{amount,currency}, at: ISO);
     the reader's locale words it — "₹420", "09:33", "today 09:40" — never "INR 420.00" or an ISO date */
  /** a moment's time in the reader's locale ('' when it cannot be said) */
  function momentTime(locale, at) {
    try {
      return (locale && locale.time && locale.time(at)) || '';
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('shell: a moment was not worded', failure);
      return '';
    }
  }
  /** a moment's date in the reader's locale (the ISO day when the locale cannot say it) */
  function momentDate(locale, at) {
    try {
      return (locale && locale.date && locale.date(at)) || String(at || '').slice(0, 10);
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('shell: a date was not worded', failure);
      return String(at || '').slice(0, 10);
    }
  }
  function isToday(at) {
    var day = new Date(at),
      now = new Date();
    return !isNaN(day) && day.getFullYear() === now.getFullYear() && day.getMonth() === now.getMonth() && day.getDate() === now.getDate();
  }
  var DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
  /** {when}: "today 09:40" or "28 Nov 2026 09:40" for a moment; for a DAY (a statement's last date) the day alone, never a clock time the zone worked out of it (R7-15: "11:00 am") */
  function whenWord(locale, at) {
    if (DAY_ONLY.test(String(at || ''))) return momentDate(locale, at);
    return (isToday(at) ? wording.today : momentDate(locale, at)) + ' ' + momentTime(locale, at);
  }
  /** one {token} of a fact line said for the reader: money, time, date, or "today 09:40" */
  function momentWord(fact, token) {
    var locale = root.CBLocale,
      money = fact.money;
    if (token === 'money') return money ? (locale && locale.money && locale.money(money.amount, money.currency)) || money.currency + ' ' + money.amount : '';
    if (token === 'time') return momentTime(locale, fact.at);
    if (token === 'date') return momentDate(locale, fact.at);
    return whenWord(locale, fact.at);
  }
  function lineWords(fact) {
    var template = String(fact.text == null ? '' : fact.text);
    /* FW2 9zw: the server sends the sentence with its {tokens}; the catalogue says THAT sentence, then the tokens are filled in the reader's locale */
    return (typeof translate === 'function' ? translate(template) : template)
      .replace(/{(money|time|date|when)}/g, function (whole, token) {
        return momentWord(fact, token);
      })
      .trim();
  }
  /* each built entry's facts: GET its URL → { lines:[ 'text' | { text, tone:'dn', money?, at?, act?:{ label, href } } ] }, at most two lines; act = the button that clears the line */
  function lineHTML(l) {
    var t = typeof l === 'string' ? { text: l } : l || {};
    var act =
      t.act && t.act.label && t.act.href
        ? ' <span class="act" role="link" tabindex="0" data-href="' + esc(t.act.href) + '" data-testid="shell-fact-act">' + esc(t.act.label) + ' ›</span>'
        : '';
    return '<span class="f' + (t.tone === 'dn' ? ' dn' : '') + '">' + esc(lineWords(t)) + act + '</span>';
  }
  /** shell.js hands over its word table and translator once and gets back the card painters */
  function painters(words, translator) {
    wording = words;
    translate = translator;
    return { cardState: cardState, factsHTML: factsHTML, trendHTML: trendHTML, lineHTML: lineHTML };
  }

  /** the one entry: shell.js hands over its page state and painters once per mount and gets back what it calls */
  function create(ctx) {
    ctx.mountNo = ctx.el ? (ctx.el.cbMountNo = (ctx.el.cbMountNo || 0) + 1) : 0;
    ctx.queue = [];
    ctx.running = 0;
    ctx.cache = {};
    return {
      isFirm: isFirm,
      live: function () { return live(ctx); },
      practiceFirst: practiceFirst,
      once: function (url) {
        var held = root.CBPractice && root.CBPractice.holding && root.CBPractice.holding(); /* HOME-AFTER-SIGNIN-1: Home's own asks (the bank step, Your work) wait for the practice answer or its ceiling like the cards do */
        return held ? practiceFirst().then(function () { return factsOnce(ctx, url); }) : factsOnce(ctx, url);
      },
      read: function (onlyId) {
        readFacts(ctx, onlyId);
      }
    };
  }
  /**
   * quietFirmNav() — neither an owner nor a firm is shown "Not ready yet" (Athi, 16 and 23 Dec): the hint is taken off a side-menu item and off a link, and a
   * side-menu item that is not ready is left out unless it is the page it is on. A staff seat keeps the hints. One watcher per page; shell.js still draws them.
   */
  var meSaysFirm = false; /* /api/entities/me says is_practice (avatar.js announces it): a firm with no client yet has no practice list to say so */
  function quietSeat() {
    var person = root.CBAvatar && root.CBAvatar.sessionPerson && root.CBAvatar.sessionPerson();
    return !person || person.owner || isFirm() || meSaysFirm;
  }
  function quietFirmNav() {
    var doc = root.document;
    if (!doc || !doc.body || !root.MutationObserver || !quietSeat()) return;
    [].forEach.call(doc.querySelectorAll('.nav-btn[data-sec] > .cbsh-hint, a[href] > .cbsh-hint'), function (hint) {
      var item = hint.parentNode;
      hint.remove();
      if (item.tagName === 'BUTTON' && !item.classList.contains('active')) { item.hidden = true; item.style.display = 'none'; }
    });
  }
  function watchFirmNav() {
    if (!root.document || !root.MutationObserver || root.cbFirmNavWatched) return;
    root.cbFirmNavWatched = true;
    var again = null;
    var look = function () { if (again) return; again = root.setTimeout(function () { again = null; quietFirmNav(); }, 120); };
    new root.MutationObserver(look).observe(root.document.documentElement, { childList: true, subtree: true });
    root.document.addEventListener('cb:me', function (ev) { meSaysFirm = !!(ev && ev.detail && ev.detail.is_practice === true); look(); });
    practiceFirst().then(look, look);
  }
  watchFirmNav();
  root.CBShellFacts = { create: create, painters: painters, wordsOf: wordsOf, groupSetUp: groupSetUp, noMoneyHTML: noMoneyHTML, lineWords: lineWords, markNeedsCount: markNeedsCount };
})(typeof window !== 'undefined' ? window : this);
