# Dexkeeper

A mobile-first personal living-dex tracker. Unofficial, and not associated with Nintendo, Creatures Inc., GAME FREAK or The Pokémon Company. React + TypeScript provide the shared interface; the Tauri 2 shell targets Windows, Android and iOS.

## Where it runs

- Web: https://pokemon-tracker-rho-eight.vercel.app/ (deployed from `main`)
- Windows: installed from the NSIS bundle, or run `src-tauri/target/release/pokemon-tracker.exe`
- Local preview: see below

The web build and the desktop app keep separate collections: browser storage
versus a file on disk. They do not sync; use the backup export/import to move
progress between them.

## Run the working preview

Node.js 22 is available on the development PC. From this project folder:

```sh
npm install
npm run dev
```

Open http://127.0.0.1:1420. This is the development preview of the shared interface, not an installed native app. Keep the development server running while using it. Use the same address each time to retain the browser preview's local collection.

```sh
npm test
npm run build
npm run audit
```

`npm run audit` drives a headless browser through the app at desktop and phone
widths, screenshots nine states into `.cache/audit/`, and measures the contrast
of every piece of visible text against the pixels actually painted behind it.
See [docs/colour-and-contrast.md](docs/colour-and-contrast.md).

## Implemented

- All 1,025 species, ordered by National dex number, in 35 fixed 30-slot boxes.
- HOME-inspired 6 × 5 storage layout, box overview and navigation.
- Generation, name/number, and caught/missing filters that preserve slots.
- Click/tap to mark caught, which applies immediately; long-press, Ctrl+click, Enter or the Details button to inspect.
- Keyboard Space toggles, Enter opens details, Escape closes dialogs.
- Local caught-state persistence, recovery backup, undo, and validated JSON merge/replace import.
- Desktop/phone responsive views with native dialog focus handling.
- A first-run introduction explaining the boxes, gestures, badges and backups, re-openable from Settings.
- A permanent footer disclaimer stating the tracker is unofficial and crediting the data sources.
- All naming lives in `src/branding.ts`; renaming the app means editing that file.
- 1,082 species/form records with bundled regular/shiny sprites. Regional variants remain details-only; costume, Totem and battle-mode references are excluded.
- Form-specific stats, types, abilities, measurements and related-species links.
- Per-form support for all six mainline Switch game groups, backed by 10 individual-game records per form. Tap a badge for support, DLC/Pokédex context, transfer restrictions and source evidence. No Champions.

## Still to implement or validate

- Detailed catch locations, comprehensive version-exclusive acquisition routes and event schedules. Badges now confirm game support; they do not promise a wild encounter or unconditional HOME transfer.
- Curated game-specific competitive builds, held items, nature/EV/IV recommendations and detailed evolution conditions/items.
- Real Android/iPhone testing. The Windows toolchain (Rust, VS 2022 Build Tools, Windows SDK) is now installed and the Windows app builds, installs and saves correctly. The Android SDK/NDK and the Rust android targets are still absent.
- Native mobile file export/import adapters if the webview does not support the file picker or share/download fallback. Browser import/export is implemented; native file flows need device verification.
- Native signing, packaging and release configuration. App icon assets are generated for all target platforms.
- Persistent view preferences, accessible large-text list mode and mobile system Back navigation.
- The species details panel still shows a "recommendations are coming" placeholder. Either finish the builds work or reword it as a deliberate scope statement.
- Optional cloud sync on the web, once the Supabase environment variables are set. See [docs/sync-setup.md](docs/sync-setup.md). Sync is off in the desktop app by design: OAuth cannot complete inside the Tauri webview, so it needs the system browser and a deep link back.

## Native development

Install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) first. The checked-in Rust shell exposes only collection load/save commands and writes a temporary file plus previous valid backup in the private application-data folder. The browser preview uses a separate localStorage save.

```sh
npm run tauri dev
npm run tauri build
npm run verify:native
```

`npm run tauri build` produces a standalone
`src-tauri/target/release/pokemon-tracker.exe` plus an MSI and an NSIS
installer under `src-tauri/target/release/bundle/`.

`npm run verify:backup` drives the built app through a backup export and
import, checking the file that lands on disk. Export is written by Rust,
because a browser-style download is silently ignored by the desktop webview.

`npm run verify:native` proves the built app actually keeps a collection, which
browser tests cannot: the browser saves to localStorage, the app saves to a file
through Rust. It launches the real executable, clicks real tiles, reads the file
Rust wrote, restarts the app and checks the collection came back. It snapshots
and restores any existing save first, so running it never costs you a
collection. `cargo test` in `src-tauri` covers the same file handling directly.

Pass `--exe` to check an installed copy rather than the build output, since
"the build works" and "the thing you installed works" are different claims:

```sh
node scripts/verify-native-save.mjs --exe="%LOCALAPPDATA%\Pokemon Tracker\pokemon-tracker.exe"
```

Android, after installing its SDK/NDK/JDK toolchain:

```sh
npm run tauri android init
npm run tauri android dev
```

For the user's MacBook, transfer the project excluding `node_modules`, `.cache`, `dist`, and `src-tauri/target`. Keep `public/sprites` and `src/data`. Install Node, Rust, Xcode and the Tauri iOS prerequisites, then:

```sh
npm install
npm run tauri ios init
npm run tauri ios dev
```

Configure the Apple development team and signing on the Mac. The shared interface and collection logic transfer unchanged; this first version has not been compiled on iOS.

## Data

`npm run data` downloads and validates the catalogue and sprites, using `.cache/data` to avoid repeated metadata requests. The current release intentionally caps the catalogue at #1025. All bundled sprite files are checked by the tests. To refresh source metadata, remove only the specific cached CSV files that should be refreshed before rerunning the script.

- [PokéAPI data](https://github.com/PokeAPI/pokeapi)
- [PokéAPI sprites](https://github.com/PokeAPI/sprites)
- [PokéAPI documentation](https://pokeapi.co/docs/v2)
- [PKHeX game/form support tables](https://github.com/kwsch/PKHeX)

Availability generation, pinned input provenance, source license and limitations are documented in [docs/availability-data.md](docs/availability-data.md). Run `npm run availability:fetch` followed by `npm run availability:build` to regenerate the pinned dataset. Caught saves are independent of these data updates.

Pokémon names and artwork belong to their respective owners. This is an unofficial personal tracker and does not connect to Pokémon HOME or game save files.

## Verification in this first build

- Automated tests cover catalogue completeness, all bundled images, box boundaries, combined filters, backup validation/recovery, and press handling. Rust tests cover the native save: round-trip, backup rotation, recovery from a corrupt save, and refusal of invalid data.
- Manual browser checks cover caught persistence across reload, Alolan Raichu's images/types/stats, and phone-width generation filtering.
- Browser responsive checks do not substitute for native device tests.
- 57 JavaScript tests and 13 Rust tests pass. Browser checks verify regional form badge changes, explanations and a phone-width panel without horizontal overflow.
- The colour pass is verified by `npm run audit`: all 1,015 rendered text elements meet WCAG AA across 18 desktop and phone states, on the development server, the production build and the deployed site, with no sideways scrolling and six distinct stat-bar colours.
- The Windows app is verified by `npm run verify:native`, run against both the build output and the installed copy: a fresh install starts empty, Rust writes the save, the file holds what was clicked, and the collection survives a restart.

See `pokemon-tracker-plan.txt` for the complete phased plan.
