import { describe, it, expect } from "vitest";
import {
  availability,
  getBadges,
  getNotes,
  type AvailabilityData,
} from "./availability";
import { games, type Species } from "./domain";
import catalogue from "./data/catalogue.json";
const species = catalogue as Species[];
const form = (key: string) =>
  species.flatMap((s) => s.forms).find((f) => f.key === key)!;
const supported = (key: string) =>
  getBadges(form(key).id)
    .filter((b) => b.status === "available")
    .map((b) => b.code);
describe("Verified availability", () => {
  it("covers every form and each individual supported game", () => {
    expect(Object.keys(availability.records)).toHaveLength(1082);
    for (const s of species)
      for (const f of s.forms) {
        const record = availability.records[f.id];
        expect(Object.keys(record).sort()).toEqual(
          games.flatMap((g) => g.ids).sort(),
        );
        for (const entry of Object.values(record)) {
          expect(["available", "unavailable"]).toContain(entry?.status);
          expect(availability.sources[entry!.family].sha256).toMatch(
            /^[a-f0-9]{64}$/,
          );
        }
      }
  });
  it("does not include Champions or non-mainline games", () => {
    expect(games.map((g) => g.code)).toEqual([
      "L P/E",
      "SW/SH",
      "BD/SP",
      "PLA",
      "S/V",
      "LZA",
    ]);
  });
  it("distinguishes regular and Alolan Raichu", () => {
    expect(supported("raichu")).toEqual([
      "L P/E",
      "SW/SH",
      "BD/SP",
      "PLA",
      "S/V",
      "LZA",
    ]);
    expect(supported("raichu-alola")).toEqual(["L P/E", "SW/SH", "S/V", "LZA"]);
  });
  it("does not assume a species means all its forms are present", () => {
    expect(supported("zorua")).not.toContain("PLA");
    expect(supported("zorua-hisui")).toContain("PLA");
    expect(supported("ponyta-galar")).not.toContain("BD/SP");
    expect(supported("ponyta")).toContain("BD/SP");
  });
  it("keeps transfer-only support even without a regional dex entry", () => {
    const mew = availability.records[form("mew").id].sw!;
    expect(mew.status).toBe("available");
    expect(mew.areas).toEqual([]);
  });
  it("does not interpret ZA mega-form records as SV DLC species", () => {
    expect(supported("dipplin")).toEqual(["S/V"]);
    expect(supported("pecharunt")).toEqual(["S/V"]);
  });
  it("keeps exclusives supported in both paired games", () => {
    expect(supported("tauros-paldea-blaze-breed")).toContain("S/V");
    expect(supported("tauros-paldea-aqua-breed")).toContain("S/V");
    expect(supported("ponyta-galar")).toContain("SW/SH");
  });
  it("preserves Spinda support while explaining HOME restrictions", () => {
    const f = form("spinda");
    const b = getBadges(f.id).find((b) => b.code === "BD/SP")!;
    expect(b.status).toBe("available");
    expect(
      getNotes(327, f, b).some((n) => n.title === "Spinda exception"),
    ).toBe(true);
  });
  it("explains origin restrictions for Nincada and one-way ZA transfers", () => {
    const n = form("nincada");
    expect(
      getNotes(
        290,
        n,
        getBadges(n.id).find((b) => b.code === "SW/SH")!,
      ).some((n) => n.title === "Nincada origin restriction"),
    ).toBe(true);
    const r = form("raichu");
    expect(
      getNotes(
        26,
        r,
        getBadges(r.id).find((b) => b.code === "LZA")!,
      ).some((n) => n.text.includes("earlier games")),
    ).toBe(true);
  });
  it("splits paired badges when support differs; missing means unknown", () => {
    const partial = {
      ...availability,
      records: {
        "1": {
          lgp: availability.records["1"].lgp,
          lge: { ...availability.records["1"].lge!, status: "unavailable" },
        },
      },
    } satisfies AvailabilityData;
    expect(
      getBadges(1, partial)
        .slice(0, 2)
        .map((b) => [b.code, b.status]),
    ).toEqual([
      ["L P", "available"],
      ["L E", "unavailable"],
    ]);
    expect(getBadges(99999).every((b) => b.status === "unknown")).toBe(true);
  });
  it("excludes costume, totem and battle states from regional references", () => {
    expect(species[24].forms).toHaveLength(1);
    expect(species[19].forms).toHaveLength(2);
    expect(species[554].forms).toHaveLength(2);
  });
});
