import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (name: string) =>
  readFileSync(new URL("../public/field/js-interface/graph-styles/" + name, import.meta.url), "utf8");
const layoutSource = read("layouts.js"), engineSource = read("engine.js");

type Item = { name: string; edgeType: string; color: string; year: string | null; degree: number; image: boolean };
type Node = { x: number; y: number; r: number; path: ArrayLike<number>; label: { dx: number; dy: number; align: string } };
type Room = { l: number; r: number; t: number; b: number };
type Result = { nodes: Node[]; guides: { text?: string; x?: number; y?: number; line?: ArrayLike<number> }[] };

const L = vm.runInNewContext(layoutSource + "\nwindow.ADAI_GRAPH_LAYOUTS", { window: {} });
const NAMES = ["rings", "tree", "timeline", "arcs", "clusters", "constellation"] as const;
const TYPES = ["COLLABORATES_WITH", "CREATED_BY", "PARTICIPATED_IN", "PRACTICES"];
const DESKTOP: Room = { l: 688, r: 688, t: 330, b: 290 };
const PHONE: Room = { l: 176, r: 144, t: 240, b: 280 };
// What an open panel, or a phone on its side, leaves around the centre.
const SMALL: Record<string, { room: Room; most: number }> = {
  "on a phone": { room: PHONE, most: 28 },
  "above the panel on a phone": { room: { l: 179, r: 134, t: 106, b: 106 }, most: 28 },
  "on a phone on its side": { room: { l: 300, r: 300, t: 82, b: 82 }, most: 45 },
  "beside the panel on a phone on its side": { room: { l: 240, r: 240, t: 82, b: 82 }, most: 45 },
  "beside the panel on a tablet": { room: { l: 184, r: 184, t: 360, b: 300 }, most: 45 },
};

/** Mostly works, a few of each other relation, in the order the engine sends. */
function neighbours(count: number, dated = true): Item[] {
  return Array.from({ length: count }, (_, i) => {
    const edgeType = i % 4 ? "CREATED_BY" : TYPES[(i / 4) % TYPES.length];
    const work = edgeType === "CREATED_BY";
    return { name: "Work " + i, edgeType, color: "#e13e2f", year: work && dated ? String(1960 + (i % 30)) : null, degree: 1 + (i % 7), image: work };
  }).sort((a, b) => a.edgeType.localeCompare(b.edgeType));
}

function run(name: string, items: Item[], phone: boolean, links: number[][] = [], room = phone ? PHONE : DESKTOP): Result {
  return L[name]({ items, links, room, focus: phone ? 22 : 30, title: 90, compact: phone });
}

for (const name of NAMES) {
  for (const [where, { room, most }] of Object.entries({ "on a desktop": { room: DESKTOP, most: 100 }, ...SMALL })) {
    const phone = where !== "on a desktop";
    for (const count of [1, 2, 14, most]) {
      it(`${name} places ${count} neighbours ${where}`, () => {
        const items = neighbours(count);
        const links = items.slice(1).flatMap((_, i) => (i % 3 ? [] : [[0, i + 1], [i, i + 1]])).filter(([a, b]) => a !== b);
        const { nodes, guides } = run(name, items, phone, links, room);
        assert.equal(nodes.length, count);
        for (const [i, node] of nodes.entries()) {
          assert.ok(node, "neighbour " + i + " has a place");
          assert.ok([node.x, node.y, node.r].every(Number.isFinite) && node.r > 0);
          assert.ok(node.x >= -room.l - 1 && node.x <= room.r + 1, `x ${node.x} inside`);
          assert.ok(node.y >= -room.t - 1 && node.y <= room.b + 1, `y ${node.y} inside`);
          // The centre never moves, so no neighbour may sit on it.
          assert.ok(Math.hypot(node.x, node.y) > (phone ? 22 : 30) * 0.8, "clear of the centre");
          // Every line has the same number of points, so any style's lines can
          // bend into any other's. They run from the centre to the neighbour,
          // except in Rings, where each is the neighbour's share of the orbit.
          const last = L.POINTS * 2;
          assert.equal(node.path.length, last);
          assert.ok(Array.from(node.path).every(Number.isFinite));
          const ends = name === "rings" ? L.POINTS - 1 : last - 2;
          assert.ok(Math.hypot(node.path[ends] - node.x, node.path[ends + 1] - node.y) < 1, "line reaches the neighbour");
          if (name !== "rings") assert.ok(Math.hypot(node.path[0], node.path[1]) <= (phone ? 22 : 30), "line leaves the centre");
        }
        for (let a = 0; a < count; a++) {
          for (let b = a + 1; b < count; b++) {
            const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
            assert.ok(d > Math.min(nodes[a].r, nodes[b].r), `${a} and ${b} can be told apart`);
          }
        }
        for (const guide of guides) {
          if (guide.text) assert.ok(Number.isFinite(guide.x) && Number.isFinite(guide.y));
          else assert.ok(Array.from(guide.line!).every(Number.isFinite));
        }
      });
    }
  }
}

