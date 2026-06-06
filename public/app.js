const API_BASE = '/api';
const AUTO_POLL_MS = 30_000;

const storyList = document.getElementById('storyList');
const statsEl = document.getElementById('stats');
const detailPanel = document.getElementById('detailPanel');
const detailContent = document.getElementById('detailContent');

let lastKnownRefresh = null;
let openStoryId = null;
let isInitialLoad = true;

document.getElementById('applyFilters').addEventListener('click', () => loadStories());
document.getElementById('refreshBtn').addEventListener('click', refreshSources);
document.getElementById('closeDetail').addEventListener('click', () => {
  detailPanel.classList.add('hidden');
  openStoryId = null;
});

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

function buildQuery() {
  const params = new URLSearchParams();
  const source = document.getElementById('sourceFilter').value.trim();
  const category = document.getElementById('categoryFilter').value.trim();
  const sort = document.getElementById('sortOrder').value;

  if (source) params.set('source', source);
  if (category) params.set('category', category);
  params.set('sort', sort);

  return params.toString();
}

function renderStats(stats) {
  statsEl.textContent =
    `${stats.totalStories} stories · ${stats.totalAttributions} source articles · ` +
    `Last refreshed: ${stats.lastRefreshedAt ? new Date(stats.lastRefreshedAt).toLocaleString() : 'never'} · ` +
    `Auto-updates every ${AUTO_POLL_MS / 1000}s`;
}

async function loadStats() {
  try {
    const stats = await fetchJson(`${API_BASE}/stats`);
    renderStats(stats);
    return stats;
  } catch {
    statsEl.textContent = '';
    return null;
  }
}

function renderStories(stories) {
  if (stories.length === 0) {
    storyList.innerHTML = '<p class="empty">No stories match your filters.</p>';
    return;
  }

  storyList.innerHTML = stories
    .map(
      (s) => `
    <article class="story-card" data-id="${s.id}">
      <h2>${escapeHtml(s.title)}</h2>
      <p>${escapeHtml(s.summary)}</p>
      <div class="meta">
        <span>${formatDate(s.publishedAt)}</span>
        ${s.category ? `<span class="badge">${escapeHtml(s.category)}</span>` : ''}
        <span>${s.sourceCount} source${s.sourceCount > 1 ? 's' : ''}: ${escapeHtml(s.sourceNames.join(', '))}</span>
      </div>
    </article>`
    )
    .join('');

  document.querySelectorAll('.story-card').forEach((card) => {
    card.addEventListener('click', () => showDetail(card.dataset.id));
  });
}

async function loadStories({ silent = false } = {}) {
  if (!silent) {
    storyList.innerHTML = '<p class="empty">Loading…</p>';
  }

  try {
    const query = buildQuery();
    const data = await fetchJson(`${API_BASE}/stories?${query}`);
    renderStories(data.stories);

    const stats = await loadStats();
    if (stats?.lastRefreshedAt) {
      lastKnownRefresh = stats.lastRefreshedAt;
    }

    if (openStoryId && !detailPanel.classList.contains('hidden')) {
      await showDetail(openStoryId, { silent: true });
    }
  } catch (err) {
    if (!silent) {
      storyList.innerHTML = `<div class="error">${escapeHtml(err.message)}</div>`;
    }
  } finally {
    isInitialLoad = false;
  }
}

async function showDetail(id, { silent = false } = {}) {
  try {
    const story = await fetchJson(`${API_BASE}/stories/${id}`);
    openStoryId = id;
    detailContent.innerHTML = `
      <h2>${escapeHtml(story.title)}</h2>
      <p>${escapeHtml(story.summary)}</p>
      <p class="meta">Published: ${formatDate(story.publishedAt)}</p>
      <h3>Source attributions (${story.attributions.length})</h3>
      ${story.attributions
        .map(
          (a) => `
        <div class="attribution">
          <h4>${escapeHtml(a.sourceName)}</h4>
          <p>${escapeHtml(a.title)}</p>
          <p class="meta">${formatDate(a.publishedAt)}</p>
          <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.url)}</a>
        </div>`
        )
        .join('')}`;
    detailPanel.classList.remove('hidden');
  } catch (err) {
    if (!silent) {
      alert(err.message);
    } else {
      detailPanel.classList.add('hidden');
      openStoryId = null;
    }
  }
}

async function refreshSources() {
  const btn = document.getElementById('refreshBtn');
  btn.disabled = true;
  btn.textContent = 'Refreshing…';

  try {
    await fetchJson(`${API_BASE}/refresh`, { method: 'POST' });
    await loadStories();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Refresh sources';
  }
}

async function pollForUpdates() {
  if (isInitialLoad) return;

  try {
    const stats = await fetchJson(`${API_BASE}/stats`);
    if (stats.lastRefreshedAt && stats.lastRefreshedAt !== lastKnownRefresh) {
      lastKnownRefresh = stats.lastRefreshedAt;
      await loadStories({ silent: true });
    } else {
      renderStats(stats);
    }
  } catch {
    // ignore transient poll failures
  }
}

function formatDate(iso) {
  return new Date(iso).toLocaleString();
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

loadStories();
setInterval(pollForUpdates, AUTO_POLL_MS);
