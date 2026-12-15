import { describe, expect, test } from 'vitest';
import {
  FOODS,
  PHOTO_GRAMS,
  PHOTO_MAX_ITEMS,
  PHOTO_PORTIONS,
  RECIPES,
  dishGrams,
  entryAmounts,
  getRecipe,
  logTotals,
  photoCatalog,
  photoItemAmounts,
  photoItemEntry,
  photoPrompt,
  photoRequest,
  readPhotoReply,
  recipeAmounts,
  sumNutrients,
  type LogEntry,
  type PhotoItem,
} from '../src/index.js';

const reading = (reply: unknown) => readPhotoReply(typeof reply === 'string' ? reply : JSON.stringify(reply));

describe('what the model is shown', () => {
  test('every dish with its portion and every food, by id', () => {
    const catalog = photoCatalog();
    for (const r of RECIPES) expect(catalog).toContain(`${r.id} | ${r.names.en} | 1 portion = ${dishGrams(r)} g`);
    for (const f of FOODS) expect(catalog).toContain(`${f.id} | ${f.names.en}`);
  });

  test('the prompt asks for JSON only, never for nutrient figures, with names in the person’s language', () => {
    const zh = photoPrompt('zh');
    expect(zh).toContain('Answer with one JSON object and nothing else');
    expect(zh).toContain('Never give calories or nutrient figures.');
    expect(zh).toContain('in Simplified Chinese');
    expect(photoPrompt('en')).toContain('in English');
    expect(zh).toContain(photoCatalog());
  });

  test('the person’s remark goes with the photo, cut short; none, no remark', () => {
    expect(photoRequest('', 'zh')).toBe('Here is the photo of my meal.');
    expect(photoRequest('  我只吃了\n一半  ', 'zh')).toBe('Here is the photo of my meal.\nMy remark (in Chinese): 我只吃了 一半');
    expect(photoRequest('x'.repeat(500), 'en').length).toBeLessThan(300);
  });
});

describe('reading the reply', () => {
  test('a dish, a food and a dish the FoodGraph does not have', () => {
    const r = reading({
      items: [
        { name: '叻沙', dish: 'laksa', portion: 1.2, confidence: 'high' },
        { name: '可乐', food: 'cola', grams: 330, confidence: 'medium' },
        {
          name: '芝士汉堡',
          ingredients: [
            { food: 'bread-white', grams: 70 },
            { food: 'beef-minced-cooked', grams: 90 },
            { food: 'cheese-cheddar', grams: 20 },
            { food: 'tomato-raw', grams: 20 },
          ],
          confidence: 'low',
        },
      ],
      food: true,
      note: '酱料看不清。',
    });
    expect(r).not.toBeNull();
    expect(r!.dropped).toBe(0);
    expect(r!.food).toBe(true);
    expect(r!.note).toBe('酱料看不清。');
    const [laksa, cola, burger] = r!.items;
    expect(laksa).toEqual({ kind: 'recipe', name: '叻沙', ref: 'laksa', scale: 1.2, confidence: 'high' });
    expect(cola).toEqual({ kind: 'food', name: '可乐', ref: 'cola', grams: 330, confidence: 'medium' });
    expect(burger?.kind).toBe('mix');
    expect(burger && burger.kind === 'mix' ? burger.items.map((i) => i.food) : []).toEqual(['bread-white', 'beef-minced-cooked', 'cheese-cheddar', 'tomato-raw']);
  });

  test('in a code fence or among words, as some models write it', () => {
    const body = { items: [{ name: 'Rice', food: 'rice-white-cooked', grams: 180 }], food: true, note: '' };
    expect(reading('```json\n' + JSON.stringify(body) + '\n```')?.items).toHaveLength(1);
    expect(reading('Here it is: ' + JSON.stringify(body) + ' Enjoy!')?.items).toHaveLength(1);
  });

  test('no JSON at all: null, so the page can say the model did not answer as asked', () => {
    expect(readPhotoReply('I see a bowl of noodles.')).toBeNull();
    expect(readPhotoReply('{not json}')).toBeNull();
    expect(readPhotoReply('[1, 2]')).toBeNull();
  });

  test('ids the FoodGraph does not have are left out and counted, never guessed', () => {
    const r = reading({ items: [{ name: 'Pizza', dish: 'pizza-margherita', portion: 1 }, { name: 'Unicorn', food: 'unicorn-steak', grams: 100 }, { name: 'Rice', food: 'rice-white-cooked', grams: 150 }, 'nonsense', null] });
    expect(r!.items.map((i) => (i.kind === 'mix' ? i.name : i.ref))).toEqual(['rice-white-cooked']);
    expect(r!.dropped).toBe(4);
  });

  test('amounts are kept within bounds; a food without grams is left out', () => {
    const r = reading({
      items: [
        { name: 'a', dish: 'laksa', portion: 40 },
        { name: 'b', dish: 'laksa', portion: 0.01 },
        { name: 'c', dish: 'laksa' },
        { name: 'd', food: 'rice-white-cooked', grams: 99999 },
        { name: 'e', food: 'rice-white-cooked', grams: '0.2' },
        { name: 'f', food: 'rice-white-cooked' },
      ],
    });
    const amounts = r!.items.map((i) => (i.kind === 'recipe' ? i.scale : i.kind === 'food' ? i.grams : -1));
    expect(amounts).toEqual([PHOTO_PORTIONS.max, PHOTO_PORTIONS.min, 1, PHOTO_GRAMS.max, PHOTO_GRAMS.min]);
    expect(r!.dropped).toBe(1);
  });

  test('a dish id given as a food, or a food id as a dish, is still read', () => {
    const laksa = getRecipe('laksa')!;
    const r = reading({ items: [{ name: 'Laksa', food: 'laksa', grams: dishGrams(laksa) / 2 }, { name: 'Rice', dish: 'rice-white-cooked' }] });
    expect(r!.items[0]).toMatchObject({ kind: 'recipe', ref: 'laksa', scale: 0.5 });
    expect(r!.items[1]).toMatchObject({ kind: 'food', ref: 'rice-white-cooked' });
  });

  test('a dish of its own needs a name and at least one known ingredient; repeated ingredients are added up', () => {
    const r = reading({
      items: [
        { ingredients: [{ food: 'rice-white-cooked', grams: 100 }] },
        { name: 'Mystery', ingredients: [{ food: 'nope', grams: 100 }] },
        { name: 'Bowl', ingredients: [{ food: 'rice-white-cooked', grams: 100 }, { food: 'rice-white-cooked', grams: 50 }, { food: 'egg-boiled', grams: -5 }] },
      ],
    });
    expect(r!.items).toEqual([{ kind: 'mix', name: 'Bowl', items: [{ food: 'rice-white-cooked', grams: 150 }], confidence: 'medium' }]);
    expect(r!.dropped).toBe(2);
  });

  test('names are cut short and fall back to the FoodGraph’s; unknown confidence reads as medium', () => {
    const r = reading({ items: [{ name: 'x'.repeat(300), food: 'rice-white-cooked', grams: 100, confidence: 'certain' }, { dish: 'laksa', portion: 1 }] });
    expect(r!.items[0]!.name).toHaveLength(60);
    expect(r!.items[0]!.confidence).toBe('medium');
    expect(r!.items[1]!.name).toBe(getRecipe('laksa')!.names.en);
  });

  test(`at most ${PHOTO_MAX_ITEMS} items; the rest are counted`, () => {
    const many = Array.from({ length: PHOTO_MAX_ITEMS + 3 }, () => ({ name: 'Rice', food: 'rice-white-cooked', grams: 100 }));
    const r = reading({ items: many });
    expect(r!.items).toHaveLength(PHOTO_MAX_ITEMS);
    expect(r!.dropped).toBe(3);
  });

  test('no food in the photo', () => {
    const r = reading({ items: [], food: false, note: 'This is a photo of a cat.' });
    expect(r).toEqual({ items: [], food: false, note: 'This is a photo of a cat.', dropped: 0 });
  });
});

