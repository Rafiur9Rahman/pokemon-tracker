# Switch game availability

Badges mean **the selected species/form is supported by the game**, including the support represented in the pinned data snapshot. They do not mean that the Pokémon is catchable in both versions, legal in every competition, or transferable regardless of its origin.

## Evidence and regeneration

The bundled records cover 1,082 tracked species/forms × 10 individual games. Paired badges combine games with equal support; they split if support differs. Missing records return “Not verified”, never “Not supported”. Champions and pre-Switch games are absent.

The source is the factual personal-table data in [PKHeX](https://github.com/kwsch/PKHeX), pinned to revision `a595033bc255ca1a172a0aded0eb73eb82f1b2d8`. The source classes document record size, form offsets and presence flags. PKHeX code is not executed by the tracker. Source license and attribution are included in `public/credits/PKHeX-LICENSE.txt` and the in-app source disclosure.

```sh
npm run availability:fetch
npm run availability:build
npm test
```

Fetching stores checksums, source paths and the fetch time. Generation checks those hashes and revision before decoding. The displayed date is the source fetch date, not a new date invented on each offline rebuild. Updating the revision requires reviewing the layouts, maximum species limits, form mapping, source notes and regression fixtures again.

The generator verifies the decoded supported form's types against the independent PokéAPI catalogue. This caught a particularly important boundary: Z-A's maximum species ID is 1000 in this source revision; later rows include alternate forms, not newer National dex species. Those rows must never become false support for Dipplin or other Scarlet/Violet DLC species.

## Mapping rules

- Original forms generally use native form zero; Maushold Family of Four uses one.
- Alolan and Hisuian forms use one.
- Galarian Meowth, Slowbro and Darmanitan use two; other tracked Galarian forms use one.
- Paldean Tauros uses one/two/three for Combat/Blaze/Aqua; Paldean Wooper uses one.
- Costume Pikachu, Totem forms and Darmanitan Zen Mode are not regional references. They were removed from the details catalogue; species-level caught records do not change.
- Let’s Go and BD/SP use their source table's explicit species/form-presence rules. The other families use each resolved form's presence flag. Nonzero base stats or dex entries alone never establish compatibility.

## Notes and limits

The data records Pokédex context separately from support. DLC labels refer to Pokédex areas, not a purchase requirement for receiving a Pokémon. An absent local dex entry is not automatically labelled “transfer only”, because event/gift availability can differ.

Important transfer notes link directly to Pokémon's own guidance:

- [HOME connectivity and Let’s Go return restrictions](https://home.pokemon.com/en-us/move/)
- [Legends: Z-A one-way restrictions](https://legends.pokemon.com/en-us/news/pokemon-home-connectivity)
- [Spinda and BD/SP](https://support.pokemon.com/hc/en-us/articles/6425807283220-Why-can-t-I-withdraw-or-deposit-Spinda-into-Pok%C3%A9mon-Brilliant-Diamond-or-Pok%C3%A9mon-Shining-Pearl)
- [Nincada origin restrictions](https://support.pokemon.com/hc/en-us/articles/6425824252564-Why-can-t-I-deposit-Nincada-into-my-game)
- [Galarian Ponyta's Shield encounter](https://swordshield.pokemon.com/en-us/pokemon-galar-region/ponyta/)

Detailed catch locations, all version-exclusive encounter routes and event schedules are not included. The app explicitly distinguishes usable forms from acquisition routes. Individual transfer eligibility still needs the Pokémon's origin/history and HOME's own checks.

## Validation

Tests cover all generated records, permitted game IDs, source hashes, missing-record behaviour, paired-code splitting, form changes, source disclosure, DLC context, regional exclusions, special native indexes, truncated binary input, presence flags, transfer-only support, Spinda, Nincada, and the Z-A species boundary. Existing caught-state, backup and input tests remain in place.
