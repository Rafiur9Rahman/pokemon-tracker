import { mkdir, readFile, writeFile } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const cache = new URL(".cache/data/", root);
await mkdir(cache, { recursive: true });
await mkdir(new URL("src/data/", root), { recursive: true });
await mkdir(new URL("public/sprites/shiny/", root), { recursive: true });
function csv(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(field);
      field = "";
    } else if (c === "\n" && !quoted) {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const headers = rows.shift();
  return rows
    .filter((r) => r.length === headers.length)
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
}
async function download(url, path) {
  try {
    return await readFile(path);
  } catch {}
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const data = Buffer.from(await res.arrayBuffer());
      await writeFile(path, data);
      return data;
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
}
const tables = [
  "pokemon",
  "pokemon_species",
  "pokemon_species_names",
  "pokemon_stats",
  "pokemon_types",
  "types",
  "pokemon_abilities",
  "abilities",
  "ability_prose",
];
const result = await Promise.all(
  tables.map(async (name) => [
    name,
    csv(
      (
        await download(
          `https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/${name}.csv`,
          new URL(`${name}.csv`, cache),
        )
      ).toString(),
    ),
  ]),
);
const t = Object.fromEntries(result);
const names = new Map(
  t.pokemon_species_names
    .filter((r) => r.local_language_id === "9")
    .map((r) => [r.pokemon_species_id, r.name]),
);
const abilities = new Map(t.abilities.map((r) => [r.id, r.identifier]));
const abilityProse = new Map(
  t.ability_prose
    .filter((r) => r.local_language_id === "9")
    .map((r) => [r.ability_id, r.short_effect]),
);
const types = new Map(t.types.map((r) => [r.id, r.identifier]));
const title = (s) =>
  s
    .split("-")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
const regional = (p) =>
  /-(alola|galar|hisui|paldea)(-|$)/.test(p.identifier) &&
  !/-(totem|cap|zen)(-|$)/.test(p.identifier);
function form(p) {
  return {
    id: +p.id,
    key: p.identifier,
    label:
      p.is_default === "1"
        ? "Original"
        : title(p.identifier.replace(/^[^-]+-/, "")),
    types: t.pokemon_types
      .filter((r) => r.pokemon_id === p.id)
      .sort((a, b) => +a.slot - +b.slot)
      .map((r) => types.get(r.type_id)),
    stats: t.pokemon_stats
      .filter((r) => r.pokemon_id === p.id)
      .sort((a, b) => +a.stat_id - +b.stat_id)
      .map((r) => +r.base_stat),
    abilities: t.pokemon_abilities
      .filter((r) => r.pokemon_id === p.id)
      .map((r) => ({
        name: title(abilities.get(r.ability_id) || "Unknown"),
        hidden: r.is_hidden === "1",
        description:
          abilityProse.get(r.ability_id) || "Description not available.",
      })),
    height: +p.height / 10,
    weight: +p.weight / 10,
  };
}
const species = t.pokemon_species
  .filter((s) => +s.id <= 1025)
  .map((s) => ({
    id: +s.id,
    name: names.get(s.id) || title(s.identifier),
    generation: +s.generation_id,
    from: s.evolves_from_species_id ? +s.evolves_from_species_id : null,
    forms: t.pokemon
      .filter(
        (p) => p.species_id === s.id && (p.is_default === "1" || regional(p)),
      )
      .map(form),
  }))
  .sort((a, b) => a.id - b.id);
if (
  species.length !== 1025 ||
  species.some(
    (s, i) =>
      s.id !== i + 1 ||
      !s.forms.length ||
      s.forms.some((f) => f.stats.length !== 6),
  )
)
  throw new Error("Catalogue validation failed");
await writeFile(
  new URL("src/data/catalogue.json", root),
  JSON.stringify(species),
);
const jobs = species
  .flatMap((s) => s.forms)
  .flatMap((f) => [
    { id: f.id, shiny: false },
    { id: f.id, shiny: true },
  ]);
let done = 0;
const missing = [];
await Promise.all(
  Array.from({ length: 12 }, async () => {
    while (jobs.length) {
      const j = jobs.shift();
      const suffix = `${j.shiny ? "shiny/" : ""}${j.id}.png`;
      try {
        await download(
          `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${suffix}`,
          new URL(`public/sprites/${suffix}`, root),
        );
      } catch {
        missing.push(suffix);
      }
      done++;
      if (done % 300 === 0) console.log(`Cached ${done} sprites`);
    }
  }),
);
await writeFile(
  new URL("src/data/manifest.json", root),
  JSON.stringify(
    {
      source: "https://github.com/PokeAPI/pokeapi",
      images: "https://github.com/PokeAPI/sprites",
      prepared: new Date().toISOString(),
      species: species.length,
      forms: species.reduce((n, s) => n + s.forms.length, 0),
      missing,
    },
    null,
    2,
  ),
);
console.log(
  `Prepared ${species.length} species. Missing sprites: ${missing.length}`,
);
