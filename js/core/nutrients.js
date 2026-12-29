// Every nutrient the app tracks. Open Food Facts stores all weights in grams,
// so `perGram` converts its value into the unit shown here.
const MG = 1e3;
const UG = 1e6;

const list = (group, rows) =>
  rows.map(([key, name, unit, off, perGram = 1]) => ({ key, name, unit, group, off, perGram }));

export const NUTRIENTS = [
  ...list('energy', [['kcal', 'Calories', 'kcal', ['energy-kcal']]]),
  ...list('macro', [
    ['protein', 'Protein', 'g', ['proteins']],
    ['carbs', 'Carbs', 'g', ['carbohydrates']],
    ['fat', 'Fat', 'g', ['fat']],
  ]),
  ...list('detail', [
    ['sugar', 'Sugar', 'g', ['sugars']],
    ['fibre', 'Fibre', 'g', ['fiber']],
    ['satfat', 'Saturated fat', 'g', ['saturated-fat']],
  ]),
  ...list('vitamin', [
    ['vitA', 'Vitamin A', 'µg', ['vitamin-a'], UG],
    ['vitC', 'Vitamin C', 'mg', ['vitamin-c'], MG],
    ['vitD', 'Vitamin D', 'µg', ['vitamin-d'], UG],
    ['vitE', 'Vitamin E', 'mg', ['vitamin-e'], MG],
    ['vitK', 'Vitamin K', 'µg', ['vitamin-k'], UG],
    ['vitB1', 'Vitamin B1', 'mg', ['vitamin-b1'], MG],
    ['vitB2', 'Vitamin B2', 'mg', ['vitamin-b2'], MG],
    ['niacin', 'Niacin', 'mg', ['vitamin-pp'], MG],
    ['pantothenic', 'Pantothenic acid', 'mg', ['pantothenic-acid'], MG],
    ['vitB6', 'Vitamin B6', 'mg', ['vitamin-b6'], MG],
    ['biotin', 'Biotin', 'µg', ['biotin'], UG],
    ['folate', 'Folate', 'µg', ['vitamin-b9', 'folates'], UG],
    ['vitB12', 'Vitamin B12', 'µg', ['vitamin-b12'], UG],
  ]),
  ...list('mineral', [
    ['potassium', 'Potassium', 'mg', ['potassium'], MG],
    ['calcium', 'Calcium', 'mg', ['calcium'], MG],
    ['magnesium', 'Magnesium', 'mg', ['magnesium'], MG],
    ['phosphorus', 'Phosphorus', 'mg', ['phosphorus'], MG],
    ['iron', 'Iron', 'mg', ['iron'], MG],
    ['zinc', 'Zinc', 'mg', ['zinc'], MG],
    ['iodine', 'Iodine', 'µg', ['iodine'], UG],
    ['copper', 'Copper', 'mg', ['copper'], MG],
    ['manganese', 'Manganese', 'mg', ['manganese'], MG],
    ['salt', 'Salt', 'g', ['salt']],
  ]),
];

export const KEYS = NUTRIENTS.map((n) => n.key);
export const BY_KEY = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n]));
export const inGroup = (group) => NUTRIENTS.filter((n) => n.group === group);

/** These have a daily maximum instead of an amount to reach. */
export const LIMITS = new Set(['salt', 'satfat']);
