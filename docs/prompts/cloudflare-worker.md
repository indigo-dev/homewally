# AI Agent Setup Prompt: Cloudflare ICS Proxy Worker

Copy the prompt below into your AI coding agent (e.g. Antigravity, Claude Code, Codex, Cursor, GitHub Copilot) inside your cloned HomeWally repository — or simply tell your agent:

> Follow the setup instructions in `docs/prompts/cloudflare-worker.md`.

---

```text
Please set up and deploy my personal Cloudflare Worker ICS proxy for HomeWally using the files already in this repository (`worker/worker.js` and `worker/wrangler.toml`).

Context:
- HomeWally's web app / PWA needs this small Cloudflare Worker only because browsers block direct cross-origin fetches (CORS) to Google, Outlook/Microsoft 365, and iCloud `.ics` calendar subscription links.
- The worker stores nothing, writes no logs (`[observability] enabled = false`), receives the secret calendar link in a POST body (never in the URL), and runs on Cloudflare's free Workers tier.
- The Android app does NOT need this worker (it fetches ICS feeds natively).

Please guide me and execute these steps:

1. Read `worker/wrangler.toml` and `worker/worker.js` to understand the current configuration.
2. Ask me for:
   - The origin URL where my HomeWally web app is hosted (for example `https://<my-github-username>.github.io` or my custom domain — origin only, without path or trailing slash).
   - Optionally, whether I want to keep `ALLOWED_HOSTS = "*"` (any HTTPS calendar host) or restrict it to specific providers (e.g. `calendar.google.com, outlook.live.com, outlook.office365.com, *.icloud.com`).
   - Optionally, a custom Worker name if I don't want the default `homewally-ics-proxy`.
3. Update `worker/wrangler.toml`:
   - Set `ALLOWED_ORIGINS` to my HomeWally origin.
   - Set `ALLOWED_HOSTS` (and `name` if requested).
   - Ensure `[observability]` remains `enabled = false` and never write any secret key into `wrangler.toml`.
4. Check if Wrangler is authenticated (`npx wrangler@4 whoami`). If not, run `npx wrangler@4 login` and pause so I can sign in to my free Cloudflare account in the browser.
5. Deploy the worker using `npm run worker:deploy` and record the deployed `https://<worker-name>.<subdomain>.workers.dev` URL.
6. Generate a strong random access key (at least 32 URL-safe characters) and configure it as a Cloudflare secret via:
   `npx wrangler@4 secret put ACCESS_KEY --config worker/wrangler.toml`
   Do NOT commit the access key to git or write it into any tracked file.
7. Verify the live worker with two `GET` requests:
   - Without `X-Access-Key`: confirm `service` is `"homewally-ics-proxy"`, `keyRequired` is `true`, and `keyOk` is `false`.
   - With `X-Access-Key: <generated-key>`: confirm `keyRequired` is `true` and `keyOk` is `true`.
8. Give me a clear final summary with:
   - My Worker URL
   - My generated Access Key (to paste once into HomeWally under **Settings → Calendars → Proxy**, then click **Save & test**)
   - A quick reminder to keep the access key private and not commit it to the repository.
```
