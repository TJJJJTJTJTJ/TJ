// The built-in list of generic foods (German nutrient database BLS) and the search by name.
import { suggestTbsp } from './amounts.js';
import { ENGLISH, fold, GERMAN, splitEnglish, splitGerman, splitName, table } from './words.js';

let loading = null;
export function loadGenericFoods() {
  loading ??= fetch(new URL('../../data/foods.json', import.meta.url))
    .then((response) => {
      if (!response.ok) throw new Error(`Food list answered ${response.status}`);
      return response.json();
    })
    .then(buildIndex)
    .catch((error) => {
      loading = null; // allow another try
      throw error;
    });
  return loading;
}

/** `data` is { keys: [...], foods: [[id, german, english, liquid, ...values]] }. */
export function buildIndex({ keys, foods }) {
  return foods.map(([id, german, english, liquid, ...values]) => {
    const per100 = {};
    values.forEach((value, i) => {
      if (value != null) per100[keys[i]] = value;
    });
    return {
      code: id, // BLS code; its first letter is the food group
      food: { id: `bls:${id}`, generic: true, name: german, other: english, liquid: Boolean(liquid), per100, serving: null },
    };
  });
}

// ---- Search ----

// Whole words people type → how the food list says it. These replace the typed word: "ei" alone would also find every "Brei".
const SAID_DIFFERENTLY = Object.entries(table({
  ei: 'Hühnerei', eier: 'Hühnerei', eis: 'Speiseeis', cola: 'Colagetränk', hack: 'Hackfleisch', gehacktes: 'Hackfleisch',
  semmel: 'Brötchen', semmeln: 'Brötchen', schrippe: 'Brötchen', 'rote beete': 'Rote Bete', apfelschorle: 'Fruchtsaftschorle Apfel',
  hüttenkäse: 'Körniger Frischkäse', lachsfilet: 'Lachs roh', burger: 'Hamburger', sprudel: 'Mineralwasser', leitungswasser: 'Trinkwasser', nutella: 'Nuss Nougat Creme', sojasoße: 'Sojasauce',
  egg: 'chicken egg', eggs: 'chicken egg', 'scrambled chicken egg': 'scrambled eggs', 'fried chicken egg': 'fried egg',
  'minced meat': 'mince', 'ground meat': 'mince', 'ground beef': 'beef mince', 'minced beef': 'beef mince',
  'oat milk': 'oat drink', 'almond milk': 'almond drink', 'soy milk': 'soya drink', 'rice milk': 'rice drink',
  oats: 'oat flakes', oatmeal: 'oat flakes', 'bell pepper': 'sweet pepper', 'tap water': 'drinking water',
})).map(([from, to]) => [new RegExp(`\\b${from}\\b`, 'g'), to]);

// Cheeses and sausages are named after their kind ("Gouda", "Salami"), only the English names say what they are.
const KIND = table({ käse: 'cheese', wurst: 'sausage' });

// Codes of foods eaten every day. They come before rarer ones when both fit, e.g. cow's milk before sheep's milk for "Milch".
const EVERYDAY = new Set((
  'M111300 M111200 M113300 M113200 M141300 M141200 M713100 M713500 M173800 M402600 M304600 M401500 M501600 M032100 M602700 M710800 ' +
  'E111100 E111132 Q611000 Q630000 B251000 B271000 B101000 B311000 B511000 B314000 C133000 C352000 C352032 C351000 C351032 ' +
  'E401000 E401032 E510000 E500032 C214100 C512300 K110100 K110132 K280100 X654042 G543100 G480100 G105100 G710100 K701100 F603100 ' +
  'V416100 V416182 V486100 V486182 U050100 U010100 U131100 W424000 T410100 T410600 W140000 W211200 W222600 S111000 R111000 ' +
  'N110000 N120000 N410100 N630000 N610100 N710000 N330000 P163000 P151100 P2A3000 P210000 S530000 S241000 S242000 ' +
  'H210100 H120100 H130100 H170100 X912033 X634012 Y720143 Y710142 Y921062 Y921162 S132000 S120000 R132000'
).split(' '));

// People search for plain foods first: dishes, cakes and sweets come after them.
const GROUP_PENALTY = { X: 0.3, Y: 0.3, D: 0.2, S: 0.05, R: 0.05 };
const UNUSUAL = /gebacken|gegrillt|gedünstet|gedämpft|geschmort|frittiert|ohne fett|tiefgefroren|getrocknet|pulver|konserve|abgetropft|kandiert|keimlinge|sprossen|frei|reduziert|angereichert|süßungsmittel|alkohol|\bmus\b|eiklar|eigelb/gi;
const SAYS_LITTLE = /^(roh|raw|gekocht|boiled|frisch|fresh|reif|mature|natur|getrank|infusion|suss|mind|min|max|fett|fat|tr|type|mit|of|in|dry|matter|\d+)$/;
const ENDING = /^(e|n|en|nen|er|ern|es|em|s)$/;

/** How well a typed word fits a word of a food name, from 0 to 1. German compounds end with the main noun. */
function fits(typed, known) {
  if (typed === known) return 1;
  const [short, long] = typed.length < known.length ? [typed, known] : [known, typed];
  if (short.length > 2 && long.startsWith(short) && ENDING.test(long.slice(short.length))) return 1; // walnusse, walnuss
  if (known.endsWith(typed)) return 0.8; // vollmilch is a milch
  if (known.startsWith(typed)) return 0.7; // still typing, or a compound
  if (short.length < 4) return 0;
  if (typed.endsWith(known)) return 0.5; // kirschtomate is a tomate
  return long.includes(short) ? 0.3 : 0;
}

