const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const notice = document.querySelector('#notice');
const $ = selector => document.querySelector(selector);
const paths = {
  brand:'<path d="M4 18 12 4l8 14h-4l-4-7-4 7H4Z" fill="currentColor" stroke="none"/><path d="M10 18h4" stroke="currentColor"/>',
  inbox:'<path d="M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4Z"/><path d="M2 14h6l2 3h4l2-3h6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sent:'<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>',
  file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6"/>',
  query:'<path d="M4 4h16v12H9l-5 4z"/><path d="M10 8a2 2 0 1 1 3 2c-.6.3-1 .7-1 1.5m0 2.5h.01"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  spark:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  switch:'<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  back:'<path d="m14 6-6 6 6 6"/>'
};
const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>';
const esc = (text) => String(text ?? '').replace(/[&<>"']/g,character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const state = {session:null, catalog:{firms:[]}, requests:[], id:null, item:null, draft:'', instruction:'', filter:'all', kind:'all', search:'', tab:'submission', mobile:false, dirty:false, busy:false, loading:false};
const label = {new:'New',review:'In review',sent:'Sent'};
const serviceLabel = {review:'Review',draft:'Draft',consult:'Consult'};
const firmName = id => state.catalog.firms.find(firm => firm.id === id)?.name || 'Firm';
const pageQuery = new URLSearchParams(location.search);
let demoFirm = sessionStorage.getItem('advohq-demo-firm') || '';
const dateFormat = new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short'});
const fullDate = new Intl.DateTimeFormat(undefined,{day:'numeric',month:'long',year:'numeric'});
let role = sessionStorage.getItem('advohq-demo-role') || 'reviewer';
let timer;
let refreshing = false;
const reviewer = () => state.session?.role === 'reviewer';
const requestPath = (id, action) => '/api/requests/' + id + (action ? '/' + action : '');
const brand = () => '<div class="wordmark"><span class="mark">' + icon('brand') + '</span><span class="brand-text">AdvoHQ</span></div>';

async function api(path, options = {}) {
  const {method = 'GET', body, signal} = options;
  const headers = {'x-demo-role':role,'x-demo-firm':demoFirm};
  if (method !== 'GET') headers['x-portal-action'] = '1';
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const result = await fetch(path,{method,headers,body:body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,signal,cache:'no-store'});
  const response = await result.json();
  if (!result.ok) {
    const error = new Error(response.error || 'Something went wrong.');
    error.status = result.status;
    throw error;
  }
  return response;
}
function flash(message) {
  notice.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => { notice.textContent = ''; },4400);
}
function pill(status) {
  return '<span class="status ' + status + '">' + (status === 'sent' && !reviewer() ? 'Received' : label[status]) + '</span>';
}
function openDialog({title, content, actions, form}) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = '<form id="dialog-form"><div class="modal-head"><h2 id="dialog-title">' + title + '</h2><button type="button" class="btn ghost icon" data-action="close" aria-label="Close">' + icon('close') + '</button></div><div class="modal-body">' + content + '</div><div class="modal-foot">' + actions + '</div></form>';
  dialog.showModal();
  if (form) $('#dialog-form').addEventListener('submit',form);
}

