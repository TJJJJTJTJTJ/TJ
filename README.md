# Food Rings

A phone app for logging food. Scan a barcode, enter the amount in tablespoons, grams or portions, and see your calories, macros, vitamins and minerals for the day as rings.

It is a website you add to your home screen. There is no account and no server: the diary stays in the browser storage of your phone. The only data sent out is the barcode number, to look up the product.

## What it does

- **Scan** reads the striped barcode (EAN, UPC) and the newer product QR codes (GS1 Digital Link).
- **Search** finds 7,140 generic foods by German or English name.
- **Amounts** can be g or ml, tbsp, tsp or the portion printed on the pack. A tablespoon is level and weighs what is typical for the food (oat flakes 6 g, honey 21 g). You can correct the weight for each food.
- **Rings** show protein, carbs and fat with calories in the middle, and open to 13 vitamins and 9 minerals. Above 100 % a second, darker lap starts.
- **Profile** takes weight, gender, age, height and activity. A change applies from that day on, so past days keep their targets.
- **Meals** save a set of foods that you add with one tap.
- **Days** in the past can be viewed and edited.

German labels rarely list vitamins and minerals. The app estimates missing values from the most similar generic food and marks every sum that contains estimates with ≈. You can change the similar food or turn the estimate off.

## Where the numbers come from

| Data | Source | Licence |
|---|---|---|
| Scanned products | [Open Food Facts](https://de.openfoodfacts.org), looked up live | [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) |
| Generic foods and estimates | Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Deutsche Nährstoffdatenbank. Karlsruhe. [DOI: 10.25826/Data20251217-134202-0](https://doi.org/10.25826/Data20251217-134202-0) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Daily needs | [Reference values of the German Nutrition Society (DGE)](https://www.dge.de/wissenschaft/referenzwerte/) for healthy people | |

- `data/foods.json` is a changed version of the BLS: 30 of its 138 nutrients, some units converted, values rounded to three digits, traces set to 0, drinks marked.
- `tests/products.json` is an extract of 35 products from Open Food Facts.
- Calories use the Mifflin-St Jeor formula with the DGE activity levels, because the DGE formula leaves out height. Where the DGE gives a range (copper, manganese), the lower end counts as 100 %.
- Product records are typed in by volunteers. Vitamin and mineral values of 0 or in an obviously wrong unit are ignored and estimated instead.

The app is not medical advice. The targets do not cover pregnancy, breastfeeding or illness.

## Working on it

There is no build step and nothing to install. The app is plain JavaScript in `js/`, with Preact and the barcode reader in `vendor/` (see `vendor/LICENSES.md`).

```sh
npm start        # serves the app at http://localhost:8080
npm test         # needs Node 22 or newer
npm run release  # run after every change: updates sw.js, so phones load the new version
```

The camera only works on `https://` or `localhost`.

To rebuild the food list, download BLS 4.0 from [blsdb.de](https://blsdb.de/download) and run `python3 tools/build-foods.py <BLS xlsx file>` (needs `openpyxl`).
