import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { revision } from "./lib/availability.mjs";
const root = new URL("../.cache/availability/", import.meta.url);
await mkdir(root, { recursive: true });
const names = ["7GG", "8SWSH", "8BDSP", "8LA", "9SV", "9ZA"];
const paths = [
  ...names.map((n) => `PKHeX.Core/PersonalInfo/Info/PersonalInfo${n}.cs`),
  ...names.map((n) => `PKHeX.Core/PersonalInfo/Table/PersonalTable${n}.cs`),
  "PKHeX.Core/Legality/Legal.cs",
  "PKHeX.Core/PersonalInfo/PersonalInfo.cs",
  "PKHeX.Core/PKM/Util/Conversion/FormConverter.cs",
  "LICENSE",
  ...["gg", "swsh", "bdsp", "la", "sv", "za"].map(
    (n) => `PKHeX.Core/Resources/byte/personal/personal_${n}`,
  ),
];
const files = {};
await Promise.all(
  paths.map(async (path) => {
    const r = await fetch(
      `https://raw.githubusercontent.com/kwsch/PKHeX/${revision}/${path}`,
      { signal: AbortSignal.timeout(30000) },
    );
    if (!r.ok) throw new Error(`${r.status}: ${path}`);
    const buffer = Buffer.from(await r.arrayBuffer());
    const name = path.split("/").at(-1);
    await writeFile(new URL(name, root), buffer);
    files[name] = {
      path,
      sha256: createHash("sha256").update(buffer).digest("hex"),
    };
  }),
);
await writeFile(
  new URL("provenance.json", root),
  JSON.stringify(
    { revision, fetchedAt: new Date().toISOString(), files },
    null,
    2,
  ),
);
console.log(`Downloaded ${paths.length} source files at ${revision}`);
