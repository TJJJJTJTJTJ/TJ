import test from 'node:test';
import assert from 'node:assert/strict';
import { gtinFromScan, normaliseGtin, isShopCode } from '../js/core/codes.js';
import { describeAmount, parseAmount, readTbsp, suggestTbsp, toGrams, unitsFor } from '../js/core/amounts.js';
import { fetchProduct, productToFood } from '../js/core/off.js';
import { dayTotals } from '../js/core/totals.js';
import { energyNeed, profileProblems, targetsFor } from '../js/core/targets.js';

test('reads the product number from every kind of code', () => {
  assert.equal(gtinFromScan('4000417025005'), '4000417025005'); // EAN-13
  assert.equal(gtinFromScan('20005825'), '20005825'); // EAN-8
  assert.equal(gtinFromScan('012345678905'), '0012345678905'); // UPC-A
  assert.equal(gtinFromScan('https://id.gs1.org/01/04000417025005/10/AB12?17=271231'), '4000417025005');
  assert.equal(gtinFromScan('https://marke.de/01/04000417025005'), '4000417025005');
  assert.equal(gtinFromScan('(01)04000417025005(17)271231'), '4000417025005');
  assert.equal(gtinFromScan(']d20104000417025005'), '4000417025005');
  assert.equal(gtinFromScan('https://marke.de/produkt?ean=4000417025005'), '4000417025005');
});

test('rejects misreads and plain website links', () => {
  assert.equal(gtinFromScan('4000417025006'), null); // wrong check digit
  assert.equal(gtinFromScan('https://www.marke.de/gewinnspiel'), null);
  assert.equal(gtinFromScan('WIFI:S:cafe;;'), null);
  assert.equal(normaliseGtin('123'), null);
});

test('maps multipack and short codes to the single item', () => {
  assert.equal(normaliseGtin('14000417025002'), '4000417025005');
  assert.equal(normaliseGtin('0000020005825'), '20005825');
  assert.ok(isShopCode('2012345012346'));
  assert.ok(!isShopCode('20005825')); // discounters use short codes starting with 2 for their brands
});

test('reads amounts typed with a German or an English keyboard', () => {
  assert.equal(parseAmount('1,5'), 1.5);
  assert.equal(parseAmount(' 2.25 '), 2.25);
  assert.equal(parseAmount('.5'), 0.5);
  assert.ok(Number.isNaN(parseAmount('')));
  assert.ok(Number.isNaN(parseAmount('1,000,5')));
  assert.ok(Number.isNaN(parseAmount('abc')));
  assert.ok(Number.isNaN(parseAmount('-3')));
});

test('converts spoons with the weight of the food', () => {
  const weights = {
    'Natives Olivenöl extra': 14, 'Zarte Haferflocken': 6, 'Erdnussbutter Creamy': 16, 'Knusper-Müsli Honig': 7, 'Weizenmehl Type 405': 8,
    // Only the main word counts, not flavours, preserving oil or what is left out.
    Buttermilch: 15, 'Thunfisch in Sonnenblumenöl': 15, 'Apfelmus ohne Zucker': 15, 'Frischkäse Kräuter': 15, Butterkekse: 15, Honigmelone: 15,
  };
  for (const [name, grams] of Object.entries(weights)) assert.equal(suggestTbsp({ names: [name] }), grams, name);
  assert.equal(suggestTbsp({ names: [null, 'Bionella', 'Nuss-Nougat-Creme'] }), 18); // the first name that says enough
  assert.equal(suggestTbsp({ names: ['Rapsöl'], liquid: true }), 15); // 15 ml, values are per 100 ml
  assert.equal(readTbsp('40 g (4 EL)'), 10);
  assert.equal(readTbsp('30 g'), null);

  const honey = { tbsp: 21, serving: 20 };
  assert.equal(toGrams(honey, 2, 'tbsp'), 42);
  assert.equal(toGrams(honey, 3, 'tsp'), 21);
  assert.equal(toGrams(honey, 0.5, 'portion'), 10);
  assert.equal(toGrams(honey, 75, 'g'), 75);
  assert.equal(describeAmount(honey, 1.5, 'tbsp'), '1.5 tbsp');
  assert.equal(describeAmount({ tbsp: 15, liquid: true }, 250, 'g'), '250 ml');
  assert.deepEqual(unitsFor({ tbsp: 15 }).map((u) => u.id), ['g', 'tbsp', 'tsp']);
});

