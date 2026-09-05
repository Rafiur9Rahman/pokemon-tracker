export type Form = {
  id: number;
  key: string;
  label: string;
  types: string[];
  stats: number[];
  abilities: { name: string; hidden: boolean; description: string }[];
  height: number;
  weight: number;
};
export type Species = {
  id: number;
  name: string;
  generation: number;
  from: number | null;
  forms: Form[];
};
// One timestamp per species, not one for the whole collection. Sync needs to
// merge two devices that both changed things, and a single timestamp can only
// choose one side wholesale, silently discarding the other's catches. A union
// cannot help either, because a union can never express un-catching something.
// Keyed by species id; absent means never touched.
export type Entry = { c: boolean; t: number };
export type Collection = {
  version: 2;
  entries: Record<string, Entry>;
  updatedAt: string;
};
export type Filter = {
  generation: number;
  status: "all" | "caught" | "missing";
  search: string;
};
export const generations = [
  "All generations",
  "Kanto",
  "Johto",
  "Hoenn",
  "Sinnoh",
  "Unova",
  "Kalos",
  "Alola",
  "Galar & Hisui",
  "Paldea",
];
export type GameId =
  "lgp" | "lge" | "sw" | "sh" | "bd" | "sp" | "pla" | "s" | "v" | "lza";
export const games: { code: string; name: string; ids: GameId[] }[] = [
  { code: "L P/E", name: "Let’s Go, Pikachu! / Eevee!", ids: ["lgp", "lge"] },
  { code: "SW/SH", name: "Sword / Shield", ids: ["sw", "sh"] },
  {
    code: "BD/SP",
    name: "Brilliant Diamond / Shining Pearl",
    ids: ["bd", "sp"],
  },
  { code: "PLA", name: "Legends: Arceus", ids: ["pla"] },
  { code: "S/V", name: "Scarlet / Violet", ids: ["s", "v"] },
  { code: "LZA", name: "Legends: Z-A", ids: ["lza"] },
];
export const emptyCollection = (): Collection => ({
  version: 2,
  entries: {},
  updatedAt: new Date().toISOString(),
});
export const caughtIds = (collection: Collection): Set<number> => {
  const ids = new Set<number>();
  for (const [id, entry] of Object.entries(collection.entries))
    if (entry.c) ids.add(Number(id));
  return ids;
};
export const caughtCount = (collection: Collection): number =>
  Object.values(collection.entries).filter((e) => e.c).length;
const validId = (id: number) => Number.isInteger(id) && id >= 1 && id <= 1025;
export function parseCollection(raw: unknown): Collection {
  if (!raw || typeof raw !== "object")
    throw new Error("This file is not a collection backup.");
  const v = raw as Record<string, unknown>;
  const reject = () => {
    throw new Error(
      "Invalid or unsupported backup. Your collection has not been changed.",
    );
  };
  if (
    typeof v.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(v.updatedAt))
  )
    reject();
  const updatedAt = v.updatedAt as string;

  // Version 1 stored a plain list of caught ids and one timestamp for the lot.
  // Upgrade it by stamping every catch with that timestamp, which is the most
  // that was ever known about when each one happened.
  if (v.version === 1) {
    const caught = v.caught;
    if (
      !Array.isArray(caught) ||
      caught.length > 1025 ||
      caught.some((id) => !validId(id as number)) ||
      new Set(caught).size !== caught.length
    )
      reject();
    const t = Date.parse(updatedAt);
    const entries: Record<string, Entry> = {};
    for (const id of caught as number[]) entries[String(id)] = { c: true, t };
    return { version: 2, entries, updatedAt };
  }

  if (v.version !== 2) reject();
  const raws = v.entries;
  if (!raws || typeof raws !== "object" || Array.isArray(raws)) reject();
  const source = raws as Record<string, unknown>;
  const keys = Object.keys(source);
  if (keys.length > 1025) reject();
  const entries: Record<string, Entry> = {};
  for (const key of keys) {
    const id = Number(key);
    if (!validId(id)) reject();
    const entry = source[key] as Partial<Entry> | undefined;
    if (
      !entry ||
      typeof entry !== "object" ||
      typeof entry.c !== "boolean" ||
      typeof entry.t !== "number" ||
      !Number.isFinite(entry.t)
    )
      reject();
    entries[String(id)] = { c: entry!.c as boolean, t: entry!.t as number };
  }
  return { version: 2, entries, updatedAt };
}
export const boxOf = (id: number) => Math.floor((id - 1) / 30);
export const boxRange = (box: number) => `${box * 30 + 1}–${(box + 1) * 30}`;
export const dex = (id: number) => `#${String(id).padStart(4, "0")}`;
export function matches(s: Species, f: Filter, caught: Set<number>) {
  const q = f.search.trim().toLowerCase().replace(/^#/, "");
  return (
    (!f.generation || s.generation === f.generation) &&
    (f.status === "all" || (f.status === "caught") === caught.has(s.id)) &&
    (!q ||
      s.name.toLowerCase().includes(q) ||
      String(s.id) === q ||
      String(s.id).padStart(4, "0") === q)
  );
}
export function changeCaught(
  collection: Collection,
  id: number,
  now = Date.now(),
): Collection {
  const current = collection.entries[String(id)];
  return {
    version: 2,
    entries: {
      ...collection.entries,
      [String(id)]: { c: !current?.c, t: now },
    },
    updatedAt: new Date(now).toISOString(),
  };
}
// Per species, the later decision wins. That makes merging commutative,
// associative and idempotent, so two devices reach the same answer whatever
// order their changes arrive in, and un-catching survives a merge.
export function mergeCollections(a: Collection, b: Collection): Collection {
  const entries: Record<string, Entry> = { ...a.entries };
  for (const [id, entry] of Object.entries(b.entries)) {
    const mine = entries[id];
    if (!mine || entry.t > mine.t) entries[id] = entry;
  }
  const newest = Math.max(Date.parse(a.updatedAt), Date.parse(b.updatedAt));
  return { version: 2, entries, updatedAt: new Date(newest).toISOString() };
}
