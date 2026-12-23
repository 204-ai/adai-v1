// The gallery formations' layout maths (public/field/js-interface/galleries/geometry.js)
// and the shared list the study's picker reads.
import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (name: string) => readFileSync(new URL("../public/field/js-interface/" + name, import.meta.url), "utf8");
const window: any = {};
vm.runInNewContext(read("galleries/geometry.js") + read("galleries/formations.js"), { window });
const geometry = window.ADAI_GALLERY_GEOMETRY;
const formations: any[] = window.ADAI_GALLERY_FORMATIONS;
const PLACED = ["columns", "contact", "lead", "salon", "orbit", "pair", "strip", "depth", "years", "tone"];

type Frame = { x: number; y: number; w: number; h: number; hidden?: boolean };
const shapes = [1, 1.92, 0.72, 1.33, 0.83, 0.5, 1.5, 2.6, 0.3, 4];
const DESKTOP = { W: 1267, H: 590, gap: 18, narrow: false };
const PHONE = { W: 354, H: 480, gap: 8, narrow: true };
const TABLET = { W: 732, H: 690, gap: 12, narrow: false };
const SIDEWAYS = { W: 708, H: 320, gap: 12, narrow: false }; // a phone on its side

function input(n: number, room: typeof DESKTOP, over = {}) {
  return {
    ...room,
    ratios: Array.from({ length: n }, (_, i) => shapes[i % shapes.length]!),
    index: 0,
    mate: n > 1 ? 1 : 0,
    years: Array.from({ length: n }, (_, i) => (i % 5 === 4 ? null : 1960 + ((i * 7) % 60))),
    tones: Array.from({ length: n }, (_, i) => (i % 6 === 5 ? null : (i * 0.37) % 1)),
    captionHeight: () => 34,
    ...over,
  };
}
const overlap = (a: Frame, b: Frame) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;

it("every formation places 1 to 100 works at their own proportions, for any selection", () => {
  for (const id of PLACED)
    for (const room of [DESKTOP, PHONE, TABLET, SIDEWAYS])
      for (const n of [1, 2, 3, 5, 10, 33, 41, 73, 100])
        for (const index of new Set([0, Math.floor(n / 2), n - 1])) {
          const given = input(n, room, { index, mate: n > 1 ? (index + 1) % n : 0 });
          const { frames, height, captions } = geometry.arrange(id, given);
          const at = `${id} · ${n} works · ${room.W}px · index ${index}`;
          assert.equal(frames.length, n, at);
          assert.equal(captions.length, n, at);
          assert.ok(height > 0 && Number.isFinite(height), at);
          frames.forEach((f: Frame, i: number) => {
            assert.ok([f.x, f.y, f.w, f.h].every(Number.isFinite), `${at}: work ${i} has no place`);
            assert.ok(f.w > 3 && f.h > 3, `${at}: work ${i} is ${f.w} × ${f.h}`);
            assert.ok(Math.abs(f.w / f.h / given.ratios[i]! - 1) < 0.001, `${at}: work ${i} is stretched`);
            assert.ok(f.hidden || (f.y >= -0.5 && f.y + f.h <= height + 0.5), `${at}: work ${i} leaves the stage`);
          });
          assert.ok(captions[index], `${at}: the selected work has no title`);
          assert.ok(!frames[index].hidden, at);
        }
});

it("works never overlap, except where they stand behind each other", () => {
  for (const id of PLACED.filter((id) => id !== "depth"))
    for (const room of [DESKTOP, PHONE, TABLET, SIDEWAYS])
      for (const n of [2, 10, 33, 73]) {
        const { frames } = geometry.arrange(id, input(n, room));
        const seen = frames.filter((f: Frame) => !f.hidden);
        for (let i = 0; i < seen.length; i++)
          for (let j = i + 1; j < seen.length; j++)
            assert.ok(!overlap(seen[i], seen[j]), `${id} · ${n} works · ${room.W}px: ${i} and ${j}`);
      }
});

it("keeps every work inside the page width, apart from the strip that runs past it", () => {
  for (const id of PLACED.filter((id) => id !== "strip"))
    for (const room of [DESKTOP, PHONE, TABLET, SIDEWAYS])
      for (const n of [1, 10, 33, 73]) {
        const { frames } = geometry.arrange(id, input(n, room));
        for (const f of frames.filter((f: Frame) => !f.hidden))
          assert.ok(f.x >= -0.5 && f.x + f.w <= room.W + 0.5, `${id} · ${n} works · ${room.W}px: ${f.x} + ${f.w}`);
      }
});

it("shows the whole body of work on one desktop screen where it says so", () => {
  for (const id of ["contact", "salon", "orbit", "lead", "years", "tone"])
    for (const n of [10, 33, 73]) {
      const { height } = geometry.arrange(id, input(n, DESKTOP));
      assert.ok(height <= DESKTOP.H + 1, `${id} · ${n} works is ${height}px high`);
    }
});

it("strip centres the selected work and keeps works waiting on both sides", () => {
  for (const index of [0, 5, 9]) {
    const { frames } = geometry.arrange("strip", input(10, DESKTOP, { index }));
    const main = frames[index];
    assert.ok(Math.abs(main.x + main.w / 2 - DESKTOP.W / 2) < 0.5);
    assert.ok(frames[(index + 1) % 10].x > main.x + main.w);
    assert.ok(frames[(index + 9) % 10].x + frames[(index + 9) % 10].w < main.x);
  }
});

