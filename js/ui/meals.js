import { html, useState } from '../../vendor/preact.js';
import { formatNumber, parseAmount, toGrams, unitsFor } from '../core/amounts.js';
import { valueOf } from '../core/totals.js';
import { closeAllSheets, closeSheet, logMeal, openSheet, removeMeal, saveFood, saveMeal, state, useApp } from '../state.js';
import { Sheet } from './sheet.js';
import { icons } from './icons.js';

const kcalOf = (items, foods) =>
  items.reduce((sum, { foodId, qty, unit }) => {
    const food = foods.get(foodId);
    return sum + (food ? ((valueOf(food, 'kcal')?.per100 ?? 0) * toGrams(food, qty, unit)) / 100 : 0);
  }, 0);

const count = (items) => `${items.length} ${items.length === 1 ? 'food' : 'foods'}`;

/** Saved meals, each added to the shown day with one tap. */
export function MealsSheet() {
  const { meals, foods } = useApp();
  const add = async (meal) => {
    await logMeal(meal);
    closeAllSheets();
  };
  return html`
    <${Sheet} title="Meals">
      ${meals.length > 0
        ? html`
          <ul class="rows">
            ${meals.map((meal) => html`
              <li key=${meal.id} class="meal">
                <button class="row" onClick=${() => openSheet('meal', { meal })}>
                  <span class="row-main">${meal.name}</span>
                  <span class="row-sub">${count(meal.items)}, ${formatNumber(kcalOf(meal.items, foods), 0)} kcal</span>
                </button>
                <button class="primary" aria-label=${`Add ${meal.name}`} onClick=${() => add(meal)}>Add</button>
              </li>
            `)}
          </ul>`
        : html`<p class="empty">No saved meals yet. Create one here, or log your foods first and tap “Save as meal” on the overview.</p>`}
      <button class="wide" onClick=${() => openSheet('meal', { items: [] })}>New meal</button>
    <//>
  `;
}

/** Creates a meal from a list of foods, or edits a saved one. */
export function MealSheet({ meal, items = meal.items }) {
  const { foods } = useApp();
  const [name, setName] = useState(meal?.name ?? '');
  const [rows, setRows] = useState(() =>
    items.filter((item) => state.foods.has(item.foodId)).map(({ foodId, qty, unit }, i) => ({ key: i, foodId, unit, text: String(qty) })));

  const parsed = rows.map(({ foodId, unit, text }) => ({ foodId, unit, qty: parseAmount(text) }));
  const complete = rows.length > 0 && parsed.every((item) => item.qty > 0);
  const change = (key, patch) => setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const addFood = () => openSheet('search', {
    title: 'Add to meal',
    onPick: async (food) => {
      if (!state.foods.has(food.id)) await saveFood(food);
      const unit = food.lastUnit ?? (food.serving ? 'portion' : 'g');
      const start = unitsFor(food).find((u) => u.id === unit).start;
      setRows([...rows, { key: Date.now(), foodId: food.id, unit, text: String(food.lastQty ?? start) }]);
      closeSheet();
    },
  });
  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim() || !complete) return;
    await saveMeal({ id: meal?.id, name: name.trim(), items: parsed });
    closeSheet();
  };

  return html`
    <${Sheet} title=${meal ? 'Edit meal' : 'New meal'}>
      <form class="meal-form" onSubmit=${submit}>
        <label class="field">
          <span>Name</span>
          <input autocomplete="off" placeholder="Usual breakfast" value=${name} onInput=${(event) => setName(event.currentTarget.value)} />
        </label>
        <ul class="rows">
          ${rows.map((row) => {
            const food = foods.get(row.foodId);
            const label = unitsFor(food).find((u) => u.id === row.unit)?.label ?? 'g';
            return html`
              <li key=${row.key} class="meal-row">
                <span class="row-main">${food.name}</span>
                <input inputmode="decimal" autocomplete="off" aria-label=${`Amount of ${food.name}`} value=${row.text}
                  onInput=${(event) => change(row.key, { text: event.currentTarget.value })} onFocus=${(event) => event.currentTarget.select()} />
                <span class="unit">${label}</span>
                <button type="button" class="icon-button" aria-label=${`Remove ${food.name}`} onClick=${() => setRows(rows.filter((r) => r.key !== row.key))}><${icons.close} /></button>
              </li>
            `;
          })}
        </ul>
        <button type="button" class="wide" onClick=${addFood}>Add a food</button>
        <p class="note">${count(rows)}, ${formatNumber(kcalOf(parsed.filter((item) => item.qty > 0), foods), 0)} kcal</p>
        <button class="primary wide" disabled=${!name.trim() || !complete}>Save meal</button>
        ${meal && html`<button type="button" class="danger" onClick=${async () => { await removeMeal(meal); closeSheet(); }}>Delete meal</button>`}
      </form>
    <//>
  `;
}
