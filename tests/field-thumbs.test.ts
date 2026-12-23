import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const URL_OF = (n: number) => `https://images.test/${n}.jpg`;

/** The thumbnail code of graph-field.js, with pictures that load and shrink on request. */
function thumbs({ size = [4000, 3000], fetchFails = false, bitmaps = true } = {}) {
  const source = readFileSync(new URL("../public/field/js-interface/graph-field.js", import.meta.url), "utf8");
  const start = source.indexOf("  const __imgCache = "), end = source.indexOf("  // Batched dot draw.");
  const spriteStart = source.indexOf("  const _thumbSpriteCache = "), spriteEnd = source.indexOf("  // Blit a circular thumbnail sprite.");
  assert.ok(start > 0 && end > start && spriteStart > end && spriteEnd > spriteStart);
  const drawn: any[] = [], images: any[] = [], shrinks: { options: any; finish: () => void }[] = [];
  const createImageBitmap = (_blob: unknown, options: any) =>
    new Promise((resolve) => shrinks.push({ options, finish: () => resolve({ small: true, width: options.resizeWidth, height: options.resizeHeight }) }));
  const canvas = () => ({ getContext: () => new Proxy({}, { get: (_t, key) => (key === "drawImage" ? (img: any) => drawn.push(img) : () => {}), set: () => true }) });
  const context: any = {
    CFG: { THUMB_TYPES: ["artwork"], THUMB_HERO_RADIUS: 58, THUMB_RING_WIDTH: 1 },
    window: { devicePixelRatio: 3, ...(bitmaps && { createImageBitmap }) }, createImageBitmap,
    pickImageUrl: (node: any) => node.url,
    document: { createElement: canvas },
    fetch: async () => (fetchFails ? Promise.reject(new Error("offline")) : { ok: true, blob: async () => ({}) }),
    Image: class {
      naturalWidth = size[0]; naturalHeight = size[1]; src = "";
      on: Record<string, () => void> = {};
      constructor() { images.push(this); }
      addEventListener(name: string, fn: () => void) { this.on[name] = fn; }
    },
  };
  const api = vm.runInNewContext(`${source.slice(start, end)}${source.slice(spriteStart, spriteEnd)}\n({ getImageFor, getThumbSprite, loaded: () => imagesLoaded })`, context);
  return { ...api, drawn, images, shrinks, node: (n: number) => ({ type: "artwork", url: URL_OF(n) }) };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

it("counts a picture as ready once its small copy is made, and draws circles from that copy", async () => {
  const page = thumbs();
  assert.equal(page.getImageFor(page.node(1)), null);
  page.images[0].on.load();
  await settle();
  assert.equal(page.getImageFor(page.node(1)), null, "not while it is being shrunk");
  assert.equal(page.loaded(), 0);
  // The largest circle at two pixels per point, in the picture's own proportions.
  assert.equal(page.shrinks[0].options.resizeHeight, 232);
  assert.equal(page.shrinks[0].options.resizeWidth, 309);
  page.shrinks[0].finish();
  await settle();
  const image = page.getImageFor(page.node(1));
  assert.equal(image, page.images[0], "others still get the picture itself, with its real size");
  assert.equal(page.loaded(), 1);
  page.getThumbSprite(image, 20);
  page.getThumbSprite(image, 21);
  assert.deepEqual(page.drawn.map((d: any) => d.small), [true, true]);
});

it("draws the picture itself when no copy can be made or none is needed", async () => {
  for (const page of [thumbs({ fetchFails: true }), thumbs({ bitmaps: false }), thumbs({ size: [200, 150] })]) {
    page.getImageFor(page.node(1));
    page.images[0].on.load();
    await settle();
    const image = page.getImageFor(page.node(1));
    assert.equal(image, page.images[0]);
    page.getThumbSprite(image, 20);
    assert.equal(page.drawn[0], page.images[0]);
    assert.equal(page.shrinks.length, 0);
  }
});

it("shrinks at most three pictures at a time, and gets through all of them", async () => {
  const page = thumbs();
  for (let n = 0; n < 8; n++) page.getImageFor(page.node(n));
  for (const image of page.images) image.on.load();
  await settle();
  assert.equal(page.shrinks.length, 3);
  for (let i = 0; i < 8; i++) { page.shrinks[i].finish(); await settle(); }
  assert.equal(page.loaded(), 8);
});
