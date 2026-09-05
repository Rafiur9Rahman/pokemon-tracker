// Binary field locations documented by PKHeX's PersonalInfo classes.
// This decoder reads factual game support flags; it does not run PKHeX code.
export const revision = "a595033bc255ca1a172a0aded0eb73eb82f1b2d8";
export const definitions = {
  gg: {
    size: 0x54,
    max: 809,
    index: 0x1c,
    count: 0x20,
    type: 0x06,
    info: "7GG",
    games: ["lgp", "lge"],
  },
  swsh: {
    size: 0xb0,
    max: 898,
    index: 0x1e,
    count: 0x20,
    type: 0x06,
    present: 0x21,
    mask: 0x40,
    info: "8SWSH",
    games: ["sw", "sh"],
  },
  bdsp: {
    size: 0x44,
    max: 493,
    index: 0x1e,
    count: 0x20,
    type: 0x06,
    info: "8BDSP",
    games: ["bd", "sp"],
  },
  la: {
    size: 0xb0,
    max: 905,
    index: 0x1e,
    count: 0x20,
    type: 0x06,
    present: 0x21,
    mask: 0x40,
    info: "8LA",
    games: ["pla"],
  },
  sv: {
    size: 0x50,
    max: 1025,
    index: 0x18,
    count: 0x1a,
    type: 0x06,
    present: 0x1c,
    mask: 0xff,
    info: "9SV",
    games: ["s", "v"],
  },
  za: {
    size: 0x50,
    max: 1000,
    index: 0x18,
    count: 0x1a,
    type: 0x06,
    present: 0x1c,
    mask: 0xff,
    info: "9ZA",
    games: ["lza"],
  },
};
const nativeTypes = [
  "normal",
  "fighting",
  "flying",
  "poison",
  "ground",
  "rock",
  "bug",
  "ghost",
  "steel",
  "fire",
  "water",
  "grass",
  "electric",
  "psychic",
  "ice",
  "dragon",
  "dark",
  "fairy",
];
export function gameForm(species, form) {
  if (form.label === "Original")
    return form.key === "maushold-family-of-four" ? 1 : 0;
  if (/-(totem|cap|zen)(-|$)/.test(form.key))
    throw new Error(`Not a regional reference: ${form.key}`);
  if (form.key.endsWith("-alola")) return 1;
  if (form.key.includes("-galar"))
    return [52, 80, 555].includes(species) ? 2 : 1;
  if (form.key.endsWith("-hisui")) return 1;
  if (form.key === "wooper-paldea") return 1;
  const tauros = {
    "tauros-paldea-combat-breed": 1,
    "tauros-paldea-blaze-breed": 2,
    "tauros-paldea-aqua-breed": 3,
  };
  if (species === 128 && tauros[form.key]) return tauros[form.key];
  throw new Error(`Unmapped form: ${form.key}`);
}
export function decode(table, family, species, formIndex) {
  const d = definitions[family];
  if (!d) throw new Error("Unknown game family");
  if (table.length % d.size !== 0 || table.length < (d.max + 1) * d.size)
    throw new Error(`Invalid ${family} table length`);
  if (
    !Number.isInteger(species) ||
    species < 1 ||
    !Number.isInteger(formIndex) ||
    formIndex < 0
  )
    throw new Error("Invalid species/form");
  if (
    species > d.max ||
    (family === "gg" && species > 151 && species !== 808 && species !== 809)
  )
    return { supported: false, areas: [] };
  const base = species * d.size,
    count = table[base + d.count],
    start = table.readUInt16LE(base + d.index);
  if (formIndex > 0 && (formIndex >= count || start === 0))
    return { supported: false, areas: [] };
  const record = (formIndex === 0 ? species : start + formIndex - 1) * d.size;
  if (record + d.size > table.length)
    throw new Error(`Out-of-bounds ${family} form record`);
  const supported =
    family === "gg" || family === "bdsp"
      ? true
      : (table[record + d.present] & d.mask) !== 0;
  if (!supported) return { supported: false, areas: [] };
  const areas = [];
  const u16 = (offset) => table.readUInt16LE(record + offset);
  if (family === "gg") areas.push("Kanto");
  if (family === "bdsp") areas.push(u16(0x42) ? "Sinnoh" : "National Pokédex");
  if (family === "swsh") {
    if (u16(0x5c)) areas.push("Galar");
    if (u16(0xac)) areas.push("Isle of Armor");
    if (u16(0xae)) areas.push("Crown Tundra");
  }
  if (family === "la" && u16(0x60)) areas.push("Hisui");
  if (family === "sv") {
    if (u16(0x1e)) areas.push("Paldea");
    if (table[record + 0x4a]) areas.push("Kitakami");
    if (table[record + 0x4b]) areas.push("Blueberry");
  }
  if (family === "za" && u16(0x1e))
    areas.push(u16(0x1e) <= 232 ? "Lumiose" : "Hyperspace");
  const types = [
    ...new Set(
      [table[record + d.type], table[record + d.type + 1]].map(
        (t) => nativeTypes[t],
      ),
    ),
  ];
  if (types.some((t) => !t)) throw new Error(`Invalid ${family} type data`);
  return { supported: true, areas, types };
}
