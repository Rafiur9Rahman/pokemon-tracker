import { describe, it, expect, vi, afterEach } from "vitest";
import {
  boxOf,
  caughtCount,
  caughtIds,
  changeCaught,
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
  const ids = (c: ReturnType<typeof emptyCollection>) =>
    [...caughtIds(c)].sort((a, b) => a - b);

  it("toggles without duplicates and preserves unrelated entries", () => {
    const c = changeCaught(changeCaught(emptyCollection(), 1), 2);
    expect(ids(changeCaught(c, 1))).toEqual([2]);
    expect(ids(c)).toEqual([1, 2]);
  });
  it("round-trips a backup", () => {
    const c = changeCaught(emptyCollection(), 1025);
    expect(parseCollection(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
  it("upgrades a version 1 backup, stamping catches with its timestamp", () => {
    const updatedAt = "2026-09-05T12:00:00.000Z";
    const upgraded = parseCollection({ version: 1, caught: [4, 1], updatedAt });
    expect(upgraded.version).toBe(2);
    expect(ids(upgraded)).toEqual([1, 4]);
    expect(upgraded.entries["1"]).toEqual({
      c: true,
      t: Date.parse(updatedAt),
    });
  });
  it.each([
    { version: 3, entries: {} },
    { version: 2, entries: { "0": { c: true, t: 1 } } },
    { version: 2, entries: { "1026": { c: true, t: 1 } } },
    { version: 2, entries: { "1": { c: "yes", t: 1 } } },
    { version: 2, entries: { "1": { c: true, t: "1" } } },
    { version: 2, entries: { "1.2": { c: true, t: 1 } } },
    { version: 2, entries: [] },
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
  it("rejects an invalid date", () => {
    expect(() =>
      parseCollection({ version: 2, entries: {}, updatedAt: "bad" }),
    ).toThrow();
  });
});

describe("Merging two devices", () => {
  const ids = (c: ReturnType<typeof emptyCollection>) =>
    [...caughtIds(c)].sort((a, b) => a - b);

  it("keeps catches made on either side", () => {
    const base = emptyCollection();
    const phone = changeCaught(base, 1, 1000);
    const laptop = changeCaught(base, 2, 1001);
    expect(ids(mergeCollections(phone, laptop))).toEqual([1, 2]);
  });
  it("respects un-catching rather than resurrecting it", () => {
    const caughtIt = changeCaught(emptyCollection(), 25, 1000);
    const released = changeCaught(caughtIt, 25, 2000);
    expect(ids(mergeCollections(caughtIt, released))).toEqual([]);
    expect(ids(mergeCollections(released, caughtIt))).toEqual([]);
  });
  it("lets a later re-catch win over an earlier release", () => {
    const released = {
      ...emptyCollection(),
      entries: { "25": { c: false, t: 1000 } },
    };
    const recaught = {
      ...emptyCollection(),
      entries: { "25": { c: true, t: 2000 } },
    };
    expect(ids(mergeCollections(released, recaught))).toEqual([25]);
  });
  it("does not depend on the order the devices sync in", () => {
    const a = changeCaught(changeCaught(emptyCollection(), 1, 100), 2, 200);
    const b = changeCaught(changeCaught(emptyCollection(), 2, 300), 3, 400);
    expect(mergeCollections(a, b)).toEqual(mergeCollections(b, a));
  });
  it("merging twice changes nothing further", () => {
    const a = changeCaught(emptyCollection(), 7, 100);
    const b = changeCaught(emptyCollection(), 8, 200);
    const once = mergeCollections(a, b);
    expect(mergeCollections(once, b)).toEqual(once);
  });
  it("counts only what is currently caught", () => {
    const c = changeCaught(changeCaught(emptyCollection(), 1, 1), 1, 2);
    expect(caughtCount(c)).toBe(0);
    expect(caughtCount(changeCaught(c, 9, 3))).toBe(1);
  });
});
