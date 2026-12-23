// Every gallery formation, in toolbar order. The study's picker reads the
// same list: { id, label, family, thumb, note }. `id` is the layout= value
// and the data-layout of the native toolbar button.
(() => {
  // Schematic of the arrangement: [x, y, width, height, opacity] on 48 × 32.
  function thumb(...blocks) {
    const rects = blocks.map(
      ([x, y, w, h, o = 1]) =>
        `<rect x="${x}" y="${y}" width="${w}" height="${h}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`
    );
    return `<svg viewBox="0 0 48 32" fill="currentColor" aria-hidden="true">${rects.join('')}</svg>`;
  }
  const dim = 0.45;
  const lines = (x, w) => [6, 13, 20, 27].map((y) => [x, y - 1, w, 1.5, dim]);

  (window.ADAI_GALLERY_FORMATIONS ||= []).push(
    {
      id: 'original', label: 'Original', family: 'page',
      note: 'The article as it is, with the works listed one below the other.',
      thumb: thumb([6, 3, 36, 12], [6, 19, 9, 9], [19, 20, 23, 1.5, dim], [19, 24, 16, 1.5, dim]),
    },
    {
      id: 'wall', label: 'Full wall', family: 'grid',
      note: 'Rows that reach both edges, each work at its own shape.',
      thumb: thumb([3, 3, 16, 12], [21, 3, 9, 12], [32, 3, 13, 12], [3, 17, 9, 12], [14, 17, 19, 12], [35, 17, 10, 12]),
    },
    {
      id: 'columns', label: 'Columns', family: 'grid',
      note: 'Equal columns and free heights. Portraits keep their full size.',
      thumb: thumb([3, 3, 9, 13], [3, 18, 9, 11], [14, 3, 9, 7], [14, 12, 9, 17], [25, 3, 9, 16], [25, 21, 9, 8], [36, 3, 9, 9], [36, 14, 9, 15]),
    },
    {
      id: 'contact', label: 'Contact sheet', family: 'grid',
      note: 'The whole body of work on one screen, without scrolling.',
      thumb: thumb(...[3, 13, 23].flatMap((y) => [3, 11, 19, 27, 35].map((x, i) => [x, y + ((i + y) % 3 ? 0 : 2), 6, (i + y) % 3 ? 7 : 5]))),
    },
    {
      id: 'lead', label: 'Lead', family: 'focus',
      note: 'One work large, all the others flush beside it. Pick one to bring it forward.',
      thumb: thumb([3, 3, 24, 26], [29, 3, 7, 8, dim], [38, 3, 7, 8, dim], [29, 13, 10, 7, dim], [41, 13, 4, 7, dim], [29, 22, 5, 7, dim], [36, 22, 9, 7, dim]),
    },
    {
      id: 'salon', label: 'Salon hang', family: 'focus',
      note: 'Works of different sizes hung outward from the one in the middle.',
      thumb: thumb([17, 9, 14, 14], [9, 11, 6, 8, dim], [33, 9, 8, 6, dim], [33, 17, 6, 8, dim], [18, 3, 6, 4, dim], [26, 2, 5, 5, dim], [16, 25, 9, 5, dim], [27, 25, 5, 4, dim], [3, 13, 4, 5, dim], [43, 11, 3, 4, dim]),
    },
    {
      id: 'orbit', label: 'Orbit', family: 'focus',
      note: 'The selected work in the middle and the rest around it, as in the graph. The ring turns with each step.',
      thumb: thumb([17, 10, 14, 12], [22, 2, 4, 4, dim], [33, 4, 4, 4, dim], [41, 10, 4, 4, dim], [41, 18, 4, 4, dim], [33, 25, 4, 4, dim], [22, 26, 4, 4, dim], [11, 25, 4, 4, dim], [3, 18, 4, 4, dim], [3, 10, 4, 4, dim], [11, 4, 4, 4, dim]),
    },
    {
      id: 'pair', label: 'Pair', family: 'focus',
      note: 'The selected work held beside a companion you change from the row below.',
      thumb: thumb([5, 3, 18, 18], [25, 3, 18, 18], [7, 25, 4, 4, dim], [13, 25, 4, 4, dim], [19, 25, 4, 4, dim], [25, 25, 4, 4, dim], [31, 25, 4, 4, dim], [37, 25, 4, 4, dim]),
    },
    {
      id: 'carousel', label: 'Carousel', family: 'sequence',
      note: 'One large work between two dim neighbours.',
      thumb: thumb([13, 4, 22, 24], [3, 9, 6, 14, dim], [39, 9, 6, 14, dim]),
    },
    {
      id: 'strip', label: 'Strip', family: 'sequence',
      note: 'One line at eye level. The work in the middle grows as you move along.',
      thumb: thumb([0, 12, 3, 8, dim], [5, 12, 7, 8, dim], [15, 5, 18, 22], [36, 12, 5, 8, dim], [43, 12, 5, 8, dim]),
    },
    {
      id: 'depth', label: 'Depth', family: 'sequence',
      note: 'Works stand one behind the other. Each step brings the next one to the front.',
      thumb: thumb([17, 3, 14, 2, 0.3], [15, 6, 18, 2, dim], [13, 9, 22, 2, 0.65], [11, 12, 26, 17]),
    },
    {
      id: 'catalogue', label: 'Catalogue', family: 'index',
      note: 'A list of titles and dates beside the selected work.',
      thumb: thumb(...lines(3, 14), [21, 4, 24, 24]),
    },
    {
      id: 'years', label: 'Years', family: 'index',
      note: 'A chart built from the works: one column for each year.',
      thumb: thumb([4, 22, 6, 6], [13, 22, 6, 6], [13, 14, 6, 6], [22, 22, 6, 6], [22, 14, 6, 6], [22, 6, 6, 6], [31, 22, 6, 6], [40, 22, 6, 6], [40, 14, 6, 6], [3, 30, 43, 1, dim]),
    },
    {
      id: 'tone', label: 'Tone', family: 'index',
      note: 'Ordered by lightness, the darkest work on the left and the lightest on the right.',
      thumb: thumb([3, 13, 6, 6, 0.25], [11, 8, 6, 6, 0.35], [11, 17, 6, 6, 0.4], [19, 13, 6, 6, 0.55], [27, 5, 6, 6, 0.7], [27, 13, 6, 6, 0.75], [27, 21, 6, 6, 0.8], [35, 9, 5, 6, 0.9], [35, 17, 5, 6, 0.95], [42, 13, 5, 6]),
    }
  );
})();