/** The names split into words. Every distinct word is stored once, so that a search compares it only once. */
function prepare(index) {
  const vocabulary = new Map();
  const nameOf = (text, split, isEnglish) => {
    const [main, detail] = splitName(text).map(split);
    const words = [...main, ...detail];
    const share = words.map((word, i) => (SAYS_LITTLE.test(word) ? 0 : i < main.length ? 1 : 0.3));
    const head = share.lastIndexOf(1); // the last main word is the noun in English: "milk chocolate"
    return {
      words,
      ids: words.map((word) => {
        if (!vocabulary.has(word)) vocabulary.set(word, vocabulary.size);
        return vocabulary.get(word);
      }),
      share, // how much of the name each word makes up
      total: share.reduce((sum, value) => sum + value, 0),
      place: words.map((_, i) => (i >= main.length ? 0.85 : isEnglish && i < head ? 0.9 : 1)),
    };
  };
  const names = index.map(({ food, code }) => ({
    german: nameOf(food.name, splitGerman),
    english: nameOf(food.other, splitEnglish, true),
    unusual: (food.name.match(UNUSUAL) ?? []).map(fold),
    bonus: (EVERYDAY.has(code) ? 0.3 : 0) - (GROUP_PENALTY[code[0]] ?? 0) - 0.002 * food.name.length,
  }));
  return { index, names, vocabulary: [...vocabulary.keys()] };
}

let prepared = null;
const preparedFor = (index) => (prepared?.index === index ? prepared : (prepared = prepare(index)));

/** For every typed word: how well each word of the food list fits it or what the food list calls it. */
const typedWords = (query, split, words, vocabulary) =>
  split(query).map((word) => {
    const options = [word, ...(words[word]?.split(' ').slice(-1) ?? [])];
    if (word.length > 4 && word.endsWith('e')) options.push(word.slice(0, -1)); // Pilze → Pilz
    const noodles = word.match(/^(.{3,})nudel$/);
    if (noodles) options.push(`${noodles[1]}teigware`);
    return {
      word,
      fit: vocabulary.map((known) => Math.max(...options.map((option) => fits(option, known)))),
      begins: vocabulary.map((known) => word.length > 5 && known.length > 2 && word.startsWith(known)),
    };
  });

/** "Putenbrust" fits "Pute Brustfilet": the positions of both parts, or null. */
function splitAt({ word, begins }, { words, ids }) {
  for (let i = 0; i < words.length - 1; i++) {
    if (!begins[ids[i]] || word === words[i]) continue;
    const rest = word.slice(words[i].length);
    if (words[i + 1].startsWith(rest)) return [i, i + 1];
    const linked = rest.replace(/^(er|en|es|e|n|s)/, ''); // Rind-er-filet, Pute-n-brust
    for (let j = i + 1; j < words.length && linked.length > 2; j++) if (words[j].startsWith(linked)) return [i, j];
  }
  return null;
}

/** Compares one name with the typed words: how many are missing, and how well the rest fits. */
function compare(name, typed) {
  const explained = new Array(name.ids.length).fill(0);
  let found = 0;
  let missing = 0;
  for (const entry of typed) {
    let best = 0;
    let positions = [];
    for (let i = 0; i < name.ids.length; i++) {
      const fit = entry.fit[name.ids[i]] * name.place[i];
      if (fit > best) [best, positions] = [fit, [i]];
    }
    const parts = best < 0.8 && splitAt(entry, name);
    if (parts) [best, positions] = [0.95, parts];
    if (!best) missing += 1;
    found += best / typed.length;
    for (const i of positions) explained[i] = Math.max(explained[i], best);
  }
  // Names that say little more than what was typed are better: "Apfel roh" before "Apfel-Streuselkuchen".
  const known = name.share.reduce((sum, share, i) => sum + share * explained[i], 0);
  return { missing, found, fit: found + 0.4 * (name.total ? known / name.total : 1) };
}

// Groups X and Y are ready dishes: porridge is no longer as light as oat flakes.
const withTbsp = ({ code, food }) =>
  ({ ...food, tbsp: /^[XY]/.test(code) ? 15 : suggestTbsp({ names: [food.name], liquid: food.liquid }) });

export function searchGeneric(index, query, limit = 40) {
  const asked = SAID_DIFFERENTLY.reduce((text, [from, to]) => text.replace(from, to), fold(query));
  if (!asked) return [];
  const { names, vocabulary } = preparedFor(index);
  const german = typedWords(asked, splitGerman, GERMAN, vocabulary);
  const english = typedWords(asked, splitEnglish, { ...ENGLISH, ...KIND }, vocabulary);

  const hits = names.map((name, i) => {
    const [a, b] = [compare(name.german, german), compare(name.english, english)];
    const { missing, found, fit } = a.missing < b.missing || (a.missing === b.missing && a.fit > b.fit) ? a : b;
    const unusual = name.unusual.filter((word) => !asked.includes(word)).length;
    return { item: index[i], missing, score: fit + name.bonus * (name.bonus > 0 ? found : 1) - 0.08 * unusual };
  });
  // Unknown words ("Gala Apfel") are ignored only if nothing fits all of them.
  const missing = Math.min(german.length - 1, hits.reduce((least, hit) => Math.min(least, hit.missing), Infinity));
  const fitting = hits.filter((hit) => hit.missing === missing).sort((a, b) => b.score - a.score);
  return fitting
    .filter(({ score }) => score > 0.5 * fitting[0].score)
    .slice(0, limit)
    .map(({ item }) => withTbsp(item));
}
