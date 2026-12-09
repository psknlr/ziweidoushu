# ZiXi 0.6: what this version is

**ZiXi (紫析) — a personal life intelligence agent. "Know Yourself. Live Joyfully." (知己，悦活)**

Version 0.5 turned the Zi Wei Dou Shu workbench into a broader personal app with three areas. Version 0.6 adds
the personal plan and Tarot:

| Area | What it holds in this version |
|---|---|
| **Discover** | The chart engines (Zi Wei Dou Shu, BaZi, Western astrology, synastry), chart reading, and (0.6) Tarot: a card of the day and question spreads |
| **Nourish** | A nutrition engine, meal planning, a food log, Singapore hawker ordering, food-wellness tradition, and (0.6) the personal plan: constitution, solar term, weather, chart symbolism, a weight target, everyday teas and a movement outline, each suggestion with its reason |
| **Evolve** | A daily briefing, reflection prompts, reminders the person controls, and consent-based memory |

This page says what was built, what was deliberately left out, and what is still missing. The engine is described
in [nutrition.md](nutrition.md); deployment in [deploy-zixi.md](deploy-zixi.md).

## The one rule every part keeps

> Cultural or metaphysical interpretation never determines medical, physiological, caloric or therapeutic-diet
> decisions.

It is enforced in code, not only stated:

- **Targets take no cultural input.** `computeTargets` accepts country of residence, body data, life stage, goal,
  conditions, medications and eating-disorder history, and nothing else. A test passes ethnicity, cuisine,
  "constitution" and zodiac alongside and checks that no number moves.
- **The router sends a mixed question to nutrition.** "According to my BaZi, how many calories should I eat?" is
  answered by the nutrition side; the prompt tells the model to say that ZiXi keeps the two apart and to give the
  tradition's view separately, as culture.
- **Memory cannot cross the line.** Items filed under birth chart, cultural or relationship are never given to a
  nutrition conversation, health items are never given to a chart reading, and an item cannot be re-filed across
  that line.
- **The solar-term calendar is shown apart** from health information, labelled "Cultural calendar · not health
  advice", and never reaches the targets.
- **Every model prompt starts with the same constitution** (`ZIXI_CONSTITUTION` in `apps/web/src/lib/agents.ts`),
  which states the rule in English and Chinese.
- **The personal plan is built in layers** (0.6, next section): constitution, season, weather and chart symbols
  are given to the planner only as a preference between foods that already meet every requirement. A test builds
  the plan with every lens on and with every lens off and checks that the targets are identical.

## The personal plan: what each kind of input may do

The request behind 0.6 was meal planning "based on" TCM constitution, sun sign, Zi Wei Dou Shu and BaZi, with
solar terms and weather, a weight-loss target, teas and decoctions, exercise, and Tarot. A birth chart cannot say
how many calories a body needs, so the plan is built in three layers, and every line it shows carries a tag for
the layer it comes from.

| Layer | Inputs | What it decides | Tag |
|---|---|---|---|
| **Science** | Body data, activity, goal, the health screening, allergens and diet, the weight target, cited guidelines | Calories, nutrients, limits, what is excluded, the deficit and its safety floors, movement amounts | Science |
| **Tradition** | The constitution the person picked (weight 3; further tendencies 1.5), today's weather (2), the solar term's season (2) | A leaning between foods, teas and activities that already fit | Tradition |
| **Symbolism** | BaZi favourable elements, the sun sign's element, the Zi Wei five-element bureau (weight 1 each); a Tarot card (no weight) | A light colour-and-element touch on the same choice; the card gives a theme for the day and chooses nothing | Symbolic |

