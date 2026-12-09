#!/usr/bin/env bash
# Deploys the Worker of https://zixi.impf.ai (wrangler.toml) with the binding the account has, then checks the site.
# Run by .github/workflows/deploy-zixi.yml once the web app is built into apps/web/dist (with VITE_BASE=/).
#
# Environment: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID; SITE_URL (optional: where to check, the route's address
# by default).  The wrangler it runs is the one package-lock.json names, installed here.
set -euo pipefail
cd "$(dirname "$0")"
: "${CLOUDFLARE_API_TOKEN:?the Cloudflare API token}" "${CLOUDFLARE_ACCOUNT_ID:?the Cloudflare account id}"
SITE_URL="${SITE_URL:-https://zixi.impf.ai}"
export WRANGLER_SEND_METRICS="${WRANGLER_SEND_METRICS:-false}"
host="${SITE_URL#https://}"
dist=../../apps/web/dist
if [ ! -f "$dist/index.html" ] || [ ! -f "$dist/sw.js" ]; then
  echo "::error::the web app is not built: run 'VITE_BASE=/ npm run -w @ziwei/web build' first (apps/web/dist)"; exit 1
fi
# wrangler and every package under it exactly as package-lock.json has them (versions and integrity hashes), with no
# install script run; `npx --no` below runs that copy and never fetches another
npm ci --ignore-scripts --no-audit --no-fund
api="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID"
auth="Authorization: Bearer $CLOUDFLARE_API_TOKEN"
# the checks below name themselves as the zone's deploy check: its edge rules spare that name the browser integrity
# check, which would otherwise challenge a client that is not a browser (TaoChronos: security/rules.yaml, own_agents)
UA="taochronos-deploy/1"
work=$(mktemp -d)

# ---------------------------------------------------------------- the files' headers, and the binding the account has
# the headers of the files Cloudflare serves (read by wrangler from the assets directory, not published as a file)
cp _headers "$dist/_headers"
cp wrangler.toml wrangler.deploy.toml
# sign-in: the TaoChronos console Worker, when the account has it — /auth/* and /account/* passed on to it over a
# service binding.  Without it the site is deployed all the same, and nobody signs in (/auth/* answers 404)
accounts=0
code=$(curl -s -o /dev/null -w '%{http_code}' --retry 2 --max-time 30 -H "$auth" "$api/workers/scripts/taochronos-console/settings" || true)
if [ "$code" = "200" ]; then
  printf '\n[[services]]\nbinding = "CONSOLE"\nservice = "taochronos-console"\n' >> wrangler.deploy.toml
  accounts=1
  echo "sign-in: taochronos-console"
else
  echo "::warning::no sign-in on $host: the account's console Worker (taochronos-console) is not there or the token may not read it (the API answered $code). The site is deployed without it; deploy the console, then run this workflow again (cloud/zixi/README.md)"
fi

# questions: TaoChronos's model relay, when the account has it — a signed-in person's questions are counted here
# (src/promo.ts) and passed on to it over a service binding, with the browser's own headers.  Without it they go to
# the relay's address (RELAY_URL) over the internet.  A relay that counts its own people's questions a day (TaoChronos
# docs/adr/0049: its QuestionBook class is there) is reached by its entry for ZiXi (Zixi), where ZiXi's questions are
# not counted again; an older relay, by its default entry, as before
code=$(curl -s -o /dev/null -w '%{http_code}' --retry 2 --max-time 30 -H "$auth" "$api/workers/scripts/taochronos-relay/settings" || true)
if [ "$code" = "200" ]; then
  has_book='import json,sys; r=json.load(sys.stdin).get("result") or []; print(any(n.get("script")=="taochronos-relay" and n.get("class")=="QuestionBook" for n in r))'
  book=$(curl -s --retry 2 --max-time 30 -H "$auth" "$api/workers/durable_objects/namespaces?per_page=1000" | python3 -c "$has_book" 2>/dev/null || echo False)
  if [ "$book" = "True" ]; then
    printf '\n[[services]]\nbinding = "RELAY"\nservice = "taochronos-relay"\nentrypoint = "Zixi"\n' >> wrangler.deploy.toml
    echo "questions: taochronos-relay, its entry for ZiXi"
  else
    printf '\n[[services]]\nbinding = "RELAY"\nservice = "taochronos-relay"\n' >> wrangler.deploy.toml
    echo "::warning::questions: taochronos-relay by its default entry (the relay has no QuestionBook yet: deploy TaoChronos's relay, then run this workflow again, or its count of questions a day applies to ZiXi's too)"
  fi
else
  echo "::warning::the account's relay Worker (taochronos-relay) is not there or the token may not read it (the API answered $code): questions go to the relay's address instead (cloud/zixi/README.md)"
fi

# ---------------------------------------------------------------- deploy
set +e
npx --no -- wrangler deploy --config wrangler.deploy.toml 2>&1 | tee "$work/deploy.log"
status=${PIPESTATUS[0]}
set -e
if [ "$status" != 0 ]; then
  if grep -q "externally managed DNS records" "$work/deploy.log"; then
    echo "::error::$host already has a DNS record of the account's own, and Cloudflare puts a Worker's custom domain only on a name that has none. Delete the record named ${host%%.*} (Cloudflare → ${host#*.} → DNS → Records), then run this workflow again: the Worker is uploaded, only its domain is missing (cloud/zixi/README.md)"
  fi
  exit "$status"
fi

