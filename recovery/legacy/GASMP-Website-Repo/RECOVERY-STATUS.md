# GASMP recovery and storefront update

## Recovery source
This project was reconstructed from the retained GASMP NEXUS website archive and the uploaded ItemsAdder package. The Cloudflare Pages project and D1 database were independently verified to exist.

## Storefront changes
- Replaced the old store page with a centered, responsive dark-blue layout inspired by the supplied Aether screenshot.
- Added seven paid ranks with insignia art and PHP monthly/permanent price proposals retained from the recovered README.
- Added the nine grindable ranks in a separate progression section.
- Removed `/sethome` from all rank reward listings because the supplied rank archive contained obsolete home allowances and the current default allowance is five.
- Added ten crate/key pair cards with 3D-style isometric previews drawn from the supplied Minecraft model geometry.
- Added searchable cosmetics and furniture catalogs from `cosmetics.yml` (62 cosmetics + 34 furniture).
- Kept direct-purchase cosmetics separate from crate listings; no crate drop pools or item prices were fabricated.
- Changed the website sign-in UI and Pages Function to Discord only.

## Known blockers
- The ItemsAdder archive contains model JSON but no per-item texture PNGs; previews therefore render model geometry with a generated material palette, not the original in-game textures.
- Crate drop tables, crate prices, cosmetic prices and grindable rank reward/requirement tables are not included in the supplied files.
- Discord OAuth still requires `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in Cloudflare Pages Production (and Preview if used). The callback URI is `https://store-gasmp.pages.dev/api/auth/discord/callback`.
- This update has been prepared as source files and has not been deployed to the production Pages project.

## Validation
- `node --check js/main.js` passes.
- `node --check functions/api/[[path]].js` passes.
- Store data includes 7 paid ranks, 9 grindable ranks, 10 crates, 62 cosmetics and 34 furniture items.
