#!/usr/bin/env node
/**
 * Builds packages/nutrition/src/data/foods.generated.json from the hand-reviewed curation file and the
 * USDA FoodData Central SR Legacy download (public domain, CC0 1.0).
 *
 *   node scripts/build-foodgraph.mjs <path-to-FoodData_Central_sr_legacy_food_json_2018-04.json>
 *
 * Every food of packages/nutrition/data/food-curation.json is copied through and gains
 *   per100g     one value per nutrient of the ontology, read from the USDA record by nutrient number;
 *               null when the record has no value for that nutrient (unknown is never written as 0)
 *   provenance  which USDA record the values come from
 *
 * The nutrient ids, their units and their USDA numbers are parsed out of packages/nutrition/src/ontology.ts, so
 * the two cannot drift apart; the script stops if it cannot read that file the way it expects to, or if a USDA
 * value comes in another unit than the ontology gives for that nutrient.
 * The output is deterministic: curation order, fixed key order, one food per line.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ONTOLOGY = resolve(ROOT, 'packages/nutrition/src/ontology.ts');
const CURATION = resolve(ROOT, 'packages/nutrition/data/food-curation.json');
const OUTPUT = resolve(ROOT, 'packages/nutrition/src/data/foods.generated.json');

/** Units the ontology uses; USDA writes them as KCAL, G, MG, UG or with a micro sign. */
const UNITS = ['kcal', 'g', 'mg', 'ug'];
const normaliseUnit = (unit) => String(unit ?? '').toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/^mcg$/, 'ug');

const SOURCE = 'USDA FoodData Central, SR Legacy';
const RELEASE = '2018-04';
const LICENCE = 'CC0 1.0';

/** Key order of a curation entry in the output; anything else in the file is an error (the schema is strict). */
const CURATION_KEYS = [
  'id', 'fdcId', 'names', 'aliases', 'group', 'prep', 'allergens', 'mayContain', 'animalSources', 'pork', 'beef', 'alcohol',
  'portions', 'costTier', 'tags', 'note',
];
const REQUIRED_KEYS = CURATION_KEYS.filter((k) => !['aliases', 'mayContain', 'tags', 'note'].includes(k));

class BuildError extends Error {}
const fail = (message) => {
  throw new BuildError(message);
};
const rel = (path) => relative(process.cwd(), path) || path;

// ---------------------------------------------------------------------------------------------------------
// ontology.ts -> [{ id, unit, usda }]

/** Reads `count` comma-separated arguments (string literals or bare words) starting at `from`. */
function readArguments(source, from, count) {
  const args = [];
  let i = from;
  while (args.length < count) {
    while (/\s/.test(source[i])) i += 1;
    const quote = source[i];
    if (quote === "'" || quote === '"' || quote === '`') {
      let value = '';
      i += 1;
      while (i < source.length && source[i] !== quote) {
        if (source[i] === '\\') i += 1;
        value += source[i];
        i += 1;
      }
      if (i >= source.length) return null;
      i += 1;
      args.push({ kind: 'string', value });
    } else {
      const match = /^[A-Za-z0-9_.$-]+/.exec(source.slice(i, i + 80));
      if (!match) return null;
      i += match[0].length;
      args.push({ kind: 'word', value: match[0] });
    }
    while (/\s/.test(source[i])) i += 1;
    if (args.length < count) {
      if (source[i] !== ',') return null;
      i += 1;
    }
  }
  return args;
}

