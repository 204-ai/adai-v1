/**
 * A(DAI): the Coil gallery as an artist layout.
 *
 * The digital gallery (digital-gallery/, the A(DAI) fork of the Coil the AWO shares) is a separate app. Its build is
 * served at /digital-gallery/ when it exists on this server. Each of its 3D views is an entry in
 * ADAI_GALLERY_FORMATIONS here. Choosing one opens the usual profile, so the address, Back, Escape and the profile
 * transitions stay as they are, and frames the view over the article on the artist's own work.
 *
 * The framed app hands back Escape and D, and reports its view when the visitor changes it there
 * (digital-gallery/src/lib/embed.ts). If the build is missing, the entries say why and stay disabled.
 */
(() => {
  const APP = '/digital-gallery/';
  const START_MS = 15000;
  const svg = (body) => `<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" aria-hidden="true">${body}</svg>`;
  const VIEWS = [
    {
      id: 'coil-walk',
      label: 'Gallery walk',
      view: 'gallery',
      note: 'Works hang on cables in the dark on either side of a slow walk.',
      thumb: svg(
        '<path d="M5 0v5M14 0v5M34 0v5M43 0v5M20 0v11M28 0v11" opacity=".5"/><path fill="currentColor" fill-opacity=".3" d="M2 5l14 3v13L2 26zM46 5 32 8v13l14 5z"/><path d="M19 11.500h3.500v5H19zM25.500 11.500H29v5h-3.500z" opacity=".7"/><path d="M8 32l14-12M40 32 26 20" opacity=".4"/>'
      ),
    },
    {
      id: 'coil-vortex',
      label: 'Vortex',
      view: 'vortex',
      note: 'Works slide along a spiral into a well. The current one floats in front.',
      thumb: svg(
        '<ellipse cx="24" cy="12" rx="22" ry="9" opacity=".45"/><ellipse cx="24" cy="15" rx="14" ry="5.500" opacity=".6"/><ellipse cx="24" cy="18" rx="7" ry="2.500" opacity=".8"/><path d="M18 19.500c1 5 3 6 3 12M30 19.500c-1 5-3 6-3 12" opacity=".6"/><path fill="currentColor" stroke="none" d="M4 8h5v4H4zM14 2h5v4h-5zM31 3h5v4h-5zM40 11h4v3h-4zM12 14h4v3h-4zM30 16h3v2h-3z"/>'
      ),
    },
    {
      id: 'coil-city',
      label: 'City',
      view: 'city',
      note: 'Each artist is a building with works on its facades.',
      thumb: svg(
        '<path d="M2 29V13h9v16M13 29V4h10v25M26 29V9h8v20M37 29V17h9v12M0 29.500h48" opacity=".7"/><path fill="currentColor" stroke="none" d="M4 15h5v4H4zM4 21h5v4H4zM15 6h6v5h-6zM15 13h6v5h-6zM15 20h6v5h-6zM28 11h4v4h-4zM28 17h4v4h-4zM39 19h5v4h-5z"/>'
      ),
    },
  ];
  const byId = (id) => VIEWS.find((v) => v.id === id);

  /** Where the gallery opens for this artist, or null when it holds none of their works. */
  function placeFor(manifest, node, workSlug) {
    const artist = manifest.artists.find((a) => a.slug === node.slug && a.type === node.type);
    if (!artist) return null;
    const work = manifest.works.find((w) => w.slug === workSlug && w.artist === artist.id);
    return { artist: artist.slug, work: work?.slug };
  }

  function frameUrl(view, place, seed) {
    // Paused: the visitor arrives on the artist's work and it stays until they walk on.
    const query = new URLSearchParams({ mode: view, artist: place.artist, paused: '1' });
    if (place.work) query.set('work', place.work);
    if (/^\d{1,10}$/.test(seed || '')) query.set('seed', seed);
    return APP + '?' + query;
  }

  const api = { notice: '', placeFor, frameUrl, probe };
  window.ADAI_SPATIAL_GALLERIES = api;
  const registry = (window.ADAI_GALLERY_FORMATIONS ||= []);
  const entries = VIEWS.map(({ view, ...entry }) => ({ ...entry, family: 'spatial', disabled: 'Looking for the gallery app…' }));
  registry.push(...entries);
  const changed = () => window.dispatchEvent(new Event('adai:gallery-formations'));

  // One request, made only once the study is in use. It tells a missing build from a gallery without this artist.
  let manifest;
  function probe() {
    manifest ||= fetch(APP + 'data/manifest.json')
      .then((r) => {
        if (r.ok) return r.json();
        throw new Error(r.status === 404 ? 'not built on this server' : 'server answered ' + r.status);
      })
      .catch((error) => {
        manifest = null; // a later try may find it
        return { error: 'Coil gallery: ' + (error.message || 'not reachable') };
      })
      .then((found) => {
        for (const entry of entries) entry.disabled = found.error || '';
        changed();
        return found.error ? null : found;
      });
    return manifest;
  }

  const overlay = () => document.getElementById('entity-view');
  const wanted = () => new URLSearchParams(location.search).get('layout');
  let open = null; // { frame, view, ready, timer }

  function press(id) {
    for (const b of overlay().querySelectorAll('.ag-tools [data-layout]')) {
      b.setAttribute('aria-pressed', String(b.dataset.layout === id));
    }
    const url = new URL(location.href);
    url.searchParams.set('layout', id);
    history.replaceState(history.state, '', url);
    window.dispatchEvent(new CustomEvent('adai:gallery-layout', { detail: { id } }));
  }

  function hide() {
    if (!open) return;
    clearInterval(open.timer);
    open.frame.remove();
    open = null;
    for (const el of overlay()?.querySelectorAll('.ev-article > [inert]') || []) el.inert = false;
  }

  const post = (message) => open?.frame.contentWindow?.postMessage(message, location.origin);

  function show(id, place) {
    const { view, label } = byId(id);
    api.notice = '';
    if (open) {
      open.view = view;
      if (open.ready) post({ adai: 'embed-view', view });
      return press(id);
    }
    const el = overlay();
    const frame = document.createElement('iframe');
    frame.className = 'sg-frame';
    frame.title = 'Coil gallery: ' + label;
    frame.allow = 'fullscreen';
    frame.src = frameUrl(view, place, new URLSearchParams(location.search).get('seed'));
    const mine = (open = { frame, view, ready: false });
    // The app mounts some time after the page loads. Greet it until it answers.
    frame.addEventListener('load', () => {
      const since = Date.now();
      mine.timer = setInterval(() => {
        if (open !== mine) return clearInterval(mine.timer);
        if (Date.now() - since > START_MS) {
          hide();
          api.notice = 'The Coil gallery did not start.';
          el.querySelector('.ag-tools [data-layout="original"]')?.click();
          return changed();
        }
        post({ adai: 'embed-hello', keys: ['Escape', 'd'], views: VIEWS.map((v) => v.view) });
      }, 150);
    });
    el.scrollTop = 0;
    el.append(frame);
    // The article waits behind the frame. Only its layout switcher stays in use.
    for (const child of el.querySelector('.ev-article').children) child.inert = !child.matches('.ag-tools');
    press(id);
  }

  window.addEventListener('message', (e) => {
    if (!open || e.source !== open.frame.contentWindow || e.origin !== location.origin) return;
    const d = e.data;
    if (d?.adai === 'embed-key' && ['Escape', 'd'].includes(d.key)) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: d.key, bubbles: true, cancelable: true }));
    } else if (d?.adai === 'embed-view') {
      if (!open.ready) {
        open.ready = true;
        clearInterval(open.timer);
        open.frame.classList.add('is-ready');
        // Arrow keys and space belong to the gallery, unless the visitor is busy in the study panel.
        if (document.activeElement === document.body || document.activeElement?.matches('.ev-close')) open.frame.focus();
        // A view chosen while the app was still loading.
        if (d.view !== open.view) return post({ adai: 'embed-view', view: open.view });
      }
      const now = VIEWS.find((v) => v.view === d.view);
      if (now && now.view !== open.view) {
        open.view = now.view;
        press(now.id);
      }
    }
  });

  // An artist's page is ready: offer the views in its layout switcher, and open the one the address asks for.
  async function ready() {
    hide();
    api.notice = '';
    const article = overlay()?.querySelector('.ev-article[data-node-id]');
    const { nodeType: type, nodeSlug: slug } = article?.dataset || {};
    if (!['practitioner', 'collective'].includes(type)) return;
    const asked = byId(wanted());
    if (!asked && new URLSearchParams(location.search).get('debug') !== '1') return;
    const found = await probe();
    if (!found || !article.isConnected) return;
    const place = placeFor(found, { type, slug });
    if (!place) {
      api.notice = 'No dated work by this artist in the Coil gallery.';
      return changed();
    }
    const tools = article.querySelector('.ag-tools');
    for (const { id, label } of tools ? VIEWS : []) {
      if (tools.querySelector(`[data-layout="${id}"]`)) continue;
      const button = document.createElement('button');
      button.dataset.layout = id;
      button.textContent = label.toLowerCase();
      button.setAttribute('aria-pressed', 'false');
      tools.append(button);
    }
    const now = byId(wanted());
    if (now) show(now.id, place);
    else changed();
  }
  window.addEventListener('adai:entity-ready', ready);
  window.addEventListener('adai:entity-view', (e) => {
    if (e.detail.open) return;
    // The frame stays for the return, which ends with the article being cleared.
    if (open) clearInterval(open.timer);
    open = null;
    api.notice = '';
  });

  document.addEventListener('click', async (e) => {
    const button = e.target.closest?.('#entity-view .ag-tools [data-layout]');
    if (!button) return;
    if (!byId(button.dataset.layout)) return hide();
    const article = button.closest('.ev-article');
    const current = article.querySelector('.ag-current .ev-work-title a')?.getAttribute('href');
    const work = current && decodeURIComponent(current.split('/').pop());
    const found = await probe();
    const { nodeType: type, nodeSlug: slug } = article.dataset;
    const place = found && article.isConnected && placeFor(found, { type, slug }, work);
    if (place) show(button.dataset.layout, place);
  });

  if (byId(wanted()) || new URLSearchParams(location.search).get('debug') === '1') probe();
})();
