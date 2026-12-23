import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fieldCamera } from "./field-camera-page.js";

const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

it("knows the view a flight ends on from its first frame", () => {
  const page = fieldCamera();
  page.study.zoomToBrandPoint(300, 200, 4);
  page.frame();
  const ahead = plain(page.study.getRestTransform());
  assert.notDeepEqual(plain(page.study.getTransform()), ahead);
  for (let i = 0; i < 100; i++) page.frame();
  assert.deepEqual(plain(page.study.getTransform()), ahead);
  assert.deepEqual(plain(page.study.getRestTransform()), ahead);
});

it("says when the visitor holds the camera, and lets go on release", () => {
  const page = fieldCamera();
  page.study.zoomToBrandPoint(300, 200, 4);
  for (let i = 0; i < 100; i++) page.frame();
  page.pointer("pointerdown", 100, 100);
  assert.equal(page.study.isHeld, false); // a click is not a drag
  page.pointer("pointermove", 160, 100);
  assert.equal(page.study.isHeld, true);
  page.pointer("pointerup", 160, 100);
  assert.equal(page.study.isHeld, false);
});

it("keeps a thread attached and in proportion while the camera moves", () => {
  const source = readFileSync(new URL("../public/field/js-interface/graph-field.js", import.meta.url), "utf8");
  const start = source.indexOf("  function bendOf("), end = source.indexOf("  function strokeFieldCurve(");
  assert.ok(start > 0 && end > start);
  const { bendOf, curveOnScreen } = vm.runInNewContext(source.slice(start, end) + "\n({ bendOf, curveOnScreen })");
  const curve = { c1x: 140, c1y: 90, c2x: 260, c2y: 210 };
  const from = { x: 100, y: 100, scale: 4 }, to = { x: 300, y: 200, scale: 4 };
  const bend = bendOf(curve, from, to);
  assert.deepEqual(plain(curveOnScreen(bend, from, to)), curve);
  // Half the zoom, moved: the same shape at half the size.
  const at = (x: number, y: number) => ({ x: x / 2 + 20, y: y / 2 - 5, scale: 2 });
  assert.deepEqual(plain(curveOnScreen(bend, at(100, 100), at(300, 200))), { c1x: 90, c1y: 40, c2x: 150, c2y: 100 });
});
