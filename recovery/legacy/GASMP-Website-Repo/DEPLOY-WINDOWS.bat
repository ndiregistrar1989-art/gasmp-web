@echo off
title GASMP NEXUS - Cloudflare Pages Deploy
echo GASMP NEXUS deployment
echo Make sure this terminal is inside the extracted project folder.
echo.
call npx wrangler login
if errorlevel 1 (
  echo Cloudflare login failed.
  pause
  exit /b 1
)
call npx wrangler pages deploy . --project-name store-gasmp
if errorlevel 1 (
  echo Deployment failed. Review the Wrangler error above.
  pause
  exit /b 1
)
echo.
echo Deployment command completed. Verify https://store-gasmp.pages.dev/api/health
pause
