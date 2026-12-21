// Optional /field profile study. Read the same graph as the camera and leave
// the server-rendered record (including accounts and readings) intact.
const modes = ['compare', 'constellation', 'exhibition', 'atlas'];
const pageSize = 14;
const saved = new Map();
const derived = new Set(['STYLE_KIN', 'VISUALLY_AFFINE', 'SUGGESTS_CREATED_BY']);
const featured = new Map([
  ['practitioner:chiara-canali', 'project:synthetic-horizons'],
  ['project:synthetic-horizons', 'artwork:the-artist'],
]);
const labels = {
  'in:EXHIBITED_AT': 'Works on view', 'in:CURATED_BY': 'Curated shows',
  'out:CREATED_BY': 'Creators', 'in:CREATED_BY': 'Works',
  'out:COLLABORATES_WITH': 'Collaborators',
  'out:PRACTICES': 'Fields of practice', 'out:PARTICIPATED_IN': 'Participation',
  'in:PARTICIPATED_IN': 'Participants', 'out:CURATED_BY': 'Curators',
  'out:PRESENTED_BY': 'Presenters', 'out:EXHIBITED_AT': 'Exhibitions',
  'out:EMBODIES': 'Concepts', 'in:CREATED_BY:publication': 'Publications',
};

function* relations(graph, id) {
  const seen = new Set();
  for (const edge of graph.edgesFor(id)) {
    if (edge.created_by === 'embedding-multimodal-v1' || derived.has(edge.type)) continue;
    const incoming = edge.target === id;
    const node = graph.byId.get(incoming ? edge.source : edge.target);
    if (!node || node.id === id) continue;
    const key = JSON.stringify([edge.source, edge.type, edge.target]);
    if (seen.has(key)) continue;
    seen.add(key);
    yield { node, edge, incoming };
  }
}

export function groupsFor(graph, id) {
  const groups = new Map();
  for (const item of relations(graph, id)) {
    const { edge, node, incoming } = item;
    let key = (incoming ? 'in:' : 'out:') + edge.type;
    if (key === 'in:CREATED_BY' && node.type === 'publication') key += ':publication';
    if (edge.type === 'COLLABORATES_WITH') key = 'out:COLLABORATES_WITH';
    if (!groups.has(key)) {
      const label = labels[key] || (incoming ? '← ' : '→ ') + edge.type.toLowerCase().replaceAll('_', ' ');
      groups.set(key, { key, label, type: edge.type, items: [] });
    }
    groups.get(key).items.push(item);
  }
  const first = featured.get(id);
  for (const group of groups.values()) {
    group.items.sort((a, b) => Number(b.node.id === first) - Number(a.node.id === first)
      || a.node.name.localeCompare(b.node.name));
  }
  const order = Object.keys(labels);
  const rank = g => labels[g.key] ? order.indexOf(g.key) : order.length;
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}

// A shared participant is an explicit incoming PARTICIPATED_IN on both shows.
export function describe(graph, node) {
  const participants = new Map();
  const credits = [];
  for (const { incoming, edge, node: peer } of relations(graph, node.id)) {
    if (incoming && edge.type === 'PARTICIPATED_IN') participants.set(peer.id, peer);
    if (!incoming && ['CREATED_BY', 'PRESENTED_BY'].includes(edge.type)) credits.push(peer.name);
  }
  return { participants, credit: credits.join(' · ') || [node.type, node.year].filter(Boolean).join(' · ') };
}

export function shared(a, b) {
  return [...a.values()].filter(person => b.has(person.id));
}

export function webUrl(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol)) return url.href;
  } catch { /* Missing or malformed media. */ }
  return '';
}

const number = i => String(i + 1).padStart(2, '0');
const title = s => s[0].toUpperCase() + s.slice(1);

// Wait for the scoped CSS before inserting the study. Failed loads leave
// the normal article visible, and the next open can retry.
let styles;
export function loadStyles() {
  return styles ??= new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/field-static/css/profile-study.css?v=20261221a';
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      styles = null;
      reject(new Error('Profile stylesheet unavailable'));
    };
    document.head.append(link);
  });
}

