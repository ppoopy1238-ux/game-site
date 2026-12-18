# Sublevel — Raw Backend Export

This branch contains the server-side/backend components only. It intentionally excludes the site HTML, CSS, visual design, game files, thumbnails, and browser UI.

## Contents

- `google-apps-script/Proxy.gs` — Google Apps Script server-side proxy bridge. Includes the production authenticated browse/search bridge and the restricted diagnostic test helpers.
- `cloudflare/worker.js` — Cloudflare Worker backend: authentication/session handling, D1-backed accounts and settings, admin routes, search/browse proxy, game asset delivery, and the Durable Object chat endpoint/class.
- `wrangler.toml` — Wrangler deployment configuration, including the existing D1 binding and Durable Object binding.
- `cloudflare/durable-object-config.toml` — Durable Object configuration fragment for reference; the root Wrangler file already contains the corresponding binding.

## Important scope notes

- This is a backend-only export, not a standalone deployable website. It does not include the frontend that calls these endpoints.
- The Apps Script `Code.gs` file in the main site repository also contains HTML launcher/presentation code and an older game-asset proxy function. It is intentionally not copied here because it is not the clean production proxy module and it defines a function name that overlaps with the production bridge in `Proxy.gs`.
- Chat messages are in-memory only; they are not persisted to D1 or Durable Object storage.
- The Worker expects the existing D1 database named `sublevel-db`. Keep the configured database ID pointed at the existing database; do not create a replacement database.
- Preserve existing Cloudflare secrets and variables. Do not put passwords, API keys, session secrets, or tokens in this export or commit them to GitHub.

## Deploying

1. Add `backend/cloudflare/worker.js` to the Cloudflare Worker project, preserving the module export `SublevelChatRoom`.
2. Use the root `backend/wrangler.toml` as the deployment configuration, adjusting the `main` path if you move the Worker file outside this export layout.
3. Ensure the existing D1 database binding is named `DB`.
4. Ensure the Durable Object binding is named `CHAT_ROOM` and points to `SublevelChatRoom`.
5. Configure the existing Worker secrets/variables in Cloudflare; they are not included in source control.
6. Add `backend/google-apps-script/Proxy.gs` to the existing Apps Script project alongside its frontend-serving `Code.gs`. Do not replace the whole Apps Script project with this single file.
7. Deploy the Worker and Apps Script changes, then test sign-in, browse/search, admin settings, game delivery, and chat.

## Source

Exported from the `main` branch of `ppoopy1238-ux/game-site`.