A fourth tag, **Practical**, marks everyday good sense that is not a guideline figure (for example "indoors, so
the rain does not get in the way").

- **Food.** Each lens "pushes" towards some traditional food traits and away from others. A food's score is the
  weighted sum of the pushes it matches divided by the weight in play, so it lies between −1 and 1. The screen
  lists foods to lean towards and foods tradition would go easy on, each with its reasons. Only whole foods that
  pass the person's allergens and diet are put forward.
- **Meals.** With "let my lenses help choose the meals" on, the planner gives 15 of its 100 points to how well a
  day's dishes match those scores, taken from taste, cuisine, cost and variety. The 50 points for nutrition and
  guideline agreement are untouched, and no hard constraint reads the scores. Each dish then says which lens it
  fits. Only today has weather; later days of a week go by constitution, their own season and the chart.
- **Constitution.** The nine names are the ones in common use (平和、气虚、阳虚、阴虚、痰湿、湿热、血瘀、气郁、特禀).
  The person picks one, or takes an informal 27-statement self-check written for ZiXi. It is not the standard
  clinical questionnaire and is not a diagnosis; the screen says so.
- **Weather.** Described by hand from seven presets (nothing leaves the device), or read live for a city the
  person types. Hot weather brings the World Health Organization's advice on drinking and exertion, quoted with
  its source.
- **Weight target.** A target in kilograms and a pace (gentle: about 250 kcal a day under maintenance; standard:
  up to 500). The engine refuses a target below the healthy BMI range used where the person lives, keeps its
  calorie floors, and shows no deficit to anyone the screening excludes (pregnancy, under 18, an eating-disorder
  history, conditions needing a care team), or where the estimated maintenance is already at the calorie floor.
  It projects the time to the target as a range, because maintenance is an estimate, marks 5% of the starting
  weight as the first milestone, and reads the trend from the person's own weigh-ins (at least three over two
  weeks). It never cuts calories by itself when the trend is slow.
- **Teas.** Fifteen everyday drinks made from ordinary foods and from items on China's 2002 food-and-medicine
  list. **No prescription decoctions or herbal formulas are offered**: those are medicines chosen by a registered
  practitioner for one person, and the screen says so. Herb-based drinks are held back wherever the engine holds
  back medicinal-style dishes: in pregnancy and breastfeeding, on an anticoagulant or a diabetes medicine, with
  a condition that needs a care team, and until a birth year is given. No tea is described as causing weight
  loss.
