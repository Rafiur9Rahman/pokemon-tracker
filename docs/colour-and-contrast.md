# Colour palette and contrast checking

## The palette

The interface is built on four ideas, defined as tokens at the end of
`src/styles.css` and used by every rule underneath them:

| Token      | Value     | Role                                |
| ---------- | --------- | ----------------------------------- |
| `--ink`    | `#233650` | Headings and primary copy           |
| `--muted`  | `#566478` | Secondary copy, labels, hints       |
| `--green`  | `#087f78` | Progress, caught state, "supported" |
| `--violet` | `#6b50b5` | Selection, navigation, focus        |
| `--blue`   | `#3267b0` | Storage boxes                       |
| `--gold`   | `#b07f1e` | Shiny artwork                       |
| `--alert`  | `#9c2f1a` | Destructive actions                 |

Green survives in exactly three places, because in each of them green carries
meaning rather than decoration: the grass typing, the caught state, and the
"supported in this game" badges. Everywhere else the interface is blue and
violet.

### Why the whole stylesheet was retinted

The palette was originally added as an override block appended to the end of
`src/styles.css`. That block only reached the selectors it happened to name, so
132 colours from the earlier green design were still being painted underneath
it, mostly in small secondary text, which is also where contrast was worst.
Those incidental greens were rotated onto the blue hue at identical saturation
and lightness, so every tonal relationship in the original design is preserved
and only the tint changed. Deliberate greens, identified by having real chroma
(more than 28 points between their highest and lowest channel), were left
alone.

## `npm run audit`

Contrast cannot be checked by reading CSS, because what a person actually reads
is the result of gradients, translucency, sprites and inherited colour all
landing on the same pixels. The audit therefore measures the real thing:

1. It drives a headless Chrome through the app at 1440×900 and 390×844, walking
   nine states: the box grid, caught tiles, species details, the shiny and
   regional tabs, an expanded game note, the box overview, settings, an active
   search filter, and a focused tile.
2. In each state it records where every piece of visible text sits and what
   colour it is, skipping anything a modal covers and anything marked
   `aria-hidden` (decoration carries no meaning, so WCAG's text rules do not
   apply to it).
3. It then blanks every glyph, screenshots again, and reads the actual painted
   pixels behind each text box, taking the median so that sprite edges and
   antialiasing do not skew it.
4. Contrast is computed from those measured pairs and checked against WCAG AA:
   4.5:1 normally, 3:1 for large text.

It also reports sideways scrolling, the number of distinct stat-bar colours, and
the computed focus ring, and it saves every screenshot to `.cache/audit/`.

```sh
npm run dev                     # or npm run preview, against the built bundle
npm run audit                   # defaults to http://127.0.0.1:1420
npm run audit -- --url=http://127.0.0.1:1421/ --json=.cache/audit.json
npm run audit -- --show         # watch it drive a real browser window
npm run audit -- --strict       # exit non-zero on any failure, for CI
```

The tooling has no dependencies. `scripts/lib/cdp.mjs` speaks the Chrome
DevTools Protocol over the WebSocket built into Node 22, and
`scripts/lib/png.mjs` decodes the screenshots with `node:zlib`. Set
`CHROME_PATH` if Chrome or Edge is installed somewhere unusual.

## Current result

All 1,015 rendered text elements pass WCAG AA across all 18 views, on both the
development server and the production build. Neither width scrolls sideways,
the six stat bars have six distinct colours, and focused controls keep a 3px
violet ring.

When adjusting colours, darken deliberately and re-run the audit rather than
judging by eye. Several of the colours that failed looked perfectly fine.
