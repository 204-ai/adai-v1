import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
