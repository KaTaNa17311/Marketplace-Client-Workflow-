import {extractText} from './extract.js';

const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  tray: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l2 3h4l2-3h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m16 16 4.5 4.5"/>',
  filter: '<path d="M4 7h16M6 12h12m-9 5h6"/><path d="M8 5v4m7 1v4m-3 1v4"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="M19 12H5m7-7-7 7 7 7"/>',
  review: '<path d="M12 20H5V4h10l4 4v4"/><path d="M15 4v4h4M8 9h3m-3 4h2"/><circle cx="16" cy="16" r="3"/><path d="m18 18 3 3"/>',
  draft: '<path d="M11 20H5V4h11l3 3v3M8 9h5m-5 4h3"/><path d="m13 20 1-4 5-5 3 3-5 5z"/>',
  consult: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/><path d="M8 10h8m-8 3h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

let categories = [];
let firms = [];
let services = [];
let session;
let sample = false;
const main = document.querySelector("#main");
const checkout = document.querySelector("#checkout");
const currency = new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",maximumFractionDigits:0});
const state = {query:"", filters:new Set(), firm:null};
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[character]);

function directoryUrl(firm, service) {
  const params = new URLSearchParams();
  if (firm) params.set('firm',firm);
  if (service) params.set('service',service);
  return params.size ? '/?' + params : '/';
}

function firmLogo(firm) {
  return `<span class="firm-logo ${firm.color}" aria-hidden="true">${escapeText(firm.monogram)}</span>`;
}

function closeFilter() {
  const filter = main.querySelector(".filter");
  if (filter) filter.open = false;
}

function renderDirectory({ focus = false, returnToFirm = false } = {}) {
  document.querySelector('#directory-nav').setAttribute('aria-current','page');
  history.replaceState(null,'','/');
  document.title = "AdvoHQ · Directory";
  main.innerHTML = `
    <div class="directory-heading"><h1 id="view-title" tabindex="-1">Directory</h1>${sample ? '<span class="demo-label">Sample profiles</span>' : ''}</div>
    <div class="toolbar">
      <form class="searchbar" role="search">
        <input type="search" id="search" placeholder="Search firms or lawyers" aria-label="Search firms or lawyers">
        <button type="submit" aria-label="Search">${icon("search")}</button>
      </form>
      <details class="filter">
        <summary>${icon("filter")}<span>Filter</span><span class="filter-count" hidden></span></summary>
        <div class="filter-panel" role="group" aria-label="Practice areas">
          ${categories.map(field => `<label><input type="checkbox" value="${field}"><span>${field}</span></label>`).join("")}
        </div>
      </details>
    </div>
    <div class="list-meta">
      <p id="result-count" aria-live="polite"></p>
      <div class="active-filters" aria-label="Selected filters"></div>
    </div>
    <ul class="firm-list" aria-label="Firms and lawyers"></ul>`;
  main.querySelector("#search").value = state.query;
  main.querySelectorAll(".filter-panel input").forEach(input => {
    input.checked = state.filters.has(input.value);
  });
  renderResults();
  const previous = returnToFirm && state.firm && main.querySelector(`[data-firm="${state.firm.id}"]`);
  if (previous) previous.focus();
  else if (focus || returnToFirm) main.querySelector("h1").focus();
}

function renderResults() {
  const terms = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = firms.filter(firm => {
    const name = firm.name.toLowerCase();
    const matchesSearch = terms.every(term => name.includes(term));
    const matchesField = !state.filters.size || firm.fields.some(field => state.filters.has(field));
    return matchesSearch && matchesField;
  });
  const filterCount = main.querySelector(".filter-count");
  filterCount.hidden = !state.filters.size;
  filterCount.textContent = state.filters.size;
  main.querySelector("#result-count").textContent = `${matches.length} ${matches.length === 1 ? "result" : "results"}`;
  main.querySelector(".active-filters").innerHTML = categories.filter(field => state.filters.has(field))
    .map(field => `<button class="chip" data-field="${field}" aria-label="Remove ${field} filter">${field} ×</button>`).join("");
  main.querySelector(".firm-list").innerHTML = matches.map(firm => `
    <li class="firm-entry">
      <button class="firm-card" data-firm="${firm.id}" aria-describedby="preview-${firm.id}">
        ${firmLogo(firm)}<span class="firm-name">${escapeText(firm.name)}</span><span class="arrow">${icon("next")}</span>
      </button>
      <div class="firm-preview" id="preview-${firm.id}">
        <p>${escapeText(firm.brief)}</p>
        <div class="tags">${firm.fields.map(field => `<span class="tag">${field}</span>`).join("")}</div>
      </div>
    </li>`).join("") || '<li class="empty">No matches found.</li>';
}

