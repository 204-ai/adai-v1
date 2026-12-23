/**
 * A(DAI) graph styles: the layout maths. Pure functions, no DOM.
 *
 * The centre of a neighbourhood stays on its own Field dot in every style, so
 * every position here is an offset from that centre. A layout answers one
 * question per neighbour: where does it sit, and which line leads to it.
 *
 *   layout({ items, links, room, focus, title, compact }) → { nodes, guides, lift? }
 *
 *   items   [{ name, edgeType, color, year, degree, image }], grouped by edgeType
 *   links   [[i, j], …] relations between two neighbours
 *   room    { l, r, t, b } free pixels on each side of the centre
 *   focus   radius of the drawn centre
 *   title   width of its name, written just below it
 *   nodes   [{ x, y, r, path, label }] in the order of `items`
 *   guides  [{ text, x, y, align, color }] headings, or { line } hairlines
 *   crown   on a phone, where the centre's name goes when the middle is full
 *   lift    height of an arc between two neighbours, per pixel of distance
 *
 * Every line has the same number of points in every style. That is what lets
 * the engine bend one drawing into the next instead of cutting between them.
 */
(() => {
  const POINTS = 33;
  const TAU = Math.PI * 2;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ---- lines ---------------------------------------------------------------

  function curve(at) {
    const path = new Float32Array(POINTS * 2);
    for (let i = 0; i < POINTS; i++) {
      const [x, y] = at(i / (POINTS - 1));
      path[i * 2] = x;
      path[i * 2 + 1] = y;
    }
    return path;
  }

  const straight = (x0, y0, x1, y1) => curve((t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);

  function bezier(x0, y0, x1, y1, x2, y2, x3, y3) {
    return curve((t) => {
      const u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3];
    });
  }

  // Right-angled run with rounded corners. Corners get most of the points:
  // evenly spaced ones would cut them off on a long line.
  function route(corners, radius = 8) {
    const stops = corners.filter(
      (p, i) => !i || Math.hypot(p[0] - corners[i - 1][0], p[1] - corners[i - 1][1]) > 0.5
    );
    if (stops.length === 1) stops.push(stops[0]);
    const turns = stops.length - 2;
    const each = turns ? Math.min(7, Math.floor((POINTS - 2) / turns)) : 0;
    const spare = POINTS - 2 - turns * each;
    const out = [stops[0]];
    for (let i = 1; i <= turns; i++) {
      const [ax, ay] = stops[i - 1], [bx, by] = stops[i], [cx, cy] = stops[i + 1];
      const before = Math.hypot(bx - ax, by - ay), after = Math.hypot(cx - bx, cy - by);
      const r = Math.min(radius, before / 2, after / 2);
      const p = [bx + ((ax - bx) / before) * r, by + ((ay - by) / before) * r];
      const q = [bx + ((cx - bx) / after) * r, by + ((cy - by) / after) * r];
      for (let k = 0; k < each; k++) {
        const t = each === 1 ? 0.5 : k / (each - 1), u = 1 - t;
        out.push([u * u * p[0] + 2 * u * t * bx + t * t * q[0], u * u * p[1] + 2 * u * t * by + t * t * q[1]]);
      }
    }
    const end = stops[stops.length - 1], from = out[out.length - 1];
    for (let k = 1; k <= spare; k++) {
      const t = k / (spare + 1);
      out.push([from[0] + (end[0] - from[0]) * t, from[1] + (end[1] - from[1]) * t]);
    }
    out.push(end);
    return curve((t) => out[Math.round(t * (POINTS - 1))]);
  }

  // ---- shared pieces -------------------------------------------------------

  /** Runs of one relationship type, with the index of each neighbour. */
  function groupsOf(items) {
    const byType = new Map();
    items.forEach((item, i) => {
      if (!byType.has(item.edgeType)) byType.set(item.edgeType, { type: item.edgeType, color: item.color, ids: [] });
      byType.get(item.edgeType).ids.push(i);
    });
    return [...byType.values()];
  }

  const heading = (group, count = group.ids.length) => group.type.replaceAll('_', ' ') + '  ' + count;

  // Monospace at 10 px, the size headings are drawn at.
  const headingWidth = (text) => text.length * 6.1;

  /** Drawn radius: works get their thumbnail, everything else stays a dot. */
  const size = (item, r, dot = 8) => (item.image ? r : Math.min(r, dot));

  /**
   * How far the drawing may reach on each side of the centre. Panels are
   * cut away one at a time, on whichever side loses the least area.
   */
  function roomFor(width, height, center, panels, margin = 24) {
    const box = { x0: margin, y0: margin, x1: width - margin, y1: height - margin };
    const gap = 14;
    // Never squeeze a side below this, even behind a very large panel.
    const least = { x: width * 0.2, y: height * 0.14 };
    for (const p of [...panels].sort((a, b) => area(b) - area(a))) {
      if (p.x1 <= box.x0 || p.x0 >= box.x1 || p.y1 <= box.y0 || p.y0 >= box.y1) continue;
      const w = box.x1 - box.x0, h = box.y1 - box.y0;
      const cuts = [
        { side: 'x0', to: p.x1 + gap, loss: (p.x1 + gap - box.x0) * h, ok: center.x - p.x1 - gap >= least.x },
        { side: 'x1', to: p.x0 - gap, loss: (box.x1 - p.x0 + gap) * h, ok: p.x0 - gap - center.x >= least.x },
        { side: 'y0', to: p.y1 + gap, loss: (p.y1 + gap - box.y0) * w, ok: center.y - p.y1 - gap >= least.y },
        { side: 'y1', to: p.y0 - gap, loss: (box.y1 - p.y0 + gap) * w, ok: p.y0 - gap - center.y >= least.y },
      ].filter((c) => c.ok);
      if (!cuts.length) continue;
      const cut = cuts.reduce((a, b) => (b.loss < a.loss ? b : a));
      box[cut.side] = cut.to;
    }
    return {
      l: Math.max(least.x, center.x - box.x0),
      r: Math.max(least.x, box.x1 - center.x),
      t: Math.max(least.y, center.y - box.y0),
      b: Math.max(least.y, box.y1 - center.y),
    };
  }
  const area = (p) => (p.x1 - p.x0) * (p.y1 - p.y0);

  /** Cut an ordered list in two, the first part as close to `share` of the weight as it gets. */
  function halve(list, weight, share = 0.5) {
    const total = list.reduce((n, x) => n + weight(x), 0);
    let best = 0, bestGap = Infinity, sum = 0;
    for (let i = 0; i <= list.length; i++) {
      const gap = Math.abs(total * share - sum);
      if (gap < bestGap) [best, bestGap] = [i, gap];
      if (i < list.length) sum += weight(list[i]);
    }
    return [list.slice(0, best), list.slice(best)];
  }

  // ---- Rings: one orbit per relationship ------------------------------------

  function rings({ items, room, focus, title, compact }) {
    const reach = Math.min(room.t, room.b, room.l, room.r) - (compact ? 14 : 26);
    // The first orbit clears the name under the centre.
    const first = Math.min(reach * 0.5, Math.max(focus + (compact ? 30 : 48), Math.hypot(title / 2 + 14, focus + 28)));
    const most = compact ? 15 : 24;
    // Fewest first: the long relationships need the longest orbit.
    const groups = groupsOf(items).sort((a, b) => a.ids.length - b.ids.length);

    // Give every type at least one orbit. Split the crowded ones until the
    // tightest orbit holds, or until orbits would touch.
    const laps = groups.map(() => 1);
    const plan = () => {
      const count = laps.reduce((a, b) => a + b, 0);
      const step = count > 1 ? (reach - first) / (count - 1) : 0;
      let at = 0;
      const out = [];
      groups.forEach((group, g) => {
        const radii = Array.from({ length: laps[g] }, () => (count > 1 ? first + step * at++ : (first + reach) / 2));
        const gap = headingWidth(heading(group)) + 18;
        const lengths = radii.map((r, i) => TAU * r - (i === laps[g] - 1 ? Math.min(gap, r * 2.6) : 0));
        const total = lengths.reduce((a, b) => a + b, 0);
        out.push({ group, radii, lengths, gap, pitch: total / group.ids.length });
      });
      return { out, step: count > 1 ? step : reach - first };
    };
    let best = plan();
    for (;;) {
      const tight = best.out.reduce((m, o, i) => (o.pitch < best.out[m].pitch ? i : m), 0);
      const now = Math.min(best.out[tight].pitch, best.step);
      if (now >= most * 2 || best.out[tight].group.ids.length <= laps[tight]) break;
      laps[tight]++;
      const next = plan();
      if (Math.min(next.step, ...next.out.map((o) => o.pitch)) <= now) {
        laps[tight]--;
        break;
      }
      best = next;
    }

    const nodes = [], guides = [];
    for (const { group, radii, lengths, gap, pitch } of best.out) {
      const r = clamp(Math.min(pitch, best.step) / 2 - 3, 4.5, most);
      const total = lengths.reduce((a, b) => a + b, 0);
      let used = 0, filled = 0;
      radii.forEach((radius, lap) => {
        filled += lengths[lap];
        const last = lap === radii.length - 1;
        const share = last ? group.ids.length - used : Math.round((group.ids.length * filled) / total) - used;
        const open = last ? Math.min(gap / radius, 2.6) : 0;
        const slot = (TAU - open) / Math.max(1, share);
        const start = -Math.PI / 2 + open / 2;
        for (let k = 0; k < share; k++) {
          const i = group.ids[used + k];
          const angle = start + (k + 0.5) * slot;
          const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
          const right = x >= 0;
          const drawn = size(items[i], r);
          nodes[i] = {
            x, y, r: drawn,
            // The thread to a neighbour becomes its share of the orbit.
            path: curve((t) => {
              const a = angle + (t - 0.5) * slot;
              return [Math.cos(a) * radius, Math.sin(a) * radius];
            }),
            label: { dx: right ? drawn + 7 : -drawn - 7, dy: 0, align: right ? 'left' : 'right' },
          };
        }
        used += share;
        if (last) guides.push({ text: heading(group), x: 0, y: -radius, align: 'center', color: group.color });
      });
    }
    return { nodes, guides };
  }

  // ---- Tree: every name, on branches by relationship -------------------------

  function tree({ items, room, focus, title, compact }) {
    const groups = groupsOf(items);
    const rows = (g) => g.ids.length + 1.4;
    let [left, right] = halve(groups, rows);
    // One relationship can outweigh all the others. Let it continue on the
    // other side instead of squeezing its names into half the screen.
    const weigh = (side) => side.reduce((n, g) => n + rows(g), 0);
    const heavy = weigh(left) > weigh(right) ? left : right;
    const light = heavy === left ? right : left;
    const move = Math.floor((weigh(heavy) - weigh(light) - 1.4) / 2);
    if (move >= 3 && heavy.length) {
      const at = heavy === left ? heavy.length - 1 : 0;
      const big = heavy[at];
      if (big.ids.length > move + 2) {
        const keep = big.ids.length - move;
        const [a, b] = [big.ids.slice(0, keep), big.ids.slice(keep)];
        const more = { ...big, ids: heavy === left ? b : a, count: big.ids.length };
        heavy[at] = { ...big, ids: heavy === left ? a : b, count: big.ids.length };
        if (heavy === left) light.unshift(more);
        else light.push(more);
      }
    }

    const nodes = [], guides = [];
    const usable = Math.min(room.t, room.b);
    const step = clamp((usable * 2) / Math.max(1, weigh(left), weigh(right)), 9, compact ? 24 : 26);
    const r = clamp(step / 2 - 1.5, 3.2, 11);
    const twig = compact ? 12 : 26;
    for (const [side, sign] of [[left, -1], [right, 1]]) {
      const reach = sign < 0 ? room.l : room.r;
      let y = (-weigh(side) * step) / 2 + step * 0.7;
      const branches = side.map((group) => {
        const top = y;
        y += step * rows(group);
        return { group, top };
      });
      // Branches that travel furthest turn first, so no two lines cross.
      const order = [...branches].sort((a, b) => Math.abs(b.top) - Math.abs(a.top));
      const lane = Math.min(compact ? 3 : 6, 30 / Math.max(1, side.length));
      const trunk = compact ? focus + 8 : Math.max(focus + 40, title / 2 + 14);
      branches.forEach((branch, b) => {
        const { group, top } = branch;
        const x1 = sign * (trunk + order.indexOf(branch) * lane);
        const x2 = sign * (trunk + side.length * lane + (compact ? 6 : 34));
        const x3 = x2 + sign * twig;
        const leave = clamp((b - (side.length - 1) / 2) * 4, -focus * 0.6, focus * 0.6);
        const text = heading(group, group.count);
        guides.push({ text, x: x2 + sign * 6, y: top, align: sign < 0 ? 'right' : 'left', color: group.color, bare: true });
        group.ids.forEach((i, k) => {
          const at = top + step * (k + 1);
          const drawn = size(items[i], r, 5);
          nodes[i] = {
            x: x3, y: at, r: drawn,
            path: route([[0, leave], [x1, leave], [x1, top], [x2, top], [x2, at], [x3, at]], Math.min(9, step / 2)),
            label: {
              dx: sign * (r + 7), dy: 0, align: sign < 0 ? 'right' : 'left',
              max: reach - Math.abs(x3) - r - 9, keep: true, size: step < 12 ? 9 : null,
            },
          };
        });
      });
    }
    const top = Math.min(...guides.map((g) => g.y), 0);
    return { nodes, guides, crown: compact ? top - 26 : null };
  }

  // ---- Years: dated works on an axis, everything undated listed below --------

  /** The first plausible year in a free-text date ("c.1974", "2013–2017"). */
  function yearOf(text) {
    const m = /(?:^|\D)(1[4-9]\d\d|20\d\d)(?!\d)/.exec(String(text ?? ''));
    return m ? Number(m[1]) : null;
  }

  /** Join neighbouring years until at most `limit` columns are left. */
  function spans(years, limit) {
    const out = [...new Set(years)].sort((a, b) => a - b).map((y) => ({ from: y, to: y }));
    while (out.length > Math.max(1, limit)) {
      let at = 0;
      for (let i = 1; i < out.length - 1; i++) {
        if (out[i + 1].to - out[i].from < out[at + 1].to - out[at].from) at = i;
      }
      out[at].to = out[at + 1].to;
      out.splice(at + 1, 1);
    }
    return out;
  }

  const spanLabel = ({ from, to }) =>
    from === to ? String(from) : from + '–' + (Math.floor(from / 100) === Math.floor(to / 100) ? String(to).slice(2) : to);

  function timeline({ items, room, focus, compact }) {
    const years = items.map((item) => yearOf(item.year));
    const dated = years.filter((y) => y !== null);
    const nodes = [], guides = [];
    const gap = focus + (compact ? 16 : 34);
    const wide = { l: room.l - gap, r: room.r - gap };

    if (dated.length) {
      const high = room.t - (compact ? 16 : 30);
      const share = wide.l / (wide.l + wide.r);
      const most = spans(dated, Math.floor((wide.l + wide.r) / (compact ? 40 : 46))).length;
      const measure = (step, limit) => {
        const rows = Math.max(1, Math.floor(high / step));
        const columns = spans(dated, limit).map((span) => {
          const ids = items.flatMap((_, i) => (years[i] !== null && years[i] >= span.from && years[i] <= span.to ? [i] : []));
          const across = Math.ceil(ids.length / rows);
          return { ...span, ids, across, width: Math.max(across * step, spanLabel(span).length * 6.2) + 10 };
        });
        const need = (side) => side.reduce((n, c) => n + c.width, 0);
        const [before, after] = halve(columns, (c) => c.width, share);
        return { step, rows, before, after, fits: need(before) <= wide.l && need(after) <= wide.r };
      };
      // Largest thumbnail at which both halves fit beside the centre. Joining a
      // few neighbouring years is better than shrinking the works to specks.
      let fit;
      search: for (let step = compact ? 30 : 46; step >= 9; step--) {
        for (let limit = most; limit >= Math.max(1, Math.floor(most * 0.6)); limit--) {
          fit = measure(step, limit);
          if (fit.fits) break search;
        }
      }
      const { step, rows, before, after } = fit;
      const place = (side, sign, reach) => {
        const need = side.reduce((n, c) => n + c.width, 0);
        const loose = side.length ? clamp((reach - need) / side.length, 0, compact ? 12 : 44) : 0;
        let x = gap;
        for (const c of sign < 0 ? [...side].reverse() : side) {
          const middle = sign * (x + (c.width + loose) / 2);
          x += c.width + loose;
          guides.push({ text: spanLabel(c), x: middle, y: 13, align: 'center', color: null, bare: true });
          c.ids.forEach((i, k) => {
            const col = Math.floor(k / rows), row = k % rows;
            const nx = middle + (col - (c.across - 1) / 2) * step;
            const ny = -(row + 0.75) * step;
            const drawn = size(items[i], step / 2 - 2);
            nodes[i] = {
              x: nx, y: ny, r: drawn,
              path: route([[0, 0], [nx, 0], [nx, ny]], 6),
              label: { dx: 0, dy: -drawn - 9, align: 'center' },
            };
          });
        }
        return sign * x;
      };
      const start = place(before, -1, wide.l), end = place(after, 1, wide.r);
      guides.push({ line: straight(Math.min(start, -gap), 0, Math.max(end, gap), 0) });
    }

    // No date on record: a plain list, by relationship, on the other side of
    // the axis. With no dates at all the lists use both sides.
    const rest = groupsOf(items)
      .map((g) => ({ ...g, ids: g.ids.filter((i) => years[i] === null) }))
      .filter((g) => g.ids.length);
    if (rest.length) {
      // Fill columns of `tall` rows. A list that runs on into the next column
      // takes its heading with it, and no heading is left alone at the bottom.
      const pour = (tall) => {
        const out = [[]];
        for (const group of rest) {
          group.ids.forEach((i, k) => {
            const full = out[out.length - 1].length + (k ? 1 : 2) > tall;
            if (full && out[out.length - 1].length) out.push([]);
            const col = out[out.length - 1];
            if (!k || !col.length) col.push({ group });
            col.push({ i });
          });
        }
        return out;
      };
      const both = !dated.length;
      const top = focus + (compact ? 44 : 50);
      const width = room.l + room.r;
      const sides = both ? 2 : 1;
      let step = compact ? 19 : 22, columns, deep;
      const tight = compact ? 118 : 150;
      for (; ; step--) {
        deep = Math.max(2, Math.floor((Math.min(room.b, both ? room.t : room.b) - top) / step));
        columns = Math.ceil(pour(deep).length / sides);
        if (columns * tight <= width || step <= 10) break;
      }
      // Then as short as that number of columns allows.
      let tall = Math.min(deep, 4);
      while (tall < deep && Math.ceil(pour(tall).length / sides) > columns) tall++;
      const poured = pour(tall);
      const across = Math.min(compact ? 190 : 250, width / columns);
      const place = (list, sign) => {
        const shift = clamp(0, -room.l + (across * list.length) / 2, room.r - (across * list.length) / 2);
        list.forEach((lines, col) => lines.forEach((row, line) => {
          const x = shift + (col - list.length / 2) * across + 12;
          // A list above the axis still reads downward.
          const at = sign < 0 ? -(top + (tall - 1 - line) * step) : top + line * step;
          if (row.group) {
            guides.push({ text: heading(row.group), x: x - 5, y: at, align: 'left', color: row.group.color, bare: true });
            return;
          }
          const drawn = size(items[row.i], step / 2 - 2, 5);
          const bus = sign * (top - (compact ? 14 : 18));
          nodes[row.i] = {
            x, y: at, r: drawn,
            path: route([[0, 0], [0, bus], [x - 12, bus], [x - 12, at], [x, at]], 6),
            label: { dx: step / 2 + 5, dy: 0, align: 'left', max: across - step - 14, keep: true, size: step < 12 ? 9 : null },
          };
        }));
      };
      const upper = both ? Math.floor(poured.length / 2) : 0;
      if (upper) place(poured.slice(0, upper), -1);
      place(poured.slice(upper), 1);
      if (both) guides.push({ text: 'NO DATED WORKS', x: gap, y: 0, align: 'left', color: null, bare: true });
    }
    return { nodes, guides };
  }

  // ---- Arcs: one line of names, and who knows whom -----------------------------

  function arcs({ items, room, focus, title, compact }) {
    const nodes = [], guides = [];
    const gap = compact ? focus + 8 : Math.max(focus + 26, title / 2 + 4);
    const order = groupsOf(items).flatMap((g) => g.ids);
    const spread = (end) => {
      const cut = Math.round((order.length * (room.l - gap)) / (room.l + end - 2 * gap));
      const left = order.slice(0, cut).reverse(), right = order.slice(cut);
      const pitch = Math.min(
        compact ? 26 : 48,
        (room.l - gap) / Math.max(1, left.length),
        (end - gap) / Math.max(1, right.length)
      );
      return { left, right, pitch };
    };
    // Slanted names lean out to the right, so the line stops short of the edge.
    // Closer together than a line of type they hang straight down instead.
    const tail = compact ? 40 : 84;
    let plan = spread(room.r - tail);
    const slanted = plan.pitch >= 15;
    if (!slanted) plan = spread(room.r);
    const { left, right, pitch } = plan;
    const reach = Math.max(left.length, right.length) * pitch + gap;
    const high = Math.min(room.t - (compact ? 12 : 20), reach / 2 + 30);
    const r = clamp(pitch / 2 - 2.5, 2.6, 15);
    const angle = slanted ? Math.PI / 3 : Math.PI / 2;
    const max = Math.min(180, (room.b - r - 16) / Math.sin(angle));
    const arch = (x0, x1, top) =>
      curve((t) => [
        (x0 + x1) / 2 - (Math.cos(Math.PI * t) * (x1 - x0)) / 2,
        -Math.sin(Math.PI * t) * top,
      ]);
    for (const [side, sign] of [[left, -1], [right, 1]]) {
      side.forEach((i, k) => {
        const x = sign * (gap + (k + 0.5) * pitch);
        const drawn = size(items[i], r, 6);
        nodes[i] = {
          x, y: 0, r: drawn,
          path: arch(0, x, (Math.abs(x) / reach) * high),
          label: { dx: 0, dy: r + 8, align: 'left', angle, max: slanted ? Math.min(max, (room.r - x) / Math.cos(angle)) : max, keep: true, size: pitch < 11 ? 9 : null },
        };
        const next = side[k + 1];
        if (next === undefined || items[next].edgeType !== items[i].edgeType) {
          // Name each run at the crown of its outermost arc.
          const all = items.filter((other) => other.edgeType === items[i].edgeType).length;
          const text = heading({ type: items[i].edgeType, ids: [] }, all), top = (Math.abs(x) / reach) * high;
          if (top < focus + 26) return;
          // Slide along the arc when a neighbouring heading already sits there.
          for (const t of [0.5, 0.36, 0.64, 0.26, 0.74]) {
            const at = { x: x / 2 - (Math.cos(Math.PI * t) * x) / 2, y: -Math.sin(Math.PI * t) * top };
            const clear = guides.every((g) => Math.abs(g.y - at.y) > 17 || Math.abs(g.x - at.x) > headingWidth(g.text + text) / 2 + 14);
            if (!clear) continue;
            guides.push({ text, ...at, align: 'center', color: items[i].color });
            break;
          }
        }
      });
    }
    // Height of an arc between two neighbours, per pixel of distance.
    return { nodes, guides, lift: (high / reach) * 0.5, crown: compact ? -high - 24 : null };
  }

  // ---- Clusters: how much of what -----------------------------------------------

  function clusters({ items, room, focus, title, compact }) {
    const groups = groupsOf(items).sort((a, b) => b.ids.length - a.ids.length);
    const nodes = [], guides = [];
    const inner = focus + (compact ? 26 : 50);
    let packs, pitch;
    for (pitch = compact ? 46 : 62; pitch > 11; pitch -= 1.5) {
      packs = arrange(pitch);
      if (packs) break;
    }
    if (!packs) packs = arrange(pitch, true);

    // Set the packs around the centre, largest first, then push them apart.
    function arrange(step, force = false) {
      const list = groups.map((group) => {
        const r = step * (0.5 + 0.56 * Math.sqrt(group.ids.length - 1));
        return { group, r, w: Math.max(r, headingWidth(heading(group)) / 2) + 8, h: r + 16 };
      });
      let angle = groups.length === 2 ? 0 : -0.4;
      const around = list.reduce((n, p) => n + p.r + 30, 0);
      list.forEach((p, k) => {
        if (k) angle += (Math.PI * (list[k - 1].r + p.r + 60)) / around;
        const side = groups.length === 1 ? 0 : angle;
        p.x = Math.cos(side) * (inner + p.r) * 1.25;
        p.y = Math.sin(side) * (inner + p.r);
      });
      for (let round = 0; round < 260; round++) {
        let worst = 0;
        for (const p of list) {
          p.x *= 0.995;
          p.y *= 0.995;
        }
        for (let a = 0; a < list.length; a++) {
          const p = list[a];
          const d = Math.hypot(p.x, p.y) || 1, clear = inner + p.r - d;
          if (clear > 0) {
            p.x += (p.x / d) * clear;
            p.y += (p.y / d) * clear;
            worst = Math.max(worst, clear);
          }
          for (let b = a + 1; b < list.length; b++) {
            const q = list[b];
            const ox = p.w + q.w - Math.abs(p.x - q.x), oy = p.h + q.h - Math.abs(p.y - q.y);
            if (ox <= 0 || oy <= 0) continue;
            worst = Math.max(worst, Math.min(ox, oy));
            if (ox < oy) {
              const s = p.x < q.x ? -ox / 2 : ox / 2;
              p.x += s;
              q.x -= s;
            } else {
              const s = p.y < q.y ? -oy / 2 : oy / 2;
              p.y += s;
              q.y -= s;
            }
          }
          // The centre's own name keeps its place.
          const name = focus + 17, low = p.h + 12 - Math.abs(p.y - name), wide = p.w + title / 2 - Math.abs(p.x);
          if (low > 0 && wide > 0) {
            if (low < wide) p.y += p.y < name ? -low : low;
            else p.x += p.x < 0 ? -wide : wide;
            worst = Math.max(worst, Math.min(low, wide));
          }
          for (const [key, half, lo, hi] of [['x', p.w, -room.l, room.r], ['y', p.h, -room.t, room.b]]) {
            if (half * 2 > hi - lo) worst = Math.max(worst, half * 2 - hi + lo);
            else p[key] = clamp(p[key], lo + half, hi - half);
          }
        }
        if (worst < 1.5) return list;
      }
      return force ? list : null;
    }

    const r = clamp(pitch / 2 - 3, 4, 26);
    for (const p of packs) {
      const d = Math.hypot(p.x, p.y) || 1;
      const ux = p.x / d, uy = p.y / d;
      p.group.ids.forEach((i, k) => {
        const spread = p.group.ids.length === 1 ? 0 : pitch * 0.56 * Math.sqrt(k + 0.35);
        const x = p.x + Math.cos(k * GOLDEN) * spread, y = p.y + Math.sin(k * GOLDEN) * spread;
        // A handful of names points away from the centre, a crowd out of itself.
        const right = p.group.ids.length < 7 ? p.x >= 0 : x >= p.x;
        const drawn = size(items[i], r);
        nodes[i] = {
          x, y, r: drawn,
          // One stem per relationship. It opens where the cluster begins.
          path: bezier(0, 0, p.x * 0.45, p.y * 0.45, p.x - ux * p.r * 1.05, p.y - uy * p.r * 1.05, x, y),
          label: { dx: right ? drawn + 7 : -drawn - 7, dy: 0, align: right ? 'left' : 'right' },
        };
      });
      guides.push({ text: heading(p.group), x: p.x, y: p.y - p.r - 11, align: 'center', color: p.group.color });
    }
    return { nodes, guides };
  }

  // ---- Constellation: neighbours that share a relation draw together ------------

  function constellation({ items, links, room, focus, title, compact }) {
    const n = items.length;
    const wide = Math.min(room.l, room.r) - (compact ? 22 : 90), high = Math.min(room.t, room.b) - 22;
    const inner = focus + (compact ? 26 : 46);
    const near = clamp(Math.sqrt((4 * wide * high) / Math.max(1, n)) * 0.62, 16, 96);
    const p = items.map((_, i) => {
      const angle = (i / n) * TAU - Math.PI / 2, d = 0.62 + 0.3 * ((i * 0.618) % 1);
      return { x: Math.cos(angle) * wide * d, y: Math.sin(angle) * high * d };
    });
    const degree = items.map(() => 0);
    for (const [a, b] of links) {
      degree[a]++;
      degree[b]++;
    }
    // A hub needs a longer reach, or its neighbours pile up around it.
    const rest = links.map(([a, b]) => near * (0.9 + 0.25 * Math.sqrt(Math.max(degree[a], degree[b]))));
    const ROUNDS = 240;
    for (let round = 0; round < ROUNDS; round++) {
      const heat = 1 - round / ROUNDS;
      const move = p.map(() => [0, 0]);
      links.forEach(([a, b], k) => {
        const dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, d = Math.hypot(dx, dy) || 1;
        const pull = ((d - rest[k]) / d) * 0.11;
        // A hub should gather its neighbours without being torn by them.
        move[a][0] += (dx * pull) / Math.sqrt(degree[a]);
        move[a][1] += (dy * pull) / Math.sqrt(degree[a]);
        move[b][0] -= (dx * pull) / Math.sqrt(degree[b]);
        move[b][1] -= (dy * pull) / Math.sqrt(degree[b]);
      });
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          let dx = p[b].x - p[a].x, dy = p[b].y - p[a].y;
          let d = Math.hypot(dx, dy);
          if (d < 0.01) [dx, dy, d] = [Math.cos(a * GOLDEN), Math.sin(a * GOLDEN), 1];
          if (d > near * 2.4) continue;
          const push = ((near * near) / (d * d)) * 0.9 * (0.35 + heat);
          move[a][0] -= (dx / d) * push * 3;
          move[a][1] -= (dy / d) * push * 3;
          move[b][0] += (dx / d) * push * 3;
          move[b][1] += (dy / d) * push * 3;
        }
      }
      p.forEach((q, i) => {
        const limit = 3 + 22 * heat;
        const m = Math.hypot(...move[i]) || 1, s = Math.min(1, limit / m);
        q.x += move[i][0] * s;
        q.y += move[i][1] * s;
        // Unrelated neighbours drift to the rim and leave the middle to the rest.
        if (!degree[i]) {
          const e = Math.hypot(q.x / wide, q.y / high) || 1;
          q.x += (q.x / e - q.x) * 0.03;
          q.y += (q.y / e - q.y) * 0.03;
        }
        const e = Math.hypot(q.x / wide, q.y / high);
        if (e > 1) {
          q.x /= e;
          q.y /= e;
        }
        const d = Math.hypot(q.x, q.y) || 1;
        if (d < inner) {
          q.x *= inner / d;
          q.y *= inner / d;
        }
        // Leave the name under the centre free.
        if (q.y > 0 && q.y < focus + 44 && Math.abs(q.x) < title / 2 + 16) q.x = (q.x < 0 ? -1 : 1) * (title / 2 + 16);
      });
    }
    for (let round = 0; round < 30; round++) {
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          const dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, d = Math.hypot(dx, dy) || 1, over = near * 0.62 - d;
          if (over <= 0) continue;
          p[a].x -= (dx / d) * over * 0.5;
          p[a].y -= (dy / d) * over * 0.5;
          p[b].x += (dx / d) * over * 0.5;
          p[b].y += (dy / d) * over * 0.5;
        }
      }
    }
    const most = compact ? 13 : 20;
    return {
      nodes: p.map(({ x, y }, i) => {
        // The better connected a star is here, the brighter it burns.
        const r = clamp(Math.min(near * 0.3, 7 + 2.4 * Math.sqrt(degree[i])), 5, most);
        const drawn = size(items[i], r, 4 + Math.min(7, 1.6 * Math.sqrt(degree[i])));
        const right = x >= 0;
        return {
          x, y, r: drawn, path: straight(0, 0, x, y),
          label: { dx: right ? drawn + 7 : -drawn - 7, dy: 0, align: right ? 'left' : 'right' },
        };
      }),
      guides: [],
    };
  }

  window.ADAI_GRAPH_LAYOUTS = {
    POINTS, rings, tree, timeline, arcs, clusters, constellation,
    roomFor, yearOf, spans, spanLabel, halve, route, bezier, straight, groupsOf,
  };
})();