function readOntology() {
  let source;
  try {
    source = readFileSync(ONTOLOGY, 'utf8');
  } catch (error) {
    fail(`cannot read the nutrient ontology ${rel(ONTOLOGY)}: ${error.message}`);
  }

  const list = /export const NUTRIENT_IDS\s*=\s*\[([\s\S]*?)\]\s*as const/.exec(source);
  if (!list) fail(`${rel(ONTOLOGY)}: cannot find "export const NUTRIENT_IDS = [...] as const"`);
  const ids = [...list[1].matchAll(/['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]);
  if (ids.length === 0) fail(`${rel(ONTOLOGY)}: NUTRIENT_IDS is empty`);
  if (new Set(ids).size !== ids.length) fail(`${rel(ONTOLOGY)}: NUTRIENT_IDS has a repeated id`);

  // def('<id>', '<unit>', '<category>', '<en>', '<zh>', '<usda number>' | null, ...)
  const numbers = new Map();
  for (const call of source.matchAll(/\bdef\(/g)) {
    const args = readArguments(source, call.index + call[0].length, 6);
    if (!args || args[0].kind !== 'string') continue; // the declaration of def itself, or something else
    const [id, unit, , , , usda] = args;
    if (unit.kind !== 'string' || !UNITS.includes(unit.value)) {
      fail(`${rel(ONTOLOGY)}: nutrient "${id.value}": expected one of ${UNITS.join(', ')} as the unit, got ${JSON.stringify(unit.value)}`);
    }
    const isNull = usda.kind === 'word' && usda.value === 'null';
    const isNumber = usda.kind === 'string' && /^\d+$/.test(usda.value);
    if (!isNull && !isNumber) {
      fail(`${rel(ONTOLOGY)}: nutrient "${id.value}": expected a USDA nutrient number or null as the 6th argument of def(), got ${JSON.stringify(usda.value)}`);
    }
    if (numbers.has(id.value)) fail(`${rel(ONTOLOGY)}: nutrient "${id.value}" is defined twice`);
    numbers.set(id.value, { unit: unit.value, usda: isNull ? null : usda.value });
  }

  const missing = ids.filter((id) => !numbers.has(id));
  const extra = [...numbers.keys()].filter((id) => !ids.includes(id));
  if (missing.length || extra.length) {
    fail(
      `${rel(ONTOLOGY)}: NUTRIENT_IDS and the def() entries of NUTRIENTS do not match` +
        (missing.length ? `; no def() found for: ${missing.join(', ')}` : '') +
        (extra.length ? `; def() without an id in NUTRIENT_IDS: ${extra.join(', ')}` : ''),
    );
  }
  const used = new Map();
  for (const id of ids) {
    const { usda } = numbers.get(id);
    if (usda === null) continue;
    if (used.has(usda)) fail(`${rel(ONTOLOGY)}: USDA nutrient number ${usda} is used by both "${used.get(usda)}" and "${id}"`);
    used.set(usda, id);
  }
  return ids.map((id) => ({ id, ...numbers.get(id) }));
}

// ---------------------------------------------------------------------------------------------------------
// curation file

function readCuration() {
  let entries;
  try {
    entries = JSON.parse(readFileSync(CURATION, 'utf8'));
  } catch (error) {
    fail(`cannot read the curation file ${rel(CURATION)}: ${error.message}`);
  }
  if (!Array.isArray(entries) || entries.length === 0) fail(`${rel(CURATION)}: expected a non-empty array of foods`);

  const byId = new Map();
  const byFdcId = new Map();
  entries.forEach((entry, index) => {
    const where = `${rel(CURATION)}: entry ${index + 1}`;
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) fail(`${where} is not an object`);
    if (typeof entry.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)) {
      fail(`${where}: "id" must be a kebab-case string, got ${JSON.stringify(entry.id)}`);
    }
    const name = `${rel(CURATION)}: food "${entry.id}"`;
    if (!Number.isInteger(entry.fdcId) || entry.fdcId <= 0) fail(`${name}: "fdcId" must be a positive integer, got ${JSON.stringify(entry.fdcId)}`);
    for (const key of REQUIRED_KEYS) if (!(key in entry)) fail(`${name}: missing "${key}"`);
    for (const key of Object.keys(entry)) if (!CURATION_KEYS.includes(key)) fail(`${name}: unknown key "${key}"`);
    if (byId.has(entry.id)) fail(`${rel(CURATION)}: duplicate id "${entry.id}" (entries ${byId.get(entry.id)} and ${index + 1})`);
    if (byFdcId.has(entry.fdcId)) {
      fail(`${rel(CURATION)}: duplicate fdcId ${entry.fdcId}: used by "${byFdcId.get(entry.fdcId)}" and "${entry.id}"`);
    }
    byId.set(entry.id, index + 1);
    byFdcId.set(entry.fdcId, entry.id);
  });
  return entries;
}

// ---------------------------------------------------------------------------------------------------------
// USDA SR Legacy

function readUsda(path) {
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`cannot read the USDA SR Legacy JSON ${path}: ${error.message}`);
  }
  const foods = data?.SRLegacyFoods;
  if (!Array.isArray(foods)) fail(`${path}: expected a top-level "SRLegacyFoods" array; is this the SR Legacy JSON download?`);
  const byFdcId = new Map();
  for (const food of foods) byFdcId.set(food.fdcId, food);
  return byFdcId;
}

