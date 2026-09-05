import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  decode,
  definitions,
  gameForm,
  revision,
} from "./lib/availability.mjs";
const root = new URL("../", import.meta.url);
const catalogue = JSON.parse(
  await readFile(new URL("src/data/catalogue.json", root), "utf8"),
);
const provenance = JSON.parse(
  await readFile(new URL(".cache/availability/provenance.json", root), "utf8"),
);
if (provenance.revision !== revision)
  throw new Error("Source revision mismatch; fetch the pinned inputs again.");
for (const [name, entry] of Object.entries(provenance.files)) {
  const contents = await readFile(new URL(`.cache/availability/${name}`, root));
  if (createHash("sha256").update(contents).digest("hex") !== entry.sha256)
    throw new Error(`Source checksum mismatch: ${name}`);
}
const records = {},
  sources = {},
  counts = {};
for (const [family, d] of Object.entries(definitions)) {
  const table = await readFile(
    new URL(`.cache/availability/personal_${family}`, root),
  );
  sources[family] = {
    url: `https://github.com/kwsch/PKHeX/blob/${revision}/PKHeX.Core/Resources/byte/personal/personal_${family}`,
    formatUrl: `https://github.com/kwsch/PKHeX/blob/${revision}/PKHeX.Core/PersonalInfo/Info/PersonalInfo${d.info}.cs`,
    mappingUrl: `https://github.com/kwsch/PKHeX/blob/${revision}/PKHeX.Core/PKM/Util/Conversion/FormConverter.cs`,
    sha256: createHash("sha256").update(table).digest("hex"),
  };
  counts[family] = 0;
  for (const s of catalogue) {
    for (const f of s.forms) {
      const formIndex = gameForm(s.id, f);
      const result = decode(table, family, s.id, formIndex);
      // Cross-check form mapping against an independent catalogue's type data.
      if (
        result.supported &&
        [...result.types].sort().join(",") !== [...f.types].sort().join(",")
      )
        throw new Error(
          `Type mismatch: ${f.key} in ${family}: ${result.types} vs ${f.types}`,
        );
      if (result.supported) counts[family]++;
      records[f.id] ??= {};
      for (const game of d.games)
        records[f.id][game] = {
          status: result.supported ? "available" : "unavailable",
          areas: result.areas,
          family,
          formIndex,
        };
    }
  }
}
const output = {
  schemaVersion: 1,
  checkedAt: provenance.fetchedAt.slice(0, 10),
  revision,
  sources,
  counts,
  records,
};
await writeFile(
  new URL("src/data/availability.json", root),
  JSON.stringify(output),
);
await mkdir(new URL("public/credits/", root), { recursive: true });
await copyFile(
  new URL(".cache/availability/LICENSE", root),
  new URL("public/credits/PKHeX-LICENSE.txt", root),
);
console.log(
  JSON.stringify(
    { forms: Object.keys(records).length, supported: counts },
    null,
    2,
  ),
);
