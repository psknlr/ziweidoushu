/**
 * World Health Organization guideline values for adults. Used as the labelled fallback when a country's own
 * rule is not active yet. Each value and quote was read on the cited WHO page on 2026-12-05.
 */
import type { ReferenceType } from '../ontology.js';
import type { PolicyRule, QuantityId } from '../registry.js';

const who = (key: string, quantity: QuantityId, type: ReferenceType, value: number, unit: string, version: string, effective: string, url: string, quote: string, note?: string): PolicyRule => ({
  policy_id: `who.${key}`,
  jurisdiction: 'WHO',
  guideline_version: version,
  population: { minimum_age: 18, maximum_age: null, life_stage: 'adult' },
  nutrient_id: quantity,
  reference_type: type,
  value,
  unit,
  source_url: url,
  source_quote: quote,
  clinical_review_status: 'source_verified',
  effective_date: effective,
  retrieved: '2026-12-05',
  ...(note ? { note } : {}),
});

const FATS_CARBS_2023 = 'https://www.who.int/news/item/17-07-2023-who-updates-guidelines-on-fats-and-carbohydrates';

export const WHO_RULES: PolicyRule[] = [
  who('sodium_mg', 'sodium_mg', 'GUIDELINE_LIMIT', 2000, 'mg/day', 'WHO Guideline: sodium intake for adults and children (2012)', '2012-12-25', 'https://www.who.int/tools/elena/interventions/sodium-cvd-adults', 'WHO recommends a reduction to <2 g/day sodium (5 g/day salt) in adults.'),
  who('potassium_mg', 'potassium_mg', 'GUIDELINE_TARGET', 3510, 'mg/day', 'WHO Guideline: potassium intake for adults and children (2012)', '2012-12-25', 'https://www.who.int/tools/elena/interventions/potassium-cvd-adults', 'WHO suggests a potassium intake of at least 90 mmol/day (3510 mg/day) for adults.'),
  who(
    'free_sugars_pct_energy',
    'free_sugars_pct_energy',
    'GUIDELINE_LIMIT',
    10,
    '% of energy',
    'WHO Guideline: sugars intake for adults and children (2015)',
    '2015-03-04',
    'https://www.who.int/news/item/04-03-2015-who-calls-on-countries-to-reduce-sugars-intake-among-adults-and-children',
    "the recommendation of reducing intake of free sugars to below 5% of total energy is presented as 'conditional'",
    'The strong recommendation is to keep free sugars below 10% of total energy; below 5% is the further, conditional recommendation the quote refers to.',
  ),
  who('sat_fat_pct_energy', 'sat_fat_pct_energy', 'GUIDELINE_LIMIT', 10, '% of energy', 'WHO Guideline: saturated fatty acid and trans-fatty acid intake for adults and children (2023)', '2023-07-17', FATS_CARBS_2023, 'no more than 10% of total energy intake coming from saturated fatty acids'),
  who('trans_fat_pct_energy', 'trans_fat_pct_energy', 'GUIDELINE_LIMIT', 1, '% of energy', 'WHO Guideline: saturated fatty acid and trans-fatty acid intake for adults and children (2023)', '2023-07-17', FATS_CARBS_2023, 'no more than 1% of total energy intake from trans-fatty acids'),
  who('fat_pct_energy', 'fat_pct_energy', 'GUIDELINE_LIMIT', 30, '% of energy', 'WHO Guideline: total fat intake for the prevention of unhealthy weight gain in adults and children (2023)', '2023-07-17', FATS_CARBS_2023, 'adults should limit total fat intake to 30% of total energy intake or less'),
  who('veg_fruit_g', 'veg_fruit_g', 'GUIDELINE_TARGET', 400, 'g/day', 'WHO Guideline: carbohydrate intake for adults and children (2023)', '2023-07-17', FATS_CARBS_2023, 'WHO recommends that adults consume at least 400 grams of vegetables and fruits'),
  who('fibre_g', 'fibre_g', 'GUIDELINE_TARGET', 25, 'g/day', 'WHO Guideline: carbohydrate intake for adults and children (2023)', '2023-07-17', FATS_CARBS_2023, 'and 25 grams of naturally occurring dietary fibre per day'),
];
