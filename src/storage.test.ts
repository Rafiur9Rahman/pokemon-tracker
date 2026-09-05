// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => false,
  invoke: vi.fn(),
}));
import { loadCollection, saveCollection } from "./storage";
import {
  caughtIds,
  changeCaught,
  emptyCollection,
  parseCollection,
} from "./domain";
const key = "pokemon-tracker.collection.v1";
beforeEach(() => localStorage.clear());
describe("Browser persistence", () => {
  it("saves and reloads collection", async () => {
    const c = changeCaught(emptyCollection(), 25);
    await saveCollection(c);
    expect((await loadCollection()).collection).toEqual(c);
  });
  it("recovers the previous valid backup", async () => {
    const c = changeCaught(emptyCollection(), 25);
    await saveCollection(c);
    await saveCollection(changeCaught(c, 26));
    localStorage.setItem(key, "broken");
    const r = await loadCollection();
    expect(r.collection).toEqual(c);
    expect(r.notice).toContain("Recovered");
  });
  it("does not overwrite unreadable saves", async () => {
    localStorage.setItem(key, "broken");
    await expect(loadCollection()).rejects.toThrow();
    expect(localStorage.getItem(key)).toBe("broken");
  });
  it("does not replace a good backup with corrupt data", async () => {
    const c = changeCaught(emptyCollection(), 1);
    localStorage.setItem(key, "broken");
    localStorage.setItem(key + ".backup", JSON.stringify(c));
    await saveCollection(changeCaught(c, 2));
    const backup = parseCollection(
      JSON.parse(localStorage.getItem(key + ".backup")!),
    );
    expect([...caughtIds(backup)]).toEqual([1]);
  });
});
