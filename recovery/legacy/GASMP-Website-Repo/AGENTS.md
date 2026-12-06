# AI Agent Instructions — GASMP Website

This repository contains the GASMP main website/store source for `store-gasmp.pages.dev`.

## Instructions for GPT-6.2 Astra and other coding agents
- Read `README.md`, `README-REBUILD.md`, `README-MULTIPAGE.md`, `RECOVERY-STATUS.md`, and `QA-REPORT.json` before changing code (some files may be absent in a given snapshot; do not assume missing files exist).
- Preserve the existing Cloudflare Pages architecture and routing. Review `wrangler.toml`, `_routes.json`, `_headers`, `functions/`, `migrations/`, and `INSTALL-ORDER.txt` before modifying backend behavior.
- Keep the current visual identity, page structure, asset paths, catalog data, and mobile responsiveness unless the task explicitly requests a redesign.
- Do not replace real project data with mock data. Do not remove existing pages or API routes without checking their callers.
- Treat all credentials, tokens, signing keys, and webhook secrets as sensitive. Never commit secrets. Use Cloudflare Pages environment variables/secrets and document required variable names without values.
- Do not claim deployment, database migration, or live API success unless it has actually been tested against the target environment.
- For database changes, add an ordered migration under `migrations/` and update the setup documentation.
- Before finishing, inspect the diff, check links/asset references, and run the available validation steps documented by the project.

## Project boundaries
- Main website/store: `store-gasmp.pages.dev`.
- The separate ranking platform is maintained in the existing `LSPTP-studio/rank` repository. Do not merge or overwrite that project from this repository.
