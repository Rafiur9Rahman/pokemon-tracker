import { describe, it, expect } from "vitest";
import { decode, definitions, gameForm } from "./lib/availability.mjs";
describe("Binary game table decoder", () => {
  it("uses the presence flag, not nonzero stats or a Pokédex entry", () => {
    const d = definitions.sv,
      b = Buffer.alloc((d.max + 1) * d.size);
    b[d.size] = 45;
    b.writeUInt16LE(1, d.size + 0x1e);
    expect(decode(b, "sv", 1, 0).supported).toBe(false);
    b[d.size + 0x1c] = 1;
    expect(decode(b, "sv", 1, 0).supported).toBe(true);
  });
  it("reads a form record rather than the species record", () => {
    const d = definitions.swsh,
      b = Buffer.alloc(1200 * d.size),
      base = 52 * d.size;
    b[base + 0x21] = 0x40;
    b[base + 0x20] = 3;
    b.writeUInt16LE(1100, base + 0x1e);
    expect(decode(b, "swsh", 52, 0).supported).toBe(true);
    expect(decode(b, "swsh", 52, 2).supported).toBe(false);
    b[1101 * d.size + 0x21] = 0x40;
    expect(decode(b, "swsh", 52, 2).supported).toBe(true);
  });
  it("fails closed on truncated inputs and impossible form pointers", () => {
    expect(() => decode(Buffer.alloc(2), "sv", 1, 0)).toThrow();
    const d = definitions.sv,
      b = Buffer.alloc((d.max + 1) * d.size);
    b[d.size + d.count] = 2;
    b.writeUInt16LE(65000, d.size + d.index);
    expect(() => decode(b, "sv", 1, 1)).toThrow();
  });
  it("maps special native form indexes explicitly", () => {
    expect(gameForm(80, { label: "Galarian", key: "slowbro-galar" })).toBe(2);
    expect(gameForm(52, { label: "Galarian", key: "meowth-galar" })).toBe(2);
    expect(
      gameForm(555, { label: "Galarian", key: "darmanitan-galar-standard" }),
    ).toBe(2);
    expect(
      gameForm(925, { label: "Original", key: "maushold-family-of-four" }),
    ).toBe(1);
    expect(
      gameForm(128, { label: "Paldean", key: "tauros-paldea-aqua-breed" }),
    ).toBe(3);
  });
  it("rejects unrecognized regional or costume mappings", () => {
    expect(() =>
      gameForm(25, { label: "Alolan", key: "pikachu-alola-cap" }),
    ).toThrow();
    expect(() =>
      gameForm(1, { label: "New", key: "bulbasaur-new-region" }),
    ).toThrow();
  });
});
