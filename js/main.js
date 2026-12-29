import { html, render, useEffect } from '../vendor/preact.js';
import { hideToast, openSheet, start, useApp } from './state.js';
import { Overview } from './ui/overview.js';
import { ScanSheet } from './ui/scan.js';
import { AmountSheet } from './ui/amount.js';
import { SearchSheet } from './ui/search.js';
import { MealSheet, MealsSheet } from './ui/meals.js';
import { NutrientSheet } from './ui/nutrient.js';
import { ProfileSheet } from './ui/profile.js';
import { icons } from './ui/icons.js';
import { keepUpToDate } from './update.js';

const SHEETS = {
  scan: ScanSheet, amount: AmountSheet, search: SearchSheet, meals: MealsSheet,
  meal: MealSheet, nutrient: NutrientSheet, profile: ProfileSheet,
};

function App() {
  const { ready, profiles, sheets, toast } = useApp();
  const covered = sheets.length > 0;
  useEffect(() => {
    document.documentElement.classList.toggle('is-covered', covered);
  }, [covered]);

  if (!ready) return null;
  if (!profiles.length) return html`<${ProfileSheet} firstRun=${true} />`;
  return html`
    <div class="home" inert=${covered}>
      <main><${Overview} /></main>
      <nav class="add-bar" aria-label="Add food">
        <button onClick=${() => openSheet('search')}><${icons.search} /><span>Search</span></button>
        <button class="scan-button" onClick=${() => openSheet('scan')}><${icons.scan} /><span>Scan</span></button>
        <button onClick=${() => openSheet('meals')}><${icons.meals} /><span>Meals</span></button>
      </nav>
    </div>
    ${sheets.map(({ name, props, key }, i) => html`
      <div key=${key} inert=${i < sheets.length - 1}><${SHEETS[name]} ...${props} /></div>
    `)}
    ${toast && html`
      <div class="toast" role="status">
        <span>${toast.text}</span>
        ${toast.action && html`<button onClick=${() => { hideToast(); toast.action.run(); }}>${toast.action.label}</button>`}
      </div>
    `}
  `;
}

const root = document.getElementById('app');
start().then(
  () => {
    render(html`<${App} />`, root);
    keepUpToDate();
  },
  () => (root.innerHTML = '<p class="fatal">This browser blocks local storage, so the app cannot remember anything. Turn off private browsing and open it again.</p>'),
);
navigator.storage?.persist?.(); // ask the browser not to clear the diary when space runs low
