// Field study controls are opt-in. Keep the URL usable for sharing a comparison.
(() => {
  const panel = document.getElementById('adai-study');
  const toggle = panel.querySelector('summary');
  const replay = panel.querySelector('.study-replay');
  const note = panel.querySelector('output');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // Where the open panel is a sheet over the work (study-picker.css), it waits as a bar until asked for.
  const small = matchMedia('(max-width: 767px), (max-height: 499px)');
  const transition = window.ADAI_PROFILE_TRANSITION;
  const view = window.ADAI_ENTITY_VIEW;
  const read = () => new URLSearchParams(location.search);
  const steps = [...panel.querySelectorAll('[data-step]')];
  for (const select of steps) transition.bindSelector(select);

  const choices = new Map();
  function set(values) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(values)) {
      choices.set(key, value);
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url);
  }

  function setDirection(step, effect) {
    const params = read();
    const settings = [];
    for (const select of steps) {
      const name = select.dataset.step;
      const mode = name === step ? effect : transition.modeFor(name, params);
      if (mode !== 'off') settings.push(name + ':' + mode);
    }
    set({ steps: settings.join(',') || 'none' });
    if (step === 'profile' || step === 'back') view.updateEffect();
  }

  function sync() {
    const params = read();
    const breadcrumb = document.querySelector('#adai-breadcrumb .adai-transition');
    if (breadcrumb) breadcrumb.value = transition.modeFor('profile', params);
    if (panel.hidden) return;
    const active = view.isOpen && document.querySelector('#entity-view .ag-tools [aria-pressed="true"]');
    const layout = active ? active.dataset.layout : params.get('layout');
    for (const select of steps) {
      select.value = transition.modeFor(select.dataset.step, params);
      select.disabled = motion.matches;
    }
    window.ADAI_STUDY_PICKER.update(layout, Boolean(active));
    for (const button of panel.querySelectorAll('[data-effect]')) {
      const uniform = steps.every((select) => select.value === button.dataset.effect);
      button.setAttribute('aria-pressed', String(uniform));
      button.disabled = motion.matches;
    }
    const ready = view.isOpen && document.querySelector('#entity-view .ev-article[data-node-id]');
    replay.hidden = !ready || motion.matches || !transition.enabled('profile');
    let message = '';
    if (motion.matches) message = 'Reduced motion is on';
    else if (!view.isOpen)
      message = document.body.classList.contains('field-graph-focused')
        ? 'Graph · Open the centre or Esc to Field.'
        : 'Field · Choose a point to see its graph.';
    else if (!ready) message = 'Opening profile…';
    else if (!active) message = 'Layout applies to the next artist.';
    note.textContent = message;
    note.hidden = !note.textContent;
  }

  function show(visible) {
    panel.hidden = !visible;
    panel.open = visible;
    set({ debug: visible ? '1' : null });
    sync();
  }
  panel.hidden = read().get('debug') !== '1';
  panel.open = !panel.hidden && !small.matches;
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
      } else set({ layout: galleryOption });
    } else if (effect) {
      set({ transition: effect, steps: 'all' });
      view.updateEffect();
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
    const select = event.target;
    if (!select.matches('#adai-study select[data-step], #adai-breadcrumb .adai-transition')) return;
    setDirection(select.dataset.step || 'profile', select.value);
    sync();
  });
  document.addEventListener('click', (event) => {
    const layout = event.target.closest('.ag-tools [data-layout]');
    if (layout) {
      choices.set('layout', layout.dataset.layout);
      sync();
    }
  });
  // A layout chosen elsewhere is kept across Back like one chosen here. Graph styles keep their own.
  window.addEventListener('adai:gallery-layout', ({ detail }) => {
    if (detail?.id && detail.id === read().get('layout')) choices.set('layout', detail.id);
    sync();
  });
  window.addEventListener('adai:entity-ready', sync);
  window.addEventListener('adai:entity-view', sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // Back navigates the Field. Keep edits made at a later step of this comparison.
  window.addEventListener(
    'popstate',
    () => {
      if (!choices.size) return;
      const url = new URL(location.href);
      for (const [key, value] of choices) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(history.state, '', url);
    },
    { capture: true }
  );
  window.addEventListener('popstate', () => {
    if (panel.hidden) panel.open = !small.matches;
    panel.hidden = read().get('debug') !== '1';
    sync();
  });
  motion.addEventListener('change', sync);
  // Turned or resized into a small screen: the sheet would cover what was being looked at.
  small.addEventListener('change', () => {
    if (small.matches) panel.open = false;
  });
  sync();
})();
