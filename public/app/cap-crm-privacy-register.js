/* cap-crm-privacy-register.js — CB CRM: the shop's PRIVACY REQUESTS register (#/privacy): the list, Log a request, Answer a request.
 * OWNS      the register (crmPrivacy, a CBList) · its footer and load (crmPrivFoot, crmPrivLoad, crmPrivRefresh) · Log a request (crmPrivReqOpen, crmPrivReqSave) · Answer a request (crmPrivAnswerOpen, crmPrivAnswerSave) · the register's error words (crmPrivWhy); moved out of cap-crm-privacy.js (2026-11-17, size ratchet; behaviour unchanged)
 * CALLED BY crm.html (<script src>, after cap-crm-privacy.js: it reads PRIV_REQUESTS and the CRM_REQ_* words declared there) · cap-crm.js (crmRoute → crmPrivacy on #/privacy) · cap-crm-privacy.js (crmPrivacyClick hands the register's clicks here)
 * FLOW      #/privacy → crmPrivacy draws the CBList → crmPrivLoad reads the register → a row opens Answer (crmPrivAnswerOpen → crmPrivAnswerSave), Log a request opens crmPrivReqOpen → crmPrivReqSave → crmPrivRefresh
 * CARD      11-crm-and-marketing/crm-privacy
 * The server decides: nothing is computed here; the due date, the late flag and the law's words are the server's.
 */