/** At most four decimal places; the source never needs more. */
const round4 = (value) => Math.round(value * 1e4) / 1e4;

function nutrientValues(record, nutrients, foodId) {
  const unitOf = new Map(nutrients.filter((n) => n.usda !== null).map((n) => [n.usda, n]));
  const amounts = new Map();
  for (const entry of record.foodNutrients ?? []) {
    const number = entry?.nutrient?.number;
    const amount = entry?.amount;
    if (number === undefined || number === null || amount === undefined || amount === null) continue;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
      fail(`USDA record ${record.fdcId} (food "${foodId}"): nutrient ${number} has the amount ${JSON.stringify(amount)}, expected a non-negative number`);
    }
    const key = String(number);
    const wanted = unitOf.get(key);
    if (wanted && normaliseUnit(entry.nutrient.unitName) !== wanted.unit) {
      fail(
        `USDA record ${record.fdcId} (food "${foodId}"): nutrient ${key} is in ${JSON.stringify(entry.nutrient.unitName)}, ` +
          `but the ontology reads "${wanted.id}" in ${wanted.unit}`,
      );
    }
    if (amounts.has(key) && amounts.get(key) !== amount) {
      fail(`USDA record ${record.fdcId} (food "${foodId}"): nutrient ${key} is listed twice with different amounts`);
    }
    amounts.set(key, amount);
  }
  const per100g = {};
  for (const { id, usda } of nutrients) {
    per100g[id] = usda !== null && amounts.has(usda) ? round4(amounts.get(usda)) : null;
  }
  return per100g;
}

// ---------------------------------------------------------------------------------------------------------

function main() {
  const usdaPath = process.argv[2];
  if (!usdaPath || process.argv.length > 3) {
    console.error('usage: node scripts/build-foodgraph.mjs <path-to-SR-Legacy-json>');
    console.error('  the file is the "SR Legacy" JSON download of USDA FoodData Central (release 2018-04)');
    process.exit(2);
  }

  const nutrients = readOntology();
  const curation = readCuration();
  const usda = readUsda(resolve(usdaPath));

  const unknown = curation.filter((entry) => !usda.has(entry.fdcId));
  if (unknown.length) {
    fail(
      `unknown fdcId: no SR Legacy record for ${unknown.map((entry) => `${entry.fdcId} (food "${entry.id}")`).join(', ')}`,
    );
  }

  const foods = curation.map((entry) => {
    const record = usda.get(entry.fdcId);
    if (typeof record.description !== 'string' || record.description === '') {
      fail(`USDA record ${entry.fdcId} (food "${entry.id}") has no description`);
    }
    const food = {};
    for (const key of CURATION_KEYS) if (key in entry) food[key] = entry[key];
    food.per100g = nutrientValues(record, nutrients, entry.id);
    food.provenance = { source: SOURCE, release: RELEASE, fdcId: entry.fdcId, description: record.description, licence: LICENCE };
    return food;
  });

  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `[\n${foods.map((food) => JSON.stringify(food)).join(',\n')}\n]\n`);

  const total = foods.length * nutrients.length;
  const nulls = foods.reduce((sum, food) => sum + Object.values(food.per100g).filter((value) => value === null).length, 0);
  console.log(`${rel(OUTPUT)}: ${foods.length} foods x ${nutrients.length} nutrients, ${nulls} of ${total} values null (no value in the source)`);
}

try {
  main();
} catch (error) {
  if (error instanceof BuildError) {
    console.error(`build-foodgraph: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
