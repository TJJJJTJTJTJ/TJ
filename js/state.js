// App state plus every action that changes it. Screens read it through useApp().
import { useEffect, useState } from '../vendor/preact.js';
import { todayKey } from './core/dates.js';
import { describeAmount } from './core/amounts.js';
import * as store from './store.js';

export const state = {
  ready: false,
  date: todayKey(),
  entries: [], // of the shown day, oldest first
  foods: new Map(), // every food ever logged or scanned, by id
  meals: [],
  profiles: [], // oldest first; each applies from its `from` day on
  sheets: [], // open screens, the last one is on top
  toast: null,
};

const listeners = new Set();
function set(patch) {
  Object.assign(state, patch);
  listeners.forEach((listener) => listener());
}

export function useApp() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const listener = () => refresh((n) => n + 1);
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, []);
  return state;
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const byTime = (a, b) => a.time - b.time;

// ---- Start and days ----

export async function start() {
  const [foods, meals, profiles, entries] = await Promise.all([
    store.getAll('foods'),
    store.getAll('meals'),
    store.getAll('profiles'),
    store.entriesOn(state.date),
  ]);
  set({
    ready: true,
    foods: new Map(foods.map((food) => [food.id, food])),
    meals: meals.sort((a, b) => a.name.localeCompare(b.name)),
    profiles,
    entries: entries.sort(byTime),
  });
}

export async function showDay(date) {
  const entries = await store.entriesOn(date);
  set({ date, entries: entries.sort(byTime) });
}

/** The profile that was valid on a day, so changing your weight does not rewrite past days. */
export const profileOn = (date) =>
  state.profiles.filter((profile) => profile.from <= date).pop() ?? state.profiles[0] ?? null;

export async function saveProfile(values) {
  const profile = { ...values, from: state.profiles.length ? todayKey() : '0000-00-00' };
  await store.put('profiles', profile);
  const others = state.profiles.filter((p) => p.from !== profile.from);
  set({ profiles: [...others, profile] });
}

// ---- Foods and entries ----

export async function saveFood(food) {
  await store.put('foods', food);
  set({ foods: new Map(state.foods).set(food.id, food) });
}

export async function logFood(food, qty, unit) {
  const now = Date.now();
  await saveFood({ ...food, lastUsed: now, lastQty: qty, lastUnit: unit });
  await addEntries([{ foodId: food.id, qty, unit }]);
  toast(`Added ${food.name}, ${describeAmount(food, qty, unit)}`);
}

async function addEntries(items) {
  const now = Date.now();
  const entries = items.map(({ foodId, qty, unit }, i) => ({
    id: newId(), date: state.date, time: now + i, foodId, qty, unit,
  }));
  await store.put('entries', ...entries);
  set({ entries: [...state.entries, ...entries] });
}

export async function changeEntry(entry, food) {
  await saveFood({ ...food, lastQty: entry.qty, lastUnit: entry.unit });
  await store.put('entries', entry);
  set({ entries: state.entries.map((e) => (e.id === entry.id ? entry : e)) });
}

export async function removeEntry(entry) {
  await store.remove('entries', entry.id);
  set({ entries: state.entries.filter((e) => e.id !== entry.id) });
  toast(`Removed ${state.foods.get(entry.foodId)?.name ?? 'food'}`, {
    label: 'Undo',
    run: async () => {
      await store.put('entries', entry);
      if (entry.date === state.date) set({ entries: [...state.entries, entry].sort(byTime) });
    },
  });
}

// ---- Meals ----

export async function saveMeal({ id = newId(), name, items }) {
  const meal = { id, name, items };
  await store.put('meals', meal);
  const others = state.meals.filter((m) => m.id !== id);
  set({ meals: [...others, meal].sort((a, b) => a.name.localeCompare(b.name)) });
}

export async function removeMeal(meal) {
  await store.remove('meals', meal.id);
  set({ meals: state.meals.filter((m) => m.id !== meal.id) });
  toast(`Deleted ${meal.name}`, { label: 'Undo', run: () => saveMeal(meal) });
}

export async function logMeal(meal) {
  await addEntries(meal.items);
  toast(`Added ${meal.name}`);
}

// ---- Screens on top of the overview. The phone's back button closes them. ----

let sheetCount = 0;
const sheet = (name, props) => ({ name, props, key: ++sheetCount });

export function openSheet(name, props = {}) {
  history.pushState({ depth: state.sheets.length + 1 }, '');
  hideToast(); // it would cover the new screen
  set({ sheets: [...state.sheets, sheet(name, props)] });
}

export const replaceSheet = (name, props = {}) =>
  set({ sheets: [...state.sheets.slice(0, -1), sheet(name, props)] });

export const closeSheet = () => history.back();
export const closeAllSheets = () => history.go(-state.sheets.length);

window.addEventListener('popstate', (event) => {
  const depth = event.state?.depth ?? 0;
  if (depth < state.sheets.length) set({ sheets: state.sheets.slice(0, depth) });
});

// ---- Short messages at the bottom ----

let toastTimer;
export function toast(text, action = null) {
  clearTimeout(toastTimer);
  set({ toast: { text, action } });
  toastTimer = setTimeout(() => set({ toast: null }), action ? 6000 : 3000);
}
export function hideToast() {
  clearTimeout(toastTimer);
  set({ toast: null });
}

// A home-screen app stays open for days: move on to the new day when it is reopened.
let lastSeen = todayKey();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const today = todayKey();
  if (today !== lastSeen && state.date === lastSeen) showDay(today);
  lastSeen = today;
});
