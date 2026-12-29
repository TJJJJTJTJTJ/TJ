import { html, useState } from '../../vendor/preact.js';
import { BY_KEY, LIMITS, inGroup } from '../core/nutrients.js';
import { describeAmount, formatNumber, toGrams } from '../core/amounts.js';
import { dayDate, dayName, shiftDay, todayKey } from '../core/dates.js';
import { dayTotals, valueOf } from '../core/totals.js';
import { targetsFor } from '../core/targets.js';
import { openSheet, profileOn, showDay, useApp } from '../state.js';
import { NestedRings, SmallRing, percent } from './rings.js';
import { icons } from './icons.js';

const MACROS = [['protein', 'P'], ['carbs', 'C'], ['fat', 'F']];
const PANELS = [['vitamin', 'Vitamins'], ['mineral', 'Minerals']];

export function Overview() {
  const { date, entries, foods } = useApp();
  const [panel, setPanel] = useState(null);
  const targets = targetsFor(profileOn(date));
  const totals = dayTotals(entries, foods);
  const share = (key) => totals[key].amount / targets[key];

  return html`
    <${DayBar} date=${date} />

    <${NestedRings} share=${share('kcal')} amount=${totals.kcal.amount} target=${targets.kcal}
      rings=${MACROS.map(([key, letter]) => ({ key, letter, name: BY_KEY[key].name, share: share(key) }))} />

    <ul class="facts">
      ${MACROS.map(([key, letter]) => html`
        <li key=${key}>
          <button class="fact" onClick=${() => openSheet('nutrient', { nutrient: key })}>
            <span class="fact-letter" aria-hidden="true">${letter}</span>
            <span class="fact-name">${BY_KEY[key].name}</span>
            <span class="fact-amount">${about(totals[key])}${formatNumber(totals[key].amount)} / ${formatNumber(targets[key])} g</span>
            <span class="fact-percent">${percent(share(key))}</span>
            ${key !== 'protein' && html`<span class="fact-detail">${key === 'carbs'
              ? `Sugar ${about(totals.sugar)}${formatNumber(totals.sugar.amount)} g, fibre ${about(totals.fibre)}${formatNumber(totals.fibre.amount)} / ${targets.fibre} g`
              : `Saturated ${about(totals.satfat)}${formatNumber(totals.satfat.amount)} g, max. ${targets.satfat} g`}</span>`}
          </button>
        </li>
      `)}
    </ul>

    <div class="panel-tabs">
      ${PANELS.map(([group, title]) => {
        const goals = inGroup(group).filter((n) => !LIMITS.has(n.key));
        const reached = goals.filter((n) => share(n.key) >= 1).length;
        return html`
          <button key=${group} class="panel-tab" aria-expanded=${panel === group} aria-controls="micros"
            onClick=${() => setPanel(panel === group ? null : group)}>
            <span>${title}</span>
            <small>${reached} of ${goals.length} reached</small>
          </button>
        `;
      })}
    </div>
    <div id="micros">
      ${panel && html`<${Micros} key=${panel} group=${panel} totals=${totals} targets=${targets} share=${share} />`}
    </div>

    <${Eaten} entries=${entries} foods=${foods} />
  `;
}

/** Marks a sum that contains estimated values. */
const about = (total) => (total.estimated > 0 ? '≈ ' : '');

function DayBar({ date }) {
  const today = todayKey();
  const pick = (event) => {
    const value = event.currentTarget.value;
    if (value && value <= today) showDay(value);
  };
  return html`
    <header class="day-bar">
      <button class="icon-button" aria-label="Previous day" onClick=${() => showDay(shiftDay(date, -1))}><${icons.back} /></button>
      <label class="day">
        <strong>${dayName(date)}</strong>
        <span>${dayDate(date)}</span>
        <input type="date" aria-label="Choose a day" value=${date} max=${today} onChange=${pick}
          onClick=${(event) => { try { event.currentTarget.showPicker(); } catch { /* the tap itself opens it */ } }} />
      </label>
      <button class="icon-button" aria-label="Next day" disabled=${date >= today} onClick=${() => showDay(shiftDay(date, 1))}><${icons.next} /></button>
      <button class="icon-button profile-button" aria-label="Your profile" onClick=${() => openSheet('profile')}><${icons.person} /></button>
    </header>
  `;
}

function Micros({ group, totals, targets, share }) {
  const nutrients = inGroup(group);
  const estimated = nutrients.some((n) => totals[n.key].estimated > 0);
  const gaps = new Set(nutrients.filter((n) => n.key !== 'salt').flatMap((n) => totals[n.key].missing.map((food) => food.name)));
  return html`
    <ul class="micros">
      ${nutrients.map(({ key, name, unit }) => {
        const total = totals[key];
        const over = LIMITS.has(key) && share(key) > 1;
        return html`
          <li key=${key}>
            <button class="micro" onClick=${() => openSheet('nutrient', { nutrient: key })}
              aria-label=${`${name}: ${percent(share(key))}, ${formatNumber(total.amount)} of ${LIMITS.has(key) ? 'at most ' : ''}${formatNumber(targets[key])} ${unit}`}>
              <${SmallRing} share=${share(key)} />
              <span class="micro-name">${name}</span>
              <span class="micro-amount">${about(total)}${formatNumber(total.amount)} / ${LIMITS.has(key) ? 'max. ' : ''}${formatNumber(targets[key])} ${unit}</span>
              ${over && html`<span class="micro-over"><${icons.alert} /> Over the limit</span>`}
            </button>
          </li>
        `;
      })}
    </ul>
    ${estimated && html`<p class="note">≈ includes values estimated from similar foods.</p>`}
    ${gaps.size > 0 && html`<p class="note">Some values are missing for ${[...gaps].join(', ')}.</p>`}
  `;
}

function Eaten({ entries, foods }) {
  if (!entries.length) {
    return html`<p class="empty">Nothing logged on this day. Scan a barcode, search for a food or add a saved meal.</p>`;
  }
  return html`
    <section class="eaten" aria-labelledby="eaten-title">
      <header>
        <h2 id="eaten-title">Eaten</h2>
        <button class="text-button" onClick=${() => openSheet('meal', { items: entries })}>Save as meal</button>
      </header>
      <ul class="rows">
        ${entries.map((entry) => {
          const food = foods.get(entry.foodId);
          if (!food) return null;
          const kcal = valueOf(food, 'kcal');
          return html`
            <li key=${entry.id}>
              <button class="row" onClick=${() => openSheet('amount', { food, entry })}>
                <span class="row-main">${food.name}</span>
                <span class="row-side">${kcal ? `${formatNumber((kcal.per100 * toGrams(food, entry.qty, entry.unit)) / 100, 0)} kcal` : 'no data'}</span>
                <span class="row-sub">${[food.brand, describeAmount(food, entry.qty, entry.unit)].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          `;
        })}
      </ul>
    </section>
  `;
}
