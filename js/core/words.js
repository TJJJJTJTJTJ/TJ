// Makes German and English food names comparable. The food list (BLS) has its own wording:
// noodles are "Teigwaren", an egg is a "Hühnerei", and compounds are often split ("Hafer Flocken").

/**
 * Lower case, no accents or umlauts, one spelling for variants, words separated by single spaces:
 * "Käse-Brötchen" → "kase brotchen", Joghurt and Jogurt → "jogurt", Broccoli and Brokkoli → "brokkoli".
 */
export const fold = (text) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss').replace(/([aou])e/g, '$1')
    .replace(/([gt])h/g, '$1').replace(/cc/g, 'kk').replace(/sosse/g, 'sauce')
    .replace(/[^a-z0-9]+/g, ' ').trim();

/** A lookup table written in normal spelling, used with folded words. */
export const table = (entries) => Object.fromEntries(Object.entries(entries).map(([from, to]) => [fold(from), fold(to)]));

const splitWith = (singular) => (text) => fold(text).split(' ').filter(Boolean).map(singular);
export const splitGerman = splitWith((word) => word.replace(/(e|el|er)n$/, '$1')); // Tomaten → Tomate, Mandeln → Mandel
export const splitEnglish = splitWith((word) => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'));

// Everyday words → the wording of the food list, both in singular.
const PASTA = 'spaghetti spaghettini penne fusilli tagliatelle farfalle rigatoni spirelli linguine maccheroni makkaroni nudel pasta';
export const GERMAN = table({
  ...Object.fromEntries(PASTA.split(' ').map((word) => [word, 'teigware'])),
  mandelmilch: 'mandeldrink', hafermilch: 'haferdrink', sojamilch: 'sojadrink', soyamilch: 'sojadrink', reismilch: 'reisdrink',
  hüttenkäse: 'körniger frischkäse', schafskäse: 'feta', markenbutter: 'butter', margarine: 'pflanzenmargarine',
  cola: 'colagetränk', toast: 'toastbrot', vollkorntoast: 'vollkorntoastbrot', wrap: 'weizentortilla', wraps: 'weizentortilla',
  chips: 'kartoffelchips', mayo: 'mayonnaise', kracker: 'cracker', blaubeere: 'heidelbeere', gummibärche: 'fruchtgummi',
  zartbitterschokolade: 'zartbitter halbbitterschokolade', müsliriegel: 'müsli riegel',
});
export const ENGLISH = table({
  spaghetti: 'pasta', macaroni: 'pasta', noodle: 'pasta', soy: 'soya', bun: 'roll', gummi: 'gum', minced: 'mince', cooked: 'boiled',
});

/** Splits a name into its main part and the details after a comma, a bracket, "mit", "aus" or "für". */
export function splitName(name) {
  const cut = name.search(/,| mit | with | \(| aus | made from | für | for /);
  return cut > 0 ? [name.slice(0, cut), name.slice(cut)] : [name, ''];
}
