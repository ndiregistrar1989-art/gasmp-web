# GASMP NEXUS — Chaotic Survival Website

## Current website update
- Seven supporter ranks in the Store, ordered from lowest to highest: DONATOR, VIP, VIP+, PREMIUM, DELUXE, ULTRA, SPONSOR.
- Sponsor is the top-priced supporter rank.
- GOD is intentionally omitted from the public website.
- The Store and Wiki contain the grindable gameplay ranks from the supplied rank reference: NEWBIE, MEMBER, PLAYER, MVP+, KING, ELITE, LEGEND, HERO, TITAN.
- Staff and creator/community titles are shown separately as assigned titles, not as purchasable or grindable ranks.
- No extra home slots are sold as rank benefits.
- Removed rank perks for `/ec`, `/feed`, `/extinguish`, `/nv`, `/hat`, `/backpack`, `/recipe`, `/heal`, `/trash`, and keep-inventory-on-death.
- Rank cards list supporter prefix and recognition only; `/sethome` is not a paid perk.
- Removed the Owner Developer Mode editor from Settings, its frontend JavaScript, and its `/api/admin/*` endpoints. Community login, comments, reactions, and the API health check remain.
- The existing D1 database is not deleted or reset. A previously created `site_content` table may remain unused; do not drop it as part of this website update.

## Draft store pricing

The old website price range was retained at the low and high ends, with two new mid-tier prices inserted to support the seven-rank ladder. Confirm these prices before accepting payments:

| Rank | Monthly | Permanent |
|---|---:|---:|
| Donator | ₱35 | ₱135 |
| VIP | ₱75 | ₱225 |
| VIP+ | ₱120 | ₱300 |
| Premium | ₱175 | ₱400 |
| Deluxe | ₱250 | ₱550 |
| Ultra | ₱350 | ₱750 |
| Sponsor | ₱500 | ₱900 |

Purchases continue to open a Discord ticket; checkout is not automated.

## Important server-side limitation

This archive is the website project. It does not contain the Minecraft server's LuckPerms export or home plugin configuration. This website does not claim to configure or sell `/sethome` limits. The actual default allowance and server permissions remain controlled by the Minecraft server configuration.

## Deployment

1. Extract the ZIP.
2. In the project root, run:

```bash
npx wrangler login
npx wrangler pages deploy . --project-name store-gasmp
```

3. Preserve the existing Production D1 binding named `DB` for the community login/comments system.
4. Configure these Discord OAuth secrets in Cloudflare Pages Production and Preview:
   - `DISCORD_CLIENT_ID`
   - `DISCORD_CLIENT_SECRET`
5. Keep `SITE_URL=https://store-gasmp.pages.dev` if it is configured for OAuth callbacks.
6. No `ADMIN_CODE` or `ADMIN_SESSION_SECRET` is required by this build.

The project still includes Cloudflare Pages Functions and `_routes.json` for the `/api/*` routes.

## Validation

- Store displays exactly seven paid rank tiers.
- No `GOD` rank is displayed.
- The Wiki lists nine grindable gameplay ranks and separates staff/community titles.
- No `/sethome` values are marketed as paid or grindable rank rewards.
- Removed command names and keep-inventory perks are absent from user-facing rank descriptions.
- Owner editor markup, JavaScript and admin API endpoints are removed.
- Community authentication and comments API routes are preserved.

## Storefront refresh (2026-11-29)
- Rebuilt the Store page with an Aether-inspired centered layout and electric-blue palette.
- Added paid supporter ranks and a separate grindable rank section.
- Removed all `/sethome` benefits from paid and grindable rank listings.
- Added ten crate/key listings and an isometric canvas model viewer based on supplied ItemsAdder JSON geometry.
- Added separate direct-purchase cosmetics and furniture catalogs generated from `cosmetics.yml`.
- Crate/cosmetic pricing and crate drop tables are not included in the supplied configuration; the website directs players to Discord rather than inventing prices or rewards.
- Discord is the only sign-in provider in the UI and Pages Function.


## Store update v2
- Replaced separate Cosmetics and Furniture navigation tabs with one combined Catalog tab and filters.
- Added client-side Three.js rendering for the supplied Minecraft Java item-model cuboids (crate/key, cosmetics, furniture).
- Added interactive drag-to-rotate previews and lightweight block-character previews for grindable ranks.
- Grind methods are explicitly marked as configurable routes; exact requirements must be set by GASMP staff before being advertised as final.
- Three.js is loaded from jsDelivr CDN (MIT licensed). Model JSON is served from this Pages project.


## Store update v3
- Added the missing SPONSOR paid-rank card. No price was invented; it directs players to Discord.
- Generated static isometric posters from supplied Minecraft model JSON so crate, key and catalog previews remain visible even if WebGL or the CDN is unavailable.
- Reworked the preview loader to dynamically import Three.js, retain static fallback art, and show interactive 3D where WebGL is available.
- Added generated block-character fallback art for the grindable-rank cards.

- Added rank-specific poster fallback images for all nine grindable ranks and a working crate/key search filter.
