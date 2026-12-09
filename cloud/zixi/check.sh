#!/usr/bin/env bash
# Which steps of docs/deploy-zixi.md are done?  Asks the live services and prints one line per step.  It only reads:
# it changes nothing anywhere and needs no token, only curl.
#
#   bash cloud/zixi/check.sh
#
# Environment (optional): SITE_URL (https://zixi.impf.ai), CONSOLE_URL (https://console.impf.ai: the TaoChronos
# account console) and RELAY_URL (https://chat-api.impf.ai: the TaoChronos model service).
# Exit status: 0 when nothing is left that this script can see, 1 otherwise.
set -u
SITE_URL="${SITE_URL:-https://zixi.impf.ai}";          SITE_URL="${SITE_URL%/}"
CONSOLE_URL="${CONSOLE_URL:-https://console.impf.ai}"; CONSOLE_URL="${CONSOLE_URL%/}"
RELAY_URL="${RELAY_URL:-https://chat-api.impf.ai}";    RELAY_URL="${RELAY_URL%/}"
# the zone's edge rules spare this name the browser integrity check, which may challenge a client that is not a
# browser (deploy.sh checks the site under the same name)
UA="taochronos-deploy/1"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
left=0

ok()   { printf '  done    %s\n' "$1"; }
todo() { printf '  TO DO   %s\n          -> %s\n' "$1" "$2"; left=$((left + 1)); }
note() { printf '  look    %s\n          -> %s\n' "$1" "$2"; }
# status <file for the body> <curl arguments…>: prints the HTTP status, 000 when there was no answer at all
status() {
  local out="$1" code
  shift
  : > "$out"
  code=$(curl -A "$UA" -sS --max-time 30 -o "$out" -w '%{http_code}' "$@" 2>/dev/null) || true
  printf '%s' "${code:-000}"
}

echo "ZiXi on $SITE_URL"

# ---------------------------------------------------------------- 1. the site itself (tutorial, Part 1)
site=0
code=$(status "$work/page" "$SITE_URL/")
if [ "$code" = 200 ] && grep -q '<div id="root">' "$work/page"; then
  site=1
  ok "1  the site serves the app"
elif [ "$code" = 000 ]; then
  todo "1  the site does not answer: it is not deployed yet" \
       "Part 1: add the two repository secrets, then run the workflow Deploy ZiXi"
else
  todo "1  the site answers $code, and not with the app's page" \
       "Part 1, then the table 'When something goes wrong'"
fi

# ---------------------------------------------------------------- 2. sign-in passed on to the console (Part 1)
if [ "$site" = 1 ]; then
  code=$(status "$work/me" "$SITE_URL/auth/me")
  if [ "$code" = 401 ] && grep -q '"session"' "$work/me"; then
    ok "2  sign-in requests on the site reach the account console"
  elif [ "$code" = 404 ] && grep -q 'accounts_off' "$work/me"; then
    todo "2  the site was deployed without the account console" \
         "run the workflow Deploy ZiXi once more; read its log for the line that starts with 'no sign-in'"
  else
    todo "2  $SITE_URL/auth/me answers $code, not the console's 401" \
         "the table 'When something goes wrong'"
  fi
else
  note "2  sign-in requests on the site reach the account console" \
       "can be checked only once the site is deployed (step 1)"
fi

# ---------------------------------------------------------------- 3. the console accepts this site (Part 2)
code=$(status "$work/pass" -X POST -H "Origin: $SITE_URL" -H 'Content-Type: application/json' -d '{}' "$CONSOLE_URL/auth/pass")
if [ "$code" = 401 ] && grep -q '"session"' "$work/pass"; then
  ok "3  the account console accepts sign-in from this site"
elif [ "$code" = 403 ] && grep -q '"origin"' "$work/pass"; then
  todo "3  the account console refuses sign-in from this site" \
       "Part 2, step 1: the TaoChronos change must be on main, and its workflow 'platform' must have run"
else
  todo "3  the account console ($CONSOLE_URL) answers $code to the check" \
       "Part 2, step 1; is the console itself up?"
fi

