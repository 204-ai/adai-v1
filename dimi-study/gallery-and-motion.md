# A(DAI) gallery and motion studies

The original walk, the exhibition room and the original profile each give visitors a different starting point. The walk puts them in a space, the room introduces a curated sequence and the profile starts with a person. Keep all three in the comparison.

## Quick comparison

Open `/field?debug=1&seed=1058&layout=wall&transition=bokeh` or press **D** in the Field. Tap **Study controls** to collapse or expand the panel. Choose a layout and effect before entering a profile or switch while it is open. The URL keeps the layout, effect and selected directions.

Choose an effect under **Set all transitions** to replace all four choices, including any set to Off. Under **By direction**, each dropdown changes just one part of the journey. The top button stays highlighted only when all four match. The small selector beside the graph’s profile button controls **Graph → Profile**.

Try `/field?debug=1&seed=1058&layout=catalogue&steps=graph:bokeh,profile:shelf,back:aperture,home:point`. The Field focuses into a graph, Shelf opens the catalogue, Aperture closes it and Point returns to the Field. Use `transition=shelf&steps=all` for one effect throughout or `steps=none` for the baseline.

| In | Return |
|---|---|
| 1 · Field → Graph (`graph`) | Graph → Field (`home`) |
| 2 · Graph → Profile (`profile`) | Profile → Graph (`back`) |

Existing links still work. For example, `steps=graph,back` uses the global effect on the first click and when leaving the profile. Without `steps`, only `profile,back` are on. **Off** keeps the normal camera zoom between Field and graph and opens or closes the profile directly. In the study, browser Back and Escape can each take you back one stage at a time.

On the first click, Shelf lifts named neighbours into position, Bokeh uses their positions and relationship colours, and Dither builds a print of the graph. Point grows the graph from the selected dot, Aperture reveals it through a circle and Margin slides it into view. The graph return plays the effect in reverse.

**Replay entrance** uses the visible work without reloading the article or moving the camera. Press Escape after the replay to test the return. For a profile with no image in view, Shelf slides the article upward and Point follows the heading. On an individual artwork the gallery setting applies to the next artist.

## Current Field prototype

Choose Chiara Canali for publications or Vera Molnár for artworks. The default first click zooms into the local neighbourhood in 1.25 seconds. Click the central point to open the profile. Close it to return to the neighbourhood. A further Escape after the return zooms out.

| Artist layout | What the visitor sees | URL option |
|---|---|---|
| Original | The existing article, with a lead image when available and works listed vertically. Chiara opens with text. | `layout=original` |
| Full wall | A grid for comparing the shapes and colours of multiple works or covers at once. | `layout=wall` |
| Carousel | One large work with two dim neighbours. Swipe or use the arrow keys to advance. | `layout=carousel` |
| Catalogue | A list of thumbnails, titles and dates beside the selected preview. | `layout=catalogue` |

The [layout switcher](../public/field/js-interface/artist-gallery.js) uses the existing record links. The highlighted profiles default to Full wall. The other eligible profiles default to Original.

| Field effect | Into the profile | Back to the graph | What moves |
|---|---:|---:|---|
| Bokeh | 2.35 s | 1.65 s | The Field softens into discs of colour arranged around visible images and type, then sharpens into the page. |
| Dither | 3.10 s | 2.17 s | The dots assemble into a print, resolve into the image and settle into its position on the page. |
| Shelf | 1.45 s | 1.02 s | A row of visible works rises from below the Field. Each work moves into its own place on the page. |
| Point | 0.85 s | 0.60 s | A dot expands into the featured work or travels to the title. |
| Margin | 0.53 s | 0.37 s | The profile slides in. Tap the exposed Field on the left or above on mobile to return. |
| Aperture | 0.76 s | 0.53 s | A circle opens at the chosen point and reveals the profile. |

Try `/field?debug=1&seed=1058&transition=shelf&layout=wall` or `/field?seed=1058&transition=dither&layout=carousel`. Switch layouts or advance a slide before leaving. The [return animation](../public/field/js-interface/profile-transition.js) starts with the visible page. Closing mid-animation reverses from that frame when both directions use the same effect. Otherwise the chosen return takes over. If either profile direction uses Margin, the exposed strip stays visible while reading. Close, Escape, the Field links and browser Back within the Field can all trigger the return. Browser history determines whether Back restores a neighbourhood or the full Field.

Reduced motion skips the selected effects at both stages. Dither also exits immediately without a usable image in view. Standalone article links open outside the Field and have no underlying camera to restore.

## Earlier interactive studies

| Study | Views |
|---|---|
| Original digital gallery | **Field** explores the graph. **Gallery** walks between works suspended on cables. **Vortex** follows a spiral into a well. **City** places artists in buildings and groups them by exhibition platform. |
| Open work | A detail panel keeps the work beside its context. Full screen allows zoom and pan. |
| Collection experiments | **Pair** holds one work beside a changing companion. **Studio** follows one maker over time. **Time** compares dates across five sources. **Trail** follows a branching sequence of up to five works. These experiments use placeholder prints. |
| Chiara profile directions | **Constellation** maps relationships. **Exhibition** follows a show and its checklist. **Atlas** indexes records, credits and evidence. |
| Synthetic Horizons room | A central work hangs between two neighbours. Move sideways, open a work at its own proportions, then follow the maker. Back restores the selected work and its position in the show. |

## Other movement studies

| Treatment | Behaviour |
|---|---|
| Hover and highlights | A local colour change and ring mark the point. In the hover study, pausing for 135 ms brings out the preview over 320 ms. The highlights study offers six makers from Synthetic Horizons. The current Field features Canali and Molnár. |
| Exhibition browsing · 390 ms | Move sideways between neighbours. Bring a work forward to inspect it. |
| Early Dither · 3.25 s in, 1.85 s out | A standalone particle study preceded the two-click Field integration. |
| Spatial gallery motion | Gallery uses a camera approach, distance dither, soft coloured dots and a fade through black on long jumps. Vortex lifts works and dives through a wormhole. City flies between façades and pulls back to an aerial view. |

The spatial gallery belongs to the separate digital-gallery application. The earlier studies are comparison prototypes. This Field branch includes four artist layouts and six profile effects.
