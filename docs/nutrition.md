# The ZiXi Precision Nutrition Engine (`@ziwei/nutrition`)

`packages/nutrition` is deterministic TypeScript: no network, no model calls, no randomness beyond a seeded
generator. The same request always gives the same answer. The Nourish tab, the daily briefing and the nutrition
part of a conversation are all built on it.

It gives **general wellness information for suitable adults**. It is not a medical device and has not been
clinically reviewed; see [Limits](#limits) at the end.

## Five dimensions kept apart

A person is described along five independent dimensions, and each is used only for what it can legitimately decide:

| Dimension | Used for | Never used for |
|---|---|---|
| Country of residence | Which guidelines, reference intakes, BMI screening points and local features apply | — |
| Cultural identity (free text) | Nothing computed. It is the person's own description | Any number |
| Self-reported ancestry | One screening note (below), only with explicit consent | Targets, energy, any multiplier |
| Physiology (sex, age, height, weight, activity, life stage) | Energy estimate and reference intakes | — |
| Personal goal | The direction of the energy adjustment, protein range | — |

There are **no ethnicity multipliers anywhere**. The single ancestry-based item is the American Diabetes
Association's screening criterion (consider screening from BMI 23 in people of Asian ancestry with other risk
factors): it appears only for the US pack, only when the person reported Asian ancestry *and* agreed to its use for
screening notes, and it is a note to take to a doctor. It changes no target.

## Policy registry

Every figure the engine issues comes from a rule in the registry (`src/policies/*.ts`). A rule carries its
jurisdiction, guideline version, population, quantity, reference type, value, unit, source URL, effective date,
review status, and where available the words of the source and the date it was read.

**Activation gate.** A rule is used only when it has a value, a source URL, a status of `source_verified` or
`clinically_reviewed`, and an effective date that has passed:

> A rule with missing values, unverified references or pending approval is not activated in production.

Rules that fail the gate stay in the registry, visibly inactive, and are reported as **gaps** for the person's
jurisdiction instead of being filled in silently. When another jurisdiction's rule is used in their place, the
figure is marked as a **fallback** and the interface says so.

Current state: 287 rules, 282 active.

| Jurisdiction | Sources | Active / total |
|---|---|---|
| US | NASEM Dietary Reference Intakes (as tabulated in DGA 2020–2025, Appendix 1; UL summary tables, 2019); Dietary Guidelines for Americans 2025–2030 | 153 / 154 |
| Singapore | HPB Recommended Dietary Allowances (HealthHub, reviewed 15 Nov 2022); HealthHub and HPB pages on salt, sugar, fats and fibre | 69 / 72 |
| China | Chinese Dietary Reference Intakes (2023 edition), CNS summary tables; Dietary Guidelines for Chinese Residents (2022) | 52 / 53 |
| WHO | Guidelines on sodium (2012), potassium (2012), sugars (2015), fats and carbohydrates (2023) | 8 / 8 |

The five inactive rules, and why:

| Rule | Reason |
|---|---|
| `us.dga2020.added_sugars_pct_energy` | Retired: the 2025–2030 guidelines replaced the percentage with a per-meal figure |
| `sg.rda.protein_g.pending`, `sg.rda.zinc_mg.pending` | The Singapore table could not be read for these rows; no value entered |
| `sg.hpb.fat_pct_energy` | HealthHub pages disagree; no value entered |
| `cn.dri.zinc_mg.rni.male.18-29` | Value transcribed from a secondary source, not yet verified at source |

No rule is marked `clinically_reviewed`: nobody qualified has reviewed them. A deployment can set
`requireClinicalReview`, in which case nothing is active until that review happens.

All rules are for adults. None has been transcribed for pregnancy, breastfeeding or under-18s, so the engine issues
no figure at all for those groups.

## Country packs

A pack (`src/packs.ts`) is chosen by **country of residence** and bundles: the order in which jurisdictions are
consulted, BMI screening categories with their source, the healthy-plate model, available and planned languages,
food-data sources with their licence status, and local features.

| Pack | Jurisdiction order | BMI screening points | Local features |
|---|---|---|---|
| Singapore | SG → WHO → US | 18.5 / 23 / 27.5 | My Healthy Plate (½ fruit and vegetables, ¼ wholegrains, ¼ protein), hawker ordering, Nutri-Grade estimates, halal ingredient information |
| United States | US → WHO | 18.5 / 25 / 30 | Dietary Guidelines 2025–2030 messages |
| China (mainland) | CN → WHO → US | 18.5 / 24 / 28, waist 90 cm (men) / 85 cm (women) | Dietary Guidelines 2022, solar terms as a seasonal frame |

