# GASMP Network — Multi-page redesign

## Pages
- `index.html` — landing page
- `store.html` — store hub
- `ranks.html` — supporter and gameplay ranks
- `crates.html` — crate and matching-key previews
- `cosmetics.html` — searchable 96-item catalog
- `staff.html` — owner and development team
- `guide.html` — join instructions

## Appearance customization
The settings gear in the header opens a shared appearance drawer. Visitors can choose:
- Dark or light mode
- Six preset accent colors or any custom color
- Minecraft world background or clean gradient background

Preferences are saved in local browser storage and persist while navigating between pages on the same device/browser.

## Staff directory
- Owner: `carltzy3k`
- Developer / Web creator: `thommacide`
- Developer: `krammc`
- Developer: `arjot`

## Preserved
The existing Cloudflare Pages Functions, D1 migrations/configuration, GASMP images, rank icons, ItemsAdder model previews and 96-item catalog are retained from the prior package. Do not delete or recreate the D1 database.

## Deployment
This is a source bundle, not a live deployment. Upload the extracted folder as the Cloudflare Pages project output while retaining the existing Pages Functions, D1 binding and environment secrets. Do not deploy by uploading only the HTML files; include the full directory structure.

## Notes
The store displays the previously supplied PHP rank prices. Sponsor is marked “Ask staff” because no price was provided. Crate previews are visual model previews; no unverified reward odds or drop pools are claimed.

## Nexus upgrade (November 30, 2026)

See `NEXUS-CHANGELOG.md` for the full list of visual, model, sound, tutorial and QA changes. The edited videos and per-item artwork are under `assets/`. The separately packaged ItemsAdder model upgrade is distributed as `GASMP-ItemsAdder-Model-Upgrade.zip`.

### Deployment reminder
Upload the contents of this folder so that `index.html`, `css/`, `js/`, `assets/`, and `functions/` are at the Pages deployment root. Do not upload only the HTML files. This ZIP is a source package; it has not been deployed to Cloudflare Pages.
