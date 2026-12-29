import { html } from '../../vendor/preact.js';
import { BY_KEY, LIMITS } from '../core/nutrients.js';
import { describeAmount, formatNumber } from '../core/amounts.js';
import { dayTotals } from '../core/totals.js';
import { targetsFor } from '../core/targets.js';
import { profileOn, useApp } from '../state.js';
import { SmallRing } from './rings.js';
import { Sheet } from './sheet.js';

/** Where one nutrient came from on this day. */
export function NutrientSheet({ nutrient }) {
  const { date, entries, foods } = useApp();
  const { name, unit } = BY_KEY[nutrient];
  const total = dayTotals(entries, foods)[nutrient];
  const target = targetsFor(profileOn(date))[nutrient];
  const sources = total.sources.filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount);
  const missing = [...new Set(total.missing.map((food) => food.name))];

  return html`
    <${Sheet} title=${name}>
      <div class="nutrient-head">
        <${SmallRing} share=${total.amount / target} />
        <p><strong>${formatNumber(total.amount)} ${unit}</strong> of ${LIMITS.has(nutrient) ? 'at most ' : ''}${formatNumber(target)} ${unit} a day</p>
      </div>
      ${sources.length > 0 && html`
        <ul class="rows">
          ${sources.map(({ entry, food, amount, estimated }) => html`
            <li key=${entry.id} class="row">
              <span class="row-main">${food.name}</span>
              <span class="row-side">${estimated ? '≈ ' : ''}${formatNumber(amount)} ${unit}</span>
              <span class="row-sub">${describeAmount(food, entry.qty, entry.unit)}${estimated ? `, estimated from ${food.match.name}` : ''}</span>
            </li>
          `)}
        </ul>
      `}
      ${!sources.length && html`<p class="empty">Nothing you logged on this day contains it.</p>`}
      ${missing.length > 0 && html`<p class="note">No value known for ${missing.join(', ')}.</p>`}
    <//>
  `;
}