export function mount(el, id, initialMode, esc) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const root = document.createElement('section');
  root.className = 'ps';
  root.setAttribute('aria-label', 'Explore profile connections');
  const article = el.querySelector('.ev-article');
  const bio = article.querySelector('.ev-bio')?.textContent.replace(/^>\s*|\s*‖$/g, '').split(/(?<=\.)\s+/)[0];
  const cache = new Map();
  let subject, groups, group, index, mode, evidence;
  const info = node => {
    if (!cache.has(node.id)) cache.set(node.id, describe(window.ADAI_GRAPH, node));
    return cache.get(node.id);
  };

  function picture(node) {
    const src = webUrl(node.cdn_image_url) || webUrl(node.image_url);
    const initials = node.name.split(/\s+/).slice(0, 2).map(s => s[0]).join('');
    return `<span class="ps-picture" aria-hidden="true">${esc(initials)}${src
      ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : ''}</span>`;
  }

  function link(node, text) {
    const path = '/' + encodeURIComponent(node.type) + '/' + encodeURIComponent(node.slug);
    return `<a href="${esc(path)}" data-node-id="${esc(node.id)}">${esc(text)}</a>`;
  }

  function start() {
    const graph = window.ADAI_GRAPH;
    subject = graph?.byId.get(id);
    if (!subject) return;
    groups = groupsFor(graph, id);
    if (!groups.length) return;
    cache.clear();
    const last = saved.get(id);
    mode = last?.mode || initialMode;
    group = groups.find(g => g.key === last?.key) || groups[0];
    index = Math.max(0, group.items.findIndex(item => item.node.id === last?.peer));
    root.innerHTML = `
      <header>
        <strong data-adai-logo>a(dai)</strong>
        <nav aria-label="Profile layout">${modes.map(m => `<button data-mode="${m}">${title(m)}</button>`).join('')}</nav>
        <button data-record>Full record ↓</button>
        <button class="ev-field-link">Field ↗</button>
      </header>
      <div class="ps-intro">
        <div>${history.state?.depth > 0 ? '<button data-back>← Back</button> / ' : ''}${esc(subject.type)} /  ${groups.reduce((n, g) => n + g.items.length, 0)} links</div>
        <h2>${esc(subject.name)}</h2>${bio ? `<p>${esc(bio)}</p>` : ''}
      </div>
      <div class="ps-groups">${groups.map((g, i) => `<button data-group="${i}" style="--edge:${window.ADAI_EDGE_COLORS.colorFor(g.type).hex}">${esc(g.label)} <span>${g.items.length}</span></button>`).join('')}</div>
      <div class="ps-panels"></div>
      <div class="ps-bar">
        <button data-step="-1" aria-label="Previous connection">←</button>
        <span class="ps-count"></span>
        <button data-step="1" aria-label="Next connection">→</button>
        <strong aria-live="polite"></strong>
        <button data-evidence aria-expanded="false">Evidence</button>
        <span class="ps-open"></span>
      </div>
      <div class="ps-evidence" hidden></div>
      <footer>Images via A(DAI) · © respective rights holders <a href="/contribute">Contribute ↗</a></footer>`;
    article.before(root);
    el.classList.add('has-profile-study');
    window.ADAI_BRAND?.applyLogo();
    render();
  }

  function constellation(rows, current) {
    const points = rows.map(({ node, i, overlap }, k) => {
      const a = k * 2 * Math.PI / rows.length;
      const x = 50 + 39 * Math.sin(a);
      const y = 50 - 39 * Math.cos(a);
      return {
        line: `<path d="M50 50 Q${50 + 24 * Math.sin(a + .5)} ${50 - 24 * Math.cos(a + .5)} ${x} ${y}" stroke-width="${i === index ? .36 : .1}"/>`,
        button: `<button data-pick="${i}" aria-label="${esc(node.name)}" title="${esc(node.name)}" aria-pressed="${i === index}" class="${overlap.length ? 'ps-shared' : ''}" style="left:${x}%;top:${y}%">${picture(node)}<small>${number(i)}</small></button>`,
      };
    });
    return `<div class="ps-sky"><div class="ps-orbit">
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="39" stroke-width=".08"/>${points.map(p => p.line).join('')}</svg>
      <div class="ps-centre">${picture(subject)}<b>${esc(subject.name)}</b>${esc(group.label)}</div>
      ${points.map(p => p.button).join('')}</div>
      <div class="ps-caption">${number(index)} · ${esc(current.name)}</div></div>`;
  }

  function exhibition(current, at) {
    return `<div class="ps-room">
      ${group.items.length > 1 ? [-1, 1].map(step => `<button data-step="${step}" aria-label="${esc(at(step).name)}">${picture(at(step))}</button>`).join('') : ''}
      <button data-evidence aria-label="View evidence for ${esc(current.name)}">${picture(current)}</button>
      <div>${esc(info(current).credit)}<em>${esc(current.name)}</em></div></div>`;
  }

  function atlas(rows) {
    return `<div class="ps-list"><h4>${esc(group.label)}</h4>
      ${rows.map(({ node, i, overlap }) => `<button data-pick="${i}" aria-pressed="${i === index}">
        <small>${number(i)}</small>${picture(node)}
        <span><b>${esc(node.name)}</b>${esc(info(node).credit)}
        ${overlap.length ? `<span class="ps-overlap">${overlap.length} shared participant${overlap.length === 1 ? '' : 's'}</span>` : ''}</span>↗</button>`).join('')}
      </div>`;
  }

  function updateSelection() {
    const { edge, node } = group.items[index];
    const contested = window.ADAI_GRAPH_FIELD?.isContested(edge);
    const label = group.label + (contested ? ' · Contested' : '');
    root.querySelector('.ps-bar strong').innerHTML = `<small>${esc(label)}</small>${esc(node.name)}`;
  }

  function render() {
    const { items } = group;
    const at = step => items[(index + step + items.length) % items.length].node;
    const current = at(0);
    saved.set(id, { mode, key: group.key, peer: current.id });
    root.dataset.layout = mode;
    root.style.setProperty('--edge', window.ADAI_EDGE_COLORS.colorFor(group.type).hex);
    root.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    root.querySelectorAll('[data-group]').forEach((b, i) => b.setAttribute('aria-pressed', groups[i] === group));
    const offset = Math.floor(index / pageSize) * pageSize;
    const participants = info(current).participants;
    const rows = items.slice(offset, offset + pageSize).map(({ node }, k) => ({
      node, i: k + offset, overlap: node === current ? [] : shared(info(node).participants, participants),
    }));
    const panels = root.querySelector('.ps-panels');
    const active = document.activeElement;
    const focusedPanel = active?.closest('.ps-panel')?.dataset.panel;
    const scroll = panels.querySelector('.ps-list')?.scrollTop || 0;
    const layouts = {
      constellation: () => constellation(rows, current),
      exhibition: () => exhibition(current, at),
      atlas: () => atlas(rows),
    };
    panels.innerHTML = modes.slice(1).map((m, i) => {
      if (mode !== 'compare' && mode !== m) return '';
      return `<section class="ps-panel" data-panel="${m}">
        <h3><span>[${number(i)}]</span> ${title(m)}
          <button data-mode="${mode === m ? 'compare' : m}">${mode === m ? 'Compare' : 'Expand ⛶'}</button>
        </h3>${layouts[m]()}</section>`;
    }).join('');
    const list = panels.querySelector('.ps-list');
    if (list) {
      list.scrollTop = scroll;
      const row = list.querySelector('[aria-pressed=true]');
      if (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
      }
    }
    if (focusedPanel) {
      const selector = active.hasAttribute('data-pick') ? '[aria-pressed=true]'
        : active.hasAttribute('data-step') ? `[data-step="${active.dataset.step}"]` : '[data-mode]';
      panels.querySelector(`[data-panel="${focusedPanel}"] ${selector}`)?.focus({ preventScroll: true });
    }
    root.querySelector('.ps-count').textContent = `${number(index)} / ${items.length}`;
    root.querySelectorAll('.ps-bar [data-step]').forEach(b => b.disabled = items.length === 1);
    updateSelection();
    root.querySelector('.ps-open').innerHTML = link(current, '↗  Open profile');
    const old = root.querySelector('.ps-matches');
    old?.remove();
    const matches = rows.filter(row => row.overlap.length);
    if (matches.length) {
      const details = document.createElement('details');
      details.className = 'ps-matches';
      details.innerHTML = `<summary>Shared participants with ${esc(current.name)} · dashed circles</summary>` +
        matches.map(({ node, overlap }) => `<p>${esc(node.name)} — ${overlap.map(n => link(n, n.name)).join(', ')}</p>`).join('');
      root.querySelector('.ps-bar').after(details);
    }
    closeEvidence();
  }

  function closeEvidence() {
    evidence?.abort();
    root.querySelector('.ps-evidence').hidden = true;
    root.querySelector('.ps-bar [data-evidence]').setAttribute('aria-expanded', 'false');
  }

  async function showEvidence() {
    const box = root.querySelector('.ps-evidence');
    if (!box.hidden) return closeEvidence();
    root.querySelector('.ps-bar [data-evidence]').setAttribute('aria-expanded', 'true');
    const { source, target, type } = group.items[index].edge;
    const params = new URLSearchParams({ source, target, type });
    evidence = new AbortController();
    const request = evidence.signal;
    box.hidden = false;
    box.textContent = 'Loading evidence…';
    box.scrollIntoView({ block: 'nearest' });
    try {
      const res = await fetch('/api/edge/attribution?' + params, { signal: request });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (request.aborted) return;
      const sources = data.sources?.length ? data.sources : [data];
      box.innerHTML = `<b>${esc(window.ADAI_GRAPH.byId.get(source).name)} → ${esc(type)} → ${esc(window.ADAI_GRAPH.byId.get(target).name)}</b>
        <p>${esc(data.basis)}</p>` + sources.map(s => {
        const url = webUrl(s.source_url);
        const text = [s.attested_by || s.label, s.date].filter(Boolean).join(' · ');
        return `<p>${esc(text || 'No attribution recorded')} ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ''}</p>`;
      }).join('');
    } catch {
      if (!request.aborted) box.textContent = 'Evidence unavailable.';
    }
    if (!request.aborted) box.scrollIntoView({ block: 'nearest' });
  }

  root.addEventListener('error', e => {
    if (e.target.tagName === 'IMG') e.target.remove();
  }, { capture: true, signal });

  function step(delta) {
    index = (index + delta + group.items.length) % group.items.length;
    render();
  }

  root.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  }, { signal });
  root.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if ('back' in d) return history.back();
    if ('record' in d) {
      article.tabIndex = -1;
      article.focus({ preventScroll: true });
      return article.scrollIntoView();
    }
    if ('evidence' in d) return showEvidence();
    if ('step' in d) return step(Number(d.step));
    if ('mode' in d) mode = d.mode;
    else if ('group' in d) {
      group = groups[Number(d.group)];
      index = 0;
    } else if ('pick' in d) index = Number(d.pick);
    else return;
    render();
    if (button.closest('h3')) {
      root.querySelector('.ps-panels').scrollIntoView({ block: 'start' });
    }
  }, { signal });

  // On a cold load, the loader publishes nodes before the relation index.
  window.addEventListener('adai:contested', () => {
    if (group) updateSelection();
  }, { signal });
  window.addEventListener('adai:graph', start, { signal });
  window.addEventListener('adai:graph-edges', start, { signal });
  function dispose() {
    evidence?.abort();
    lifetime.abort();
    el.classList.remove('has-profile-study');
    root.remove();
  }
  try {
    start();
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