it("arranges nothing around a centre that has no neighbour on screen", () => {
  for (const name of NAMES) {
    for (const phone of [false, true]) {
      const { nodes, guides } = run(name, [], phone);
      assert.equal(nodes.length + guides.length, 0, `${name}${phone ? " on a phone" : ""}`);
    }
  }
});

it("gives the same arrangement every time", () => {
  for (const name of NAMES) {
    const items = neighbours(40), links = [[0, 5], [5, 9], [2, 30]];
    assert.equal(JSON.stringify(run(name, items, false, links)), JSON.stringify(run(name, items, false, links)), name);
  }
});

it("puts years in order from left to right, above the line", () => {
  const items = neighbours(40);
  const { nodes } = run("timeline", items, false);
  const dated = items.map((item, i) => ({ year: Number(item.year), ...nodes[i] })).filter((n) => n.year);
  assert.ok(dated.every((n) => n.y < 0));
  for (const a of dated) for (const b of dated) if (a.year < b.year) assert.ok(a.x <= b.x);
  assert.ok(items.every((item, i) => item.year || nodes[i].y > 0), "undated below the line");
});

it("lists everyone, under a heading in every column, when nothing has a year", () => {
  const items = neighbours(37, false);
  const { nodes, guides } = run("timeline", items, false);
  assert.equal(nodes.filter(Boolean).length, 37);
  assert.ok(guides.some((g) => g.text === "NO DATED WORKS"));
  const headings = guides.filter((g) => g.text && g.text !== "NO DATED WORKS");
  for (const x of new Set(nodes.map((n) => Math.round(n.x)))) {
    for (const half of [-1, 1]) {
      const column = nodes.filter((n) => Math.round(n.x) === x && Math.sign(n.y) === half);
      if (!column.length) continue;
      const first = Math.min(...column.map((n) => n.y));
      assert.ok(headings.some((g) => Math.abs(g.x! - x) < 12 && g.y! < first && first - g.y! < 30));
    }
  }
});

it("keeps the slanted names of Arcs inside the room", () => {
  for (const phone of [false, true]) {
    for (const count of [2, 9, 14, 30, 45, 100]) {
      for (const node of run("arcs", neighbours(count), phone).nodes) {
        if (!node.label) continue; // too close together to name them all
        const { angle, max } = node.label as unknown as { angle: number; max: number };
        assert.ok(max >= 40, "room for a readable name");
        assert.ok(node.x + max * Math.cos(angle) <= (phone ? PHONE : DESKTOP).r + 1);
      }
    }
  }
});

it("reads a year from the ways the commons writes them", () => {
  assert.equal(L.yearOf("c.1974"), 1974);
  assert.equal(L.yearOf("2013–2017"), 2013);
  assert.equal(L.yearOf("25/11/2011"), 2011);
  assert.equal(L.yearOf("2021-04-01T00:00:00Z"), 2021);
  assert.equal(L.yearOf(1968), 1968);
  for (const none of [null, undefined, "", "unknown"]) assert.equal(L.yearOf(none), null);
});