# ---------------------------------------------------------------- 4. the model service accepts this site (Part 2)
code=$(status "$work/relay" -X POST -H "Origin: $SITE_URL" -H 'Content-Type: application/json' -d '{}' "$RELAY_URL/v1/chat/completions")
if [ "$code" = 401 ] && grep -q 'sign_in' "$work/relay"; then
  ok "4  the model service accepts calls from this site (and asks for a signed-in account, as it should)"
elif [ "$code" = 403 ] && grep -q 'forbidden_origin' "$work/relay"; then
  todo "4  the model service refuses calls from this site" \
       "Part 2, step 1: the TaoChronos change must be on main, and its workflow 'relay' must have run"
elif [ "$code" = 403 ]; then
  todo "4  Cloudflare's edge rule stops model calls from this site before they reach the model service" \
       "Part 2, step 2: TaoChronos -> Actions -> security -> Run workflow -> apply"
else
  todo "4  the model service ($RELAY_URL) answers $code to the check" \
       "Part 2; is the model service itself up?"
fi

# ---------------------------------------------------------------- 5. the human check at sign-in (Part 2)
code=$(status "$work/config" "$CONSOLE_URL/auth/config")
if [ "$code" = 200 ] && grep -q '"turnstile":"' "$work/config"; then
  note "5  the human check (Turnstile) is on, and this script cannot read its list of hostnames" \
       "Part 2, step 3: the widget must list impf.ai or zixi.impf.ai. The real test is to start a sign-in on the site"
elif [ "$code" = 200 ]; then
  ok "5  the human check (Turnstile) is off: nothing to add"
else
  note "5  the account console answers $code when asked whether the human check is on" \
       "Part 2, step 3"
fi

# ---------------------------------------------------------------- 6. conversation history in a person's account
if [ "$site" = 1 ]; then
  # nobody is signed in here, so the site says 401 "sign_in" once it has found its history store and the console
  code=$(status "$work/history" -H 'X-Zixi-User: usr_00000000000000000000000000' "$SITE_URL/api/me/sync")
  if [ "$code" = 401 ] && grep -q '"sign_in"' "$work/history"; then
    ok "6  the site keeps conversation history for signed-in people (and asks for a sign-in, as it should)"
  elif [ "$code" = 404 ] && grep -q 'history_off' "$work/history"; then
    todo "6  the site was deployed without the account console, so it keeps no conversation history" \
         "run the workflow Deploy ZiXi once more; read its log for the line that starts with 'no sign-in'"
  elif [ "$code" = 404 ]; then
    todo "6  the site deployed is a version from before conversation history" \
         "run the workflow Deploy ZiXi"
  else
    todo "6  $SITE_URL/api/me/sync answers $code, not 401" \
         "the table 'When something goes wrong'"
  fi
else
  note "6  conversation history kept in a person's account" \
       "can be checked only once the site is deployed (step 1)"
fi

# ---------------------------------------------------------------- 7. questions a day and invitations
if [ "$site" = 1 ]; then
  # nobody is signed in here: the site says 401 "sign_in" once it has its question store and the console
  code=$(status "$work/promo" -H 'X-Zixi-User: usr_00000000000000000000000000' "$SITE_URL/api/promo")
  if [ "$code" = 401 ] && grep -q '"sign_in"' "$work/promo"; then
    ok "7  the site counts a signed-in person's questions and keeps their invitations (and asks for a sign-in, as it should)"
  elif [ "$code" = 404 ]; then
    todo "7  the site deployed is a version from before questions were counted (or it has no account console)" \
         "run the workflow Deploy ZiXi"
  else
    todo "7  $SITE_URL/api/promo answers $code, not 401" \
         "the table 'When something goes wrong'"
  fi
else
  note "7  questions a day and invitations" \
       "can be checked only once the site is deployed (step 1)"
fi

echo
if [ "$left" = 0 ]; then
  echo "Nothing is left that this script can see. Last: open $SITE_URL, sign in, and ask a question in Chat (Part 3)."
  exit 0
fi
echo "$left to do. The steps: docs/deploy-zixi.md"
exit 1