Languages: English and Simplified Chinese are available; Malay, Tamil and Spanish are listed as planned.

## Energy and targets

- **Energy is a range, never a single number.** The centre is the NASEM 2023 EER equation; the range is its
  standard error. Mifflin–St Jeor and Henry (Oxford) resting-rate estimates are shown alongside for comparison. A
  measured resting metabolic rate, if the person has one, takes precedence and narrows the range.
- Inputs outside what the adult equations cover (age 19–100, height 120–230 cm, weight 30–300 kg) are refused.
- **Goals.** Weight loss is a deficit of at most 500 kcal a day and at most 20% of maintenance (10% from age 65).
  Muscle gain is a 250 kcal surplus. The plan never goes below 1,200 kcal (women) or 1,500 kcal (men): these are
  ZiXi's own conservative product limits, not clinical prescriptions.
- Protein, carbohydrate and fat ranges, the fibre minimum, sodium, saturated fat and added-sugar limits,
  micronutrient references and tolerable upper intake levels come from the registry for the person's pack, each
  with the ids of the rules behind it.

### Screening

`screenEligibility` decides the guidance mode before any number is produced:

| Situation | Mode | Effect |
|---|---|---|
| Under 18; pregnant or breastfeeding; diabetes, kidney, heart or liver disease, cancer treatment, digestive disease, another medical condition; diabetes medication | `general_guidance` | No energy number, no personal targets; the person is pointed to a professional |
| Age 18, or over 100 (outside the adult energy equations, which cover 19 to 100) | `general_guidance` | No energy number; a notice says why |
| History of an eating disorder | `non_restrictive` | Calorie numbers, deficits and weight goals are switched off everywhere, including the plan's own explanation and what a model is told |
| BMI below 18.5 | standard | No deficit is planned |
| Age 65 and over | standard | Smaller deficit, protein kept up |
| High blood pressure, gout, anticoagulants | standard | A caution is added |

The most conservative mode wins when several apply.

Pregnancy and breastfeeding also add one requirement to every check (`effectiveConstraints`): food made with
alcohol is left out of plans, swaps, hawker compatibility and what a model is told. Dietary guidelines advise
against alcohol in pregnancy and call not drinking the safest choice while breastfeeding, and a recipe estimate
cannot say how much alcohol is left after cooking.

## FoodGraph

- **212 foods.** Composition comes only from **USDA FoodData Central, SR Legacy (2018-04), CC0 1.0**. Each food
  carries its FDC id and the USDA description. `data/food-curation.json` is the hand-reviewed part (names in
  English and Chinese, food group, allergens, animal sources, pork/beef/alcohol flags, portions, cost tier);
  `scripts/build-foodgraph.mjs` joins it with the USDA file to produce `src/data/foods.generated.json`.
- **Unknown is not zero.** A value the source lacks is `null`. Totals report *coverage* per nutrient; below 50%
  the dashboard shows "unknown" instead of a shortfall, and the planner does not judge that nutrient.
- **Allergens.** `allergens` lists what a food contains. `mayContain` lists what common commercial versions
  contain although the record does not say so (bread with soy or milk, fish balls with wheat and egg). **Both
  exclude the food** for someone with that allergy; the second is explained as "varies by brand: check the label".
- **92 recipes** (22 hawker dishes, 8 kopi and teh drinks, 41 home dishes, 10 snacks, 11 food-wellness dishes),
  written for this project as **standard-recipe estimates**. Their nutrient totals are computed from the
  ingredients; they are not laboratory or official values, and a real plate can differ by 20% or more.
- **Not included:** Singapore's SG FoodID database (planned; its terms allow use with attribution) and the China
  Food Composition Tables (copyrighted; a licence is required). Until then some local foods use the closest USDA
  record, tagged `proxy` with a note.

## Safety checks

- A dish is checked ingredient by ingredient, as it would be served (after "no egg", "less gravy" and so on).
- **Diet patterns:** omnivore, pescatarian, vegetarian, vegan; no pork, no beef, no alcohol; personal exclusions.
- **Halal has three states, and "certified" is not one of them:** `not_compatible` (pork or alcohol among the
  ingredients, including lard), `needs_certified_source` (meat or poultry: the app cannot confirm certification;
  look for the certifying body's mark, MUIS in Singapore), `no_conflicting_ingredients` (an ingredient check, not
  certification). Nothing is ever described as halal because it has no pork.
