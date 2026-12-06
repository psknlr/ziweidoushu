# ZiXi 0.5: what this version is

**ZiXi (紫析) — a personal life intelligence agent. "Know Yourself. Live Better."**

Version 0.5 turns the Zi Wei Dou Shu workbench into a broader personal app with three areas:

| Area | What it holds in this version |
|---|---|
| **Discover** | The existing chart engines (Zi Wei Dou Shu, BaZi, Western astrology, synastry) and chart reading |
| **Nourish** | New: a nutrition engine, meal planning, a food log, Singapore hawker ordering, food-wellness tradition |
| **Evolve** | New: a daily briefing, reflection prompts, reminders the person controls, and consent-based memory |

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

## How the app is arranged

Five tabs, conversation first:

| Tab | Contents |
|---|---|
| **Chat** | "How can I help you today?" with six starting points. A general ZiXi conversation, and (once a chart is cast) chart reading |
| **Today** | The daily briefing: today's meals, one thing from yesterday's own log or a cited guideline message, the cultural calendar (if switched on), a reflection prompt, due reminders |
| **Nourish** | Plan, Log, Hawker (Singapore), Food wellness, Profile |
| **Discover** | Birth details and saved profiles; the chart boards |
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
| Nutrition, Meal, Food, Evidence, Local | `@ziwei/nutrition`: targets, the planner, the FoodGraph, the policy registry, the country packs |
| Food wellness | Tradition and solar terms, each item labelled with its evidence class |
| Safety | Eligibility screening and constraint checks in the engine, plus an allergen scan of every model answer |
| Memory | Local, per-domain storage with consent |
| Life | A language model, for reflection and planning conversations |
| Fit | Limited: general activity guidance only. No training plans |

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
- The nutrition profile, food log, memory and chart data are stored in the browser. They are sent to a model only
  as part of the conversation the person is having, and are not written to any TaoChronos research database by
  ZiXi. (What the relay itself retains about a call is TaoChronos's policy; at the time of writing it keeps usage
  counts and a short digest of the start of the system prompt, which for ZiXi is the constant constitution text.)

Elsewhere (GitHub Pages, the Android and iOS apps, a self-hosted copy) there is no account service and nobody
can sign in, so those copies keep the "AI channel" section under You → Settings, where the person configures
their own model endpoint. The site's Content-Security-Policy lets its pages connect to the site itself and to
the relay only.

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
