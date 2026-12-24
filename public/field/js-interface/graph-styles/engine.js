/**
 * A(DAI) graph styles: other ways to draw the neighbourhood around a node.
 *
 * graph-field.js still chooses the neighbours, owns the camera, the clicks and
 * the original drawing. When another style is active it hands the frame over:
 *
 *   ADAI_GRAPH_STYLE.draw(env)  → how much of the Field drawing still shows
 *   ADAI_GRAPH_STYLE.hit(x, y)  → the node under the pointer, or undefined
 *
 * The centre never moves. Switching style moves the same neighbours, and the
 * same lines, from one arrangement to the next. After every frame the positions
 * go back into bundle.inPlaceVisibleNeighbors, which is what the transitions in
 * profile-transition.js read.
 */
(() => {
  const layouts = window.ADAI_GRAPH_LAYOUTS;
  if (!layouts) return;
  const { POINTS } = layouts;

  const svg = (body) =>
    '<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true">' + body + '</svg>';
  const dots = (r, ...at) => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`).join('');
  const thin = (d) => `<path d="${d}" stroke-width="0.8" opacity="0.65"/>`;

  // link: how strongly the lines from the centre show. peer: lines between
  // two neighbours, always drawn in the styles that are about them.
  const STYLES = [
    {
      id: 'field', label: 'Field',
      note: 'Neighbours stay on the Field’s own dots, joined by curved threads.',
      thumb: svg(thin('M20 14C26 6 32 8 40 7M20 14C28 14 34 18 42 17M20 14C26 20 30 26 37 26M20 14C14 12 10 17 6 20') + dots(1.7, [40, 7], [42, 17], [37, 26], [6, 20]) + dots(2.8, [20, 14])),
      link: 0.45,
    },
    {
      id: 'rings', label: 'Rings',
      note: 'Each relationship is an orbit, from the rarest near the centre to the most common.',
      thumb: svg('<g stroke-width="0.8" opacity="0.65"><circle cx="24" cy="16" r="6.5"/><circle cx="24" cy="16" r="13"/></g>' + dots(1.6, [29.5, 12.5], [18, 18.5], [24, 3], [35.8, 21.4], [12.4, 21.8], [13, 9]) + dots(2.6, [24, 16])),
      link: 0.5, edge: true, layout: layouts.rings,
    },
    {
      id: 'tree', label: 'Tree',
      note: 'Every neighbour by name, on branches sorted by relationship.',
      thumb: svg(thin('M24 16H32V6H36M32 16V26H36M32 13H36M32 20H36M24 16H16V8H12M16 16V24H12M16 16H12') + '<path d="M38 6h7M38 13h5M38 20h7M38 26h4M10 8H3M10 16H5M10 24H3" stroke-width="1.6"/>' + dots(2.6, [24, 16])),
      link: 0.42, layout: layouts.tree,
    },
    {
      id: 'timeline', label: 'Years',
      note: 'Dated works stand on their year. Everything undated is listed below the line.',
      thumb: svg(thin('M3 20H45') + dots(1.7, [8, 15.5], [14, 15.5], [14, 11], [14, 6.5], [33, 15.5], [33, 11], [40, 15.5]) + '<path d="M16 26h6M28 26h8" stroke-width="1.6" opacity="0.8"/>' + dots(2.8, [24, 20])),
      link: 0.34, axis: true, layout: layouts.timeline,
    },
    {
      id: 'arcs', label: 'Arcs',
      note: 'Neighbours on one line. White arcs join the ones that also know each other.',
      thumb: svg(thin('M24 23C24 1 44 1 44 23M24 23C24 9 37 9 37 23M24 23C24 1 4 1 4 23M24 23C24 13 13 13 13 23') + '<path d="M37 23C37 18 44 18 44 23"/>' + dots(1.7, [4, 23], [13, 23], [37, 23], [44, 23]) + dots(2.6, [24, 23])),
      link: 0.42, peer: 0.34, axis: true, layout: layouts.arcs,
    },
    {
      id: 'clusters', label: 'Clusters',
      note: 'Works gather into one body per relationship, as large as its share.',
      thumb: svg(thin('M22 17L32 13M22 17L10 10M22 17L13 26') + dots(1.8, [34, 7], [39, 8], [31, 11], [36, 12], [41, 13], [33, 16], [38, 17], [35, 21], [8, 7], [12, 9], [8, 12], [11, 27], [15, 27]) + dots(2.6, [22, 17])),
      link: 0.3, layout: layouts.clusters,
    },
    {
      id: 'constellation', label: 'Constellation',
      note: 'Neighbours that share a link pull together. Loners drift to the rim.',
      thumb: svg('<path d="M30 6L38 9L34 16L30 6M38 9L44 5M12 22L18 27L8 28Z" stroke-width="0.9"/>' + dots(1.6, [30, 6], [44, 5], [34, 16], [12, 22], [18, 27], [8, 28], [7, 6], [42, 27]) + dots(2.2, [38, 9]) + dots(2.6, [23, 17])),
      link: 0.13, peer: 0.5, edge: true, layout: layouts.constellation,
    },
  ];
  const byId = new Map(STYLES.map((s) => [s.id, s]));
  const registry = (window.ADAI_GRAPH_STYLES ||= []);
  for (const { id, label, thumb, note } of STYLES) registry.push({ id, label, thumb, note });

  // ---- the choice ------------------------------------------------------------

  const wanted = () => new URLSearchParams(window.location.search).get('graph');
  let current = byId.has(wanted()) ? wanted() : 'field';

  function writeUrl() {
    const url = new URL(window.location.href);
    if ((url.searchParams.get('graph') || 'field') === current) return;
    if (current === 'field') url.searchParams.delete('graph');
    else url.searchParams.set('graph', current);
    window.history.replaceState(window.history.state, '', url);
  }

  function set(id) {
    if (!byId.has(id) || id === current) return byId.has(id);
    current = id;
    writeUrl();
    window.dispatchEvent(new CustomEvent('adai:graph-style', { detail: { id } }));
    return true;
  }

  // Back and Forward move through the Field, not through past styles.
  window.addEventListener('popstate', writeUrl, { capture: true });
  // Look at the panels in the next frame, not at the next half second.
  window.addEventListener('adai:study-panel', () => (seen.panels = 0));

  // ---- drawing constants -----------------------------------------------------

  const MOVE_MS = 860, STAGGER_MS = 200, SETTLE_MS = 420;
  const MONO = "'SF Mono', monospace";
  const INK = '#E8E6E1', CONTESTED = '#d4a574';
  const HIDDEN = new Set(['CLASSIFIED_BY']);
  const TOGGLE = '#adai-chrome-toggle', STUDY = '#adai-study[open]';
  const PANELS = [
    '#adai-breadcrumb', '#adai-bookmarks', '#adai-edge-filter', '#adai-embed-strip', '#logotype',
    '#coordinates', '#vitals', '#rooms', '#archivist-bar', STUDY,
  ];

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const touch = window.matchMedia('(pointer: coarse)');
  const isCompact = ({ width, height }) => width <= 560 || height <= 480;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  // Some relationship colours are deep on purpose. As a hairline or a 10 px
  // heading on black they vanish, so lift the hue until it can be read.
  const lifted = new Map();
  function legible(hex, floor) {
    const key = hex + floor;
    if (lifted.has(key)) return lifted.get(key);
    let out = hex;
    if (/^#[0-9a-f]{6}$/i.test(hex)) {
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      for (let t = 0; t <= 0.7; t += 0.05) {
        const c = rgb.map((v) => Math.round(v + (255 - v) * t));
        out = 'rgb(' + c.join(',') + ')';
        if (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] >= floor) break;
      }
    }
    lifted.set(key, out);
    return out;
  }

  // ---- pictures ----------------------------------------------------------------

  // A thumbnail is a few dozen pixels, its file often a few thousand. Cutting
  // one down inside a frame stalls that frame, so a worker thread does it, a
  // few at a time, and the dot stands in until the small picture is here.
  const SMALL = 128, LARGE = 240, PICTURES = 400;
  const pictures = new Map();
  const waiting = [];
  let shrinking = 0;

  function pictureOf(img, size) {
    if (!img) return null;
    const url = img.currentSrc || img.src, key = url + '#' + size;
    let entry = pictures.get(key);
    if (!entry) {
      if (pictures.size >= PICTURES) pictures.delete(pictures.keys().next().value);
      pictures.set(key, (entry = { small: null }));
      const ready = (small) => {
        shrinking--;
        entry.small = small;
        next();
      };
      waiting.push(() => shrink(img, url, size, key).then(ready, () => ready(img)));
      next();
    }
    return entry.small;
  }

  function next() {
    while (shrinking < 3 && waiting.length) {
      shrinking++;
      waiting.shift()();
    }
  }

  async function shrink(img, url, size, key) {
    const w = img.naturalWidth, h = img.naturalHeight, scale = size / Math.min(w, h);
    if (!(scale < 1) || !window.createImageBitmap) return img;
    const reply = await fetch(url, { mode: 'cors', credentials: 'same-origin' });
    if (!reply.ok) return img;
    const small = await createImageBitmap(await reply.blob(), {
      resizeWidth: Math.round(w * scale), resizeHeight: Math.round(h * scale), resizeQuality: 'medium',
    });
    small.src = key; // drawCircleImage keeps its sprites by address
    return small;
  }

  // ---- state -----------------------------------------------------------------

  // One entry per neighbour, keyed by node id: where it is, where it goes.
  let bodies = new Map();
  let scene = null; // { style, guides, lift, title }
  let past = null; // the scene being left
  let move = null; // { start, length }
  let seen = { focus: null, items: null, style: 'field', room: '', at: 0 };
  let labels = { key: '', list: [] };
  let origin = { x: 0, y: 0 };
  let title = { key: '', text: '', width: 0 };
  let titleBox = null;
  let published = []; // what the transitions read, rebuilt only when something moved
  // The graph at rest, painted once. `last` is the picture the previous frame asked for.
  const still = { canvas: null, ctx: null, key: '', last: '' };

  const urlOf = (node) => /^https?:/i.test(node?.cdn_image_url || '') || /^https?:/i.test(node?.image_url || '');

  function panelsOf() {
    const rects = [];
    for (const selector of [...PANELS, TOGGLE]) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const r = (selector === STUDY && window.ADAI_STUDY_PANEL?.rect) || el.getBoundingClientRect();
      // Skip empty strips and single-line status text.
      if (r.width * r.height < 1000 || r.height < 11) continue;
      // On a phone even its one line of text is in the way.
      if (selector === '#adai-embed-strip' && r.height < 60 && window.innerWidth > 560) continue;
      if (window.getComputedStyle(el).visibility === 'hidden') continue;
      rects.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, toggle: selector === TOGGLE });
    }
    return rects;
  }

  /** Relations between two neighbours of the centre, once per pair. */
  function peersOf(graph, items, derived) {
    const index = new Map(items.map((item, i) => [item.id, i]));
    const pairs = new Map();
    items.forEach((item, a) => {
      for (const e of graph.edgesFor(item.id)) {
        const b = index.get(e.source === item.id ? e.target : e.source);
        if (b === undefined || b === a || HIDDEN.has(e.type)) continue;
        if (!derived && e.created_by === 'embedding-multimodal-v1') continue;
        const key = Math.min(a, b) + ':' + Math.max(a, b);
        if (!pairs.has(key)) pairs.set(key, { a: Math.min(a, b), b: Math.max(a, b), type: e.type });
      }
    });
    return [...pairs.values()];
  }

  /** The Field's own arrangement as offsets from the centre. */
  function fieldTargets(env) {
    const { x: fx, y: fy } = env.focusPoint;
    const out = new Map();
    for (const { item, point } of env.field) {
      const x = point.x - fx, y = point.y - fy, c = item.fieldCurve;
      const radius = clamp(point.radius, 3, 13);
      out.set(item.id, {
        x, y,
        r: env.getImageFor(env.graph.byId.get(item.id)) ? clamp(radius * 1.8, 8, 30) + 3 : radius * 1.55,
        path: c ? layouts.bezier(0, 0, c.c1x - fx, c.c1y - fy, c.c2x - fx, c.c2y - fy, x, y) : layouts.straight(0, 0, x, y),
      });
    }
    return out;
  }

  function arrange(env, style, room, title) {
    const { bundle, graph } = env;
    const items = bundle.inPlaceNeighbors.map((item) => {
      const node = graph.byId.get(item.id);
      return {
        name: item.name || item.id, edgeType: item.edgeType, color: item.edgeColor, year: node?.year,
        degree: graph.neighborsOf(item.id).size, image: node?.type === 'artwork' && urlOf(node),
      };
    });
    // One relationship after the other, oldest work first, then by name.
    const order = items.map((_, i) => i).sort((a, b) => {
      const p = items[a], q = items[b];
      return p.edgeType.localeCompare(q.edgeType) ||
        (layouts.yearOf(p.year) ?? 9999) - (layouts.yearOf(q.year) ?? 9999) || p.name.localeCompare(q.name, undefined, { numeric: true });
    });
    const rank = new Map(order.map((i, k) => [i, k]));
    const peers = peersOf(graph, bundle.inPlaceNeighbors, bundle.fieldMode === 'embeddings');
    const result = style.layout({
      items: order.map((i) => items[i]),
      links: peers.map(({ a, b }) => [rank.get(a), rank.get(b)]),
      room, focus: env.size, compact: isCompact(env) || Math.min(room.l, room.r) < 230, title: title.width,
    });
    const targets = new Map();
    order.forEach((i, k) => targets.set(bundle.inPlaceNeighbors[i].id, result.nodes[k]));
    return {
      targets,
      guides: result.guides,
      lift: result.lift || 0,
      crown: result.crown ?? null,
      peers: peers.map(({ a, b, type }) => ({ a: bundle.inPlaceNeighbors[a].id, b: bundle.inPlaceNeighbors[b].id, type })),
    };
  }

  function focusSize({ focusPoint, graph, bundle }) {
    const r = clamp(focusPoint.radius, 4, 18);
    const node = graph.byId.get(bundle.focusedId);
    return node?.type === 'artwork' && urlOf(node) ? clamp(r * 2.4, 20, 58) : r * 2.4;
  }

  // Give every neighbour a new destination, starting from where it is now.
  function depart(env, targets, { enter, length, stagger }) {
    const { bundle } = env;
    const kept = new Map();
    const count = Math.max(1, bundle.inPlaceNeighbors.length - 1);
    const native = enter === 'field' ? fieldTargets(env) : null;
    bundle.inPlaceNeighbors.forEach((item, i) => {
      let body = bodies.get(item.id);
      if (!body) {
        const at = native?.get(item.id);
        body = {
          x: at?.x ?? 0, y: at?.y ?? 0, r: at?.r ?? 2, path: at ? at.path : new Float32Array(POINTS * 2),
          alpha: at ? 1 : 0, glow: 1, big: 0, names: 0, pic: 0, small: null,
        };
      }
      body.item = item;
      body.ink = legible(item.edgeColor || '#888888', 70);
      body.weight = item.edge?.src > 1 ? Math.min(2.2, 1 + 0.7 * Math.log2(item.edge.src)) : 1;
      body.contested = env.isContested(item.edge);
      const to = targets.get(item.id);
      body.from = { x: body.x, y: body.y, r: body.r, path: Float32Array.from(body.path), alpha: body.alpha };
      body.to = to || { x: body.x, y: body.y, r: body.r, path: body.from.path };
      body.show = to ? 1 : 0;
      body.label = to?.label || null;
      body.delay = (i / count) * stagger;
      kept.set(item.id, body);
    });
    bodies = kept;
    move = length ? { start: env.now, length, stagger } : null;
    if (!length) advance(env.now);
  }

  function advance(now) {
    let busy = false;
    for (const body of bodies.values()) {
      const raw = move ? clamp((now - move.start - body.delay) / move.length, 0, 1) : 1;
      const t = ease(raw);
      if (raw < 1) busy = true;
      const { from, to } = body;
      body.x = mix(from.x, to.x, t);
      body.y = mix(from.y, to.y, t);
      body.r = mix(from.r, to.r, t);
      body.alpha = mix(from.alpha, body.show, Math.min(1, t * 1.6));
      if (body.path.length !== POINTS * 2) body.path = new Float32Array(POINTS * 2);
      for (let i = 0; i < POINTS * 2; i++) body.path[i] = mix(from.path[i], to.path[i], t);
    }
    if (!busy) {
      move = null;
      past = null;
    }
  }

  // ---- one frame -------------------------------------------------------------

  function draw(env) {
    const { bundle, width, height, focusPoint, focusAlpha } = env;
    const now = (env.now = performance.now());
    const items = bundle.inPlaceNeighbors || [];
    const live = scene !== null;
    if (current === 'field' && !live) {
      // Remember who is on screen, so the first switch starts from these dots.
      Object.assign(seen, { focus: bundle.focusedId, items, style: 'field', at: now });
      if (still.canvas) still.canvas = still.ctx = null;
      return 1;
    }

    const lapse = now - seen.at;
    const arrived = bundle.focusedId !== seen.focus || (items !== seen.items && lapse > 250);
    if (arrived) {
      bodies = new Map();
      scene = past = move = null;
      seen.panels = 0;
      if (current === 'field') {
        Object.assign(seen, { focus: bundle.focusedId, items, style: 'field', at: now });
        return 1;
      }
    }

    env.size = focusSize(env);
    // Panels open, close and grow. Look twice a second and make room.
    let room = seen.space;
    if (current !== seen.style || !seen.panels || now - seen.panels > 500) {
      const panels = panelsOf(), { axis, edge } = byId.get(current);
      seen.boxes = panels;
      seen.boxKey = [width, height, ...panels.flatMap((p) => [p.x0, p.y0, p.x1, p.y1].map(Math.round))].join();
      if (seen.roomFor !== current + seen.boxKey) {
        seen.roomFor = current + seen.boxKey;
        // The button at the edge is in the way of a line across the screen, and on
        // a phone of the styles that fill it to the edge.
        const blocked = axis || (isCompact(env) && edge) ? panels : panels.filter((p) => !p.toggle);
        seen.aim = layouts.aimFor(width, height, current === 'field' ? [] : blocked, isCompact(env) ? 16 : 32);
        room = seen.aim.room;
        for (const side of ['l', 'r', 't', 'b']) room[side] = Math.floor(room[side] / 8) * 8;
      }
      seen.panels = now;
      seen.space = room;
      // The contested relations arrive on their own request, after the graph.
      for (const body of bodies.values()) {
        const contested = env.isContested(body.item.edge);
        if (contested !== body.contested) still.key = '';
        body.contested = contested;
      }
    }
    steer(env, arrived);
    const roomKey = [room.l, room.r, room.t, room.b].join();
    const switched = current !== seen.style;
    if (arrived || switched || items !== seen.items || roomKey !== seen.room) {
      const instant = reduced.matches || document.getElementById('adai-graph-motion');
      const style = byId.get(current);
      if (switched && !arrived) past = scene;
      let targets;
      if (current === 'field') {
        targets = fieldTargets(env);
        scene = { style, guides: [], lift: 0, peers: scene?.peers || [] };
      } else {
        const next = arrange(env, style, room, titleOf(env));
        targets = next.targets;
        scene = { style, ...next };
      }
      // Coming from the camera's reveal, or from the Field drawing itself, the
      // neighbours are already on screen. Otherwise they open from the centre.
      const enter = (switched && !arrived) || bundle.fieldFocusBlend ? 'field' : 'centre';
      const big = arrived || switched;
      depart(env, targets, { enter, length: instant ? 0 : big ? MOVE_MS : SETTLE_MS, stagger: big ? STAGGER_MS : 0 });
      labels.key = '';
    }
    const step = clamp(now - seen.at, 1, 100);
    Object.assign(seen, { focus: bundle.focusedId, items, style: current, room: roomKey, at: now });

    if (current === 'field') {
      // The Field can still be easing onto other dots. Follow it home.
      const strayed = env.field.some(({ item, point }) => {
        const to = bodies.get(item.id)?.to;
        return to && Math.abs(point.x - focusPoint.x - to.x) + Math.abs(point.y - focusPoint.y - to.y) > 0.5;
      });
      if (strayed) {
        for (const [id, to] of fieldTargets(env)) {
          const body = bodies.get(id);
          if (body) body.to = to;
        }
      }
    }
    const moving = move !== null;
    if (moving) advance(now);
    if (current === 'field' && !move) {
      scene = null;
      return 1;
    }

    // Offsets are laid out at the resting zoom. A pinch or the flight in
    // scales them with the Field behind.
    const rest = Number(document.body.dataset.fieldZoomScale) || 0;
    const zoom = rest ? clamp((window.ADAI_FIELD_STUDY?.zoomScale || rest) / rest, 0.02, 4) : 1;
    const shifted = origin.x !== focusPoint.x || origin.y !== focusPoint.y || origin.zoom !== zoom;
    origin = { x: focusPoint.x, y: focusPoint.y, zoom };

    const t = move ? clamp((now - move.start) / (move.length + move.stagger), 0, 1) : 1;
    const handover = current === 'field' ? clamp((t - 0.78) / 0.22, 0, 1) : 0;
    const changed = paint(env, t, focusAlpha * (1 - handover), step);

    if (moving || shifted || changed || arrived || switched || !published.length) {
      published = [];
      for (const body of bodies.values()) {
        if (!body.show) continue;
        const point = pointOf(body);
        if (point.x > -48 && point.x < width + 48 && point.y > -48 && point.y < height + 48) published.push({ item: body.item, point });
      }
    }
    bundle.inPlaceVisibleNeighbors = published;
    return handover;
  }

  // ---- the camera --------------------------------------------------------------

  // An open panel can cover the middle of a small screen. The centre stays on
  // its own Field dot, so the Field moves with it to the middle of what is free.
  const camera = { x: null, y: null, was: null };
  function steer({ width, height, focusPoint, bundle }, arrived) {
    const field = window.ADAI_FIELD_STUDY, middle = { x: width / 2, y: height / 2 }, { was } = camera;
    camera.was = { x: focusPoint.x, y: focusPoint.y };
    if (arrived || camera.x === null) Object.assign(camera, middle);
    const near = (p, q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 12;
    // Coming back from a profile puts the centre in the middle again.
    if (near(camera, seen.aim) && !(near(focusPoint, middle) && !near(seen.aim, middle))) return;
    // Wait for the flight in, a pinch or a profile transition to end.
    if (!was || was.x !== focusPoint.x || was.y !== focusPoint.y) return;
    if (document.getElementById('adai-graph-motion') || document.body.classList.contains('ev-locked')) return;
    const rest = Number(document.body.dataset.fieldZoomScale), view = field?.getTransform?.();
    const dot = window.ADAI_GRAPH_FIELD?.brandPointForNode?.(bundle.focusedId);
    if (!view || !dot || !rest || Math.abs(field.zoomScale / rest - 1) > 0.01) return;
    const scale = view.scale * view.screenScale;
    [camera.x, camera.y] = [seen.aim.x, seen.aim.y];
    field.zoomToBrandPoint(dot.x + (middle.x - seen.aim.x) / scale, dot.y + (middle.y - seen.aim.y) / scale, dot.radius, {
      graphNodeId: bundle.focusedId, syncGraph: false,
    });
  }

  const pointOf = (body) => ({
    x: origin.x + body.x * origin.zoom,
    y: origin.y + body.y * origin.zoom,
    // The transitions rebuild a thumbnail as radius × 1.8 + 3, a dot as × 1.55.
    radius: body.image ? (body.r - 3) / 1.8 : body.r / 1.55,
    scale: 1,
  });

  function titleOf({ ctx, graph, bundle, width }) {
    const name = graph.byId.get(bundle.focusedId)?.name || bundle.focusedId;
    const max = width <= 560 ? 130 : 220, key = name + max;
    if (title.key !== key) {
      const text = fit(ctx, name, max, 13);
      title = { key, text, width: widthOf(ctx, text, 13) };
    }
    return title;
  }

  // Monospace: one character measured is every Latin text measured.
  const pitches = new Map();
  function widthOf(ctx, text, px) {
    if (!pitches.has(px)) {
      ctx.font = px + 'px ' + MONO;
      pitches.set(px, ctx.measureText('0000000000').width / 10);
    }
    if (/^[\x20-\x7e\xa0-\xff…–]*$/.test(text)) return text.length * pitches.get(px);
    ctx.font = px + 'px ' + MONO;
    return ctx.measureText(text).width;
  }

  function fit(ctx, text, max, px) {
    if (widthOf(ctx, text, px) <= max) return text;
    const keep = Math.floor(max / pitches.get(px)) - 1;
    return keep < 2 ? '' : text.slice(0, keep).trimEnd() + '…';
  }

  function trace(ctx, path) {
    ctx.beginPath();
    ctx.moveTo(path[0], path[1]);
    for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i], path[i + 1]);
  }

  // Between two neighbours: an arch in Arcs, a straight line in Constellation,
  // and in the other styles a line that leans towards the centre.
  function tracePeer(ctx, a, b, lift, bow) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    if (lift) {
      const h = Math.abs(b.x - a.x) * lift * (4 / 3);
      ctx.bezierCurveTo(a.x, a.y - h, b.x, b.y - h, b.x, b.y);
    } else if (bow) {
      ctx.quadraticCurveTo((a.x + b.x) * 0.5 * (1 - bow), (a.y + b.y) * 0.5 * (1 - bow), b.x, b.y);
    } else ctx.lineTo(b.x, b.y);
  }

  /**
   * Ease the lights, then draw. While the graph moves, everything is drawn.
   * Once it rests, the picture is kept and only the centre's pulse and the
   * neighbour under the pointer are drawn over it.
   * Returns whether a neighbour turned from dot to picture.
   */
  function paint(env, t, alpha, step) {
    const { ctx, bundle, graph, filterMatch, width, height } = env;
    const hovered = bodies.get(bundle.getHoveredId?.()) || null;
    const friends = new Set();
    if (hovered) {
      for (const p of scene.peers) {
        if (p.a === hovered.item.id) friends.add(p.b);
        if (p.b === hovered.item.id) friends.add(p.a);
      }
    }
    // The same pace on a 60 Hz and a 120 Hz screen.
    const pace = reduced.matches ? 1 : 1 - 0.8 ** (step / 16.7);
    let restless = move !== null, changed = false;
    const approach = (body, key, target, close = 0.01) => {
      const now = body[key];
      if (now === target) return;
      body[key] = Math.abs(target - now) < close ? target : mix(now, target, pace);
      restless = true;
    };
    for (const body of bodies.values()) {
      const mine = body === hovered, near = friends.has(body.item.id);
      approach(body, 'glow', !filterMatch(body.item) ? 0.14 : !hovered || mine ? 1 : near ? 0.92 : 0.26);
      approach(body, 'big', mine ? 1 : 0);
      if (!body.small) {
        const img = env.getImageFor(graph.byId.get(body.item.id));
        if (body.image !== !!img) changed = true;
        body.image = !!img;
        body.small = pictureOf(img, SMALL);
      }
      if (body.small) approach(body, 'pic', 1);
    }
    const late = clamp((t - 0.62) / 0.38, 0, 1);
    if (arrangeNames(env, hovered, step)) restless = true;

    const frame = { ...env, t, alpha, late, hovered };
    let kept = false;
    if (!restless && alpha > 0.999) {
      const key = [labels.key, hovered?.item.id, origin.x, origin.y, origin.zoom, width, height, ctx.canvas.width].join('|');
      // A pinch or a pan asks for a new picture every frame: not worth keeping.
      if (still.key !== key && still.last === key) keepStill(frame, key);
      still.last = key;
      kept = still.key === key;
    } else still.last = still.key = '';

    if (kept) {
      ctx.globalAlpha = 1;
      ctx.drawImage(still.canvas, 0, 0, still.width, still.height);
    }
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(origin.zoom, origin.zoom);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (!kept) paintStill(frame);
    paintLive(frame);
    ctx.restore();
    ctx.globalAlpha = 1;
    return changed;
  }

  function keepStill(frame, key) {
    const from = frame.ctx, { a: scale } = from.getTransform();
    if (!still.canvas) {
      still.canvas = document.createElement('canvas');
      still.ctx = still.canvas.getContext('2d');
    }
    const { canvas, ctx } = still;
    if (canvas.width !== from.canvas.width || canvas.height !== from.canvas.height) {
      canvas.width = from.canvas.width;
      canvas.height = from.canvas.height;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale * origin.zoom, 0, 0, scale * origin.zoom, scale * origin.x, scale * origin.y);
    ctx.lineCap = ctx.lineJoin = 'round';
    paintStill({ ...frame, ctx });
    Object.assign(still, { key, width: canvas.width / scale, height: canvas.height / scale });
  }

  function paintStill(frame) {
    const { ctx, t, alpha, late, hovered } = frame;
    const style = scene.style, before = past?.style || style;
    const link = mix(before.link, style.link, t);

    for (const guide of scene.guides) if (guide.line) strokeGuide(ctx, guide, alpha * t);

    // Lines from the centre.
    for (const body of bodies.values()) {
      const strength = clamp((link + body.big * 0.5) * body.glow * body.alpha * alpha, 0, 1);
      if (strength < 0.01) continue;
      ctx.globalAlpha = strength;
      ctx.strokeStyle = body.contested ? CONTESTED : body.ink;
      ctx.lineWidth = (1 + body.big * 0.7) * body.weight;
      if (body.contested) ctx.setLineDash([3, 4]);
      trace(ctx, body.path);
      ctx.stroke();
      if (body.contested) ctx.setLineDash([]);
    }

    // Relations between neighbours: always in two styles, elsewhere on hover.
    // Many of them would close up into a grey wall, so they thin out.
    const steady = mix(before.peer || 0, style.peer || 0, t) * Math.min(1, Math.sqrt(40 / Math.max(1, scene.peers.length)));
    if (steady || hovered) {
      for (const p of scene.peers) {
        const a = bodies.get(p.a), b = bodies.get(p.b);
        if (!a || !b) continue;
        const lit = a === hovered || b === hovered;
        const show = (lit ? 0.9 : steady * Math.min(a.glow, b.glow) * (hovered ? 0.4 : 1)) * Math.min(a.alpha, b.alpha) * alpha;
        if (show < 0.01) continue;
        ctx.globalAlpha = show;
        ctx.strokeStyle = lit ? legible(window.ADAI_EDGE_COLORS?.colorFor(p.type).hex || INK, 110) : '#cdd6de';
        ctx.lineWidth = lit ? 1.3 : 0.8;
        tracePeer(ctx, a, b, scene.lift, style.peer ? 0 : 0.35);
        ctx.stroke();
      }
    }

    // Headings are written once the neighbours arrive.
    for (const guide of scene.guides) if (guide.text) writeGuide(ctx, guide, alpha * late * (hovered ? 0.55 : 1));

    // One that is still shrinking back stays above its neighbours.
    for (const body of bodies.values()) if (!body.big) drawBody(frame, body, alpha);
    for (const body of bodies.values()) if (body.big && body !== hovered) drawBody(frame, body, alpha);
    writeNames(frame, alpha * late);
  }

  function paintLive(frame) {
    const { ctx, bundle, alpha, late, hovered, now } = frame;
    // A short run of dashes shows which way the relation points.
    if (hovered && hovered.big > 0.05) {
      const linked = Math.hypot(hovered.path[0], hovered.path[1]) < 24;
      if (linked) trace(ctx, hovered.path);
      else {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(hovered.x, hovered.y);
        ctx.strokeStyle = hovered.ink;
        ctx.globalAlpha = 0.6 * hovered.big * alpha;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const outward = hovered.item.edge?.source === bundle.focusedId;
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = 0.85 * hovered.big * alpha;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2, 12]);
      ctx.lineDashOffset = reduced.matches ? 0 : (now * (outward ? -0.045 : 0.045)) % 14;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
    if (hovered) drawBody(frame, hovered, alpha);
    drawCentre(frame, alpha);
    if (hovered) writeHovered(frame, alpha * late);
  }

  // The canvas is blended over the live Field. Lifting ink out keeps the Field
  // showing through, where a dark box would leave a visible patch.
  function erase(ctx, x, y, w, h, alpha) {
    const before = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = alpha;
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = before;
  }

  function strokeGuide(ctx, guide, alpha) {
    trace(ctx, guide.line);
    ctx.globalAlpha = 0.3 * alpha;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function writeGuide(ctx, guide, alpha) {
    if (alpha < 0.01) return;
    ctx.font = '10px ' + MONO;
    ctx.textBaseline = 'middle';
    ctx.textAlign = guide.align;
    const text = guide.max ? fit(ctx, guide.text, guide.max, 10) : guide.text;
    ctx.font = '10px ' + MONO;
    if (!guide.bare) {
      // Set into the line: a gap in the orbit, not a box on top of it.
      const w = widthOf(ctx, guide.text, 10) + 12;
      erase(ctx, guide.x - w / 2, guide.y - 8, w, 16, alpha);
    }
    ctx.globalAlpha = (guide.color ? 1 : 0.62) * alpha;
    ctx.fillStyle = guide.color ? legible(guide.color, 125) : INK;
    ctx.fillText(text, guide.x, guide.y);
  }

  function drawBody(env, body, alpha) {
    const { ctx } = env;
    const a = body.glow * body.alpha * alpha;
    if (a < 0.01) return;
    const r = mix(body.r, Math.max(body.r * 1.35, body.image ? 30 : 9), body.big);
    const color = body.ink, pic = body.small ? body.pic : 0;
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(body.x, body.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color;
    ctx.lineWidth = r < 7 ? 1 : 1.4;
    ctx.beginPath();
    ctx.arc(body.x, body.y, r - ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.stroke();
    if (pic) {
      // One sprite at the size it comes to rest at, scaled on the way there.
      const inset = (v) => v - (v < 9 ? 1.2 : 3);
      const rest = Math.max(2, Math.round(inset(body.big ? Math.max(body.to.r * 1.35, 30) : body.to.r)));
      const scale = inset(r) / rest;
      ctx.globalAlpha = pic * a;
      if (Math.abs(scale - 1) < 0.04) env.drawCircleImage(ctx, body.small, body.x, body.y, rest);
      else {
        ctx.save();
        ctx.translate(body.x, body.y);
        ctx.scale(scale, scale);
        env.drawCircleImage(ctx, body.small, 0, 0, rest);
        ctx.restore();
      }
      if (pic === 1) return;
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.34 * a * (1 - pic);
    ctx.beginPath();
    ctx.arc(body.x, body.y, Math.min(5, r * 0.62), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = a * (1 - pic);
    ctx.beginPath();
    ctx.arc(body.x, body.y, clamp(r * 0.2, 1.1, 1.8), 0, Math.PI * 2);
    ctx.fill();
  }

  function placeTitle(env) {
    const half = titleOf(env).width / 2 + 7;
    const y = move || scene.crown === null || scene.crown === undefined ? env.size + 17 : scene.crown;
    titleBox = { x0: -half, x1: half, y0: y - 10, y1: y + 10 };
    return y;
  }

  function drawCentre(env, alpha) {
    const { ctx, bundle, graph, focusPoint } = env;
    const r = clamp(focusPoint.radius, 4, 18);
    const pulse = reduced.matches ? 0.5 : 0.5 + 0.5 * Math.sin(env.now / 520);
    env.drawCentralFocusGlow(ctx, { x: 0, y: 0 }, r, env.colorForNode(bundle.simById.get(bundle.focusedId)), pulse, alpha);
    const { size } = env;
    const img = pictureOf(env.getImageFor(graph.byId.get(bundle.focusedId)), LARGE);
    if (img) {
      ctx.globalAlpha = alpha;
      env.drawCircleImage(ctx, img, 0, 0, size);
    }
    const title = titleOf(env), y = placeTitle(env);
    erase(ctx, titleBox.x0, titleBox.y0, titleBox.x1 - titleBox.x0, 20, alpha);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '13px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.text, 0, y + 0.5);
  }

  // ---- names -----------------------------------------------------------------

  const NAME = 11;
  const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

  function nameBox(x, y, w, align) {
    const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    return { x0: x0 - 3, x1: x0 + w + 3, y0: y - 8, y1: y + 8 };
  }

  // Names that have their own row or slot are always written. The others
  // claim free space in order of how connected they are.
  function placeNames(env) {
    const { ctx, graph, width, height, filterMatch } = env;
    placeTitle(env);
    const taken = [titleBox, { x0: -env.size, x1: env.size, y0: -env.size, y1: env.size }];
    for (const g of scene.guides) {
      if (g.text) taken.push(nameBox(g.x, g.y, widthOf(ctx, g.text, 10), g.align));
      else taken.push({ x0: g.line[0], x1: g.line[g.line.length - 2], y0: g.line[1] - 3, y1: g.line[1] + 3 });
    }
    for (const body of bodies.values()) taken.push({ x0: body.x - body.r, x1: body.x + body.r, y0: body.y - body.r, y1: body.y + body.r, own: body });
    // Dots keep clear of the panels. A name beside one can still reach under.
    // The centre may still be on its way to where it will rest.
    const at = camera.x === null ? origin : camera;
    const boxes = (seen.boxes || []).map((p) => ({ x0: p.x0 - at.x, x1: p.x1 - at.x, y0: p.y0 - at.y, y1: p.y1 - at.y }));
    taken.push(...boxes);
    const edge = { x0: 8 - at.x, x1: width - 8 - at.x, y0: 8 - at.y, y1: height - 8 - at.y };
    const list = [];
    const order = [...bodies.values()].sort(
      (a, b) => graph.neighborsOf(b.item.id).size - graph.neighborsOf(a.item.id).size
    );
    for (const body of order) {
      const label = body.label;
      if (!label || !filterMatch(body.item)) continue;
      const px = label.size || (isCompact(env) ? 10 : NAME);
      let max = Math.min(label.max ?? 170, 220);
      if (label.keep && !label.angle) {
        // A name in a list keeps its row. It ends where a button begins.
        const x = body.x + label.dx, sign = label.align === 'left' ? 1 : -1;
        for (const p of boxes) {
          if (p.y0 >= body.y + 7 || p.y1 <= body.y - 7) continue;
          const ahead = sign > 0 ? p.x0 - x : x - p.x1;
          if (ahead > 0) max = Math.min(max, ahead - 6);
        }
      }
      const text = fit(ctx, body.item.name || body.item.id, max, px);
      if (!text) continue;
      const w = widthOf(ctx, text, px);
      if (label.keep) {
        list.push({ body, text, px, w, keep: true, align: label.align, angle: label.angle || 0, dx: label.dx, dy: label.dy });
        continue;
      }
      const flip = label.align === 'left' ? 'right' : 'left';
      const spots = [
        label,
        { dx: 0, dy: body.r + 10, align: 'center' },
        { dx: 0, dy: -body.r - 10, align: 'center' },
        { dx: (flip === 'left' ? 1 : -1) * (body.r + 7), dy: 0, align: flip },
      ];
      for (const spot of spots) {
        const box = nameBox(body.x + spot.dx, body.y + spot.dy, w, spot.align);
        if (box.x0 < edge.x0 || box.x1 > edge.x1 || box.y0 < edge.y0 || box.y1 > edge.y1) continue;
        if (taken.some((other) => other.own !== body && overlaps(box, other))) continue;
        taken.push(box);
        list.push({ body, text, px, w, align: spot.align, angle: 0, dx: spot.dx, dy: spot.dy });
        break;
      }
    }
    return list;
  }

  /** Work out the spots once per arrangement. Returns whether names are still fading in. */
  function arrangeNames(env, hovered, step) {
    const { bundle } = env;
    if (move || scene.style.id === 'field') {
      labels = { key: '', list: [] };
      for (const body of bodies.values()) body.names = 0;
      return false;
    }
    const key = [seen.style, seen.room, seen.boxKey, bundle.inPlaceNeighbors.length, [...(bundle.activeFilters || [])].join(), bundle.focusedId].join('|');
    if (labels.key !== key) labels = { key, list: placeNames(env) };
    let fading = false;
    for (const { body } of labels.list) {
      if (body === hovered || body.names === 1) continue;
      body.names = Math.min(1, body.names + (reduced.matches ? 1 : step / 240));
      fading = true;
    }
    return fading;
  }

  function writeNames({ ctx, hovered }, alpha) {
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    let font = 0;
    for (const name of labels.list) {
      const { body } = name;
      if (body === hovered) continue;
      const show = 0.86 * body.glow * body.names * alpha;
      if (show < 0.02) continue;
      ctx.globalAlpha = show;
      if (font !== name.px) ctx.font = (font = name.px) + 'px ' + MONO;
      ctx.textAlign = name.align;
      if (name.angle) {
        ctx.save();
        ctx.translate(body.x + name.dx, body.y + name.dy);
        ctx.rotate(name.angle);
        ctx.fillText(name.text, 0, 0);
        ctx.restore();
      } else {
        const x = body.x + name.dx, y = body.y + name.dy;
        if (!name.keep) erase(ctx, nameBox(x, y, name.w, name.align).x0, y - 7, name.w + 6, 14, 0.8 * show);
        ctx.fillText(name.text, x, y);
      }
    }
  }

  // The neighbour under the pointer is always named in full.
  function writeHovered({ ctx, width, height, hovered }, alpha) {
    if (hovered.big < 0.05) return;
    const text = fit(ctx, hovered.item.name || hovered.item.id, Math.min(460, width - 40), 12);
    const w = widthOf(ctx, text, 12);
    const r = Math.max(hovered.r * 1.35, hovered.image ? 30 : 9);
    const side = hovered.label && !hovered.label.angle ? hovered.label.align : 'center';
    let x = side === 'left' ? hovered.x + r + 9 : side === 'right' ? hovered.x - r - 9 - w : hovered.x - w / 2;
    let y = side === 'center' ? hovered.y + r + 15 : hovered.y;
    x = clamp(x, 14 - origin.x, width - 14 - origin.x - w);
    y = clamp(y, 20 - origin.y, height - 20 - origin.y);
    erase(ctx, x - 6, y - 11, w + 12, 22, hovered.big * alpha);
    ctx.globalAlpha = hovered.big * alpha;
    ctx.font = '12px ' + MONO;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  // ---- pointer ---------------------------------------------------------------

  function hit(px, py) {
    if (!scene || current === 'field') return undefined;
    const x = (px - origin.x) / origin.zoom, y = (py - origin.y) / origin.zoom;
    let best = null, bestD = Infinity;
    for (const body of bodies.values()) {
      if (!body.show) continue;
      const d = Math.hypot(body.x - x, body.y - y);
      if (d <= Math.max(body.r + 2, touch.matches ? 24 : 16) && d < bestD) [best, bestD] = [body, d];
    }
    // Inside a drawn dot there is no doubt. Next to one, a name is closer.
    if (!best || bestD > best.r + 2) {
      let off = touch.matches ? 14 : 7;
      for (const { body, w, align, angle, dx, dy } of labels.list) {
        const lx = x - body.x - dx, ly = y - body.y - dy;
        const u = lx * Math.cos(angle) + ly * Math.sin(angle), v = -lx * Math.sin(angle) + ly * Math.cos(angle);
        const start = align === 'left' ? 0 : align === 'right' ? -w : -w / 2;
        if (u < start - 4 || u > start + w + 4 || Math.abs(v) > off) continue;
        off = Math.abs(v);
        best = body;
      }
    }
    return best ? { id: best.item.id, role: 'neighbor', item: best.item } : null;
  }

  window.ADAI_GRAPH_STYLE = { get: () => current, set, draw, hit };
})();
