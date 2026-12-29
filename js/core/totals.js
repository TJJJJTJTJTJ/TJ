import { KEYS } from './nutrients.js';
import { toGrams } from './amounts.js';

/** Value per 100 g: the label first, then the similar food it is matched to. */
export function valueOf(food, key) {
  const declared = food.per100[key];
  if (declared != null) return { per100: declared, estimated: false };
  const similar = food.match?.per100[key];
  return similar != null ? { per100: similar, estimated: true } : null;
}

/** Nutrients in one amount of one food, e.g. { kcal: { amount, estimated }, vitC: null }. */
export function nutrientsIn(food, grams) {
  const result = {};
  for (const key of KEYS) {
    const value = valueOf(food, key);
    result[key] = value && { amount: (value.per100 * grams) / 100, estimated: value.estimated };
  }
  return result;
}

/**
 * Adds up a day. Per nutrient: the total, how much of it is estimated,
 * which foods it came from, and which foods have no value for it.
 */
export function dayTotals(entries, foods) {
  const totals = Object.fromEntries(
    KEYS.map((key) => [key, { amount: 0, estimated: 0, sources: [], missing: [] }]),
  );
  for (const entry of entries) {
    const food = foods.get(entry.foodId);
    if (!food) continue;
    const parts = nutrientsIn(food, toGrams(food, entry.qty, entry.unit));
    for (const key of KEYS) {
      const part = parts[key];
      if (!part) {
        totals[key].missing.push(food);
        continue;
      }
      totals[key].amount += part.amount;
      if (part.estimated) totals[key].estimated += part.amount;
      totals[key].sources.push({ entry, food, ...part });
    }
  }
  return totals;
}
