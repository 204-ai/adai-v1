/**
 * A(DAI): the study panel's thumbnail pickers.
 *
 * Tiles for every gallery layout, grouped by family, and for every graph style once that registry exists. Entries come
 * from ADAI_GALLERY_FORMATIONS / ADAI_GRAPH_STYLES ({ id, label, family, thumb, note }, plus an optional `disabled`
 * reason) over the four layouts artist-gallery.js has always had. study-debug.js owns what a gallery tile does
 * ([data-gallery-option]) and calls update() with the layout in force.
 */
(() => {
  const svg = (body) => `<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" aria-hidden="true">${body}</svg>`;
  const solid = (d, opacity = 1) => `<path fill="currentColor" stroke="none" opacity="${opacity}" d="${d}"/>`;
  const BUILT_IN = [
    {
      id: 'original',
      label: 'Original',
      family: 'article',
      note: 'The article, with works listed down the page.',
      thumb: svg(
        solid('M12 2h24v10H12zM12 19h7v5h-7zM12 26h7v5h-7z') +
          '<path d="M12 15.500h16M22 20.500h14M22 23h9M22 27.500h14M22 30h7" opacity=".5"/>'
      ),
    },
    {
      id: 'wall',
      label: 'Full wall',
      family: 'grid',
      note: 'Every work at once, side by side.',
      thumb: svg(
        solid('M2 2h13v8H2zM17 2h8v8h-8zM27 2h19v8H27zM2 12h8v8H2zM12 12h18v8H12zM32 12h14v8H32zM2 22h16v8H2zM20 22h10v8H20zM32 22h14v8H32z', 0.85)
      ),
    },
    {
      id: 'carousel',
      label: 'Carousel',
      family: 'sequence',
      note: 'One large work between two dim neighbours.',
      thumb: svg(
        solid('M12 4h24v20H12z') +
          solid('M1 7h8v14H1zM39 7h8v14h-8z', 0.35) +
          '<path d="M19 28.500h3M29 28.500h-3" stroke-width="2"/>'
      ),
    },
    {
      id: 'catalogue',
      label: 'Catalogue',
      family: 'index',
      note: 'A list of works beside a preview of the selected one.',
      thumb: svg(
        solid('M2 3h5v5H2zM2 10h5v5H2zM2 17h5v5H2zM2 24h5v5H2zM27 3h19v26H27z') +
          '<path d="M10 5.500h12M10 12.500h9M10 19.500h13M10 26.500h8" opacity=".55"/>'
      ),
    },
  ];

  /** Built-in entries first, each replaced by a registered one with its id; the Coil's spatial views last. */
  function merge(builtIn, registered = []) {
    const entries = new Map(builtIn.map((e) => [e.id, e]));
    for (const e of registered) if (e?.id) entries.set(e.id, { ...entries.get(e.id), ...e });
    const all = [...entries.values()];
    return [...all.filter((e) => e.family !== 'spatial'), ...all.filter((e) => e.family === 'spatial')];
  }

  function families(entries) {
    const groups = new Map();
    for (const e of entries) {
      const family = e.family || '';
      if (!groups.has(family)) groups.set(family, []);
      groups.get(family).push(e);
    }
    return [...groups];
  }

  /** The destination in words. `wanted` is the address's choice, `layout` the one in force. */
  function describe({ entries, layout, live, wanted, notice }) {
    const find = (id) => entries.find((e) => e.id === id);
    if (live) {
      const now = find(layout);
      // The address asks for something this artist's page could not show: say why.
      const reason = (wanted && wanted !== layout && (find(wanted)?.disabled || notice)) || '';
      return { title: 'Showing: ' + (now?.label || layout), detail: reason || now?.note || '', alert: Boolean(reason) };
    }
    if (!wanted) return { title: 'Going to: the artist’s default', detail: 'Pick a gallery for the next artist.', alert: false };
    // An unknown or unavailable layout opens the original article.
    const next = find(wanted);
    if (!next || next.disabled) return { title: 'Going to: Original', detail: next?.disabled || 'Unknown layout: ' + wanted, alert: true };
    return { title: 'Going to: ' + next.label, detail: next.note || '', alert: false };
  }

  const api = { merge, families, describe, update() {} };
  window.ADAI_STUDY_PICKER = api;
  const panel = document.getElementById('adai-study');
  if (!panel) return;

  function picker(name, legend, attribute) {
    const root = panel.querySelector(`[data-picker="${name}"]`);
    root.innerHTML = `<legend>${legend}</legend>
      <div class="study-going"><p aria-live="polite"><b></b> <span></span></p><button type="button" aria-expanded="false"></button></div>
      <div class="study-strip"></div>`;
    const strip = root.querySelector('.study-strip');
    const more = root.querySelector('.study-going button');
    let drawn = '';
    let marked;
    // One scrolling row, or every tile in view. A short list starts unfolded where the screen has room for it.
    const roomy = matchMedia('(min-width: 641px) and (min-height: 800px)');
    let chosen = null;
    function unfold(all) {
      root.classList.toggle('is-all', all);
      more.setAttribute('aria-expanded', String(all));
      reveal();
    }
    more.onclick = () => unfold((chosen = !root.classList.contains('is-all')));
    // Scroll the strip alone: scrollIntoView would also move the panel.
    function reveal() {
      const tile = strip.querySelector('[aria-pressed="true"]');
      if (tile) strip.scrollLeft = tile.offsetLeft - (strip.clientWidth - tile.offsetWidth) / 2;
    }
    function draw(entries) {
      const key = JSON.stringify(entries.map((e) => [e.id, e.label, e.family, e.disabled, e.note]));
      if (key === drawn) return;
      drawn = key;
      marked = undefined;
      const focused = strip.contains(document.activeElement) && document.activeElement.dataset[attribute];
      strip.replaceChildren(
        ...families(entries).map(([family, members]) => {
          const group = document.createElement('div');
          group.className = 'study-family';
          group.setAttribute('role', 'group');
          if (family) {
            group.dataset.family = family;
            group.setAttribute('aria-label', family);
          }
          for (const e of members) {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.dataset[attribute] = e.id;
            tile.disabled = Boolean(e.disabled);
            tile.title = e.disabled || e.note || e.label;
            tile.innerHTML = e.thumb || '';
            const label = document.createElement('span');
            label.textContent = e.label;
            tile.append(label);
            group.append(tile);
          }
          if (members.every((e) => e.disabled)) {
            const reason = document.createElement('small');
            reason.textContent = members[0].disabled;
            group.append(reason);
          }
          return group;
        })
      );
      more.textContent = 'All ' + entries.length;
      unfold(chosen ?? (roomy.matches && entries.length <= 8));
      if (focused) strip.querySelector(`[data-${name === 'graph' ? 'graph-style' : 'gallery-option'}="${CSS.escape(focused)}"]`)?.focus();
    }
    function mark(id, { title, detail, alert }) {
      root.querySelector('b').textContent = title;
      const words = root.querySelector('.study-going span');
      words.textContent = detail;
      words.title = detail;
      root.classList.toggle('is-alert', alert);
      for (const tile of strip.querySelectorAll('button')) {
        tile.setAttribute('aria-pressed', String(tile.dataset[attribute] === id));
      }
      if (marked !== id) reveal();
      marked = id;
    }
    return { root, draw, mark };
  }

  const gallery = picker('gallery', 'Gallery', 'galleryOption');
  const graph = picker('graph', 'Graph style', 'graphStyle');
  let state = {};
  api.update = (layout, live) => {
    state = { layout, live };
    const entries = merge(BUILT_IN, window.ADAI_GALLERY_FORMATIONS);
    const wanted = new URLSearchParams(location.search).get('layout');
    gallery.draw(entries);
    gallery.mark(layout, describe({ entries, layout, live, wanted, notice: window.ADAI_SPATIAL_GALLERIES?.notice }));

    const styles = window.ADAI_GRAPH_STYLE ? window.ADAI_GRAPH_STYLES || [] : [];
    graph.root.hidden = !styles.length;
    if (!styles.length) return;
    const style = window.ADAI_GRAPH_STYLE.get();
    const now = styles.find((e) => e.id === style);
    graph.draw(styles);
    graph.mark(style, { title: 'Graph style: ' + (now?.label || style), detail: now?.note || '', alert: false });
  };
  graph.root.addEventListener('click', (e) => {
    const id = e.target.closest('[data-graph-style]')?.dataset.graphStyle;
    if (id) window.ADAI_GRAPH_STYLE.set(id);
  });
  const again = () => api.update(state.layout, state.live);
  for (const type of ['adai:gallery-formations', 'adai:graph-style']) window.addEventListener(type, again);
  // Registries may load after this file. All deferred scripts have run by now.
  document.addEventListener('DOMContentLoaded', again);
})();