function shell() {
  const section = reviewer() ? 'Inbox' : 'Requests';
  const roleLabel = reviewer() ? 'Reviewer' : 'Client';
  const firm = reviewer() ? firmName(state.session.firmId) : '';
  const firmSelect = reviewer() && state.session.demo ? '<label class="demo-firm"><span>Demo firm</span><select id="demo-firm" aria-label="Demo firm">' +
    state.catalog.firms.map(entry => '<option value="' + esc(entry.id) + '"' + (entry.id === state.session.firmId ? ' selected' : '') + '>' + esc(entry.name) + '</option>').join('') +
    '</select></label>' : '';
  app.innerHTML = '<div class="shell"><aside class="rail">' + brand() + '<nav aria-label="Request status" id="navigation"></nav><div class="rail-bottom"><div class="role"><span class="avatar">' + roleLabel[0] + '</span><span>' + roleLabel + '</span></div></div></aside>' +
    '<main class="main"><div class="topbar"><div class="crumb"><a class="btn ghost" href="/">Directory</a>' + icon('chevron') + ' <strong>' + (firm ? esc(firm) : roleLabel) + '</strong></div><div class="workspace-actions">' + firmSelect +
    (state.session.demo ? '<button class="btn ghost" data-action="switch">' + icon('switch') + ' ' + (reviewer() ? 'Client view' : 'Reviewer view') + '</button>' :
      '<button class="btn ghost" data-action="logout">Sign out</button>') + '</div></div><div class="page-head"><h1 id="page-title">' + section + '</h1>' +
    (!reviewer() ? '<a class="btn primary" href="/">' + icon('add') + ' New request</a>' : '') +
    '</div><div class="toolbar"><div id="kinds" class="tabs" aria-label="Request type"></div><label class="search">' + icon('search') + '<input id="search" type="search" maxlength="120" placeholder="Search requests" aria-label="Search requests"></label></div>' +
    '<div class="board"><section class="queue" aria-label="Request list"><div class="queue-head"><h3>Requests</h3><span id="count"></span></div><div class="queue-items" id="queue"></div></section><section id="detail" aria-label="Selected request"></section></div></main></div>';
  app.setAttribute('aria-busy','false');
  $('#search').value = state.search;
  updateQueue();
  renderDetail();
}
function filtered() {
  const term = state.search.trim().toLowerCase();
  return state.requests.filter(row => (state.filter === 'all' || row.status === state.filter) &&
    (state.kind === 'all' || row.service === state.kind) &&
    (!term || row.title.toLowerCase().includes(term)));
}
function updateQueue() {
  if (!$('#queue')) return;
  const nav = [['all',reviewer() ? 'Inbox' : 'Requests','inbox'],['review','In review','clock'],['sent',reviewer() ? 'Sent' : 'Received','sent']];
  $('#navigation').innerHTML = nav.map(([id,title,glyph]) => {
    const count = state.requests.filter(row => id === 'all' || row.status === id).length;
    return '<button class="nav' + (state.filter === id ? ' active' : '') + '" data-filter="' + id + '" aria-label="' + title + '" aria-pressed="' + (state.filter === id) + '" title="' + title + '">' + icon(glyph) + '<span class="nav-text">' + title + '</span><span class="nav-count">' + count + '</span></button>';
  }).join('');
  $('#kinds').innerHTML = [['all','All'],['review','Review'],['draft','Draft'],['consult','Consult']].map(([id,title]) => '<button class="pill-tab" data-kind="' + id + '" aria-label="' + (id === 'all' ? 'All services' : 'Filter by ' + title) + '" aria-pressed="' + (state.kind === id) + '">' + title + '</button>').join('');
  const heading = state.filter === 'all' ? nav[0][1] : nav.find(row => row[0] === state.filter)[1];
  $('#page-title').textContent = heading;
  const list = filtered();
  $('#count').textContent = String(list.length);
  $('#queue').innerHTML = list.map(row => '<button class="request" data-id="' + row.id + '" aria-current="' + (state.id === row.id) + '">' +
    '<span class="request-icon ' + row.kind + '">' + icon(row.kind === 'document' ? 'file' : 'query') + '</span><span><strong title="' + esc(row.title) + '">' + esc(row.title) +
    '</strong><span class="request-line">' + serviceLabel[row.service] + ' · ' + (reviewer() ? dateFormat.format(new Date(row.created_at)) : esc(firmName(row.firm_id))) + '</span>' + pill(row.status) + '</span></button>').join('') ||
    '<div class="empty">' + (state.requests.length ? 'No matching requests.' : 'No requests yet.') + '</div>';
}

function detailTabs(row, edit) {
  const tabs = [['submission','Submission']];
  if (edit) tabs.push(['draft','Draft']);
  if (row.status === 'sent') tabs.push(['response','Response']);
  return '<div class="doc-tabs" aria-label="Request views">' + tabs.map(([id,title]) =>
    '<button class="doc-tab" data-tab="' + id + '" aria-pressed="' + (state.tab === id) + '">' + title + '</button>').join('') + '</div>';
}

function documentPanel(row) {
  if (state.tab === 'draft') {
    return '<div class="editor-wrap"><div class="editor-tools">' +
      (row.source && !state.draft && !state.busy ? '<button class="btn" data-action="copy">' + icon('file') + ' Copy submission</button>' : '') +
      '</div><textarea id="editor" class="editor" aria-label="' + (row.kind === 'query' ? 'Response' : 'Document') + ' draft" maxlength="180000"' + (state.busy ? ' disabled' : '') + ' placeholder="' + (row.kind === 'query' ? 'Write the response…' : 'Write or revise the document…') + '">' + esc(state.draft) + '</textarea></div>';
  }
  if (state.tab === 'response') {
    return '<article class="paper"><div class="paper-body">' + esc(row.response) + '</div></article>';
  }
  return (row.question ? '<section class="note"><h3>' + (row.service === 'consult' ? 'Consultation question' : row.service === 'draft' ? 'Drafting instructions' : 'Review instructions') + '</h3><p>' + esc(row.question) + '</p></section>' : '') +
    (row.source ? '<article class="paper"><div class="paper-body">' + esc(row.source) + '</div></article>' : '');
}

