/**
 * Food log and dashboard: what a person ate, summed with unknown values kept unknown, and set beside their
 * targets. The Essential view shows the handful of figures most people act on; the Professional view shows
 * every nutrient with its reference concept and data coverage.
 */
import { NUTRIENTS, NUTRIENT_IDS, type NutrientId, type ReferenceType } from './ontology.js';
import { getFood, getRecipe, recipeAmounts, sumNutrients, type Amount, type NutrientTotals } from './foodgraph/index.js';
import type { Meal } from './foodgraph/schema.js';
import type { NutritionTargets } from './targets.js';

export interface LogEntry {
  id: string;
  /** ISO date (local) */
  date: string;
  meal: Meal;
  /** a food, a dish of the FoodGraph, or a dish it does not have, logged as its ingredients ('mix') */
  kind: 'food' | 'recipe' | 'mix';
  /** food id or recipe id ('mix' for a mix) */
  ref: string;
  /** grams, for a food */
  grams?: number;
  /** portion multiplier, for a recipe */
  scale?: number;
  modifications?: string[];
  /** a mix: what the dish is called */
  name?: string;
  /** a mix: its ingredients, as foods and grams */
  items?: Amount[];
  /** how it was logged, when not by hand: read from a photo of the meal (photo.ts) */
  via?: 'photo';
}

export function entryAmounts(entry: LogEntry): Amount[] {
  if (entry.kind === 'food') return [{ food: entry.ref, grams: entry.grams ?? 0 }];
  // a mix's ingredients that the FoodGraph still has (an id it no longer has is left out, not guessed)
  if (entry.kind === 'mix') return (entry.items ?? []).filter((i) => i && typeof i.food === 'string' && getFood(i.food) && Number.isFinite(i.grams) && i.grams > 0);
  const recipe = getRecipe(entry.ref);
  return recipe ? recipeAmounts(recipe, entry.modifications ?? [], entry.scale ?? 1) : [];
}

export const logTotals = (entries: readonly LogEntry[]): NutrientTotals => sumNutrients(entries.flatMap(entryAmounts));

export type RowStatus = 'below' | 'within' | 'above' | 'unknown' | 'no_reference';

export interface DashboardRow {
  id: string;
  label: { en: string; zh: string };
  unit: string;
  intake: number;
  /** 0..1: share of the logged food for which the source has a value */
  coverage: number;
  kind: 'aim' | 'limit' | 'range';
  low: number | null;
  high: number | null;
  reference: ReferenceType | 'TARGET' | null;
  status: RowStatus;
  /** policy ids behind the reference figure */
  rules: string[];
  fallbackFrom: string | null;
  /** tolerable upper intake level, where one applies to food */
  upperLimit: number | null;
}

const UNIT_TEXT: Record<string, string> = { kcal: 'kcal', g: 'g', mg: 'mg', ug: 'µg' };
const round1 = (n: number) => Math.round(n * 10) / 10;

function status(kind: DashboardRow['kind'], intake: number, low: number | null, high: number | null, coverage: number): RowStatus {
  if (low === null && high === null) return 'no_reference';
  // a total that is a lower bound can still show a limit is exceeded, but cannot show a target is missed
  if (high !== null && intake > high) return 'above';
  if (coverage < 0.5) return 'unknown';
  if (kind !== 'limit' && low !== null && intake < low) return 'below';
  return 'within';
}