'use strict';
/* ═══ 2 · THE REGISTER — #/privacy: every request to see, correct, erase, withdraw, nominate or complain, on the law's clock ═══ */
/** the page bar: back to Parties, and Log a request (greyed with the server's sentence when view-only) */
function crmPrivBar() {
  crmBar(
    '<a href="#/parties" data-testid="crm-back">‹ ' + esc(tx('Parties')) + '</a>',
    crmEdit()
      ? '<button data-cbsid="CRM010-B03" type="button" class="act sm" data-crm="prvadd" data-testid="crm-prv-add">+ ' + esc(tx('Log a request')) + '</button>'
      : crmViewOnlyBtn('crm-prv-add', '+ ' + tx('Log a request'), crmViewWhy()),
    true
  );
}
/** the Due cell: when answered, the answer's word (amber when it was late); when open, the due day (amber and Late when overdue) */
function crmPrivDueCell(request) {
  if (request.answered_at)
    return (
      '<span class="tag' +
      (request.answered_late ? ' amber' : ' green') +
      '">' +
      esc(tx(CRM_REQ_OUT[request.outcome] || 'Answered')) +
      (request.answered_late ? ' · ' + esc(tx('late')) : '') +
      '</span>'
    );
  return (
    '<span class="tag' +
    (request.late ? ' amber' : '') +
    '" data-testid="crm-prv-due-' +
    request.request_id +
    '">' +
    (request.late ? esc(tx('Late')) + ' · ' : '') +
    esc(bkDate(request.due_at)) +
    '</span>'
  ); /* amber: AA in both themes (rule 13); the word says late */
}
/** the register's columns: Who · Asked for · Due · Received · Law of · Answer */
function crmPrivColumns() {
  return [
    {
      key: 'who',
      label: 'Who',
      prio: 1,
      w: 220,
      cell: function (request) {
        return request.who;
      }
    },
    {
      key: 'kind',
      label: 'Asked for',
      prio: 2,
      w: 160,
      cell: function (request) {
        return tx(CRM_REQ_KIND[request.kind] || request.kind);
      }
    },
    { key: 'due', label: 'Due', prio: 3, w: 170, html: true, cell: crmPrivDueCell }
  ].concat(crmPrivColumnsTail());
}
/** the register's last columns: Received · Law of · Answer */
function crmPrivColumnsTail() {
  return [
    {
      key: 'received',
      label: 'Received',
      prio: 4,
      w: 130,
      cell: function (request) {
        return bkDate(request.received_at);
      }
    },
    {
      key: 'country',
      label: 'Law of',
      prio: 5,
      w: 90,
      cell: function (request) {
        return request.country || '—';
      }
    },
    {
      key: 'answer',
      label: 'Answer',
      prio: 6,
      w: 300,
      cell: function (request) {
        return request.answer || '—';
      }
    }
  ];
}
/** the register's head chips, loading/error state with Try again, and empty message */
function crmPrivListStates() {
  return {
    head: function () {
      var chips = [];
      if (PRIV_REQUESTS.state === 'ready' && PRIV_REQUESTS.late) chips.push({ text: crmPlural(PRIV_REQUESTS.late, 'late', 'late'), tid: 'crm-prv-late' });
      if (PRIV_REQUESTS.state === 'ready' && !PRIV_REQUESTS.open && PRIV_REQUESTS.total) chips.push({ text: tx('All answered'), tid: 'crm-prv-allanswered' });
      return { title: tx('Privacy requests'), chips: chips };
    },
    state: function () {
      return PRIV_REQUESTS.state === 'loading' ? 'loading' : PRIV_REQUESTS.state === 'error' ? 'error' : null;
    },
    error: function () {
      return crmErrWords(PRIV_REQUESTS.err, 'privacy requests');
    },
    onRetry: function () {
      crmPrivLoad();
    },
    empty: crmPrivEmpty
  };
}
/** the register's State filter: all, or open only (the server answers the filter; see crmPrivRemote) */
function crmPrivFilters() {
  return [
    {
      key: 'open',
      label: tx('State'),
      all: tx('All'),
      options: [{ v: '1', label: tx('Open') }],
      match: function () {
        return true;
      }
    }
  ];
}
/** the register's server-side query: total, the filter change (back to page 1) and the pager foot */
function crmPrivRemote() {
  return {
    total: function () {
      return PRIV_REQUESTS.total;
    },
    onQuery: function (query) {
      PRIV_REQUESTS.openOnly = query.filt.open === '1';
      PRIV_REQUESTS.page = 1;
      crmPrivLoad();
    },
    foot: crmPrivFoot
  };
}
/** the row action: Answer (greyed with its reason once answered, or when this login may not answer) */
function crmPrivRowActions() {
  return [
    {
      id: 'answer',
      label: tx('Answer'),
      icon: '✓',
      tid: 'crm-prv-answer',
      why: function (request) {
        return request.answered_at ? tx('Answered once') : PRIV_REQUESTS.mayAnswer ? '' : PRIV_REQUESTS.why || tx('Only the owner answers');
      },
      run: function (request) {
        crmPrivAnswerOpen(request.request_id);
      }
    }
  ];
}
/** the #/privacy screen: mounts the register and loads it (page 1); ?add=1 opens Log a request */
function crmPrivacy(frame, params) {
  PRIV_REQUESTS.params = params || {};
  crmPrivBar();
  var node = document.getElementById('screen');
  node.className = 'screen flush';
  node.innerHTML = '<div id="crm_prv" data-testid="crm-prv-list"></div>';
  if (PRIV_REQUESTS.api && PRIV_REQUESTS.api.destroy) {
    try {
      PRIV_REQUESTS.api.destroy();
    } catch (failure) {
      cbQuiet('privacy register: the old list was not torn down, the new one mounts anyway', failure);
    }
  }
  var host = document.getElementById('crm_prv');
  PRIV_REQUESTS.api = CBList.mount(host, Object.assign(crmPrivListStates(), {
    key: 'crm-privacy',
    t: tx,
    rows: function () {
      return PRIV_REQUESTS.state === 'ready' ? PRIV_REQUESTS.rows : [];
    },
    id: function (request) {
      return request.request_id;
    },
    rowTid: function (request) {
      return 'crm-prv-' + request.request_id;
    },
    columns: crmPrivColumns(),
    defaultCols: ['who', 'kind', 'due'],
    cardMax: 3,
    fill: true,
    filters: crmPrivFilters(),
    remote: crmPrivRemote(),
    actions: crmPrivRowActions()
  }));
  if (!frame) {
    crmPrivLoad();
    if (PRIV_REQUESTS.params.add === '1' && crmEdit()) crmPrivReqOpen(PRIV_REQUESTS.params);
  }
}
/** the page's own pager under the rows (the unit's `foot`): the server's total · page · limit, two buttons */
function crmPrivFoot() {
  if (PRIV_REQUESTS.state !== 'ready' || !PRIV_REQUESTS.total) return '';
  var pages = Math.max(1, Math.ceil(PRIV_REQUESTS.total / PRIV_REQUESTS.limit)); /* sum-ok: a page count of requests, no money */
  if (pages <= 1) return '';
  return (
    '<span data-testid="crm-prv-page">' +
    esc(txf('Page {p} of {n}', { p: PRIV_REQUESTS.page, n: pages })) +
    '</span> ' +
    '<button data-cbsid="CRM010-B04" type="button" class="crm-mini" data-crm="prvpage" data-v="' +
    (PRIV_REQUESTS.page - 1) +
    '"' +
    (PRIV_REQUESTS.page <= 1 ? ' disabled' : '') +
    ' data-testid="crm-prv-prev">‹ ' +
    esc(tx('Previous')) +
    '</button> ' +
    '<button data-cbsid="CRM010-B05" type="button" class="crm-mini" data-crm="prvpage" data-v="' +
    (PRIV_REQUESTS.page + 1) +
    '"' +
    (PRIV_REQUESTS.page >= pages ? ' disabled' : '') +
    ' data-testid="crm-prv-next">' +
    esc(tx('Next')) +
    ' ›</button>'
  );
}
/** the words of an empty register: refused (403, need-to-know) · not yet (503) · none logged */
function crmPrivEmpty() {
  if (PRIV_REQUESTS.state === 'refused') return { title: tx('Your login cannot see privacy requests.'), sub: tx('Ask the owner to open them for you.') };
  if (PRIV_REQUESTS.state === 'notyet') return { title: tx('Privacy requests start after an update.'), sub: tx('Nothing is lost.') };
  return { title: tx('No privacy requests.'), sub: tx('Log one when a person asks to see, correct or erase their data.') };
}
/** keeps the register's answer in PRIV_REQUESTS: the rows, total, open and late counts, whether this seat may answer, and why not */
function crmPrivApply(reply) {
  PRIV_REQUESTS.rows = Array.isArray(reply) ? reply : reply.requests || [];
  PRIV_REQUESTS.total = Number(reply.total) || PRIV_REQUESTS.rows.length;
  PRIV_REQUESTS.open = Number(reply.open) || 0;
  PRIV_REQUESTS.late = Number(reply.late) || 0;
  PRIV_REQUESTS.mayAnswer = !!reply.may_answer;
  PRIV_REQUESTS.why = reply.why || null;
  PRIV_REQUESTS.limit = Number(reply.limit) || PRIV_REQUESTS.limit;
  PRIV_REQUESTS.state = 'ready';
  PRIV_REQUESTS.err = null;
}
/** the state a failed register read shows: 'notyet' (503), 'refused' (403), else 'error' */
function crmPrivFailState(failure) {
  return failure && failure.status === 503 ? 'notyet' : failure && failure.status === 403 ? 'refused' : 'error'; /* DRIFT 6: a refusal is drawn as a refusal (CRM-40, need-to-know), never a connection fault with a retry that cannot succeed */
}
/** reads the register's page (and the open-only filter) from the server into PRIV_REQUESTS and repaints; a 503 is 'not yet', a 403 is a refusal (need-to-know) */
async function crmPrivLoad() {
  PRIV_REQUESTS.state = 'loading';
  crmPrivRefresh();
  try {
    var query = { page: PRIV_REQUESTS.page, limit: PRIV_REQUESTS.limit };
    if (PRIV_REQUESTS.openOnly) query.open = '1';
    var reply = await api('crmPrivReqs', { query: query });
    /* core.js api() collapses { requests[], … } to the array and carries total · page · limit · open · late · may_answer · why on it (SIBS) */
    crmPrivApply(reply);
  } catch (failure) {
    PRIV_REQUESTS.state = crmPrivFailState(failure);
    PRIV_REQUESTS.err = failure;
  }
  crmPrivRefresh();
}
/** repaints the register when it is on the page, and the nav's late count */
function crmPrivRefresh() {
  var listApi = PRIV_REQUESTS.api;
  if (listApi && document.getElementById('crm_prv')) listApi.refresh();
  if (CRM.route && CRM.route.view === 'privacy') crmNav('privacy');
} /* the nav's late count follows the load */

