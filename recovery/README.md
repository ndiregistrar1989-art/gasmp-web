# GASMP legacy archive

This folder preserves the previous multi-page GASMP website package for source recovery and asset reference.

The archive is restored under `legacy/GASMP-Website-Repo/` by the GitHub Actions workflow `.github/workflows/restore-legacy-assets.yml`. It includes the earlier site pages, CSS/JS, catalog models and SVGs, rank artwork, tutorial media, and ItemsAdder source data.

These legacy files are intentionally kept separate from the current unified production site. Netlify continues building the root-level project using the root `netlify.toml`; do not switch the production publish directory to this archive unless performing a deliberate migration.