it("joins neighbouring years until they fit, and loses none", () => {
  const years = [1949, 1959, 1969, 1971, 1973, 1974, 1974, 1986, 2023];
  const spans = L.spans(years, 4);
  assert.ok(spans.length <= 4);
  for (const y of years) assert.equal(spans.filter((s: { from: number; to: number }) => y >= s.from && y <= s.to).length, 1);
});

it("keeps clear of a panel on the side that costs least room", () => {
  const room = L.roomFor(1440, 900, { x: 720, y: 450 }, [{ x0: 1110, y0: 390, x1: 1424, y1: 812 }], 32);
  assert.ok(room.r <= 390, "right edge pulled in");
  assert.ok(room.l > 600, "left untouched");
});

it("rests the centre in the middle of the screen, or of what a panel leaves of a small one", () => {
  const screen = (w: number, h: number, ...panels: number[][]) =>
    L.aimFor(w, h, panels.map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1 })), 16);
  const desktop = screen(1440, 900, [1110, 390, 1424, 812]);
  assert.deepEqual([desktop.x, desktop.y], [720, 450], "a desktop has room beside the panel");
  const phone = screen(390, 844, [210, 54, 374, 225], [16, 452, 374, 727]);
  assert.equal(phone.x, 195);
  assert.ok(phone.y > 300 && phone.y < 360, "above the panel");
  assert.ok(phone.y + phone.room.b <= 452 && phone.y - phone.room.t >= 225, "the room ends at the panels");
  const tablet = screen(768, 1024, [438, 350, 752, 946]);
  assert.ok(tablet.x + tablet.room.r <= 438, "beside the panel");
  const turned = screen(1024, 768, [694, 138, 1008, 680]);
  assert.ok(turned.x < 400 && turned.x + turned.room.r <= 694, "beside the panel on a tablet on its side");
});

it("keeps a single cluster off the centre, however narrow the room", () => {
  for (const { room } of Object.values(SMALL)) {
    for (const count of [2, 6, 14]) {
      const items = neighbours(count).map((item) => ({ ...item, edgeType: "CREATED_BY" }));
      for (const n of run("clusters", items, true, [], room).nodes) assert.ok(Math.hypot(n.x, n.y) - n.r > 22 * 0.9, "clear of the centre");
    }
  }
});

// ---- the shared contract ------------------------------------------------------

function page(search = "", document: unknown = {}) {
  const window = Object.assign(new EventTarget(), {
    location: { search, href: "http://localhost/field" + search },
    history: {
      state: { kept: true },
      replaceState(state: unknown, _: string, url: URL) {
        this.state = state as { kept: true };
        window.location.href = String(url);
        window.location.search = url.search;
      },
    },
    matchMedia: () => ({ matches: false }),
  }) as any;
  vm.runInNewContext(layoutSource + "\n" + engineSource, {
    window, document, URL, URLSearchParams, performance, CustomEvent,
  });
  return window;
}

