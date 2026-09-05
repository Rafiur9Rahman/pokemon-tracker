import { invoke, isTauri } from "@tauri-apps/api/core";
import { emptyCollection, parseCollection, type Collection } from "./domain";
const key = "pokemon-tracker.collection.v1";
export async function loadCollection(): Promise<{
  collection: Collection;
  notice?: string;
}> {
  if (isTauri()) {
    const result = await invoke<{ data: unknown; recovered: boolean }>(
      "load_collection",
    );
    return {
      collection: result.data
        ? parseCollection(result.data)
        : emptyCollection(),
      notice: result.recovered
        ? "Recovered your previous valid save."
        : undefined,
    };
  }
  const raw = localStorage.getItem(key);
  if (!raw) return { collection: emptyCollection() };
  try {
    return { collection: parseCollection(JSON.parse(raw)) };
  } catch {
    const backup = localStorage.getItem(key + ".backup");
    if (backup) {
      try {
        return {
          collection: parseCollection(JSON.parse(backup)),
          notice:
            "Recovered your previous valid save. Export a backup to keep it safe.",
        };
      } catch {}
    }
    throw new Error(
      "Your saved collection could not be read. Exported backups can be imported; the unreadable save has not been overwritten.",
    );
  }
}
export async function saveCollection(collection: Collection) {
  parseCollection(collection);
  if (isTauri()) {
    await invoke("save_collection", { data: collection });
    return;
  }
  const prior = localStorage.getItem(key);
  if (prior) {
    try {
      parseCollection(JSON.parse(prior));
      localStorage.setItem(key + ".backup", prior);
    } catch {}
  }
  localStorage.setItem(key, JSON.stringify(collection));
}
// Returns where the backup was written when the app could say, which only the
// desktop can. The browser hands the file to the download or share sheet and
// never learns where it landed.
export async function exportCollection(
  collection: Collection,
): Promise<string | null> {
  const text = JSON.stringify(collection, null, 2);
  const name = `pokemon-collection-${new Date().toISOString().slice(0, 10)}.json`;
  if (isTauri()) {
    // A `<a download>` click is silently ignored by the desktop webview, so the
    // file has to be written by Rust or it is not written at all.
    return await invoke<string>("export_collection", {
      data: collection,
      name,
    });
  }
  const file = new File([text], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: "Pokémon collection backup",
    });
    return null;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return null;
}
