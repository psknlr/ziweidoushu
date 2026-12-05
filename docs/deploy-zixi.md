# Putting ZiXi on zixi.impf.ai

The site is a Cloudflare Worker named `zixi` that serves the built web app and forwards sign-in to the TaoChronos
account console. Everything about the Worker itself (what it forwards, its headers, how to check it by hand) is in
[`cloud/zixi/README.md`](../cloud/zixi/README.md). This page is the checklist for the person who owns the
Cloudflare account and the two repositories.

The code cannot do these steps for you: they need your Cloudflare account, your repository secrets, and a change in
the TaoChronos repository.

## 1. Let the workflow deploy (this repository)

`.github/workflows/deploy-zixi.yml` runs on every push to `main`. Until it has credentials it builds, skips the
deploy, and says so in a warning.

1. Repository → Settings → Secrets and variables → Actions → **New repository secret**, twice:

   | Secret | Value |
   |---|---|
   | `CLOUDFLARE_API_TOKEN` | A token for the account that holds the zone `impf.ai`, from the template **Edit Cloudflare Workers**. The token TaoChronos deploys with is enough |
   | `CLOUDFLARE_ACCOUNT_ID` | That account's id |

2. Check that `zixi` has **no DNS record of your own** in the zone `impf.ai` (Cloudflare → `impf.ai` → DNS →
   Records). The first deploy creates the record and the certificate itself; an existing record makes it fail.
3. Actions → **Deploy ZiXi** → Run workflow (or push to `main`). The first deploy takes a few minutes; the script
   waits for the site to answer and checks it.

After this the site works. People can use every feature with a model endpoint of their own. Sign-in and the
TaoChronos model service need the next section.

## 2. Let TaoChronos accept the new site (TaoChronos repository)

Four places in `psknlr/taochronos` must name `https://zixi.impf.ai`. The first three are one small commit; a
prepared version of it exists on the local branch `claude/allow-zixi-origin` of the session that built this
release, and it has **not** been pushed.

| Where | Change | Takes effect |
|---|---|---|
| `cloud/console/wrangler.toml` | add the origin to `CONSOLE_ORIGIN` | when the change reaches `main` (Platform workflow) |
| `relay/wrangler.toml` | add the origin to `ALLOWED_ORIGINS` | when the change reaches `main` (Relay workflow) |
| `security/rules.yaml` | add the origin to `origins` | **only after** Actions → security → Run workflow → `apply` |
| Cloudflare dashboard → Turnstile → the console's widget → Hostname management | add `zixi.impf.ai` | at once |

What each missing step looks like:

| Symptom on zixi.impf.ai | Missing |
|---|---|
| You → Account says the site has no accounts | The console Worker did not exist when ZiXi was deployed: run Deploy ZiXi again |
| "This site is not yet allowed to use TaoChronos accounts" | `CONSOLE_ORIGIN` |
| "The human check did not pass" on every attempt | The Turnstile hostname |
| Signed in, but the model "could not be reached" | The edge rule has not been applied (`security` → `apply`), or `ALLOWED_ORIGINS` |

## 3. Check

```bash
curl -sI https://zixi.impf.ai/ | grep -iE '^(HTTP|server|content-security-policy)'
```

```bash
curl -s -w ' %{http_code}\n' https://zixi.impf.ai/auth/me
```

The second should answer `{"error":"session",…} 401` (the console is reached and nobody is signed in). Then open
the site, go to You, sign in, and ask a question in Chat. More checks are in `cloud/zixi/README.md`.

## What stays as it was

- GitHub Pages keeps deploying from `main` as before. That copy has no account service; it does not ask for one.
- The Android and iOS builds are unchanged in how they are built and signed. They contain the new version of the
  app and use a model endpoint the person configures.
- Nothing is stored on the server. The Worker keeps no data; profiles, logs, memory and conversations stay in the
  browser.
