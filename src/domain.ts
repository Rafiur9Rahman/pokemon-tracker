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
export type Collection = { version: 1; caught: number[]; updatedAt: string };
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
  version: 1,
  caught: [],
  updatedAt: new Date().toISOString(),
});
export function parseCollection(raw: unknown): Collection {
  if (!raw || typeof raw !== "object")
    throw new Error("This file is not a collection backup.");
  const v = raw as Partial<Collection>;
  if (
    v.version !== 1 ||
    !Array.isArray(v.caught) ||
    v.caught.length > 1025 ||
    v.caught.some((id) => !Number.isInteger(id) || id < 1 || id > 1025) ||
    new Set(v.caught).size !== v.caught.length ||
    typeof v.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(v.updatedAt))
  )
    throw new Error(
      "Invalid or unsupported backup. Your collection has not been changed.",
    );
  return {
    version: 1,
    caught: [...v.caught].sort((a, b) => a - b),
    updatedAt: v.updatedAt,
  };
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
export function changeCaught(collection: Collection, id: number): Collection {
  const ids = new Set(collection.caught);
  ids.has(id) ? ids.delete(id) : ids.add(id);
  return {
    ...collection,
    caught: [...ids].sort((a, b) => a - b),
    updatedAt: new Date().toISOString(),
  };
}
export function mergeCollections(a: Collection, b: Collection): Collection {
  return {
    version: 1,
    caught: [...new Set([...a.caught, ...b.caught])].sort((x, y) => x - y),
    updatedAt: new Date().toISOString(),
  };
}
// Delay a single press so a double press can open details without changing a save.
export function createPressHandler(
  toggle: (id: number) => void,
  open: (id: number) => void,
  delay = 300,
) {
  let pending: { id: number; timer: ReturnType<typeof setTimeout> } | null =
    null;
  const cancel = () => {
    if (pending) clearTimeout(pending.timer);
    pending = null;
  };
  return {
    cancel,
    press(id: number) {
      if (pending?.id === id) {
        cancel();
        open(id);
        return;
      }
      if (pending) {
        const previous = pending.id;
        cancel();
        toggle(previous);
      }
      pending = {
        id,
        timer: setTimeout(() => {
          pending = null;
          toggle(id);
        }, delay),
      };
    },
  };
}
