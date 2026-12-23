import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/** The rest rule of graph-field.js, with a profile and a clock to turn. */
function cover() {
  const source = readFileSync(new URL("../public/field/js-interface/graph-field.js", import.meta.url), "utf8");
  const start = source.indexOf("  function isFieldCovered("), end = source.indexOf("  // ---- render loop ----");
  assert.ok(start > 0 && end > start);
  const classes = new Set<string>(), attributes = new Set<string>(), style = { opacity: "" };
  const view = { style, classList: { contains: (c: string) => classes.has(c) }, hasAttribute: (a: string) => attributes.has(a) };
  let now = 0;
  const canRest = vm.runInNewContext(source.slice(start, end) + "\ncreateCoverPause()", {
    document: { getElementById: () => view }, performance: { now: () => now },
  });
  return { classes, attributes, style, canRest, wait: (ms: number) => { now += ms; } };
}

/** Whether the graph rests once this has lasted ten seconds. */
function restsAfterAWhile(page: ReturnType<typeof cover>, state: unknown[] = ["a"]) {
  page.canRest(state);
  page.wait(10_000);
  return page.canRest(state);
}

it("rests under an open profile, but only after its last move had time to finish", () => {
  const page = cover();
  assert.equal(restsAfterAWhile(page), false); // nothing covers it
  page.classes.add("is-open");
  assert.equal(page.canRest(["a"]), false);
  page.wait(2000);
  assert.equal(page.canRest(["a"]), false);
  page.wait(1000);
  assert.equal(page.canRest(["a"]), true);
});

it("draws again at once when a transition starts or the profile closes", () => {
  for (const uncover of [(p: any) => p.attributes.add("data-motion"), (p: any) => p.classes.delete("is-open")]) {
    const page = cover();
    page.classes.add("is-open");
    assert.equal(restsAfterAWhile(page), true);
    uncover(page);
    assert.equal(page.canRest(["a"]), false);
  }
});

it("draws again when the graph under the profile changes", () => {
  const page = cover();
  page.classes.add("is-open");
  assert.equal(restsAfterAWhile(page, ["a", 800]), true);
  assert.equal(page.canRest(["b", 800]), false);
  assert.equal(restsAfterAWhile(page, ["b", 800]), true);
  assert.equal(page.canRest(["b", 600]), false);
});

it("keeps drawing while the Field can still be seen: Margin, and a profile that is loading", () => {
  const margin = cover();
  margin.classes.add("is-open").add("ev-margin");
  assert.equal(restsAfterAWhile(margin), false);
  const loading = cover();
  loading.classes.add("is-open");
  loading.style.opacity = "0";
  assert.equal(restsAfterAWhile(loading), false);
});
