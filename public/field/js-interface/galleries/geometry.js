// Pure layout maths for the gallery formations. No DOM: ratios and a box in,
// frames out. Works are never cropped or tilted, so every frame keeps its
// work's own proportions and a transition can read it as it stands.
//
// arrange(id, input) → { frames, height, captions, labels }
//   input    ratios (w/h), W, H (the room on screen), gap, narrow, index,
//            mate, years (number | null), tones (0–1 | null),
//            captionHeight(i, width)
//   frames   one { x, y, w, h, z? } per work, in the works' own order
//   captions one { x, y, w, align? } per work, or null where none is shown
//   labels   [{ text, x, y, w }] (years)
//   order    the reading order, where it is not the works' own
(() => {
  const contain = (ratio, w, h) => ({ w: Math.min(w, h * ratio), h: Math.min(w / ratio, h) });
  const LINE = 34; // a single caption line and the space above it

  // Largest value in (0, max] that still fits. `fits` must be monotonic.
  function largest(max, fits, steps = 22) {
    if (fits(max)) return max;
    let low = 0,
      high = max;
    for (let i = 0; i < steps; i++) {
      const mid = (low + high) / 2;
      if (fits(mid)) low = mid;
      else high = mid;
    }
    return low;
  }

  // Split a sequence into runs with sums as even as possible (order kept).
  // Each call of the returned function gives the split into one more run,
  // built on the one before it.
  function partitions(values) {
    const n = values.length;
    const sums = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + values[i];
    let cost = sums;
    const cuts = [];
    let row = 0;
    return () => {
      if (row) {
        const next = new Float64Array(n + 1).fill(Infinity);
        const from = new Int32Array(n + 1);
        for (let end = row + 1; end <= n; end++)
          for (let start = row; start < end; start++) {
            // The last run only gets shorter from here, the others only worse.
            const before = cost[start],
              last = sums[end] - sums[start];
            const c = before > last ? before : last;
            if (c < next[end]) {
              next[end] = c;
              from[end] = start;
            }
            if (before >= last) break;
          }
        cuts.push(from);
        cost = next;
      }
      row++;
      const runs = [];
      let end = n;
      for (let r = cuts.length - 1; r >= 0; r--) {
        runs.unshift([cuts[r][end], end]);
        end = cuts[r][end];
      }
      runs.unshift([0, end]);
      return runs;
    };
  }

  // Flush rows that fill W × H as fully as they can without exceeding it.
  function flush(ratios, W, H, gap) {
    const n = ratios.length;
    let best = null;
    const split = partitions(ratios);
    for (let k = 1; k <= n; k++) {
      const runs = split();
      const heights = runs.map(([a, b]) => {
        const sum = ratios.slice(a, b).reduce((s, r) => s + r, 0);
        return (W - gap * (b - a - 1)) / sum;
      });
      // Too many works for this few rows: the gaps alone are wider than W.
      if (heights.some((h) => h <= 0)) continue;
      const total = heights.reduce((s, h) => s + h, 0) + gap * (k - 1);
      const scale = Math.min(1, (H - gap * (k - 1)) / (total - gap * (k - 1)));
      if (scale <= 0) break;
      const area = heights.reduce((s, h) => s + h * h * scale * scale, 0);
      // Prefer rows that reach both edges, then rows of similar height.
      const spread = Math.max(...heights) / Math.min(...heights);
      const score = scale * Math.min(1, total / H) - 0.03 * (spread - 1);
      if (!best || score > best.score) best = { runs, heights, scale, score, area };
      if (total > H * 2.5) break;
    }
    const frames = [];
    let y = 0;
    best.runs.forEach(([a, b], row) => {
      const h = best.heights[row] * best.scale;
      let x = 0;
      for (let i = a; i < b; i++) {
        frames.push({ x, y, w: ratios[i] * h, h });
        x += ratios[i] * h + gap;
      }
      y += h + gap;
    });
    return { frames, height: y - gap };
  }

  const none = (n) => new Array(n).fill(null);
  function currentCaption(n, index, caption) {
    const captions = none(n);
    captions[index] = caption;
    return captions;
  }

  // Equal columns, each work placed in the shortest one.
  function columns({ ratios, W, H, gap, narrow, captionHeight }) {
    const n = ratios.length;
    const count = Math.min(n, narrow ? 2 : Math.max(2, Math.min(6, Math.round(W / 270))));
    const colW = Math.min((W - gap * (count - 1)) / count, n <= count && !narrow ? 460 : Infinity);
    const foot = new Array(count).fill(0);
    const captions = [];
    const frames = ratios.map((ratio, i) => {
      const { w, h } = contain(ratio, colW, H);
      let c = 0;
      for (let j = 1; j < count; j++) if (foot[j] < foot[c] - 1) c = j;
      const x = c * (colW + gap),
        y = foot[c];
      captions.push({ x, y: y + h + 8, w: colW });
      foot[c] = y + h + 8 + captionHeight(i, colW) + gap * 1.6;
      return { x, y, w, h };
    });
    return { frames, height: Math.max(...foot) - gap * 1.6, captions, labels: [] };
  }

  // The whole body of work in one screen: the largest cell at which every
  // work fits, all standing on their row's baseline.
  function cells(ratios, W, H, gap, minimum) {
    const n = ratios.length;
    let best = null;
    for (let c = 1; c <= n; c++) {
      const rows = Math.ceil(n / c);
      const w = (W - gap * (c - 1)) / c;
      if (w <= 0) break;
      const h = Math.max(minimum, (H - gap * (rows - 1)) / rows);
      const total = h * rows + gap * (rows - 1);
      let area = 0;
      for (const r of ratios) {
        const f = contain(r, w, h);
        area += Math.sqrt(f.w * f.h);
      }
      const score = area * (total > H + 1 ? 0.5 * (H / total) : 1);
      if (!best || score > best.score) best = { c, w, h, rows, score };
    }
    return best;
  }

  function contact({ ratios, W, H, gap, narrow, index }) {
    const n = ratios.length;
    const g = Math.max(8, gap * 0.8);
    const cell = cells(ratios, W, H - LINE, g, narrow ? 62 : 54);
    // A short row of wide works should not float in tall empty cells.
    const heights = [];
    ratios.forEach((r, i) => {
      const row = Math.floor(i / cell.c);
      heights[row] = Math.max(heights[row] || 0, contain(r, cell.w, cell.h).h);
    });
    const tops = [];
    let y = 0;
    for (const h of heights) {
      tops.push(y);
      y += h + g;
    }
    const frames = ratios.map((r, i) => {
      const row = Math.floor(i / cell.c);
      const f = contain(r, cell.w, cell.h);
      return { x: (i % cell.c) * (cell.w + g), y: tops[row] + heights[row] - f.h, ...f };
    });
    const height = y - g + LINE;
    return {
      frames,
      height,
      captions: currentCaption(n, index, { x: 0, y: height - LINE + 12, w: W }),
      labels: [],
    };
  }

  // One work large; the rest hold together beside or below it, flush.
  function lead({ ratios, W, H, gap, narrow, index }) {
    const n = ratios.length;
    const others = [...ratios.keys()].filter((i) => i !== index);
    const frames = [];
    if (n === 1) {
      const f = contain(ratios[0], W, H - LINE);
      return { frames: [{ x: 0, y: 0, ...f }], height: f.h + LINE, captions: [{ x: 0, y: f.h + 10, w: W }], labels: [] };
    }
    const g = Math.max(6, gap * 0.6);
    const rest = others.map((i) => ratios[i]);
    // On an upright screen the works go below, where they get the full width.
    if (narrow || W < H * 1.2) {
      const f = contain(ratios[index], W, H * 0.62);
      frames[index] = { x: 0, y: 0, ...f };
      const top = f.h + LINE + 8;
      // Keep the works below large enough to tap; the page can scroll.
      const packed = flush(rest, W, narrow ? Math.max(H - top, Math.ceil(others.length / 4) * 84) : (H - top) * 1.35, g);
      others.forEach((i, k) => {
        frames[i] = { ...packed.frames[k], y: packed.frames[k].y + top };
      });
      return {
        frames,
        height: top + packed.height,
        captions: currentCaption(n, index, { x: 0, y: f.h + 10, w: W }),
        labels: [],
      };
    }
    const share = others.length < 5 ? 0.7 : 0.58;
    const f = contain(ratios[index], W * share, H - LINE);
    frames[index] = { x: 0, y: 0, ...f };
    const left = f.w + gap * 1.6;
    const packed = flush(rest, W - left, H - LINE, g);
    others.forEach((i, k) => {
      frames[i] = { ...packed.frames[k], x: packed.frames[k].x + left };
    });
    return {
      frames,
      height: Math.max(f.h, packed.height) + LINE,
      captions: currentCaption(n, index, { x: 0, y: Math.max(f.h, H - LINE < f.h + 30 ? H - LINE : 0) + 10, w: f.h > H - LINE - 24 ? W : Math.max(f.w, 260) }),
      labels: [],
    };
  }

  // One line at eye level. The selected work stands at full height in the
  // middle and its neighbours wait at about a third of that. The line is a
  // loop: half the works wait on each side, whichever one is selected.
  function strip({ ratios, W, H, gap, narrow, index }) {
    const n = ratios.length;
    const tall = H - LINE;
    const small = tall * (narrow ? 0.3 : 0.38);
    const large = (i) => contain(ratios[i], W * (narrow ? 0.8 : 0.62), tall);
    const size = (i) => contain(ratios[i], small * 1.8, small);
    const main = large(index);
    // As high as the tallest work will need, so the page below stays still
    // while the line moves.
    const stage = Math.max(...ratios.map((_, i) => large(i).h), n > 1 ? small : 0);
    const eye = stage / 2;
    const frames = [];
    frames[index] = { x: (W - main.w) / 2, y: eye - main.h / 2, ...main };
    const ahead = Math.floor(n / 2);
    let x = frames[index].x + main.w + gap * 2;
    for (let k = 1; k <= ahead; k++) {
      const i = (index + k) % n;
      const f = size(i);
      frames[i] = { x, y: eye - f.h / 2, ...f };
      x += f.w + gap;
    }
    x = frames[index].x - gap * 2;
    for (let k = 1; k < n - ahead; k++) {
      const i = (index - k + n) % n;
      const f = size(i);
      frames[i] = { x: x - f.w, y: eye - f.h / 2, ...f };
      x -= f.w + gap;
    }
    const foot = eye + Math.max(main.h, n > 1 ? small : 0) / 2;
    return {
      frames,
      height: stage + LINE,
      captions: currentCaption(n, index, { x: 0, y: foot + 12, w: W, align: 'center' }),
      labels: [],
    };
  }

  // Works stand one behind the other, each a step further up, to the right
  // and back. The pictures in the queue stay readable along two edges.
  function depth({ ratios, W, H, narrow, index }) {
    const n = ratios.length;
    const shown = Math.min(n, narrow ? 5 : 8);
    const back = shown - 1;
    const shrink = 0.9;
    const room = H - LINE;
    const rise = back ? Math.min((room * 0.3) / back, 44) : 0;
    const first = (i) => contain(ratios[i], W * (narrow ? 0.8 : 0.54), room - rise * back);
    const front = first(index);
    const side = Math.sqrt(front.w * front.h);
    const frames = [];
    // Every front work hangs around the same line, whatever its height, and
    // the page below stays where it is.
    const tallest = Math.max(...ratios.map((_, i) => first(i).h));
    const top = rise * back + (tallest - front.h) / 2;
    const foot = top + front.h;
    // The right edge of each work clears the one before it by the same step.
    const reach = back ? (W - front.w) / back : 0;
    const run = Math.min(reach, narrow ? 20 : 96);
    for (let k = 0; k < n; k++) {
      const i = (index + k) % n;
      const d = Math.min(k, back);
      let f = front;
      if (k) {
        const area = side * shrink ** d;
        const root = Math.sqrt(ratios[i]);
        f = contain(ratios[i], Math.min(area * root, front.w + run * d), Math.min(area / root, front.h));
      }
      frames[i] = { x: front.w + run * d - f.w, y: top - rise * d, ...f, z: n - k, hidden: k >= shown };
    }
    const seen = frames.filter((f) => !f.hidden);
    const left = Math.min(...seen.map((f) => f.x));
    const shift = (W - (Math.max(...seen.map((f) => f.x + f.w)) - left)) / 2 - left;
    for (const f of frames) f.x += shift;
    return {
      frames,
      height: rise * back + tallest + LINE,
      captions: currentCaption(n, index, { x: frames[index].x, y: foot + 12, w: W - frames[index].x }),
      labels: [],
    };
  }

  // The selected work held beside a changing companion, the rest below.
  function pair({ ratios, W, H, gap, narrow, index, mate }) {
    const n = ratios.length;
    const LINE = 50; // two titles side by side may each need a second line
    if (n === 1) return lead({ ratios, W, H, gap, narrow, index });
    const others = [...ratios.keys()].filter((i) => i !== index && i !== mate);
    const g = Math.max(6, gap * 0.6);
    const tray = others.length ? Math.min(H * 0.2, narrow ? 120 : 96) : 0;
    const room = H - LINE - (tray ? tray + gap : 0);
    const a = ratios[index],
      b = ratios[mate];
    const frames = [];
    const captions = none(n);
    // Side by side at one height, or stacked when a phone suits that better.
    const beside = Math.min(room, (W - gap * 1.5) / (a + b));
    const stacked = Math.min((room - LINE) / 2, W / a, W / b);
    let foot;
    if (narrow && stacked > beside * 1.15) {
      frames[index] = { x: 0, y: 0, w: a * stacked, h: stacked };
      captions[index] = { x: 0, y: stacked + 8, w: W };
      frames[mate] = { x: 0, y: stacked + LINE, w: b * stacked, h: stacked };
      captions[mate] = { x: 0, y: stacked * 2 + LINE + 8, w: W };
      foot = stacked * 2 + LINE;
    } else {
      const left = (W - (a + b) * beside - gap * 1.5) / 2;
      frames[index] = { x: left, y: 0, w: a * beside, h: beside };
      frames[mate] = { x: left + a * beside + gap * 1.5, y: 0, w: b * beside, h: beside };
      for (const i of [index, mate]) captions[i] = { x: frames[i].x, y: beside + 10, w: Math.max(120, frames[i].w) };
      foot = beside;
    }
    let height = foot + LINE;
    if (others.length) {
      const packed = flush(
        others.map((i) => ratios[i]),
        W,
        Math.max(tray, narrow ? Math.ceil(others.length / 7) * 50 : H < 380 ? Math.ceil(others.length / 14) * 50 : 0),
        g
      );
      const shift = (W - Math.max(...packed.frames.map((f) => f.x + f.w))) / 2;
      others.forEach((i, k) => {
        const f = packed.frames[k];
        frames[i] = { ...f, x: f.x + shift, y: f.y + height + gap };
      });
      height += gap + packed.height;
    }
    return { frames, height, captions, labels: [] };
  }

  // A chart built from the works: one column per year, or per span of years
  // when there are more than the page is wide.
  function bins(years, narrow) {
    const most = narrow ? 7 : 18;
    const undated = narrow ? 'n.d.' : 'undated';
    const dated = years.filter((y) => Number.isFinite(y));
    const some = years.length > dated.length;
    if (!dated.length) return [{ label: undated, items: [...years.keys()] }];
    let groups;
    // A phone goes straight to decades, whose labels fit under a column.
    for (const span of narrow ? [1, 10, 50, 100] : [1, 2, 5, 10, 20, 50, 100]) {
      groups = new Map();
      years.forEach((y, i) => {
        if (!Number.isFinite(y)) return;
        const start = Math.floor(y / span) * span;
        if (!groups.has(start)) groups.set(start, []);
        groups.get(start).push(i);
      });
      groups = [...groups]
        .sort((a, b) => a[0] - b[0])
        .map(([start, items]) => ({
          label: span === 1 ? String(start) : span === 10 ? start + 's' : narrow ? String(start) : start + '–' + String(start + span - 1).slice(-2),
          items: items.sort((p, q) => years[p] - years[q] || p - q),
        }));
      if (groups.length + some <= most) break;
    }
    if (some) {
      const items = [...years.keys()].filter((i) => !Number.isFinite(years[i]));
      groups.push({ label: undated, items });
    }
    return groups;
  }

  function years({ ratios, W, H, gap, narrow, index, years: dates }) {
    const n = ratios.length;
    const groups = bins(dates, narrow);
    const between = narrow ? 8 : gap * 1.4;
    const g = narrow ? 4 : 6;
    const LABEL = 26;
    let room = H - LABEL - LINE;
    // A busy year takes more lanes, so its column widens instead of
    // shrinking every other work on the page.
    const lay = (s) => {
      const perLane = Math.max(1, Math.floor((room + g) / (s + g)));
      return groups.map((group) => ({ ...group, lanes: Math.ceil(group.items.length / perLane) }));
    };
    const width = (s) => {
      const laid = lay(s);
      return laid.reduce((sum, c) => sum + Math.max(c.lanes * (s + g) - g, narrow ? 34 : 40), 0) + between * (laid.length - 1);
    };
    const cap = Math.min(room, narrow ? 150 : 230);
    const fit = () => largest(cap, (v) => width(v) <= W, 26);
    let s = fit();
    // Too small to make out: let the busy years grow past the screen.
    for (let k = 0; s < 24 && k < 12; k++) {
      room *= 1.2;
      s = fit();
    }
    s = Math.max(14, s);
    const laid = lay(s);
    const slack = Math.max(0, W - width(s)) / Math.max(1, laid.length);
    const frames = [];
    const labels = [];
    let x = 0,
      tallest = 0;
    for (const column of laid) {
      const own = Math.max(column.lanes * (s + g) - g, narrow ? 34 : 40);
      labels.push({ text: column.label, x, w: own + slack });
      const feet = new Array(column.lanes).fill(0);
      column.items.forEach((i) => {
        const f = contain(ratios[i], s, s);
        const lane = feet.indexOf(Math.min(...feet));
        frames[i] = { x: x + lane * (s + g), up: feet[lane] + f.h, ...f };
        feet[lane] += f.h + g;
      });
      tallest = Math.max(tallest, ...feet.map((f) => f - g));
      x += own + between + Math.min(slack, 90);
    }
    for (const f of frames) {
      f.y = tallest - f.up;
      delete f.up;
    }
    for (const label of labels) label.y = tallest + 8;
    const height = tallest + LABEL + LINE;
    return {
      frames,
      height,
      captions: currentCaption(n, index, { x: 0, y: height - LINE + 12, w: W }),
      labels,
      order: groups.flatMap((group) => group.items),
    };
  }

  const clear = (a, b, gap) =>
    a.x + a.w + gap <= b.x + 1e-6 ||
    b.x + b.w + gap <= a.x + 1e-6 ||
    a.y + a.h + gap <= b.y + 1e-6 ||
    b.y + b.h + gap <= a.y + 1e-6;

  function bounds(frames) {
    const x = Math.min(...frames.map((f) => f.x));
    const y = Math.min(...frames.map((f) => f.y));
    return {
      x,
      y,
      w: Math.max(...frames.map((f) => f.x + f.w)) - x,
      h: Math.max(...frames.map((f) => f.y + f.h)) - y,
    };
  }

  // Dark to light, from left to right. Works of about the same lightness
  // share a column, centred on one line.
  function tone({ ratios, W, H, gap, narrow, index, tones }) {
    const order = [...ratios.keys()].filter((i) => Number.isFinite(tones[i]));
    // A work without an image has no tone. Those wait in a small row below.
    const blank = [...ratios.keys()].filter((i) => !Number.isFinite(tones[i]));
    if (!order.length) return contact({ ratios, W, H, gap, narrow, index });
    const n = order.length;
    const low = Math.min(...order.map((i) => tones[i])),
      range = Math.max(...order.map((i) => tones[i])) - low;
    order.sort((a, b) => tones[a] - tones[b] || a - b);
    // Half measured lightness, half rank: a run of white paper would
    // otherwise pile up at one end of an empty page.
    const place = [];
    order.forEach((i, rank) => {
      const even = n > 1 ? rank / (n - 1) : 0.5;
      const measured = range > 0.02 ? (tones[i] - low) / range : even;
      place[i] = 0.5 * even + 0.5 * measured;
    });
    const g = narrow ? 5 : Math.max(6, gap * 0.5);
    const chip = narrow ? 24 : 30;
    const perRow = Math.floor((W + g) / (chip + g));
    const tray = blank.length ? Math.ceil(blank.length / perRow) * (chip + g) - g + gap * 1.5 : 0;
    const room = H - LINE - tray;
    const tall = (column, s) => column.reduce((sum, i) => sum + contain(ratios[i], s, s * 1.3).h + g, -g);
    let best = null;
    for (let c = Math.min(n, 3); c <= Math.min(n, narrow ? 9 : 22); c++) {
      const bin = Array.from({ length: c }, () => []);
      for (const i of order) bin[Math.min(c - 1, Math.floor(place[i] * c))].push(i);
      const filled = bin.filter((column) => column.length);
      const wide = (W - g * (filled.length - 1)) / filled.length;
      const s = largest(Math.min(wide, room), (v) => Math.max(...filled.map((column) => tall(column, v))) <= room, 16);
      if (!best || s > best.s + 0.5) best = { s, filled };
    }
    const { s, filled } = best;
    const height = Math.max(...filled.map((column) => tall(column, s)));
    // Spread the columns to both edges, but keep a small group together.
    const pitch = filled.length > 1 ? Math.min((W - s) / (filled.length - 1), s * 1.45 + g) : 0;
    const frames = [];
    filled.forEach((column, c) => {
      let y = (height - tall(column, s)) / 2;
      for (const i of column) {
        const f = contain(ratios[i], s, s * 1.3);
        frames[i] = { x: c * pitch + (s - f.w) / 2, y, ...f };
        y += f.h + g;
      }
    });
    blank.forEach((i, k) => {
      const y = height + gap * 1.5 + Math.floor(k / perRow) * (chip + g);
      frames[i] = { x: (k % perRow) * (chip + g), y, ...contain(ratios[i], chip, chip) };
    });
    return {
      frames,
      height: height + tray + LINE,
      captions: currentCaption(ratios.length, index, { x: 0, y: height + tray + 12, w: W }),
      labels: [],
      order: [...order, ...blank],
    };
  }

  // Hang around the selected work, outward from the centre. Works stay in
  // their usual order apart from the one that changes places with it.
  const SCALE = [1, 0.72, 0.86, 0.62, 0.94, 0.7];
  function salon({ ratios, W, H, gap, narrow, index }) {
    const n = ratios.length;
    const order = [...ratios.keys()];
    order[0] = index;
    if (index) order[index] = 0;
    const g = narrow ? 6 : gap;
    const room = narrow && n > 14 ? H * 1.35 : H - LINE;
    const lean = W / room; // spread along the longer side of the wall
    const roots = ratios.map(Math.sqrt);
    // Plain arrays, since every place tried is held against every work hung.
    const X = new Float64Array(n),
      Y = new Float64Array(n),
      wide = new Float64Array(n),
      high = new Float64Array(n);
    const pack = (side) => {
      // Works stay where they are hung, so what blocked a place last time
      // most likely blocks it again. Asked first, for each of 12 places.
      const blockers = new Int16Array(n * 12);
      let w, h, bestX, bestY, bestCost, hung;
      const hits = (o, x, y) =>
        x + w + g > X[o] + 1e-6 && X[o] + wide[o] + g > x + 1e-6 && y + h + g > Y[o] + 1e-6 && Y[o] + high[o] + g > y + 1e-6;
      const attempt = (x, y, place) => {
        const across = (x + w / 2) / lean,
          down = y + h / 2;
        const cost = Math.sqrt(across * across + down * down);
        if (cost >= bestCost - 0.5) return;
        if (hits(blockers[place], x, y)) return;
        for (let o = 0; o < hung; o++)
          if (hits(o, x, y)) {
            blockers[place] = o;
            return;
          }
        bestX = x;
        bestY = y;
        bestCost = cost;
      };
      for (hung = 0; hung < n; hung++) {
        const i = order[hung];
        const size = hung ? side * SCALE[hung % SCALE.length] : side * (n > 1 ? 2.1 : 9);
        ({ w, h } = contain(ratios[i], Math.min(size * roots[i], W), Math.min(size / roots[i], room)));
        bestX = -w / 2;
        bestY = -h / 2;
        bestCost = Infinity;
        for (let d = 0; d < hung; d++) {
          const left = X[d],
            right = X[d] + wide[d],
            top = Y[d],
            foot = Y[d] + high[d];
          // Nothing beside this work can be nearer the middle than what was found.
          const across = Math.max(left - w / 2 - g, -(right + w / 2 + g), 0) / lean,
            down = Math.max(top - h / 2 - g, -(foot + h / 2 + g), 0);
          if (Math.sqrt(across * across + down * down) >= bestCost - 0.5) continue;
          let place = d * 12;
          for (const x of [left, right - w, left + (wide[d] - w) / 2]) {
            attempt(x, top - h - g, place++);
            attempt(x, foot + g, place++);
          }
          for (const y of [top, foot - h, top + (high[d] - h) / 2]) {
            attempt(left - w - g, y, place++);
            attempt(right + g, y, place++);
          }
        }
        X[hung] = bestX;
        Y[hung] = bestY;
        wide[hung] = w;
        high[hung] = h;
      }
      const frames = [];
      order.forEach((i, k) => (frames[i] = { x: X[k], y: Y[k], w: wide[k], h: high[k] }));
      return frames;
    };
    // Pack, see how far the hang is from the edges, and try again at that
    // size. A few rounds are enough; keep the largest one that fits.
    let side = Math.sqrt((W * room) / (n * 0.8 + 4));
    let frames, box;
    for (let round = 0, best = 0; round < 12 && (round < 6 || !frames); round++) {
      const hang = pack(side);
      const b = bounds(hang);
      const spare = Math.min(W / b.w, room / b.h);
      if (spare >= 1 && side > best) {
        best = side;
        frames = hang;
        box = b;
      }
      if (spare >= 1 && spare < 1.01) break;
      side *= spare >= 1 ? 1 + (spare - 1) * 0.6 : spare * 0.985;
    }
    if (!frames) return contact({ ratios, W, H, gap, narrow, index });
    for (const f of frames) {
      f.x += (W - box.w) / 2 - box.x;
      f.y -= box.y;
    }
    return {
      frames,
      height: box.h + LINE,
      captions: currentCaption(n, index, { x: 0, y: box.h + 12, w: W, align: 'center' }),
      labels: [],
    };
  }

  // A turn in one-degree steps, from the top.
  const STEPS = 360;
  const COS = [],
    SIN = [];
  for (let s = 0; s <= STEPS; s++) {
    const t = -Math.PI / 2 + (2 * Math.PI * s) / STEPS;
    COS.push(Math.cos(t));
    SIN.push(Math.sin(t));
  }

  // The selected work in the middle and the others in order around it.
  // The ring turns by one place with every step.
  function orbit({ ratios, W, H, gap, narrow, index }) {
    const n = ratios.length;
    const room = H - LINE;
    // Two rings at most. Beyond that the rest wait out of sight, half of
    // them on either side of the gap at the end of the outer ring.
    const small = narrow || H < 380; // a phone: each must be large enough to tap
    const most = small ? 16 : 38;
    const others = [];
    for (let k = 1; k < n; k++) others.push((index + k) % n);
    const waiting = others.length > most ? others.splice(Math.ceil(most / 2), others.length - most) : [];
    const g = narrow ? 5 : Math.max(8, gap * 0.6);
    const rings = !small && others.length > 22 ? 2 : 1;
    // Walk an ellipse by arc length so the works are evenly spaced.
    const walk = (rx, ry, count, offset) => {
      const lengths = new Float64Array(STEPS + 1);
      for (let s = 1; s <= STEPS; s++)
        lengths[s] = lengths[s - 1] + Math.hypot(rx * COS[s] - rx * COS[s - 1], ry * SIN[s] - ry * SIN[s - 1]);
      const spots = [];
      let s = 0;
      for (let k = 0; k < count; k++) {
        const target = ((k + offset) / count) * lengths[STEPS];
        while (lengths[s] < target) s++;
        spots.push({ x: rx * COS[s], y: ry * SIN[s] });
      }
      return spots;
    };
    const lay = (side) => {
      const frames = [];
      let start = 0;
      const inner = [];
      for (let ring = 0; ring < rings; ring++) {
        const rx = W / 2 - side / 2 - ring * (side * 1.12 + g);
        const ry = room / 2 - side / 2 - ring * (side * 1.12 + g);
        if (rx <= side / 2 || ry <= side / 2) return null;
        inner.push({ rx, ry, around: rx + ry });
      }
      const around = inner.reduce((s, r) => s + r.around, 0);
      inner.forEach(({ rx, ry, around: own }, ring) => {
        const count =
          ring === rings - 1 ? others.length - start : Math.round((others.length * own) / around);
        walk(rx, ry, count, ring % 2 ? 0.5 : 0).forEach((p, k) => {
          const i = others[start + k];
          const f = contain(ratios[i], side, side);
          frames[i] = { x: W / 2 + p.x - f.w / 2, y: room / 2 + p.y - f.h / 2, ...f };
        });
        start += count;
      });
      // The middle is an ellipse too: fit the work's corners inside it.
      const last = inner[rings - 1];
      const a = last.rx - side / 2 - g * 1.5,
        b = last.ry - side / 2 - g * 1.5;
      const h = 2 / Math.hypot(ratios[index] / a, 1 / b);
      const w = h * ratios[index];
      if (a <= 0 || b <= 0 || h < side * 1.25) return null;
      frames[index] = { x: (W - w) / 2, y: (room - h) / 2, w, h };
      const seen = [index, ...others];
      for (let i = 0; i < seen.length; i++)
        for (let j = i + 1; j < seen.length; j++) if (!clear(frames[seen[i]], frames[seen[j]], 4)) return null;
      for (const i of waiting)
        frames[i] = { x: W / 2, y: room / 2, ...contain(ratios[i], side, side), hidden: true };
      return frames;
    };
    if (n === 1) return lead({ ratios, W, H, gap, narrow, index });
    const cap = Math.min(room * (narrow ? 0.17 : 0.24), W * 0.2);
    let side = cap;
    let frames = lay(side);
    while (!frames && side > 10) frames = lay((side *= 0.95));
    if (!frames) return contact({ ratios, W, H, gap, narrow, index });
    return {
      frames,
      height: room + LINE,
      captions: currentCaption(n, index, { x: 0, y: room + 12, w: W, align: 'center' }),
      labels: [],
    };
  }

  const formations = { columns, contact, lead, salon, strip, depth, orbit, pair, years, tone };
  window.ADAI_GALLERY_GEOMETRY = {
    has: (id) => Object.hasOwn(formations, id),
    arrange: (id, input) => formations[id](input),
    contain,
  };
})();
