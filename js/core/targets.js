// Daily needs from the profile.
// Vitamins, minerals, protein, fat, fibre and salt: DGE/ÖGE reference values (dge.de).
// Calories: Mifflin-St Jeor resting energy × the DGE activity level (PAL).

export const ACTIVITIES = [
  { id: 'sitting', label: 'Mostly sitting', hint: 'Desk job, little movement', pal: 1.4 },
  { id: 'mixed', label: 'Sitting, some walking', hint: 'Studying, lab, driving', pal: 1.6 },
  { id: 'standing', label: 'Mostly on your feet', hint: 'Shop, service, trades, nursing', pal: 1.8 },
  { id: 'physical', label: 'Hard physical work', hint: 'Construction, farming', pal: 2.2 },
];
export const SPORT_PAL = 0.3;

// Age bands: 15-18, 19-24, 25-50, 51-64, 65 and older. One number means the same for every band.
const BAND_STARTS = [19, 25, 51, 65];
const MICROS = {
  vitA: { m: [950, 850, 850, 850, 800], f: [800, 700, 700, 700, 700] },
  vitC: { m: [105, 110, 110, 110, 110], f: [90, 95, 95, 95, 95] },
  vitD: { m: 20, f: 20 },
  vitE: { m: 8, f: 8 },
  vitK: { m: [70, 70, 70, 80, 80], f: [60, 60, 60, 65, 65] },
  vitB1: { m: [1.4, 1.3, 1.2, 1.2, 1.1], f: [1.1, 1.0, 1.0, 1.0, 1.0] },
  vitB2: { m: [1.6, 1.4, 1.4, 1.3, 1.3], f: [1.2, 1.1, 1.1, 1.0, 1.0] },
  niacin: { m: [17, 16, 15, 15, 14], f: [13, 13, 12, 11, 11] },
  pantothenic: { m: 5, f: 5 },
  vitB6: { m: 1.6, f: 1.4 },
  biotin: { m: 40, f: 40 },
  folate: { m: 300, f: 300 },
  vitB12: { m: 4, f: 4 },
  potassium: { m: 4000, f: 4000 },
  calcium: { m: [1200, 1000, 1000, 1000, 1000], f: [1200, 1000, 1000, 1000, 1000] },
  magnesium: { m: [330, 350, 350, 350, 350], f: [260, 300, 300, 300, 300] },
  phosphorus: { m: [660, 550, 550, 550, 550], f: [660, 550, 550, 550, 550] },
  iron: { m: 11, f: [16, 16, 16, 14, 14] },
  zinc: { m: 14, f: [11, 8, 8, 8, 8] },
  iodine: { m: 150, f: 150 },
  copper: { m: 1.0, f: 1.0 }, // DGE range 1.0-1.5
  manganese: { m: 2.0, f: 2.0 }, // DGE range 2.0-5.0
};

const band = (age) => {
  const index = BAND_STARTS.findIndex((start) => age < start);
  return index === -1 ? BAND_STARTS.length : index;
};

export function energyNeed({ weight, height, age, gender, activity, sport }) {
  const resting = 10 * weight + 6.25 * height - 5 * age + (gender === 'm' ? 5 : -161);
  const pal = ACTIVITIES.find((a) => a.id === activity).pal + (sport ? SPORT_PAL : 0);
  return Math.round((resting * pal) / 10) * 10;
}

/** Body weight the protein need is based on: extra weight above BMI 25 does not raise it. */
const proteinWeight = ({ weight, height }) => Math.min(weight, 25 * (height / 100) ** 2);

/** Daily target (or maximum, for salt and saturated fat) per nutrient key. */
export function targetsFor(profile) {
  const { age, gender } = profile;
  const kcal = energyNeed(profile);
  const protein = proteinWeight(profile) * (age >= 65 ? 1.0 : 0.8);
  const fat = (kcal * 0.3) / 9;
  const fibre = 30;
  const targets = {
    kcal,
    protein: Math.round(protein),
    fat: Math.round(fat),
    carbs: Math.round((kcal - protein * 4 - fat * 9 - fibre * 2) / 4),
    fibre,
    satfat: Math.round((kcal * 0.1) / 9),
    salt: 6,
  };
  for (const [key, values] of Object.entries(MICROS)) {
    const value = values[gender];
    targets[key] = Array.isArray(value) ? value[band(age)] : value;
  }
  return targets;
}

/** Accepts only plausible adults, so a typo cannot produce absurd targets. */
export function profileProblems({ weight, height, age, gender, activity }) {
  const problems = {};
  if (!(weight >= 30 && weight <= 300)) problems.weight = 'Enter a weight between 30 and 300 kg.';
  if (!(height >= 120 && height <= 230)) problems.height = 'Enter a height between 120 and 230 cm.';
  if (!(Number.isInteger(age) && age >= 18 && age <= 110)) problems.age = 'Enter an age between 18 and 110.';
  if (gender !== 'm' && gender !== 'f') problems.gender = 'Choose one.';
  if (!ACTIVITIES.some((a) => a.id === activity)) problems.activity = 'Choose one.';
  return problems;
}
