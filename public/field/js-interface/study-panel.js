/**
 * A(DAI): the study panel as an object on the screen: its box, and a live readout of how the page is running.
 *
 * The box: `adai:study-panel` on the window, detail { open, rect: { left, top, right, bottom } | null } in CSS pixels,
 * sent when the panel opens, closes, hides, moves or changes size. The latest is window.ADAI_STUDY_PANEL. What draws
 * around the panel can lay itself out from this instead of measuring.
 *
 * The readout: requestAnimationFrame deltas over the last two seconds, written out three times a second. A frame costs
 * one array write and reads no layout. Nothing runs while the panel is hidden.
 */
(() => {
  const WINDOW = 2000;
  const EVERY = 330;
  const RATES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240];

  /** Frames per second and the 95th percentile frame time, from frame times in milliseconds. */
  function summary(deltas) {
    if (deltas.length < 2) return null;
    const sorted = Float64Array.from(deltas).sort();
    let total = 0;
    for (const d of sorted) total += d;
    return {
      fps: (1000 * sorted.length) / total,
      p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
      // Frames can come late but never before the display asks: the quick ones show its rhythm.
      quick: sorted[Math.floor(sorted.length * 0.2)],
    };
  }

  /** The display's refresh rate behind the quickest steady frame time: a usual rate when one is within 4 %. */
  function refreshRate(ms) {
    const hz = 1000 / ms;
    const usual = RATES.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a));
    return Math.abs(usual - hz) / usual < 0.04 ? usual : Math.round(hz);
  }

  const api = { open: false, rect: null, summary, refreshRate };
  window.ADAI_STUDY_PANEL = api;
  const panel = document.getElementById('adai-study');
  if (!panel) return;

  // ---- the box ----
  let sent = '';
  function announce() {
    const box = panel.hidden ? null : panel.getBoundingClientRect();
    const rect = box && box.width ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom } : null;
    const open = Boolean(rect) && panel.open;
    const key = JSON.stringify([open, rect]);
    if (key === sent) return;
    sent = key;
    Object.assign(api, { open, rect });
    window.dispatchEvent(new CustomEvent('adai:study-panel', { detail: { open, rect } }));
  }

  // ---- the readout ----
  const bar = panel.querySelector('.study-rate');
  const [rate, screen] = panel.querySelectorAll('.study-meter span');
  const deltas = new Float64Array(600);
  const recent = [];
  let count = 0,
    last = 0,
    written = 0,
    quickest = Infinity,
    frame = 0;

  function stage() {
    if (document.querySelector('#entity-view iframe.sg-frame.is-ready')) return 'Coil';
    if (window.ADAI_ENTITY_VIEW?.isOpen) return 'Profile';
    return document.body.classList.contains('field-graph-focused') ? 'Graph' : 'Field';
  }
  const write = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };
  function report() {
    recent.length = 0;
    for (let i = count - 1, sum = 0; i >= 0 && i >= count - deltas.length && sum < WINDOW; i--) {
      recent.push(deltas[i % deltas.length]);
      sum += recent.at(-1);
    }
    const now = summary(recent);
    if (!now) return;
    // A settled window only: the first frames after a load say nothing about the display.
    if (recent.length > 20) quickest = Math.min(quickest, now.quick);
    const speed = `${Math.round(now.fps)} fps · p95 ${now.p95.toFixed(1)} ms`;
    const at = stage();
    if (panel.dataset.stage !== at) panel.dataset.stage = at;
    if (!panel.open) return write(bar, speed);
    write(rate, speed);
    const display = quickest < Infinity ? refreshRate(quickest) + ' Hz' : '…';
    write(screen, `${at} · ${display} · ${innerWidth}×${innerHeight} @${+devicePixelRatio.toFixed(2)}x`);
  }
  function tick(now) {
    if (last) deltas[count++ % deltas.length] = now - last;
    last = now;
    if (now - written > EVERY) {
      written = now;
      report();
    }
    frame = requestAnimationFrame(tick);
  }
  function run() {
    const wanted = !panel.hidden && !document.hidden;
    if (wanted === Boolean(frame)) return;
    cancelAnimationFrame(frame);
    // A pause is not a slow frame: start counting afresh.
    count = last = 0;
    frame = wanted ? requestAnimationFrame(tick) : 0;
  }

  const update = () => {
    document.body.classList.toggle('field-study-panel', !panel.hidden);
    announce();
    run();
  };
  new ResizeObserver(update).observe(panel);
  new MutationObserver(update).observe(panel, { attributes: true, attributeFilter: ['hidden', 'open'] });
  // The panel sits lower while a profile is open.
  new MutationObserver(announce).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', () => {
    // Possibly another display.
    quickest = Infinity;
    announce();
  });
  document.addEventListener('visibilitychange', run);
  update();
})();
