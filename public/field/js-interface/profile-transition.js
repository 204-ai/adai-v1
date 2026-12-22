/**
 * Optional entrance for the Field's native profile overlay. The article owns
 * the image, the address and the close action. This layer only paints over it.
 */
(() => {
  const duration = { dither: 3100, bokeh: 2350 };
  function currentMode() {
    return new URLSearchParams(window.location.search).get('transition') === 'bokeh' ? 'bokeh' : 'dither';
  }

  function bindSelector(select) {
    if (!select) return;
    select.value = currentMode();
    select.addEventListener('change', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('transition', select.value);
      window.history.replaceState(window.history.state, '', url);
    });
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
    const ratio = img.naturalWidth / img.naturalHeight;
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
    return (ctx, time) => {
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
    const pattern = stipple(image, src.length);
    if (!pattern) return null;
    const data = matchParticles(src, pattern, width, height, origin);
    const print = contain(width * 0.9, height * 0.82, pattern.ratio, width / 2, height / 2);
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
      if (settle > 0 && end === print) end = destination();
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
  // relation colour so every frame is just a series of scaled draws.
  function aperture(color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const light = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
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
    ctx.fillRect(0, 0, 256, 256);
    return canvas;
  }

  function bokeh(overlay, origin, dots, width, height) {
    const sprites = new Map();
    const lights = [];
    function add(p, color, size, alpha, depth) {
      if (!sprites.has(color)) sprites.set(color, aperture(color));
      lights.push({ x: p.x, y: p.y, sprite: sprites.get(color), size, alpha, depth });
    }
    // The full unzoomed Field is dense. Sample only visible points, thinning
    // them as a group to keep the discs distinct at any magnification.
    const visible = dots.filter((p) => p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height);
    const stride = Math.max(1, Math.ceil(visible.length / 180));
    const scale = Math.min(width, height);
    for (let i = 0; i < visible.length; i += stride) {
      const p = visible[i];
      const depth = (Math.sin(p.x * 0.13 + p.y * 0.73) + 1) / 2;
      const color = i % 3 ? '#adc9e8' : '#f3e5c7';
      add(p, color, scale * (0.012 + 0.075 * depth * depth), 0.045 + 0.13 * depth, depth);
    }
    const neighbours = window.ADAI_GRAPH_FIELD?.inPlaceVisibleNeighbors || [];
    const exposure = Math.min(1, Math.sqrt(14 / Math.max(1, neighbours.length)));
    for (const { item, point } of neighbours) {
      const depth = (Math.sin(point.x * 0.17 + point.y * 0.05) + 1) / 2;
      add(
        point,
        /^#[0-9a-f]{6}$/i.test(item.edgeColor) ? item.edgeColor : '#7eb8da',
        scale * (0.125 + depth * 0.14),
        0.82 * exposure,
        depth
      );
    }
    add(origin, '#d5eaff', scale * 0.235, 0.83, 0.55);
    return (ctx, t) => {
      const defocus = smooth(0, 0.45, t);
      const focus = smooth(0.47, 0.97, t);
      const fade = 1 - smooth(0.45, 0.85, t);
      const page = smooth(0.32, 0.68, t);
      const blur = Math.min(29, scale * 0.045);
      overlay.style.opacity = String(page);
      overlay.style.filter = 'blur(' + blur * (1 - focus) + 'px)';
      overlay.style.transform = 'scale(' + (1 + 0.055 * (1 - focus)) + ')';
      // Blur the actual field beneath the lights until the article covers it.
      ctx.canvas.style.backdropFilter = 'blur(' + Math.round(9 * defocus * (1 - page)) + 'px)';
      ctx.globalAlpha = 0.64 * defocus * (1 - page);
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (const light of lights) {
        const { x, y, sprite, size, alpha, depth } = light;
        const spread = smooth(depth * 0.095, 0.38 + depth * 0.13, t);
        const zoom = (0.09 + 0.24 * depth) * smooth(0, 0.8, t);
        const r = 3 + size * spread * (1 + 0.46 * focus);
        ctx.globalAlpha = alpha * smooth(0, 0.18, t) * fade;
        ctx.drawImage(sprite, x + (x - origin.x) * zoom - r, y + (y - origin.y) * zoom - r, 2 * r, 2 * r);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  function begin(overlay, origin) {
    const effect = currentMode();
    const length = duration[effect];
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const field = window.ADAI_FIELD_STUDY;
    const dots = window.__adaiDotRegistry;
    if (motion.matches || !field?.getTransform || !dots?.length || document.hidden) return null;

    // Keep the live neighbourhood visible while the normal entity request
    // runs. Bound the wait, including decode time, for a slow or offline image.
    const controller = new AbortController();
    const { signal } = controller;
    let layer, frame, timer;
    function finish() {
      if (signal.aborted) return;
      controller.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      layer?.remove();
      layer = null;
      overlay.style.removeProperty('opacity');
      if (effect === 'bokeh') {
        overlay.style.removeProperty('filter');
        overlay.style.removeProperty('transform');
      }
    }
    overlay.style.opacity = '0';
    timer = setTimeout(finish, MAX_WAIT);
    for (const type of ['resize', 'pagehide', 'wheel', 'touchmove', 'keydown']) {
      window.addEventListener(type, finish, { signal, passive: true, capture: true });
    }
    motion.addEventListener?.('change', finish, { signal });
    document.addEventListener('visibilitychange', finish, { signal });
    // A click skips the animation without following a still-hidden article link.
    overlay.addEventListener(
      'click',
      (event) => {
        if (!event.target.closest('.ev-close')) {
          event.preventDefault();
          event.stopPropagation();
        }
        finish();
      },
      { signal, capture: true }
    );

    async function reveal() {
      if (signal.aborted) return;
      try {
        const image =
          overlay.querySelector(
            '[data-gallery="carousel"] .ag-current img, .ag-preview img, [data-gallery="wall"] .ev-work img'
          ) || overlay.querySelector('.ev-hero img');
        if (effect === 'dither') {
          if (!image) return finish();
          await image.decode();
          if (signal.aborted) return;
        }
        const width = innerWidth,
          height = innerHeight;
        const camera = field.getTransform();
        if (!camera) return finish();
        const src = projectDots(width, height, camera, dots);
        const draw =
          effect === 'bokeh'
            ? bokeh(overlay, origin, src, width, height)
            : dither(overlay, origin, src, width, height, image);
        if (!draw) return finish();
        layer = document.createElement('canvas');
        layer.className = 'ev-' + effect;
        layer.setAttribute('aria-hidden', 'true');
        layer.style.cssText =
          'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1001';
        const scale = Math.min(2, devicePixelRatio || 1);
        layer.width = Math.round(width * scale);
        layer.height = Math.round(height * scale);
        const ctx = layer.getContext('2d');
        ctx.scale(scale, scale);
        document.body.appendChild(layer);
        clearTimeout(timer);
        // A stalled frame loop must also release the article.
        timer = setTimeout(finish, length + 250);
        const started = performance.now();
        function paint(now) {
          if (signal.aborted) return;
          const time = clamp((now - started) / length);
          if (time >= 1) return finish();
          ctx.clearRect(0, 0, width, height);
          draw(ctx, time);
          frame = requestAnimationFrame(paint);
        }
        frame = requestAnimationFrame(paint);
      } catch {
        // Missing data, unavailable canvas or a CORS-restricted image must
        // never prevent the original article from opening.
        finish();
      }
    }
    return { reveal, finish };
  }
  window.ADAI_PROFILE_TRANSITION = { begin, bindSelector };
})();