- Hawker dishes and drinks always carry a cross-contact caution for anyone with an allergy.
- `scanTextForAllergens` flags mentions of a person's allergens in free text such as a model's answer. A hit means
  "check this"; no hit proves nothing and is never shown as clearance.

## Meal planner (Z-AMONO)

`planDay` and `planWeek` search combinations of dishes and portions.

**Hard constraints, never relaxed by the engine:** allergens and may-contain, diet pattern and exclusions, the
energy range, tolerable upper intake levels that apply to food, and the budget level. When nothing satisfies them
the answer is `infeasible` with the reasons and a list of choices only the person can make (add a snack, include
eating-out dishes, raise the budget, review exclusions); the list always ends with "Allergen and diet requirements
are never relaxed automatically."

**Soft objectives**, weighted to 100:

| Objective | Weight | What it measures here |
|---|---|---|
| Nutrition | 30 | Adequacy against references, moderation against limits |
| Evidence | 20 | Agreement with guideline dietary patterns (vegetables and fruit, wholegrains, plant and fish protein, little processed meat and deep-frying) |
| Preference | 15 | Liked dishes, disliked foods |
| Cultural fit | 15 | The cuisines the person chose, and dishes that are everyday options where they live |
| Affordability | 10 | A coarse cost tier per food: a heuristic, not a price |
| Diversity | 5 | Food groups and distinct dishes |
| Seasonality | 5 | Neutral (0.5) unless the personal plan hands over lens scores; see below |

A repetition penalty discourages dishes eaten in the last days.

**With the personal plan's lenses** (`PlanRequest.tradition`, a score between −1 and 1 per food), the last
objective becomes "how well the day's dishes match the lenses" and the weights change to `PERSONAL_WEIGHTS`:
nutrition 30, evidence 20, preference 12, cultural fit 12, affordability 8, diversity 3, lenses 15. The 15 points
are taken from the four preference-like objectives; nutrition and evidence keep their 50. A dish's fit is the
mean of its ingredients' scores weighted by the square root of their grams (so a pinch of ginger counts, but less
than the main ingredient), and the day's value is 0.5 plus the mean fit, clamped to 0…1. The hard constraints do
not read the scores: a test checks that a lens-informed plan stays inside the same energy range and breaks no
requirement.

Every plan carries a five-question explanation: *What is recommended? Why does it suit you? What is it based on?
What is uncertain? What can you change?* A day changed by hand is re-checked with `reviewDay`, and anything it
breaks is reported.

## Adaptive models

- **Weight trend:** exponential smoothing of weigh-ins.
- **Energy estimate from the person's own records:** needs at least 14 days, 80% of them marked complete, and four
  weigh-ins. It then combines the equation estimate with what intake and weight change imply (a normal–normal
  update). With less data it changes nothing and says why.
- **Preference learning:** Thompson sampling over dishes the person accepted or declined. It only reorders options
  that already passed the safety checks.

## ZiXi Hawker (Singapore)

- `parseDrinkOrder` reads an order the way it is said: *kopi o kosong* (black, no sugar), *teh c siew dai peng*
  (iced tea with evaporated milk, less sweet), *gao*, *po*. Words it does not know are reported back.
- `orderingTips` shows what each change saves: *less rice*, *less gravy*, *no skin*, *less sauce*.
- `drinkGradeEstimate` applies the Nutri-Grade thresholds (sugar 1 / 5 / 10 g and saturated fat 0.7 / 1.2 / 2.8 g
  per 100 ml) to the recipe. It is an **estimate, not the official mark**: it counts lactose, which the legal
  figure leaves out, so a milky drink may grade one step better officially.

## Food wellness and the 24 solar terms

A second, separate layer of cultural knowledge. Every item carries an evidence class: `official_guideline`,
`regulatory_catalogue` (a legal status, not proof of an effect), `traditional_use` (not evaluated as a health
claim) or `precaution`.

- Traditional "natures" of everyday foods are labelled as tradition.
- The food-and-medicine catalogue entries cite the official notice that lists them. Ginseng is recorded as *not*
  in that catalogue.
