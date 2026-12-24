/**
 * A(DAI) — entity view (the "1k" tier)
 *
 * The view itself is rendered on the server (src/entity/view.ts) — one
 * component for two surfaces:
 *
 *   - /<type>/<slug>  the standalone page (body.ev-page): this script fills
 *                     the embedding neighbours and wires the audience toggle;
 *                     links navigate normally.
 *   - /field          the overlay: 'i' (or clicking the focused node) fetches
 *                     /api/entity?id=… and lays the same article over the
 *                     graph; ESC dismisses back to the previous zoom. The
 *                     address follows the open profile (issue #85, wired
 *                     in graph-field.js / field-address.js). Links
 *                     to other nodes re-open the overlay on them (cmd/ctrl-
 *                     click still opens the standalone page in a new tab).
 *
 * Styles: /field-static/css/entity-view.css (shared).
 */
(() => {
  const PAGE = document.body?.classList.contains('ev-page') ?? false;
  const STATE = { open: false, currentId: null, seq: 0 };

  // ---------- DOM bootstrap ----------
  function ensureContainer() {
    let el = document.getElementById('entity-view');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'entity-view';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '';
    document.body.appendChild(el);
    return el;
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function openContributePanel() {
    window.location.href = '/contribute';
  }

  // ---------- "Who is this for" toggle (style-kin panel) ----------
  // A small, non-rotating tab toggle under the style-kin description that
  // swaps one value line depending on who's reading. Default = Everyone.
  const AUDIENCE_ORDER = ['everyone', 'curators', 'artists', 'collectors'];
  const AUDIENCE_LABEL = {
    everyone: 'Everyone',
    curators: 'Curators',
    artists: 'Artists',
    collectors: 'Collectors',
  };
  const AUDIENCE_LINE = {
    everyone: 'Leads to follow, not claims to trust.',
    curators: 'Threads for a show, and a compass to the gaps worth researching.',
    artists: 'See who you rhyme with, then claim, correct, or follow it.',
    collectors: 'Kindred work across platforms, and the tradition a piece sits near.',
  };
  function renderAudienceToggle() {
    const tabs = AUDIENCE_ORDER.map((k, i) =>
      `<button type="button" class="ev-aud-tab" data-aud="${k}" aria-pressed="${i === 0 ? 'true' : 'false'}">${escapeHtml(AUDIENCE_LABEL[k])}</button>`
    ).join('');
    return `
      <div class="ev-aud" data-aud-current="everyone">
        <div class="ev-aud-tabs" role="group" aria-label="Who is this for">${tabs}</div>
        <p class="ev-aud-line" aria-live="polite" title="tap to cycle">${escapeHtml(AUDIENCE_LINE.everyone)}</p>
      </div>
    `;
  }

  // ---------- Overlay chrome ----------
  function renderHeaderIcons() {
    // Top-right: search, zoom, bookmark, plus, chat (chat = narrator, wired in next phase).
    return `
      <nav class="ev-header-icons" aria-label="entity actions">
        <button class="ev-icon" data-action="search" title="search" aria-label="search">⌕</button>
        <button class="ev-icon" data-action="zoom" title="zoom" aria-label="zoom">⊕</button>
        <button class="ev-icon" data-action="bookmark" title="bookmark" aria-label="bookmark">★</button>
        <button class="ev-icon" data-action="add" title="contribute" aria-label="contribute">+</button>
        <button class="ev-icon ev-icon--chat" data-action="chat" title="ask the archivist" aria-label="open chat narrator">◉</button>
      </nav>
    `;
  }

  function renderClose() {
    return `
      <button class="ev-close" data-action="close" aria-label="close entity view (esc)">
        <span class="ev-close-x">×</span>
        <span class="ev-close-key">esc</span>
      </button>
    `;
  }

  function renderRecCounter() {
    // Cosmetic — picks a stable hash-derived 5-digit number from the id.
    const id = STATE.currentId || '';
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    const num = String(Math.abs(h) % 100000).padStart(5, '0');
    return `<aside class="ev-rec" aria-hidden="true">REC<br>.${num}</aside>`;
  }

  function chrome() {
    return `${renderClose()}${renderRecCounter()}${renderHeaderIcons()}`;
  }

  // ---------- Embedding sections ----------
  // Fetched async from /api/neighbours/:type/:slug once the article is in the
  // DOM. The server lays down the placeholder section; fillEmbeddings fills it.
  function nodeHref(n) {
    return n.type && n.slug ? `/${encodeURIComponent(n.type)}/${encodeURIComponent(n.slug)}` : null;
  }

  function renderEmbeddingNeighbour(n) {
    // No similarity score in the public view (cosines bunch within a few
    // hundredths and read as more conclusive than they are); the order
    // carries the ranking. Scores stay on /record and /neighbours.
    const url = n.cdn_image_url || n.image_url || '';
    const name = escapeHtml(n.name || n.node_id);
    const type = escapeHtml(n.type || '?');
    const img = url
      ? `<img src="${escapeHtml(url)}" alt="${name}" loading="lazy" crossorigin="anonymous">`
      : `<div class="ev-emb-thumb-empty" data-hatch="1">${name.slice(0, 32)}</div>`;
    const href = nodeHref(n);
    const inner = `
        <div class="ev-emb-thumb">${img}</div>
        <div class="ev-emb-meta">
          <span class="ev-emb-name">${name}</span>
          <span class="ev-emb-row">
            <span class="ev-emb-type">[${type}]</span>
          </span>
        </div>`;
    return href
      ? `<a class="ev-emb-card" href="${escapeHtml(href)}" data-node-id="${escapeHtml(n.node_id)}" title="${name}">${inner}</a>`
      : `<div class="ev-emb-card" title="${name}">${inner}</div>`;
  }

  // The section keys are internal (the STYLE_KIN edge type keeps its name);
  // the tag shown beside a heading reads as the heading does.
  const EMB_KEY_LABEL = { style_kin: 'resemblances' };

  function renderEmbeddingsBody(payload) {
    const sections = payload?.sections || [];
    if (!sections.length) return '';
    const total = sections.reduce((acc, s) => acc + (s.neighbours?.length || 0), 0);
    const blocks = sections.map((s) => {
      const cards = (s.neighbours || []).map(renderEmbeddingNeighbour).join('');
      const blurb = s.blurb ? `<p class="ev-emb-blurb">${escapeHtml(s.blurb)}</p>` : '';
      const keyLabel = EMB_KEY_LABEL[s.key] || s.key;
      const keyTag = keyLabel ? `<span class="ev-emb-key">[${escapeHtml(keyLabel)}]</span>` : '';
      // Only the style-kin panel carries the audience toggle for now.
      const toggle = s.key === 'style_kin' ? renderAudienceToggle() : '';
      return `
        <div class="ev-emb-group" data-key="${escapeHtml(s.key || '')}">
          <h3 class="ev-emb-h3">${escapeHtml(s.title)} ${keyTag} <span class="ev-h3-count">/${String(s.neighbours.length).padStart(2, '0')}</span></h3>
          ${blurb}
          ${toggle}
          <div class="ev-emb-grid">${cards}</div>
        </div>
      `;
    }).join('');
    return `<div class="ev-emb-total" data-total="${total}"></div>${blocks}`;
  }

  // `node` = { id, type, slug }. In the overlay, bail when the visitor has
  // moved on to another node by the time the fetch resolves.
  async function fillEmbeddings(node) {
    const root = document.getElementById('ev-embeddings');
    if (!root) return;
    const stale = () => !PAGE && STATE.currentId !== node.id;
    // Timeout the fetch so a stalled connection (Safari especially) surfaces a
    // retry instead of an endless spinner. The neighbours are server-computed
    // (cosine over precomputed vectors), so this is purely a network wait.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const showRetry = (label) => {
      const status = root.querySelector('#ev-emb-status');
      if (!status) return;
      status.className = 'ev-empty adai-embed-retry';
      status.textContent = `${label} — retry`;
      status.onclick = (e) => {
        // Belt-and-suspenders with field.js's isUiClick guard: keep the retry
        // click from bubbling to the document-level zoomTo handler.
        e.stopPropagation();
        if (stale()) return;
        status.className = 'ev-empty adai-embed-loading';
        status.innerHTML = '<span class="adai-spin"></span>computing cosine neighbours over the embedding space…';
        fillEmbeddings(node);
      };
    };
    try {
      const r = await fetch(`/api/neighbours/${encodeURIComponent(node.type)}/${encodeURIComponent(node.slug)}`, {
        headers: { 'accept': 'application/json' },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!r.ok) {
        showRetry(`embedding neighbours unavailable (${r.status})`);
        return;
      }
      const payload = await r.json();
      if (stale()) return;
      const sections = payload.sections || [];
      if (!sections.length) {
        // No vector / no centroid — empty by design for some node types
        // (institution, publication, classification_regime). Say nothing.
        root.remove();
        return;
      }
      const total = sections.reduce((acc, s) => acc + (s.neighbours?.length || 0), 0);
      const countEl = root.querySelector('#ev-emb-count');
      const statusEl = root.querySelector('#ev-emb-status');
      if (countEl) countEl.textContent = `/${String(total).padStart(2, '0')}`;
      if (statusEl) statusEl.remove();
      const body = document.createElement('div');
      body.innerHTML = renderEmbeddingsBody(payload);
      root.appendChild(body);
    } catch (err) {
      clearTimeout(timer);
      if (stale()) return;
      showRetry(err && err.name === 'AbortError'
        ? 'embedding neighbours slow to respond'
        : 'embedding neighbours unavailable (network error)');
      console.warn('[entity-view] /api/neighbours fetch failed', err);
    }
  }

  function articleNode(scope) {
    const a = scope.querySelector('.ev-article[data-node-id]');
    return a ? { id: a.dataset.nodeId, type: a.dataset.nodeType, slug: a.dataset.nodeSlug } : null;
  }

  // ---------- Overlay: open / close ----------
  // The field's address follows the open profile (issue #85): graph-field.js
  // listens for this and writes /field/<type>/<slug>.
  // `reason` says how a close came about: 'dismiss' (the close button — the
  // address goes back to where the profile chain began), 'field' ("view in
  // field": settle on the node), 'escape' (keep the neighbourhood in place),
  // or 'program' (history, other scripts).
  function announce(reason) {
    window.dispatchEvent(new CustomEvent('adai:entity-view', { detail: { open: STATE.open, id: STATE.currentId, reason: reason || null } }));
  }

  // The rendered article determines whether there is an image to animate.
  // History restoration and links within the article have no Field origin.
  let entrance = null;
  let returning = null;
  async function open(id, { fromDot } = {}) {
    if (!id) return;
    returning?.finish();
    returning = null;
    entrance?.finish();
    const el = ensureContainer();
    window.ADAI_PROFILE_TRANSITION?.applyMode(el);
    const seq = ++STATE.seq;
    entrance = fromDot ? window.ADAI_PROFILE_TRANSITION?.begin(el, fromDot) : null;
    STATE.open = true;
    STATE.currentId = id;
    announce();
    const name = window.ADAI_GRAPH?.byId?.get(id)?.name || id;
    el.innerHTML = `${chrome()}<article class="ev-article"><p class="ev-empty adai-embed-loading"><span class="adai-spin"></span>opening ${escapeHtml(name)}…</p></article>`;
    // Re-opens kept the previous scroll position — navigating from a card
    // halfway down one profile landed halfway down the next (review note 5).
    el.scrollTop = 0;
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    // Lock body scroll while open.
    document.body.classList.add('ev-locked');
    // Focus the close button so ESC works without click.
    setTimeout(() => { if (seq === STATE.seq) el.querySelector('.ev-close')?.focus(); }, 0);
    let html;
    try {
      const r = await fetch(`/api/entity?id=${encodeURIComponent(id)}`, { headers: { 'accept': 'application/json' } });
      if (seq !== STATE.seq || !STATE.open) return;
      if (!r.ok) throw new Error(r.status === 404 ? 'node not found' : `server responded ${r.status}`);
      html = (await r.json()).html;
    } catch (err) {
      if (seq !== STATE.seq || !STATE.open) return;
      console.error('[entity-view] open failed for', id, err);
      html = `
        <article class="ev-article">
          <p class="ev-empty">profile failed to load for <span class="ev-mono-tag">${escapeHtml(id)}</span> —
          <span class="ev-mono-dim">${escapeHtml((err && err.message) || 'unknown error')}</span>.
          press esc and retry; if it persists, it's ours to fix.</p>
        </article>
      `;
    }
    if (seq !== STATE.seq || !STATE.open) return;
    el.innerHTML = `${chrome()}${html}`;
    el.scrollTop = 0;
    setTimeout(() => { if (seq === STATE.seq) el.querySelector('.ev-close')?.focus(); }, 0);
    window.ADAI_ARTIST_GALLERY?.mount(el);
    entrance?.reveal();
    window.dispatchEvent(new Event('adai:entity-ready'));
    const node = articleNode(el);
    if (node) fillEmbeddings(node);
  }

  function updateEffect() {
    if (!STATE.open) return;
    entrance?.finish();
    window.ADAI_PROFILE_TRANSITION?.applyMode(document.getElementById('entity-view'));
  }

  // Repaint the current article without refetching or adding a history entry.
  function replay() {
    const el = document.getElementById('entity-view');
    if (!STATE.open || !el || !articleNode(el)) return false;
    entrance?.finish();
    entrance = window.ADAI_PROFILE_TRANSITION?.replay(el);
    return Boolean(entrance);
  }

  function close(reason = 'program') {
    const el = document.getElementById('entity-view');
    if (!el || !STATE.open) return;
    // History and in-flight requests see a closed view immediately. Keep
    // the rendered article only until the last frame of the return.
    const seq = ++STATE.seq;
    STATE.open = false;
    STATE.currentId = null;
    if (el.contains(document.activeElement)) document.activeElement.blur();
    el.setAttribute('aria-hidden', 'true');
    const clear = () => {
      if (seq !== STATE.seq) return;
      el.classList.remove('is-open', 'ev-margin');
      el.innerHTML = '';
      document.body.classList.remove('ev-locked');
      returning = null;
    };
    const transition = window.ADAI_PROFILE_TRANSITION;
    if (transition && articleNode(el)) {
      returning = transition.leave(el, entrance, clear);
    } else {
      entrance?.finish();
      clear();
    }
    entrance = null;
    announce(reason);
  }

  // ---------- Triggers ----------
  function getCurrentFocusedId() {
    const b = window.ADAI_GRAPH_FIELD;
    return b?.focusedId || null;
  }

  // Accounts (issue #80): the next page, appended in order, from
  // GET /api/entity/accounts — the first page comes with the article.
  function handleAccountsMore(e) {
    const btn = e.target?.closest?.('.ev-accounts-next');
    if (!btn) return false;
    e.preventDefault();
    e.stopPropagation();
    if (btn.disabled) return true;
    btn.disabled = true;
    const list = btn.parentElement?.querySelector('.ev-accounts');
    const q = `id=${encodeURIComponent(btn.dataset.nodeId)}&after=${encodeURIComponent(btn.dataset.after)}`;
    fetch(`/api/entity/accounts?${q}`, { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => {
        if (list) list.insertAdjacentHTML('beforeend', j.html || '');
        const left = Math.max(0, (parseInt(btn.textContent, 10) || 0) - (j.count || 0));
        if (!j.next || !left) { btn.remove(); return; }
        btn.dataset.after = j.next;
        btn.textContent = `${left} more, in the same order`;
        btn.disabled = false;
      })
      .catch(() => { btn.disabled = false; });
    return true;
  }

  // Readings (issue #80 part 3): a signed-in contributor's reading of one
  // relation. The server renders "+ reading" only for a signed-in viewer;
  // POST /api/readings (session cookie) publishes it at once for auto /
  // reviewed contributors, else sends it to a curator. It is labelled
  // "a reading by <name>" on the page — never the subject's voice.
  function handleReading(e) {
    const btn = e.target?.closest?.('.ev-rel-read');
    if (!btn) return false;
    e.preventDefault();
    e.stopPropagation();
    const li = btn.closest('li');
    if (!li) return true;
    const open = li.querySelector('.ev-reading-form');
    if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); return true; }
    li.querySelector('.ev-reading-msg')?.remove();
    btn.setAttribute('aria-expanded', 'true');
    const form = document.createElement('form');
    form.className = 'ev-reading-form';
    form.innerHTML =
      '<textarea name="note" required maxlength="2000" placeholder="Your reading of this relation: what you see in it, in your own words."></textarea>' +
      '<input type="url" name="source_url" placeholder="where it is published (optional link)">' +
      '<label><input type="checkbox" name="anonymous"> do not show my name (it reads “a reading by someone”)</label>' +
      '<button type="submit">Add reading</button>';
    btn.insertAdjacentElement('afterend', form);
    form.querySelector('textarea')?.focus();
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const submit = form.querySelector('button[type="submit"]');
      if (submit) submit.disabled = true;
      const body = {
        relation: { source_id: btn.dataset.sourceId, edge_type: btn.dataset.edgeType, target_id: btn.dataset.targetId },
        note: form.note.value,
        source_url: form.source_url.value.trim() || null,
        consent_attribution: form.anonymous.checked ? 'anonymous' : 'attributed',
      };
      fetch('/api/readings', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
        .then((r) => r.json().catch(() => ({})).then((j) => ({ ok: r.ok, status: r.status, j })))
        .then(({ ok, status, j }) => {
          const msg = document.createElement('div');
          msg.className = 'ev-reading-msg';
          if (ok) {
            msg.textContent = j.status === 'live'
              ? 'Your reading is on the page now (it shows here when the page next loads).'
              : 'Your reading went to a curator; it shows here once published.';
            form.remove();
            btn.setAttribute('aria-expanded', 'false');
          } else {
            msg.textContent = status === 401 ? 'Sign in at /contribute to add a reading.' : (j.message || j.error || `could not save (${status})`);
            if (submit) submit.disabled = false;
          }
          (form.isConnected ? form : btn).insertAdjacentElement('afterend', msg);
        })
        .catch(() => { if (submit) submit.disabled = false; });
    });
    return true;
  }

  function handleAudience(e) {
    // "Who is this for" toggle: tab buttons set the audience; tapping the
    // value line cycles to the next (the mobile affordance).
    const audTab = e.target?.closest?.('.ev-aud-tab');
    const audLine = e.target?.closest?.('.ev-aud-line');
    if (!audTab && !audLine) return false;
    e.preventDefault();
    e.stopPropagation();
    const wrap = (audTab || audLine).closest('.ev-aud');
    if (wrap) {
      let next;
      if (audTab) {
        next = audTab.dataset.aud;
      } else {
        const cur = wrap.dataset.audCurrent || 'everyone';
        next = AUDIENCE_ORDER[(AUDIENCE_ORDER.indexOf(cur) + 1) % AUDIENCE_ORDER.length];
      }
      wrap.dataset.audCurrent = next;
      wrap.querySelectorAll('.ev-aud-tab').forEach((b) =>
        b.setAttribute('aria-pressed', b.dataset.aud === next ? 'true' : 'false')
      );
      const line = wrap.querySelector('.ev-aud-line');
      if (line) line.textContent = AUDIENCE_LINE[next] || '';
    }
    return true;
  }

  if (PAGE) {
    // Standalone page: the article is already here. Links navigate as links.
    document.addEventListener('click', (e) => { if (!handleAccountsMore(e) && !handleReading(e)) handleAudience(e); });
    window.ADAI_ARTIST_GALLERY?.mount(document.getElementById('entity-view'));
    const node = articleNode(document);
    if (node) fillEmbeddings(node);
    window.ADAI_ENTITY_VIEW = { open: (id) => { window.location.href = `/field?node=${encodeURIComponent(id)}`; }, close() {}, get isOpen() { return true; } };
    return;
  }

  document.addEventListener('keydown', (e) => {
    if (STATE.open) {
      // The camera and graph listen on this same document. Leave the
      // neighbourhood in place until the next Escape.
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close('escape'); }
      return;
    }
    // 'i' opens entity view for the currently focused node — but NOT while
    // the visitor is typing into an input/textarea, otherwise every word
    // containing "i" pops the overlay over whatever they're writing
    // (notably the archivist chat).
    if ((e.key === 'i' || e.key === 'I') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable;
      if (isTyping) return;
      const id = getCurrentFocusedId();
      if (id) {
        e.preventDefault();
        open(id, { fromDot: window.ADAI_PROFILE_TRANSITION?.focusOrigin() });
      }
    }
  });

  // Click handler — close button, header-icon actions, the contribute CTA,
  // and every link to another node (re-open the overlay on it).
  document.addEventListener('click', (e) => {
    if (!STATE.open) return;
    if (!e.target?.closest?.('#entity-view')) return;
    // Contribute CTA → the URL intake at /contribute. Handled first so it
    // never bubbles to the field's zoom/navigation.
    if (e.target?.closest?.('.ev-contrib-link')) {
      e.preventDefault();
      e.stopPropagation();
      openContributePanel();
      return;
    }
    if (handleAccountsMore(e)) return;
    if (handleReading(e)) return;
    if (handleAudience(e)) return;
    // "view in field →": we are in the field — close onto the node.
    if (e.target?.closest?.('.ev-field-link, .ev-bc-field') && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      e.preventDefault();
      e.stopPropagation();
      const id = STATE.currentId;
      close('field');
      const field = window.ADAI_GRAPH_FIELD;
      if (id && field && typeof field.zoomTo === 'function' && field.focusedId !== id) {
        try { field.zoomTo(id); } catch { /* non-fatal */ }
      }
      return;
    }
    // Links to other nodes (relations, works, embedding cards). A modified
    // click keeps the browser's new-tab behaviour on the standalone page.
    const link = e.target?.closest?.('a[data-node-id]');
    if (link && link.dataset.nodeId) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const nextId = link.dataset.nodeId;
      // Also drive the underlying field's focus so the breadcrumb + zoom
      // state stay coherent when the user closes the overlay.
      const field = window.ADAI_GRAPH_FIELD;
      if (field && typeof field.zoomTo === 'function' && nextId !== STATE.currentId) {
        try { field.zoomTo(nextId); } catch { /* non-fatal */ }
      }
      open(nextId);
      return;
    }
    const action = e.target?.closest?.('[data-action]')?.dataset?.action;
    if (action === 'close') {
      e.preventDefault(); close('dismiss');
    } else if (action === 'add') {
      // The + header icon → the URL intake at /contribute.
      e.preventDefault();
      openContributePanel();
    } else if (action === 'chat') {
      e.preventDefault();
      // Narrator wired in next phase — placeholder.
      console.log('[entity-view] chat narrator not yet wired');
    }
  });

  // Public API.
  window.ADAI_ENTITY_VIEW = { open, replay, updateEffect, close: (reason) => close(reason), get isOpen() { return STATE.open; }, get currentId() { return STATE.currentId; } };
})();
