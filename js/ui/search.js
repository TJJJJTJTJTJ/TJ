import { html, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import { formatNumber } from '../core/amounts.js';
import { loadGenericFoods, searchGeneric } from '../core/generic.js';
import { fold } from '../core/words.js';
import { valueOf } from '../core/totals.js';
import { openSheet, state, useApp } from '../state.js';
import { Sheet } from './sheet.js';

const RECENT = 15;

/** Finds foods by name: ones used before, then the built-in list of generic foods. */
export function SearchSheet({ title = 'Search a food', genericOnly = false, onPick = (food) => openSheet('amount', { food }) }) {
  const { foods } = useApp();
  const [query, setQuery] = useState('');
  const [generic, setGeneric] = useState(null);
  const [failed, setFailed] = useState(false);
  const input = useRef();

  useEffect(() => {
    input.current.focus();
    loadGenericFoods().then(setGeneric, () => setFailed(true));
  }, []);

  const used = useMemo(() => {
    if (genericOnly) return [];
    const words = fold(query).split(' ');
    return [...foods.values()]
      .filter((food) => food.lastUsed && words.every((word) => fold(`${food.name} ${food.brand} ${food.other ?? ''}`).includes(word)))
      .sort((a, b) => b.lastUsed - a.lastUsed)
      .slice(0, RECENT);
  }, [query, foods, genericOnly]);

  const found = useMemo(() => {
    if (!generic || !query.trim()) return [];
    const shown = new Set(used.map((food) => food.id));
    return searchGeneric(generic, query).filter((food) => !shown.has(food.id));
  }, [query, generic, used]);

  // A generic food keeps the spoon weight and amount it was last used with.
  const pick = (food) => onPick(genericOnly ? food : state.foods.get(food.id) ?? food);

  return html`
    <${Sheet} title=${title}>
      <input ref=${input} class="search" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false"
        placeholder="Apfel, Vollkornbrot, milk …" aria-label="Food name" value=${query}
        onInput=${(event) => setQuery(event.currentTarget.value)} />
      ${used.length > 0 && html`
        <h3 class="list-title">${query.trim() ? 'Used before' : 'Recently used'}</h3>
        <${Results} foods=${used} onPick=${pick} />
      `}
      ${found.length > 0 && html`
        <h3 class="list-title">All foods, per 100 g</h3>
        <${Results} foods=${found} onPick=${pick} />
      `}
      ${failed && html`<p class="note">The food list could not be loaded. Check your connection and open the search again.</p>`}
      ${generic && query.trim() && !found.length && !used.length && html`<p class="empty">No food found for “${query.trim()}”. Try a shorter or simpler word.</p>`}
    <//>
  `;
}

const Results = ({ foods, onPick }) => html`
  <ul class="rows">
    ${foods.map((food) => {
      const kcal = valueOf(food, 'kcal');
      return html`
        <li key=${food.id}>
          <button class="row" onClick=${() => onPick(food)}>
            <span class="row-main">${food.name}</span>
            <span class="row-side">${kcal ? `${formatNumber(kcal.per100, 0)} kcal` : 'no data'}</span>
            <span class="row-sub">${food.brand || food.other || ''}</span>
          </button>
        </li>
      `;
    })}
  </ul>
`;
