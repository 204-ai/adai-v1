import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../public/field/js-interface/profile-transition.js", import.meta.url), "utf8");

function field({ reduced = false, missing = false, blocked = false, mode = "dither", steps = "" } = {}) {
  let frame: ((ms: number) => void) | undefined;
  let attached = false;
  const cells: number[][] = [], images: number[][] = [];
  const bodyClasses = new Set<string>();
  const ctx = {
    canvas: { style: {} },
    createRadialGradient: () => ({ addColorStop() {} }),
    scale() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {},
    save() {}, restore() {}, resetTransform() {}, setTransform() {}, getTransform: () => ({}),
    fillRect(...rect: number[]) { cells.push(rect); },
    // A canvas put down whole, with no size of its own, is the print and not an artwork.
    drawImage(_: unknown, ...rect: number[]) { if (rect.length > 2) images.push(rect); },
    getImageData(_: number, __: number, w: number, h: number) {
      if (blocked) throw new Error("tainted canvas");
      return { data: new Uint8ClampedArray(w * h * 4).fill(160) };
    },
  };
  const document = Object.assign(new EventTarget(), {
    querySelector: () => null,
    createElement: () => ({
      style: {}, setAttribute() {}, getContext: () => ctx,
      remove() { attached = false; },
    }),
    body: {
      appendChild() { attached = true; },
      classList: { toggle(key: string, on: boolean) { on ? bodyClasses.add(key) : bodyClasses.delete(key); } },
    },
  });
  const image = {
    currentSrc: "image.jpg", complete: true, closest: () => null,
    naturalWidth: 100, naturalHeight: 100, decode: async () => {},
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 400, height: 200 }),
  };
  const overlay = Object.assign(new EventTarget(), {
    setAttribute() {}, removeAttribute() {},
    style: { opacity: "", filter: "", transform: "", clipPath: "",
      removeProperty(key: "opacity" | "filter" | "transform" | "clip-path") {
        this[key === "clip-path" ? "clipPath" : key] = "";
      },
    },
    querySelector: () => missing ? null : image,
    querySelectorAll: (selector: string) => !missing && selector.includes("img") ? [image] : [],
  });
  const window = Object.assign(new EventTarget(), {
    location: { search: "?transition=" + mode + (steps ? "&steps=" + steps : "") },
    matchMedia: () => Object.assign(new EventTarget(), { matches: reduced }),
    ADAI_FIELD_STUDY: { getTransform: () => ({ left: 10, top: 20, x: 5, y: 6, scale: 2, screenScale: 1 }) },
    __adaiDotRegistry: Array.from({ length: 64 }, (_, x) => ({ x, y: 10, radius: 1 })),
  });
  const api = vm.runInNewContext(src + "\nwindow.ADAI_PROFILE_TRANSITION", {
    window, document, URLSearchParams, AbortController, setTimeout, clearTimeout,
    innerWidth: 600, innerHeight: 400, devicePixelRatio: 1, performance: { now: () => 0 },
    requestAnimationFrame(fn: typeof frame) { frame = fn; },
    cancelAnimationFrame() { frame = undefined; },
  });
  const entrance = api.begin(overlay, { x: 15, y: 46 });
  return {
    api, entrance, overlay, window, image, bodyClasses, attached: () => attached,
    paint(ms: number) {
      cells.length = images.length = 0;
      frame?.(ms);
      return { cells, images };
    },
  };
}

it("leaves the native article visible for reduced motion or unavailable artwork", async () => {
  for (const opts of [{ reduced: true }, { missing: true }, { blocked: true }]) {
    const f = field(opts);
    if (opts.reduced) assert.equal(f.entrance, null);
    await f.entrance?.reveal();
    assert.equal(f.attached(), false);
    assert.equal(f.overlay.style.opacity, "");
  }
});

