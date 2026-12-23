import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (file: string) => readFileSync(new URL("../public/field/" + file, import.meta.url), "utf8");
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

function load(search = "", fetch: () => Promise<unknown> = async () => ({ ok: false, status: 404 })) {
  const document = Object.assign(new EventTarget(), { getElementById: () => null });
  const window: any = new EventTarget();
  const context = vm.createContext({
    window, document, fetch, Event, URLSearchParams, URL,
    location: { search, href: "http://localhost/field" + search, origin: "http://localhost" },
  });
  for (const file of ["spatial-galleries.js", "study-picker.js"]) vm.runInContext(read("js-interface/" + file), context);
  return window;
}

const entry = (id: string, family = "grid", more = {}) => ({ id, label: id.toUpperCase(), family, note: id + " note", thumb: "", ...more });

it("merges registered layouts over the built-in ones by id and keeps the spatial family last", () => {
  const { merge, families } = load().ADAI_STUDY_PICKER;
  const all = merge([entry("a"), entry("b", "index")], [entry("walk", "spatial"), { id: "a", label: "Newer" }, entry("c"), null, {}]);
  assert.deepEqual(plain(all.map((e: any) => e.id)), ["a", "b", "c", "walk"]);
  assert.deepEqual([all[0].label, all[0].family], ["Newer", "grid"]);
  assert.deepEqual(plain(families(all).map(([name, list]: any) => [name, list.length])), [["grid", 2], ["index", 1], ["spatial", 1]]);
});

it("states the destination, including one that cannot be reached", () => {
  const { describe } = load().ADAI_STUDY_PICKER;
  const entries = [entry("original"), entry("wall"), entry("walk", "spatial", { disabled: "not built" })];
  const say = (o: object) => plain(describe({ entries, live: false, wanted: null, notice: "", ...o }));
  assert.equal(say({}).title, "Going to: the artist’s default");
  assert.deepEqual(say({ wanted: "wall" }), { title: "Going to: WALL", detail: "wall note", alert: false });
  assert.deepEqual(say({ wanted: "walk" }), { title: "Going to: Original", detail: "not built", alert: true });
  assert.equal(say({ wanted: "nope" }).title, "Going to: Original");
  assert.deepEqual(say({ live: true, layout: "wall", wanted: "wall", notice: "stale" }), { title: "Showing: WALL", detail: "wall note", alert: false });
  const open = entries.map((e) => ({ ...e, disabled: "" }));
  assert.deepEqual(say({ entries: open, live: true, layout: "original", wanted: "walk", notice: "no works" }), { title: "Showing: ORIGINAL", detail: "no works", alert: true });
});

it("opens the Coil gallery on the artist, and on the selected work only if it is theirs", () => {
  const { placeFor, frameUrl } = load().ADAI_SPATIAL_GALLERIES;
  const manifest = {
    artists: [{ id: "practitioner:vera molnar", type: "practitioner", slug: "vera-molnar" }],
    works: [{ slug: "carres", artist: "practitioner:vera molnar" }, { slug: "other", artist: "practitioner:x" }],
  };
  const vera = { type: "practitioner", slug: "vera-molnar" };
  assert.deepEqual(plain(placeFor(manifest, vera, "carres")), { artist: "vera-molnar", work: "carres" });
  assert.deepEqual(plain(placeFor(manifest, vera, "other")), { artist: "vera-molnar" });
  assert.equal(placeFor(manifest, { type: "practitioner", slug: "nobody" }), null);
  assert.equal(frameUrl("gallery", { artist: "vera-molnar", work: "carres" }, "1058"), "/digital-gallery/?mode=gallery&artist=vera-molnar&paused=1&work=carres&seed=1058");
  assert.equal(frameUrl("city", { artist: "a" }, "1&mode=field"), "/digital-gallery/?mode=city&artist=a&paused=1");
});

it("keeps the spatial entries disabled with a reason until the gallery app answers", async () => {
  const spatial = (w: any) => w.ADAI_GALLERY_FORMATIONS.filter((e: any) => e.family === "spatial");
  let calls = 0;
  const visitor = load("", async () => { calls++; return { ok: false, status: 404 }; });
  assert.equal(calls, 0, "an ordinary visit asks for nothing");
  assert.deepEqual(plain(spatial(visitor).map((e: any) => e.id)), ["coil-walk", "coil-vortex", "coil-city"]);
  assert.equal(await visitor.ADAI_SPATIAL_GALLERIES.probe(), null);
  assert.ok(spatial(visitor).every((e: any) => e.disabled === "Coil gallery: not built on this server"));
  const study = load("?debug=1", async () => ({ ok: true, json: async () => ({ artists: [], works: [] }) }));
  await study.ADAI_SPATIAL_GALLERIES.probe();
  assert.ok(spatial(study).every((e: any) => e.disabled === ""));
});

