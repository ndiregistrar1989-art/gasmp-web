# GASMP Website — Agent Instructions

## Project identity
- Unified network site: the Netlify project `gasmp-network`
- Repository: https://github.com/ndiregistrar1989-art/gasmp-web
- Hosting target: Netlify, built from the `main` branch.
- Arena backend: existing Cloudflare Pages Worker at `https://cf8e68b4.rank-gasmp.pages.dev`.
- Arena database: existing Cloudflare D1 database `rank-gasmp-db` through the Worker binding.
- The separate source repository for Arena backend logic is `LSPTP-studio/rank`.

## Working rules
1. Keep the unified network and Arena experience visually consistent with the dark, lime, and violet GASMP identity.
2. Preserve working navigation, store catalogs, rank progression, model previews, guide content, player accounts, and Arena routes.
3. Keep `/arena` and `/arena/*` routed through `netlify/functions/arena.mts`; that function themes the existing Worker HTML.
4. Keep `/api/*` and `/overlay/*` routed to the existing Arena Worker unless a fully tested backend migration replaces them.
5. Do not change, reset, or recreate the Arena D1 database as part of a visual refresh.
6. Keep database schema changes versioned in ordered migrations in the repository responsible for that database.
7. Never commit API keys, Discord sync secrets, passwords, session secrets, or other credentials. Use managed platform secrets.
8. Validate links, asset paths, Netlify function routes, API proxy behavior, and mobile layouts after changes.
9. Do not claim a feature is live-tested unless it has actually been tested against a published deployment.

## Known source areas
- Unified network landing page and storefront navigation
- Survival rank ladder, supporter ranks, crates, cosmetics, guide and Discord support links
- Netlify function for the Arena UI and Netlify proxy routes for Arena API/overlays
- Existing Cloudflare Arena Worker and D1 database, maintained separately in `LSPTP-studio/rank`
- Recovered model/catalog source data and tutorial assets where present

## Deployment notes
- Build command: `mkdir -p dist && cp index.html app.js _headers dist/ && cp styles.css dist/`
- Publish directory: `dist`
- Netlify project must be public for players; do not enable team-login/SSO protection for the production site.
- Keep `.netlify/` in `.gitignore`.
- The Netlify hostname may require players to sign in again because browser cookies are host-scoped. Their existing accounts and progression remain in Cloudflare D1.