it("starts at projected Field coordinates, forms a print and docks to the contained hero", async () => {
  const f = field();
  await f.entrance.reveal();
  assert.ok(f.attached());
  const dots = f.paint(0).cells.slice(1); // exclude the backdrop
  assert.equal(dots.length, 64);
  assert.ok(dots.some(([x, y, w, h]) => x + w / 2 === 15 && y + h / 2 === 46));
  const print = f.paint(1600);
  assert.ok(print.cells.length > 1);
  assert.equal(print.images.length, 0);
  // Every dot has landed: from here the finished print is reused, not drawn dot by dot.
  assert.equal(f.paint(1700).cells.length, 1, "only the backdrop");
  assert.deepEqual(f.paint(3080).images, [[200, 100, 200, 200]]);
  f.paint(3200);
  assert.equal(f.attached(), false);
  assert.equal(f.overlay.style.opacity, "");
});

it("does not revive a cancelled animation after decoding or resizing", async () => {
  for (const decoding of [true, false]) {
    const f = field();
    const ready = f.entrance.reveal();
    if (decoding) f.entrance.finish();
    await ready;
    if (!decoding) f.window.dispatchEvent(new Event("resize"));
    assert.equal(f.paint(1000).cells.length, 0);
    assert.equal(f.attached(), false);
    assert.equal(f.overlay.style.opacity, "");
  }
});

it("defocuses and restores the whole page even without a lead image", async () => {
  for (const skip of [true, false]) {
    const f = field({ mode: "bokeh", missing: true });
    await f.entrance.reveal();
    assert.ok(f.attached());
    assert.ok(f.paint(950).images.length > 1);
    assert.match(f.overlay.style.filter, /^blur\([1-9]/);
    if (skip) f.window.dispatchEvent(new Event("wheel"));
    else f.paint(2500);
    assert.equal(f.attached(), false);
    assert.equal(f.overlay.style.opacity + f.overlay.style.filter + f.overlay.style.transform, "");
  }
  assert.equal(field({ reduced: true, mode: "bokeh" }).entrance, null);
});

it("places bokeh on decoded, visible artwork, following a late wall reflow", async () => {
  const f = field({ mode: "bokeh" });
  f.image.complete = false;
  await f.entrance.reveal();
  f.paint(200);
  f.image.complete = true;
  f.paint(650);
  await Promise.resolve();
  f.paint(850);
  // A square centred in a 400 × 200 frame leaves 100px of letterbox on each side.
  const first = f.paint(1320).images;
  assert.ok(first.length > 10);
  for (const [x, y, w, h] of first) {
    assert.ok(x + w / 2 >= 200 && x + w / 2 <= 400);
    assert.ok(y + h / 2 >= 100 && y + h / 2 <= 300);
  }
  // The wall shifts and the bottom half falls below the viewport.
  f.image.getBoundingClientRect = () => ({ left: 10, top: 350, width: 100, height: 100 });
  const shifted = f.paint(1550).images;
  assert.ok(shifted.some((rect) => rect.length === 8 && rect[3] === 50));
  const settled = f.paint(1600).images;
  assert.ok(settled.length > 1);
  for (const [x, y, w, h] of settled) {
    assert.ok(x + w / 2 >= 10 && x + w / 2 <= 110);
    assert.ok(y + h / 2 >= 350 && y + h / 2 <= 400);
  }
  f.image.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 });
  assert.equal(f.paint(1780).images.length, 0);
  f.entrance.finish();
});

it("returns from the current image position and clears the profile once", async () => {
  for (const mode of ["bokeh", "dither"]) {
    const f = field({ mode });
    await f.entrance.reveal();
    f.paint(3200);
    f.image.getBoundingClientRect = () => ({ left: 10, top: 50, width: 100, height: 100 });
    let closed = 0;
    const exit = f.api.leave(f.overlay, f.entrance, () => closed++);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.ok(f.attached());
    const start = f.paint(20);
    if (mode === "dither") assert.deepEqual(start.images, [[10, 50, 100, 100]]);
    const middle = f.paint(870);
    assert.ok(mode === "bokeh" ? middle.images.length > 1 : middle.cells.length > 1);
    assert.equal(closed, 0);
    f.paint(mode === "bokeh" ? 1650 : 2180);
    assert.equal(f.attached(), false);
    assert.equal(f.overlay.style.opacity + f.overlay.style.filter, "");
    exit.finish();
    assert.equal(closed, 1);
  }
});