# ---------------------------------------------------------------- check the site over HTTPS
# the first time, the DNS record and the certificate take a few minutes
for i in $(seq 1 40); do
  if curl -A "$UA" -fsS --max-time 30 -D "$work/headers.txt" -o "$work/page.html" "$SITE_URL/" && grep -qi '^server: cloudflare' "$work/headers.txt"; then
    break
  fi
  echo "waiting for $SITE_URL on Cloudflare ($i)"; sleep 15
done
if ! grep -qi '^server: cloudflare' "$work/headers.txt" 2>/dev/null; then
  echo "::error::$SITE_URL is not served by Cloudflare after 10 minutes: see the DNS record and the certificate of $host (cloud/zixi/README.md)"; exit 1
fi
# the page is this build's, with the headers of _headers; its service worker and its entry page by file name (which
# the service worker keeps for offline use: answered as a page, not as a redirect) are there
wrong() { echo "::error::$SITE_URL: $1 (cloud/zixi/README.md)"; exit 1; }
grep -q '<div id="root">' "$work/page.html" || wrong "the page served is not the web app's"
grep -qi '^content-security-policy:' "$work/headers.txt" || wrong "the page carries no Content-Security-Policy: _headers was not deployed with the files"
grep -qi '^cache-control: no-cache' "$work/headers.txt" || wrong "the page is not served with Cache-Control: no-cache"
for path in /sw.js /index.html; do
  code=$(curl -A "$UA" -s --max-time 30 -o /dev/null -w '%{http_code}' "$SITE_URL$path" || true)
  [ "$code" = "200" ] || wrong "$path answers $code, not 200"
done
echo "$SITE_URL: the page, its headers and its service worker served by Cloudflare"

# ---------------------------------------------------------------- sign-in (warnings: the site is deployed either way)
if [ "$accounts" = 1 ]; then
  # the console answers through the site: nobody is signed in here, so it says 401 "session"
  code=$(curl -A "$UA" -s -o "$work/me.json" -w '%{http_code}' --max-time 30 "$SITE_URL/auth/me" || true)
  if [ "$code" != "401" ] || ! grep -q '"session"' "$work/me.json"; then
    echo "::warning::$SITE_URL/auth/me answers $code, not the console's 401: sign-in does not reach the console yet (cloud/zixi/README.md)"
  else
    # and it takes a change from this origin: with no session it says 401 again; 403 "origin" means its
    # CONSOLE_ORIGIN does not list this site.  (Asked of a change that needs a session, which a request with none
    # cannot make; not of /auth/pass, which the Worker keeps for itself and does not pass on)
    code=$(curl -A "$UA" -s -o "$work/change.json" -w '%{http_code}' --max-time 30 -X POST -H "Origin: $SITE_URL" \
             -H "Content-Type: application/json" -d '{}' "$SITE_URL/account/sessions/end-others" || true)
    if [ "$code" = "401" ] && grep -q '"session"' "$work/change.json"; then
      echo "$SITE_URL: sign-in through the console, which accepts this origin"
    elif [ "$code" = "403" ] && grep -q '"origin"' "$work/change.json"; then
      echo "::warning::the console does not accept $SITE_URL as an origin yet: nobody can sign in from the site until TaoChronos's CONSOLE_ORIGIN lists it and its console is deployed (cloud/zixi/README.md)"
    else
      echo "::warning::$SITE_URL/account/sessions/end-others answers $code to a request with no session (expected 401): see cloud/zixi/README.md"
    fi
  fi
  # a signed-in person's conversation history (src/history.ts): the Worker has its store and the console, and with
  # nobody signed in it says 401 "sign_in" (404 "history_off": a binding is missing)
  code=$(curl -A "$UA" -s -o "$work/history.json" -w '%{http_code}' --max-time 30 -H 'X-Zixi-User: usr_00000000000000000000000000' "$SITE_URL/api/me/sync" || true)
  if [ "$code" = "401" ] && grep -q '"sign_in"' "$work/history.json"; then
    echo "$SITE_URL: conversation history is kept for signed-in people (it asks for a sign-in)"
  else
    echo "::warning::$SITE_URL/api/me/sync answers $code to a request with no session (expected 401 sign_in): conversation history is not kept in accounts until it does (cloud/zixi/README.md)"
  fi
  # questions and invitations (src/promo.ts): with nobody signed in, 401 "sign_in" (404: the store is missing)
  code=$(curl -A "$UA" -s -o "$work/promo.json" -w '%{http_code}' --max-time 30 -H 'X-Zixi-User: usr_00000000000000000000000000' "$SITE_URL/api/promo" || true)
  if [ "$code" = "401" ] && grep -q '"sign_in"' "$work/promo.json"; then
    echo "$SITE_URL: questions are counted and invitations kept for signed-in people (it asks for a sign-in)"
  else
    echo "::warning::$SITE_URL/api/promo answers $code to a request with no session (expected 401 sign_in): questions cannot be asked until it does (cloud/zixi/README.md)"
  fi
  # the page no longer gets the relay's pass: the Worker asks for it itself
  code=$(curl -A "$UA" -s -o /dev/null -w '%{http_code}' --max-time 30 -X POST -H "Origin: $SITE_URL" -H "Content-Type: application/json" -d '{}' "$SITE_URL/auth/pass" || true)
  [ "$code" = "404" ] || echo "::warning::$SITE_URL/auth/pass answers $code (expected 404): a page could ask the relay without being counted (cloud/zixi/README.md)"
fi
