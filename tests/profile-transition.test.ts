import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../public/field/js-interface/profile-transition.js", import.meta.url), "utf8");

function field({ reduced = false, missing = false, blocked = false, mode = "dither" } = {}) {
  let frame: ((ms: number) => void) | undefined;
  let attached = false;
  const cells: number[][] = [], images: number[][] = [];
  const ctx = {
    canvas: { style: {} },
    createRadialGradient: () => ({ addColorStop() {} }),
    scale() {}, clearRect() {},
    fillRect(...rect: number[]) { cells.push(rect); },
    drawImage(_: unknown, ...rect: number[]) { images.push(rect); },
    getImageData(_: number, __: number, w: number, h: number) {
      if (blocked) throw new Error("tainted canvas");
      return { data: new Uint8ClampedArray(w * h * 4).fill(160) };
    },
  };
  const document = Object.assign(new EventTarget(), {
    createElement: () => ({
      style: {}, setAttribute() {}, getContext: () => ctx,
      remove() { attached = false; },
    }),
    body: { appendChild() { attached = true; } },
  });
  const image = {
    naturalWidth: 100, naturalHeight: 100, decode: async () => {},
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 400, height: 200 }),
  };
  const overlay = Object.assign(new EventTarget(), {
    style: { opacity: "", filter: "", transform: "", removeProperty(key: "opacity" | "filter" | "transform") { this[key] = ""; } },
    querySelector: () => missing ? null : image,
  });
  const window = Object.assign(new EventTarget(), {
    location: { search: "?transition=" + mode },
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
    entrance, overlay, window, attached: () => attached,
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
