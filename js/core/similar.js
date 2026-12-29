// Finds the generic food most similar to a scanned product, so that vitamins and
// minerals missing on the label can be estimated. Three things are compared:
// the German name, the English product categories, and the nutrition label.
import { ENGLISH, fold, GERMAN, splitEnglish, splitGerman, splitName, table } from './words.js';

// ---- Words ----

// Words that do not tell what a food is. Sugar and salt are judged by the label instead.
const IGNORED = new Set(
  fold('mit und oder in im aus der die das des dem den von vom für auf zum zur am an ohne art nach ein eine einer ' +
    'bio original classic klassik klassisch fein feine feiner feines extra mind max min fett tr type stück packung pack neu nord ' +
    'griechisch griechische griechischer griechisches gesalzen ungesalzen gesüsst ungesüsst high protein ' +
    'and or with without the of from their for made based food product other various style plant beverage preparation ' +
    'substitute snack grocery matter dry fat greek sweetened unsweetened salted unsalted').split(' '),
);

// Words on packs → the wording of the food list, in addition to the everyday words shared with the search.
const PACK_GERMAN = { ...GERMAN, ...table({
  sojagurt: 'soja joghurtalternative', sojaprodukt: 'soja joghurtalternative', energy: 'colagetränk', energydrink: 'colagetränk',
  sriracha: 'sambal', chilisauce: 'sambal', sandwich: 'toastbrot', sandwichbrot: 'toastbrot', buns: 'brötche', goldbäre: 'fruchtgummi',
  stapelchips: 'kartoffelchips',
}) };
const PACK_ENGLISH = { ...ENGLISH, ...table({
  chewing: '', sport: 'isotonic', sandwich: 'toast', drink: '', kernel: '', whole: 'wholemeal', lasagna: 'pasta', sriracha: 'chilli',
}) };
const CATEGORIES = {
  'cereal bars': 'muesli bars', 'energy drinks': 'cola', 'hot sauces': 'chilli sauce', 'chewing gums': '',
  'sliced cheeses': 'semi hard cheese', 'cocoa and hazelnuts spreads': 'nut nougat cream', 'non dairy yogurts': 'yogurt alternative',
};

const useful = (word) => word.length > 1 && !/\d|geschmack/.test(word) && !IGNORED.has(word);
const translate = (words, wording) => words.filter(useful).flatMap((word) => (wording[word] ?? word).split(' ')).filter(Boolean);
const germanWords = (text) =>
  translate(splitGerman(text).map((word) => word.replace(/(.{3})(zubereitung|mischung)$/, '$1')), PACK_GERMAN); // Käsezubereitung is Käse
const englishWords = (text) => translate(splitEnglish(text), PACK_ENGLISH);

// The beginning of a name says what the food is, the part after a comma or "mit" only describes it.
const DETAIL = 0.4;
const DESCRIBING = /^(mild|gesauert|frisch|roh|raw|fettarm|natur|getrocknet|tiefgefroren|reif|mature|pasteurised|full|half|eifrei|free|schoko|vanille)$/;

function weighWords(name, toWords) {
  const [main, detail] = splitName(name).map(toWords);
  return [
    ...main.map((word) => ({ word, weight: DESCRIBING.test(word) ? DETAIL : 1 })),
    ...detail.map((word) => ({ word, weight: DETAIL })),
  ];
}

/** Adds one-word forms the food list may use: "Kidney Bohnen" → Kidneybohnen, "Teigwaren aus Vollkorn" → Vollkornteigwaren. */
function withCompounds(words, rarity) {
  const mains = words.filter(({ weight }) => weight === 1);
  const joined = words.flatMap(({ word, weight }, i) => [
    ...(words[i + 1] ? [{ word: word + words[i + 1].word, weight: words[i + 1].weight }] : []),
    ...(weight < 1 ? mains.map((main) => ({ word: word + main.word, weight: 1 })) : []),
  ]);
  return [...words, ...joined.filter(({ word }) => rarity.has(word))];
}

const ENDING = /^(e|n|en|er|es|em|s)$/;

