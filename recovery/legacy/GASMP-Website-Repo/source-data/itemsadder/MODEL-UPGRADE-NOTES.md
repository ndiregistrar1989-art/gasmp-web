# GASMP ItemsAdder 4.x — Model Upgrade

This patch replaces shared cosmetic silhouettes and low-detail crate/key placeholders with dedicated model paths for every store item.

- 96 catalog cosmetics/furniture entries each receive their own JSON model file.
- 10 crates and 10 matching keys receive separate geometry and theme-specific motifs; keys use a ring/shaft/teeth silhouette.
- Crate/key geometry uses theme materials and emblems (leaf, ember, crown, feather, gear, star, astral, frost or obsidian details).
- All model textures are vanilla Minecraft texture identifiers; there are no new custom PNG texture dependencies.
- Model element rotations use 22.5° increments for older Java model-parser compatibility.
- Existing item IDs, names, lore, furniture behaviours and crate logic are retained. No crate reward pools are created or modified.

**Deployment:** back up the current ItemsAdder namespace, copy the included `itemsadder/contents/gasmp` folder into `plugins/ItemsAdder/contents/`, run `/iareload` and `/iazip`, then test representative hats, wings, furniture, keys and placed crates in a staging world before replacing the live pack.

Static validation: all 116 YAML model paths resolve, all 151 model JSON files parse, texture variables resolve, and element bounds/rotation checks pass. This is not a substitute for a live Minecraft render check.
