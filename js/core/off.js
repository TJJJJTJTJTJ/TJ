// Product lookup in Open Food Facts, the free database behind the barcode scan.
import { NUTRIENTS } from './nutrients.js';
import { parseAmount, readTbsp, suggestTbsp } from './amounts.js';
import { findSimilar } from './similar.js';

const FIELDS = [
  'code', 'product_name', 'product_name_de', 'generic_name', 'generic_name_de', 'brands',
  'quantity', 'product_quantity_unit', 'serving_size', 'serving_quantity',
  'categories_tags', 'nutriments', 'image_front_small_url',
];

/** Fetches one product. Returns null when the database does not know the code. */
export async function fetchProduct(gtin, { timeout = 12000, retries = 1 } = {}) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${gtin}.json?fields=${FIELDS.join(',')}`;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    const response = await fetch(url, { signal: abort.signal });
    if (response.status === 404) return null;
    if (response.status >= 500 && retries > 0) {
      // The database is run by volunteers and sometimes busy for a moment.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return fetchProduct(gtin, { timeout, retries: retries - 1 });
    }
    if (!response.ok) throw new Error(`Food database answered ${response.status}`);
    const { product } = await response.json();
    return product ? productToFood(gtin, product) : null;
  } finally {
    clearTimeout(timer);
  }
}

const number = (value) => {
  const n = typeof value === 'string' ? parseFloat(value.replace(',', '.')) : value;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Converts the database record into the app's food format. `tbsp` is null unless the pack names a spoon weight. */
export function productToFood(gtin, product) {
  const genericName = product.generic_name_de || product.generic_name || '';
  // Some names go on after the barcode number: "Arla Kaergarden 4100290068615 Mischstreichfett".
  const [name, description] = (product.product_name_de || product.product_name || genericName).split(/(?:GTIN|EAN)?:?\s*\b\d{8,14}\b/i).map(cleanName);
  const liquid = isLiquid(product);
  return {
    id: `ean:${gtin}`,
    gtin,
    name: name || description || 'Unnamed product',
    brand: (product.brands ?? '').split(',')[0].trim(),
    kind: [genericName || description || '', ...(product.categories_tags ?? [])],
    image: product.image_front_small_url ?? null,
    liquid,
    per100: readNutriments(product.nutriments ?? {}, liquid),
    serving: readServing(product),
    tbsp: readTbsp(product.serving_size),
  };
}

/** Fills the gaps of a product from the most similar generic food: missing nutrients and the weight of a spoon. */
export function completeProduct(product, genericFoods) {
  const match = genericFoods && findSimilar(genericFoods, product);
  const names = [match?.name, product.name, product.kind[0]];
  return { ...product, match, tbsp: product.tbsp ?? suggestTbsp({ names, liquid: product.liquid }) };
}

/** Some names were copied from price tags: "Saltletts Sticks 250g 0.99€ 1kg 3.96€" */
function cleanName(text) {
  const name = text
    .replace(/(€|\d+[.,]\d\d\s*(€|EUR)).*$/i, '')
    .replace(/(^|\s)\d+([.,]\d+)?[\s-]?(kg|g|ml|cl|l|liter)([\s-](packung|flasche|dose|glas|becher))?(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');
  return name || text.trim();
}

function isLiquid({ product_quantity_unit: unit, quantity = '', serving_size: serving = '' }) {
  if (unit) return /^(ml|cl|l)$/i.test(unit);
  return /\d\s*(ml|cl|l|liter|litre)\b/i.test(quantity || serving);
}

const MAX_PORTION = 750; // larger ones are whole bottles or packs

function readServing({ serving_quantity: quantity, serving_size: text = '' }) {
  const grams = number(quantity) ?? parseAmount(text.match(/([\d.,]+)\s*(?:g|ml)\b/i)?.[1] ?? '');
  return grams > 0 && grams <= MAX_PORTION ? grams : null;
}

// What EU labels count as 100 % (Regulation 1169/2011, annex XIII), in the units of nutrients.js.
const LABEL_DAY = {
  vitA: 800, vitD: 5, vitE: 12, vitK: 75, vitC: 80, vitB1: 1.1, vitB2: 1.4, niacin: 16, vitB6: 1.4, folate: 200, vitB12: 2.5,
  biotin: 50, pantothenic: 6, potassium: 2000, calcium: 800, phosphorus: 700, magnesium: 375, iron: 14, zinc: 10, copper: 1,
  manganese: 2, iodine: 150,
};

/**
 * Many entries say 0 for values nobody filled in, and some are typed in the wrong unit (30 g instead of 30 µg).
 * Labels may only list vitamins and minerals in meaningful amounts, so such values are ignored and estimated instead.
 * Drinks are an exception: mineral water lists small amounts.
 */
function isPlausible(key, value, liquid) {
  if (key === 'fibre') return value > 0; // not required on EU labels
  if (!LABEL_DAY[key]) return true;
  const share = value / LABEL_DAY[key];
  return share > (liquid ? 0 : 0.01) && share < 30;
}

function readNutriments(n, liquid) {
  // Powders and mixes sometimes only list values for the prepared food.
  const suffix =
    n['energy-kcal_100g'] == null && n.energy_100g == null && n['energy-kcal_prepared_100g'] != null
      ? '_prepared_100g'
      : '_100g';
  const read = (field) => number(n[field + suffix]);

  const per100 = {};
  for (const { key, off, perGram } of NUTRIENTS) {
    const grams = off.map(read).find((value) => value != null);
    if (grams == null || (key !== 'kcal' && grams > 100)) continue; // more than 100 g per 100 g is a typo
    if (isPlausible(key, grams * perGram, liquid)) per100[key] = grams * perGram;
  }

  const kilojoules = read('energy') ?? read('energy-kj');
  if (per100.kcal == null && kilojoules != null) per100.kcal = kilojoules / 4.184;
  if (per100.salt == null && read('sodium') != null) per100.salt = read('sodium') * 2.5;
  return fixSwappedEnergy(per100);
}

/** Contributors sometimes type the kJ figure into the kcal field; the macros reveal it. */
function fixSwappedEnergy(per100) {
  const { kcal, protein, carbs, fat } = per100;
  if ([kcal, protein, carbs, fat].some((value) => value == null)) return per100;
  const expected = protein * 4 + carbs * 4 + fat * 9 + (per100.fibre ?? 0) * 2;
  if (expected > 20 && kcal / expected > 3.6 && kcal / expected < 4.8) per100.kcal = kcal / 4.184;
  return per100;
}
