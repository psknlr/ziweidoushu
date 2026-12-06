# ZiXi on Cloudflare — zixi.impf.ai

The Worker `zixi` serves the web app (`apps/web`) at <https://zixi.impf.ai> and passes its sign-in on to the
TaoChronos account console. It stores nothing: a person's data stays in the browser.

## What it does

| Request | Answered by |
|---|---|
| any file of the build (`/`, `/assets/…`, `/sw.js`, `/manifest.webmanifest`, the icons) | Cloudflare's static assets, directly, with the headers in `_headers`. No Worker request |
| `/auth/…`, `/account`, `/account/…` | the Worker, which passes the request to the console Worker `taochronos-console` over the service binding `CONSOLE` |
| `/index.html` | the Worker, with the entry page itself (see below) |
| anything else | 404 (the app has one page and routes by query, not by path). There is no `/api/…` here |

**Sign-in.** The console answers only requests of its own origin and keeps a session in host-only cookies, so the
page calls `/auth/…` on this origin and the Worker forwards it, the way TaoChronos's own site does. To the console go
`Content-Type`, `Accept`, `Origin`, `Sec-Fetch-*`, `User-Agent`, `Accept-Language`, the visitor's address and country
as Cloudflare set them, and of the cookies only `__Host-tcs` (session) and `__Host-tcb` (browser binding) — never
`Authorization`, never another cookie. Back come the status, the body, `Content-Type`, `Retry-After` and those two
cookies, with `Cache-Control: no-store`. Only `GET` and `POST`, bodies up to 64 KiB. If the console cannot be
reached: 503 with `Retry-After: 10`. Without the binding: 404 `{"error":"accounts_off"}`, and the site still serves.

**`/index.html`.** The app's service worker fetches `index.html` and keeps it as its offline page. Cloudflare's file
serving answers `/index.html` with a redirect to `/`, and a redirected response cannot be used as a page later (an
offline reload then fails). So this one name is routed to the Worker, which returns the page at `/` with status 200.

**The app's service worker must leave `/auth/…` and `/account…` to the network.** These answers are per person and
change at sign-in and sign-out; one kept in the service worker's cache would be served after the session ended.
`Cache-Control: no-store` does not prevent that: a service worker's cache does not read it.

## Files

| File | What |
|---|---|
| `wrangler.toml` | the Worker: its name, the hostname (a custom domain), the static assets and which paths run the Worker first |
| `src/worker.ts` | the Worker (tests: `test/worker.test.ts`, run with `npx vitest run cloud` from the repository root) |
| `_headers` | response headers of the static files: caching, the security headers, the Content-Security-Policy |
| `deploy.sh` | copies `_headers` into the build, adds the `CONSOLE` binding when the account has the console, deploys, checks the site |
| `check.sh` | asks the live site, the console and the relay which of the steps below are done; reads only, needs no token |
| `package.json`, `package-lock.json` | the exact wrangler the deploy runs (`npm ci --ignore-scripts`, then `npx --no`) |

## Deploying

`.github/workflows/deploy-zixi.yml` runs on every push to `main` and by hand (Actions → Deploy ZiXi → Run workflow;
a manual run deploys the branch it is run on). It tests the Worker, builds the app with `VITE_BASE=/`, and runs
`deploy.sh`.

It needs two repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | an API token of the account that holds the zone `impf.ai`, from the template **Edit Cloudflare Workers** (used here: Account · Workers Scripts · Edit, Account · Account Settings · Read, Zone `impf.ai` · Workers Routes · Edit). The token TaoChronos deploys with is enough |
| `CLOUDFLARE_ACCOUNT_ID` | that account's id |

Until both are set the job passes, skips the deploy, and says so in a warning and in its summary.

**The first deploy** creates the Worker `zixi` and its custom domain: Cloudflare adds the DNS record of
`zixi.impf.ai` and issues its certificate. This takes a few minutes; `deploy.sh` waits up to ten for the site to
answer. The name must have **no DNS record of your own** beforehand (Cloudflare → `impf.ai` → DNS → Records): with
one the deploy fails and says so — delete the record and run the workflow again.

`deploy.sh` then checks that the page is served by Cloudflare with its headers, that `/sw.js` and `/index.html`
answer 200, and — as warnings, not failures — that `/auth/me` reaches the console and that the console accepts this
origin.

## Sign-in: what TaoChronos must have first

Sign-in and the default model service work only once all of these are done on the TaoChronos side. None of them
blocks the site itself.

1. **The console is deployed** (Worker `taochronos-console`) before ZiXi is. `deploy.sh` binds it only if it exists;
   if it was missing, run this workflow again afterwards.
2. **The console accepts this origin**: `CONSOLE_ORIGIN` in TaoChronos's `cloud/console/wrangler.toml` lists
   `https://zixi.impf.ai`, and its Platform workflow has deployed that (it runs when the change reaches `main`).
   Otherwise every `POST /auth/…` here answers 403 `{"error":"origin"}`.