it("reverses an interrupted entrance from the same frame and supports skipping the return", async () => {
  for (const mode of ["dither", "bokeh"]) {
    const f = field({ mode });
    await f.entrance.reveal();
    f.paint(800);
    let closed = false;
    assert.equal(f.api.leave(f.overlay, f.entrance, () => { closed = true; }), f.entrance);
    f.paint(1350);
    assert.ok(f.attached());
    if (mode === "dither") f.paint(1370);
    else f.window.dispatchEvent(new Event("wheel"));
    assert.ok(closed);
    assert.equal(f.attached(), false);
  }
});

it("closes immediately with reduced motion or no visible dither target", async () => {
  for (const reduced of [true, false]) {
    const f = field({ reduced });
    await f.entrance?.reveal();
    f.paint(3200);
    f.image.getBoundingClientRect = () => ({ left: 0, top: -300, width: 100, height: 100 });
    let closed = false;
    f.api.leave(f.overlay, f.entrance, () => { closed = true; });
    assert.ok(closed);
    assert.equal(f.attached(), false);
  }
});

it("replays the visible work and honours an updated transition when leaving", async () => {
  const f = field({ mode: "bokeh" });
  await f.entrance.reveal();
  f.paint(2500);
  f.window.location.search = "?debug=1&layout=carousel&transition=dither";
  f.image.getBoundingClientRect = () => ({ left: 20, top: 40, width: 140, height: 140 });
  const replay = f.api.replay(f.overlay);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(replay.effect, "dither");
  assert.deepEqual(f.paint(3080).images, [[20, 40, 140, 140]]);
  f.paint(3200);
  f.window.location.search = "?debug=1&transition=bokeh";
  const exit = f.api.leave(f.overlay, replay, () => {});
  assert.equal(exit.effect, "bokeh");
  assert.ok(f.paint(850).images.length > 1);
  exit.finish();
});

it("skips replay with reduced motion or no visible dither image", () => {
  for (const opts of [{ reduced: true }, { missing: true }]) {
    const f = field(opts);
    f.entrance?.finish();
    assert.equal(f.api.replay(f.overlay), null);
    assert.equal(f.attached(), false);
    assert.equal(f.overlay.style.opacity, "");
  }
});

it("replays and reverses the four additional effects from the current profile", async () => {
  for (const [mode, length] of Object.entries({ shelf: 1450, point: 850, aperture: 760, margin: 530 })) {
    const f = field({ mode });
    await f.entrance.reveal();
    const half = f.paint(length / 2);
    if (mode === "aperture") assert.match(f.overlay.style.clipPath, /^circle\(.+ at 15px 46px\)$/);
    else if (mode === "margin") assert.equal(f.overlay.style.transform, "translateY(50%)");
    else assert.equal(half.images.length, 1);
    let count = 0;
    assert.equal(f.api.leave(f.overlay, f.entrance, () => count++), f.entrance);
    f.paint(length * 0.86);
    assert.equal(count, 1);
    assert.equal(f.overlay.style.clipPath + f.overlay.style.transform + f.overlay.style.opacity, "");
    assert.equal(f.attached(), false);
    const replay = f.api.replay(f.overlay);
    await new Promise<void>((resolve) => setImmediate(resolve));
    f.paint(length + 1);
    const exit = f.api.leave(f.overlay, replay, () => count++);
    assert.equal(exit.effect, mode);
    f.paint(length * 0.71);
    assert.equal(count, 2);
    assert.equal(f.attached(), false);
    assert.equal(field({ mode, reduced: true }).entrance, null);
  }
});

it("keeps a shelf of distinct works and docks each to its visible image", async () => {
  const f = field({ mode: "shelf" });
  const second = { ...f.image, currentSrc: "other.jpg",
    getBoundingClientRect: () => ({ left: 420, top: 100, width: 120, height: 120 }) };
  const belowFold = { ...f.image, currentSrc: "clipped.jpg",
    getBoundingClientRect: () => ({ left: 200, top: 388, width: 120, height: 120 }) };
  f.overlay.querySelectorAll = () => [f.image, { ...f.image }, second, belowFold];
  await f.entrance.reveal();
  const shelf = f.paint(700).images;
  assert.equal(shelf.length, 2);
  assert.equal(shelf[0][5] + shelf[0][7], shelf[1][5] + shelf[1][7]);
  assert.deepEqual(f.paint(1400).images.map(rect => rect.slice(-4)), [[200, 100, 200, 200], [420, 100, 120, 120]]);
  f.entrance.finish();
});