export function dashboard(totals: NutrientTotals, targets: NutritionTargets | null, view: 'essential' | 'professional'): DashboardRow[] {
  const rows: DashboardRow[] = [];
  const v = totals.values;
  const c = totals.coverage;
  const push = (row: Omit<DashboardRow, 'status' | 'intake'> & { intake: number }) => rows.push({ ...row, intake: round1(row.intake), status: status(row.kind, row.intake, row.low, row.high, row.coverage) });
  const label = (n: NutrientId) => NUTRIENTS[n].names;
  const unit = (n: NutrientId) => UNIT_TEXT[NUTRIENTS[n].unit] ?? NUTRIENTS[n].unit;

  if (!targets || targets.eligibility.showEnergyNumbers) {
    push({ id: 'energy_kcal', label: label('energy_kcal'), unit: 'kcal', intake: v.energy_kcal, coverage: c.energy_kcal, kind: 'range', low: targets?.energy?.low ?? null, high: targets?.energy?.high ?? null, reference: targets?.energy ? 'TARGET' : null, rules: [], fallbackFrom: null, upperLimit: null });
  }
  const range = (n: NutrientId, t: NutritionTargets['protein']) =>
    push({ id: n, label: label(n), unit: unit(n), intake: v[n], coverage: c[n], kind: 'range', low: t?.low ?? null, high: t?.high ?? null, reference: t ? 'TARGET' : null, rules: t?.basis.rules ?? [], fallbackFrom: t?.basis.fallbackFrom ?? null, upperLimit: null });
  range('protein_g', targets?.protein ?? null);
  if (view === 'professional') {
    range('carbohydrate_g', targets?.carbohydrate ?? null);
    range('fat_g', targets?.fat ?? null);
  }
  push({ id: 'fibre_g', label: label('fibre_g'), unit: 'g', intake: v.fibre_g, coverage: c.fibre_g, kind: 'aim', low: targets?.fibre?.min ?? null, high: null, reference: targets?.fibre ? 'TARGET' : null, rules: targets?.fibre?.basis.rules ?? [], fallbackFrom: targets?.fibre?.basis.fallbackFrom ?? null, upperLimit: null });

  const limit = (id: string, labelText: { en: string; zh: string }, unitText: string, intake: number, coverage: number) => {
    const l = targets?.limits.find((x) => x.quantity === id);
    push({ id, label: labelText, unit: unitText, intake, coverage, kind: 'limit', low: null, high: l?.max ?? null, reference: l ? 'GUIDELINE_LIMIT' : null, rules: l?.basis.rules ?? [], fallbackFrom: l?.basis.fallbackFrom ?? null, upperLimit: null });
  };
  limit('sodium_mg', label('sodium_mg'), 'mg', v.sodium_mg, c.sodium_mg);
  limit('sat_fat_g', label('sat_fat_g'), 'g', v.sat_fat_g, c.sat_fat_g);
  limit('added_sugars_g', { en: 'Added sugars (estimate)', zh: '添加糖(估算)' }, 'g', totals.addedSugarsG, c.sugars_g);
  push({ id: 'veg_fruit_g', label: { en: 'Vegetables and fruit', zh: '蔬菜与水果' }, unit: 'g', intake: totals.vegetablesG + totals.fruitG, coverage: 1, kind: 'aim', low: null, high: null, reference: null, rules: [], fallbackFrom: null, upperLimit: null });

  const done = new Set(rows.map((r) => r.id));
  for (const n of NUTRIENT_IDS) {
    if (done.has(n) || n === 'energy_kcal') continue;
    if (view === 'essential' && !NUTRIENTS[n].essential) continue;
    const ref = targets?.references.find((r) => r.quantity === n) ?? null;
    const ul = targets?.upperLimits.find((r) => r.quantity === n && (r.rule.applies_to ?? 'total_intake') !== 'supplements_and_fortified' && r.rule.applies_to !== 'synthetic_forms') ?? null;
    if (view === 'essential' && !ref) continue;
    push({ id: n, label: label(n), unit: unit(n), intake: v[n], coverage: c[n], kind: 'aim', low: ref?.value ?? null, high: ul?.value ?? null, reference: ref?.reference_type ?? null, rules: [ref?.rule.policy_id, ul?.rule.policy_id].filter((x): x is string => Boolean(x)), fallbackFrom: ref?.fallbackFrom ?? null, upperLimit: ul?.value ?? null });
  }
  return rows;
}