it("describes every style for a picker", () => {
  const styles = page().ADAI_GRAPH_STYLES as { id: string; label: string; thumb: string; note: string }[];
  assert.deepEqual(Array.from(styles, (s) => s.id), ["field", ...NAMES]);
  for (const { label, thumb, note } of styles) {
    assert.ok(label && note);
    assert.match(thumb, /^<svg viewBox="0 0 48 32"/);
    assert.match(thumb, /currentColor/);
    assert.doesNotMatch(thumb, /<text|#[0-9a-f]{3}|rgb/i);
  }
});

it("starts on the Field unless the address names another style", () => {
  assert.equal(page().ADAI_GRAPH_STYLE.get(), "field");
  assert.equal(page("?graph=tree").ADAI_GRAPH_STYLE.get(), "tree");
  assert.equal(page("?graph=nope").ADAI_GRAPH_STYLE.get(), "field");
});

it("announces a change once and writes it to the address", () => {
  const window = page("?debug=1");
  const heard: string[] = [];
  window.addEventListener("adai:graph-style", (e: CustomEvent) => heard.push(e.detail.id));
  assert.equal(window.ADAI_GRAPH_STYLE.set("arcs"), true);
  assert.equal(window.ADAI_GRAPH_STYLE.set("arcs"), true);
  assert.equal(window.location.search, "?debug=1&graph=arcs");
  assert.deepEqual(window.history.state, { kept: true });
  assert.equal(window.ADAI_GRAPH_STYLE.set("nope"), false);
  window.ADAI_GRAPH_STYLE.set("field");
  assert.equal(window.location.search, "?debug=1");
  assert.deepEqual(heard, ["arcs", "field"]);
});

it("leaves the frame and the pointer to the Field by default", () => {
  const style = page().ADAI_GRAPH_STYLE;
  assert.equal(style.draw({ bundle: { inPlaceNeighbors: [], focusedId: "a" } }), 1);
  assert.equal(style.hit(10, 10), undefined);
});

// ---- one picture at rest ---------------------------------------------------------

/** A 2D context that only counts what it is asked to draw. */
function surface(width = 2880, height = 1800) {
  const calls: string[] = [];
  const context: any = new Proxy({ canvas: { width, height }, globalAlpha: 1 } as Record<string, unknown>, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push(key);
        if (key === "measureText") return { width: String(args[0]).length * 6 };
        if (key === "getTransform") return { a: 2 };
      };
    },
  });
  return { context, calls };
}

function neighbourhood() {
  const layer = surface();
  const window = page("?graph=tree", {
    body: { dataset: {} },
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({ width: 0, height: 0, getContext: () => layer.context }),
  });
  const ids = Array.from({ length: 12 }, (_, i) => "practitioner:" + i);
  const items = ids.map((id) => ({ id, name: id, edgeType: "COLLABORATES_WITH", edgeColor: "#88aacc", edge: { source: "a" } }));
  const screen = surface();
  let hovered: string | null = null;
  const env = {
    ctx: screen.context,
    bundle: {
      focusedId: "a", inPlaceNeighbors: items, inPlaceVisibleNeighbors: [], simById: new Map(), getHoveredId: () => hovered,
    } as any,
    graph: { byId: new Map(ids.map((id) => [id, { type: "practitioner" }])), neighborsOf: () => new Set(), edgesFor: () => [] },
    width: 1440, height: 900, focusPoint: { x: 720, y: 450, radius: 12 }, focusAlpha: 1, filterMatch: () => true, field: [],
    getImageFor: () => null, drawCircleImage() {}, drawCentralFocusGlow() {}, colorForNode: () => "#ffffff", isContested: () => false,
  };
  return { env, screen, layer, hover: (id: string | null) => (hovered = id), draw: window.ADAI_GRAPH_STYLE.draw };
}

it("paints a graph at rest once and lays that picture down after that", async () => {
  const { env, screen, layer, hover, draw } = neighbourhood();
  const rest = async (ms: number) => {
    for (const end = performance.now() + ms; performance.now() < end; ) {
      draw(env);
      await new Promise((r) => setTimeout(r, 8));
    }
  };
  await rest(1700);
  assert.ok(layer.calls.includes("fillText"), "the names are in the kept picture");
  layer.calls.length = screen.calls.length = 0;
  draw(env);
  assert.equal(layer.calls.length, 0, "nothing is painted again");
  assert.equal(screen.calls.filter((c) => c === "drawImage").length, 1);
  assert.equal(screen.calls.filter((c) => c === "fillText").length, 1, "only the centre's name is live");
  const positions = env.bundle.inPlaceVisibleNeighbors;
  assert.equal(positions.length, 12, "the transitions still find every neighbour");

  hover("practitioner:3");
  screen.calls.length = 0;
  draw(env);
  assert.ok(!screen.calls.includes("drawImage"), "a change of light is drawn, not kept");
  assert.equal(env.bundle.inPlaceVisibleNeighbors, positions, "positions are the same list while nothing moves");
});
