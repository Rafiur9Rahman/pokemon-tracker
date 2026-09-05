# Dexkeeper: project summary

A living-dex tracker for Pokémon collectors. One slot for every one of the 1,025
species, arranged in the same 35 boxes of 30 that Pokémon HOME uses, so the app
mirrors the boxes you are actually filling in your own game.

- Live: https://pokemon-tracker-rho-eight.vercel.app
- Windows app: built and installed from the same codebase.

**Stack:** React 19, TypeScript, Vite, Tauri 2 (Rust), Supabase (Postgres and
Auth), Vercel.

**Scale:** 1,025 species, 1,082 species/form records, 2,170 bundled sprites,
roughly 7,000 lines of hand-written source, 66 automated tests.

---

## What the project actually demonstrates

Most tracker projects are a list and a checkbox. The interesting parts of this
one are the decisions underneath it, so this summary is organised by decision
rather than by feature.

### 1. Treating data provenance as an engineering problem

Game compatibility could have been typed in by hand and left to rot. Instead it
is generated from a pinned revision of [PKHeX](https://github.com/kwsch/PKHeX),
recorded by commit hash, with checksums stored at fetch time and verified before
decoding. The decoded output is then cross-checked against an independent source
(PokéAPI) so a silent decoding error cannot pass unnoticed.

That cross-check earned its keep. It caught a boundary case where one source's
maximum species ID is 1000, and rows beyond that point are alternate forms rather
than newer species. Reading them naively would have invented game support for
Scarlet/Violet DLC species that do not have it.

The method, its limits, and the licence position on the source are written up in
`docs/availability-data.md`.

### 2. Modelling uncertainty honestly

Missing data returns **"Not verified"**, never "Not supported". A badge means the
game knows that Pokémon, which is deliberately not the same claim as being able
to catch it there, and the interface says so. Pokédex context, DLC requirements
and transfer restrictions are modelled separately from support, because
conflating them would produce confident answers that are wrong.

This is the part I would point at first. Knowing what your data does _not_ say is
harder than displaying what it does.

### 3. Designing for sync before shipping sync

The collection was originally one list of caught IDs with a single timestamp.
That cannot survive two devices. Catch something on a phone and something else on
a laptop, and whichever syncs second wins outright while the other catch
disappears, because a whole-collection blob cannot express _what changed_.

The obvious fix, merging by taking the union of both lists, solves that case and
breaks a worse one: a union can never represent un-catching, so releasing a
Pokémon on one device is silently undone by the next sync.

The format now timestamps **each species individually**. Merging keeps whichever
decision is newer per species, which is commutative, associative and idempotent.
Two devices therefore converge regardless of the order changes arrive in, and the
server needs no conflict-resolution logic at all: it stores a document and hands
it back.

Version 1 saves still load and upgrade on read, in both TypeScript and Rust, so
existing collections survived the change. That upgrade path was tested against a
real file written by the previous build.

### 4. Security that does not rely on hiding things

Sync uses Supabase with row level security: the database itself enforces that a
signed-in person can read and write only their own row. The anon key is public in
the frontend build by design, and RLS is what makes that safe.

Account deletion needed more thought. A browser holding the anon key cannot
delete a row from `auth.users`, and must not be able to, because that would be a
mechanism for deleting other people. Deletion therefore runs inside the database
as a `security definer` function that only ever deletes the caller's own id.

Sign-in is OAuth only, chosen deliberately: it avoids email verification and
password reset flows entirely, and sidesteps the auth-email rate limits that
would otherwise require a separate mail provider.

### 5. Knowing when a platform cannot do something

Sync is switched **off** in the desktop build, in code rather than by
configuration. OAuth cannot complete inside the Tauri webview: Google refuses
sign-in from embedded webviews, and no provider will redirect back to a
`tauri://` origin. Shipping sign-in buttons that could never work would be worse
than shipping none, so the guard sits next to a comment explaining exactly what
must change to lift it.

### 6. Accessibility that is measured, not claimed

Contrast cannot be verified by reading CSS. What a person actually reads is the
result of gradients, translucency, sprites and inherited colour all landing on
the same pixels. So the project includes a tool that measures the real thing:

1. It drives headless Chrome through the app at desktop and phone widths across
   24 states: the box grid, caught tiles, species details, shiny and regional
   tabs, an expanded game note, the box overview, settings, an active search
   filter, a focused tile, the phone navigation drawer and the footer.
2. It records where every piece of visible text sits and what colour it is,
   skipping text hidden behind modals and anything marked decorative.
3. It then **blanks every glyph, screenshots again, and samples the actual
   painted pixels** behind each text box, taking the median so sprite edges and
   antialiasing do not skew the result.
4. Contrast is computed from those measured pairs and checked against WCAG AA.

It has **no dependencies**: it speaks the Chrome DevTools Protocol over the
WebSocket built into Node 22, and decodes the screenshots with `node:zlib`.

Result: 1,411 rendered text elements meet WCAG AA across all 24 views, verified
on the development server, the production build and the deployed site. It found
48 real failures the first time it ran.

### 7. Letting tooling find what review missed

The colour palette had been applied as an override block appended to the
stylesheet, so it only reached the selectors it happened to name. Underneath,
**132 colours from an earlier design were still being painted**, mostly in small
secondary text, which is exactly where contrast was worst. The audit found that;
reading the file had not.

The fix rotated those incidental colours onto the new hue at identical saturation
and lightness, so every tonal relationship survived and only the tint changed,
while colours that carry meaning (grass typing, caught state) were left alone.

The same tool was later extended after a bug reached production: the phone
navigation drawer could not scroll to its own Settings button, so on a phone
there was no route into sign-in at all. The audit had never opened the drawer. It
does now, and reports where Settings lands relative to the fold.

### 8. Crash-safe local persistence

The desktop app writes through a temporary file, fsyncs it, rotates the previous
valid save to a backup, then renames. If the main save is unreadable on load it
recovers from the backup and says so. Invalid data is refused rather than stored,
and a refused save leaves the existing collection untouched.

Nine Rust tests cover those paths directly. A separate script proves the claim
end to end by launching the **real executable**, clicking real tiles, reading the
file Rust wrote, restarting the app and checking the collection came back. It
snapshots and restores any existing save first, so running it never costs a
collection.

### 9. Shipping to three targets from one codebase

The same React application runs as a website, as an installed Windows application
(MSI and NSIS installers via Tauri 2), and as a local development preview. The
storage layer branches on whether it is running inside Tauri: browser storage on
the web, a file managed by Rust on the desktop.

### 10. Taking the legal and ethical side seriously

A permanent footer disclaimer states the project is unofficial and unaffiliated.
Data sources are credited and the source project's licence ships inside the app.
A published privacy policy at `/privacy` describes what is collected only after
opt-in sign-in, states plainly that nothing is collected by default, and was
written from what the code actually does rather than from a template, down to the
detail that the host processes ordinary request logs as any web server does.

---

## Skills summary

| Area              | Evidence in this project                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| TypeScript, React | React 19 with hooks, no state library, roughly 7,000 lines of source                                 |
| Rust              | Tauri 2 commands, atomic file writes, serde with a versioned format, 9 tests                         |
| Distributed data  | Per-key last-write-wins merge, convergent without any server-side conflict logic                     |
| Databases         | Postgres via Supabase, row level security policies, a `security definer` function, check constraints |
| Auth              | OAuth via Supabase, session handling, and recognising a platform limit                               |
| Testing           | 57 JavaScript and 9 Rust tests, written at the behaviour level rather than chasing coverage          |
| Tooling           | Dependency-free CDP browser driver and PNG decoder built for automated visual auditing               |
| Accessibility     | WCAG AA verified by measurement across 24 states, not asserted                                       |
| Data engineering  | Pinned sources, checksums, independent cross-validation, documented provenance                       |
| Build and deploy  | Vite multi-entry, Vercel, Tauri installers, environment-gated features                               |
| Product judgement | Removed a 300 ms input delay, refused to ship unusable sign-in, scoped builds out with a reason      |

---

## Deliberately not done

Worth stating, because scope discipline is part of the work.

- **No competitive build recommendations.** There is no single best build across
  games and formats, and one shown without that context would mislead. Anything
  added would carry its game, format and review date.
- **No catch locations.** The app answers whether a form is usable in a game, not
  how to obtain it, and does not blur the two.
- **No account required.** Sync is opt-in. The app is fully functional offline
  with no sign-in, and that path is not allowed to regress.

## Still open

Android and iOS builds, desktop sign-in via the system browser, and end-to-end
testing of account deletion.