function aiPanel(row) {
  const prompts = row.service === 'draft' ? ['Draft the document', 'Add a clause', 'Flag missing terms'] :
    row.kind === 'document' ? ['Revise the document', 'Add a clause', 'Flag missing terms'] : ['Draft a response', 'Ask for missing details'];
  const turns = row.chat.map(turn => '<div class="turn user">' + esc(turn.instruction) + '</div>' +
    '<div class="turn">' + esc(turn.note) + (turn.proposal ? '<br><button class="btn" data-action="proposal">Review draft</button>' : '') + '</div>').join('');
  const choices = prompts.map(prompt => '<button class="btn" data-prompt="' + prompt + '">' + prompt + '</button>').join('');
  return '<aside class="ai" aria-label="AI drafting"><div class="ai-head">' + icon('spark') + '<h3>AI draft</h3>' +
    (state.session.ai ? '' : '<span>Setup required</span>') + '</div><div class="ai-scroll">' +
    (turns || '<div class="suggestions">' + choices + '</div>') + '</div><form class="composer" id="ai-form">' +
    (!state.session.ai ? '<p class="inline-alert">Add GEMINI_API_KEY to .env and restart.</p>' : '') +
    '<textarea id="instruction" maxlength="8000"' + (state.busy ? ' disabled' : '') + ' aria-label="AI instructions" placeholder="Give AI instructions…" required>' + esc(state.instruction) + '</textarea>' +
    '<div class="composer-foot"><button class="btn primary" type="submit"' + (!state.session.ai || state.busy ? ' disabled' : '') + '>' + icon('spark') + ' ' + (state.busy === 'ai' ? 'Drafting…' : 'Generate') + '</button></div></form></aside>';
}
function renderDetail() {
  const target = $('#detail');
  if (!target) return;
  const row = state.item;
  $('.board').classList.toggle('mobile-detail',state.mobile);
  if (!row) {
    target.innerHTML = '<div class="placeholder">' + (state.loading ? 'Opening request…' : 'Select a request.') + '</div>';
    return;
  }
  const edit = reviewer() && row.status !== 'sent';
  const actions = edit ? '<button class="btn" data-action="save"' + (state.busy || !state.dirty ? ' disabled' : '') + '>Save</button><button class="btn primary" data-action="send"' + (state.busy || !state.draft.trim() ? ' disabled' : '') + '>' + icon('sent') + ' Send</button>'
    : row.status === 'sent' ? '<button class="btn" data-download="response">' + icon('download') + ' Download response</button>' : '';
  const original = !reviewer() && row.file_name ? '<button class="btn" data-download="original" title="' + esc(row.file_name) + '">' + icon('download') + ' Original</button>' : '';
  target.innerHTML = '<div class="detail"><button class="btn ghost mobile-back" data-action="back">' + icon('back') + ' Requests</button><header class="detail-header"><div><h2>' + esc(row.title) +
    '</h2><div class="detail-meta">' + pill(row.status) + '<span>' + serviceLabel[row.service] + ' · ' + (!reviewer() ? esc(firmName(row.firm_id)) + ' · ' : '') + fullDate.format(new Date(row.created_at)) + '</span></div></div><div class="detail-actions">' +
    original + actions + '</div></header><div class="work-area' + (edit ? ' with-ai' : '') + '"><div class="document">' + detailTabs(row,edit) +
    '<div class="doc-scroll">' + documentPanel(row) + '</div></div>' + (edit ? aiPanel(row) : '') + '</div></div>';
  const ai = $('.ai-scroll');
  if (ai && row.chat.length) ai.scrollTop = ai.scrollHeight;
}