describe('what is logged', () => {
  const items: PhotoItem[] = [
    { kind: 'recipe', name: '叻沙', ref: 'laksa', scale: 0.75, confidence: 'high' },
    { kind: 'food', name: '可乐', ref: 'cola', grams: 330, confidence: 'medium' },
    { kind: 'mix', name: '芝士汉堡', items: [{ food: 'bread-white', grams: 70 }, { food: 'beef-minced-cooked', grams: 90 }], confidence: 'low' },
  ];

  test('each item as a log entry, marked as read from a photo', () => {
    expect(items.map((i) => photoItemEntry(i, '2026-12-15', 'lunch'))).toEqual([
      { date: '2026-12-15', meal: 'lunch', kind: 'recipe', ref: 'laksa', scale: 0.75, via: 'photo' },
      { date: '2026-12-15', meal: 'lunch', kind: 'food', ref: 'cola', grams: 330, via: 'photo' },
      { date: '2026-12-15', meal: 'lunch', kind: 'mix', ref: 'mix', name: '芝士汉堡', items: [{ food: 'bread-white', grams: 70 }, { food: 'beef-minced-cooked', grams: 90 }], via: 'photo' },
    ]);
  });

  test('the logged entries add up to exactly what the photo showed', () => {
    const entries: LogEntry[] = items.map((i, n) => ({ ...photoItemEntry(i, '2026-12-15', 'lunch'), id: `e${n}` }));
    const shown = sumNutrients(items.flatMap(photoItemAmounts));
    const logged = logTotals(entries);
    expect(logged.values.energy_kcal).toBeCloseTo(shown.values.energy_kcal, 6);
    expect(logged.values.protein_g).toBeCloseTo(shown.values.protein_g, 6);
    expect(photoItemAmounts(items[0]!)).toEqual(recipeAmounts(getRecipe('laksa')!, [], 0.75));
  });

  test('a mix’s ingredient the FoodGraph no longer has is left out, not guessed', () => {
    const entry: LogEntry = { id: 'm', date: '2026-12-15', meal: 'dinner', kind: 'mix', ref: 'mix', name: 'Bowl', items: [{ food: 'rice-white-cooked', grams: 150 }, { food: 'gone-food', grams: 50 }, { food: 'egg-boiled', grams: 0 }] };
    expect(entryAmounts(entry)).toEqual([{ food: 'rice-white-cooked', grams: 150 }]);
    expect(entryAmounts({ ...entry, items: undefined })).toEqual([]);
  });
});
