import { html, useState } from '../../vendor/preact.js';
import { formatNumber, parseAmount } from '../core/amounts.js';
import { ACTIVITIES, profileProblems, targetsFor } from '../core/targets.js';
import { todayKey } from '../core/dates.js';
import { closeSheet, profileOn, saveProfile, toast } from '../state.js';
import { Sheet } from './sheet.js';
import { icons } from './icons.js';

// iPhones keep the data of a home-screen app apart from the browser tab it was added from.
const inIphoneTab = navigator.standalone === false;

const NUMBERS = [['weight', 'Weight', 'kg'], ['height', 'Height', 'cm'], ['age', 'Age', 'years']];

/** Weight, gender, age, height and activity: everything the daily needs depend on. */
export function ProfileSheet({ firstRun = false }) {
  const saved = profileOn(todayKey());
  const [form, setForm] = useState(() => ({
    gender: saved?.gender ?? null,
    weight: String(saved?.weight ?? ''),
    height: String(saved?.height ?? ''),
    age: String(saved?.age ?? ''),
    activity: saved?.activity ?? null,
    sport: saved?.sport ?? false,
  }));
  const [checked, setChecked] = useState(false);
  const change = (patch) => setForm({ ...form, ...patch });

  const profile = { ...form, weight: parseAmount(form.weight), height: parseAmount(form.height), age: parseAmount(form.age) };
  const problems = profileProblems(profile);
  const complete = Object.keys(problems).length === 0;
  const targets = complete && targetsFor(profile);
  const problem = (key) => checked && problems[key] && html`<p class="error">${problems[key]}</p>`;

  const stepWeight = (by) => change({ weight: String(Math.round(((profile.weight || 70) + by) * 10) / 10) });
  const submit = async (event) => {
    event.preventDefault();
    setChecked(true);
    if (!complete) return;
    await saveProfile(profile);
    if (firstRun) return;
    toast('Daily needs updated');
    closeSheet();
  };

  return html`
    <${Sheet} title="Your profile" closable=${!firstRun}>
      <form class="profile" onSubmit=${submit} novalidate>
        ${firstRun && inIphoneTab && html`
          <p class="install"><strong>Before you start:</strong> tap Share, then “Add to Home Screen”, and open the app from there. It keeps its own diary, separate from this browser tab.</p>
        `}
        ${firstRun && html`<p class="intro">Your daily needs are worked out from this. It stays on this phone, and you can change it any time.</p>`}

        <fieldset>
          <legend>Gender</legend>
          <div class="choices" role="radiogroup" aria-label="Gender">
            ${[['f', 'Female'], ['m', 'Male']].map(([id, label]) => html`
              <button key=${id} type="button" role="radio" aria-checked=${form.gender === id} onClick=${() => change({ gender: id })}>${label}</button>
            `)}
          </div>
          ${problem('gender')}
        </fieldset>

        ${NUMBERS.map(([key, label, unit]) => html`
          <div class="field" key=${key}>
            <label for=${`profile-${key}`}>${label}</label>
            <div class="number">
              ${key === 'weight' && html`<button type="button" class="round" aria-label="Less weight" onClick=${() => stepWeight(-0.5)}><${icons.minus} /></button>`}
              <input id=${`profile-${key}`} inputmode=${key === 'weight' ? 'decimal' : 'numeric'} autocomplete="off" value=${form[key]}
                onInput=${(event) => change({ [key]: event.currentTarget.value })} onFocus=${(event) => event.currentTarget.select()} />
              ${key === 'weight' && html`<button type="button" class="round" aria-label="More weight" onClick=${() => stepWeight(0.5)}><${icons.plus} /></button>`}
              <span class="unit">${unit}</span>
            </div>
            ${problem(key)}
          </div>
        `)}

        <fieldset>
          <legend>Activity</legend>
          <div class="options" role="radiogroup" aria-label="Activity">
            ${ACTIVITIES.map(({ id, label, hint }) => html`
              <button key=${id} type="button" role="radio" aria-checked=${form.activity === id} onClick=${() => change({ activity: id })}>
                <strong>${label}</strong><span>${hint}</span>
              </button>
            `)}
          </div>
          <label class="check">
            <input type="checkbox" checked=${form.sport} onChange=${(event) => change({ sport: event.currentTarget.checked })} />
            <span>I also do sport 4 to 5 times a week, 30 to 60 minutes</span>
          </label>
          ${problem('activity')}
        </fieldset>

        ${targets && html`
          <p class="result"><strong>${formatNumber(targets.kcal)} kcal a day</strong>
            <span>Protein ${targets.protein} g, carbs ${targets.carbs} g, fat ${targets.fat} g</span></p>
        `}
        <button class="primary wide">${firstRun ? 'Start' : 'Save'}</button>
      </form>

      <section class="about">
        <h3>Where the numbers come from</h3>
        <p>Daily needs: <a href="https://www.dge.de/wissenschaft/referenzwerte/" target="_blank" rel="noopener">reference values of the German Nutrition Society (DGE)</a> for healthy people. They do not cover pregnancy, breastfeeding or illness. Calories use the Mifflin-St Jeor formula with the DGE activity levels.</p>
        <p>Products: <a href="https://de.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, made available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database License</a>. Only the barcode number is sent there.</p>
        <p>Generic foods and estimates: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Deutsche Nährstoffdatenbank. Karlsruhe. <a href="https://doi.org/10.25826/Data20251217-134202-0" target="_blank" rel="noopener">DOI: 10.25826/Data20251217-134202-0</a>. Licence <a href="https://creativecommons.org/licenses/by/4.0/deed.en" target="_blank" rel="noopener">CC BY 4.0</a>. Changed for this app: only the nutrients shown here, converted and rounded.</p>
      </section>
    <//>
  `;
}