it("depth steps back in reading order and hides what no longer shows", () => {
  const { frames } = geometry.arrange("depth", input(12, DESKTOP, { index: 3 }));
  for (let k = 1; k < 8; k++) {
    assert.ok(frames[(3 + k) % 12].y < frames[(3 + k - 1) % 12].y);
    assert.ok(frames[(3 + k) % 12].z < frames[(3 + k - 1) % 12].z);
  }
  assert.equal(frames.filter((f: Frame) => f.hidden).length, 4);
});

it("years reads left to right by date and groups spans when there are too many", () => {
  const dates = [1976, 1949, 2023, 1976, null];
  const few = geometry.arrange("years", input(5, DESKTOP, { ratios: [1, 1, 1, 1, 1], years: dates }));
  assert.deepEqual([...few.labels].map((l: any) => l.text), ["1949", "1976", "2023", "undated"]);
  assert.deepEqual([...few.order], [1, 0, 3, 2, 4]);
  assert.equal(few.frames[0].x, few.frames[3].x);
  assert.ok(few.frames[0].y > few.frames[3].y, "the first work of a year stands on the line");

  const many = Array.from({ length: 40 }, (_, i) => 1960 + i);
  const label = (room: typeof DESKTOP) =>
    [...geometry.arrange("years", input(40, room, { years: many })).labels].map((l: any) => l.text);
  assert.equal(label(DESKTOP)[0], "1960–64");
  assert.deepEqual(label(PHONE), ["1960s", "1970s", "1980s", "1990s"]);
  const none = geometry.arrange("years", input(8, DESKTOP, { years: new Array(8).fill(null) }));
  assert.deepEqual([...none.labels].map((l: any) => l.text), ["undated"]);
});

it("tone goes from dark to light and sets works without an image apart", () => {
  const tones = [0.9, 0.1, null, 0.5];
  const { frames, order } = geometry.arrange("tone", input(4, DESKTOP, { ratios: [1, 1, 1, 1], tones }));
  assert.deepEqual([...order], [1, 3, 0, 2]);
  assert.ok(frames[1].x < frames[3].x && frames[3].x < frames[0].x);
  assert.ok(frames[2].y > Math.max(frames[0].y + frames[0].h, frames[1].y + frames[1].h));
});

it("orbit leaves works large enough to tap on a phone, whichever way it is held", () => {
  for (const room of [PHONE, SIDEWAYS]) {
    const ratios = Array.from({ length: 33 }, (_, i) => [0.83, 1.92, 1][i % 3]!);
    const { frames } = geometry.arrange("orbit", input(33, room, { ratios }));
    const ring = frames.filter((f: Frame, i: number) => i && !f.hidden);
    assert.equal(ring.length, 16);
    // The stylesheet lets a touch land 4 px beside a work.
    for (const f of ring) assert.ok(Math.max(f.w, f.h) + 8 >= 40, `${f.w} × ${f.h}`);
  }
});

it("lead puts the others below on an upright screen and beside on a wide one", () => {
  const below = geometry.arrange("lead", input(10, TABLET, { index: 1 })).frames;
  const beside = geometry.arrange("lead", input(10, DESKTOP, { index: 1 })).frames;
  assert.ok(below[0].y > below[1].y + below[1].h);
  assert.ok(beside[0].x > beside[1].x + beside[1].w);
});

it("the gallery's styles do without :has(), which is checked again at every change to the Field", () => {
  const css = readFileSync(new URL("../public/field/css/artist-gallery.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /:has\(/);
});

it("lists every formation for the picker under the shared contract", () => {
  const ids = formations.map((f) => f.id);
  assert.deepEqual([...ids].sort(), ["original", "wall", "carousel", "catalogue", ...PLACED].sort());
  assert.equal(new Set(ids).size, ids.length);
  for (const f of formations) {
    assert.ok(f.label && f.family && f.note, f.id);
    assert.match(f.thumb, /^<svg viewBox="0 0 48 32"[^>]*>.*<\/svg>$/s, f.id);
    assert.doesNotMatch(f.thumb, /<text|#[0-9a-f]{3}/i, f.id);
  }
  for (const id of PLACED) assert.ok(geometry.has(id), id);
  assert.equal(geometry.has("constructor"), false);
});

it("both pages load the gallery files in order, at the same version", async () => {
  const { GALLERY_ASSET_VERSION, entityPage } = await import("../src/entity/page.js");
  const field = readFileSync(new URL("../public/field/index.html", import.meta.url), "utf8");
  const page = entityPage({ id: "practitioner:x", type: "practitioner", slug: "x", name: "X" } as any, { title: "X", description: "", article: "" } as any);
  const files = ["galleries/formations.js", "galleries/geometry.js", "galleries/morph.js", "artist-gallery.js", "entity-view.js"];
  for (const html of [field, page]) {
    const at = files.map((file) => html.indexOf("/js-interface/" + file + "?v="));
    assert.ok(at.every((n) => n > 0), String(at));
    assert.deepEqual([...at].sort((a, b) => a - b), at);
    for (const file of files.slice(0, 4)) assert.ok(html.includes(`${file}?v=${GALLERY_ASSET_VERSION}`), file);
    assert.ok(html.includes(`artist-gallery.css?v=${GALLERY_ASSET_VERSION}`));
  }
});