/** How much a product word says the same as a word of the food list, from 0 to 1. German compounds end with the main noun. */
function likeness(word, known) {
  if (word === known) return 1;
  const [short, long] = word.length < known.length ? [word, known] : [known, word];
  if (short.length < 4 || !long.includes(short)) return 0;
  if (long.startsWith(short)) return ENDING.test(long.slice(short.length)) ? 0.95 : 0.5; // veganer, vegan; hafer, haferflocken
  if (word.endsWith(known)) return 0.8; // krauterquark is quark
  if (known.endsWith(word)) return 0.6; // joghurt may be a trinkjoghurt
  return 0.3;
}

/** "weizen", "vollkorn" and "toastbrot" together say all of "weizenvollkorntoastbrot": the share of letters they cover. */
function coveredTogether(words, known) {
  const letters = new Array(known.length).fill(false);
  for (const word of words) letters.fill(true, known.indexOf(word), known.indexOf(word) + word.length);
  return letters[known.length - 1] ? letters.filter(Boolean).length / known.length : 0;
}

// ---- Comparing names ----

let prepared = null; // the food list split into words, done once
function prepare(index) {
  if (prepared?.index === index) return prepared;
  const foods = index.map(({ food, code }) => ({
    food,
    group: code[0], // the first letter of a BLS code is the food group
    german: weighWords(food.name, germanWords),
    english: weighWords(food.other, englishWords),
  }));
  // Rare words say more about a food than common ones like "gekocht": 1 for unique words, towards 0 for common ones.
  const rarityOf = (language) => {
    const counts = new Map();
    for (const item of foods) for (const { word } of item[language]) counts.set(word, (counts.get(word) ?? 0) + 1);
    return new Map([...counts].map(([word, count]) => [word, 1 - Math.log(count) / Math.log(foods.length)]));
  };
  prepared = { index, foods, german: rarityOf('german'), english: rarityOf('english') };
  return prepared;
}

/** Returns a function that scores from 0 to 1 how well the name of a generic food fits these product words. */
function nameScorer(productWords, rarity) {
  const list = new Map();
  const parts = new Map(); // words of the food list that contain several product words
  for (const { word, weight } of productWords) {
    if (list.has(word)) continue;
    const like = new Map();
    let importance = 0;
    for (const [known, rare] of rarity) {
      const value = likeness(word, known);
      if (!value) continue;
      like.set(known, value);
      importance = Math.max(importance, value * rare * weight);
      if (word.length < known.length) parts.set(known, [...(parts.get(known) ?? []), word]);
    }
    if (importance) list.set(word, { like, importance, weight });
  }
  for (const [known, words] of parts) {
    const together = words.length > 1 ? 0.95 * coveredTogether(words, known) : 0;
    for (const word of words) if (together > list.get(word).like.get(known)) list.get(word).like.set(known, together);
  }
  const known = [...list.values()];
  const total = known.reduce((sum, { importance }) => sum + importance, 0);
  if (!total) return () => 0;
  // If only describing words are known ("Schoko"), the name says little about what the food is.
  const certainty = 0.4 + 0.6 * Math.max(...known.map(({ weight }) => weight));

  return (nameWords) => {
    const covered = new Array(known.length).fill(0); // how well each product word is found in the name
    let named = 0;
    let explained = 0;
    for (const { word, weight } of nameWords) {
      let best = 0;
      for (let i = 0; i < known.length; i++) {
        const value = known[i].like.get(word) ?? 0;
        if (value > best) best = value;
        if (value > covered[i]) covered[i] = value;
      }
      const share = weight * rarity.get(word);
      named += share;
      explained += share * best;
    }
    if (!explained) return 0;
    const found = known.reduce((sum, { importance }, i) => sum + importance * covered[i], 0);
    return certainty * Math.sqrt((explained / named) * (found / total));
  };
}

// ---- Comparing nutrition labels ----

// Per 100 g: a difference that is still normal, plus this share of the larger value, and the weight.
const LABEL = {
  kcal: [15, 0.15, 1], protein: [1, 0.2, 1.5], carbs: [2, 0.2, 1], fat: [1, 0.2, 1.5],
  sugar: [2, 0.25, 1], satfat: [1, 0.3, 0.5], fibre: [2, 0.4, 0.5], salt: [0.3, 0.3, 1],
};

/** 0 for the same nutrition label, 1 for a completely different one, null if the product has none. */
function labelDistance(a, b) {
  let sum = 0;
  let weights = 0;
  for (const key in LABEL) {
    if (a[key] == null || b[key] == null) continue;
    const [fixed, share, weight] = LABEL[key];
    const difference = Math.abs(a[key] - b[key]) / (fixed + share * Math.max(a[key], b[key]));
    sum += weight * Math.min(1, difference / 3);
    weights += weight;
  }
  return weights ? sum / weights : null;
}