- Medicinal-style soups and teas use everyday foods only, and are held back in pregnancy and breastfeeding, for
  anyone on an anticoagulant or a diabetes medicine, for conditions that need a care team, and until a birth
  year is given (they are suggested to adults only). The list of care-team conditions is the screening's own
  (`CONDITIONS_NEEDING_CARE_TEAM` in `safety.ts`): wellness and movement read the same one.
- **Solar terms adapt to where the person lives:** seasonal in the temperate north, mirrored in the southern
  hemisphere, and a cultural calendar marker only in the tropics (Singapore), where no local season is claimed.

## The personal plan (`personal.ts`)

`buildPersonalPlan` takes the profile, the engine's targets, the constitution the person picked, a weather
reading, a few chart symbols and the weight target, and returns one day's suggestions with a `Reason` for every
item. A reason has a basis (`science`, `practical`, `tradition` or `symbolic`), the lens it came from, a text in
both languages and, for a cited guideline, the page and the sentence as it stands there.

| Module | What it holds |
|---|---|
| `rationale.ts` | The reason type, the four basis labels, the lens weights (constitution 3, weather 2, season 2, each chart lens 1) and the standing principle shown above every plan |
| `constitution.ts` | The nine constitution names with a plain description, a food leaning and a movement leaning each; an informal 27-statement self-check (`scoreSelfCheck`); the disclaimer |
| `food-tradition.ts` | For about 130 foods of the FoodGraph: traditional nature, qualities (moistening, drying, strengthening, moving…) and five-colour element |
| `weather.ts` | A weather reading reduced to hot/warm/mild/cool/cold, humid, dry, wet, windy; seven presets; a strict reader of Open-Meteo's answer; the WHO's hot-weather sentences |
| `teas.ts` | Fifteen everyday drinks with ingredients, method, cautions and who they suit; `suggestTeas` applies allergens, diet, caffeine and alcohol exclusions and the medicinal-recipe screening |
| `movement.ts` | 21 activities with their 2024 Compendium codes and MET values; three weekly outlines; `planMovement` ranks by weather and constitution and quotes the CDC and WHO guidance |
| `weight-goal.ts` | `checkWeightGoal` (no target below the healthy BMI floor of the pack), `planWeight` (deficit as planned by `computeTargets`, expected pace, weeks to target as a range, 5% milestone, trend from smoothed weigh-ins, next-step suggestions) |
| `personal.ts` | The lenses, the food scores, the lists, `mealRationale` for a dish |

What stays fixed whatever the lenses say:

- `computeTargets` has no lens input. The only new target input is `pace` (`gentle` caps the deficit at 250 kcal
  a day instead of 500); the cap of 20% of maintenance and the calorie floors still apply.
- Foods put forward pass `foodAllowed` with the person's effective constraints, are not on their dislike list,
  come from whole-food groups, and are not processed meat, deep-fried, sugary or salty condiments, or alcohol.
  Among equally scored foods the food groups take turns, and foods that more dishes are cooked with come first.
- Under 18 no tradition or symbolic lens is active (the card of the day included) and no tea or movement
  outline is given; the WHO's hot-weather advice, which is science, still shows.
- The movement outline is kept gentle, with a note to agree it with the care team first, for the screening's
  care-team conditions, high blood pressure, a diabetes medicine, pregnancy and breastfeeding. On a hot day no
  vigorous activity is suggested.
- The self-check is ZiXi's own wording. It is not the published clinical constitution questionnaire, which was
  not reproduced, and its result is called a tendency, never a diagnosis.
- Teas are food-grade only; `TEA_NOTES.noDecoctions` says why there are no formulas. Items that are not on the
  2002 food-and-medicine list (tangerine peel is listed there as 橘皮; rose, ginseng, astragalus and ophiopogon
  are not on it) are marked as ordinary foods where they are foods, and are otherwise not used.
- The weight plan is withheld wherever the screening forbids a deficit, and where the estimated maintenance
  already sits at the calorie floor (no room for a deficit). It never lowers calories on its own when progress
  is slow: it asks for complete logs, after which the adaptive maintenance estimate does the adjusting. The
  time to the target is a range; when the low end of the maintenance estimate leaves under 100 kcal a day of
  deficit, no upper figure is given.
