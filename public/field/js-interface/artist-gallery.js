// Display the artist's existing works as a wall, a slide sequence or an index.
// Keep the original article and its node links intact in every layout.
(() => {
  function mount(overlay) {
    const article = overlay.querySelector('.ev-article');
    const books = article?.querySelector('.ev-publications');
    const works = (books?.content || article)?.querySelector('.ev-works');
    if (!works || !['practitioner', 'collective'].includes(article.dataset.nodeType)) return;
    const items = [...works.querySelectorAll('.ev-work')];
    const images = items.map((item) => item.querySelector('.ev-work-img img'));
    if (!images.some(Boolean)) return;

    const section = works.closest('.ev-section');
    const original = document.createComment('works');
    if (!books) section.before(original);
    const divider = article.querySelector('.ev-hr');
    const toolbar = document.createElement('nav');
    toolbar.className = 'ag-tools';
    toolbar.setAttribute('aria-label', 'Artist layout');
    toolbar.innerHTML = `
      <button data-layout="original">original</button>
      <button data-layout="wall">full wall</button>
      <button data-layout="carousel">carousel</button>
      <button data-layout="catalogue">catalogue</button>`;
    article.prepend(toolbar);
    const tools = [...toolbar.querySelectorAll('button')];
    const heading = document.createElement('div');
    heading.className = 'ag-heading';
    const kind = books ? 'publication' : 'work';
    heading.innerHTML = `<span>${items.length} ${kind}${items.length === 1 ? '' : 's'}</span><button>artist info ↓</button>`;
    heading.querySelector('button').onclick = () => divider.scrollIntoView({ block: 'start' });
    const controls = document.createElement('div');
    controls.className = 'ag-controls';
    controls.innerHTML = `<button aria-label="Previous work">←</button><span aria-live="polite"></span><button aria-label="Next work">→</button>`;
    const preview = document.createElement('div');
    preview.className = 'ag-preview';
    function adjacent(step, label) {
      const button = document.createElement('button');
      button.className = 'ag-adjacent';
      button.setAttribute('aria-label', label);
      button.tabIndex = -1;
      button.onclick = () => select(index + step);
      return button;
    }
    const before = adjacent(-1, 'Show previous work');
    const after = adjacent(1, 'Show next work');
    const counter = controls.querySelector('span');
    const count = (n) => String(n).padStart(2, '0');
    let index = images.findIndex(Boolean);
    let layout;
    let touch;
    function select(n) {
      index = (n + items.length) % items.length;
      const current = items[index];
      works.querySelector('.ag-current')?.classList.remove('ag-current');
      current.classList.add('ag-current');
      counter.textContent = count(index + 1) + ' / ' + count(items.length);
      if (layout === 'carousel') {
        if (images[index]) images[index].loading = 'eager';
        if (items.length > 2) {
          [before, after].forEach((button, i) => {
            const image = images[(index + (i ? 1 : -1) + items.length) % items.length];
            button.hidden = !image;
            if (image) button.replaceChildren(image.cloneNode());
          });
          works.prepend(before);
          works.append(after);
        }
      }
      if (layout === 'catalogue') {
        const image = images[index];
        preview.replaceChildren();
        if (image) {
          const clone = image.cloneNode();
          clone.loading = 'eager';
          const link = current.querySelector('.ev-work-title a')?.cloneNode();
          if (link) {
            link.append(clone);
            preview.append(link);
          } else preview.append(clone);
        } else preview.textContent = 'Image unavailable';
      }
    }
    function render(next) {
      layout = tools.some((b) => b.dataset.layout === next) ? next : 'original';
      tools.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layout === layout)));
      heading.remove();
      controls.remove();
      preview.remove();
      before.remove();
      after.remove();
      section.classList.toggle('ag-section', layout !== 'original');
      section.classList.toggle('ag-books', Boolean(books) && layout === 'wall');
      section.classList.toggle('ag-many', layout === 'wall' && items.length > 8);
      if (layout === 'original') {
        delete article.dataset.gallery;
        if (books) books.content.append(section);
        else original.after(section);
        return;
      }
      article.dataset.gallery = layout;
      divider.before(heading, section);
      if (layout === 'carousel' && items.length > 1) heading.prepend(controls);
      if (layout === 'catalogue') section.append(preview);
      select(index);
    }
    for (const button of tools)
      button.onclick = () => {
        render(button.dataset.layout);
        const url = new URL(location.href);
        url.searchParams.set('layout', layout);
        history.replaceState(history.state, '', url);
      };
    controls.firstElementChild.onclick = () => select(index - 1);
    controls.lastElementChild.onclick = () => select(index + 1);
    // Keep handlers scoped to this article so a replacement releases them.
    const keys = (e) => {
      if (
        layout !== 'carousel' ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      select(index + (e.key === 'ArrowLeft' ? -1 : 1));
    };
    if (overlay.classList.contains('is-page')) document.addEventListener('keydown', keys);
    else {
      article.addEventListener('keydown', keys);
      overlay.querySelector('.ev-close')?.addEventListener('keydown', keys);
    }
    works.addEventListener(
      'touchstart',
      (e) => {
        touch = e.touches.length === 1 ? e.touches[0] : null;
      },
      { passive: true }
    );
    works.addEventListener(
      'touchend',
      (e) => {
        if (!touch || layout !== 'carousel') return;
        const dx = e.changedTouches[0].clientX - touch.clientX;
        const dy = e.changedTouches[0].clientY - touch.clientY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) select(index + (dx < 0 ? 1 : -1));
        touch = null;
      },
      { passive: true }
    );
    items.forEach((item, i) => {
      const show = () => {
        if (layout === 'catalogue' && index !== i) select(i);
      };
      item.addEventListener('pointerenter', show);
      item.addEventListener('focusin', show);
      const image = images[i];
      if (!image) return;
      const size = () =>
        item.style.setProperty(
          '--ratio',
          Math.max(0.45, Math.min(2.5, image.naturalWidth / image.naturalHeight))
        );
      if (image.naturalWidth) size();
      else image.addEventListener('load', size, { once: true });
    });
    const highlighted = ['chiara-canali', 'vera-molnar'].includes(article.dataset.nodeSlug);
    render(new URLSearchParams(location.search).get('layout') || (highlighted ? 'wall' : 'original'));
  }
  window.ADAI_ARTIST_GALLERY = { mount };
})();