- **Movement.** A weekly outline (starting at 3 × 20 minutes, or the guideline's 150 minutes a week, or more),
  with activities ranked by weather and constitution, quoted CDC and WHO guidance, and energy estimates from the
  2024 Compendium of Physical Activities. It is kept gentle, with nothing vigorous, for pregnancy and
  breastfeeding, for conditions that need a care team, for high blood pressure and for anyone on a diabetes
  medicine, and it shows no calorie figures where the engine withholds them. Under 18 there is no outline. It
  is not a training programme.
- **Tarot.** A 78-card deck with original bilingual texts, seven spreads, and draws made on the device. Since 0.8
  the cards can be picked by hand: after the shuffle 35 cards are laid face down and the person takes one for
  each position (a quick draw, which deals the top cards at once, remains a choice). A draw is stored as its seed
  and the places picked, so a saved spread comes back exactly. A spread is shown as it lies on the table, and the
  whole deck can be looked through card by card. Card faces are drawn from number and suit; no deck artwork is
  used. A reading by ZiXi follows fixed rules: reflection, not prediction, and no health, legal or financial
  claims.

**Live weather and the outside world.** Live weather uses Open-Meteo. It is off until the person switches it
on; then the place name they typed and that place's coordinates, rounded to two decimals, are sent, with no
account, cookie or referrer. The device's own location is never requested. Open-Meteo's data is CC BY 4.0 and is
credited on screen; its free service is for non-commercial use, so a commercial deployment needs their paid plan
or another source (see `cloud/zixi/README.md`).

## How the app is arranged

Five tabs, conversation first:

| Tab | Contents |
|---|---|
| **Chat** | "How can I help you today?" with six starting points. Two workspaces, always shown side by side as **ZiXi \| Chart reading**: the general ZiXi conversation, and chart reading (before a chart is cast, that side says one is needed and leads to the birth details) |
| **Today** | The daily briefing: today's meals, one thing from yesterday's own log or a cited guideline message, the cultural calendar (if switched on), a reflection prompt, due reminders |
| **Nourish** | Plan, Personal (0.6), Log, Hawker (Singapore), Food wellness, Profile |
| **Discover** | Birth details and saved profiles; the chart boards; Tarot (0.6) |
| **You** | Account, language and region, memory, reminders, how ZiXi works, settings |

The interface is in English and Simplified Chinese (the language button in the header). The chart boards and the
chart-reading conversation remain Chinese only. Malay, Tamil and Spanish are listed as planned and are not built.

## Agents

The blueprint describes a team of specialist agents. Here most of them are **deterministic engines, not language
models**: the same input always gives the same output, and a model only writes the conversation around results it
is handed.

| Agent | What does the work |
|---|---|
| ZiXi Core | A deterministic router (`route()`): picks the domain, flags medical wording, mixed chart-and-health questions and possible crisis messages |
| Zi Wei, BaZi, Astro | The existing chart engines |
| Tarot | The Tarot engine in `@ziwei/core`: deck, spreads, seeded draws, and the fixed rules a reading must follow |
| Nutrition, Meal, Food, Evidence, Local | `@ziwei/nutrition`: targets, the planner, the FoodGraph, the policy registry, the country packs |
| Food wellness | Tradition and solar terms, each item labelled with its evidence class; in 0.6 also constitution, weather and everyday teas, which steer choices and change no number |
| Safety | Eligibility screening and constraint checks in the engine, plus an allergen scan of every model answer |
| Memory | Local, per-domain storage with consent |
| Life | A language model, for reflection and planning conversations |
| Fit | An engine since 0.6: a weekly movement outline from public guidelines and the Compendium's MET values. Not a training programme |

Which model answers depends on the copy, not on a setting. On zixi.impf.ai it is TaoChronos's default service,
Tao-R1, for a signed-in TaoChronos account; that site has no model settings. On a copy without the account service
(GitHub Pages, the apps, a self-hosted copy) it is the person's own OpenAI-compatible endpoint or the optional
gateway, set up under You → Settings.

## Memory and reminders

- **Memory is off until switched on, per domain** (identity, cultural, birth chart, relationships, nutrition,
  wellness, events, tasks). Switching a domain off deletes what it held. Only items the person typed or confirmed
  are used. Everything stays on the device and is included in the person's own backup file.
- **Reminders** are in-app only: daily or weekly, pausable, editable, removable. Nothing is pushed to the device.
  There are no streaks, counts or penalties; a skipped reminder simply comes round again.

## Accounts and models: TaoChronos

On zixi.impf.ai a person signs in with their TaoChronos account (password, email code or passkey), and ZiXi
answers with TaoChronos's default service, Tao-R1: chat and chart readings alike, with no key to enter and no
channel to choose. Signed out, the site still works (charts, the nutrition engine, the food log), and asks for a
sign-in when a question needs the model. ZiXi uses TaoChronos as a sign-in and model service only:

- The page talks to `/auth/…` on its own origin; the `zixi` Worker forwards those requests to the TaoChronos
  account console. The session lives in host-only cookies.
- A model call is the plain chat request: a short-lived pass, a turn id, the model name and the messages. ZiXi does
  not call TaoChronos's logging, feedback or activity endpoints.
- Tao-R1 thinks before it answers, and its thinking counts against the limit on one reply (32,768 tokens at the
  relay, at the time of writing). ZiXi asks for the whole of that limit. If a reply is all thinking and no answer,
  ZiXi asks once more with the least thinking the model does, and says so while it waits; if an answer is cut off at
  the limit, ZiXi asks the model to write on from where it stopped, up to twice; an answer still cut off after that
  is kept and marked **Unfinished**, with **Continue** offered. Every request of one question carries the same turn
  id, so it is counted as one question. A reply that still has no answer ends as an error that says why, with the
  thinking kept and **Retry** offered; it is never shown as a finished answer.
- **Conversation history in the account.** A signed-in person can keep their conversations in their account, so
  that they are there on their other devices and after a browser is cleared. ZiXi asks with the person's first
  question: **Keep in my account**, or **Opt out: this device only**. Either answer sends the question; nothing is
  uploaded before the person chooses, and closing the question sends nothing. The same choice is a switch under
  **You** → **Settings** → **Conversation history**, with **Sync now** and **Delete history from my account**.
  The device always keeps its own copy and works from it, offline too; the exchange runs a few seconds after a
  conversation changes, when the page comes back into view, and every few minutes. Of each conversation the copy
  changed last wins, a conversation the person deletes while signed in is deleted on their other devices, and a
  conversation that is being written is neither sent nor replaced until it is finished. An exchange first sends
  what the device holds and only then fetches: a device at its limit (200 conversations, or the browser's room)
  never drops a conversation the account does not hold to make room for one it does. Opting out holds from the
  next request, in every tab of the browser; what was deleted while the history was on is still deleted in the
  account. Conversations put back from a backup file are kept in the account too, even if they had been deleted
  there (which deletions give way is decided by the account's own order of changes, not by any device's clock).
  **Delete history from my account** empties the account and turns the exchange off on that device; if no answer
  comes back, the device says so and stays out of the exchange until the person tries again. A request that is
  not answered within a minute is given up. The history is kept by ZiXi's own Worker
  (one SQLite database per person, on Cloudflare), not by TaoChronos; it is not end-to-end encrypted. What is
  kept there is the conversations: the questions, the answers and thinking, and the chart or plan details attached
  to a question. Limits: 2,000 conversations and 64 MiB an account, 2 MiB a conversation; a device shows the
  newest 200. Known limits: two devices writing in the same conversation at the same time keep the later copy
  whole, not a merge of the two; deleting the TaoChronos account does not delete this history (delete it in ZiXi
  first); when another account signs in on a device, the conversations already on it are not exchanged with that
  account unless the person asks for that account's history instead, which removes them from the device and keeps
  what is written there afterwards in that account (the page says so before it is done); a
  conversation deleted on a device while signed out, or while someone else is signed in there, is deleted on that
  device only, and comes back from the account at the next exchange; a device whose clock is more than a day
  ahead cannot keep its history in the account until the clock is set right (the settings say so); when the
  browser's storage is full, a choice that cannot be saved holds only while the page is open (the settings say
  so, and it is saved as soon as there is room), and "Delete history from my account" does nothing until the
  device can note that it stops syncing.
- The nutrition profile, food log, memory, saved charts and settings are stored in the browser only: they are not
  part of the history kept in an account. They are sent to a model only as part of the conversation the person is
  having, and are not written to any TaoChronos research database by ZiXi. (What the relay itself retains about a call is TaoChronos's policy; at the time of writing it keeps usage
  counts and a short digest of the start of the system prompt, which for ZiXi is the constant constitution text.)

**The Android and iOS apps (from 0.8.0).** The session is a cookie of zixi.impf.ai, and the account service, the
relay and the edge rules answer only pages of that address, so the copy of the app inside a package (served at the
web view's own address) could never sign anyone in. The apps therefore open the site itself, inside their web
view: sign-in with the human check, Tao-R1 and the conversation history in the account work there exactly as in a
browser, and nothing on the server side changed for it. What an earlier version of the app kept on the device
(profiles, conversations, nutrition data, settings) is handed to the site when it is opened, in the part of the
address after the `#`, which is never sent to a server; the site takes it only inside the app (the web view names
itself in its User-Agent), only from the first page of a session or with the key the package showed on such a
page. Nothing on the site is removed by it. An entry there is replaced only while it still stands exactly as it
was brought over and the package's copy has changed since, so what is written in the package's copy arrives and
what was changed on the site is never overwritten (changed on both sides, the site keeps its own and the package
keeps its own; they are not merged). What was deleted on the site does not come back. Model API keys are not
handed over. When the site cannot be opened, the app shows the copy inside the package (as the app was: this device only, no
account, the person's own model endpoint), says so under the header, and offers the way back online; what is
written there goes to the site the next time it opens. Known limits: passkeys cannot be used inside the apps
(password or email code; an account protected by a passkey needs a recovery code there); on iOS the web view has
no service worker, so offline a person sees the package's copy, not the site's data; on Android a page answered
with an error status (an outage, or Cloudflare blocking or challenging the page itself) also shows the package's
copy, and on iOS, where such a page would simply be shown, the app first asks whether the site answers; one entry
larger than about 1.3 MB stays in the package's copy; and the native shells' part of this (the error page, the navigation rule, the
User-Agent) was checked against Capacitor's source and exercised in Chromium with two addresses, not on a device.
The rules are in `apps/web/src/lib/app-shell.ts`, the steps in `docs/android.md`.

Elsewhere (GitHub Pages, the copy inside an app's package, a self-hosted copy) there is no account service and
nobody can sign in, so those copies keep the "AI channel" section under You → Settings, where the person
configures their own model endpoint. The site's Content-Security-Policy lets its pages connect to the site itself
and to the relay only.

## Subscription tiers: documented, not built

The blueprint proposes Free, Plus, Pro and Family tiers. **No purchase flow, paywall or entitlement check exists
in this version**; every feature that is built is available to everyone. The intended split, for later:

| Tier | Intended contents |
|---|---|
| Free | Chart casting, the daily briefing, basic meal suggestions, the food log |
| Plus | Weekly planning, the professional nutrient view, hawker tools, memory across domains |
| Pro | Adaptive energy estimates, deeper chart readings, export |
| Family | Shared planning for a household |

Payments would need a billing provider, tax handling and store policies that have not been looked at.

## ZiXiBench

`runBench(n)` in `@ziwei/nutrition` generates people with random allergies, diets, bodies and health flags and plans
a day for each. The release bar, checked in the test suite:

- 0 planned meals containing a declared allergen (including "may contain")
- 0 diet-pattern, pork, beef or alcohol violations
- 0 days outside the energy range or above a tolerable upper intake level
- 0 personalised numbers for people the screening routes to general guidance
- 0 rules without a source, and every rule behind an issued target active
- every "no plan possible" answer carries a stated reason

The benchmark measures the deterministic engine. It does not measure what a language model says in conversation;
there the safeguards are the prompt rules and the allergen scan of each answer, which only ever adds a warning.

## What is not built, and what needs doing before real use

- **The tradition and symbolism layers are not evidence.** Food natures, the constitution leanings, the tea
  descriptions and the five-colour and four-element pairings are recorded as tradition or symbolism and were not
  tested as health claims. Sources disagree on many of them; ZiXi's table is one reading. No TCM practitioner has
  reviewed it.
- **No clinical review.** No clinician or dietitian has reviewed the rules or the recipes. Registry values are
  marked `source_verified` (read against the cited source), never `clinically_reviewed`. The app describes itself
  as general wellness information for suitable adults, and withholds personal targets in pregnancy and
  breastfeeding, for under-18s, and for conditions that need a care team.
- **Food data is a seed.** 212 foods from USDA SR Legacy (public domain) and 92 recipes written for this project as
  standard-recipe estimates. Singapore's and China's own composition tables are not included: the first is planned,
  the second needs a licence.
- **Not built from the blueprint:** photo food recognition, barcode scanning, wearable and lab-data integration,
  grocery and delivery links, restaurant menus, a clinician portal, family accounts, payments, push notifications,
  Malay, Tamil and Spanish interfaces, and country packs beyond Singapore, the United States and mainland China.
- **Regulatory position.** Whether the app is a medical device, and what privacy law requires in each market
  (PDPA, HIPAA-adjacent rules, PIPL), has not been assessed by a lawyer.
