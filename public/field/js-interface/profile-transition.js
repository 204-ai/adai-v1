/**
 * Optional effects for Field ↔ graph ↔ profile. The camera, address and
 * article still own navigation. This layer paints over the destination.
 */
(() => {
  const duration = { dither: 3100, bokeh: 2350, point: 850, margin: 530, aperture: 760, shelf: 1450 };
  function currentMode(params = new URLSearchParams(window.location.search)) {
    const mode = params.get('transition');
    return Object.hasOwn(duration, mode) ? mode : 'dither';
  }

  // Older comparisons list enabled steps without an effect. They inherit
  // the global choice. A named step can now carry its own effect instead.
  function modeFor(step, params = new URLSearchParams(window.location.search)) {
    const steps = params.get('steps') ?? 'profile,back';
    if (steps === 'all') return currentMode(params);
    for (const token of steps.split(',')) {
      const [name, effect] = token.split(':');
      if (name !== step) continue;
      if (!effect) return currentMode(params);
      return Object.hasOwn(duration, effect) ? effect : 'off';
    }
    return 'off';
  }

  function enabled(step) {
    return modeFor(step) !== 'off';
  }

  function bindSelector(select) {
    if (!select) return;
    for (const effect of [...Object.keys(duration), 'off']) {
      select.add(new Option(effect[0].toUpperCase() + effect.slice(1), effect));
    }
    select.value = modeFor(select.dataset.step || 'profile');
  }

  const MAX_WAIT = 1200;
  const clamp = (t) => Math.max(0, Math.min(1, t));
  function smooth(a, b, t) {
    t = clamp((t - a) / (b - a));
    return t * t * (3 - 2 * t);
  }

  // At neighbourhood magnification most of the Field is off screen. Keep
  // visible dots on their real pixels and bring the rest in along their rays.
  // Limit travel for points far beyond the viewport at high zoom.
  function projectDots(w, h, camera, dots) {
    const scale = camera.screenScale * camera.scale;
    const left = camera.left + camera.screenScale * camera.x;
    const top = camera.top + camera.screenScale * camera.y;
    const points = [];
    for (const dot of dots) {
      let x = left + dot.x * scale - w / 2;
      let y = top + dot.y * scale - h / 2;
      const distance = Math.max((2 * Math.abs(x)) / w, (2 * Math.abs(y)) / h);
      if (distance > 1) {
        const compression = (1 + Math.log(distance) * 0.6) / distance;
        x *= compression;
        y *= compression;
      }
      points.push({ x: x + w / 2, y: y + h / 2, r: Math.max(0.45, Math.min(3, dot.radius * scale)) });
    }
    return points;
  }
  // Serpentine Floyd–Steinberg. Choose the grid pitch from the image's mean
  // brightness so the lit cells can be occupied by the Field's existing dots.
  function stipple(img, n) {
    const ratio = (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
    if (!Number.isFinite(ratio) || ratio < 0.08 || ratio > 12) return null;
    const surface = document.createElement('canvas'),
      ctx = surface.getContext('2d', { willReadFrequently: true });
    const sample = (w, h) => {
      surface.width = w;
      surface.height = h;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const bytes = ctx.getImageData(0, 0, w, h).data,
        gray = new Float32Array(w * h);
      let sum = 0;
      for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
        const lum = (bytes[j] * 0.2126 + bytes[j + 1] * 0.7152 + bytes[j + 2] * 0.0722) / 255;
        gray[i] = 0.012 + 0.976 * clamp((lum - 0.048) * 1.12);
        sum += gray[i];
      }
      return { gray, mean: sum / gray.length };
    };
    const average = sample(56, 56).mean;
    const cells = n / Math.max(0.11, average),
      w = Math.max(2, Math.round(Math.sqrt(cells * ratio))),
      h = Math.max(2, Math.round(cells / w));
    const { gray } = sample(w, h),
      targets = [];
    for (let y = 0; y < h; y++) {
      const d = y % 2 ? -1 : 1;
      for (let col = 0; col < w; col++) {
        const x = d === 1 ? col : w - col - 1,
          i = y * w + x,
          value = gray[i],
          on = value >= 0.5,
          err = (value - Number(on)) / 16;
        if (on) targets.push({ x: (x + 0.5) / w - 0.5, y: (y + 0.5) / h - 0.5 });
        if (x + d >= 0 && x + d < w) gray[i + d] += 7 * err;
        if (y < h - 1) {
          if (x - d >= 0 && x - d < w) gray[i + w - d] += 3 * err;
          gray[i + w] += 5 * err;
          if (x + d >= 0 && x + d < w) gray[i + w + d] += err;
        }
      }
    }
    if (!targets.length) return null;
    return { targets, w, h, ratio };
  }
  // Sort both point sets along the same space-filling curve to keep local
  // groups together as they travel, with no arbitrary per-frame reshuffling.
  function hilbert(u, v) {
    let x = Math.min(1023, Math.max(0, (u * 1024) | 0)),
      y = Math.min(1023, Math.max(0, (v * 1024) | 0)),
      index = 0;
    for (let s = 512; s; s >>= 1) {
      const a = +!!(x & s),
        b = +!!(y & s);
      index += s * s * ((3 * a) ^ b);
      if (!b) {
        if (a) {
          x = 1023 - x;
          y = 1023 - y;
        }
        const k = x;
        x = y;
        y = k;
      }
    }
    return index;
  }
  function matchParticles(src, pattern, w, h, origin) {
    const n = src.length,
      pts = pattern.targets,
      m = pts.length;
    for (const p of src) p.order = hilbert(p.x / (w * 3) + 1 / 3, p.y / (h * 3) + 1 / 3);
    for (const p of pts) p.order = hilbert(p.x + 0.5, p.y + 0.5);
    src.sort((a, b) => a.order - b.order);
    pts.sort((a, b) => a.order - b.order);
    const data = new Float32Array(8 * n),
      diagonal = Math.hypot(w, h);
    let seed = 1058;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < n; i++) {
      const p = src[i],
        j = Math.floor((i * m) / n),
        q = pts[j],
        k = i * 8;
      data[k] = p.x;
      data[k + 1] = p.y;
      data[k + 2] = q.x;
      data[k + 3] = q.y;
      data[k + 4] = p.r;
      data[k + 5] = Math.min(1.5, Math.hypot(p.x - origin.x, p.y - origin.y) / diagonal);
      data[k + 6] = rand();
      data[k + 7] = j === Math.floor(((i - 1) * m) / n) ? 0 : 1;
    }
    return data;
  }
  // Precompute each path's sideways bend and delay once. Each frame only
  // interpolates positions and paints the lit cells of the print.
  function paths(data, box, pitch) {
    for (let i = 0; i < data.length; i += 8) {
      const noise = data[i + 6];
      data[i + 2] = box.x + data[i + 2] * box.w - data[i];
      data[i + 3] = box.y + data[i + 3] * box.h - data[i + 1];
      data[i + 4] = Math.min(2 * data[i + 4], pitch * 1.35);
      data[i + 5] = 0.012 + 0.105 * data[i + 5] + 0.062 * noise;
      data[i + 6] = 0.155 + 0.095 * Math.sin(data[i + 1] * 0.018 + data[i] * 0.006) + 0.09 * (noise - 0.5);
    }
    // Once the last dot has landed the print stands still: draw it one time and
    // put that picture down until the image takes over.
    let landed = 0,
      still = null;
    for (let i = 5; i < data.length; i += 8) landed = Math.max(landed, data[i] + 0.29);
    return function print(ctx, time) {
      if (time > landed) {
        if (!still) {
          still = document.createElement('canvas');
          still.width = ctx.canvas.width;
          still.height = ctx.canvas.height;
          const once = still.getContext('2d');
          once.setTransform(ctx.getTransform());
          print(once, landed);
        }
        ctx.save();
        ctx.resetTransform();
        ctx.drawImage(still, 0, 0);
        ctx.restore();
        return;
      }
      ctx.fillStyle = '#efece5';
      for (let i = 0; i < data.length; i += 8) {
        const t = smooth(0, 0.29, time - data[i + 5]);
        if (t === 1 && !data[i + 7]) continue;
        const bend = 4 * t * (1 - t) * data[i + 6];
        const size = data[i + 4] * (1 - t) + pitch * 0.94 * t;
        const dx = data[i + 2],
          dy = data[i + 3];
        ctx.fillRect(
          data[i] + t * dx - bend * dy - size / 2,
          data[i + 1] + t * dy + bend * dx - size / 2,
          size,
          size
        );
      }
    };
  }

  function contain(w, h, ratio, x, y) {
    return { w: Math.min(w, h * ratio), h: Math.min(w / ratio, h), x, y };
  }

  function dither(overlay, origin, src, width, height, image) {
    const rect = image.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.top >= height) return null;
    // A phone gets fewer dots, still more than twice as dense as on a desktop.
    const most = Math.round((width * height) / 110);
    if (src.length > most) {
      const step = src.length / most;
      src = Array.from({ length: most }, (_, i) => src[Math.floor(i * step)]);
    }
    const pattern = stipple(image, src.length);
    if (!pattern) return null;
    const data = matchParticles(src, pattern, width, height, origin);
    const print =
      image === overlay
        ? contain(width, height, pattern.ratio, width / 2, height / 2)
        : contain(width * 0.9, height * 0.82, pattern.ratio, width / 2, height / 2);
    // A wall can reflow as neighbouring works finish loading. Measure
    // again when the print begins to settle, just before it moves.
    const destination = () => {
      const box = image.getBoundingClientRect();
      return contain(
        box.width,
        box.height,
        pattern.ratio,
        box.left + box.width / 2,
        box.top + box.height / 2
      );
    };
    let end = print;
    const draw = paths(data, print, print.w / pattern.w);
    return (ctx, time) => {
      const gather = smooth(0, 0.14, time);
      const reveal = smooth(0.595, 0.785, time);
      const settle = smooth(0.79, 0.99, time);
      if (settle > 0 && end === print && image !== overlay) end = destination();
      const mix = (a, b) => a + (b - a) * settle;
      const w = mix(print.w, end.w),
        h = mix(print.h, end.h);

      ctx.globalAlpha = gather * (1 - settle);
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, width, height);
      if (reveal < 1) {
        ctx.globalAlpha = gather;
        draw(ctx, time);
      }
      if (reveal > 0) {
        ctx.globalAlpha = reveal * (1 - smooth(0.957, 1, time));
        ctx.drawImage(image, mix(print.x, end.x) - w / 2, mix(print.y, end.y) - h / 2, w, h);
      }
      overlay.style.opacity = String(smooth(0.78, 0.89, time));
    };
  }

  // A soft-edged aperture with a slightly brighter rim. Cache one sprite per
  // sampled colour so every frame is just a series of scaled draws.
  function aperture(color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const light = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [at, alpha] of [
      [0, 'b8'],
      [0.57, '9a'],
      [0.69, 'bf'],
      [0.73, 'e0'],
      [0.79, '38'],
      [1, '00'],
    ]) {
      light.addColorStop(at, color + alpha);
    }
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 96, 96);
    return canvas;
  }

  // Match the native object-fit:contain region, excluding the letterbox and
  // any part of a work below the fold. Each visible copy has its own bounds.
  function visibleArt(image, width, height) {
    const rect = image.getBoundingClientRect();
    if (!rect.width || !rect.height || !image.naturalWidth || !image.naturalHeight) return null;
    const fit = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    const x = rect.left + (rect.width - image.naturalWidth * fit) / 2;
    const y = rect.top + (rect.height - image.naturalHeight * fit) / 2;
    const left = Math.max(0, x),
      top = Math.max(0, y);
    const w = Math.min(width, x + image.naturalWidth * fit) - left;
    const h = Math.min(height, y + image.naturalHeight * fit) - top;
    if (w <= 0 || h <= 0) return null;
    return { left, top, w, h, crop: [(left - x) / fit, (top - y) / fit, w / fit, h / fit] };
  }

  // Downsample just the visible source pixels. Use a staggered pattern so
  // the aperture discs read as light rather than a second dither grid.
  function sampleArt(image, box, pitch) {
    const { left, top, w, h, crop } = box;
    const cols = Math.max(1, Math.round(w / pitch));
    const rows = Math.max(1, Math.round(h / pitch));
    const sample = document.createElement('canvas');
    sample.width = cols;
    sample.height = rows;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, ...crop, 0, 0, cols, rows);
    const pixels = ctx.getImageData(0, 0, cols, rows).data;
    const exposure = image.closest('.ag-adjacent') ? 0.5 : 1;
    const lights = [];
    const size = Math.min(w / cols, h / rows);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = (row * cols + col) * 4;
        const [r, g, b, a] = pixels.subarray(i, i + 4);
        const intensity = Math.max(r, g, b) / 255;
        if (intensity < 0.07 || !a) continue;
        const depth = 0.5 + 0.5 * Math.sin(i * 19.13 + left + top);
        const shift = cols === 1 ? 0 : (row % 2 ? 0.14 : -0.14) + 0.13 * Math.cos(i * 13.83);
        lights.push({
          x: left + ((col + 0.5 + shift) * w) / cols,
          y: top + ((row + 0.5 + 0.32 * (depth - 0.5)) * h) / rows,
          color: '#' + [r, g, b].map((c) => (Math.round(c / 17) * 17).toString(16).padStart(2, '0')).join(''),
          size: size * (0.69 + 0.42 * depth),
          alpha: exposure * (a / 255) * (0.49 + intensity * 0.15),
        });
      }
    }
    return lights;
  }

  // Use real line boxes for the artist name, including wrapped titles.
  // Text-only profiles can still pull focus into their heading and bio.
  function textLights(overlay, withArt, height) {
    const lights = [];
    for (const element of overlay.querySelectorAll(withArt ? '.ev-title' : '.ev-title, .ev-bio')) {
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const rect of range.getClientRects()) {
        if (!rect.width || rect.top >= height || rect.bottom <= 0) continue;
        const count = Math.ceil(rect.width / Math.max(19, rect.height * 0.72));
        for (let i = 0; i < count; i++)
          lights.push({
            x: rect.left + ((i + 0.5) * rect.width) / count,
            y: rect.top + rect.height * (0.5 + 0.09 * Math.cos(i * 7 + rect.left)),
            color: '#e8e6e1',
            size: rect.height * (0.46 + 0.15 * Math.sin(i * 5 + rect.top)),
            alpha: 0.36,
          });
      }
    }
    return lights;
  }

  function bokeh(overlay, origin, dots, width, height, graphLights) {
    const sprites = new Map();
    function sprite(color) {
      if (!sprites.has(color)) sprites.set(color, aperture(color));
      return sprites.get(color);
    }
    const scale = Math.min(width, height);
    const visible = dots.filter((p) => p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height);
    const stride = Math.max(1, Math.ceil(visible.length / 160));
    const sources = [];
    for (let i = 0; i < visible.length; i += stride) {
      const p = visible[i];
      const depth = 0.5 + 0.5 * Math.sin(p.x * 0.13 + p.y * 0.73);
      sources.push({ x: p.x, y: p.y, color: '#adc9e8', size: scale * (0.018 + 0.058 * depth), alpha: 0.14 });
    }
    const neighbours = graphLights ? [] : window.ADAI_GRAPH_FIELD?.inPlaceVisibleNeighbors || [];
    const exposure = Math.min(1, Math.sqrt(14 / Math.max(1, neighbours.length)));
    for (const { item, point } of neighbours) {
      const color = /^#[0-9a-f]{6}$/i.test(item.edgeColor) ? item.edgeColor : '#7eb8da';
      sources.push({ x: point.x, y: point.y, color, size: scale * 0.14, alpha: 0.66 * exposure });
    }
    sources.push({ x: origin.x, y: origin.y, color: '#d5eaff', size: scale * 0.17, alpha: 0.78 });
    const order = (p) => hilbert(p.x / width, p.y / height);
    sources.sort((a, b) => order(a) - order(b));

    // Lazy images and fonts can change wall rows while the Field defocuses.
    // Reuse pixel samples until a visible image or its crop actually changes.
    const cache = new WeakMap();
    const decoded = new WeakMap();
    let targets = graphLights?.sort((a, b) => order(a) - order(b)) || [],
      measured = -1;
    function measure() {
      if (graphLights) return;
      const lights = [];
      for (const image of overlay.querySelectorAll('.ev-hero img, .ev-works img, .ag-preview img')) {
        const box = visibleArt(image, width, height);
        if (!box) continue;
        // A progressive image can expose its dimensions before drawImage
        // has any pixels. Never cache that empty frame as the finished work.
        if (!image.complete) continue;
        if (decoded.get(image)?.src !== image.currentSrc) {
          const state = { src: image.currentSrc, ready: false };
          decoded.set(image, state);
          image.decode().then(
            () => {
              state.ready = true;
            },
            () => {}
          );
        }
        if (!decoded.get(image)?.ready) continue;
        const key = [image.currentSrc, box.left, box.top, box.w, box.h, ...box.crop].join();
        if (cache.get(image)?.key !== key) {
          let points = [];
          try {
            points = sampleArt(image, box, Math.max(24, Math.sqrt((width * height) / 560)));
          } catch {
            // An unreadable image still resolves through the native page blur.
          }
          cache.set(image, { key, points });
        }
        lights.push(...cache.get(image).points);
      }
      lights.push(...textLights(overlay, lights.length > 0, height));
      targets = lights.sort((a, b) => order(a) - order(b));
    }
    // Start decoding now so the return can sample before the first blur.
    measure();
    return (ctx, t) => {
      if (t < 0.86 && Math.abs(t - measured) > 0.045) {
        measure();
        measured = t;
      }
      const defocus = smooth(0, 0.3, t);
      const travel = smooth(0.12, 0.53, t);
      const focus = smooth(0.55, 0.97, t);
      const page = smooth(0.34, 0.65, t);
      const fade = 1 - smooth(0.55, 0.86, t);
      const blur = Math.min(26, scale * 0.045);
      overlay.style.opacity = String(page);
      overlay.style.filter = 'blur(' + blur * (1 - focus) + 'px)';
      ctx.canvas.style.backdropFilter = 'blur(' + Math.round(9 * defocus * (1 - page)) + 'px)';
      ctx.globalAlpha = 0.92 * defocus * (1 - smooth(0.47, 0.65, t));
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      function light(point, x, y, r, alpha) {
        if (alpha <= 0) return;
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite(point.color), x - r, y - r, 2 * r, 2 * r);
      }
      // Map both sets along the same curve to preserve local groups, while
      // drawing each source and each destination once at their own exposure.
      const mix = (a, b) => a + (b - a) * travel;
      sources.forEach((p, i) => {
        const q = targets[Math.floor((i * targets.length) / sources.length)] || p;
        light(p, mix(p.x, q.x), mix(p.y, q.y), 3 + p.size * defocus, p.alpha * defocus * (1 - travel) * fade);
      });
      targets.forEach((q, i) => {
        const p = sources[Math.floor((i * sources.length) / targets.length)];
        light(
          q,
          mix(p.x, q.x),
          mix(p.y, q.y),
          q.size * (1.28 - 0.28 * travel - 0.54 * focus),
          q.alpha * travel * fade
        );
      });
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // Project the same visible pixels as the gallery, including partially
  // scrolled works. In a catalogue the large preview takes precedence.
  const workImages = '.ev-hero img, .ev-work-img img, .ag-adjacent img, .ag-preview img';
  function workFrames(overlay, width, height) {
    const images = overlay.querySelectorAll(workImages);
    const frames = [];
    for (const image of images) {
      if (!image.complete) continue;
      const box = visibleArt(image, width, height);
      if (!box) continue;
      const main = image.closest('.ag-preview, [data-gallery="carousel"] .ag-current, .ev-hero');
      frames.push({
        image,
        ...box,
        priority: main ? Infinity : box.w * box.h,
        opacity: image.closest('.ag-adjacent') ? 0.5 : 1,
      });
    }
    return frames.sort((a, b) => b.priority - a.priority);
  }

  function point(overlay, origin, width, height) {
    const work = workFrames(overlay, width, height)[0];
    const title = overlay.querySelector('.ev-title')?.getBoundingClientRect();
    const x = work ? work.left + work.w / 2 : title ? title.left + 12 : width / 2;
    const y = work ? work.top + work.h / 2 : title ? title.top + title.height / 2 : height / 2;
    return (ctx, t) => {
      const travel = smooth(0, 0.92, t);
      const cx = origin.x + (x - origin.x) * travel;
      const cy = origin.y + (y - origin.y) * travel;
      overlay.style.opacity = String(smooth(0.36, 0.94, t));
      ctx.globalAlpha = 1 - smooth(0.08, work ? 0.32 : 0.88, t);
      ctx.fillStyle = '#b7ddf6';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      if (!work) return;
      const w = 12 + (work.w - 12) * travel;
      const h = 12 + (work.h - 12) * travel;
      ctx.globalAlpha = smooth(0.04, 0.18, t) * (1 - smooth(0.9, 1, t));
      ctx.drawImage(work.image, ...work.crop, cx - w / 2, cy - h / 2, w, h);
    };
  }

  // A temporary row of works rises into view, then each work moves to
  // its position in the actual page. No assumptions about the column count.
  function shelf(overlay, width, height) {
    const frames = [];
    const seen = new Set();
    for (const frame of workFrames(overlay, width, height)) {
      // Avoid lifting a sliver of the next row at the viewport edge.
      if (frame.crop[3] < frame.image.naturalHeight * 0.5) continue;
      // The pinned catalogue preview and its thumbnail refer to one work.
      const id = frame.image.closest('a[data-node-id]')?.dataset.nodeId || frame.image.currentSrc;
      if (seen.has(id)) continue;
      seen.add(id);
      frames.push(frame);
      if (frames.length === (width < 640 ? 3 : 6)) break;
    }
    return shelfRow(overlay, width, height, frames);
  }

  function shelfRow(overlay, width, height, frames) {
    frames.sort((a, b) => (Math.abs(a.top - b.top) < 8 ? a.left - b.left : a.top - b.top));
    const count = frames.length;
    const controls = document.querySelector('#adai-study[open]:not([hidden])')?.getBoundingClientRect();
    const available = controls && width >= 820 ? controls.left : width;
    const cell = Math.min((available * 0.88) / Math.max(1, count), height * 0.48);
    const baseline = Math.max(
      height * 0.38,
      Math.min(height * 0.66, controls && available === width ? controls.top - 24 : height)
    );
    return (ctx, t) => {
      const settle = smooth(0.55, 0.94, t);
      const rise = smooth(0, 0.36, t);
      const rail = height + 12 + (baseline - height - 12) * rise;
      if (!count) {
        overlay.style.opacity = String(smooth(0.12, 0.62, t));
        overlay.style.transform = 'translateY(' + 100 * (1 - smooth(0, 0.92, t)) + '%)';
        return;
      }
      overlay.style.opacity = String(smooth(0.62, 0.95, t));
      ctx.globalAlpha = 0.78 * rise * (1 - settle);
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = rise * (1 - settle);
      ctx.fillStyle = '#a4a4ab';
      ctx.fillRect((available - cell * count) / 2, rail, cell * count, 1);
      frames.forEach((f, i) => {
        const delay = (0.13 * i) / Math.max(1, count - 1);
        const lift = smooth(delay, 0.29 + delay, t);
        const scale = Math.min((cell * 0.88) / f.w, (height * 0.34) / f.h, (baseline * 0.85) / f.h);
        const sw = f.w * scale,
          sh = f.h * scale;
        const left = available / 2 + (i - (count - 1) / 2) * cell - sw / 2;
        const top = height + (baseline - height - sh - 10) * lift;
        const move = smooth(0.56 + delay * 0.5, 0.94, t);
        if (f.label) {
          ctx.fillStyle = '#e8e6e1';
          ctx.font = '12px monospace';
          ctx.textAlign = 'center';
          ctx.globalAlpha = lift * (1 - settle);
          const limit = Math.max(3, Math.floor(cell / 8) - 1);
          const label = f.label.length > limit ? f.label.slice(0, limit - 1) + '…' : f.label;
          ctx.fillText(label, left + sw / 2, top + sh + 30);
        }
        ctx.globalAlpha = (1 - smooth(0.92, 1, t)) * (1 - move * (1 - f.opacity));
        ctx.drawImage(
          f.image,
          ...f.crop,
          left + (f.left - left) * move,
          top + (f.top - top) * move,
          sw + (f.w - sw) * move,
          sh + (f.h - sh) * move
        );
      });
    };
  }

  function pageMotion(overlay, effect, origin, width, height) {
    const radius = Math.hypot(Math.max(origin.x, width - origin.x), Math.max(origin.y, height - origin.y));
    return (_, t) => {
      const amount = smooth(0, 1, t);
      overlay.style.opacity = '1';
      if (effect === 'aperture') {
        overlay.style.clipPath = `circle(${amount * radius}px at ${origin.x}px ${origin.y}px)`;
      } else {
        const axis = width > 820 ? 'X' : 'Y';
        overlay.style.transform = `translate${axis}(${(1 - amount) * 100}%)`;
      }
    };
  }

  // The graph is drawn on a transparent canvas every frame. Capture its
  // neighbourhood after the camera lands, or just before reset clears it.
  function graphRenderer(effect, target, origin, dots, width, height) {
    if (effect === 'margin' || effect === 'aperture')
      return pageMotion(target, effect, origin, width, height);
    if (effect === 'dither') return dither(target, origin, dots, width, height, target);
    if (effect === 'point') {
      target.style.transformOrigin = 'center';
      return (_, t) => {
        const s = smooth(0, 1, t);
        const x = (origin.x - width / 2) * (1 - s);
        const y = (origin.y - height / 2) * (1 - s);
        target.style.transform = `translate(${x}px, ${y}px) scale(${0.01 + 0.99 * s})`;
        target.style.opacity = String(smooth(0, 0.14, t));
      };
    }
    const nodes = (window.ADAI_GRAPH_FIELD?.inPlaceVisibleNeighbors || []).filter(
      ({ point }) => point.x > 0 && point.x < width && point.y > 0 && point.y < height
    );
    const center = {
      point: focusOrigin(),
      item: { id: window.ADAI_GRAPH_FIELD.focusedId, edgeColor: '#d5eaff' },
    };
    if (effect === 'bokeh') {
      const lights = [center, ...nodes].map(({ point, item }) => ({
        x: point.x,
        y: point.y,
        color: /^#[0-9a-f]{6}$/i.test(item.edgeColor) ? item.edgeColor : '#7eb8da',
        size: Math.min(width, height) * 0.12,
        alpha: 0.64,
      }));
      return bokeh(target, origin, dots, width, height, lights);
    }
    // Build clean sprites from the graph cache. Enlarging a patch of the
    // rendered graph would also enlarge crossing edges and adjacent labels.
    const frames = (nodes.length ? nodes : [center])
      .map(({ point, item }) => ({ point, item, thumb: window.ADAI_GRAPH_FIELD.thumbnailForNode?.(item.id) }))
      .sort((a, b) => Number(!!b.thumb) - Number(!!a.thumb))
      .slice(0, width < 640 ? 3 : 6)
      .map(({ point, item, thumb }) => {
        const image = document.createElement('canvas');
        image.width = image.height = 256;
        const ctx = image.getContext('2d');
        ctx.strokeStyle = ctx.fillStyle = item.edgeColor || '#d5eaff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(128, 128, 121, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(128, 128, thumb ? 108 : 56, 0, Math.PI * 2);
        if (thumb) {
          ctx.clip();
          const side = Math.min(thumb.naturalWidth, thumb.naturalHeight);
          ctx.drawImage(
            thumb,
            (thumb.naturalWidth - side) / 2,
            (thumb.naturalHeight - side) / 2,
            side,
            side,
            20,
            20,
            216,
            216
          );
        } else {
          ctx.globalAlpha = 0.32;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(128, 128, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        const radius = Math.max(3, Math.min(13, point.radius || 10));
        const r = thumb ? Math.max(8, radius * 1.8) + 3 : radius * 1.55;
        return {
          image,
          crop: [0, 0, 256, 256],
          left: point.x - r,
          top: point.y - r,
          w: 2 * r,
          h: 2 * r,
          opacity: 1,
          label: item.name || window.ADAI_GRAPH_FIELD.brandPointForNode(item.id)?.name,
        };
      });
    return shelfRow(target, width, height, frames);
  }

  let cancelGraph;
  function graphMotion(nodeId, returning = false) {
    cancelGraph?.();
    const effect = modeFor(returning ? 'home' : 'graph');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (
      !nodeId ||
      effect === 'off' ||
      motion.matches ||
      document.hidden ||
      document.body.classList.contains('ev-locked')
    )
      return false;
    const graph = document.getElementById('graph-canvas');
    const stage = document.getElementById('mopey-stage');
    const point = window.ADAI_GRAPH_FIELD?.brandPointForNode(nodeId);
    const camera = window.ADAI_FIELD_STUDY?.getTransform();
    if (!graph || !stage || !point || !camera) return false;
    const width = innerWidth,
      height = innerHeight;
    const scale = Math.min(2, devicePixelRatio || 1);
    const length = duration[effect] * (returning ? 0.7 : 1);
    const layer = document.createElement('div');
    layer.id = 'adai-graph-motion';
    layer.dataset.motion = effect;
    layer.setAttribute('aria-hidden', 'true');
    const controller = new AbortController();
    const { signal } = controller;
    let frame, timer;
    function finish() {
      if (signal.aborted) return;
      controller.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      layer.remove();
      cancelGraph = null;
    }
    function surface() {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      layer.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      return ctx;
    }
    try {
      const base = surface();
      const rect = stage.getBoundingClientRect();
      for (const canvas of stage.querySelectorAll('canvas')) {
        const box = returning ? rect : canvas.getBoundingClientRect();
        base.drawImage(canvas, box.left, box.top, box.width, box.height);
      }
      if (returning) Object.assign(camera, { scale: 1, x: 0, y: 0 });
      const origin = {
        x: camera.left + (point.x * camera.scale + camera.x) * camera.screenScale,
        y: camera.top + (point.y * camera.scale + camera.y) * camera.screenScale,
      };
      const target = surface();
      target.canvas.style.background = 'var(--field-bg)';
      target.canvas.style.opacity = '0';
      const ctx = surface();
      document.body.appendChild(layer);
      cancelGraph = finish;
      for (const type of ['resize', 'pagehide', 'wheel', 'pointerdown', 'adai:entity-view']) {
        window.addEventListener(type, finish, { signal, passive: true, capture: true });
      }
      motion.addEventListener('change', finish, { signal });
      document.addEventListener('visibilitychange', finish, { signal });
      timer = setTimeout(finish, length + 500);
      function start() {
        try {
          target.drawImage(graph, 0, 0, width, height);
          target.canvas.style.opacity = '1';
          const dots =
            effect === 'dither' || effect === 'bokeh'
              ? projectDots(width, height, camera, window.__adaiDotRegistry)
              : [];
          const draw = graphRenderer(effect, target.canvas, origin, dots, width, height);
          if (!draw) return finish();
          const startTime = performance.now();
          function paint(now) {
            const progress = clamp((now - startTime) / length);
            if (progress === 1) return finish();
            ctx.clearRect(0, 0, width, height);
            draw(ctx, returning ? 1 - progress : progress);
            frame = requestAnimationFrame(paint);
          }
          paint(startTime);
        } catch {
          finish();
        }
      }
      if (returning) start();
      else frame = requestAnimationFrame(start);
      return !signal.aborted;
    } catch {
      finish();
      return false;
    }
  }

  function visibleWork(overlay) {
    return workFrames(overlay, innerWidth, innerHeight)[0]?.image || null;
  }

  function applyMode(overlay) {
    const margin = modeFor('profile') === 'margin' || modeFor('back') === 'margin';
    overlay.classList.toggle('ev-margin', margin);
    // With ev-locked (a profile is open), this hides the Field's controls beside the page.
    document.body.classList.toggle('ev-margin-mode', margin);
  }

  function begin(overlay, origin, { onReturn = null, target = null } = {}) {
    const effect = modeFor(onReturn ? 'back' : 'profile');
    if (effect === 'off') return null;
    const length = duration[effect];
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const field = window.ADAI_FIELD_STUDY;
    const dots = window.__adaiDotRegistry;
    const particles = effect === 'bokeh' || effect === 'dither';
    if (motion.matches || document.hidden || (particles && (!field?.getTransform || !dots?.length)))
      return null;

    // Keep the live neighbourhood visible while the normal entity request
    // runs. Bound the wait, including decode time, for a slow or offline image.
    const controller = new AbortController();
    const { signal } = controller;
    let layer, frame, timer;
    let playhead = onReturn ? 1 : 0;
    let lastFrame;
    function finish() {
      if (signal.aborted) return;
      controller.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      layer?.remove();
      layer = null;
      overlay.removeAttribute('data-motion');
      overlay.style.removeProperty('opacity');
      if (effect === 'bokeh') overlay.style.removeProperty('filter');
      if (effect === 'margin' || effect === 'shelf') overlay.style.removeProperty('transform');
      if (effect === 'aperture') overlay.style.removeProperty('clip-path');
      onReturn?.();
    }
    if (!onReturn) overlay.style.opacity = '0';
    timer = setTimeout(finish, onReturn ? 300 : MAX_WAIT);
    for (const type of ['resize', 'pagehide', 'wheel', 'touchmove']) {
      window.addEventListener(type, finish, { signal, passive: true, capture: true });
    }
    window.addEventListener(
      'keydown',
      (event) => {
        // Let the profile handle the first Escape. A second one only skips
        // the return, without also resetting the camera below it.
        if (event.key === 'Escape' && !onReturn) return;
        if (onReturn) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        finish();
      },
      { signal, capture: true }
    );
    motion.addEventListener?.('change', finish, { signal });
    document.addEventListener('visibilitychange', finish, { signal });
    // A click skips the animation without following a still-hidden article link.
    overlay.addEventListener(
      'click',
      (event) => {
        if (!onReturn && event.target.closest('.ev-close')) return;
        event.preventDefault();
        event.stopPropagation();
        finish();
      },
      { signal, capture: true }
    );

    async function reveal() {
      if (signal.aborted) return;
      try {
        let image;
        if (effect === 'dither') {
          image =
            target ||
            (onReturn
              ? visibleWork(overlay)
              : overlay.querySelector(
                  '[data-gallery="carousel"] .ag-current img, .ag-preview img, [data-gallery="wall"] .ev-work img'
                ) || overlay.querySelector('.ev-hero img'));
          if (!image) return finish();
          await image.decode();
        } else if (!onReturn && (effect === 'shelf' || effect === 'point')) {
          // Give the first row a brief chance to decode together. A slow or
          // broken thumbnail must not hold up the whole page.
          const visible = [...overlay.querySelectorAll(workImages)]
            .filter((img) => {
              const box = img.getBoundingClientRect();
              return box.width && box.height && box.top < innerHeight && box.top + box.height > 0;
            })
            .slice(0, 10);
          const pending = visible.map((img) => img.decode());
          if (pending.length) {
            let timeout;
            await Promise.race([
              Promise.allSettled(pending),
              new Promise((resolve) => {
                timeout = setTimeout(resolve, 320);
              }),
            ]);
            clearTimeout(timeout);
          }
        }
        if (signal.aborted) return;
        const width = innerWidth,
          height = innerHeight;
        let draw;
        if (particles) {
          const camera = field.getTransform();
          if (!camera) return finish();
          const src = projectDots(width, height, camera, dots);
          draw =
            effect === 'bokeh'
              ? bokeh(overlay, origin, src, width, height)
              : dither(overlay, origin, src, width, height, image);
        } else if (effect === 'point') draw = point(overlay, origin, width, height);
        else if (effect === 'shelf') draw = shelf(overlay, width, height);
        else draw = pageMotion(overlay, effect, origin, width, height);
        if (!draw) return finish();
        let ctx;
        if (effect !== 'margin' && effect !== 'aperture') {
          layer = document.createElement('canvas');
          layer.className = 'ev-' + effect;
          layer.setAttribute('aria-hidden', 'true');
          layer.style.cssText =
            'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1001';
          const scale = Math.min(2, devicePixelRatio || 1);
          layer.width = Math.round(width * scale);
          layer.height = Math.round(height * scale);
          ctx = layer.getContext('2d');
          ctx.scale(scale, scale);
          document.body.appendChild(layer);
        }
        overlay.setAttribute('data-motion', effect);
        clearTimeout(timer);
        // A stalled frame loop must also release the article.
        timer = setTimeout(finish, length + 250);
        lastFrame = performance.now();
        function paint(now) {
          if (signal.aborted) return;
          const elapsed = Math.max(0, now - lastFrame);
          lastFrame = now;
          playhead = clamp(playhead + (onReturn ? -elapsed / (length * 0.7) : elapsed / length));
          if (onReturn ? playhead <= 0 : playhead >= 1) return finish();
          ctx?.clearRect(0, 0, width, height);
          draw(ctx, playhead);
          frame = requestAnimationFrame(paint);
        }
        frame = requestAnimationFrame(paint);
      } catch {
        // Missing data, unavailable canvas or a CORS-restricted image must
        // never prevent the original article from opening.
        finish();
      }
    }
    function reverse(done) {
      if (signal.aborted) return false;
      onReturn = done;
      if (!playhead) finish();
      else {
        clearTimeout(timer);
        timer = setTimeout(finish, length * 0.7 * playhead + 250);
      }
      return true;
    }
    return { reveal, finish, reverse, effect };
  }

  function focusOrigin() {
    const graph = window.ADAI_GRAPH_FIELD;
    const point = graph?.brandPointForNode?.(graph.focusedId);
    const origin = point && window.ADAI_FIELD_STUDY?.projectBrandPoint?.(point.x, point.y);
    return origin || { x: innerWidth / 2, y: innerHeight / 2 };
  }

  function replay(overlay) {
    const effect = modeFor('profile');
    const target = effect === 'dither' ? visibleWork(overlay) : null;
    if (effect === 'dither' && !target) return null;
    const entry = begin(overlay, focusOrigin(), { target });
    entry?.reveal();
    return entry;
  }

  function leave(overlay, entrance, done) {
    // Reverse an in-flight transition in place. After reading, rebuild it
    // from the current DOM and the current Field camera.
    if (entrance?.effect === modeFor('back') && entrance.reverse(done)) return entrance;
    entrance?.finish();
    const exit = begin(overlay, focusOrigin(), { onReturn: done });
    if (exit) exit.reveal();
    else done();
    return exit;
  }
  window.ADAI_PROFILE_TRANSITION = {
    begin,
    leave,
    replay,
    currentMode,
    modeFor,
    applyMode,
    bindSelector,
    enabled,
    focusOrigin,
    graphMotion,
  };
})();