- Guideline figures in this layer are limited to sentences read on the cited pages on 2026-12-06: CDC (adult and
  older-adult activity, activity and weight, steps for losing weight), NHS (pace of weight loss) and WHO
  (physical activity, heat and health). The 7,700 kcal per kilogram used for projections is a rule of thumb and
  is labelled as one.

## Nutrition digital twin and the dashboard

`NourishProfile` holds what the person entered. Setup is progressive, and **allergies and health screening are
asked before anything that produces a number**. The dashboard has an Essential view and a Professional view (every
nutrient); each row names the rule its reference comes from and marks a borrowed one.

What a model is told in a nutrition conversation (`chat-context.ts`) is the engine's results and the person's hard
requirements. Cultural identity, ancestry and birth year are not included, and numbers withheld from the person are
withheld from the model too.

## Meal photos (`photo.ts`)

The food log can start from a photo. The model's job is only to **name what is on the plate and how much**;
every number comes from the engine, the same way as a hand-entered entry.

- `photoPrompt(lang)` gives the model the catalogue: every recipe id with the grams of one portion, and every food
  id. The model answers in JSON with up to 12 items, each one of: a recipe and a portion (0.25 to 4), a food and
  grams (1 to 2,000), or, for a dish the catalogue lacks, a name and its visible ingredients as foods and grams
  (up to 10). It is told never to give calories or nutrient figures.
- `readPhotoReply(text)` accepts only ids that exist, clamps amounts to those ranges, corrects a recipe given as a
  food (and the reverse), and counts what it had to drop. The page says how many items could not be matched and
  asks the person to add them by search, rather than guessing. It returns `null` when the reply is not the JSON
  asked for.
- `photoItemEntry` turns an item into a `LogEntry` marked `via: 'photo'`. A dish not in the catalogue is stored
  as `kind: 'mix'` with its name and ingredients; `entryAmounts` reads it like a recipe, skipping any ingredient id
  that is no longer in the FoodGraph.
- Before saving, the person sees each item with its amount, the totals, and any conflict with their allergens or
  diet (`checkFood`), and can change amounts or remove items. Calories are shown only when the screening allows.

On the page (`apps/web/src/lib/meal-photo.ts`) the photo is redrawn at most 1,024 pixels on its long side as a JPEG,
which also drops its EXIF data (camera, place), and is sent only to the model that reads it. It is not stored.

## Rebuilding the food data

Download "SR Legacy" (JSON) from <https://fdc.nal.usda.gov/download-datasets> and run:

```bash
node scripts/build-foodgraph.mjs /path/to/FoodData_Central_sr_legacy_food_json_2018-04.json
```

The test suite then checks every food and recipe against the schema, the Atwater energy consistency of each
record, and allergen consistency.

## Limits

- No clinician or dietitian has reviewed the rules, the recipes or the safety logic. No TCM practitioner has
  reviewed the constitution descriptions, the food-trait table or the teas; they are tradition as commonly
  described, and sources differ.
- The movement outline is for healthy adults. It has no injury, cardiac or medication screening beyond the
  conditions the nutrition screening already asks about, and it is not a training programme.
- Weight projections assume a constant deficit and 7,700 kcal per kilogram. Real change is slower and uneven;
  the range shown reflects only the uncertainty of the maintenance estimate.
- Guideline values were read from the cited pages on the dates recorded in the rules; guidelines change.
- Recipes are estimates. Stall and home cooking vary widely, above all in oil, sauces and salt.
- A meal photo is read by a general-purpose model. It can mistake one dish for another and misjudge portions,
  and it cannot see oil, sugar or sauce mixed into food. The person checks every item before it is saved.
- Allergen data describes typical ingredients. It cannot know a brand's or a stall's recipe, and cannot rule out
  cross-contact.
- The engine does not handle medical nutrition therapy, pregnancy, childhood, eating disorders, sports nutrition
  beyond a protein range, supplements, or drug–nutrient interactions beyond a few general precautions. In
  pregnancy it leaves out alcohol and medicinal-style dishes and gives no numbers; it has no list of other foods
  to avoid in pregnancy (raw or undercooked foods, high-mercury fish, unpasteurised dairy).
- Age is known only from the birth year, which is optional. Nourish says it is for adults, and someone who gives
  no birth year gets plans without personal numbers; but the under-18 rules (including "food-wellness content is
  for adults") apply only when a birth year is entered.
- Some source details are stored in English only (licence names, guideline versions) and are shown as they are
  in the Chinese interface.