// ---- Putting it together ----

const PLANT_BASED = /vegan|veggie|vegetari|pflanzlich|meat-(analogues|alternatives)|(dairy|milk|cheese)-substitutes|non-dairy/;
const FROM_ANIMALS = 'MTUVW'; // BLS groups: dairy, fish, meat, poultry and game, sausages
const HOME_COOKED = 'XY';
const WITH_ANIMAL_FOOD = /kalb|rind|schwein|hähn|huhn|hühn|pute|lamm|fisch|lachs|hack|speck|schinken|wurst|fleisch|\bei\b|eier|milch|sahne|käse|quark|joghurt|butter/i;
const READY_MADE = /meal|pizza|soup|suppe|eintopf|salad|salat|dish|gericht|gulasch|sushi|burger|pudding|mousse|pesto|sauce|soße|\bdip|ice-cream|dumpling|falafel|german-pasta/;
const FORTIFIED = /angereichert|fortified|margarine/i;
const ADDED = ['vitD', 'vitB12', 'vitB6', 'niacin', 'pantothenic', 'folate', 'calcium'];
const SPECIAL = /glutenfrei|laktosefrei|eiweißarm|natriumarm|zuckerfrei|alkoholhaltig|alkoholfrei|koffeinfrei|probiotisch|\bgesalzen|paniert|gebraten|gegrillt|gedünstet/g;
const DRINK = /drink|getränk|saft|wasser|schorle|limonade|cola|smoothie|milch/;

/** The best matches with their scores, best first. */
export function rankSimilar(index, product, limit = 5) {
  const { foods, german, english } = prepare(index);
  const [genericName, ...tags] = product.kind;
  const text = [product.name, ...product.kind].join(' ').toLowerCase();
  const categories = tags
    .filter((tag) => /^en:[a-z-]+$/.test(tag)) // anything else is free text in some language
    .map((tag) => tag.slice(3).replace(/-/g, ' ').replace(new RegExp(Object.keys(CATEGORIES).join('|')), (known) => CATEGORIES[known]));

  const scoreGerman = nameScorer(
    [product.name, genericName].flatMap((name) => withCompounds(weighWords(name, germanWords), german)),
    german,
  );
  const scoreEnglish = nameScorer(
    // Categories run from general to specific, so later ones count more.
    categories.flatMap((category, i) => englishWords(category).map((word) => ({ word, weight: 0.3 + (0.7 * (i + 1)) / categories.length }))).reverse(),
    english,
  );
  const plantBased = PLANT_BASED.test(text);
  const fortified = FORTIFIED.test(text) || ADDED.some((key) => product.per100[key] > 0);
  const drink = (tags.includes('en:beverages') || (product.liquid && (!categories.length || DRINK.test(product.name.toLowerCase())))) &&
    !/powder|pulver/.test(text);
  const readyMade = READY_MADE.test(text);

  const results = [];
  for (const { food, group, german: germanName, english: englishName } of foods) {
    const homeCooked = HOME_COOKED.includes(group);
    if (plantBased && (FROM_ANIMALS.includes(group) || (homeCooked && WITH_ANIMAL_FOOD.test(food.name)))) continue;

    const byGerman = scoreGerman(germanName);
    const byEnglish = scoreEnglish(englishName);
    const distance = labelDistance(product.per100, food.per100);
    let score = 0.65 * Math.max(byGerman, byEnglish) + 0.35 * Math.min(byGerman, byEnglish);
    score -= distance == null ? 0.2 : 0.4 * distance + 0.8 * distance ** 2; // a very different label means another food
    if (FORTIFIED.test(food.name) !== fortified) score -= 0.05;
    if (food.liquid !== drink) score -= drink ? 0.15 : 0.05;
    if (homeCooked && !readyMade) score -= 0.25;
    if (food.name.match(SPECIAL)?.some((word) => !text.includes(word.replace('gesalzen', 'salz')))) score -= 0.1;
    results.push({ food, score, byGerman, byEnglish, distance });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** The most similar generic food, or null if nothing is similar enough. */
export function findSimilar(index, product) {
  const [best] = rankSimilar(index, product, 1);
  return best?.score > 0.1 ? best.food : null;
}
