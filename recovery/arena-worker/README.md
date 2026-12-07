# GASMP Arena recovery package

This folder contains the recovered Arena Cloudflare Worker source from the original `LSPTP-studio/rank` repository, placed in the accessible `ndiregistrar1989-art/gasmp-web` repository.

## What's included

- `_worker.js`: original Arena Worker with a password-reset flow added.
- `migrations/0010_password_reset_otp.sql`: additive D1 migration for one-time reset codes, rate limits, and staff account suspension state.
- Staff player management now includes editing a player's username/email and suspending/restoring ordinary player accounts. Owner and staff accounts are protected from lower-privilege changes.

## Password reset flow

1. The login screen includes **Forgot your password?**
2. A user enters their registered email.
3. The Worker creates a cryptographically random six-digit OTP and sends it through Resend.
4. The OTP expires after 10 minutes, permits at most five verification attempts, and is single-use.
5. The new password is hashed with the existing Arena PBKDF2 password function.
6. All sessions for that user are invalidated after a successful reset.

The existing Staff → Player management panel also gains username/email editing and suspend/restore controls. Suspended users are blocked at login and their active sessions are revoked; restoring an account allows sign-in again.

The endpoint returns a generic message for unknown email addresses. OTP hashes are HMAC-SHA-256 keyed with the Resend API key, so the reset code is not stored in plaintext. Request throttles are 3 per hour per email and 10 per hour per source IP.

## Required Cloudflare configuration

Before enabling the new Worker build, configure these secrets on the **rank-gasmp Cloudflare Pages production environment**:

- `RESEND_API_KEY`: the Resend API key (never commit it or paste it into chat).

The sender is `GASMP <no-reply@mail.gasmp.srein.fun>`. The Resend domain must show **Verified** before production email delivery will work.

## Deployment safety

This is a recovered source package, not a live deployment. The original `rank-gasmp` Pages Worker and D1 database are still the production backend. Apply `migrations/0010_password_reset_otp.sql` to the existing `rank-gasmp-db` database before deploying this Worker version. Do not run this migration against the unrelated `gasmp-community` database.

Deploy only after the Resend sender domain is verified and `RESEND_API_KEY` is set. Test with a dedicated test account: request code, verify invalid/expired/used codes fail, reset password, confirm old sessions are rejected, edit a test account's username/email, suspend it, confirm login is blocked, restore it, and confirm rank/MMR/stars/points/matches are unchanged.


## Activation status (2026-12-07)

- Production Pages deployment: `65b05146-20ef-42d8-b19c-f4fad4e3e459` (`https://65b05146.rank-gasmp.pages.dev`), deployment stage reported `success`.
- The live `rank-gasmp-db` database has the three additive tables from migration 0010.
- Netlify proxy source files now target this deployment URL. The Netlify account skipped the automatic deploy because its account credit usage was exceeded, so the unified Netlify site has not picked up those proxy changes yet.
- Production Pages environment currently has no `RESEND_API_KEY`; password-reset email delivery remains disabled until a Resend API key is added and `mail.gasmp.srein.fun` is verified.
