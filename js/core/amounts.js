// Amounts: grams, millilitres, spoons and portions.

// Weight of one level tablespoon (15 ml) in grams. The first match wins; everything else counts as 15 g.
const TBSP_WEIGHTS = [
  [/riegel|kuchen|torte|gebäck|plätzchen|keks|spekulatius|cookie|biscuit|waffel|cracker|brot\b|brötchen|toast|stollen|kloß|klöß|bonbon|wurst|pilz|gurke|essig|vinegar/, 15],
  [/müsli|muesli|granola/, 7],
  [/flocken|rolled oats|oat flakes|kleie|\bbran\b/, 6],
  [/flakes|flips|chips|popcorn|gepufft|puffreis|puffed|cerealien/, 3],
  [/nougat|nugat|nutella|(nuss|kakao|schoko\w*)\b.*(creme|aufstrich)|schoko\w*(creme|aufstrich)|chocolate spread/, 18],
  [/(nuss|mandel|cashew|sesam)(butter|mus|creme)|peanut butter|nut butter|tahin/, 16],
  [/honig(?!melone)|honey(?!dew)|sirup|syrup|dicksaft|apfelkraut|rübenkraut|melasse/, 21],
  [/konfitüre|marmelade|gelee|fruchtaufstrich|pflaumenmus|\bjam\b|marmalade/, 20],
  [/quark|jogh?urt|yogh?urt|skyr|frischkäse|pudding|dessert|mousse|schmand|cr[eè]me|sahne|sauce|soße|pesto|\bdip\b|hummus|aufstrich|salat|suppe|püree|buttermilch|brei\b/, 15],
  [/butter|margarine|schmalz|\blard\b|kokosfett/, 14],
  [/mayonnaise|remoulade|aioli|öl\b|\boil\b/, 14],
  [/puderzucker|icing sugar/, 8],
  [/\bzucker(?!mais|erbse|frei|reduz)|zucker\b|sugar(?!.?free)/, 13],
  [/grieß|semolina|polenta/, 11],
  [/paniermehl|semmelbrösel|breadcrumb/, 7],
  [/mehl\b|flour|stärke\b|starch|backpulver/, 8],
  [/lösliche\w* .*kaffee|instantkaffee|instant coffee/, 4],
  [/kakaopulver|backkakao|^kakao$|cocoa powder|trinkschokolade|getränkepulver/, 6],
  [/chia/, 11],
  [/leinsamen.*(geschrotet|gemahlen)|ground (linseed|flax)/, 7],
  [/leinsamen|linseed|flaxseed|mohn|poppy/, 10],
  [/sesam|sesame|sonnenblumenkern|sunflower seed|pinienkern|hanfsamen/, 9],
  [/kürbiskern|pumpkin seed/, 8],
  [/(gemahlen|gerieben|ground).*(mandel|nuss|almond|nut)|(mandel|nuss|nüsse|almond|nut)\w*.*(gemahlen|gehackt|gehobelt|ground|chopped)/, 7],
  [/rosinen|sultanin|raisin|cranberr|studentenfutter/, 10],
  [/(parmesan|käse|cheese|mozzarella).*(gerieben|geraspelt|grated)|reibekäse|(gerieben|grated).*(parmesan|käse|cheese)/, 7],
  [/couscous|quinoa|bulgur|hirse|millet/, 11],
  [/\breis\b|\brice\b|linsen?\b|lentil/, 12],
  [/protein\w*(pulver|powder)|whey|eiweißpulver/, 7],
  [/(^|[^e])n[uü]ss(?!ig)|mandel|pistazie|cashew|almond|\bnuts?\b/, 9],
  [/^salz\b|salz$|\bsalt$/, 18],
  [/paprikapulver|pfeffer(?!schote|minz|oni)|zimt|curry\s?pulver|gewürz|\bspice/, 7],
  [/\bpetersilie|schnittlauch|basilikum|dill|kräuter|parsley|chives|\bherbs?\b/, 4],
  [/ketchup|tomatenmark|tomato paste/, 16],
];

/** Best guess for one level tablespoon in grams, from the first name that says enough. The user can correct it per food. */
export function suggestTbsp({ names, liquid = false }) {
  if (liquid) return 15;
  for (const name of names.filter(Boolean)) {
    const main = name.toLowerCase()
      .replace(/\b(ohne|weniger|without|no)\s+\S+/g, '') // "ohne Zuckerzusatz" is not sugar
      .split(/,? (?:mit|with|in|aus|from) |\(/)[0] // muesli with honey is muesli
      .trim();
    const known = TBSP_WEIGHTS.find(([pattern]) => pattern.test(main));
    if (known) return known[1];
  }
  return 15;
}

/** The weight of a spoon as printed on some packs: "40 g (4 EL)". */
export function readTbsp(text = '') {
  const printed = text.match(/([\d.,]+)\s*(?:g|ml)\b.*?([\d.,]+)\s*(?:EL|Essl[öo]ffel|tbsp|tablespoons?)\b/i);
  const each = printed ? parseAmount(printed[1]) / parseAmount(printed[2]) : 0;
  return each >= 2 && each <= 30 ? Math.round(each * 10) / 10 : null;
}

/** The units offered for a food, each with its weight in grams (or ml for drinks). */
export function unitsFor(food) {
  const base = food.liquid ? 'ml' : 'g';
  const units = [
    { id: 'g', label: base, grams: 1, start: 100, step: 10 },
    { id: 'tbsp', label: 'tbsp', grams: food.tbsp, start: 1, step: 1 },
    { id: 'tsp', label: 'tsp', grams: food.tbsp / 3, start: 1, step: 1 },
  ];
  if (food.serving) {
    units.push({ id: 'portion', label: 'portion', grams: food.serving, start: 1, step: 0.5 });
  }
  return units;
}

export const toGrams = (food, qty, unit) =>
  qty * (unitsFor(food).find((u) => u.id === unit)?.grams ?? 1);

/** Reads "1,5" (German keyboards) as well as "1.5". Returns NaN for anything else. */
export function parseAmount(text) {
  const clean = String(text).trim().replace(',', '.');
  return /^\d*\.?\d+$|^\d+\.$/.test(clean) ? Number(clean) : NaN;
}

export function formatNumber(value, maxDecimals) {
  const size = Math.abs(value);
  const decimals = maxDecimals ?? (size >= 100 ? 0 : size >= 1 ? 1 : 2);
  return value.toLocaleString('en-GB', { maximumFractionDigits: decimals });
}

export function describeAmount(food, qty, unit) {
  const found = unitsFor(food).find((u) => u.id === unit);
  const label = !found ? 'g' : unit === 'portion' && qty !== 1 ? 'portions' : found.label;
  return `${formatNumber(qty, 2)} ${label}`;
}