async function openItem(id, mobile = false) {
  if (state.busy || (state.dirty && state.id !== id && !window.confirm('Leave this request without saving the draft?'))) return;
  if (id === state.id && state.item) {
    state.mobile = mobile;
    renderDetail();
    return;
  }
  history.replaceState(null,'','/workspace?request=' + encodeURIComponent(id));
  Object.assign(state,{id,item:null,draft:'',instruction:'',dirty:false,loading:true,mobile});
  updateQueue();
  renderDetail();
  try {
    const row = await api(requestPath(id));
    if (state.id !== id) return;
    Object.assign(state,{item:row,draft:row.draft || '',tab:row.status === 'sent' ? 'response' : 'submission',loading:false});
  } catch (error) {
    if (state.id !== id) return;
    state.loading = false;
    flash(error.message);
  }
  renderDetail();
}

async function refresh({first = false} = {}) {
  if (refreshing || !state.session) return;
  refreshing = true;
  const session = state.session;
  try {
    const rows = await api('/api/requests');
    if (state.session !== session) return;
    if (first || JSON.stringify(rows) !== JSON.stringify(state.requests)) {
      const previous = state.requests.find(row => row.id === state.id);
      state.requests = rows;
      updateQueue();
      const current = rows.find(row => row.id === state.id);
      if (first && rows.length && !state.id) {
        const requested = rows.find(row => row.id === pageQuery.get('request'));
        await openItem(requested?.id || rows[0].id,Boolean(requested));
      }
      else if (current && previous && !state.dirty && !state.busy && current.changed_at !== previous.changed_at) {
        const row = await api(requestPath(current.id));
        if (state.session === session && state.id === row.id && !state.dirty && !state.busy && !state.instruction) {
          state.item = row;
          state.draft = row.draft || '';
          if (row.status === 'sent') state.tab = 'response';
          renderDetail();
        }
      }
    }
  } catch (error) {
    if (first) flash(error.message);
  } finally { refreshing = false; }
}

async function update(action, instruction = '') {
  if (!state.item || state.busy) return;
  state.busy = action;
  renderDetail();
  try {
    const row = await api(requestPath(state.id,action),{method:'POST',body:{revision:state.item.revision,draft:state.draft,instruction}});
    state.item = row;
    state.draft = row.draft;
    state.dirty = false;
    if (action === 'ai') state.instruction = '';
    if (action === 'send') state.tab = 'response';
    if (action === 'save') flash('Draft saved.');
    if (action === 'send') flash('Response sent to the client.');
    await refresh();
  } catch (error) {
    if (error.status === 409) {
      openDialog({title:'Request updated',content:'<p>Another session made changes. Keep this draft open to copy your edits, or reload the latest request.</p>',
        actions:'<button type="button" class="btn" data-action="close">Keep draft</button><button type="button" class="btn primary" data-action="reload">Reload request</button>'});
    } else flash(error.message);
  } finally {
    state.busy = false;
    renderDetail();
  }
}

async function fetchDownload(action) {
  try {
    const response = await fetch(requestPath(state.id,action),{headers:{'x-demo-role':role,'x-demo-firm':demoFirm}});
    if (!response.ok) throw new Error('Could not download the file.');
    const content = await response.blob();
    const name = decodeURIComponent(response.headers.get('content-disposition')?.split("''").at(-1) || 'download');
    const url = URL.createObjectURL(content);
    const a = Object.assign(document.createElement('a'),{href:url,download:name});
    a.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  } catch (error) { flash(error.message); }
}

function showLogin() {
  app.setAttribute('aria-busy','false');
  app.innerHTML = '<main class="login"><a href="/" class="btn ghost">Directory</a>' + brand() + '<form id="login-form"><h1>Sign in</h1><label>Username<input class="control" name="username" autocomplete="username" required></label><label>Password<input class="control" type="password" name="password" autocomplete="current-password" required></label><div class="error" role="alert" id="login-error"></div><button class="btn primary">Continue</button></form></main>';
}
async function init() {
  try {
    const [session,catalog] = await Promise.all([api('/api/session'),api('/api/catalog')]);
    Object.assign(state,{session,catalog});
    if (pageQuery.get('next') === 'directory' && session.role === 'client') {
      const next = new URLSearchParams();
      const firm = catalog.firms.find(entry => entry.id === pageQuery.get('firm'));
      const service = catalog.services.find(entry => entry.id === pageQuery.get('service'));
      if (firm) next.set('firm',firm.id);
      if (firm && service) next.set('service',service.id);
      location.replace(next.size ? '/?' + next : '/');
      return;
    }
    shell();
    await refresh({first:true});
  } catch (error) {
    if (error.status === 401) showLogin();
    else {
      app.setAttribute('aria-busy','false');
      app.innerHTML = '<main class="launch">' + esc(error.message) + '</main>';
    }
  }
}