it("gives every built-in tile a drawing that follows the shared contract", () => {
  for (const file of ["spatial-galleries.js", "study-picker.js"]) {
    const src = read("js-interface/" + file);
    assert.match(src, /viewBox="0 0 48 32"/);
    assert.doesNotMatch(src, /#[0-9a-f]{3,6}\b|<text/i);
  }
});

// ---- the panel audit: every registered gallery and graph style is reachable, every tile is real ----

/** Just enough of an element for study-picker.js to draw its tiles into. */
function fakeElement(): any {
  const found = new Map<string, any>();
  const el: any = Object.assign(new EventTarget(), {
    dataset: {} as Record<string, string>, children: [] as any[], innerHTML: "", textContent: "", hidden: false,
    classList: { toggle() {}, contains: () => false },
    setAttribute() {}, contains: () => false,
    append(...nodes: any[]) { el.children.push(...nodes); },
    replaceChildren(...nodes: any[]) { el.children = nodes; },
    querySelector(selector: string) {
      if (selector.includes("aria-pressed")) return null;
      if (!found.has(selector)) found.set(selector, fakeElement());
      return found.get(selector);
    },
    querySelectorAll: () => el.children.flatMap((group: any) => group.children).filter((c: any) => c.type === "button"),
  });
  return el;
}

/** The files the page loads, in its order, that add to or draw the two registries. */
function drawnPanel() {
  const files = [...read("index.html").matchAll(/src="\/field-static\/(js-interface\/[^"?]+)/g)].map((m) => m[1]!);
  const register = files.filter((f) => /ADAI_(GALLERY_FORMATIONS|GRAPH_STYLES) \|\|=/.test(read(f)));
  const panel = fakeElement();
  const document = Object.assign(new EventTarget(), {
    getElementById: (id: string) => (id === "adai-study" ? panel : null), createElement: fakeElement, activeElement: null, body: fakeElement(),
    querySelector: () => null, querySelectorAll: () => [],
  });
  const window: any = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false, addEventListener() {} }) });
  const location = { search: "", href: "http://localhost/field", origin: "http://localhost" };
  Object.assign(window, { location, history: { state: null, replaceState() {} } });
  const context = vm.createContext({
    window, document, location, matchMedia: window.matchMedia, fetch: async () => ({ ok: false, status: 404 }), Event, CustomEvent, URLSearchParams, URL,
  });
  for (const file of ["js-interface/graph-styles/layouts.js", ...register, "js-interface/study-picker.js"]) vm.runInContext(read(file), context);
  window.ADAI_STUDY_PICKER.update("original", false);
  const tiles = (name: string) => panel.querySelector(`[data-picker="${name}"]`).querySelector(".study-strip").querySelectorAll("button");
  return { files, window, galleries: tiles("gallery"), styles: tiles("graph") };
}

it("the page loads every file that registers a gallery or a graph style", () => {
  const { files } = drawnPanel();
  const root = new URL("../public/field/js-interface/", import.meta.url);
  const registering = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".js") && /ADAI_(GALLERY_FORMATIONS|GRAPH_STYLES) \|\|=/.test(read("js-interface/" + f)));
  assert.ok(registering.length >= 3);
  for (const f of registering) assert.ok(files.includes("js-interface/" + f), f + " is not loaded by index.html");
});

for (const [name, key, attribute] of [["gallery", "ADAI_GALLERY_FORMATIONS", "galleryOption"], ["graph style", "ADAI_GRAPH_STYLES", "graphStyle"]] as const) {
  it(`the panel has one tile with a drawing for every registered ${name}, and no other tile`, () => {
    const { window, galleries, styles } = drawnPanel();
    const entries: any[] = window[key], tiles: any[] = name === "gallery" ? galleries : styles;
    const ids = plain(entries.map((e) => e.id));
    assert.ok(ids.length >= (name === "gallery" ? 17 : 7), `${ids.length} registered`);
    assert.equal(new Set(ids).size, ids.length, "ids are unique");
    assert.deepEqual(plain(tiles.map((t) => t.dataset[attribute])).sort(), [...ids].sort());
    for (const tile of tiles) {
      const id = tile.dataset[attribute];
      assert.match(tile.innerHTML, /^<svg[^>]*viewBox="0 0 48 32"[^>]*>.*<(path|rect|circle|g)\b.*<\/svg>$/s, id + " has no thumbnail");
      assert.ok(tile.children.some((c: any) => c.textContent), id + " has no name");
      assert.ok(tile.title, id + " has no note");
    }
  });
}

it("the panel offers every transition effect at once and in each direction", () => {
  const html = read("index.html"), motion = read("js-interface/profile-transition.js");
  const effects = [...motion.match(/duration = \{([^}]+)\}/)![1]!.matchAll(/(\w+):/g)].map((m) => m[1]);
  assert.deepEqual([...html.matchAll(/data-effect="(\w+)"/g)].map((m) => m[1]).sort(), [...effects].sort());
  assert.deepEqual([...html.matchAll(/data-step="(\w+)"/g)].map((m) => m[1]).sort(), ["back", "graph", "home", "profile"]);
});

it("reads frame times: rate, 95th percentile and the display behind them", () => {
  const window: any = {};
  vm.runInNewContext(read("js-interface/study-panel.js"), { window, document: { getElementById: () => null } });
  const { summary, refreshRate } = window.ADAI_STUDY_PANEL;
  const steady = summary(Array(120).fill(1000 / 120));
  assert.equal(Math.round(steady.fps), 120);
  assert.equal(refreshRate(steady.quick), 120);
  // A 120 Hz display running at half speed for most frames is still a 120 Hz display.
  const slow = summary([...Array(30).fill(8.33), ...Array(60).fill(16.7), ...Array(10).fill(50)]);
  assert.equal(refreshRate(slow.quick), 120);
  assert.equal(slow.p95, 50);
  assert.ok(slow.fps < 60);
  assert.equal(refreshRate(16.68), 60);
  assert.equal(refreshRate(11.8), 85);
  assert.equal(summary([16]), null);
});
