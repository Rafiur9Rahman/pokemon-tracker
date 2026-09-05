import { describe, it, expect, vi, afterEach } from "vitest";
import {
  boxOf,
  changeCaught,
  createPressHandler,
  emptyCollection,
  matches,
  mergeCollections,
  parseCollection,
  type Species,
} from "./domain";
import data from "./data/catalogue.json";
import { existsSync } from "node:fs";
const catalogue = data as Species[];
afterEach(() => vi.useRealTimers());
describe("Catalogue and boxes", () => {
  it("contains every species exactly once in dex order", () => {
    expect(catalogue.map((s) => s.id)).toEqual(
      Array.from({ length: 1025 }, (_, i) => i + 1),
    );
  });
  it("puts boundary species in the correct boxes", () => {
    expect([1, 30, 31, 1020, 1021, 1025].map(boxOf)).toEqual([
      0, 0, 1, 33, 34, 34,
    ]);
    expect(catalogue.filter((s) => boxOf(s.id) === 34)).toHaveLength(5);
  });
  it("has six stats and bundled normal/shiny images for every form", () => {
    for (const s of catalogue) {
      expect(s.forms.length).toBeGreaterThan(0);
      for (const f of s.forms) {
        expect(f.stats).toHaveLength(6);
        expect(existsSync(`public/sprites/${f.id}.png`)).toBe(true);
        expect(existsSync(`public/sprites/shiny/${f.id}.png`)).toBe(true);
      }
    }
  });
  it("includes regional variants without adding species", () => {
    expect(catalogue.find((s) => s.name === "Meowth")?.forms).toHaveLength(3);
    expect(catalogue.find((s) => s.name === "Tauros")?.forms).toHaveLength(4);
    expect(catalogue[0].forms).toHaveLength(1);
  });
  it("combines generation, status, and name or number filters", () => {
    const c = new Set([1]);
    expect(
      matches(
        catalogue[0],
        { generation: 1, status: "caught", search: "bulba" },
        c,
      ),
    ).toBe(true);
    expect(
      matches(catalogue[0], { generation: 2, status: "caught", search: "" }, c),
    ).toBe(false);
    expect(
      matches(
        catalogue[0],
        { generation: 0, status: "missing", search: "" },
        c,
      ),
    ).toBe(false);
    expect(
      matches(
        catalogue[0],
        { generation: 0, status: "all", search: "#0001" },
        c,
      ),
    ).toBe(true);
  });
});
describe("Collection integrity", () => {
  it("toggles without duplicates and preserves unrelated entries", () => {
    const c = changeCaught(changeCaught(emptyCollection(), 1), 2);
    expect(changeCaught(c, 1).caught).toEqual([2]);
    expect(c.caught).toEqual([1, 2]);
  });
  it("round-trips a backup", () => {
    const c = changeCaught(emptyCollection(), 1025);
    expect(parseCollection(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
  it.each([
    { version: 2, caught: [1] },
    { version: 1, caught: [0] },
    { version: 1, caught: [1026] },
    { version: 1, caught: [1, 1] },
    { version: 1, caught: ["1"] },
    { version: 1, caught: [1.2] },
  ])("rejects invalid backup %j", (value) => {
    expect(() =>
      parseCollection({ ...value, updatedAt: new Date().toISOString() }),
    ).toThrow();
  });
  it("rejects invalid dates and merges without duplicates", () => {
    expect(() =>
      parseCollection({ version: 1, caught: [], updatedAt: "bad" }),
    ).toThrow();
    const c = changeCaught(emptyCollection(), 1);
    expect(mergeCollections(c, changeCaught(c, 2)).caught).toEqual([1, 2]);
  });
});
describe("Single/double press arbitration", () => {
  it("saves only once after a single press", () => {
    vi.useFakeTimers();
    const toggle = vi.fn(),
      open = vi.fn();
    const h = createPressHandler(toggle, open);
    h.press(1);
    expect(toggle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(301);
    expect(toggle).toHaveBeenCalledExactlyOnceWith(1);
    expect(open).not.toHaveBeenCalled();
  });
  it("opens details on a double press without any intermediate toggle", () => {
    vi.useFakeTimers();
    const toggle = vi.fn(),
      open = vi.fn();
    const h = createPressHandler(toggle, open);
    h.press(1);
    vi.advanceTimersByTime(120);
    h.press(1);
    vi.advanceTimersByTime(1000);
    expect(open).toHaveBeenCalledExactlyOnceWith(1);
    expect(toggle).not.toHaveBeenCalled();
  });
  it("handles fast presses on different species independently", () => {
    vi.useFakeTimers();
    const toggle = vi.fn(),
      open = vi.fn();
    const h = createPressHandler(toggle, open);
    h.press(1);
    h.press(2);
    vi.advanceTimersByTime(301);
    expect(toggle.mock.calls).toEqual([[1], [2]]);
    expect(open).not.toHaveBeenCalled();
  });
  it("cancels pending toggles when scrolling or navigating", () => {
    vi.useFakeTimers();
    const toggle = vi.fn();
    const h = createPressHandler(toggle, vi.fn());
    h.press(1);
    h.cancel();
    vi.runAllTimers();
    expect(toggle).not.toHaveBeenCalled();
  });
});