document.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {action,filter,kind,id,tab,prompt,download} = button.dataset;
  if (filter) {
    state.filter = filter;
    state.mobile = false;
    updateQueue();
    renderDetail();
    $('#navigation').querySelector('[data-filter="' + filter + '"]').focus();
  }
  if (kind) {
    state.kind = kind;
    updateQueue();
    $('#kinds').querySelector('[data-kind="' + kind + '"]').focus();
  }
  if (id) await openItem(id,true);
  if (tab) { state.tab = tab; renderDetail(); $('.doc-tab[data-tab="' + tab + '"]').focus(); }
  if (prompt && !state.busy) { state.instruction = prompt; $('#instruction').value = prompt; $('#instruction').focus(); }
  if (download) await fetchDownload(download);
  if (action === 'close') dialog.close();
  if (action === 'back') { state.mobile = false; renderDetail(); }
  if (action === 'save') await update('draft');
  if (action === 'reload') { const latest = state.id; dialog.close(); state.id = null; state.dirty = false; await openItem(latest,state.mobile); }
  if (action === 'copy' || action === 'apply') {
    if (action === 'apply') dialog.close();
    state.draft = action === 'copy' ? state.item.source : state.item.chat.at(-1).proposal;
    state.dirty = true;
    state.tab = 'draft';
    renderDetail();
    $('#editor').focus();
  }
  if (action === 'proposal' && !state.busy) {
    const text = state.item.chat.at(-1)?.proposal;
    if (text) openDialog({title:'Proposed draft',content:'<div class="preview-proposal">' + esc(text) + '</div>',
      actions:'<button type="button" class="btn" data-action="close">Cancel</button><button type="button" class="btn primary" data-action="apply">Use draft</button>'});
  }
  if (action === 'send') {
    openDialog({title:'Send response?',content:'<p>The client will receive this version in Requests.</p>',
      actions:'<button type="button" class="btn" data-action="close">Cancel</button><button type="button" class="btn primary" data-action="confirm-send">' + icon('sent') + ' Send response</button>'});
  }
  if (action === 'confirm-send') { dialog.close(); await update('send'); }
  if (action === 'logout' || action === 'switch') {
    if (state.busy || (state.dirty && !window.confirm('Leave without saving the draft?'))) return;
    if (action === 'switch') {
      role = reviewer() ? 'client' : 'reviewer';
      sessionStorage.setItem('advohq-demo-role',role);
      if (role === 'reviewer' && state.item?.firm_id) sessionStorage.setItem('advohq-demo-firm',state.item.firm_id);
    } else {
      try { await api('/api/logout',{method:'POST'}); }
      catch (error) { flash(error.message); return; }
    }
    state.dirty = false;
    location.reload();
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'search') { state.search = event.target.value; updateQueue(); }
  if (event.target.id === 'instruction') state.instruction = event.target.value;
  if (event.target.id === 'editor') {
    state.draft = event.target.value;
    state.dirty = state.draft !== state.item.draft;
    $('[data-action="save"]').disabled = !state.dirty || Boolean(state.busy);
    $('[data-action="send"]').disabled = !state.draft.trim() || Boolean(state.busy);
  }
});
document.addEventListener('change', event => {
  if (event.target.id !== 'demo-firm') return;
  if (state.busy || (state.dirty && !window.confirm('Leave without saving the draft?'))) {
    event.target.value = state.session.firmId;
    return;
  }
  state.dirty = false;
  sessionStorage.setItem('advohq-demo-firm',event.target.value);
  location.assign('/workspace');
});
document.addEventListener('submit', async event => {
  if (event.target.id === 'ai-form') {
    event.preventDefault();
    if (state.session.ai && state.instruction.trim()) await update('ai',state.instruction);
  }
  if (event.target.id === 'login-form') {
    event.preventDefault();
    try {
      await api('/api/login',{method:'POST',body:Object.fromEntries(new FormData(event.target))});
      await init();
    } catch (error) { $('#login-error').textContent = error.message; }
  }
});
window.addEventListener('beforeunload',event => {
  if (state.dirty) { event.preventDefault(); event.returnValue = true; }
});
setInterval(() => { if (!document.hidden) void refresh(); },7000);
document.addEventListener('visibilitychange',() => { if (!document.hidden) void refresh(); });
await init();
