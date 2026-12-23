import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/field/field.js", import.meta.url), "utf8");

/** field.js on a page with nothing but the stage: enough to run its camera. */
export function fieldCamera() {
  let now = 0, id = 0, reads = 0;
  let box = { left: 0, top: 0, width: 1000, height: 800 };
  let queue = new Map<number, (now: number) => void>();
  const element = (more = {}) => Object.assign(new EventTarget(), {
    style: {}, dataset: {}, textContent: "", isConnected: true,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, appendChild() {}, closest: () => null,
    getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), ...more,
  });
  const stage = element({ offsetWidth: 1000, offsetHeight: 800, getBoundingClientRect: () => (reads++, box) });
  const document: any = Object.assign(new EventTarget(), {
    body: element(), documentElement: element(), hidden: false, readyState: "complete",
    getElementById: (name: string) => (name === "mopey-stage" ? stage : null),
    querySelector: () => null, querySelectorAll: () => [], createElement: () => element(),
  });
  const window: any = Object.assign(new EventTarget(), { location: { hash: "" }, innerWidth: 1000, innerHeight: 800, matchMedia: () => element({ matches: false }) });
  const requestAnimationFrame = (run: (now: number) => void) => (queue.set(++id, run), id);
  vm.runInNewContext(source, {
    window, document, requestAnimationFrame, cancelAnimationFrame: (n: number) => queue.delete(n),
    performance: { now: () => now }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    Node: class {}, MutationObserver: class { observe() {} }, console, location: { hash: "", search: "", pathname: "/field" },
  });
  const pointer = (type: string, x: number, y: number, more = {}) =>
    document.dispatchEvent(Object.assign(new Event(type), { button: 0, clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", ...more }));
  return {
    study: window.ADAI_FIELD_STUDY,
    pointer,
    measured: () => reads,
    frame(ms = 16) {
      now += ms;
      const due = queue;
      queue = new Map();
      for (const run of due.values()) run(now);
    },
    resize(width: number, height: number) {
      box = { left: 0, top: 0, width, height };
      window.dispatchEvent(new Event("resize"));
    },
  };
}