/** the Log a request form: who, what they asked for (the `kinds` options), received-on date, the hidden party */
function crmPrivReqBodyHtml(preset, kinds) {
  return (
    '<label>' +
    esc(tx('Who asked?')) +
    '<input data-cbsid="CRM010-I01" class="inp" id="crm_prv_who" data-testid="crm-prv-who" value="' +
    esc(preset.who || '') +
    '" placeholder="' +
    esc(tx('Name, phone or e-mail')) +
    '"></label>' +
    '<label>' +
    esc(tx('Asked for')) +
    '<select data-cbsid="CRM010-S01" class="inp" id="crm_prv_kind" data-testid="crm-prv-kind">' +
    kinds +
    '</select></label>' +
    '<label>' +
    esc(tx('Received on')) +
    '<input data-cbsid="CRM010-I02" class="inp" id="crm_prv_when" data-testid="crm-prv-when" type="date" value="' +
    esc(crmLocalISO(new Date())) +
    '" style="width:auto"></label>' +
    '<input type="hidden" id="crm_prv_party" value="' +
    esc(preset.party || '') +
    '">' +
    '<div class="hint">' +
    esc(tx('The answer date follows the shop’s country’s law.')) +
    '</div>' +
    '<div id="crm_prv_msg" class="hint" role="status" data-testid="crm-prv-msg"></div>'
  );
}
/* ── Log a request (who · what · when · which law) — the owner or staff; the date the law sets is the SERVER's ── */
/** opens the Log a request sheet, optionally filled from a link (who, party) */
function crmPrivReqOpen(preset) {
  preset = preset || {};
  var kinds = Object.keys(CRM_REQ_KIND)
    .map(function (item) {
      return '<option value="' + item + '">' + esc(tx(CRM_REQ_KIND[item])) + '</option>';
    })
    .join('');
  ui.dialog({
    mount: 'CRM010-U201',
    pop: 'POP103',
    title: 'Log a privacy request',
    testid: 'crm-prv-sheet',
    body: crmPrivReqBodyHtml(preset, kinds),
    footerHtml:
      ui.footerAction({ name: 'cancel', options: { mount: 'CRM010-U201' } }) +
      '<button data-cbsid="CRM010-B06" type="button" class="pri" data-crm="prvsave" data-testid="crm-prv-save">' +
      esc(tx('Log')) +
      '</button>'
  });
  document.getElementById('crm_prv_who').focus();
}
/** saves the logged request (who and kind; the due date is the server's) and reloads page 1 */
async function crmPrivReqSave() {
  if (PRIV_REQUESTS.busy) return;
  var node = function (id) {
      return String((document.getElementById(id) || {}).value || '').trim();
    },
    msg = document.getElementById('crm_prv_msg');
  if (!node('crm_prv_who')) {
    msg.textContent = tx('Who asked? A name, phone or e-mail.');
    return;
  }
  PRIV_REQUESTS.busy = true;
  try {
    var body = { who: node('crm_prv_who'), kind: node('crm_prv_kind'), received_at: new Date(node('crm_prv_when') + 'T09:00:00').toISOString() };
    if (node('crm_prv_party')) body.party_id = node('crm_prv_party');
    await api('crmPrivReqAdd', { body: body });
    closeModal();
    toast(tx('Logged'));
    PRIV_REQUESTS.page = 1;
    crmPrivLoad();
  } catch (failure) {
    msg.textContent = crmPrivWhy(failure);
  } finally {
    PRIV_REQUESTS.busy = false;
  }
}
/** the Answer form: what was asked and when it is due, the erase note, the outcome picker and the text of what was done */
function crmPrivAnswerBodyHtml(request) {
  return (
    '<div class="kv"><b>' +
    esc(tx('Asked for')) +
    '</b><span>' +
    esc(tx(CRM_REQ_KIND[request.kind] || request.kind)) +
    ' · ' +
    esc(tx('due')) +
    ' ' +
    esc(bkDate(request.due_at)) +
    '</span></div>' +
    (request.kind === 'erase'
      ? '<div class="hint" data-testid="crm-prv-erase-note">' +
        esc(tx('Erasure runs through the platform’s lifecycle path. Record the outcome here.')) +
        '</div>'
      : '') +
    '<label>' +
    esc(tx('Outcome')) +
    '<select data-cbsid="CRM010-S02" class="inp" id="crm_prv_out" data-testid="crm-prv-out">' +
    Object.keys(CRM_REQ_OUT)
      .map(function (item) {
        return '<option value="' + item + '">' + esc(tx(CRM_REQ_OUT[item])) + '</option>';
      })
      .join('') +
    '</select></label>' +
    '<label>' +
    esc(tx('What was done, or why not')) +
    '<textarea data-cbsid="CRM010-T01" class="inp" id="crm_prv_ans" data-testid="crm-prv-ans" rows="3"></textarea></label>' +
    '<div id="crm_prv_amsg" class="hint" role="status" data-testid="crm-prv-amsg"></div>'
  );
}
/* ── Answer: once, by the owner; what was done or why not ── */
/** opens the Answer sheet for request `id` (owner only; says why when this login may not) */
function crmPrivAnswerOpen(id) {
  var request = PRIV_REQUESTS.rows.filter(function (candidate) {
    return candidate.request_id === id;
  })[0];
  if (!request) return;
  if (!PRIV_REQUESTS.mayAnswer) {
    toast(PRIV_REQUESTS.why || tx('Only the owner answers'));
    return;
  }
  ui.dialog({
    mount: 'CRM010-U202',
    pop: 'POP102',
    titleText: tx('Answer') + ' · ' + request.who,
    testid: 'crm-prv-answer-sheet',
    body: crmPrivAnswerBodyHtml(request),
    footerHtml:
      ui.footerAction({ name: 'cancel', options: { mount: 'CRM010-U202' } }) +
      '<button data-cbsid="CRM010-B07" type="button" class="pri" data-crm="prvanswersave" data-id="' +
      esc(id) +
      '" data-testid="crm-prv-answer-save">' +
      esc(tx('Answer')) +
      '</button>'
  });
  document.getElementById('crm_prv_ans').focus();
}
/** saves the answer (outcome and what was done) for request `id` and reloads */
async function crmPrivAnswerSave(id) {
  if (PRIV_REQUESTS.busy) return;
  var node = function (fieldId) {
      return String((document.getElementById(fieldId) || {}).value || '').trim();
    },
    msg = document.getElementById('crm_prv_amsg');
  if (!node('crm_prv_ans')) {
    msg.textContent = tx('Write what was done, or why not.');
    return;
  }
  PRIV_REQUESTS.busy = true;
  try {
    await api('crmPrivReqAnswer', { params: { id: id }, body: { outcome: node('crm_prv_out'), answer: node('crm_prv_ans') } });
    closeModal();
    toast(tx('Answered'));
    crmPrivLoad();
  } catch (failure) {
    msg.textContent = crmPrivWhy(failure);
  } finally {
    PRIV_REQUESTS.busy = false;
  }
}
/** the server's refusal in the shop's words (its `why` or `message` when it is a sentence; never a raw error) */
function crmPrivWhy(failure) {
  if (failure && failure.status === 503) return tx('Privacy requests start after an update. Nothing is lost.');
  var m = failure && failure.data && (failure.data.why || failure.data.message); /* core.js api(): e.status + e.data = the answer's own body */
  return m && failure.status < 500 ? String(m) : tx("Couldn't save that. Try again.");
}