test('converts database records', () => {
  const food = productToFood('4000000000006', {
    product_name: 'Oat drink', product_name_de: 'Haferdrink Calcium', brands: 'Marke, Konzern', quantity: '1 l',
    serving_quantity: '200', serving_size: '200 ml',
    nutriments: { energy_100g: 192, fat_100g: 1.5, 'saturated-fat_100g': '0.2', carbohydrates_100g: 6.6, proteins_100g: 0.8,
      sodium_100g: 0.04, calcium_100g: 0.12, 'vitamin-d_100g': 0.00000075, 'vitamin-c_100g': 250, sugars_100g: '' },
  });
  assert.equal(food.name, 'Haferdrink Calcium');
  assert.equal(food.brand, 'Marke');
  assert.equal(food.liquid, true);
  assert.equal(food.serving, 200);
  assert.equal(food.tbsp, null); // not printed on the pack
  assert.equal(Math.round(food.per100.kcal), 46);
  assert.equal(food.per100.satfat, 0.2);
  assert.equal(food.per100.calcium, 120);
  assert.equal(food.per100.vitD, 0.75);
  assert.equal(food.per100.salt, 0.1);
  assert.equal(food.per100.vitC, undefined); // 250 g per 100 g is a typo
  assert.equal(food.per100.sugar, undefined);
});

test('cleans names copied from price tags', () => {
  const name = (text) => productToFood('1', { product_name: text }).name;
  assert.equal(name('Saltletts Sticks 250g 0.99€ 1kg 3.96€ GTIN 4018077'), 'Saltletts Sticks');
  assert.equal(name('H-Vollmilch 3,5 % Fett 4061462842986 H-Vollmilch'), 'H-Vollmilch 3,5 % Fett');
  assert.equal(productToFood('1', { product_name: 'Kaergarden 4100290068615 Mischstreichfett' }).kind[0], 'Mischstreichfett');
  assert.equal(name('Kernige Haferflocken 500 g'), 'Kernige Haferflocken');
  assert.equal(name('5,0 Original'), '5,0 Original');
  assert.equal(name(''), 'Unnamed product');
});

test('ignores filler zeros and values in the wrong unit, so they are estimated instead', () => {
  const { per100 } = productToFood('1', { quantity: '500 g', nutriments: {
    'vitamin-b1_100g': 0, 'vitamin-b9_100g': 0.00005, 'vitamin-b12_100g': 0.25, iron_100g: 0.0042, calcium_100g: 0, fiber_100g: 0, sugars_100g: 0,
  } });
  assert.equal(per100.vitB1, undefined);
  assert.equal(Math.round(per100.folate), 50);
  assert.equal(per100.vitB12, undefined); // 250,000 µg
  assert.equal(per100.iron.toFixed(1), '4.2');
  assert.equal(per100.calcium, undefined);
  assert.equal(per100.fibre, undefined);
  assert.equal(per100.sugar, 0); // a real zero: sugar must be on the label
  // Mineral water lists small amounts.
  assert.equal(productToFood('1', { quantity: '1 l', nutriments: { magnesium_100g: 0.0011 } }).per100.magnesium.toFixed(1), '1.1');
});

test('takes no whole bottle or pack as a portion', () => {
  const portion = (quantity) => productToFood('1', { serving_quantity: quantity }).serving;
  assert.equal(portion(30), 30);
  assert.equal(portion('330'), 330);
  assert.equal(portion(1500), null);
  assert.equal(portion(0), null);
  assert.equal(productToFood('1', { serving_size: '2 Scheiben (50 g)' }).serving, 50);
});

