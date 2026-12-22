# WoWF Guides assets

Everything in this folder comes from WoWF Guides (https://wowfguides.com/barrow-deeps/ and
https://wowfguides.com/onyxias-lair/), made by Howler,
and is used here with the author's permission (granted to the project owner on 2026-12-21). Ask the
author before reusing these files in another project.

World of Warcraft names, art, models and icons belong to Blizzard Entertainment, Inc.

## What is here

- `3d/<boss>/arena.json`: the detailed room around each Barrow Deeps boss, packed the way the guide
  packs it (quantised Int16 positions, Int8 normals, UVs, baked light, a second blended ground layer).
- `3d/<boss>/context.json`: the rest of the surrounding area, cut from the guide's whole-raid map for
  the places the detailed room does not cover (raids often fight past its edge).
- `3d/onyxia/`: Onyxia's Lair. Its `arena.json` is the whole lair, so it has no `context.json`. She has two
  models, one on the ground (`onyxia.json`) and one in the air (`onyfly.json`).
- `3d/<boss>/*.json` (other files): boss and add models. `3d/map/`: textures used by `context.json`.
- `img/`: boss portraits, role icons and ability pictures.
- `manifest.json`: boss list, map pins (world east, north, up in yards) and ability name to picture.

Each room is centred on its map pin. Warcraft Logs positions are world east and north in hundredths
of a yard, so they line up with the rooms by translation alone (checked against all nine kills in
report mW4YDFdZvRC9jKhP: 92 to 100 percent of player samples fall on the room floor, except Amethrax,
where the raid fights past the detailed room and lands on `context.json` instead).

Onyxia's page gives no map pin. Her room is centred at world east 213.1, north -14: the guide's eight air-phase
hover spots then fall within a yard of where seven logged pulls put her (for example v2NMBYVqTcnrCA9f fight 4).

## Rebuilding

From the project root, with the guide page saved as `guide.html`:

    python -I scripts/wowf/fetch_wowf.py guide.html public/wowf
    python -I scripts/wowf/build_context.py guide.html public/wowf

For Onyxia, with her page saved as `onyxia.html`:

    python -I scripts/wowf/fetch_wowf.py onyxia.html public/wowf onyxias-lair

`build_context.py` downloads the 3 MB whole-raid map to cut the surroundings from it; delete
`public/wowf/3d/map/map.json` afterwards, the app does not use it.


The spell effects, weather and model poses in `src/replay/effects.ts` port the guide's procedural effect code (floor shader, spikes, projectiles, bursts, orbs, weather and poses) and its per-ability colours and radii.
