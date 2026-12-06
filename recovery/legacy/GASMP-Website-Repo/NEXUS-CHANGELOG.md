# GASMP Network — Nexus Upgrade

## Visual / UX
- Reworked the site theme with Oxanium display typography, Inter body text, richer navy/green palette, glass panels, improved card depth, glow accents, hover states and responsive crate/catalog layouts.
- Added a rotating typewriter line on the home page.
- Added first-visit 3-step onboarding that explains the world, how to join, and how to set a skin. Completion is stored in the visitor's browser.
- Added soft interface click/confirm/open/type/notification sounds, with a Settings switch. Audio starts only after user interaction and can be disabled.
- Added reduced-motion handling and scroll-reveal animations.
- Corrected the staff handle to `krammc`.

## Models / item artwork
- Added individual showcase SVGs for all 10 crates, all 10 matching keys, and all 96 cosmetics/furniture catalog entries. Crates use distinct theme emblems; each paired key has a readable ring/shaft/teeth silhouette with a matching motif.
- Replaced the repeated generic category preview mapping with per-item preview artwork.
- Separate ItemsAdder patch includes dedicated JSON model paths for all 96 catalog items and all 20 crates/keys. The models use vanilla Minecraft texture identifiers and generated cuboid geometry; no separate texture atlas or external texture pack is required. 54 nonstandard wing/tail rotations were normalized to 22.5° increments for older Java model-parser compatibility.
- Item IDs, names, lore, crate logic, and existing furniture behaviours are preserved in the ItemsAdder YAML.
- No reward pools or crate drop lists were invented or modified.

## Tutorials
- `assets/tutorials/gasmp-join-guide.mp4`: edited 1920×1080 recording with chapter captions and a corrected server-address panel. The old direct IP from the raw capture is obscured; the current hostname is shown as `gasmp.srein.fun`.
- `assets/tutorials/gasmp-skin-guide.mp4`: 27.9-second edited skin walkthrough using the uploaded SkinsRestorer page footage and step cards for PNG upload, Classic/Slim selection, command generation, and in-game application.
- `guide.html` contains copyable server IP and example command, links to the official SkinsRestorer upload page/docs, and a permission note for `skinsrestorer.command.set.url`.

## Audio source
- Button click, confirmation, panel appearance and toggle use SFXMint CC0 1.0 sounds (`ready-click-06`, `ready-success-06`, `ui-element-appear-06`, `ready-toggle-06`). Synthesized Web Audio fallbacks are included. The MP3 itself is referenced remotely rather than bundled.

## QA
- JavaScript syntax: `node --check js/site.js` passed.
- All 7 HTML pages have no missing local asset references or duplicate IDs. CSS parsed with no errors or missing URL assets.
- Catalog count: 96; generated catalog SVGs: 96.
- Crate SVGs: 10; key SVGs: 10.
- ItemsAdder YAML parses: 116 item entries.
- ItemsAdder model paths: 116/116 resolve to JSON model files; graphics/resource paths match.
- ItemsAdder JSON models: all 151 files are valid JSON; all element texture variables resolve; geometry vectors pass range checks; model rotation values use supported compatibility increments.
- All SVGs parse as XML.
- Join video: H.264, 1920×1080, 106.38 seconds.
- Skin video: H.264, 1280×720, 27.87 seconds.
- Browser automation was attempted, but the local Chromium runtime blocked both localhost and file URL navigation with `ERR_BLOCKED_BY_ADMINISTRATOR`; this package has not been claimed as browser-tested or deployed. A Minecraft client/server render test is still required before replacing the live ItemsAdder resource pack.
