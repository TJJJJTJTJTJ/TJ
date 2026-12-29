// Checks search and matching with the real food list and real German products.
// products.json: extract from Open Food Facts (openfoodfacts.org), Open Database License.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex, searchGeneric } from '../js/core/generic.js';
import { completeProduct, productToFood } from '../js/core/off.js';
import { NUTRIENTS } from '../js/core/nutrients.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const list = read('../data/foods.json');
const index = buildIndex(list);
const products = new Map(read('./products.json').map((record) => [record.code, record]));
const scan = (code) => completeProduct(productToFood(code, products.get(code)), index);
const first = (query) => searchGeneric(index, query)[0]?.name;

test('the food list is complete and plausible', () => {
  assert.deepEqual([...list.keys].sort(), NUTRIENTS.map((n) => n.key).sort());
  assert.ok(index.length > 7000);
  for (const { food } of index) {
    const { protein = 0, carbs = 0, fat = 0, kcal } = food.per100;
    assert.ok(food.name && food.other, food.id);
    assert.ok(protein + carbs + fat <= 104, food.name);
    assert.ok(kcal === undefined || (kcal >= 0 && kcal <= 905), food.name);
  }
});

test('finds everyday foods first, in German and English', () => {
  const expected = {
    apfel: 'Apfel roh', äpfel: 'Apfel roh', aepfel: 'Apfel roh', banane: 'Banane roh', ei: /^Hühnerei/, eier: /^Hühnerei/,
    vollkornbrot: 'Vollkornbrot', haferflocken: 'Hafer Flocken', kartoffeln: /^Kartoffel/, möhren: /^(Möhre|Karotte)/,
    magerquark: /^(Speisequark|Quark).*(mager|< 10)/i, skyr: /Skyr|Frischkäse/, olivenöl: 'Olivenöl', honig: 'Honig',
    hähnchenbrust: /^Hähnchen Brust/, putenbrust: /^Pute Brust/, lachs: /^Lachs/, linsen: /^Linse/, nutella: 'Nuss-Nougat-Creme',
    apple: 'Apfel roh', egg: /^Hühnerei/, 'whole milk': /^Vollmilch/, rice: /^Reis/, 'peanut butter': /^Erdnuss/, oats: 'Hafer Flocken',
  };
  for (const [query, name] of Object.entries(expected)) {
    const found = first(query) ?? 'nothing';
    assert.ok(name instanceof RegExp ? name.test(found) : name === found, `${query} → ${found}`);
  }
});

test('search ignores words nobody knows and admits when nothing fits', () => {
  assert.equal(first('Gala Apfel'), 'Apfel roh');
  assert.deepEqual(searchGeneric(index, 'xqzw'), []);
  assert.deepEqual(searchGeneric(index, '   '), []);
});

test('estimates missing values from the right kind of food', () => {
  const expected = {
    20003166: /^Hafer Flocken$/, 4061462842986: /^Vollmilch frisch, 3,5/, 5411188128588: /^Soja-Joghurtalternative/,
    4071800003696: /^Vollkornbrot mit Sonnenblumenkernen/, 5000112576009: /^Colagetränk.*Süßungsmitteln/, 5411188110835: /^Mandeldrink ungesüßt/,
    4056489666028: /^Kidneybohne.*Konserve/, 8076800195057: /^Teigwaren eifrei, roh/, 4061458027458: /Räucherlachs/, 4260335836354: /^Erdnussmus/,
    4061458010351: /^Süßrahmbutter/, 4000521021894: /^Knuspermüslimischung/, 4061463307743: /^Tomatenmark/, 4012359111104: /^Tofu/,
    4061458024068: /^Hummus/, 20005726: /^Studentenfutter/, 4000405004982: /vegan/i, 4311596044573: /^Körniger Frischkäse/,
    4002468210454: /^Schnittkäse/, 4337256202817: /^Weizenvollkorntoastbrot/, 20468583: /^Kichererbse.*Konserve/, 4001513007704: /Mineralwasser/,
    5053990167807: /^Kartoffelchips/, 5411188116028: /^Haferdrink ungesüßt/, 4001743754539: /^Kakaopulver/, 4061462630682: /^Thunfisch im eigenen Saft/,
    4006040007999: /^Nuss-Nougat-Creme/, 4001954161010: /^Butter/, 4017100706004: /Salzstangen/, 4056489135579: /^Olivenöl/,
    20051402: /^Remoulade/, 40345512: /Schokolinsen/, 20353889: /^Müslimischung/, 4056489424918: /^Erdnussbutter/,
  };
  for (const [code, name] of Object.entries(expected)) {
    const food = scan(code);
    assert.match(food.match?.name ?? 'no match', name, food.name);
  }
});

test('suggests what a level tablespoon weighs', () => {
  const grams = { 20003166: 6, 4260335836354: 16, 4006040007999: 18, 4061458010351: 14, 4001743754539: 6, 4000521021894: 7, 4061458024068: 15, 5411188116028: 15 };
  for (const [code, weight] of Object.entries(grams)) assert.equal(scan(code).tbsp, weight, scan(code).name);
  assert.equal(completeProduct(productToFood('1', { product_name: 'Haferflocken', serving_size: '40 g (4 EL)' }), index).tbsp, 10);
  assert.equal(completeProduct(productToFood('1', { product_name: 'Honig' }), null).tbsp, 21); // food list not loaded
  assert.equal(searchGeneric(index, 'honig')[0].tbsp, 21);
  assert.equal(searchGeneric(index, 'porridge')[0].tbsp, 15);
});