it("uses the page for a text-only shelf and falls back safely on unknown modes", async () => {
  const f = field({ mode: "shelf", missing: true });
  await f.entrance.reveal();
  f.paint(600);
  assert.match(f.overlay.style.transform, /^translateY/);
  f.window.dispatchEvent(new Event("resize"));
  assert.equal(f.overlay.style.transform, "");
  f.window.location.search = "?transition=constructor";
  assert.equal(f.api.currentMode(), "dither");
});

it("gates the four study directions independently, including a return without an entrance", async () => {
  const keys = ["graph", "profile", "back", "home"];
  for (let mask = 0; mask < 16; mask++) {
    const selected = keys.filter((_, i) => mask & (1 << i));
    const steps = mask === 15 ? "all" : selected.join(",") || "none";
    const f = field({ mode: "aperture", steps });
    assert.deepEqual(keys.filter(f.api.enabled), selected);
    assert.equal(Boolean(f.entrance), selected.includes("profile"));
    await f.entrance?.reveal();
    f.paint(900);
    let closed = 0;
    f.api.leave(f.overlay, f.entrance, () => closed++);
    assert.equal(closed, selected.includes("back") ? 0 : 1);
    f.paint(1000);
    assert.equal(closed, 1);
    assert.equal(f.overlay.style.clipPath, "");
  }
});

it("keeps the original profile-only default and skips reversal when Back is off", async () => {
  const legacy = field();
  assert.deepEqual(["graph", "profile", "back", "home"].filter(legacy.api.enabled), ["profile", "back"]);
  legacy.entrance.finish();
  const f = field({ mode: "point", steps: "profile" });
  await f.entrance.reveal();
  f.paint(300);
  let closed = 0;
  f.api.leave(f.overlay, f.entrance, () => closed++);
  assert.equal(closed, 1);
  assert.equal(f.attached(), false);
  assert.equal(f.paint(900).images.length, 0);
});

it("resolves each named direction, retaining the old effect for bare steps", () => {
  const f = field({ mode: "shelf", steps: "graph:bokeh,profile,back:aperture,home:point" });
  const modes = () => ["graph", "profile", "back", "home"].map((step) => f.api.modeFor(step));
  assert.deepEqual(modes(), ["bokeh", "shelf", "aperture", "point"]);
  f.window.location.search = "?transition=margin&steps=all";
  assert.deepEqual(modes(), ["margin", "margin", "margin", "margin"]);
  f.window.location.search = "?steps=graph:unknown,profile:off,back:dither";
  assert.deepEqual(modes(), ["off", "off", "dither", "off"]);
  f.entrance.finish();
});

it("replays the profile choice and switches to a different return even midway through entry", async () => {
  const f = field({ mode: "shelf", steps: "profile:point,back:aperture" });
  assert.equal(f.entrance.effect, "point");
  await f.entrance.reveal();
  f.paint(900);
  const replay = f.api.replay(f.overlay);
  assert.equal(replay.effect, "point");
  await new Promise<void>((resolve) => setImmediate(resolve));
  f.paint(300);
  let closed = 0;
  const exit = f.api.leave(f.overlay, replay, () => closed++);
  assert.equal(exit.effect, "aperture");
  assert.notEqual(exit, replay);
  f.paint(250);
  assert.match(f.overlay.style.clipPath, /^circle/);
  f.paint(600);
  assert.equal(closed, 1);
  assert.equal(f.overlay.style.clipPath, "");
});

it("keeps the profile margin stable if either profile direction uses it", () => {
  const f = field({ steps: "none" });
  const states: boolean[] = [], onBody: boolean[] = [];
  const overlay = { classList: { toggle: (key: string, value: boolean) => {
    assert.equal(key, "ev-margin");
    states.push(value);
  } } };
  for (const steps of ["graph:margin,home:margin", "profile:margin,back:point", "back:margin", "none"]) {
    f.window.location.search = "?steps=" + steps;
    f.api.applyMode(overlay);
    onBody.push(f.bodyClasses.has("ev-margin-mode"));
  }
  assert.deepEqual(onBody, [false, true, true, false]);
  assert.deepEqual(states, [false, true, true, false]);
});
