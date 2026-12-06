# GASMP Network — Fresh Website Rebuild

This rebuild replaces the previous visual system and front-end markup with a new warm-paper / forest-green visual identity.

## Preserved
- Cloudflare Pages Functions API in `functions/api/[[path]].js`
- Existing D1 binding and migrations
- Discord-only OAuth route (requires valid `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in Cloudflare)
- Existing GASMP logo, rank insignias, ItemsAdder model JSON, catalog data and server artwork

## New front-end
- `index.html`
- `css/site.css`
- `js/site.js`
- `assets/new-previews/`

## Product data
- 7 supporter ranks (6 with supplied monthly/permanent PHP prices; Sponsor requires staff pricing)
- 9 gameplay ranks
- 10 crate/key pairs
- 96 catalog entries

The earning tags are general progression categories, not exact requirements. Confirm actual thresholds and rewards against the live server configuration before publishing them as promises.

## Deploy
Use Cloudflare Pages Direct Upload from this directory. Keep the existing D1 database binding and environment secrets. Do not delete or recreate the D1 database.

The new build also includes the verified vote links, team directory and Discord support destination.