function serviceDetails(firm, id) {
  return firm[id];
}

function renderServices(firm) {
  document.querySelector('#directory-nav').removeAttribute('aria-current');
  history.replaceState(null,'',directoryUrl(firm.id));
  state.firm = firm;
  document.title = `AdvoHQ · ${firm.name}`;
  main.innerHTML = `
    <button class="back-button" data-action="back">${icon("back")}Directory</button>
    <div class="firm-header">${firmLogo(firm)}<h1 tabindex="-1">${escapeText(firm.name)}</h1></div>
    <p class="profile">${escapeText(firm.brief)}</p>
    <ul class="service-list" aria-label="Services">
      ${services.map(service => {
        const [amount, time] = serviceDetails(firm, service.id);
        const price = `${currency.format(amount)}${service.id === "consult" ? " contact fee" : ""}`;
        return `<li>
          <button class="service-card" data-service="${service.id}" aria-label="${service.title}, ${price}, ${escapeText(time)}">
            <span class="service-icon">${icon(service.id)}</span><span class="service-name">${service.name}</span>
            <span class="service-meta"><span class="price">${price}</span><span class="timing">${escapeText(time)}</span></span>
            <span class="arrow">${icon("next")}</span>
          </button>
        </li>`;
      }).join("")}
    </ul>`;
  main.querySelector("h1").focus();
}

