const API_BASE = (window.TRIPSPLIT_API_BASE_URL || '').replace(/\/$/, '');
const history = [];
const form = document.querySelector('#agent-form');
const input = document.querySelector('#preferences');
const button = document.querySelector('#research-button');
const thread = document.querySelector('#thread');
const loading = document.querySelector('#research-loading');
const errorBox = document.querySelector('#agent-error');
const welcome = document.querySelector('#welcome-card');
const sourceStore = new Map();

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function inlineMarkup(value) {
  return escapeHTML(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
}
function renderMarkdown(value) {
  const blocks = [];
  let list = [];
  let paragraph = [];
  const flushList = () => {
    if (list.length) { blocks.push(`<ul>${list.map((item) => `<li>${inlineMarkup(item)}</li>`).join('')}</ul>`); list = []; }
  };
  const flushParagraph = () => {
    if (paragraph.length) { blocks.push(`<p>${paragraph.map(inlineMarkup).join('<br>')}</p>`); paragraph = []; }
  };
  for (const rawLine of String(value).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) { flushParagraph(); flushList(); continue; }
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (heading) { flushParagraph(); flushList(); const level = Math.min(4, heading[1].length + 1); blocks.push(`<h${level}>${inlineMarkup(heading[2])}</h${level}>`); }
    else if (bullet) { flushParagraph(); list.push(bullet[1]); }
    else paragraph.push(line);
  }
  flushParagraph(); flushList();
  return blocks.join('');
}
function formatTripDates() {
  const depart = document.querySelector('#agent-depart').value;
  const ret = document.querySelector('#agent-return').value;
  if (!depart && !ret) return '';
  return `${depart || 'flexible'} to ${ret || 'flexible'}`;
}
function tripDetails() {
  return {
    origin: document.querySelector('#agent-origin').value,
    destination: document.querySelector('#agent-destination').value,
    dates: formatTripDates(),
    travelers: document.querySelector('#agent-travelers').value,
    budget: document.querySelector('#agent-budget').value ? `₹${document.querySelector('#agent-budget').value} per traveler` : '',
  };
}
function appendUserMessage(message) {
  const article = document.createElement('article');
  article.className = 'chat-message user';
  article.textContent = message;
  thread.append(article);
}
function appendAssistantMessage(answer, model) {
  const article = document.createElement('article');
  article.className = 'chat-message assistant';
  article.innerHTML = `<div class="answer-card">${renderMarkdown(answer)}<div class="answer-model">Research response · ${escapeHTML(model || 'Gemini')} · verify details before booking</div></div>
    <a class="answer-sources-link" href="#research-resources">View cited web pages →</a>`;
  thread.append(article);
}
function updateResearchSources(citations = [], latestAnswerHasSources = true) {
  for (const source of Array.isArray(citations) ? citations : []) {
    try {
      const url = new URL(source.url);
      if (['http:', 'https:'].includes(url.protocol)) {
        sourceStore.set(url.href, { title: source.title || url.hostname, url: url.href, host: url.hostname });
      }
    } catch { /* Ignore malformed citations from the provider. */ }
  }
  const list = document.querySelector('#resource-list');
  const empty = document.querySelector('#resources-empty');
  const count = document.querySelector('#source-count');
  const updated = document.querySelector('#resources-updated');
  const warning = document.querySelector('#sources-warning');
  const sources = [...sourceStore.values()];
  count.textContent = sources.length ? `${sources.length} cited ${sources.length === 1 ? 'page' : 'pages'} in this session` : 'No sources yet';
  empty.classList.toggle('hidden', sources.length > 0);
  list.classList.toggle('hidden', sources.length === 0);
  list.innerHTML = sources.map((source) => `<li><a class="resource-link" href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer"><span class="resource-link-icon">↗</span><span class="resource-link-copy"><strong>${escapeHTML(source.title)}</strong><small>${escapeHTML(source.host)}</small></span></a></li>`).join('');
  updated.classList.toggle('hidden', sources.length === 0);
  updated.textContent = sources.length ? `Collected from answers in this session · refreshed ${new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date())}` : '';
  warning.classList.toggle('hidden', latestAnswerHasSources || sources.length === 0);
}
function setBusy(isBusy) {
  button.disabled = isBusy;
  button.innerHTML = isBusy ? '<span>✦</span> Researching…' : '<span>✦</span> Research my trip <span>→</span>';
  loading.classList.toggle('hidden', !isBusy);
  errorBox.classList.add('hidden');
}
function showError(message) {
  errorBox.innerHTML = `<strong>TripSplit couldn’t finish this research.</strong>${escapeHTML(message)}<br><span>Check that the API server is running and its Gemini key is configured.</span>`;
  errorBox.classList.remove('hidden');
}
async function checkProvider() {
  const status = document.querySelector('#provider-status');
  const dot = document.querySelector('#provider-dot');
  try {
    const response = await fetch(`${API_BASE}/api/health`, { headers: { Accept: 'application/json' } });
    const data = await response.json();
    if (!response.ok) throw new Error('API server not available');
    status.textContent = data.configured ? `Gemini ready · ${data.model}` : 'Gemini key needed';
    dot.classList.toggle('unconfigured', !data.configured);
  } catch {
    status.textContent = 'Connect the TripSplit server';
    dot.classList.add('unconfigured');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const prompt = input.value.trim();
  if (!prompt || button.disabled) return;
  welcome.classList.add('hidden');
  errorBox.classList.add('hidden');
  appendUserMessage(prompt);
  const priorHistory = history.slice(-8);
  input.value = '';
  setBusy(true);
  document.querySelector('#conversation').scrollTop = document.querySelector('#conversation').scrollHeight;
  try {
    const response = await fetch(`${API_BASE}/api/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ prompt, history: priorHistory, trip: tripDetails() }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `The research service returned ${response.status}.`);
    appendAssistantMessage(data.answer, data.model);
    updateResearchSources(data.citations, Array.isArray(data.citations) && data.citations.length > 0);
    history.push({ role: 'user', content: prompt });
    history.push({ role: 'assistant', content: data.answer });
  } catch (error) {
    showError(error.message || 'A network error occurred. Try again in a moment.');
    input.value = prompt;
  } finally {
    setBusy(false);
    document.querySelector('#conversation').scrollTop = document.querySelector('#conversation').scrollHeight;
    checkProvider();
  }
});

document.querySelectorAll('[data-prompt]').forEach((chip) => {
  chip.addEventListener('click', () => {
    input.value = chip.dataset.prompt;
    input.focus();
  });
});
document.querySelector('#new-research').addEventListener('click', () => {
  history.length = 0;
  sourceStore.clear();
  updateResearchSources([], true);
  thread.replaceChildren();
  input.value = '';
  errorBox.classList.add('hidden');
  welcome.classList.remove('hidden');
  input.focus();
});
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    form.requestSubmit();
  }
});

checkProvider();
