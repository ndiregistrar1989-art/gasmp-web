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


## Front-end redesign

The public homepage now uses the recovered GASMP Minecraft artwork and model previews with a violet / cyan visual system, animated sections, mobile navigation, optional interface tones, and per-device accent palettes. New tutorial content uses the archived join video and browser text-to-speech narration.

- Sign-in and registration use the existing Arena `/api/login` and `/api/register` endpoints; no second account store is created.
- Player profile and staff portal links lead to the existing protected Arena account and staff experiences.
- The floating GASMP Helper provides verified FAQ answers without any external key. To enable flexible AI responses, set `OPENAI_API_KEY` as a secret Netlify site environment variable with the **Functions** scope and redeploy. The key is only read inside `netlify/functions/assistant.mts`.
- The Netlify build publishes the recovered asset library from `recovery/legacy/GASMP-Website-Repo/assets`. It does not modify the Cloudflare Worker or D1 database.


## Multi-page GASMP site

The public site is now organized into dedicated pages rather than one long-scroll landing page:

- Home
- Play
- Ranks
- Store
- Tutorials
- Community
- Staff
- Profile

The first-visit welcome tour speaks after the visitor chooses **Start guided tour + voice**; the Tutorials page also has browser voice narration and archived video walkthroughs. Sign-in and registration are routed to the existing Arena `/api/login` and `/api/register` endpoints. The Profile page reads the authenticated `/api/me` response. The compact Helper answers greetings and common GASMP questions locally and can call the deployed assistant function for questions outside its FAQ.

Two original Minecraft-style scene images are included under `assets/`; the legacy Minecraft catalog, rank art, previews and tutorial videos remain in the recovered assets archive. Netlify publishes all top-level HTML pages and rewrites clean tab paths to their matching HTML files. The existing Arena Worker, API and overlay proxies, and Cloudflare D1 database remain unchanged.
