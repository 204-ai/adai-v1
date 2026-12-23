// Move the same works from one arrangement to the next. Rectangles are read
// from the screen before and after a change, so a work that is still moving
// continues from where it is.
(() => {
  const EASE = 'cubic-bezier(.2, 0, 0, 1)';
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The painted picture inside its box (object-fit: contain), on screen.
  function pictureRect(box, ratio) {
    const rect = box?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    const w = ratio ? Math.min(rect.width, rect.height * ratio) : rect.width;
    const h = ratio ? Math.min(rect.height, rect.width / ratio) : rect.height;
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w, h };
  }

  const near = (r) =>
    r.x + r.w / 2 > -80 && r.x - r.w / 2 < innerWidth + 80 && r.y + r.h / 2 > -80 && r.y - r.h / 2 < innerHeight + 80;

  function stop(element) {
    for (const animation of element.getAnimations?.() || []) if (animation.id === 'ag') animation.cancel();
  }

  const moving = (element) => Boolean(element.getAnimations?.().some((animation) => animation.id === 'ag'));

  function run(element, frames, options) {
    const animation = element.animate(frames, { easing: EASE, fill: 'backwards', ...options });
    animation.id = 'ag';
  }

  function show(element, duration = 220, delay = 0) {
    stop(element);
    if (!reduced()) run(element, [{ opacity: 0 }, { opacity: 1 }], { duration, delay, easing: 'ease-out' });
  }

  // Both rectangles share the picture's proportions, so one scale is enough
  // and nothing stretches on the way.
  function move(element, from, to, duration) {
    if (reduced() || !to) return;
    if (!from) return show(element, duration * 0.7, duration * 0.25);
    const dx = from.x - to.x,
      dy = from.y - to.y,
      scale = Math.sqrt((from.w * from.h) / (to.w * to.h));
    if (Math.abs(dx) + Math.abs(dy) < 0.5 && Math.abs(scale - 1) < 0.002) return;
    if (!near(from) && !near(to)) return;
    run(element, [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: 'none' }], { duration });
  }

  window.ADAI_GALLERY_MORPH = { pictureRect, moving, stop, move, show };
})();
