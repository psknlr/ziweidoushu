# Putting ZiXi on zixi.impf.ai: a step-by-step tutorial

[中文版](deploy-zixi.zh.md)

When every step here is done:

- <https://zixi.impf.ai> serves the app;
- people sign in there with their TaoChronos account (the one they use on chat.impf.ai);
- Chat answers through the TaoChronos model service, with no API key to enter.

**Time:** about 15 minutes, once. **You need** owner access to three things: the Cloudflare account that holds the
domain `impf.ai`, the repository `psknlr/ziweidoushu`, and the repository `psknlr/TaoChronos`. Everything is done in
a browser. The few commands shown are optional checks.

| Part | What it does | Where you work |
|---|---|---|
| [1](#part-1-put-the-site-online) | Puts the site online | Cloudflare, and this repository's settings |
| [2](#part-2-let-taochronos-accept-the-site) | Lets TaoChronos accept sign-in and model calls from the site | The TaoChronos repository, and Cloudflare |
| [3](#part-3-test-it) | Tests the result | A browser |
| [4](#part-4-afterwards) | Updating, rolling back, changing the token | — |

Part 1 and Part 2 do not depend on each other; do them in either order.

## How the pieces fit

```
your browser
  │
  └─ https://zixi.impf.ai ───────────▶ Cloudflare Worker "zixi" (this repository, cloud/zixi)
                                        ├─ the app's files: served as they are
                                        ├─ /auth/…  ─────▶ Worker "taochronos-console" (TaoChronos: accounts)
                                        ├─ /api/me/… ────▶ a signed-in person's conversation history (kept by "zixi")
                                        ├─ /api/promo… ──▶ the person's questions a day and invitations (kept by "zixi")
                                        └─ /api/chat ────▶ counted, then ▶ Worker "taochronos-relay" (TaoChronos) ──▶ the model
```

The page talks to `zixi.impf.ai` only. A question goes to the Worker, which counts it against the person's questions
for the day — 3 a day, and 2 more a day for the rest of the month for each new person who joins through their
invitation link ([`cloud/zixi/README.md`](../cloud/zixi/README.md#questions-a-day-and-invitations)) — and passes it
on to the relay over a service binding, or through `chat-api.impf.ai` when the relay is not in the same Cloudflare
account.

The Worker `zixi` keeps two kinds of data: those counts with the invitations (in one store for everyone), and the
conversation history of a signed-in person who chose to keep it in their account (they are asked with their first question, and can opt out then or later under **You** →
**Settings**). Each person's history is in a database of its own, on the Cloudflare account that runs the Worker.
Profiles, food logs, memory, saved charts and settings stay in the browser, and so do the conversations of anyone
who opted out or is not signed in.

## See what is left, at any time

This script asks the live services and prints which steps are done. It reads only and needs no token.

```bash
bash cloud/zixi/check.sh
```

Without a copy of the repository:

```bash
curl -fsSL https://raw.githubusercontent.com/psknlr/ziweidoushu/main/cloud/zixi/check.sh | bash
```

Example, before anything is done:

```
ZiXi on https://zixi.impf.ai
  TO DO   1  the site does not answer: it is not deployed yet
          -> Part 1: add the two repository secrets, then run the workflow Deploy ZiXi
  look    2  sign-in requests on the site reach the account console
          -> can be checked only once the site is deployed (step 1)
  TO DO   3  the account console refuses sign-in from this site
          -> Part 2, step 1: the TaoChronos change must be on main, and its workflow 'platform' must have run
  TO DO   4  Cloudflare's edge rule stops model calls from this site before they reach the model service
          -> Part 2, step 2: TaoChronos -> Actions -> security -> Run workflow -> apply
  look    5  the human check (Turnstile) is on, and this script cannot read its list of hostnames
          -> Part 2, step 3: the widget must list impf.ai or zixi.impf.ai. The real test is to start a sign-in on the site
  look    6  conversation history kept in a person's account
          -> can be checked only once the site is deployed (step 1)
```

---

## Part 1: Put the site online

The workflow **Deploy ZiXi** (`.github/workflows/deploy-zixi.yml`) builds the app and deploys it to Cloudflare. It
runs on every push to `main`. It needs two values that only you can give it, stored as repository secrets. Until
both are there it builds, skips the deploy, and shows the warning *"ZiXi is not deployed until the repository
secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are set"*.

### Step 1. Create a Cloudflare API token

If you kept the token that TaoChronos deploys with (in a password manager, for example), you can use it again and
go to step 2. GitHub never shows a saved secret again, so it cannot be copied out of the TaoChronos repository.

1. Sign in at <https://dash.cloudflare.com>. Click the profile icon (top right) → **My Profile** → **API Tokens**,
   or open <https://dash.cloudflare.com/profile/api-tokens> directly.
   An account-level token works as well: **Manage Account** → **Account API Tokens**; the rest is the same.
2. Click **Create Token**. In the list of templates find **Edit Cloudflare Workers** and click **Use template**.
3. Leave **Permissions** as the template has them. The deploy uses three of them: Account · *Workers Scripts: Edit*,
   Account · *Account Settings: Read*, Zone · *Workers Routes: Edit*.
4. Set the resources. This is the step most often missed:
   - **Account Resources**: `Include` → the account that holds `impf.ai`.
   - **Zone Resources**: `Include` → `Specific zone` → `impf.ai`. The hostname `zixi.impf.ai` belongs to this zone;
     without it the deploy cannot attach the hostname.
   - **Client IP Address Filtering**: leave empty. GitHub's build machines have no fixed address.
   - **TTL**: may stay empty (no end date). If you set an end date, replace the token before that day
     ([Part 4](#changing-the-token)).
5. Optional: click the pencil next to the token's name and call it `zixi (GitHub Actions)`.
6. Click **Continue to summary**. Check that both the account and `impf.ai` are listed. Click **Create Token**.
7. Copy the token now. **It is shown only once.** If you lose it, delete it and create another.

Treat the token like a password: do not put it in a chat, an issue, a commit or a screenshot. It goes into one
place only, the secret in step 3.

### Step 2. Copy the Cloudflare account id

Any one of these:

- left menu **Workers & Pages** → **Account Details** (right side) → copy button next to **Account ID**;
- press `Ctrl + K` (`⌘ + K` on a Mac), type `Copy account ID`, press Enter;
- **Domains** → `impf.ai` → **Overview** → section **API** near the bottom.

It is 32 characters, digits and the letters a–f. It is not a secret, and there is no need to publish it.

### Step 3. Save both as repository secrets

1. Open <https://github.com/psknlr/ziweidoushu/settings/secrets/actions>
   (the repository → **Settings** → **Secrets and variables** → **Actions**).
2. On the tab **Secrets**, click **New repository secret**.
3. **Name**: `CLOUDFLARE_API_TOKEN` (capitals, exactly). **Secret**: paste the token. Click **Add secret**.
4. Click **New repository secret** again. **Name**: `CLOUDFLARE_ACCOUNT_ID`. **Secret**: paste the account id.
   Click **Add secret**.
5. The list **Repository secrets** now shows the two names with the time they were updated. The values are never
   shown again; that is normal.

Take care that they are *repository secrets*: not variables, not environment secrets, not Dependabot or Codespaces
secrets. A space or line break pasted before or after a value makes it wrong.

### Step 4. Check that the name `zixi` is free

1. Cloudflare dashboard → `impf.ai` → **DNS** → **Records**.
2. Type `zixi` in the search box.
3. There must be **no record** named `zixi` (of type A, AAAA or CNAME). If you created one earlier, delete it.

The first deploy creates the DNS record and the certificate itself. Cloudflare refuses to do that on a name that
already has a record of your own.

### Step 5. Run the deploy

1. Open <https://github.com/psknlr/ziweidoushu/actions/workflows/deploy-zixi.yml>.
2. Click **Run workflow** (right side), leave the branch on `main`, click the green **Run workflow**.
3. After a few seconds a new run appears at the top of the list. Click it, then click the job **deploy**.
4. Wait. A normal run takes about two minutes. The **first** one can take up to fifteen: Cloudflare creates the
   DNS record and the certificate, and the script waits for the site to answer (up to ten minutes).
5. A green check mark means the site was deployed and checked. Open the step **Deploy the Worker (zixi.impf.ai)…**
   and look for these four lines in its log:

   ```
   sign-in: taochronos-console
   https://zixi.impf.ai: the page, its headers and its service worker served by Cloudflare
   https://zixi.impf.ai: sign-in through the console, which accepts this origin
   https://zixi.impf.ai: conversation history is kept for signed-in people (it asks for a sign-in)
   ```

   The deploy also creates what the history needs, by itself: a Durable Object class named `UserHistory` (one
   SQLite database per person) and a rate limit. There is nothing to set up in the dashboard for either.

6. Open <https://zixi.impf.ai>. The app is there.

Yellow warnings in that step do not stop the deploy. Each one names a step that is still open:

| Warning | Meaning | What to do |
|---|---|---|
| `ZiXi is not deployed until the repository secrets … are set` | The workflow did not find both secrets | Step 3: the names, and that they are repository secrets |
| `no sign-in on zixi.impf.ai: the account's console Worker (taochronos-console) is not there or the token may not read it (the API answered …)` | The site is online without sign-in. `404`: this account has no console Worker. `401` or `403`: the token or the account id is wrong | Correct the secret, or deploy the TaoChronos console, then run the workflow again |
| `the console does not accept https://zixi.impf.ai as an origin yet` | Sign-in will be refused until TaoChronos lists the site | [Part 2](#part-2-let-taochronos-accept-the-site), step 1 |

From now on every push to `main` deploys the site by itself.

---

## Part 2: Let TaoChronos accept the site

TaoChronos keeps four lists of the websites it serves. A site that is on none of them can show its pages, and
nobody can sign in or get an answer from the model.

| Guard | What it protects | The list | How a change goes live |
|---|---|---|---|
| Account console | Sign-in | `CONSOLE_ORIGIN` in `cloud/console/wrangler.toml` | By itself: the workflow **platform** runs when the change reaches `main` |
| Relay | Model calls | `ALLOWED_ORIGINS` in `relay/wrangler.toml` | By itself: the workflow **relay** runs when the change reaches `main` |
| Cloudflare edge rule | Model calls, before they reach the relay | `origins` in `security/rules.yaml` | **By hand**: the workflow **security**, action `apply` (step 2) |
| Turnstile widget | The human check at sign-in | Hostnames, in the Cloudflare dashboard | **By hand**, in the dashboard (step 3) |

### Step 1. The change in the repository

This is done: [psknlr/TaoChronos#124](https://github.com/psknlr/TaoChronos/pull/124) adds `https://zixi.impf.ai`
to the first three lists and is merged into `main`. Merging it started the workflows **platform** and **relay**,
which deploy the console and the relay with the new lists.

To confirm, open <https://github.com/psknlr/TaoChronos/actions> and look at the latest runs of **platform** and
**relay**: both should be green. Or ask the console itself:

```bash
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' -d '{}' https://console.impf.ai/auth/pass
```

`{"error":"session",…} 401` means the console accepts the site (it only says that nobody is signed in).
`{"error":"origin"} 403` means the new list is not deployed yet: see the **platform** run.

### Step 2. Apply the edge rule

A push does not change Cloudflare's edge rules. They are written only when you ask for it.

1. Open <https://github.com/psknlr/TaoChronos/actions/workflows/security.yml>.
2. Click **Run workflow**. Branch `main`, **action**: `plan`. Click **Run workflow**.
   `plan` writes nothing. It prints what `apply` would change.
3. Open the run → job **edge** → the step that starts with *The rules as code against the zone*. You should see
   one changed rule, the one that names the sites allowed to call the model:

   ```
   ~ tc-relay-origin: changed (expression)
   ```

   and at the end `nothing written (plan); run with apply to write`. If it lists changes you do not recognise,
   read them before going on: `apply` writes everything the plan shows.
4. Click **Run workflow** again, this time with **action**: `apply`. In the log the rules now end with `written`.

The workflow needs the TaoChronos repository secret `CLOUDFLARE_SECURITY_TOKEN`. It is there if you have applied
the rules before. If the run fails with *"the repository secret CLOUDFLARE_SECURITY_TOKEN is not set"*, follow
TaoChronos's `security/README.md`; this is a different token from the deploy token of Part 1.

Until this step is done, a signed-in person who asks a question on zixi.impf.ai sees *"The TaoChronos model
service could not be reached."* Cloudflare stops the call before it reaches the relay.

### Step 3. Add the hostname to Turnstile

Turnstile is the human check shown at sign-in. A widget works only on the hostnames in its list.

1. Cloudflare dashboard → **Turnstile** (left menu).
2. Select the widget the console uses. Its **Sitekey** is the value of `turnstile` shown at
   <https://console.impf.ai/auth/config>.
3. Open **Settings** and find **Hostname Management**.
4. Read the list:
   - If it contains `impf.ai`, there is nothing to do: a hostname covers all its subdomains.
   - If it contains only longer names (`console.impf.ai`, `chat.impf.ai`), click **Add Hostnames**, enter
     `zixi.impf.ai` (no `https://`, no path), and click **Add**.

The change works at once. Until it is done, nobody can sign in on zixi.impf.ai: the box of the human check on
the sign-in form says *"Unable to connect to website"*, the form says *"The human check is not set up for this
site yet (Turnstile error 110200: this hostname is not on the widget's list)"*, and the browser console shows
`[Cloudflare Turnstile] Error: 110200`.

---

## Part 3: Test it

1. Run the check from the top of this page. Steps 1 to 4 and step 6 should say `done`.
2. Open <https://zixi.impf.ai> in a private window (so that nothing is remembered from before).
3. Go to **You**. The card **Account** offers sign-in. Sign in with your TaoChronos account: password, a code sent
   by email, or a passkey. The card then says *"Signed in with your TaoChronos account"* and *"ZiXi answers with
   TaoChronos · Tao-R1"*. There is nothing else to set up: on this site **You** → **Settings** has no "AI channel"
   section, and Tao-R1 is the only model.
4. Go to **Chat** and ask a question. The first time, ZiXi asks *"Keep your conversation history in your
   account?"*. Choose **Keep in my account** (the other answer, **Opt out: this device only**, sends the question
   just the same and uploads nothing). The answer should appear word by word, and a few seconds later the bottom of
   the conversation list says *"In sync with your account"*.
5. Open the site in a second private window or another browser, sign in with the same account, and choose **Keep
   in my account** in the conversation list. The conversation from step 4 appears there.
6. **You** → **Settings** → **Conversation history** has the same choice as a switch, **Sync now**, and **Delete
   history from my account**.
7. In **You** → **Account**, click **Sign out**. The card offers sign-in again.
8. On a phone: open the site and add it to the home screen (the browser's *Install app* or *Add to Home Screen*).
   It opens like an app and works offline, except for answers from the model.

The same checks by hand, without the script:

```bash
curl -sI https://zixi.impf.ai/ | grep -iE '^(HTTP|server|content-security-policy)'
```

```bash
curl -s -w ' %{http_code}\n' https://zixi.impf.ai/auth/me
```

```bash
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' -d '{}' https://chat-api.impf.ai/v1/chat/completions
```

The first shows `HTTP/2 200`, `server: cloudflare` and a `content-security-policy` line. The second answers
`{"error":"session",…} 401`: the console is reached and nobody is signed in. The third answers
`{"error":{…,"type":"sign_in"}} 401`: the edge rule and the relay accept the site and ask for an account. More
checks are in [`cloud/zixi/README.md`](../cloud/zixi/README.md).

---

## Part 4: Afterwards

### Updating the site

Merge a change into `main`. **Deploy ZiXi** runs by itself and the new version is online a few minutes later.
People who have the site open see a notice that a new version is ready and choose when to switch to it.

To deploy by hand: Actions → **Deploy ZiXi** → **Run workflow**. A manual run deploys the branch you choose **to
the real site**, so leave it on `main` unless you mean to publish another branch.

### Going back to an earlier version

Cloudflare dashboard → **Workers & Pages** → `zixi` → **Deployments** → the three dots next to an earlier version
→ **Rollback**. This takes effect in seconds. The next deploy from `main` replaces it again, so also revert the
change in the repository.

### Changing the token

Create a new token (Part 1, step 1) → update the secret `CLOUDFLARE_API_TOKEN` (the pencil next to its name) →
run **Deploy ZiXi** → when it is green, delete the old token in Cloudflare.

### Taking the site down

Cloudflare dashboard → **Workers & Pages** → `zixi` → **Settings** → **Domains & Routes** → remove
`zixi.impf.ai`. The site stops answering. To keep it from coming back with the next push, also remove the two
repository secrets, or the workflow file.

### What it costs

Cloudflare does not charge for requests to a Worker's static files, and almost every request to ZiXi is one. Only
sign-in calls (`/auth/…`), `/index.html` and the history exchanges of signed-in people (`/api/me/…`) run the
Worker and count against the plan's request limit. A history exchange also runs that person's Durable Object, and
the history kept takes Durable Object storage; both count against the plan's limits for Durable Objects. One
account's history is limited to 2,000 conversations and 64 MiB, and one conversation to 2 MiB.

### Where a person's conversation history is

In the Durable Object class `UserHistory` of the Worker `zixi` (Cloudflare dashboard → **Workers & Pages** →
`zixi` → **Durable Objects**): one object per person, named after their account id, each with its own SQLite
database. It holds the conversations a person chose to keep (their questions, the answers and thinking, and the
chart or plan details attached to a question), and for a deleted conversation its id and the time of deletion
for 180 days, so that the person's other devices delete it too. It is not end-to-end encrypted: whoever
administers the Cloudflare account can read it. A person deletes it under **You** → **Settings** → **Delete
history from my account**. Deleting the TaoChronos account does not delete it: ZiXi is not told about that, so
the history should be deleted in ZiXi first. Removing the Worker, or its Durable Object class, deletes
everybody's.

### What stays as it was

- **GitHub Pages** (<https://psknlr.github.io/ziweidoushu/>) is deployed by its own workflow, **Deploy Pages**,
  on every push to `main`. That copy has no accounts and does not ask for one.
  GitHub's Pages service sometimes refuses a deployment a few seconds after creating it, with *"Deployment
  failed, try again later"*. The build is not at fault. The workflow tries three times by itself. If all three
  fail, open the run and click **Re-run failed jobs**. If it still fails hours later: repository → **Settings** →
  **Pages** → **Build and deployment** → set **Source** to *Deploy from a branch*, then back to *GitHub Actions*,
  and re-run. If that does not help either, send the address of the failed run to GitHub Support.
- **The Android and iOS apps** are built as before. They cannot sign in to TaoChronos, so they use a model
  endpoint the person sets up under You → Settings. Only zixi.impf.ai answers with Tao-R1, and it has no such
  settings.

---

## When something goes wrong

In the workflow **Deploy ZiXi**:

| What you see | Cause | What to do |
|---|---|---|
| Green run, the summary says *ZiXi was built, not deployed* | At least one of the two secrets is missing | Part 1, step 3 |
| The deploy step fails with an error about authentication, authorisation or permission | The token is wrong, expired, or lacks a permission or a resource; or the account id belongs to another account | Create the token again from the template, with the account and the zone `impf.ai` included (Part 1, step 1); check the account id |
| `zixi.impf.ai already has a DNS record of the account's own…` | A record named `zixi` existed before the deploy | Delete the record (Part 1, step 4) and run the workflow again. The Worker is uploaded; only its hostname is missing |
| `https://zixi.impf.ai is not served by Cloudflare after 10 minutes` | The DNS record or the certificate is not ready | Cloudflare → `impf.ai` → **SSL/TLS** → **Edge Certificates**: wait until the certificate for `zixi.impf.ai` is active, then run the workflow again |
| `the page carries no Content-Security-Policy` or `… answers 307, not 200` | The deploy is incomplete | Run the workflow again; if it repeats, see `cloud/zixi/README.md` |

On the site:

| What you see | Cause | What to do |
|---|---|---|
| The browser cannot find zixi.impf.ai | Not deployed yet, or the DNS record is minutes old | Part 1; then wait a few minutes |
| You → Account says *"No accounts on this copy of ZiXi"* or *"This site has no accounts."* | The site was deployed without the console | Run **Deploy ZiXi** again and read the warning that starts with `no sign-in` |
| *"This site is not yet allowed to use TaoChronos accounts."* | The console does not list the site | Part 2, step 1: the **platform** run |
| The human check says *"Unable to connect to website"*, and the form *"The human check is not set up for this site yet (Turnstile error 110200 …)"* | The Turnstile widget does not list the hostname | Part 2, step 3 |
| *"The human check is not set up correctly for this site (Turnstile error 110100 / 110110 / 4000xx)"* | The console's site key is wrong or was deleted | TaoChronos: the console's `TURNSTILE_SITE_KEY` and the widget in the Cloudflare dashboard |
| *"The human check did not pass."* after the check showed a tick | The token was refused by the console: used twice, or the widget's secret does not belong to this site key | Reload and sign in once; if it persists, TaoChronos's Turnstile secret |
| Chat says *"Sign in to start"* | Nobody is signed in: the site answers with Tao-R1 only, and that needs an account | Sign in under **You** |
| The console shows *"Refused to load the script … cloudflareinsights.com/beacon.min.js"* | Cloudflare's Web Analytics adds a script the site's policy does not allow | Nothing: visitors are not affected. To be rid of the line, switch Web Analytics off for this hostname in the Cloudflare dashboard |
| *"The human check could not be loaded."* | A content blocker or the network stops Turnstile | Switch the blocker off for the site and reload |
| Signed in, and Chat says *"TaoChronos answered 403…"* | The relay does not list the site, or (when the Worker has no `RELAY` binding) the edge rule is not applied | The **relay** run of Part 2, step 1; then Part 2, step 2 |
| Signed in, and every question says *"TaoChronos answered 503."* | The Worker could not get the relay's pass from the console (the console does not list the site, or failed) | Part 2, step 1: the **platform** run; then Cloudflare → `zixi` → **Logs** (`pass`) |
| Chat says *"You have used today's 3 questions…"* | The daily number of questions: it starts again at midnight Beijing time | Nothing to fix. Inviting new people adds 2 a day for the month (**You** → **Invite friends**); a TaoChronos super VIP has no number |
| Chat refuses a question with *"TaoChronos answered 429"* while **You** still shows questions left today | The Worker reaches the relay by its default entry, so TaoChronos's own count of 3 a day applies on top of ZiXi's (the deploy log says *"questions: taochronos-relay by its default entry"*) | Run **Deploy ZiXi** again once TaoChronos's **relay** has deployed: the log then says *"its entry for ZiXi"* |
| A reply shows the model's thinking and then *"The model used up its whole reply on thinking and wrote no answer."* | Tao-R1's thinking counts against the limit on one reply, and it used all of it, on the second ask too | **Retry**; a shorter or more specific question leaves more room for the answer |
| Signed in, and neither Chat nor **You** → **Settings** mentions conversation history | The site was deployed without the console, or is an older version | Run **Deploy ZiXi**; step 6 of the check script says which |
| Conversation history says *"The account’s history could not be reached just now."* | The Worker, the console or the person's history store failed to answer | It is tried again by itself; if it stays, Cloudflare → **Workers & Pages** → `zixi` → **Logs** |
| Conversation history says *"Your account’s history is full"* | 2,000 conversations or 64 MiB are kept | Delete conversations; nothing on the device is lost meanwhile |
| A conversation is on one device and not on the other | The other device opted out, has not synced yet, or is full (a device shows its newest 200) | **You** → **Settings** → **Conversation history**: the switch, then **Sync now** |
| Conversation history says *"This device’s clock is more than a day ahead"* | The device's date or time is wrong, so the account refuses the times it gives | Set the device's date and time right; nothing on the device is lost, and the next sync sends what was waiting |
| **Delete history from my account** says *"The account did not confirm the deletion"* | The request was sent and no answer came back (the connection dropped), so nobody knows whether the account was emptied | Press it again when the connection is back; the device keeps its copy and stays out of syncing meanwhile |
| Conversation history says *"This browser’s storage is full"* | The browser has no room left for this site, so the choice (or the note that this device stops syncing) could not be saved | Delete a few conversations on that device; the choice is saved by itself as soon as there is room, and **Delete history from my account** can be pressed again (nothing was deleted) |
| A deleted conversation came back | It was deleted while signed out, or while another account was signed in on that device: such a deletion stays on that device | Sign in as the account whose history it is, then delete it |
| An old version is shown after a deploy | The installed app keeps its files until you accept the update | Accept the update notice, or close and reopen the app |

If none of these fits, run the check script and read the log of the last **Deploy ZiXi** run: both name the step
that is missing.
