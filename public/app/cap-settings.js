/* app/cap-settings.js — CB SETTINGS › Counters & keys · Connectors · Policy · Plan & usage (T3-SETTINGS, 2026-10-14; SET2 of INDEX-NOT-APP.md).
 * OWNS      CB Settings sections Counters and keys, Connectors, Policy, Plan and usage (CBSettings.mount) and the moved policy, key and kit helpers; it decides nothing about who may do what
 * CALLED BY public/settings.html (script tag settings.html:154; CBSettings.mount per section at settings.html:230) and public/app/cap-admin.js (CBSettings.policyRun and the moved helpers, loaded first through CAP_WITH.admin)
 * FLOW      mount(host, section) ──▶ the section's reads (counters, integrations, policy, plan) ──▶ CBList rows ──▶ a write goes through CBAction ──▶ repaint the row
 * CARD      28-platform-and-operations/settings
 *
 * Owner, 14 Oct: "follow the same design standards or better … better UI … much simpler". The workshop holds these as eight Integrations tabs
 * and two Profile/Settings cards (cap-admin.js), each drawing its own rows and repainting through loadSettings(). Here every list is CBList
 * (list-ctl.js), a row opens to its next level the way CBList opens every row, every write goes through CBAction (M64), and every action is
 * SHOWN, greyed with the SERVER's sentence when it may not run (GET /api/counters may.manage · GET /entities/policy may[flag] ·
 * GET /integrations/catalogue connector.may). This file decides nothing about who may do what.
 *
 * ── WHAT IS MOVED HERE (CLAUDE.md rule 1 — moved, never copied; cap-admin.js calls these same names, loaded first through CAP_WITH.admin) ──
 *   polDefsOf                      — the flags' rows from the server's schema[key].ui + bound_schema (T2-POLICY: no flag list on the web; was cap-admin.js polDefs)
 *   policyRun · policySave · policyControl · policyShown · policyEditButtons · policyRowEdit — the draft-and-Save path of a policy row; the workshop's Business rules card draws and writes through it too (R121b, was cap-admin.js setPolFlag: a write on change)
 *   polShown · polStored           — a flag's value in the unit a person reads (0.50 %) and the unit it is stored in (50 bp) (was inline in setPolFlag/_polControl)
 *   _keySeenAt · _keyAgo · _agentName — when a key last spoke, in words, and which machine (was cap-admin.js)
 *   KEY_SCOPES · keyScopesOf       — what a minted key may do, and the connector rule (was inline in integrationsSettingsHTML/intKeyMint)
 *   ctrOpenTill                    — open the till on this PC with a counter's key (was inline in ctrOpenHere)
 *   kitDownload                    — the connector kit, fetched with the session so the key rides inside (was intDownloadKit's body)
 * ── WHAT IS NEW, AND WHY ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 *   CBSettings.mount(host, section) — paints one of the four sections in CB Settings' pane; nothing existing painted them outside the workshop's
 *                                     #setbody (which needs renderApp · setSec · loadSettings).
 * Host globals (as every cap-*.js): api · EP (CB_SETTINGS_EP) · SESSION · CFG · esc · fmtMoney (helpers.js, the money unit) · tx · toast · CBAction · CBConfirm · CBList · CBLocale (optional).
 * Flow step: Onboarding · counters & keys / connectors / policy / plan (docs/process/flows.json, the SET rows).
 */
'use strict';
/* ---- POLICY FLAGS — per-entity governance toggles, SERVER-PERSISTED (b130).
 *
 * Athi, 2026-08-09: *"make the policy flags real, move it to settings."*
 *
 * The VALUES come from and go to /api/entities/policy, which validates against its own whitelist. The server never trusts this file.
 * ⭐ T2-POLICY (2026-10-14): AND SO DO THE ROWS. A second table of these flags lived on the web (label · help · level · gov · labels ·
 * scale) beside lib/policy.js FLAGS, and the two drifted — self_copy_pref's default was stated three times, two of them wrong. The server
 * now sends each flag's row as `schema[key].ui` (and `bound_schema` for the locked ones); polDefsOf() reads them. Nothing about a flag is
 * defined on the web. INT6c: the workshop's Business rules card (cap-admin.js polDefs) and CB Settings › Policy read through this one reader.
 */
/** the flags' rows from the server's answer: schema[key].ui (+ bound_schema for the locked ones), in the server's order */
function polDefsOf(schema, bound) {
  var out = [];
  function addRow(key, fieldDef) {
    if (!fieldDef || !fieldDef.ui) return;
    var agent = fieldDef.ui;
    out.push({
      key: key,
      label: agent.label,
      type: fieldDef.type,
      options: agent.options || fieldDef.options,
      labels: agent.labels,
      def: fieldDef.def,
      level: agent.level,
      gov: agent.gov,
      help: agent.help,
      scale: agent.scale,
      suffix: agent.suffix,
      step: agent.step,
      order: agent.order
    });
  }
  var text = schema || {},
    second = bound || {};
  Object.keys(text).forEach(function (item) {
    addRow(item, text[item]);
  });
  Object.keys(second).forEach(function (item) {
    addRow(item, second[item]);
  });
  return out.sort(function (x, y) {
    return (x.order || 0) - (y.order || 0);
  });
}
/** a flag's value as a person reads it: a scaled number in its human unit (50 bp → 0.5), an enum's label */
function polShown(definition, value) {
  if (definition && definition.type === 'number' && (value === null || value === undefined)) return ''; /* ACC-514: a rate the pack names none of (no default) shows an empty box, never 0 */
  if (definition && definition.type === 'number' && definition.scale) return Number(value) / definition.scale;
  return value;
}
/**
 * ⚠️ A SCALED FIELD IS STORED IN ITS OWN UNIT, NOT THE ONE ON SCREEN. 0.50% is shown, 50 is stored — and the
 * rounding is deliberate: the flag type truncates, so 0.505% would land as 50 either way, and doing it here
 * means the number that comes back matches the number that was typed.
 */
function polStored(definition, value) {
  if (definition && definition.type === 'number' && definition.scale) return value === '' ? 0 : Math.round(Number(value) * definition.scale);
  if (definition && definition.type === 'number') return value === '' ? 0 : Number(value);
  return value;
}

