# GASMP Network — Unified Netlify Website

The former public GASMP Network site and the separate GASMP Arena now share one redesigned entry point and a consistent visual system.

## Unified experience

- **Network overview:** survival server, Java join address, community and announcement links.
- **Progression:** the nine survival ranks (Newbie through Titan) and the competitive Arena ladder are shown as distinct systems.
- **Storefront:** seven supporter tiers plus crates, cosmetics, and furniture collections. Purchase details remain handled through official Discord tickets; no prices or automatic fulfilment are invented here.
- **Arena:** ranked matches, player profiles, MMR, career stars, leaderboards, seasons, lobbies, points shop, community, staff workflows, and overlays remain backed by the existing Arena Worker.

## Netlify hosting and backend continuity

The Netlify site uses this repository's `main` branch, build command `mkdir -p dist && cp index.html app.js _headers dist/ && cp styles.css dist/`, and publish directory `dist`.

- `/arena` and `/arena/*` are served through `netlify/functions/arena.mts`. The function proxies the Arena UI to `https://cf8e68b4.rank-gasmp.pages.dev` and injects the unified GASMP Arena theme into HTML responses.
- `/api/*` and `/overlay/*` remain same-origin Netlify proxy redirects to that same Worker, so Arena API calls, session cookies, and overlays continue to work under the Netlify hostname.
- The Worker continues using the existing Cloudflare D1 database `rank-gasmp-db`. This is a hosting and presentation bridge, not a completed database migration to Netlify.

Existing accounts, ranks, MMR, match history, points, inventory, staff queues, lobbies, and Discord outbox remain in that D1 database. On the new hostname, users may need to sign in again because browser cookies are scoped to hostnames; their database accounts and progress are not reset.

## Deploy setup

1. In Netlify, connect the public repository `ndiregistrar1989-art/gasmp-web`.
2. Set production branch to `main`, build command to the value above, and publish directory to `dist` (or allow the committed `netlify.toml` to supply these settings).
3. Ensure the project is publicly accessible for players; disable team-login/SSO protection on the public production site.
4. Keep `.netlify/` in `.gitignore`.
5. Verify the homepage, `/arena`, registration/login, a profile, and the API proxy on a deploy before attaching the final custom domain.

Do not remove the `/api/*` or `/overlay/*` proxy routes until the Arena API and its session handling have been migrated to a same-origin backend. Changing the Netlify hostname can require users to sign in again, but does not delete their existing Arena data. No production deploy or live end-to-end verification is claimed until Netlify publishes this repository.
