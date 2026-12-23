import { it } from "node:test";
import assert from "node:assert/strict";
import { fieldCamera } from "./field-camera-page.js";

it("measures the stage once per frame, however many dots are placed", () => {
  const page = fieldCamera();
  const { projectBrandPoint, getTransform } = page.study;
  for (let i = 0; i < 500; i++) projectBrandPoint(i, i, 2);
  getTransform();
  assert.equal(page.measured(), 1);
  page.frame();
  projectBrandPoint(1, 1, 2);
  assert.equal(page.measured(), 2);
});

it("measures again right after the window changed size", () => {
  const page = fieldCamera();
  assert.equal(page.study.projectBrandPoint(100, 0).x, 100);
  page.resize(500, 400); // the stage keeps its layout width of 1000: half scale on screen
  assert.equal(page.study.projectBrandPoint(100, 0).x, 50);
});
