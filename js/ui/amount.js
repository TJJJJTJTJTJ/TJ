import { html, useState } from '../../vendor/preact.js';
import { formatNumber, parseAmount, toGrams, unitsFor } from '../core/amounts.js';
import { inGroup } from '../core/nutrients.js';
import { nutrientsIn } from '../core/totals.js';
import { dayDate, dayName } from '../core/dates.js';
import { changeEntry, closeAllSheets, closeSheet, logFood, openSheet, removeEntry, useApp } from '../state.js';
import { Sheet } from './sheet.js';
import { icons } from './icons.js';

const PREVIEW = [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']];
const MICROS = [...inGroup('vitamin'), ...inGroup('mineral')].filter((n) => n.key !== 'salt');
const plain = (value) => String(Math.round(value * 100) / 100);

/** Sets how much of a food was eaten: a new entry, or an existing one to correct. */
export function AmountSheet({ food: given, entry }) {
  const { date } = useApp();
  const [food, setFood] = useState(given);
  const [unitId, setUnitId] = useState(entry?.unit ?? given.lastUnit ?? (given.serving ? 'portion' : 'g'));
  const units = unitsFor(food);
  const unit = units.find((u) => u.id === unitId) ?? units[0];
  const [text, setText] = useState(plain(entry?.qty ?? given.lastQty ?? unit.start));

  const qty = parseAmount(text);
  const grams = toGrams(food, qty, unit.id);
  const valid = grams > 0 && grams <= 5000;
  const parts = nutrientsIn(food, valid ? grams : 0);

  const chooseUnit = (next) => {
    setUnitId(next.id);
    setText(plain(next.start));
  };
  const step = (direction) => {
    const next = (qty > 0 ? qty : 0) + direction * unit.step;
    setText(plain(Math.max(next, unit.step)));
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!valid) return;
    if (entry) {
      await changeEntry({ ...entry, qty, unit: unit.id }, food);
      closeSheet();
    } else {
      await logFood(food, qty, unit.id);
      closeAllSheets();
    }
  };

  return html`
    <${Sheet} title=${entry ? 'Change amount' : 'Add food'}>
      <div class="product">
        ${food.image && html`<img src=${food.image} alt="" onError=${(event) => event.currentTarget.remove()} />`}
        <div>
          <h3>${food.name}</h3>
          <p>${food.brand || food.other || ''}</p>
        </div>
      </div>

      <form class="amount" onSubmit=${submit}>
        <div class="stepper">
          <button type="button" class="round" aria-label="Less" onClick=${() => step(-1)}><${icons.minus} /></button>
          <input inputmode="decimal" autocomplete="off" aria-label=${`Amount in ${unit.label}`} value=${text}
            onInput=${(event) => setText(event.currentTarget.value)} onFocus=${(event) => event.currentTarget.select()} />
          <button type="button" class="round" aria-label="More" onClick=${() => step(1)}><${icons.plus} /></button>
        </div>
        <div class="choices" role="radiogroup" aria-label="Unit">
          ${units.map((u) => html`
            <button key=${u.id} type="button" role="radio" aria-checked=${u.id === unit.id} onClick=${() => chooseUnit(u)}>${u.label}</button>
          `)}
        </div>
        <${UnitWeight} key=${unit.id} food=${food} unit=${unit} grams=${grams} onChange=${(tbsp) => setFood({ ...food, tbsp })} />
        <button class="primary wide" disabled=${!valid}>
          ${entry ? 'Save' : `Add to ${dayName(date).toLowerCase() === 'today' ? 'today' : dayDate(date)}`}
        </button>
      </form>

      <dl class="preview">
        ${PREVIEW.map(([key, label, suffix]) => html`
          <div key=${key}>
            <dt>${label}</dt>
            <dd>${parts[key] ? `${parts[key].estimated ? '≈ ' : ''}${formatNumber(parts[key].amount, key === 'kcal' ? 0 : 1)} ${suffix}` : 'no data'}</dd>
          </div>
        `)}
      </dl>

      <${MicroSource} food=${food} onChange=${(match) => setFood({ ...food, match })} />

      ${entry && html`<button class="danger" onClick=${async () => { await removeEntry(entry); closeSheet(); }}>Remove from this day</button>`}
    <//>
  `;
}

/** Shows what a spoon or portion weighs. Spoon weights are typical values, so they can be corrected. */
function UnitWeight({ food, unit, grams, onChange }) {
  const [text, setText] = useState(plain(food.tbsp));
  const base = food.liquid ? 'ml' : 'g';
  if (unit.id === 'g') return null;
  const total = grams > 0 ? `= ${formatNumber(grams)} ${base}` : '';
  if (unit.id === 'portion') return html`<p class="unit-weight">1 portion is ${formatNumber(food.serving)} ${base} <span>${total}</span></p>`;
  if (food.liquid) return html`<p class="unit-weight">1 ${unit.label} is ${unit.id === 'tbsp' ? 15 : 5} ml <span>${total}</span></p>`;

  const change = (event) => {
    setText(event.currentTarget.value);
    const weight = parseAmount(event.currentTarget.value);
    if (weight >= 1 && weight <= 60) onChange(weight);
  };
  return html`
    <p class="unit-weight">
      <label>1 level tbsp weighs <input inputmode="decimal" autocomplete="off" value=${text} onInput=${change} onFocus=${(event) => event.currentTarget.select()} /> g</label>
      <span>${total}</span>
    </p>
  `;
}

/** Says where the vitamins and minerals come from and lets the user pick a better match. */
function MicroSource({ food, onChange }) {
  if (food.generic) return html`<p class="note">All values come from the German nutrient database (BLS).</p>`;

  const declared = MICROS.filter((n) => food.per100[n.key] != null).length;
  const onLabel = declared === 0 ? 'The label lists no vitamins or minerals' : `The label lists ${declared} of ${MICROS.length} vitamins and minerals`;
  const choose = () => openSheet('search', {
    title: 'Choose a similar food',
    genericOnly: true,
    onPick: (similar) => { onChange(similar); closeSheet(); },
  });
  return html`
    <section class="micro-source">
      <h3>Vitamins and minerals</h3>
      <p>${food.match
        ? html`${onLabel}. Missing values are estimated from a similar food: <strong>${food.match.name}</strong>.`
        : `${onLabel}, and no similar food was found. Choose one to estimate them.`}</p>
      <div class="actions">
        <button onClick=${choose}>${food.match ? 'Change similar food' : 'Choose a similar food'}</button>
        ${food.match && html`<button onClick=${() => onChange(null)}>Don’t estimate</button>`}
      </div>
    </section>
  `;
}