function showCheckout(firm, service) {
  if (!session) {
    const next = new URLSearchParams({next:'directory',firm:firm.id,service:service.id});
    location.assign('/workspace?' + next);
    return;
  }
  if (session.role !== 'client') {
    main.querySelector('.directory-error')?.remove();
    const message = document.createElement('p');
    message.className = 'error directory-error';
    message.setAttribute('role','alert');
    message.textContent = 'Sign in with a client account to submit a request.';
    main.append(message);
    return;
  }
  const [amount,time] = serviceDetails(firm,service.id);
  const consultation = service.id === 'consult';
  const review = service.id === 'review';
  checkout.innerHTML = `
    <div class="modal-header">
      <h2 id="checkout-title">${service.title}</h2>
      <button type="button" class="icon-button" data-action="close" aria-label="Close request">${icon("close")}</button>
    </div>
    <div class="checkout-meta"><span>${escapeText(firm.name)} · ${escapeText(time)}</span><span class="price">${currency.format(amount)}</span></div>
    <form id="intake-form">
      <label class="field">Title<input name="title" maxlength="120" required></label>
      ${consultation ? '' : `
        <label class="field">${review ? 'Document' : 'Reference document (optional)'}
          <input name="file" type="file" accept=".pdf,.docx,.txt,.md">
          <small class="upload-status" role="status">PDF, DOCX, TXT or Markdown · up to 15 MB</small>
        </label>
        <label class="field">Document text<textarea name="source" maxlength="180000" placeholder="Review extracted text or paste it here."${review ? ' required' : ''}></textarea></label>`}
      <label class="field">${consultation ? 'Consultation question' : review ? 'Review instructions (optional)' : 'Drafting instructions'}
        <textarea name="question" maxlength="12000"${review ? '' : ' required'}></textarea>
      </label>
      <p class="notice">Remove names and contact details from the text shared with the firm. ${sample ? 'Sample price. ' : 'Listed price. '}No payment is taken here.</p>
      <p class="error" id="checkout-error" role="alert"></p>
      <button class="primary" type="submit">${icon("tray")}Submit request</button>
    </form>`;
  checkout.showModal();
  const form = checkout.querySelector('form');
  const button = form.querySelector('.primary');
  const error = form.querySelector('#checkout-error');
  const close = checkout.querySelector('[data-action="close"]');
  const file = form.elements.file;
  file?.addEventListener('change', async () => {
    const selected = file.files[0];
    const status = form.querySelector('.upload-status');
    if (!selected) { button.disabled = false; return; }
    status.textContent = 'Reading file…';
    button.disabled = true;
    try {
      const text = await extractText(selected);
      if (file.files[0] !== selected) return;
      form.elements.source.value = text;
      status.textContent = 'Text extracted. Check it before submitting.';
    } catch (issue) {
      if (file.files[0] !== selected) return;
      status.textContent = issue.message + ' You can paste the text below.';
      if (!/\.(pdf|docx|txt|md)$/i.test(selected.name) || !selected.size || selected.size > 15 * 1024 * 1024) file.value = '';
    } finally {
      if (file.files[0] === selected || !file.files.length) button.disabled = false;
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    error.textContent = '';
    const payload = new FormData(form);
    payload.set('firmId',firm.id);
    payload.set('service',service.id);
    if (!payload.get('file')?.size) payload.delete('file');
    button.disabled = close.disabled = true;
    checkout.dataset.processing = 'true';
    try {
      const response = await fetch('/api/requests',{method:'POST',headers:{'x-portal-action':'1','x-demo-role':'client'},body:payload});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The request could not be submitted.');
      if (session.demo) {
        sessionStorage.setItem('advohq-demo-role','client');
        sessionStorage.setItem('advohq-demo-firm',firm.id);
      }
      location.assign('/workspace?request=' + encodeURIComponent(result.id));
    } catch (issue) {
      error.textContent = issue.message;
      button.disabled = close.disabled = false;
    } finally { delete checkout.dataset.processing; }
  });
}

document.querySelectorAll("[data-icon]").forEach(element => {
  element.innerHTML = icon(element.dataset.icon);
});

document.addEventListener("input", event => {
  if (event.target.id !== "search") return;
  state.query = event.target.value;
  renderResults();
});

document.addEventListener("submit", event => {
  if (!event.target.matches(".searchbar")) return;
  event.preventDefault();
  renderResults();
  closeFilter();
});

document.addEventListener("change", event => {
  const input = event.target;
  if (!input.matches(".filter-panel input")) return;
  if (input.checked) state.filters.add(input.value);
  else state.filters.delete(input.value);
  renderResults();
});

checkout.addEventListener("cancel", event => {
  if (checkout.dataset.processing) event.preventDefault();
});

document.addEventListener("keydown", event => {
  const filter = main.querySelector(".filter[open]");
  if (event.key === "Escape" && filter) {
    event.preventDefault();
    closeFilter();
    filter.querySelector("summary").focus();
  }
});

document.addEventListener("click", async event => {
  if (!event.target.closest(".filter")) closeFilter();
  const button = event.target.closest("button");
  if (!button) return;
  const { action, field, firm, service } = button.dataset;
  if (action === "directory") renderDirectory({ focus: true });
  if (action === "back") renderDirectory({ returnToFirm: true });
  if (action === "close") checkout.close();
  if (field) {
    state.filters.delete(field);
    main.querySelectorAll(".filter-panel input").forEach(input => {
      input.checked = state.filters.has(input.value);
    });
    renderResults();
    main.querySelector(".filter summary").focus();
  }
  if (firm) renderServices(firms.find(entry => entry.id === firm));
  if (service) showCheckout(state.firm, services.find(entry => entry.id === service));
});

document.querySelectorAll('[data-role]').forEach(link => link.addEventListener('click', () => {
  if (session?.demo) sessionStorage.setItem('advohq-demo-role',link.dataset.role);
}));

try {
  const [catalogResponse,sessionResponse] = await Promise.all([fetch('/api/catalog'),fetch('/api/session',{headers:{'x-demo-role':'client'}})]);
  if (!catalogResponse.ok) throw new Error('Directory unavailable.');
  ({categories,firms,services,sample} = await catalogResponse.json());
  session = sessionResponse.ok ? await sessionResponse.json() : null;
  const reviewer = document.querySelector('[data-role="reviewer"]');
  const client = document.querySelector('[data-role="client"]');
  reviewer.hidden = Boolean(session && !session.demo && session.role === 'client');
  client.hidden = session?.role === 'reviewer' && !session.demo;
  document.querySelector('#workspace-label').textContent = session ? (session.demo ? 'Reviewer' : 'Inbox') : 'Sign in';
  const params = new URLSearchParams(location.search);
  const selected = firms.find(firm => firm.id === params.get('firm'));
  const service = services.find(item => item.id === params.get('service'));
  if (selected) {
    renderServices(selected);
    if (service && session) showCheckout(selected,service);
  } else renderDirectory();
} catch {
  main.innerHTML = '<h1>Directory</h1><p class="empty">Directory unavailable. Reload to try again.</p>';
}