3. **Turnstile lists this hostname**: Cloudflare dashboard → Turnstile → the console's widget → Settings → Hostname
   management → Add hostname → `zixi.impf.ai` (or `impf.ai`, which covers every subdomain). A dashboard step; no
   workflow does it. Until then the widget on the sign-in form says *"Unable to connect to website"*, the browser
   console shows `[Cloudflare Turnstile] Error: 110200` (hostname not on the widget's list), the form says in words
   that the human check is not set up for this site, and nobody can sign in.
4. **The relay accepts this origin**: `ALLOWED_ORIGINS` in TaoChronos's `relay/wrangler.toml` lists it, deployed by
   its Relay workflow (it runs when the change reaches `main`).
5. **The edge rule accepts this origin**: `origins` in TaoChronos's `security/rules.yaml` lists it **and the rules
   have been applied** — Actions → security → Run workflow → `apply`. A push does not apply them. Until then
   Cloudflare blocks model calls from this site before they reach the relay, with a 403 page that carries no CORS
   headers: the browser reports a network error.

## Checking

`bash cloud/zixi/check.sh` asks the live services and prints, step by step, what is done and what is left (the
steps are those of [`docs/deploy-zixi.md`](../../docs/deploy-zixi.md), the owner's tutorial). By hand:

```bash
curl -sI https://zixi.impf.ai/ | grep -iE '^(HTTP|server|cache-control|content-security-policy)'
curl -s -o /dev/null -w '%{http_code}\n' https://zixi.impf.ai/index.html   # 200, not 307
curl -s -w ' %{http_code}\n' https://zixi.impf.ai/auth/me
#   {"error":"session",…} 401   the console answers (nobody is signed in)
#   {"error":"accounts_off"} 404   deployed without the console: step 1
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' \
  -d '{}' https://zixi.impf.ai/auth/pass
#   {"error":"session",…} 401   the console accepts this origin
#   {"error":"origin"} 403      step 2
curl -s https://zixi.impf.ai/auth/config   # "turnstile": the widget's site key, or null when Turnstile is off
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' \
  -d '{}' https://chat-api.impf.ai/v1/chat/completions
#   {"error":{…,"type":"sign_in"}} 401          the relay and the edge rule accept this origin
#   {"error":{…,"type":"forbidden_origin"}} 403  step 4
#   an HTML page, 403                            step 5
```

The Turnstile hostname (step 3) shows only in a browser: start a sign-in on the site.

Locally: `npm ci --ignore-scripts` here, build the app, then `npx wrangler dev` serves the build with these headers
on `http://localhost:8787` (no console is bound: `/auth/…` answers 404).

## The headers

`_headers` applies to the static files only; the Worker sets its own on what it answers. The entry page, the service
worker and the manifest are revalidated on every visit (`no-cache`); files under `/assets/` carry a content hash in
their names and are cached for a year.

The Content-Security-Policy allows the build's own script and stylesheet, images from this origin, `data:` and
`blob:`, connections to this origin, to the TaoChronos relay (`https://chat-api.impf.ai`) and to Open-Meteo
(`https://api.open-meteo.com`, `https://geocoding-api.open-meteo.com`) and to no other host,
the service worker and the manifest, and Cloudflare Turnstile (`https://challenges.cloudflare.com`, as script and
frame). It allows no inline or evaluated script, no injected `<style>`, no plugin, no `<base>`, no form posted
elsewhere, no framing of the site. The site answers with TaoChronos's default service only (it has no settings
for a model of one's own). The two Open-Meteo hosts serve the personal plan's optional live weather: nothing is
sent to them until a person switches live weather on, and then only the place name they typed and that place's
coordinates rounded to two decimals, without credentials or a referrer (`apps/web/src/lib/weather.ts`).
Open-Meteo's free service is for non-commercial use and its data is CC BY 4.0, credited where a reading is shown;
a commercial deployment needs their paid plan or another source, or the two hosts removed here, which leaves the
hand-described weather working. Cloudflare's Web Analytics
beacon, where the zone injects it, is refused by this policy as well: that shows as one "Refused to load the
script" line in the console and changes nothing for the visitor.

It was checked in Chromium against a real build, served both by a small static server applying these rules and by
`wrangler dev` (the Workers runtime, which parses this file): the page renders, clicking through every view
(every button and tab, with a chart cast) raises no policy violation, the service worker installs and controls the
page, an offline reload shows the app, and a Turnstile widget (Cloudflare's test site key) renders and returns a
token.
Each thing the policy is meant to refuse was tried and was refused. When the app starts loading something new — a
font, an image host, a frame — add it here first; the browser console names what was refused ("Refused to …").

## Things to know

- The zone's edge rules and settings (TaoChronos's `security/rules.yaml`) apply to this hostname as to every host
  of `impf.ai`: HTTPS only, and requests for paths that look like scanner probes are blocked before they reach the
  site — any path containing `/.` (except `/.well-known/`) or `wp-`, or ending in `.php`, `.bak`, `.sql`, `.old`
  and the like. Do not publish a file with such a name.
- The app's optional interpretation gateway (`/api/interpret`) is not part of this Worker. Give its address at build
  time with the repository variable `ZIWEI_GATEWAY_URL`, as for the GitHub Pages build.
- Sign-in mail and the passkey dialog are the console's: they carry the TaoChronos name, and the mail links to the
  console's own address.
