import raw from "./data/availability.json";
import { games, type GameId, type Form } from "./domain";
export type SupportStatus = "available" | "unavailable" | "unknown";
export type Family = "gg" | "swsh" | "bdsp" | "la" | "sv" | "za";
export type Entry = {
  status: SupportStatus;
  areas: string[];
  family: Family;
  formIndex: number;
};
type Source = {
  url: string;
  formatUrl: string;
  mappingUrl: string;
  sha256: string;
};
export type AvailabilityData = {
  schemaVersion: number;
  checkedAt: string;
  revision: string;
  sources: Record<Family, Source>;
  records: Record<string, Partial<Record<GameId, Entry>>>;
};
export const availability = raw as AvailabilityData;
const individuals: Record<GameId, { code: string; name: string }> = {
  lgp: { code: "L P", name: "Let’s Go, Pikachu!" },
  lge: { code: "L E", name: "Let’s Go, Eevee!" },
  sw: { code: "SW", name: "Sword" },
  sh: { code: "SH", name: "Shield" },
  bd: { code: "BD", name: "Brilliant Diamond" },
  sp: { code: "SP", name: "Shining Pearl" },
  pla: { code: "PLA", name: "Legends: Arceus" },
  s: { code: "S", name: "Scarlet" },
  v: { code: "V", name: "Violet" },
  lza: { code: "LZA", name: "Legends: Z-A" },
};
export type Badge = {
  code: string;
  name: string;
  ids: GameId[];
  status: SupportStatus;
  entry?: Entry;
};
export const statusLabel = (s: SupportStatus) =>
  s === "available"
    ? "Supported"
    : s === "unavailable"
      ? "Not supported"
      : "Not verified";
export function getBadges(
  formId: number,
  data: AvailabilityData = availability,
): Badge[] {
  const record = data.records[formId];
  return games.flatMap((group) => {
    const statuses = group.ids.map((id) => record?.[id]?.status ?? "unknown");
    if (statuses.every((s) => s === statuses[0]))
      return [{ ...group, status: statuses[0], entry: record?.[group.ids[0]] }];
    return group.ids.map((id) => ({
      ...individuals[id],
      ids: [id],
      status: record?.[id]?.status ?? "unknown",
      entry: record?.[id],
    }));
  });
}
export const noteSources = {
  home: "https://home.pokemon.com/en-us/move/",
  za: "https://legends.pokemon.com/en-us/news/pokemon-home-connectivity",
  spinda:
    "https://support.pokemon.com/hc/en-us/articles/6425807283220-Why-can-t-I-withdraw-or-deposit-Spinda-into-Pok%C3%A9mon-Brilliant-Diamond-or-Pok%C3%A9mon-Shining-Pearl",
  nincada:
    "https://support.pokemon.com/hc/en-us/articles/6425824252564-Why-can-t-I-deposit-Nincada-into-my-game",
  ponyta: "https://swordshield.pokemon.com/en-us/pokemon-galar-region/ponyta/",
  swshDlc:
    "https://en-americas-support.nintendo.com/app/answers/detail/a_id/48554",
  svDlc: "https://scarletviolet.pokemon.com/en-us/dlc/",
  zaDlc: "https://legends.pokemon.com/en-us/dlc",
};
export type GameNote = { title: string; text: string; source?: string };
export function getNotes(
  species: number,
  form: Form,
  badge: Badge,
): GameNote[] {
  if (badge.status !== "available") return [];
  const family = badge.entry?.family,
    areas = badge.entry?.areas ?? [],
    notes: GameNote[] = [];
  if (areas.length)
    notes.push({
      title: "Pokédex context",
      text: `${areas.join(" · ")}. These are Pokédex listings, not a guarantee of a wild encounter in each version.`,
    });
  else
    notes.push({
      title: "Outside the regional Pokédex",
      text: "The game supports this form even though it has no local Pokédex entry in the support table. A transfer, trade, gift, or event may be needed; the exact acquisition route is not verified here.",
    });
  if (
    family === "swsh" &&
    areas.some((a) => ["Isle of Armor", "Crown Tundra"].includes(a))
  )
    notes.push({
      title: "Expansion areas",
      text: "Isle of Armor and Crown Tundra are Expansion Pass areas. This badge confirms game support, not that you must buy DLC to receive this Pokémon.",
      source: noteSources.swshDlc,
    });
  if (
    family === "sv" &&
    areas.some((a) => ["Kitakami", "Blueberry"].includes(a))
  )
    notes.push({
      title: "DLC Pokédex",
      text: "Kitakami and Blueberry are associated with The Hidden Treasure of Area Zero. DLC-area access and Pokémon compatibility are separate requirements.",
      source: noteSources.svDlc,
    });
  if (family === "za" && areas.includes("Hyperspace"))
    notes.push({
      title: "Mega Dimension",
      text: "This form has a Hyperspace Pokédex listing associated with Mega Dimension. The badge describes support in the updated game, including DLC content.",
      source: noteSources.zaDlc,
    });
  if (family === "gg")
    notes.push({
      title: "Let’s Go transfer limit",
      text: "A Pokémon moved from Let’s Go to another game cannot return to Let’s Go. A supported species alone does not guarantee that a particular Pokémon in HOME can enter these games.",
      source: noteSources.home,
    });
  if (family === "za")
    notes.push({
      title: "One-way restriction",
      text: "Pokémon obtained in, or moved into, Legends: Z-A cannot be sent back to earlier games. Check the individual Pokémon in HOME before moving it.",
      source: noteSources.za,
    });
  if (species === 327 && family === "bdsp")
    notes.push({
      title: "Spinda exception",
      text: "Spinda can be used in BD/SP, but BD/SP Spinda cannot be deposited in HOME, and Bank-origin Spinda cannot be transferred from HOME into BD/SP.",
      source: noteSources.spinda,
    });
  if (species === 290 && ["bdsp", "swsh"].includes(family ?? ""))
    notes.push({
      title: "Nincada origin restriction",
      text: "BD/SP-origin Nincada can only enter BD/SP. SW/SH-origin Nincada can only enter SW/SH; Bank- or GO-origin Nincada can enter SW/SH, not BD/SP.",
      source: noteSources.nincada,
    });
  if (species === 77 && form.key === "ponyta-galar" && family === "swsh")
    notes.push({
      title: "Version-exclusive encounter",
      text: "Galarian Ponyta appears in Shield. Both Sword and Shield support this form, so an encounter exclusive is not a compatibility exclusive.",
      source: noteSources.ponyta,
    });
  notes.push({
    title: "Before transferring",
    text: "Support applies to the selected form in the updated game. Wild availability, events, save progress, and origin restrictions can differ. HOME checks eligibility for your individual Pokémon.",
    source: noteSources.home,
  });
  return notes;
}
