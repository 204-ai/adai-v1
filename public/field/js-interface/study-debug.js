// Field study controls are opt-in. Keep the URL usable for sharing a comparison.
(() => {
  const panel = document.getElementById('adai-study');
  const toggle = panel.querySelector('summary');
  const replay = panel.querySelector('.study-replay');
  const note = panel.querySelector('output');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const transition = window.ADAI_PROFILE_TRANSITION;
  const view = window.ADAI_ENTITY_VIEW;
  const read = () => new URLSearchParams(location.search);
  function set(key, value) {
    const url = new URL(location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    history.replaceState(history.state, '', url);
  }

  function sync() {
    if (panel.hidden) return;
    const params = read();
    const active = view.isOpen && document.querySelector('#entity-view .ag-tools [aria-pressed="true"]');
    const layout = active ? active.dataset.layout : params.get('layout');
    const effect = transition.currentMode();
    for (const button of panel.querySelectorAll('[data-gallery-option]')) {
      button.setAttribute('aria-pressed', String(button.dataset.galleryOption === layout));
    }
    for (const button of panel.querySelectorAll('[data-effect]')) {
      button.setAttribute('aria-pressed', String(button.dataset.effect === effect));
      button.disabled = motion.matches;
    }
    const ready = view.isOpen && document.querySelector('#entity-view .ev-article[data-node-id]');
    replay.hidden = !ready || motion.matches;
    let message = '';
    if (motion.matches) message = 'Reduced motion is on';
    else if (!view.isOpen) message = 'Choose a point, then open its profile.';
    else if (!ready) message = 'Opening profile…';
    else if (!active) message = 'Layout applies to the next artist.';
    note.textContent = message;
    note.hidden = !note.textContent;
  }

  function show(visible) {
    panel.hidden = !visible;
    panel.open = visible;
    set('debug', visible ? '1' : null);
    sync();
  }
  panel.hidden = read().get('debug') !== '1';
  panel.open = !panel.hidden;
  panel.querySelector('.study-hide').onclick = () => show(false);
  document.addEventListener('keydown', (event) => {
    if (
      event.key.toLowerCase() !== 'd' ||
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.isComposing ||
      event.target.closest?.('input, textarea, select, [contenteditable]')
    )
      return;
    event.preventDefault();
    show(panel.hidden || !panel.open);
    if (!panel.hidden) toggle.focus({ preventScroll: true });
  });

  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { galleryOption, effect } = button.dataset;
    if (galleryOption) {
      // Use the real gallery toolbar so the selected work survives a switch.
      const native =
        view.isOpen && document.querySelector('#entity-view .ag-tools [data-layout="' + galleryOption + '"]');
      if (native) {
        native.click();
        document.getElementById('entity-view').scrollTop = 0;
      } else set('layout', galleryOption);
    } else if (effect) {
      set('transition', effect);
      view.updateEffect();
      const select = document.querySelector('#adai-breadcrumb .adai-transition');
      if (select) select.value = effect;
    } else if (button === replay) {
      sync();
      if (!view.replay()) {
        note.hidden = false;
        note.textContent = 'Dither needs an image in view.';
      }
      return;
    }
    sync();
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('.adai-transition')) sync();
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('.ag-tools [data-layout]')) sync();
  });
  window.addEventListener('adai:entity-ready', sync);
  window.addEventListener('adai:entity-view', sync);
  window.addEventListener('popstate', () => {
    if (panel.hidden) panel.open = true;
    panel.hidden = read().get('debug') !== '1';
    sync();
  });
  motion.addEventListener('change', sync);
  sync();
})();