test('asks the product database again once when it is busy', async (t) => {
  const answers = (...statuses) => {
    const mock = t.mock.method(globalThis, 'fetch', async () => {
      const status = statuses[Math.min(mock.mock.callCount(), statuses.length - 1)];
      return new Response(JSON.stringify({ product: { product_name: 'Müsli' } }), { status });
    });
    return mock;
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const lookUp = async () => {
    const result = fetchProduct('4000417025005').then((food) => food?.name ?? null, (error) => error.message);
    for (let i = 0; i < 20; i++) await Promise.resolve();
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(1000);
    return result;
  };
  answers(503, 200);
  assert.equal(await lookUp(), 'Müsli');
  answers(503);
  assert.equal(await lookUp(), 'Food database answered 503');
  answers(404);
  assert.equal(await lookUp(), null);
});

test('repairs kJ typed into the kcal field', () => {
  const { per100 } = productToFood('1', { nutriments: { 'energy-kcal_100g': 1554, fat_100g: 7, carbohydrates_100g: 58.7, proteins_100g: 13.5, fiber_100g: 10 } });
  assert.equal(Math.round(per100.kcal), 371);
});

test('adds up a day and keeps estimates and gaps visible', () => {
  const foods = new Map([
    ['a', { id: 'a', name: 'Oats', tbsp: 6, per100: { kcal: 370, protein: 13 }, match: { id: 'x', name: 'Oat flakes', per100: { protein: 12, iron: 4 } } }],
    ['b', { id: 'b', name: 'Mystery bar', tbsp: 15, per100: { kcal: 400 } }],
  ]);
  const totals = dayTotals([
    { id: 1, foodId: 'a', qty: 10, unit: 'tbsp' },
    { id: 2, foodId: 'b', qty: 50, unit: 'g' },
    { id: 3, foodId: 'deleted', qty: 50, unit: 'g' },
  ], foods);
  assert.equal(totals.kcal.amount, 222 + 200);
  assert.equal(totals.protein.amount, 7.8); // the label wins over the estimate
  assert.equal(totals.protein.estimated, 0);
  assert.equal(totals.iron.amount, 2.4);
  assert.equal(totals.iron.estimated, 2.4);
  assert.deepEqual(totals.iron.missing.map((f) => f.id), ['b']);
});

test('daily needs follow weight, gender, age, height and activity', () => {
  const him = { weight: 75, height: 180, age: 30, gender: 'm', activity: 'sitting', sport: false };
  assert.equal(energyNeed(him), 2420); // (750 + 1125 - 150 + 5) × 1.4
  assert.equal(energyNeed({ ...him, gender: 'f' }), 2190);
  assert.ok(energyNeed({ ...him, weight: 80 }) > energyNeed(him));
  assert.ok(energyNeed({ ...him, height: 190 }) > energyNeed(him));
  assert.ok(energyNeed({ ...him, sport: true }) > energyNeed(him));

  // DGE guide values for the reference man and woman, 25 to 50 years: 2300 and 1800 kcal at low activity.
  assert.ok(Math.abs(energyNeed({ ...him, weight: 70.7, height: 179.2, age: 38 }) - 2300) < 50);
  assert.ok(Math.abs(energyNeed({ ...him, gender: 'f', weight: 60, height: 165.1, age: 38 }) - 1800) < 50);

  const targets = targetsFor(him);
  assert.equal(targets.protein, 60);
  assert.equal(targetsFor({ ...him, age: 70 }).protein, 75);
  const kcalFromMacros = targets.protein * 4 + targets.carbs * 4 + targets.fat * 9 + targets.fibre * 2;
  assert.ok(Math.abs(kcalFromMacros - targets.kcal) < 15);
  // DGE reference values that differ by age and gender.
  const her = { ...him, gender: 'f' };
  assert.deepEqual([targets.iron, targets.zinc, targets.magnesium, targets.vitC], [11, 14, 350, 110]);
  assert.deepEqual([18, 30, 55].map((age) => targetsFor({ ...her, age }).iron), [16, 16, 14]);
  assert.deepEqual([18, 30].map((age) => targetsFor({ ...her, age }).calcium), [1200, 1000]);
  // Above BMI 25 the protein need stops growing with weight.
  assert.equal(targetsFor({ ...him, weight: 120 }).protein, targetsFor({ ...him, weight: 100 }).protein);
});

test('rejects implausible profiles', () => {
  const ok = { weight: 75, height: 180, age: 30, gender: 'm', activity: 'sitting' };
  assert.deepEqual(profileProblems(ok), {});
  assert.deepEqual(Object.keys(profileProblems({ ...ok, weight: NaN, age: 30.5, gender: null })), ['weight', 'age', 'gender']);
});