/** when a key was last seen, as epoch ms (0 = never) */
function _keySeenAt(key) {
  return key && key.seen && key.seen.at ? new Date(key.seen.at).getTime() : 0;
}
/** how long ago a key was seen, in words a shopkeeper reads (just now / n min / n h / n days) */
function _keyAgo(isoDate) {
  if (!isoDate) return '';
  var schema = Math.round((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (schema < 90) return tx('just now');
  if (schema < 5400) return Math.round(schema / 60) + ' min ago';
  if (schema < 172800) return Math.round(schema / 3600) + ' h ago';
  return Math.round(schema / 86400) + ' days ago';
}
/** ⭐ a user-agent is unreadable; the shop only needs to recognise WHICH MACHINE this was */
var AGENT_OS = [[/Windows/, 'Windows'], [/Android/, 'Android'], [/iPhone|iPad/, 'iPhone/iPad'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux']];
var AGENT_BROWSER = [[/Edg\//, 'Edge'], [/Chrome\//, 'Chrome'], [/Firefox\//, 'Firefox'], [/Safari\//, 'Safari']];
/** a browser's short name and system, from the text it sends about itself */
function _agentName(userAgent) {
  var agent = String(userAgent || '');
  var named = function (table) {
    var hit = table.find(function (pair) {
      return pair[0].test(agent);
    });
    return hit ? hit[1] : '';
  };
  return [named(AGENT_OS), named(AGENT_BROWSER)].filter(Boolean).join(' · ') || tx('unknown');
}
/* what a minted key may do — [value, words]; a connector key also evaluates offers (routes/keys.js · middleware/auth.js KEY_ROUTES) */
var KEY_SCOPES = [
  ['services', 'services — offers, pricing, tax, invoice'],
  ['offers', 'offers only'],
  ['pricing', 'pricing only'],
  ['tax', 'tax only'],
  ['invoice', 'invoice only'],
  ['till', 'till — the counter: bill on this device, offline too'],
  ['connector', 'connector — products, orders, the bell, and the services'],
  ['testing', 'testing — a build posts test results to the board']
];
/** the scopes a minted key carries: a connector key also evaluates the services */
function keyScopesOf(scopes) {
  return scopes === 'connector' ? ['connector', 'services'] : [scopes || 'offers'];
}

/**
 * ⭐ OPEN ON THIS PC — the key is minted FOR this counter and handed to the counter page, which takes the counter's
 * number and carries on its series. The same address shape counterGo() uses, so the counter checks it is the shop
 * it was opened for.
 */
function ctrOpenTill(key) {
  try {
    localStorage.setItem('cb_till_key', key);
    localStorage.setItem('cb_till_entity', SESSION.entityId || '');
  } catch (e) {
    if (typeof cblog === 'function') cblog('error', 'counter key not kept on this PC: ' + ((e && e.message) || e));
  } /* the till still opens: the key rides its address */
  var addr =
    '/till.html#key=' + encodeURIComponent(key) + '&shop=' + encodeURIComponent(SESSION.entityId || '') + '&as=' + encodeURIComponent(SESSION.entity || '') + '&fixed=1'; /* tillbind: Settings > Counters is the ONE deliberate door; only a counter opened here holds its lock to this shop (SPEC-counter-identity G1) */
  window.open(addr, '_blank', 'noopener');
}

/** the kit, fetched with the session so the key rides inside; saved through a blob like the tax export (misTaxDownload). Throws cbRefusalRead's error on a refusal (code, sentence, hint, request id). */
async function kitDownload(id, adapter) {
  var base = (typeof CFG !== 'undefined' && CFG.API_BASE) || '';
  var reply = await fetch(base + '/api/integrations/download/' + encodeURIComponent(id) + '?adapter=' + encodeURIComponent(adapter), {
    headers: { Authorization: 'Bearer ' + SESSION.token }
  });
  if (!reply.ok) throw await cbRefusalRead(reply, 'download failed (' + reply.status + ')'); /* the one refusal path (accounts-shell.js): the code, hint and request id reach the toast and the card (NOT_FOR_COUNTRY: an AU shop asks the India kit) */
  var blob = await reply.blob();
  var node = document.createElement('a');
  node.href = URL.createObjectURL(blob);
  node.download = 'chitbridge-connector-' + id + '.zip';
  document.body.appendChild(node);
  node.click();
  node.remove();
}

/* ── CB SETTINGS › the four sections — the page's host mounts one at a time ─────────────────────────────────────────────────────────── */
var CBSettings = (function () {
  var H = { host: null, sec: null, lists: [], data: {} };
  /* W15: the kinds offered = the server's `scopes` (the kinds THIS login may mint — 'testing' is the platform's); KEY_SCOPES only words them. Before the answer: the shop's usual kinds. */
  function keyKinds() {
    var keysData = H.data.keys,
      served = keysData && keysData.r && Array.isArray(keysData.r.scopes) ? keysData.r.scopes : null;
    return KEY_SCOPES.filter(function (scope) {
      return served ? served.indexOf(scope[0]) >= 0 : scope[0] !== 'testing';
    });
  }
  /* W18: a sign-in older than the list (legacy) is not in the server's rows — this device is still painted, from the page's own session, so the list never hides where you are */
  function hereRow() {
    var sess = (typeof SESSION !== 'undefined' && SESSION) || {};
    return {
      jti: sess.jti || 'this-device',
      device_id: sess.device_id || '',
      surface: sess.surface || 'settings',
      iat: sess.iat || null,
      exp: sess.exp || null,
      current: true,
      legacy: true,
      device: { kind: 'web', label: '' }
    };
  }
  /** the server's sign-in rows; on a legacy sign-in with no current row, this device's own row first */
  function sessionRows() {
    var answer = H.data.ses,
      rows = (answer && answer.r && answer.r.sessions) || [];
    return answer &&
      answer.r &&
      answer.r.legacy &&
      !rows.some(function (row) {
        return row.current;
      })
      ? [hereRow()].concat(rows)
      : rows;
  }
  function translate(schema) {
    return typeof tx === 'function' ? tx(schema) : schema;
  }
  function $(id) {
    return document.getElementById(id);
  }
  function btnOf(action, id) {
    return document.querySelector('[data-act="' + action + '"][data-actrow="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
  }
  function grey(allowed) {
    return allowed && allowed.ok === false ? allowed.why || translate('Not allowed for this sign-in.') : '';
  }
  function when(isoDate) {
    if (!isoDate) return '';
    try {
      return CBLocale.datetime(isoDate, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return String(isoDate).slice(0, 16).replace('T', ' ');
    }
  }
  function dayText(isoDate) {
    if (!isoDate) return '';
    try {
      return CBLocale.date(isoDate, { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return String(isoDate).slice(0, 10);
    }
  }
  /** a read that failed is said in words, never painted as an empty list */
  function failWords(e) {
    return e && e.status === 403
      ? { title: (typeof CBRoles !== 'undefined' ? CBRoles.refusal('any') : ''), sub: CBAction.words(e, '') }
      : { title: translate('Could not read this'), sub: translate('Nothing was lost. Try again in a moment.') };
  }
  function list(el, options) {
    /* WALK-REG R39/R41 (Athi, 16 Oct): every settings list OPENS in the grid — aligned, resizable columns; ☰ lines stays one click away */
    var listCtl = CBList.mount(el, Object.assign({ t: translate, view: 'grid' }, options));
    H.lists.push(listCtl);
    return listCtl;
  }
  function frame(parts) {
    H.host.innerHTML = parts.join('');
    H.box = H.host.firstElementChild; /* this section's own box: gone once another tab is painted into the host */
  }
  function lineOut(id) {
    return '<div class="sx-out" id="' + id + '" role="status" data-testid="' + id.replace(/_/g, '-') + '"></div>';
  }
  function toolBar(inner) {
    return '<div class="sx-bar">' + inner + '</div>';
  }
  function btn(id, label, allowed, cssClass, stampCode) {
    var reason = grey(allowed);
    return (
      '<span class="sx-act"><button data-cbsid="' + stampCode + '" type="button" class="act' +
      (cssClass ? ' ' + cssClass : '') +
      '" id="' +
      id +
      '" data-testid="' +
      id.replace(/_/g, '-') +
      '"' +
      (reason ? ' disabled aria-disabled="true" title="' + esc(reason) + '"' : '') +
      '>' +
      esc(label) +
      '</button>' +
      (reason ? '<span class="sx-why" data-testid="' + id.replace(/_/g, '-') + '-why">' + esc(reason) + '</span>' : '') +
      '</span>'
    );
  }
  /** one read per list: loading under the kept header, the answer, or could-not-read with Try again. `name` is the EP name, or a function that makes the
   *  call itself (so a route read nowhere else keeps a literal api('…') the api's endpoint-usage scanner counts — T3-P4-ACCOUNT) */
  function load(key, name, opts, paint) {
    /* GF-14 M3: a reply for a section the person has left is dropped — mount() bumps H.gen; a tab of another file (Print setup) bumps nothing, so the section's box says it too */
    const generation = H.gen, box = H.box, left = () => generation !== H.gen || (box && !box.isConnected);
    if (left()) return Promise.resolve();
    H.data[key] = { state: 'loading', rows: [] };
    paint();
    return (typeof name === 'function' ? name() : api(name, opts || {})).then(
      function (reply) {
        if (left()) return reply;
        H.data[key] = { state: 'ok', r: reply || {} };
        paint();
        return reply;
      },
      function (e) {
        if (typeof cblog === 'function') cblog('error', 'settings ' + key + ': ' + ((e && e.message) || e));
        if (left()) return;
        H.data[key] = { state: 'error', err: e };
        paint();
      }
    );
  }
  function listState(key) {
    var data = H.data[key] || {};
    return data.state === 'loading' ? 'loading' : data.state === 'error' ? 'error' : null;
  }
  function listErr(key) {
    return failWords((H.data[key] || {}).err);
  }

  /* ═════ COUNTERS & KEYS ═════ */
  function counters() {
    frame([
      '<h1 class="sx-h" data-testid="sx-title">' + esc(translate('Counters')) + '</h1>',
      '',
      '<div id="sx_ctr_bar"></div>',
      lineOut('sx_ctr_out'),
      '<div class="sx-list" id="sx_ctr_list" data-testid="sx-ctr-list"></div>',
      '<details data-testid="sx-ctr-adv" style="margin-top:18px"><summary style="cursor:pointer;opacity:.75">' +
        esc(translate('Advanced')) +
        '</summary>' +
        '<div style="margin:10px 0;display:flex;gap:10px;align-items:center"><button data-cbsid="ACC002-B14" class="btn" type="button" id="sx_ctr_app" data-testid="sx-ctr-app">' +
        esc(translate('Install the counter')) +
        '</button>' +
        '<span class="sx-why" title="' +
        esc(translate('Opens the counter; use its Install button. It bills without the internet. Sign in once on that PC to pair it.')) +
        '" style="cursor:help;opacity:.7">ⓘ</span></div></details>'
    ]);
    /* WALK-REG R53 (Athi: "no one will install if it has too many files"): the counter is an installable web app (till.webmanifest + till-sw.js) —
     * open it; its own Install button (beforeinstallprompt) asks the browser, which asks the person. No zip. */
    $('sx_ctr_app').onclick = function () {
      window.open('/till.html', '_blank', 'noopener');
    };
    /* WALK-REG R29/R31: the keys for other systems are no longer on this page — they sit with the connectors (keysSection, below) */
    var closeBtn = null;
    var manage = function () {
      var data = H.data.ctr;
      return (data && data.r && data.r.may && data.r.may.manage) || null;
    };
    var ctrRows = function () {
      var data = H.data.ctr;
      return (data && data.r && data.r.counters) || [];
    };
    function paintCtrBar() {
      var rows = ctrRows(),
        open = rows.filter(function (item) {
          return item.state === 'open' || item.state === 'break';
        }).length;
      $('sx_ctr_bar').innerHTML = toolBar(
        '<span class="sx-count" data-testid="sx-ctr-count"><b>' +
          rows.length +
          '</b> ' +
          esc(translate(rows.length === 1 ? 'counter' : 'counters')) +
          ' · <b>' +
          open +
          '</b> ' +
          esc(translate('open')) +
          '</span>' +
          '<span class="sx-add"><label class="sx-lbl" for="sx_ctr_name">' +
          esc(translate('New counter')) +
          ' <span class="tag" data-testid="sx-ctr-optional">' +
          esc(translate('Optional')) +
          '</span></label><input data-cbsid="ACC002-I08" class="inp" id="sx_ctr_name" data-testid="sx-ctr-name" placeholder="' +
          esc(translate('Front desk')) +
          '" maxlength="40"' +
          (grey(manage()) ? ' disabled' : '') +
          '>' +
          btn('sx_ctr_add', translate('Add a counter'), manage(), '', 'ACC002-B15') +
          '</span>'
      );
      if (window.CBUnsaved) CBUnsaved.watch('sx_ctr_bar'); var node = $('sx_ctr_add'); /* UNSAVED-LEAVE: a typed counter not yet added asks first, once per paint */
      if (node && !grey(manage()))
        node.onclick = function () {
          CBAction.run(
            node,
            function () {
              return api('counterAdd', { body: { name: ($('sx_ctr_name').value || '').trim() } });
            },
            {
              key: 'sx-ctr-add',
              failed: translate('Could not add the counter'),
              out: 'sx_ctr_out',
              outcome: function (reply) {
                $('sx_ctr_out').textContent = translate('Counter added') + (reply && reply.counter ? ': ' + reply.counter.id : '') + '.';
                readCtr();
              }
            }
          );
        };
    }
    function where(row) {
      var holder = row.held_by || {};
      if (row.state === 'break') return '☕ ' + translate('On break') + (holder.name ? ' · ' + holder.name : '');
      if (row.state === 'open') return translate('Open on') + ' ' + (holder.name || translate('a PC'));
      if (row.state === 'opening') return translate('Opening…');
      return row.closed_at ? translate('Closed') + ' ' + _keyAgo(row.closed_at) : translate('Not opened yet');
    }
    function stateTag(row) {
      var on = row.state === 'open',
        browser = row.state === 'break';
      return (
        '<span class="tag' +
        (on ? ' green' : browser ? ' amber' : '') +
        '" data-testid="sx-ctr-state-' +
        esc(row.id) +
        '"><span aria-hidden="true">' +
        (on || browser ? '●' : '○') +
        '</span> ' +
        esc(where(row)) +
        '</span>'
      );
    }
    function readCtr() {
      return load('ctr', 'counters', null, function () {
        paintCtrBar();
        if (closeBtn) closeBtn.refresh();
      });
    }
    closeBtn = list($('sx_ctr_list'), {
      key: 'set-counters',
      rows: ctrRows,
      id: function (row) {
        return row.id;
      },
      rowTid: function (row) {
        return 'sx-ctr-' + row.id;
      },
      state: function () {
        return listState('ctr');
      },
      error: function () {
        return listErr('ctr');
      },
      onRetry: function () {
        readCtr();
      },
      empty: { title: translate('No counters yet'), sub: translate('Add one above.') },
      columns: [
        {
          key: 'id',
          label: translate('Counter'),
          prio: 1,
          w: 210,
          sort: 'id',
          html: true,
          value: function (row) {
            return row.id + ' ' + row.name;
          },
          cell: function (row) {
            return '<b class="mono">' + esc(row.id) + '</b> ' + esc(row.name);
          }
        },
        {
          key: 'state',
          label: translate('Now'),
          prio: 2,
          w: 230,
          html: true,
          cell: stateTag,
          value: function (row) {
            return where(row);
          }
        },
        {
          key: 'last',
          label: translate('Last bill'),
          prio: 3,
          w: 150,
          mono: true,
          cell: function (row) {
            return row.last_no || '—';
          }
        }
      ],
      search: function (row) {
        return [row.id, row.name, where(row)].join(' ');
      },
      filters: [
        {
          key: 'st',
          label: translate('Open or closed'),
          all: translate('All'),
          options: [
            { v: 'open', label: translate('Open') },
            { v: 'closed', label: translate('Closed') }
          ],
          match: function (row, value) {
            var options = row.state === 'open' || row.state === 'break' || row.state === 'opening';
            return value === 'open' ? options : !options;
          }
        }
      ],
      next: function (row) {
        var holder = row.held_by || {};
        return (
          '<div class="sx-next" data-testid="sx-ctr-next-' +
          esc(row.id) +
          '">' +
          (row.next ? '<div>' + esc(translate('Next bill number')) + ': <b class="mono">' + esc(String(row.next).padStart(4, '0')) + '</b></div>' : '') +
          (holder.seen && (holder.seen.ip || holder.seen.at)
            ? '<div class="sub">' + esc([holder.seen.ip, holder.seen.at ? _keyAgo(holder.seen.at) : ''].filter(Boolean).join(' · ')) + '</div>'
            : '') +
          (holder.diag && holder.diag.verdict ? '<div class="sub">🩺 ' + esc(holder.diag.verdict) + '</div>' : '') +
          '<label class="sx-lbl" for="sx_ren_' +
          esc(row.id) +
          '">' +
          esc(translate('Name')) +
          '</label><input data-cbsid="ACC002-I09" class="inp" id="sx_ren_' +
          esc(row.id) +
          '" data-testid="sx-ctr-rename-' +
          esc(row.id) +
          '" maxlength="40" value="' +
          esc(row.name) +
          '"' +
          (grey(manage()) ? ' disabled' : '') +
          '></div>'
        );
      },
      actions: [
        {
          id: 'open',
          label: translate('Open on this PC'),
          tid: 'sx-ctr-open',
          when: function (row) {
            return row.state === 'closed';
          },
          why: function () {
            return grey(manage());
          },
          run: function (row) {
            CBAction.run(
              btnOf('open', row.id),
              function () {
                return api('counterOpen', { params: { id: row.id } });
              },
              {
                key: 'sx-ctr-open-' + row.id,
                failed: translate('Could not open the counter'),
                out: 'sx_ctr_out',
                outcome: function (reply) {
                  if (!reply || !reply.key) {
                    $('sx_ctr_out').textContent = translate('No key came back — try again.');
                    return;
                  }
                  ctrOpenTill(reply.key);
                  $('sx_ctr_out').textContent = translate('Opened in a new tab.');
                  readCtr();
                }
              }
            );
          }
        },
        {
          id: 'release',
          label: translate('Release'),
          tid: 'sx-ctr-release',
          when: function (row) {
            return row.state !== 'closed';
          },
          why: function () {
            return grey(manage());
          },
          run: function (row) {
            CBAction.run(
              btnOf('release', row.id),
              function () {
                return api('counterRelease', { params: { id: row.id } });
              },
              {
                key: 'sx-ctr-release-' + row.id,
                confirm: {
                  title: translate('Release counter') + ' ' + row.id + '?',
                  body: esc(translate('Only for a PC that cannot close it. Bills that PC has not sent stay on it.')),
                  yes: translate('Release'),
                  danger: true
                },
                failed: translate('Could not release it'),
                out: 'sx_ctr_out',
                outcome: function () {
                  $('sx_ctr_out').textContent = translate('Counter released.');
                  readCtr();
                }
              }
            );
          }
        },
        {
          id: 'rename',
          label: translate('Save the name'),
          tid: 'sx-ctr-save',
          why: function () {
            return grey(manage());
          },
          run: function (row) {
            var value = (($('sx_ren_' + row.id) || {}).value || '').trim();
            CBAction.run(
              btnOf('rename', row.id),
              function () {
                return api('counterRename', { params: { id: row.id }, body: { name: value } });
              },
              {
                key: 'sx-ctr-ren-' + row.id,
                failed: translate('Could not rename it'),
                out: 'sx_ctr_out',
                outcome: function () {
                  $('sx_ctr_out').textContent = translate('Saved.');
                  readCtr();
                }
              }
            );
          }
        }
      ]
    });
    paintCtrBar();
    readCtr();
  }

  /* ═════ KEYS FOR OTHER SYSTEMS — what other systems (and each counter PC) sign in with. MOVED from Counters & keys to Connectors
   *  (WALK-REG R29/R31, 16 Oct: keys belong with the connectors that use them); the ONE list, painted into the page's
   *  #sx_key_bar · #sx_key_out · #sx_key_list. `after` runs after a revoke (a counter's key: the page re-reads what it shows). ═════ */
  /** the Keys heading, with what a key is behind ⓘ (one place for the sentence; Connectors and Account both paint it) */
  function keysHead() {
    return (
      '<h2 class="sx-h2">' +
      esc(translate('Keys for other systems')) +
      ' <span class="sx-why" title="' +
      esc(translate('A key lets another system or a counter PC sign in as your shop.')) +
      '" style="cursor:help;opacity:.7">ⓘ</span></h2>'
    );
  }
  function keysHTML() {
    /* WALK-REG (Athi, 16 Oct: 'we will hide key complexity ourselves and work through login credentials'): signing in + Download / pairing mint the key behind the scenes;
     * the raw key list is folded away as Advanced, never in the way */
    return []; /* Athi, 16 Oct: "if we are hiding the complexity, we don't need to specify it here" — sign-in, Download and pairing make the keys */
  }
  /** put a text on the clipboard and say so on the button; a browser that refuses leaves the text on screen to select (SET-34) */
  function copyText(text, node) {
    var said = function (words) {
      if (node) node.textContent = translate(words);
    };
    if (!(navigator.clipboard && navigator.clipboard.writeText)) return said('Select it and copy');
    navigator.clipboard.writeText(String(text || '')).then(
      function () {
        said('Copied');
      },
      function () {
        said('Select it and copy');
      }
    );
  }
  /** the new key, shown once, with a Copy button (SET-34) */
  function paintKeyOnce(key) {
    $('sx_key_out').innerHTML =
      '<b>' +
      esc(translate('Copy it now — it is shown once.')) +
      '</b><div class="mono sx-secret" data-testid="sx-key-value">' +
      esc(key || '') +
      '</div><button data-cbsid="ACC002-B26" type="button" class="act quiet" id="sx_key_copy" data-testid="sx-key-copy">' +
      esc(translate('Copy')) +
      '</button>';
    $('sx_key_copy').onclick = function () {
      copyText(key, this);
    };
  }
  function keysSection(after) {
    var keysList = null;
    var keyRows = function () {
      var data = H.data.keys;
      return (data && data.r && data.r.keys) || [];
    };
    function heard(keyRow) {
      return keyRow.seen && keyRow.seen.at ? _keyAgo(keyRow.seen.at) + (keyRow.seen.ip ? ' · ' + keyRow.seen.ip : '') : translate('Never reached us');
    }
    function paintKeyBar() {
      $('sx_key_bar').innerHTML = toolBar(
        '<span class="sx-add"><label class="sx-lbl" for="sx_key_name">' +
          esc(translate('New key')) +
          '</label><input data-cbsid="ACC002-I10" class="inp" id="sx_key_name" data-testid="sx-key-name" placeholder="' +
          esc(translate('Which system')) +
          '" maxlength="80">' +
          '<label class="sx-lbl" for="sx_key_scope">' +
          esc(translate('This key can')) +
          '</label><select data-cbsid="ACC002-S05" class="inp" id="sx_key_scope" data-testid="sx-key-scope">' +
          keyKinds()
            .map(function (kind) {
              return '<option value="' + esc(kind[0]) + '">' + esc(translate(kind[1])) + '</option>';
            })
            .join('') +
          '</select>' +
          btn('sx_key_mint', translate('Make a key'), null, '', 'ACC002-B16') +
          '</span>'
      );
      if (window.CBUnsaved) CBUnsaved.watch('sx_key_bar'); /* UNSAVED-LEAVE: a typed key name not yet made asks first, once per paint */ $('sx_key_mint').onclick = function () {
        var node = $('sx_key_mint');
        CBAction.run(
          node,
          function () {
            return api('keysMint', { body: { name: ($('sx_key_name').value || '').trim() || 'key', scopes: keyScopesOf($('sx_key_scope').value) } });
          },
          {
            key: 'sx-key-mint',
            failed: translate('Could not make the key'),
            out: 'sx_key_out',
            outcome: function (reply) {
              paintKeyOnce(reply && reply.key);
              readKeys();
            }
          }
        );
      };
    }
    function readKeys() {
      return load('keys', 'keysList', null, function () {
        paintKeyBar();
        if (keysList) keysList.refresh();
      });
    }
    keysList = list($('sx_key_list'), {
      key: 'set-keys',
      rows: keyRows,
      id: function (k) {
        return k.jti;
      },
      rowTid: function (k) {
        return 'sx-key-' + k.jti;
      },
      state: function () {
        return listState('keys');
      },
      error: function () {
        return listErr('keys');
      },
      onRetry: function () {
        readKeys();
      },
      empty: { title: translate('No keys yet') },
      defaultCols: 'top3', columns: [
        {
          key: 'name',
          label: translate('Name'),
          prio: 1,
          w: 230,
          sort: 'name',
          cell: function (k) {
            return k.name || 'key';
          }
        },
        {
          key: 'scopes',
          label: translate('This key can'),
          prio: 3,
          w: 150,
          cell: function (k) {
            return (k.scopes || []).join(', ');
          }
        },
        {
          key: 'seen',
          label: translate('Last heard'),
          prio: 2,
          w: 190,
          sort: 'seen',
          html: true,
          value: function (k) {
            return heard(k);
          },
          cell: function (k) {
            var quiet = !k.seen || !k.seen.at || Date.now() - _keySeenAt(k) > 86400000;
            return '<span class="tag' + (quiet ? ' amber' : ' green') + '" data-testid="sx-key-seen-' + esc(k.jti) + '">' + esc(heard(k)) + '</span>';
          }
        },
        {
          key: 'made',
          label: translate('Made'),
          prio: 4,
          w: 130,
          cell: function (k) {
            return dayText(k.created_at);
          }
        }
      ],
      sorts: [
        {
          key: 'name',
          label: translate('Name'),
          cmp: function (first, second) {
            return String(first.name).localeCompare(String(second.name));
          }
        },
        {
          key: 'seen',
          label: translate('Last heard'),
          cmp: function (first, second) {
            return _keySeenAt(second) - _keySeenAt(first);
          }
        }
      ],
      search: function (k) {
        return [k.name, (k.scopes || []).join(' '), k.last4].join(' ');
      },
      next: function (k) {
        return (
          '<div class="sx-next" data-testid="sx-key-next-' +
          esc(k.jti) +
          '"><div class="mono">…' +
          esc(k.last4 || '') +
          '</div>' +
          (k.seen && k.seen.agent ? '<div class="sub">' + esc(_agentName(k.seen.agent)) + '</div>' : '') +
          (k.diag && k.diag.verdict ? '<div class="sub">🩺 ' + esc(k.diag.verdict) + '</div>' : '') +
          (!k.seen || !k.seen.at ? '<div class="sub">' + esc(translate('Check the network on that PC.')) + '</div>' : '') +
          '</div>'
        );
      },
      actions: [
        {
          id: 'revoke',
          label: translate('Revoke'),
          tid: 'sx-key-revoke',
          run: function (k) {
            var till = (k.scopes || []).indexOf('till') >= 0;
            CBAction.run(
              btnOf('revoke', k.jti),
              function () {
                return api('keysRevoke', { params: { jti: k.jti } });
              },
              {
                key: 'sx-key-revoke-' + k.jti,
                confirm: {
                  title: translate('Revoke') + ' ' + (k.name || 'key') + '?',
                  body: esc(translate(till ? 'That PC stops billing. Bills it has not sent stay on it.' : 'That system can no longer sign in.')),
                  yes: translate('Revoke'),
                  danger: true
                },
                failed: translate('Could not revoke'),
                out: 'sx_key_out',
                outcome: function () {
                  $('sx_key_out').textContent = translate('Key revoked.');
                  readKeys();
                  if (after) after();
                }
              }
            );
          }
        }
      ]
    });
    paintKeyBar();
    readKeys();
  }

  /* W16: the catalogue's may.code → the row's words (a sentence the client branches on ships with a code): NOT_FOR_COUNTRY · NOT_YET_FOR_COUNTRY (sold there, our kit is not built for that pack yet) · NOT_YET (no kit at all) */
  var MAY_WORDS = { NOT_FOR_COUNTRY: 'Not for your country', NOT_YET_FOR_COUNTRY: 'Not yet for your country', NOT_YET: 'Not built yet' };
  /** the Get-it column and Guide action of the connector list (cap-settings-guide.js) */
  function guideKit() {
    return CBSettingsGuide.make({ T: translate, grey: grey });
  }
  /** the connectors the shop uses with one connector put on or taken off the list */
  function useListWith(inUseNow, connectorId, on) {
    var now = inUseNow.filter(function (x) {
      return x !== connectorId;
    });
    if (on) now.push(connectorId);
    return now;
  }
  /** the list the shop uses was never read: writing now would replace it with this one connector (GF-14 M2 / EL-14 M7); says so and tells the caller to stop */
  function useListUnread(pol) {
    if (pol !== null) return false;
    $('sx_con_out').textContent = translate('Could not read which ones you use.');
    return true;
  }
  /** the server's flags after a save become the policy read's own; EL-14 M8: a flag just saved IS answered — else the row kept saying "Not answered yet" beside "Saved" until a reload */
  function keepSavedFlags(policyRead, savedFlags) {
    policyRead.flags = savedFlags;
    policyRead.asked = Object.assign({}, policyRead.asked || {});
    Object.keys(savedFlags).forEach(function (flagName) {
      policyRead.asked[flagName] = true;
    });
  }
  /** the key list is not drawn for a shop owner (WALK-REG R52) */
  function keysSectionIfShown(after) {
    if ($('sx_key_bar')) keysSection(after);
  }
  function mayWords(verdict) {
    return translate(MAY_WORDS[(verdict && verdict.code) || ''] || 'Not for your shop');
  }
  /* ═════ CONNECTORS ═════ */
  function connectors() {
    frame(
      [
        '<h1 class="sx-h" data-testid="sx-title">' +
          esc(translate('Connectors')) +
          ' <span class="sx-why" title="' +
          esc(translate('A small program beside Tally, Zoho or a folder of files. Your key is inside the download.')) +
          '" style="cursor:help;font-size:.55em;opacity:.7">ⓘ</span></h1>',
        '<h2 class="sx-h2">' + esc(translate('Running on your PCs')) + '</h2>',
        lineOut('sx_run_out'),
        '<div class="sx-list" id="sx_run_list" data-testid="sx-run-list"></div>' /* WALK-REG R35: what is RUNNING sits at the top of the page, never under the list */,
        '<h2 class="sx-h2">' + esc(translate('All connectors')) + '</h2>',
        lineOut('sx_con_out'),
        '<div class="sx-list" id="sx_con_list" data-testid="sx-con-list"></div>'
      ].concat(keysHTML())
    );
    var connectorPolicy = null;
    function inUse() {
      var rows = (connectorPolicy && connectorPolicy.connectors_in_use) || [];
      return Array.isArray(rows)
        ? rows.filter(function (x) {
            return x !== 'none';
          })
        : [];
    }
    var catRows = function () {
      var catData = H.data.cat;
      return ((catData && catData.r && catData.r.connectors) || []).filter(function (connector) {
        return connector.id !== 'till';
      });
    }; /* WALK-REG R51: our own counter lives on Counters › Advanced */
    var closeBtn = null,
      runList = null;
    function readCat() {
      return Promise.all([
        load('cat', 'intCatalogue', null, function () {
          if (closeBtn) closeBtn.refresh();
        }),
        api('policyGet').then(
          function (reply) {
            connectorPolicy = (reply && reply.flags) || {};
            H.polMay = (reply && reply.may) || {};
            if (closeBtn) closeBtn.refresh();
          },
          function (e) {
            if (typeof cblog === 'function') cblog('error', 'settings connectors in use: ' + ((e && e.message) || e));
            $('sx_con_out').textContent = translate('Could not read which ones you use.');
          }
        )
      ]);
    }
    function useMay() {
      return (H.polMay && H.polMay.connectors_in_use) || null;
    }
    function setUse(row, on) {
      if (useListUnread(connectorPolicy)) return;
      var now = useListWith(inUse(), row.id, on);
      CBAction.run(
        btnOf(on ? 'use' : 'unuse', row.id),
        function () {
          return api('policySet', { body: { connectors_in_use: now.length ? now : ['none'] } });
        },
        {
          key: 'sx-con-use-' + row.id,
          failed: translate('Could not save'),
          out: 'sx_con_out',
          outcome: function (reply) {
            connectorPolicy = (reply && reply.flags) || connectorPolicy;
            if (typeof SESSION !== 'undefined') SESSION.policy_flags = connectorPolicy;
            $('sx_con_out').textContent = translate('Saved.');
            closeBtn.refresh();
          }
        }
      );
    }
    closeBtn = list($('sx_con_list'), {
      key: 'set-connectors',
      rows: catRows,
      id: function (row) {
        return row.id;
      },
      rowTid: function (row) {
        return 'sx-con-' + row.id;
      },
      state: function () {
        return listState('cat');
      },
      error: function () {
        return listErr('cat');
      },
      onRetry: function () {
        readCat();
      },
      empty: { title: translate('No connectors published yet') },
      defaultCols: 'top3', columns: [
        {
          key: 'name',
          label: translate('Connector'),
          prio: 1,
          w: 200,
          sort: 'name',
          html: true,
          value: function (row) {
            return row.name;
          },
          cell: function (row) {
            return (
              '<b>' +
              esc(row.name) +
              '</b>' +
              (inUse().indexOf(row.id) >= 0 ? ' <span class="tag green" data-testid="sx-con-inuse-' + esc(row.id) + '">' + esc(translate('We use this')) + '</span>' : '')
            );
          }
        },
        {
          key: 'does',
          label: translate('What it does'),
          prio: 3,
          w: 300,
          cell: function (row) {
            return row.does || '';
          }
        },
        {
          key: 'here',
          label: translate('For your shop'),
          prio: 2,
          w: 170,
          html: true,
          value: function (row) {
            return row.may && row.may.ok === false ? 'no' : 'yes';
          },
          cell: function (connector) {
            var no = connector.may && connector.may.ok === false;
            return (
              '<span class="tag' +
              (no ? '' : ' green') +
              '" data-testid="sx-con-may-' +
              esc(connector.id) +
              '" data-code="' +
              esc((connector.may && connector.may.code) || '') +
              '">' +
              esc(no ? mayWords(connector.may) : translate('Available')) +
              '</span>'
            );
          }
        },
        guideKit().getItColumn()
      ],
      search: function (row) {
        return [row.name, row.does].join(' ');
      },
      filters: [
        {
          key: 'use',
          label: translate('In use'),
          all: translate('All'),
          options: [
            { v: 'yes', label: translate('We use these') },
            { v: 'no', label: translate('Not used') }
          ],
          match: function (row, value) {
            var agent = inUse().indexOf(row.id) >= 0;
            return value === 'yes' ? agent : !agent;
          }
        }
      ],
      next: function (row) {
        var group = function (title, lines) {
          return lines && lines.length
            ? '<div class="sx-grp"><b>' +
                esc(translate(title)) +
                '</b><ul>' +
                lines
                  .map(function (item) {
                    return '<li>' + esc(translate(item)) + '</li>';
                  })
                  .join('') +
                '</ul></div>'
            : '';
        };
        return (
          '<div class="sx-next" data-testid="sx-con-next-' +
          esc(row.id) +
          '">' +
          (row.may && row.may.ok === false && row.may.why ? '<div class="sub" data-testid="sx-con-why-' + esc(row.id) + '">' + esc(row.may.why) + '</div>' : '') +
          group('Before you start', row.needs) +
          group('What to do', row.steps) +
          group('If it does not work', row.watch_out) +
          (row.runs_on ? '<div class="sub">' + esc(translate('Runs on')) + ': ' + esc(row.runs_on) + '</div>' : '') +
          '</div>'
        );
      },
      actions: [
        {
          id: 'kit',
          label: translate('Download'),
          tid: 'sx-con-kit',
          when: function () {
            return false;
          },
          why: function (connector) {
            return grey(connector.may);
          },
          run: function (row) {
            var adapter = row.default_adapter || (row.adapters || [])[0] || row.id;
            CBAction.run(
              btnOf('kit', row.id),
              function () {
                return kitDownload(row.id, adapter);
              },
              {
                key: 'sx-con-kit-' + row.id,
                failed: translate('Could not download'),
                out: 'sx_con_out',
                outcome: function () {
                  $('sx_con_out').textContent = translate('Downloaded. Unzip it and start it.');
                  readRun();
                }
              }
            );
          }
        },
        guideKit().guideAction(),
        {
          id: 'use',
          label: translate('We use this'),
          tid: 'sx-con-use',
          when: function (row) {
            return inUse().indexOf(row.id) < 0;
          },
          why: function () {
            return grey(useMay());
          },
          run: function (row) {
            setUse(row, true);
          }
        },
        {
          id: 'unuse',
          label: translate('We do not use this'),
          tid: 'sx-con-unuse',
          when: function (row) {
            return inUse().indexOf(row.id) >= 0;
          },
          why: function () {
            return grey(useMay());
          },
          run: function (row) {
            setUse(row, false);
          }
        }
      ]
    });
    readCat();

    var runRows = function () {
      var data = H.data.run;
      return (data && data.r && data.r.connectors) || [];
    };
    function waiting(reply) {
      return !!(reply.enrol && reply.enrol.approved === false);
    }
    function lastSeen(reply) {
      return reply.last_seen ? _keyAgo(reply.last_seen) : translate('Not yet');
    }
    function readRun() {
      return load('run', function () { return apiEveryPage('intStatus', 'connectors'); }, null, function () { /* R6: every page of connectors, the whole reply kept */
        if (runList) runList.refresh();
      });
    }
    runList = list($('sx_run_list'), {
      key: 'set-running',
      rows: runRows,
      id: function (reply) {
        return reply.actor_id || reply.id;
      },
      rowTid: function (reply) {
        return 'sx-run-' + (reply.actor_id || reply.id);
      },
      state: function () {
        return listState('run');
      },
      error: function () {
        return listErr('run');
      },
      onRetry: function () {
        readRun();
      },
      empty: { title: translate('None has checked in yet') },
      defaultCols: 'top3', columns: [
        {
          key: 'name',
          label: translate('Connector'),
          prio: 1,
          w: 200,
          sort: 'name',
          cell: function (reply) {
            return reply.name || reply.id;
          }
        },
        {
          key: 'where',
          label: translate('Where'),
          prio: 3,
          w: 200,
          cell: function (reply) {
            return [reply.adapter, reply.host].filter(Boolean).join(' · ');
          }
        },
        { key: 'seen', label: translate('Last heard'), prio: 2, w: 150, cell: lastSeen },
        {
          key: 'ok',
          label: translate('Approval'),
          prio: 2,
          w: 170,
          html: true,
          value: function (reply) {
            return waiting(reply) ? 'waiting' : 'approved';
          },
          cell: function (reply) {
            var waitText = waiting(reply);
            return (
              '<span class="tag' +
              (waitText ? ' amber' : ' green') +
              '" data-testid="sx-run-ok-' +
              esc(reply.actor_id || reply.id) +
              '">' +
              esc(waitText ? translate('Waiting for you') : translate('Approved')) +
              '</span>'
            );
          }
        }
      ],
      search: function (reply) {
        return [reply.name, reply.adapter, reply.host].join(' ');
      },
      next: function (reply) {
        var e = reply.enrol || {},
          scopes = reply.source || {};
        return (
          '<div class="sx-next" data-testid="sx-run-next-' +
          esc(reply.actor_id || reply.id) +
          '">' +
          ([e.host, e.company, e.gstin].filter(Boolean).length
            ? '<div class="sub">' + esc([e.host, e.company, e.gstin].filter(Boolean).join(' · ')) + '</div>'
            : '') +
          (scopes.ok === true ? '<div>✓ ' + esc(translate('The other system answered')) + (scopes.at ? ' · ' + esc(when(scopes.at)) : '') + '</div>' : '') +
          (scopes.ok === false ? '<div>⚠ ' + esc(translate('The other system did not answer')) + (scopes.why ? ' · ' + esc(scopes.why) : '') + '</div>' : '') +
          '</div>'
        );
      },
      actions: [
        {
          id: 'approve',
          label: translate('Approve this PC'),
          tid: 'sx-run-approve',
          when: waiting,
          run: function (reply) {
            CBAction.run(
              btnOf('approve', reply.actor_id || reply.id),
              function () {
                return api('intApprove', { params: { id: reply.actor_id } });
              },
              {
                key: 'sx-run-approve-' + reply.actor_id,
                failed: translate('Could not approve'),
                out: 'sx_run_out',
                outcome: function () {
                  $('sx_run_out').textContent = translate('Approved — it starts within a minute.');
                  readRun();
                }
              }
            );
          }
        },
        {
          id: 'reject',
          label: translate('Reject'),
          tid: 'sx-run-reject',
          when: function (reply) {
            return waiting(reply) && !!reply.key_jti;
          },
          run: function (reply) {
            CBAction.run(
              btnOf('reject', reply.actor_id || reply.id),
              function () {
                return api('keysRevoke', { params: { jti: reply.key_jti } });
              },
              {
                key: 'sx-run-reject-' + reply.actor_id,
                confirm: { title: translate('Reject this PC?'), body: esc(translate('Its key is revoked. That kit can no longer connect.')), yes: translate('Reject'), danger: true },
                failed: translate('Could not reject'),
                out: 'sx_run_out',
                outcome: function () {
                  $('sx_run_out').textContent = translate('Rejected.');
                  readRun();
                }
              }
            );
          }
        }
      ]
    });
    readRun();
    keysSectionIfShown(readRun);
  }

  /* ═════ POLICY — the flags of lib/policy that have words here, with who may change each (the server's may) ═════ */
  /* R121 (walk 24 Oct, P6 on 22 Oct): a policy row edits a DRAFT. Save and Cancel sit beside the control, hidden until the draft differs from the
   * value painted (data-orig); Save asks first, in the shopkeeper's words, then PATCHes through the one policySet path for every row (number or select);
   * Cancel (or closing the row, which repaints it) puts the old value back. Nothing is written on blur or change. */
  /** a rule's value in the words the row shows: the enum's label, a named number, or the number with its unit */
  function policyShown(x) {
    /* CTR-212: a flag the server says nobody answered reads "Not answered yet", never its default word ("Off") */
    if (x.asked === false) return translate('Not answered yet');
    var rule = x.def,
      shown = polShown(rule, x.v);
    if (rule.type === 'enum') return translate((rule.labels && rule.labels[x.v]) || String(x.v));
    /* FW-41: a set (Sign in with) reads as its members' words, "Google, Microsoft", never the stored keys "google,microsoft" */
    if (rule.type === 'set' && Array.isArray(x.v)) return x.v.map(function (k) { return translate((rule.labels && rule.labels[k]) || String(k)); }).join(', ');
    /* AU-WORDS: a number the server names (ui.labels[value] — "No expiry", "Keep — the law here asks 5 years") reads as its word, never "0" */
    if (rule.labels && rule.labels[String(x.v)] !== undefined) return translate(rule.labels[String(x.v)]);
    return String(shown) + (rule.suffix ? ' ' + translate(rule.suffix) : '');
  }
  /** the row's editor: a select for a choice, a number box otherwise; data-orig holds the painted value so a draft can be told from it */
  function policyControl(x) {
    var data = x.def,
      id = 'sx_pol_' + data.key,
      disabledAttr = grey(x.may) ? ' disabled' : '';
    if (data.type === 'enum')
      return (
        '<select data-cbsid="ACC002-S06" class="inp" id="' +
        id +
        '" data-testid="sx-pol-in-' +
        esc(data.key) +
        '" data-orig="' +
        esc(x.asked === false ? '' : String(x.v)) +
        '"' +
        disabledAttr +
        ' aria-label="' +
        esc(translate(data.label)) +
        '">' +
        (x.asked === false ? '<option value="" disabled selected>' + esc(translate('Not answered yet')) + '</option>' : '') +
        data.options
          .map(function (item) {
            return (
              '<option value="' +
              esc(item) +
              '"' +
              (x.asked !== false && String(x.v) === String(item) ? ' selected' : '') +
              '>' +
              esc(translate((data.labels && data.labels[item]) || item)) +
              '</option>'
            );
          })
          .join('') +
        '</select>'
      );
    return (
      '<span class="sx-num"><input data-cbsid="ACC002-I11" class="inp" type="number" min="0" id="' +
      id +
      '" data-testid="sx-pol-in-' +
      esc(data.key) +
      '"' +
      (data.step ? ' step="' + esc(String(data.step)) + '"' : '') +
      disabledAttr +
      ' value="' +
      esc(String(polShown(data, x.v))) +
      '" data-orig="' +
      esc(String(polShown(data, x.v))) +
      '" aria-label="' +
      esc(translate(data.label)) +
      '">' +
      (data.suffix ? '<span class="sub">' + esc(translate(data.suffix)) + '</span>' : '') +
      '</span>'
    );
  }
  /** the Save and Cancel buttons of one row, hidden until its draft differs; none on a row the server says is not yours to change */
  function policyEditButtons(row) {
    if (grey(row.may)) return '';
    var key = esc(row.key);
    return (
      ui.action('save', {
        mount: 'ACC002-U01',
        object: 'policy value',
        hidden: true,
        effect: 'commit',
        confirmedBy: 'page',
        id: 'sx_pol_save_' + key,
        testid: 'sx-pol-save-' + key,
        data: { 'pol-act': 'save' }
      }) +
      ui.action('cancel', {
        mount: 'ACC002-U02',
        object: 'policy edit',
        hidden: true,
        id: 'sx_pol_cancel_' + key,
        testid: 'sx-pol-cancel-' + key,
        data: { 'pol-act': 'cancel' }
      })
    );
  }
  /** the control's value against the one painted. Pure DOM: reads and writes nothing on the server. */
  function policyDraftOf(key) {
    var control = $('sx_pol_' + key);
    return { control: control, changed: !!control && control.value !== control.getAttribute('data-orig') };
  }
  function policyShowButtons(key) {
    var visible = policyDraftOf(key).changed;
    ['save', 'cancel'].forEach(function (which) {
      var button = $('sx_pol_' + which + '_' + key);
      if (button) button.style.display = visible ? '' : 'none';
    });
  }
  /** Cancel: the painted value goes back and the row says nothing was written */
  function policyCancel(key) {
    var draft = policyDraftOf(key);
    if (draft.control) draft.control.value = draft.control.getAttribute('data-orig');
    policyShowButtons(key);
    var mark = $('sx_pol_ok_' + key);
    if (mark) mark.textContent = '';
  }
  /** "Change Order overdue after from 7 days to 10 days?" — both values in the words the row shows */
  function policyAsk(row, shown, newStored) {
    return translate('Change {rule} from {from} to {to}?')
      .replace('{rule}', translate(row.def.label))
      .replace('{from}', shown(row))
      .replace('{to}', shown({ def: row.def, v: newStored }));
  }
  /** the ONE write of a policy flag, for every screen that changes one: ask first, PATCH, then hand the server's answer to the caller; a refusal goes to onFail in the server's words */
  function policyRun(button, key, stored, title, done) {
    var body = {};
    body[key] = stored;
    CBAction.run(
      button,
      function () {
        return api('policySet', { body: body });
      },
      {
        key: 'sx-pol-save-' + key,
        confirm: { title: title, body: '', yes: translate('Save'), danger: false },
        failed: translate('Could not save that rule'),
        onFail: done.onFail,
        outcome: done.outcome
      }
    );
  }
  /** a row's Save: the draft in its control, the question in both values' words, then the one write; the outcome is said on the row */
  function policySave(key, ctx) {
    var row = ctx.rowOf(key),
      draft = policyDraftOf(key);
    if (!row || !draft.control || grey(row.may) || !draft.changed) return;
    var stored = polStored(row.def, draft.control.value);
    policyRun($('sx_pol_save_' + key), key, stored, policyAsk(row, ctx.shown, stored), {
      onFail: function (words) {
        var failMark = $('sx_pol_ok_' + key);
        if (failMark) failMark.textContent = words;
      },
      outcome: function (answer) {
        ctx.onSaved(answer);
        var savedMark = $('sx_pol_ok_' + key);
        if (savedMark) savedMark.textContent = '✓ ' + translate('Saved');
      }
    });
  }
  /** typing in a policy control shows its Save and Cancel (or hides them when the draft is back to the painted value) */
  function policyTouched(event) {
    var found = event.target && event.target.id && /^sx_pol_(.+)$/.exec(event.target.id);
    if (found && !/^(ok|save|cancel)_/.test(found[1])) policyShowButtons(found[1]);
  }
  /** a press on a row's Save or Cancel button does its one thing */
  function policyPressed(event, ctx) {
    var button = event.target && event.target.closest && event.target.closest('[data-pol-act]');
    var found = button && /^sx_pol_(?:save|cancel)_(.+)$/.exec(button.id);
    if (!found) return;
    if (button.getAttribute('data-pol-act') === 'save') policySave(found[1], ctx);
    else policyCancel(found[1]);
  }
  /** wire a policy list: typing shows Save/Cancel; Save and Cancel do their one thing */
  function policyRowEdit(listEl, ctx) {
    if (window.CBUnsaved) CBUnsaved.watch(listEl); listEl.addEventListener('input', policyTouched); /* a rule changed and not saved asks first; the list keeps its node, so once per wiring */
    listEl.addEventListener('change', policyTouched);
    listEl.addEventListener('click', function (event) {
      policyPressed(event, ctx);
    });
  }
  /** CB Settings › Policy: one CBList of the rules the server words, each row a draft with Save and Cancel (R121) */
  function policy() {
    frame([
      '<h1 class="sx-h" data-testid="sx-title">' +
        esc(translate('Policy')) +
        ' <span class="sx-opt" data-testid="sx-pol-optional" title="' +
        esc(translate('Defaults are set. Change any of them when you need to.')) +
        '" style="font-size:.55em;font-weight:500;opacity:.7">(' +
        esc(translate('optional')) +
        ')</span></h1>',
      '<p class="sub"><a class="sx-link" href="/settings.html#/country" data-testid="sx-pol-country">' + esc(translate('Country, money and year')) + ' ›</a></p>',
      lineOut('sx_pol_out'),
      '<div class="sx-list sx-tall" id="sx_pol_list" data-testid="sx-pol-list"></div>'
    ]);
    var planList = null;
    var answer = function () {
      var data = H.data.pol;
      return (data && data.r) || {};
    };
    function rows() {
      var reply = answer(),
        flags = reply.flags || {},
        allowed = reply.may || {};
      if (!reply.flags) return [];
      /* WALK-REG R36/R37 (Athi, 16 Oct): rows not shown here — the keys stay on the server. trade_cover · chit_expiry_days: nothing reads them yet;
       * trade_side: decided, sell is the default */
      var HIDDEN = { trade_cover: 1, chit_expiry_days: 1, trade_side: 1 };
      /* the rows ARE the server's (schema[key].ui + bound_schema, T2-POLICY) — the same reader the workshop's Business rules card uses */
      return polDefsOf(reply.schema, reply.bound_schema || reply.bound)
        .filter(function (policyDef) {
          return !HIDDEN[policyDef.key];
        })
        .map(function (item) {
          var value = flags[item.key] !== undefined ? flags[item.key] : item.def;
          /* the server's answer when it gives one; an older server: the class the list states (bound · protected · inherited are locked) — the PATCH still decides */
          var meter =
            allowed[item.key] ||
            (item.gov === 'bound' || item.gov === 'protected' || item.gov === 'inherited'
              ? { ok: false, why: translate('Set by the platform for every shop.') }
              : { ok: true });
          /* W11: the registration is set in ONE place — Country setup (PUT /governance/country-setup writes the flag); here it is read, with the door */
          if (item.key === 'gst_registration') meter = { ok: false, code: 'SET_IN_COUNTRY', why: translate('Set under Country, with the registration number.') };
          return { key: item.key, def: item, v: value, may: meter, asked: (reply.asked || {})[item.key] };
        });
    }
    var shown = policyShown,
      control = policyControl;
    function read() {
      return load('pol', 'policyGet', null, function () {
        if (planList) planList.refresh();
      });
    }
    planList = list($('sx_pol_list'), {
      key: 'set-policy',
      rows: rows,
      id: function (x) {
        return x.key;
      },
      rowTid: function (x) {
        return 'sx-pol-' + x.key;
      },
      state: function () {
        return listState('pol');
      },
      error: function () {
        return listErr('pol');
      },
      onRetry: function () {
        read();
      },
      empty: { title: translate('No rules to set') },
      columns: [
        {
          key: 'label',
          label: translate('Rule'),
          prio: 1,
          w: 260,
          sort: 'label',
          cell: function (x) {
            return translate(x.def.label);
          },
          value: function (x) {
            return translate(x.def.label);
          }
        },
        { key: 'value', label: translate('Now'), prio: 2, w: 170, cell: shown, value: shown },
        {
          key: 'who',
          label: translate('Who may change it'),
          prio: 3,
          w: 200,
          html: true,
          value: function (x) { return x.may.ok === false ? 'no' : 'yes'; },
          /* who may change this policy, as a tag: green when this login may */
          cell: function (x) {
            var no = x.may.ok === false;
            return (
              '<span class="tag' +
              (no ? '' : ' green') +
              '" data-testid="sx-pol-who-' +
              esc(x.key) +
              '">' +
              esc(
                no ? (x.may.code === 'PLATFORM_BOUND' ? translate('The platform') : x.may.code === 'SET_IN_COUNTRY' ? translate('Country setup') : translate('The owner')) : translate('You')
              ) +
              '</span>'
            );
          }
        }
      ],
      search: function (x) {
        return [translate(x.def.label), x.def.help, shown(x)].join(' ');
      },
      filters: [
        {
          key: 'who',
          label: translate('Who may change it'),
          all: translate('Anyone'),
          options: [
            { v: 'you', label: translate('You') },
            { v: 'not', label: translate('Not you') }
          ],
          match: function (x, value) {
            return value === 'you' ? x.may.ok !== false : x.may.ok === false;
          }
        }
      ],
      /* WALK-REG (Athi, 16 Oct: "the text is too much and save button below the box"): ONE line — the control, an ⓘ holding the help, and (R121) Save / Cancel once the
       * draft differs; Save asks first, then "✓ Saved" beside it. A rule set elsewhere shows only the door to where it is set. */
      next: function (x) {
        var helpTip = x.def.help
          ? ' <span class="sx-why" title="' + esc(translate(x.def.help)) + '" data-testid="sx-pol-why-' + esc(x.key) + '" style="cursor:help;opacity:.7">ⓘ</span>'
          : '';
        if (x.may.code === 'SET_IN_COUNTRY')
          return (
            '<div class="sx-next" data-testid="sx-pol-next-' +
            esc(x.key) +
            '"><a class="sx-link" href="/settings.html#/country" data-testid="sx-pol-country-door">' +
            esc(translate('Change it under Country')) +
            ' ›</a>' +
            helpTip +
            '</div>'
          );
        return (
          '<div class="sx-next" data-testid="sx-pol-next-' +
          esc(x.key) +
          '" style="display:flex;align-items:center;gap:8px">' +
          control(x) +
          policyEditButtons(x) +
          helpTip +
          '<span class="sub" id="sx_pol_ok_' +
          esc(x.key) +
          '" data-testid="sx-pol-ok-' +
          esc(x.key) +
          '"></span></div>'
        );
      }
    });
    policyRowEdit($('sx_pol_list'), {
      rowOf: function (key) {
        return rows().filter(function (row) {
          return row.key === key;
        })[0];
      },
      shown: shown,
      /** the server's flags after a save become the list's own and the session's, then the list repaints from them */
      onSaved: function (saved) {
        var policyData = H.data.pol;
        if (policyData && policyData.r && saved && saved.flags) keepSavedFlags(policyData.r, saved.flags);
        if (typeof SESSION !== 'undefined' && saved && saved.flags) SESSION.policy_flags = saved.flags;
        if (planList) planList.refresh();
      }
    });
    read();
  }
  /* ═════ PLAN & USAGE — GET /entities/entitlements (the plan, every quota as a STATE) + GET /entities/usage (what was billed) ═════ */
  /** FW-41: a usage meter in words ("chit.send" -> "Chits sent"); a meter not listed reads humanised ("ai.draft" -> "Ai draft"), never a dotted key */
  var USE_WORDS = { 'chit.send': 'Chits sent', 'coassist.create': 'CB Assist answers', 'ai.draft': 'Drafts written for you' };
  function useWord(meter) {
    var method = String(meter || '');
    if (USE_WORDS[method]) return USE_WORDS[method];
    var plain = method.replace(/[._]+/g, ' ').trim();
    return plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : '';
  }
  var QUOTA_WORDS = {
    entities: 'Shops and branches',
    actors: 'People',
    chits_per_month: 'Chits a month',
    network_depth: 'Network levels',
    suppliers: 'Suppliers'
  };
  /** WALK-REG R41: usage is BILLED IN US DOLLARS (usage_ledger.cost_usd · total_cost_usd), whatever the shop's own currency — so it says US$,
   *  never a bare $ an Indian or Australian shop would read as its own money. The reader's format; only a lone $ symbol is named. */
  function usDollars(amount) {
    var text = fmtMoney(amount, 'USD', '—');
    return text.indexOf('US') >= 0
      ? text
      : text.replace(/(^|[^A-Za-z])\$/, function (all, lead) {
          return lead + 'US$';
        });
  }
  function plan() {
    frame([
      '<h1 class="sx-h" data-testid="sx-title">' + esc(translate('Plan & usage')) + '</h1>',
      '<div id="sx_plan_head" data-testid="sx-plan-head"></div>',
      '<div class="sx-list" id="sx_quota_list" data-testid="sx-quota-list"></div>',
      '<h2 class="sx-h2">' + esc(translate('Usage')) + '</h2>',
      '<div id="sx_use_head" data-testid="sx-use-head"></div>',
      '<div class="sx-list" id="sx_use_list" data-testid="sx-use-list"></div>'
    ]);
    var quotaList = null,
      ul = null;
    var entitlement = function () {
      var data = H.data.ent;
      return (data && data.r) || null;
    };
    var usage = function () {
      var data = H.data.use;
      return (data && data.r) || null;
    };
    function quotaRows() {
      var e = entitlement();
      if (!e || !e.quotas) return [];
      return Object.keys(e.quotas).map(function (item) {
        var quota = e.quotas[item] || {};
        return { key: item, state: quota.state, limit: quota.limit };
      });
    }
    function allows(quota) {
      return quota.state === 'capped' ? translate('Up to') + ' ' + quota.limit : quota.state === 'unlimited' ? translate('No limit') : translate('Not decided yet');
    }
    function paintHead() {
      var e = entitlement(),
        data = H.data.ent || {};
      $('sx_plan_head').innerHTML =
        data.state === 'error'
          ? '<div class="err" data-testid="sx-plan-err">' + esc(listErr('ent').title) + '</div>'
          : !e
            ? '<div class="loadwrap"><span class="spin"></span> ' + esc(translate('Reading your plan…')) + '</div>'
            : '<div class="sx-card"><div class="sx-big" data-testid="sx-plan-name">' +
              esc(e.name || e.plan) +
              '</div>' +
              '<p class="sub" data-testid="sx-plan-enforced">' +
              esc(e.enforced ? translate('Your plan sets limits') : translate('Nothing is limited yet')) +
              '</p></div>';
    }
    function paintUse() {
      var agent = usage(),
        data = H.data.use || {};
      $('sx_use_head').innerHTML =
        data.state === 'error'
          ? '<div class="err" data-testid="sx-use-err">' + esc(listErr('use').title) + '</div>'
          : !agent
            ? '<div class="loadwrap"><span class="spin"></span> ' + esc(translate('Reading your usage…')) + '</div>'
            : agent.not_enabled
              ? '<p class="sub" data-testid="sx-use-off">' + esc(translate('Usage not recorded yet')) + '</p>'
              : '<div class="sx-card"><div class="sx-big" data-testid="sx-use-total">' +
                esc(usDollars(agent.total_cost_usd)) +
                '</div>' +
                '<p class="sub" data-testid="sx-use-billed">' +
                esc(((agent.counts && agent.counts.billed) || 0) + ' ' + translate('events billed in') + ' ' + (agent.window_days || 0) + ' ' + translate('days')) +
                '</p></div>';
    }
    function readEnt() {
      return load('ent', 'entitlements', null, function () {
        paintHead();
        if (quotaList) quotaList.refresh();
      });
    }
    function readUse() {
      return load('use', 'entityUsage', null, function () {
        paintUse();
        if (ul) ul.refresh();
      });
    }
    quotaList = list($('sx_quota_list'), {
      key: 'set-quotas',
      rows: quotaRows,
      id: function (quota) {
        return quota.key;
      },
      rowTid: function (quota) {
        return 'sx-quota-' + quota.key;
      },
      state: function () {
        return listState('ent');
      },
      error: function () {
        return listErr('ent');
      },
      onRetry: function () {
        readEnt();
      },
      empty: { title: translate('Your plan names no limits') },
      columns: [
        {
          key: 'what',
          label: translate('What'),
          prio: 1,
          w: 220,
          cell: function (quota) {
            return translate(QUOTA_WORDS[quota.key] || quota.key);
          }
        },
        {
          key: 'allows',
          label: translate('Your plan allows'),
          prio: 2,
          w: 200,
          html: true,
          value: allows,
          cell: function (quota) {
            return (
              '<span class="tag' +
              (quota.state === 'unset' ? ' amber' : ' green') +
              '" data-testid="sx-quota-state-' +
              esc(quota.key) +
              '">' +
              esc(allows(quota)) +
              '</span>'
            );
          }
        }
      ]
    });
    ul = list($('sx_use_list'), {
      key: 'set-usage',
      rows: function () {
        var agent = usage();
        return (agent && agent.by_meter) || [];
      },
      id: function (meter) {
        return meter.meter;
      },
      rowTid: function (meter) {
        return 'sx-use-' + meter.meter;
      },
      state: function () {
        return listState('use');
      },
      error: function () {
        return listErr('use');
      },
      onRetry: function () {
        readUse();
      },
      empty: { title: translate('Nothing billed yet') },
      columns: [
        {
          key: 'meter',
          label: translate('Kind'),
          prio: 1,
          w: 220,
          cell: function (meter) {
            return translate(useWord(meter.meter));
          }
        },
        {
          key: 'events',
          label: translate('Events'),
          prio: 2,
          w: 110,
          num: true,
          cell: function (meter) {
            return String(meter.events || 0);
          },
          value: function (meter) {
            return Number(meter.events) || 0;
          }
        },
        {
          key: 'cost',
          label: translate('Cost'),
          prio: 3,
          w: 130,
          num: true,
          cell: function (usageRow) {
            return usDollars(usageRow.cost);
          },
          value: function (usageRow) {
            return Number(usageRow.cost) || 0;
          }
        }
      ]
    });
    paintHead();
    paintUse();
    readEnt();
    readUse();
  }

  /* ═════ ACCOUNT (T3-P4-ACCOUNT) — Sessions (GET /signin/sessions · the owner's devices) · API keys (a door to the one list) · Vault (cap-shop.js's card, every section) ═════ */
  var SURFACE_WORDS = {
    till: 'Counter',
    index: 'Home',
    app: 'Workshop',
    web: 'Web',
    settings: 'Settings',
    finance: 'Finance',
    accounts: 'Accounts',
    crm: 'CRM',
    tasks: 'Tasks & Orders',
    shop: 'Online shop',
    kyb: 'Know your business',
    employees: 'Employees',
    network: 'Network'
  };
  var CURRENT_WHY = 'The device you are on — use Sign out in the menu.';
  /* SET-34 (Athi, 6 Nov 2026): the vault and the keys are shown on Account (they were hidden since WALK-REG R21/R43 and R52, 16 Oct); the vault rows have Copy buttons */
  /* WALK-REG 2026-10-16 R43: a web page does not name its device yet (only the counter does), so its sign-in is never in the list — say so, not a bare "0 devices" beside "signed in here" */
  function deviceListLegacyNote() {
    var sessions = H.data.ses;
    return sessions && sessions.r && sessions.r.legacy
      ? ' · <span class="tag amber" data-testid="sx-dev-legacy">' + esc(translate('This browser is not counted — only counters name their device')) + '</span>'
      : '';
  }
  /** the Account page's frame: where you are signed in · Sign in with Google · every device · keys · the vault */
  function accountFrame() {
    return [
      '<h1 class="sx-h" data-testid="sx-title">' + esc(translate('Account')) + '</h1>',
      '<h2 class="sx-h2">' +
        esc(translate('Where you are signed in')) +
        ' <span class="sx-why" title="' +
        esc(translate('Sign one out if a device is lost or shared.')) +
        '" style="cursor:help;opacity:.7">ⓘ</span></h2>',
      '<div id="sx_ses_bar"></div>',
      lineOut('sx_ses_out'),
      '<div class="sx-list" id="sx_ses_list" data-testid="sx-ses-list"></div>',
      '<h2 class="sx-h2">' + esc(translate('Sign in with Google')) + '</h2>',
      '<div id="sx_prov_bar"></div>',
      lineOut('sx_prov_out'),
      '<h2 class="sx-h2">' + esc(translate('Every device of the shop')) + '</h2>',
      '<div id="sx_dev_bar"></div>',
      lineOut('sx_dev_out'),
      '<div class="sx-list" id="sx_dev_list" data-testid="sx-dev-list"></div>',
      keysHead(),
      '<div id="sx_key_bar"></div>',
      lineOut('sx_key_out'),
      '<div class="sx-list" id="sx_key_list" data-testid="sx-key-list"></div>',
      '<div data-testid="sx-vault-wrap"><h2 class="sx-h2">' + esc(translate('Vault')) + '</h2>',
      '<p class="sub"><a class="sx-link" href="/authority-forms.html" data-testid="sx-vault-forms">' + esc(translate('Forms for an authority')) + ' ›</a></p>',
      '<div id="vaulthost" data-testid="sx-vault"></div></div>'
    ];
  }
  function account() {
    frame(accountFrame());
    var sessionList = null,
      deviceList = null;
    var sesRows = sessionRows;
    var devMay = function () {
      var data = H.data.ses;
      return (data && data.r && data.r.may && data.r.may.devices) || null;
    };
    var devRows = function () {
      var data = H.data.dev;
      return (data && data.r && data.r.devices) || [];
    };
    function surface(schema) {
      return translate(SURFACE_WORDS[schema] || schema || 'Web');
    }
    function deviceOf(schema) {
      var data = schema.device || {};
      return data.label || (data.kind === 'till' ? translate('Counter phone or PC') : translate('A browser'));
    }
    function sinceOf(schema) {
      return schema.iat ? when(new Date(Number(schema.iat) * 1000).toISOString()) : '';
    }
    function untilOf(schema) {
      return schema.exp ? dayText(new Date(Number(schema.exp) * 1000).toISOString()) : '';
    }
    // paint the sessions toolbar (sign out others)
    function paintSesBar() {
      var data = H.data.ses || {},
        rows = sesRows();
      $('sx_ses_bar').innerHTML = toolBar(
        '<span class="sx-count" data-testid="sx-ses-count"><b>' +
          rows.length +
          '</b> ' +
          esc(translate(rows.length === 1 ? 'sign-in' : 'sign-ins')) +
          (data.r && data.r.legacy
            ? ' · <span class="tag amber" data-testid="sx-ses-legacy" title="' +
              esc(translate('Shown from this device.')) +
              '">' +
              esc(translate('This browser signs in without a device name — shown from this device only')) +
              '</span>'
            : '') +
          '</span>'
      );
    }
    // load this person's signed-in sessions and paint them
    function readSes() {
      return load(
        'ses',
        function () {
          return api('sessionsList');
        },
        null,
        function () {
          paintSesBar();
          if (sessionList) sessionList.refresh();
          paintDevBar();
          if (deviceList) deviceList.refresh();
        }
      );
    }
    sessionList = list($('sx_ses_list'), {
      key: 'set-sessions',
      rows: sesRows,
      id: function (schema) {
        return schema.jti;
      },
      rowTid: function (schema) {
        return 'sx-ses-' + schema.jti;
      },
      state: function () {
        return listState('ses');
      },
      error: function () {
        return listErr('ses');
      },
      onRetry: function () {
        readSes();
      },
      empty: { title: translate('No listed sign-in'), sub: translate('Sign in again and this device is listed here.') },
      defaultCols: 'top3', columns: [
        {
          key: 'device',
          label: translate('Device'),
          prio: 1,
          w: 220,
          html: true,
          value: deviceOf,
          cell: function (schema) {
            return (
              '<b>' +
              esc(deviceOf(schema)) +
              '</b>' +
              (schema.current ? ' <span class="tag green" data-testid="sx-ses-current-' + esc(schema.jti) + '">' + esc(translate('This one')) + '</span>' : '')
            );
          }
        },
        {
          key: 'where',
          label: translate('Where'),
          prio: 2,
          w: 150,
          cell: function (schema) {
            return surface(schema.surface);
          }
        },
        {
          key: 'since',
          label: translate('Signed in'),
          prio: 3,
          w: 170,
          sort: 'since',
          cell: sinceOf,
          value: function (schema) {
            return Number(schema.iat) || 0;
          }
        },
        { key: 'until', label: translate('Ends'), prio: 4, w: 130, cell: untilOf }
      ],
      sorts: [
        {
          key: 'since',
          label: translate('Signed in'),
          cmp: function (first, second) {
            return (Number(second.iat) || 0) - (Number(first.iat) || 0);
          }
        }
      ],
      search: function (schema) {
        return [deviceOf(schema), surface(schema.surface), schema.device_id].join(' ');
      },
      filters: [
        {
          key: 'kind',
          label: translate('Kind'),
          all: translate('All'),
          options: [
            { v: 'till', label: translate('Counter') },
            { v: 'web', label: translate('Browser') }
          ],
          match: function (schema, value) {
            var k = (schema.device && schema.device.kind) || 'web';
            return value === 'till' ? k === 'till' : k !== 'till';
          }
        }
      ],
      next: function (schema) {
        var data = schema.device || {};
        return (
          '<div class="sx-next" data-testid="sx-ses-next-' +
          esc(schema.jti) +
          '"><div class="mono sub">' +
          esc(schema.device_id || '') +
          '</div>' +
          (data.seen ? '<div class="sub">' + esc(translate('Last seen') + ' ' + _keyAgo(data.seen)) + '</div>' : '') +
          '</div>'
        ); /* the current device's reason is the Sign out button's own (why) — not a second time here */
      },
      actions: [
        {
          id: 'signout',
          label: translate('Sign out this device'),
          tid: 'sx-ses-signout',
          why: function (device) {
            return device.current ? translate(CURRENT_WHY) : device.legacy ? translate('Sign in again first.') : '';
          },
          run: function (schema) {
            CBAction.run(
              btnOf('signout', schema.jti),
              function () {
                return api('sessionRevoke', { body: { jti: schema.jti } });
              },
              {
                key: 'sx-ses-signout-' + schema.jti,
                confirm: {
                  title: translate('Sign out') + ' ' + deviceOf(schema) + '?',
                  body: esc(translate('That device is signed out now. Nothing on it is lost.')),
                  yes: translate('Sign out'),
                  danger: true
                },
                failed: translate('Could not sign it out'),
                out: 'sx_ses_out',
                outcome: function () {
                  $('sx_ses_out').textContent = translate('Signed out.');
                  readSes();
                }
              }
            );
          }
        }
      ]
    });
    /* every device of the shop — the owner's list (GET /signin/devices); anyone else sees it greyed with the server's sentence (may.devices), never hidden */
    function paintDevBar() {
      var meter = devMay(),
        rows = devRows(),
        live = rows.filter(function (item) {
          return !item.revoked_at && Number(item.sessions) > 0;
        }).length;
      $('sx_dev_bar').innerHTML = toolBar(
        '<span class="sx-count" data-testid="sx-dev-count">' +
          (meter && meter.ok === false
            ? '<span class="sx-why" data-testid="sx-dev-why">' + esc(meter.why || translate('Not allowed for this sign-in.')) + '</span>'
            : '<b>' +
              rows.length +
              '</b> ' +
              esc(translate(rows.length === 1 ? 'device' : 'devices')) +
              ' · <b>' +
              live +
              '</b> ' +
              esc(translate('signed in now')) +
              deviceListLegacyNote()) +
          '</span>'
      );
    }
    // load this person's registered devices and paint them
    function readDev() {
      var meter = devMay();
      if (meter && meter.ok === false) {
        H.data.dev = { state: 'error', err: { status: 403, message: meter.why } };
        paintDevBar();
        if (deviceList) deviceList.refresh();
        return Promise.resolve();
      }
      return load(
        'dev',
        function () {
          return api('devicesList');
        },
        null,
        function () {
          paintDevBar();
          if (deviceList) deviceList.refresh();
        }
      );
    }
    function devState(data) {
      return data.revoked_at ? translate('Removed') : Number(data.sessions) > 0 ? translate('Signed in') : translate('Nobody signed in');
    }
    deviceList = list($('sx_dev_list'), {
      key: 'set-devices',
      rows: devRows,
      id: function (data) {
        return data.device_id;
      },
      rowTid: function (data) {
        return 'sx-dev-' + data.device_id;
      },
      state: function () {
        return listState('dev');
      },
      error: function () {
        return listErr('dev');
      },
      onRetry: function () {
        readDev();
      },
      empty: { title: translate('No device listed yet') },
      defaultCols: 'top3', columns: [
        {
          key: 'id',
          label: translate('Device'),
          prio: 1,
          w: 220,
          html: true,
          value: function (data) {
            return data.label || data.device_id;
          },
          cell: function (data) {
            return (
              '<b>' +
              esc(data.label || (data.kind === 'till' ? translate('Counter phone or PC') : translate('A browser'))) +
              '</b> <span class="mono sub">' +
              esc(String(data.device_id || '').slice(0, 12)) +
              '</span>'
            );
          }
        },
        {
          key: 'state',
          label: translate('Now'),
          prio: 2,
          w: 170,
          html: true,
          value: devState,
          cell: function (data) {
            var on = !data.revoked_at && Number(data.sessions) > 0;
            return (
              '<span class="tag' +
              (data.revoked_at ? '' : on ? ' green' : ' amber') +
              '" data-testid="sx-dev-state-' +
              esc(data.device_id) +
              '">' +
              esc(devState(data)) +
              (on ? ' · ' + data.sessions : '') +
              '</span>'
            );
          }
        },
        {
          key: 'seen',
          label: translate('Last seen'),
          prio: 3,
          w: 150,
          sort: 'seen',
          cell: function (data) {
            return data.seen ? _keyAgo(data.seen) : translate('Never');
          },
          value: function (data) {
            return data.seen ? new Date(data.seen).getTime() : 0;
          }
        },
        {
          key: 'first',
          label: translate('First seen'),
          prio: 4,
          w: 150,
          cell: function (data) {
            return dayText(data.first_seen);
          }
        }
      ],
      sorts: [
        {
          key: 'seen',
          label: translate('Last seen'),
          cmp: function (first, second) {
            return (second.seen ? new Date(second.seen).getTime() : 0) - (first.seen ? new Date(first.seen).getTime() : 0);
          }
        }
      ],
      search: function (data) {
        return [data.label, data.device_id, data.kind, data.till_prefix].join(' ');
      },
      filters: [
        {
          key: 'st',
          label: translate('State'),
          all: translate('All'),
          options: [
            { v: 'on', label: translate('Signed in') },
            { v: 'off', label: translate('Nobody signed in') },
            { v: 'gone', label: translate('Removed') }
          ],
          match: function (data, value) {
            return value === 'gone' ? !!data.revoked_at : value === 'on' ? !data.revoked_at && Number(data.sessions) > 0 : !data.revoked_at && !(Number(data.sessions) > 0);
          }
        }
      ],
      next: function (data) {
        return (
          '<div class="sx-next" data-testid="sx-dev-next-' +
          esc(data.device_id) +
          '"><div class="mono sub">' +
          esc(data.device_id || '') +
          '</div>' +
          (data.till_prefix ? '<div class="sub">' + esc(translate('Bills as') + ' ' + data.till_prefix) + '</div>' : '') +
          (data.revoked_at ? '<div class="sub">' + esc(translate('Removed') + ' ' + when(data.revoked_at)) + '</div>' : '') +
          '</div>'
        ); /* what Remove does is said once, in its confirm */
      },
      actions: [
        {
          id: 'remove',
          label: translate('Remove this device'),
          tid: 'sx-dev-remove',
          when: function (data) {
            return !data.revoked_at;
          },
          why: function () {
            return grey(devMay());
          },
          run: function (data) {
            CBAction.run(
              btnOf('remove', data.device_id),
              function () {
                return api('sessionRevoke', { body: { device_id: data.device_id } });
              },
              {
                key: 'sx-dev-remove-' + data.device_id,
                confirm: {
                  title: translate('Remove this device?'),
                  body: esc(translate('Everyone on it is signed out now, and it cannot sign in again. Bills it has not sent stay on it.')),
                  yes: translate('Remove'),
                  danger: true
                },
                failed: translate('Could not remove it'),
                out: 'sx_dev_out',
                outcome: function () {
                  $('sx_dev_out').textContent = translate('Device removed.');
                  readDev();
                  readSes();
                }
              }
            );
          }
        }
      ]
    });
    paintSesBar();
    paintDevBar();
    CBSettingsProvider.mount({ H: H, bar: toolBar, btn: btn, load: load });
    readSes().then(readDev);
    /* SET-34 (Athi, 6 Nov 2026): the keys are SHOWN here, in the one list with Make a key, Copy and Revoke — no door to an empty Connectors page */
    keysSection();
    /* the vault: the workshop's own card (cap-shop.js), every section type here — Your shop shows the identity rows only */
    UI._vaultOnly = '';
    loadVault();
  }

  var PAINT = { counters: counters, connectors: connectors, policy: policy, plan: plan, account: account };
  function mount(host, section) {
    H.lists.forEach(function (item) {
      try {
        item.destroy();
      } catch (e) {
        if (typeof cblog === 'function') cblog('error', 'settings list teardown: ' + ((e && e.message) || e));
      }
    });
    H.lists = [];
    H.data = {};
    H.gen = (H.gen || 0) + 1;
    H.box = null;
    H.host = host;
    H.sec = section;
    (PAINT[section] || counters)();
  }
  /* policyRun · policySave · policyControl · policyShown · policyEditButtons · policyRowEdit: the draft-and-Save path the workshop's Business rules card (cap-admin.js) draws with too (R121b) */
  return {
    mount: mount,
    SECTIONS: Object.keys(PAINT),
    policyRun: policyRun,
    policyControl: policyControl,
    policyShown: policyShown,
    policyEditButtons: policyEditButtons,
    policyRowEdit: policyRowEdit
  };
})();
