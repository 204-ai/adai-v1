// Display the artist's existing works in one of several formations.
// Keep the original article and its node links intact in every layout.
//
// original, wall, carousel and catalogue are laid out by the stylesheet. The
// others are placed from galleries/geometry.js: each picture and its title
// get a position inside the same .ev-works. galleries/morph.js then moves the
// works from where they were. The list of formations is galleries/formations.js.
(() => {
  const geometry = window.ADAI_GALLERY_GEOMETRY;
  const morph = window.ADAI_GALLERY_MORPH;
  const NATIVE = ['original', 'wall', 'carousel', 'catalogue'];
  // Pointing or tabbing changes the title only, nothing moves.
  const STILL = ['contact', 'years', 'tone'];
  const FOCUS = ['lead', 'salon', 'orbit', 'pair', 'strip', 'depth'];
  const SWITCH = 620,
    STEP = 460;
  // Proportions and lightness by image address, kept while the page is open
  // so that a second visit is laid out correctly from the first frame.
  const ratios = new Map();
  const tones = new Map();

  // Lightness is read in a worker, once for each image. Where there is none,
  // the page decodes the image first and then only has to scale it down.
  const HERE = document.currentScript.src;
  const reading = new Map();
  let reader;
  function readTone(image) {
    const { src } = image;
    if (tones.has(src)) return null;
    if (!reading.has(src)) {
      reading.set(
        src,
        new Promise((resolve) => {
          const done = (tone) => {
            tones.set(src, tone);
            reading.delete(src);
            resolve();
          };
          if (window.Worker && window.OffscreenCanvas) {
            if (!reader) {
              const file = new URL('galleries/tone-worker.js', HERE);
              file.search = new URL(HERE).search;
              reader = new Worker(file);
              reader.waiting = new Map();
              reader.onmessage = ({ data }) => {
                reader.waiting.get(data.src)?.(data.tone);
                reader.waiting.delete(data.src);
              };
              reader.onerror = () => {
                for (const settle of reader.waiting.values()) settle(null);
                reader.waiting.clear();
              };
            }
            reader.waiting.set(src, done);
            reader.postMessage(src);
          } else {
            image
              .decode()
              .then(() => done(lightness(image)))
              .catch(() => done(null));
          }
        })
      );
    }
    return reading.get(src);
  }
  function lightness(image) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    const ctx = canvas.getContext('2d');
    try {
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, 12, 12);
      ctx.drawImage(image, 0, 0, 12, 12);
      const { data } = ctx.getImageData(0, 0, 12, 12);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4)
        sum += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      return sum / (144 * 255);
    } catch {
      return null; // an unreadable image waits with the missing ones
    }
  }

  // The year shown beside a work, or the one closing a citation.
  function yearOf(item) {
    const shown = item.querySelector('.ev-work-year')?.textContent.match(/\d{4}/);
    const cited = item.querySelector('.ev-work-title')?.textContent.match(/\([^()]*\b((?:19|20)\d\d)\)\s*$/);
    const year = shown ? shown[0] : cited?.[1];
    return year ? Number(year) : null;
  }

  function mount(overlay) {
    const article = overlay.querySelector('.ev-article');
    // The stylesheet asks for attributes and classes, not :has(). With the
    // whole Field in the same document, each :has() is looked up again at
    // every change to the page.
    delete overlay.dataset.ag;
    const books = article?.querySelector('.ev-publications');
    const works = (books?.content || article)?.querySelector('.ev-works');
    if (!works || !['practitioner', 'collective'].includes(article.dataset.nodeType)) return;
    const items = [...works.querySelectorAll('.ev-work')];
    const images = items.map((item) => item.querySelector('.ev-work-img img'));
    if (!images.some(Boolean)) return;
    const boxes = items.map((item) => item.querySelector('.ev-work-img'));
    const bodies = items.map((item) => item.querySelector('.ev-work-body'));

    const section = works.closest('.ev-section');
    const original = document.createComment('works');
    if (!books) section.before(original);
    const divider = article.querySelector('.ev-hr');
    const toolbar = document.createElement('nav');
    toolbar.className = 'ag-tools';
    toolbar.setAttribute('aria-label', 'Artist layout');
    const row = document.createElement('div'); // scrolls sideways on a phone
    for (const { id, label, thumb, note } of window.ADAI_GALLERY_FORMATIONS) {
      // Other galleries share the list. The toolbar only holds page layouts.
      if (!NATIVE.includes(id) && !geometry.has(id)) continue;
      const button = document.createElement('button');
      button.dataset.layout = id;
      button.title = note;
      button.setAttribute('aria-label', label);
      button.innerHTML = thumb;
      row.append(button);
    }
    const tools = [...row.children];
    const name = document.createElement('span');
    name.className = 'ag-name';
    name.setAttribute('aria-hidden', 'true');
    name.append('');
    toolbar.append(row, name);
    article.prepend(toolbar);
    // Changing a text node costs far less than replacing it.
    const write = (element, text) => {
      if (element.firstChild.data !== text) element.firstChild.data = text;
    };
    const nameOf = (button) => button?.getAttribute('aria-label').toLowerCase() || '';
    const showName = (button) => {
      write(name, nameOf(button || tools.find((b) => b.dataset.layout === layout)));
    };
    toolbar.addEventListener('pointerover', (e) => {
      const button = e.target.closest('button');
      showName(button);
      if (button?.dataset.layout === 'tone') readTones();
    });
    toolbar.addEventListener('pointerleave', () => showName());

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
    counter.append('');
    const count = (n) => String(n).padStart(2, '0');
    const wrap = (n) => (n + items.length) % items.length;
    let index = images.findIndex(Boolean);
    let mate = index; // the companion in a pair
    let layout;
    let opened = false; // the first formation is in place
    let order = null; // reading order where it is not the works' own
    let touch;
    const placed = () => geometry.has(layout);

    // ---------- Proportions ----------
    const dates = items.map(yearOf);
    function ratioOf(i) {
      const image = images[i];
      if (!image) return books ? 0.72 : 1;
      if (image.naturalWidth) ratios.set(image.src, image.naturalWidth / image.naturalHeight);
      else if (!ratios.has(image.src)) {
        // The graph the visitor came through has often loaded it already.
        const id = items[i].querySelector('a[data-node-id]')?.dataset.nodeId;
        const known = id && window.ADAI_GRAPH_FIELD?.thumbnailForNode?.(id);
        if (known?.naturalWidth) ratios.set(image.src, known.naturalWidth / known.naturalHeight);
      }
      return Math.max(0.3, Math.min(4, ratios.get(image.src) || (books ? 0.72 : 1)));
    }
    function toneOf(i) {
      const image = images[i];
      if (!image) return null;
      // Not read yet: in the middle until it is.
      return tones.has(image.src) ? tones.get(image.src) : 0.5;
    }

    // Settles when every picture's lightness is known, or null if it is now.
    function readTones() {
      const pending = images.map((image) => image && readTone(image)).filter(Boolean);
      return pending.length ? Promise.all(pending) : null;
    }

    // ---------- Placing ----------
    const labels = document.createElement('div');
    labels.className = 'ag-labels';
    let width = 0,
      room = 0;
    // The height left on the first screen below the title and toolbar.
    function measure() {
      const top = works.getBoundingClientRect().top - overlay.getBoundingClientRect().top + overlay.scrollTop;
      width = works.clientWidth;
      // A phone on its side has less height than any formation needs under the
      // title. There a formation fills the screen once it is scrolled to.
      room =
        innerHeight < 520
          ? Math.max(260, innerHeight - 70)
          : Math.max(width < 640 ? 400 : 420, Math.min(1000, innerHeight - top - 20));
    }
    const px = (style, box) => {
      for (const [key, value] of Object.entries(box)) style[key] = value == null ? '' : value + 'px';
    };
    function place() {
      if (!width) measure();
      let captionWidth;
      const result = geometry.arrange(layout, {
        ratios: items.map((_, i) => ratioOf(i)),
        W: width,
        H: room,
        gap: width < 640 ? 8 : Math.max(12, Math.min(22, width * 0.014)),
        narrow: width < 640,
        index,
        mate,
        years: dates,
        tones: layout === 'tone' ? items.map((_, i) => toneOf(i)) : [],
        captionHeight(i, w) {
          if (captionWidth !== w) {
            captionWidth = w;
            for (const body of bodies) body.style.width = w + 'px';
          }
          return bodies[i].offsetHeight;
        },
      });
      order = result.order || null;
      works.style.height = result.height + 'px';
      result.frames.forEach((frame, i) => {
        px(boxes[i].style, { left: frame.x, top: frame.y, width: frame.w, height: frame.h });
        boxes[i].style.zIndex = frame.z ?? '';
        boxes[i].style.display = frame.hidden ? 'none' : '';
        const caption = result.captions[i];
        // A title that is not shown stays under its work, so that tabbing to
        // it scrolls to the right place.
        const at = caption || { x: frame.x, y: frame.y, w: Math.max(40, frame.w) };
        px(bodies[i].style, { left: at.x, top: at.y, width: at.w });
        bodies[i].style.textAlign = at.align || '';
        bodies[i].classList.toggle('ag-quiet', !caption);
      });
      result.labels.forEach(({ text, x, y, w }, i) => {
        let label = labels.children[i];
        if (!label) {
          label = document.createElement('span');
          label.append('');
          labels.append(label);
        }
        write(label, text);
        px(label.style, { left: x, top: y, width: w });
      });
      while (labels.children.length > result.labels.length) labels.lastChild.remove();
      if (!result.labels.length) labels.remove();
      else if (!labels.isConnected) works.append(labels);
    }
    function unplace() {
      works.style.height = '';
      labels.remove();
      for (const element of [...boxes, ...bodies]) {
        for (const key of ['left', 'top', 'width', 'height', 'zIndex', 'display', 'textAlign']) element.style[key] = '';
        element.classList.remove('ag-quiet');
      }
    }

    // ---------- Moving ----------
    // The picture that stands for a work on screen: its own box, the large
    // catalogue preview, or the copy beside a carousel slide.
    function standIn(i) {
      if (layout === 'catalogue' && i === index) return preview.querySelector('img');
      if (layout === 'carousel' && i !== index) {
        if (i === wrap(index - 1) && before.isConnected && !before.hidden) return before;
        if (i === wrap(index + 1) && after.isConnected && !after.hidden) return after;
      }
      return boxes[i];
    }
    const pictures = () => items.map((_, i) => morph.pictureRect(standIn(i), images[i] && ratioOf(i)));
    let from = null;
    let next = 0;
    // Run a change and move every work from its old place to the new one.
    // Positions are read just before the next paint, once a caller has also
    // finished scrolling.
    function change(apply, duration) {
      const quiet = bodies.map((body) => body.classList.contains('ag-quiet') || !body.offsetParent);
      from ||= layout ? pictures() : null;
      morph.stop([...boxes, ...bodies, labels, before, after]);
      works.style.transform = '';
      apply();
      if (!from) return;
      cancelAnimationFrame(next);
      next = requestAnimationFrame(() => {
        const start = from;
        from = null;
        if (!article.isConnected) return;
        const end = pictures();
        morph.move(
          items.map((_, i) => ({ element: standIn(i), from: start[i], to: end[i] })),
          duration
        );
        if (layout === 'catalogue') morph.show(boxes[index]);
        bodies.forEach((body, i) => {
          if (body.classList.contains('ag-quiet')) return;
          if (duration === SWITCH || quiet[i]) morph.show(body, 200, duration * 0.45);
        });
        if (duration === SWITCH && labels.isConnected) morph.show(labels, 200, duration * 0.45);
      });
    }

    function mark() {
      works.querySelector('.ag-current')?.classList.remove('ag-current');
      items[index].classList.add('ag-current');
      const shown = layout === 'pair' ? mate : index;
      write(counter, count(shown + 1) + ' / ' + count(items.length));
      // profile-transition.js leads with the image inside .ag-preview.
      boxes.forEach((box, i) => box.classList.toggle('ag-preview', placed() && i === index));
    }
    function select(n) {
      n = wrap(n);
      if (placed()) {
        if (layout === 'pair') {
          if (n === index || n === mate) return;
          change(() => {
            mate = n;
            mark();
            place();
          }, STEP);
          return;
        }
        if (n === index) return;
        const apply = () => {
          index = n;
          mark();
          if (layout !== 'columns') place();
        };
        if (FOCUS.includes(layout)) change(apply, STEP);
        else apply();
        return;
      }
      index = n;
      mark();
      const current = items[index];
      if (layout === 'carousel') {
        if (images[index]) images[index].loading = 'eager';
        if (items.length > 2) {
          [before, after].forEach((button, i) => {
            const image = images[wrap(index + (i ? 1 : -1))];
            button.hidden = !image;
            if (image) button.replaceChildren(image.cloneNode());
          });
          works.prepend(before);
          works.append(after);
          section.classList.add('ag-beside');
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
    function step(by) {
      if (layout === 'pair') {
        if (items.length < 3) return;
        let n = wrap(mate + by);
        if (n === index) n = wrap(n + by);
        select(n);
      } else if (order) select(order[wrap(order.indexOf(index) + by)]);
      else select(index + by);
    }
    function render(id) {
      layout = tools.some((b) => b.dataset.layout === id) ? id : 'original';
      for (const b of toolbar.querySelectorAll('[data-layout]'))
        b.setAttribute('aria-pressed', String(b.dataset.layout === layout));
      showName();
      const steps = items.length > 1 && (layout === 'carousel' || (placed() && layout !== 'columns'));
      if (!steps) controls.remove();
      if (layout !== 'catalogue') preview.remove();
      before.remove();
      after.remove();
      // Another placed formation writes over all of it.
      if (!placed()) unplace();
      width = 0;
      section.classList.remove('ag-beside');
      section.classList.toggle('ag-section', layout !== 'original');
      section.classList.toggle('ag-placed', placed());
      section.classList.toggle('ag-line', placed() && layout !== 'columns');
      section.classList.toggle('ag-still', STILL.includes(layout));
      section.classList.toggle('ag-books', Boolean(books) && layout === 'wall');
      section.classList.toggle('ag-many', layout === 'wall' && items.length > 8);
      if (layout === 'original') {
        delete article.dataset.gallery;
        delete overlay.dataset.ag;
        heading.remove();
        mark();
        if (books) books.content.append(section);
        else original.after(section);
        return;
      }
      article.dataset.gallery = layout;
      overlay.dataset.ag = '';
      // From one gallery to the next the works stay where they are in the
      // article. Moving them would build and lay out each of them again.
      if (!heading.isConnected) divider.before(heading, section);
      heading.classList.toggle('ag-steps', steps);
      if (steps && !controls.isConnected) heading.prepend(controls);
      if (layout === 'catalogue') section.append(preview);
      if (!placed()) return select(index);
      if (layout === 'pair') mate = items.length > 1 ? wrap(index + 1) : index;
      // Every work is in view or about to be, and a late one would move the rest.
      for (const image of images) if (image) image.loading = 'eager';
      mark();
      place();
      if (layout !== 'tone') return;
      const opening = !opened;
      readTones()?.then(() => {
        if (layout !== 'tone' || !article.isConnected) return;
        if (opening) place();
        else change(place, SWITCH);
      });
    }
    function announce() {
      window.dispatchEvent(new CustomEvent('adai:gallery-layout', { detail: { id: layout } }));
    }

    const reach = (button, behavior) =>
      row.scrollTo({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior });
    let chosen;
    for (const button of tools)
      button.onclick = () => {
        // Another gallery may have taken over the switcher; then the layout behind it can be chosen again.
        if (button.getAttribute('aria-pressed') === 'true') return;
        const id = (chosen = button.dataset.layout);
        const go = () => {
          if (chosen !== id || !article.isConnected) return;
          change(() => render(id), SWITCH);
          const url = new URL(location.href);
          url.searchParams.set('layout', layout);
          history.replaceState(history.state, '', url);
          reach(button, 'smooth');
          announce();
        };
        // The works move once, to where they belong, so their lightness comes first.
        const tonal = id === 'tone' && readTones();
        if (tonal) Promise.race([tonal, new Promise((late) => setTimeout(late, 400))]).then(go);
        else go();
      };
    controls.firstElementChild.onclick = () => step(-1);
    controls.lastElementChild.onclick = () => step(1);
    const stepping = () => controls.isConnected;
    // Keep handlers scoped to this article so a replacement releases them.
    const keys = (e) => {
      if (
        !stepping() ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    };
    if (overlay.classList.contains('is-page')) document.addEventListener('keydown', keys);
    else {
      article.addEventListener('keydown', keys);
      overlay.querySelector('.ev-close')?.addEventListener('keydown', keys);
    }

    // ---------- Touch, wheel and pointer ----------
    const swipes = () => layout === 'carousel' || FOCUS.includes(layout);
    works.addEventListener(
      'touchstart',
      (e) => {
        touch = e.touches.length === 1 ? e.touches[0] : null;
      },
      { passive: true }
    );
    // The strip follows the finger. The others wait for the end of a swipe.
    works.addEventListener(
      'touchmove',
      (e) => {
        if (!touch || layout !== 'strip') return;
        const dx = e.touches[0].clientX - touch.clientX;
        const dy = e.touches[0].clientY - touch.clientY;
        if (Math.abs(dx) > Math.abs(dy)) works.style.transform = `translateX(${dx}px)`;
      },
      { passive: true }
    );
    const release = (e) => {
      if (!touch || !swipes()) return;
      const dx = e.changedTouches[0].clientX - touch.clientX;
      const dy = e.changedTouches[0].clientY - touch.clientY;
      touch = null;
      const far = e.type === 'touchend' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25;
      if (layout === 'strip') {
        if (!works.style.transform) return;
        // Settle on the work nearest the middle, or at least the next one.
        const middle = works.parentElement.getBoundingClientRect().left + width / 2;
        const gaps = boxes.map((box) => {
          const rect = box.getBoundingClientRect();
          return Math.abs(rect.left + rect.width / 2 - middle);
        });
        let n = gaps.indexOf(Math.min(...gaps));
        if (n === index) n = Math.max(0, Math.min(items.length - 1, index + (dx < 0 ? 1 : -1)));
        if (far && n !== index) select(n);
        else change(() => {}, STEP);
      } else if (far) step(dx < 0 ? 1 : -1);
    };
    works.addEventListener('touchend', release, { passive: true });
    works.addEventListener('touchcancel', release, { passive: true });
    // Sideways on a trackpad: one step for each push.
    let push = 0,
      rested = 0;
    works.addEventListener(
      'wheel',
      (e) => {
        if (!FOCUS.includes(layout) || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault();
        if (e.timeStamp < rested) return;
        push += e.deltaX;
        if (Math.abs(push) < 40) return;
        step(push > 0 ? 1 : -1);
        push = 0;
        rested = e.timeStamp + 260;
      },
      { passive: false }
    );
    // Where one work leads, the first click brings a work forward and the
    // second opens it. Without hover the still formations need that too.
    works.addEventListener(
      'click',
      (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const i = boxes.indexOf(e.target.closest('.ev-work-img'));
        if (i < 0 || i === index || (layout === 'pair' && i === mate)) return;
        const tap = STILL.includes(layout) && window.matchMedia('(hover: none)').matches;
        if (!FOCUS.includes(layout) && !tap) return;
        e.preventDefault();
        e.stopPropagation();
        select(i);
      },
      { capture: true }
    );

    // ---------- Images and size ----------
    let pending = 0;
    function refresh() {
      if (!placed() || pending) return;
      pending = setTimeout(() => {
        pending = 0;
        if (!placed() || !article.isConnected) return;
        // Late images settle at once, as they do on the wall. Only a work that
        // is already moving is steered to its corrected place.
        if (boxes.some((box) => morph.moving(box))) change(place, STEP);
        else place();
      }, 90);
    }
    // A work can also arrive under a pointer that rests. Only a pointer that
    // moves chooses one.
    let resting = '';
    const spot = (e) => e.clientX + ' ' + e.clientY;
    for (const type of ['pointerdown', 'pointermove'])
      article.addEventListener(type, (e) => (resting = spot(e)), { passive: true });
    items.forEach((item, i) => {
      const show = () => {
        if (layout === 'catalogue' && index !== i) select(i);
      };
      item.addEventListener('pointerenter', (e) => {
        if (spot(e) !== resting) show();
      });
      boxes[i].addEventListener('pointerenter', (e) => {
        if (STILL.includes(layout) && e.pointerType !== 'touch' && spot(e) !== resting) select(i);
      });
      item.addEventListener('focusin', (e) => {
        show();
        // A title that takes focus comes forward with its work. A click on a
        // picture also focuses it, and is handled as a click.
        if (placed() && e.target.closest('.ev-work-body')) select(i);
      });
      const image = images[i];
      if (!image) return;
      const size = () => {
        item.style.setProperty(
          '--ratio',
          Math.max(0.45, Math.min(2.5, image.naturalWidth / image.naturalHeight))
        );
        const known = ratios.get(image.src);
        const actual = image.naturalWidth / image.naturalHeight;
        ratios.set(image.src, actual);
        if (!known || Math.abs(known / actual - 1) > 0.01) refresh();
      };
      if (image.naturalWidth) size();
      else image.addEventListener('load', size, { once: true });
      image.addEventListener('error', () => boxes[i].classList.add('ag-broken'), { once: true });
    });
    const highlighted = ['chiara-canali', 'vera-molnar'].includes(article.dataset.nodeSlug);
    render(new URLSearchParams(location.search).get('layout') || (highlighted ? 'wall' : 'original'));
    opened = true;
    reach(tools.find((b) => b.dataset.layout === layout), 'instant');
    announce();
    let seen = innerHeight;
    new ResizeObserver(() => {
      if (!article.isConnected || !placed()) return;
      // A phone's address bar changes the height while scrolling. Ignore that.
      if (section.clientWidth === width && Math.abs(innerHeight - seen) < 130) return;
      seen = innerHeight;
      measure();
      place();
    }).observe(section);
  }
  // A gallery from another script names itself, so the name beside ours goes.
  window.addEventListener('adai:gallery-layout', ({ detail }) => {
    const name = document.querySelector('#entity-view .ag-name');
    if (name) name.hidden = !NATIVE.includes(detail.id) && !geometry.has(detail.id);
  });
  window.ADAI_ARTIST_GALLERY = { mount };
})();
