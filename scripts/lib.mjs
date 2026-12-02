// Loads and validates every recipe in recipes/*.json.
import { readdir, readFile, access } from 'node:fs/promises';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const RECIPES_DIR = join(ROOT, 'recipes');
export const IMAGES_DIR = join(RECIPES_DIR, 'images');
export const VIDEOS_DIR = join(RECIPES_DIR, 'videos');

export const DEFAULT_SERVINGS = 4;
export const PROTEINS = [
  'kylling', 'kalkun', 'and', 'storfe', 'svin', 'lam', 'vilt',
  'fisk', 'skalldyr', 'egg', 'vegetar', 'vegansk',
];
export const EFFORTS = ['enkel', 'middels', 'krevende'];
export const COURSES = ['hovedrett', 'tilbehør', 'bakst'];
export const SOURCE_TYPES = ['notat', 'bok', 'nettside', 'instagram', 'tiktok', 'youtube', 'annet'];

// Page names the app uses for its own views.
const RESERVED_IDS = ['handleliste', 'tilbehor', 'bakst'];

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Ingredients may be a flat list of items or a list of { group, items }.
// The app always receives the grouped form.
function normalizeIngredients(list) {
  if (!Array.isArray(list)) return list;
  const groups = [];
  let loose = null;
  for (const entry of list) {
    if (entry && Array.isArray(entry.items)) {
      loose = null;
      groups.push({ group: entry.group ?? null, items: entry.items });
    } else {
      if (!loose) {
        loose = { group: null, items: [] };
        groups.push(loose);
      }
      loose.items.push(entry);
    }
  }
  return groups;
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function validate(r, file, errors) {
  const err = (msg) => errors.push(`${file}: ${msg}`);
  const expectedId = basename(file, '.json');

  if (r.id !== expectedId) err(`"id" must be "${expectedId}" (same as the file name)`);
  if (!ID_PATTERN.test(r.id ?? '')) err('"id" must be lowercase a-z, 0-9 and hyphens');
  if (typeof r.title !== 'string' || !r.title.trim()) err('"title" is required');
  // Baked goods give a yield ("1 brød", "8 pizzabunner") instead of servings.
  if (r.yield !== undefined) {
    if (r.servings !== undefined) err('use either "servings" or "yield", not both');
    if (!(typeof r.yield?.amount === 'number' && r.yield.amount > 0) || typeof r.yield?.unit !== 'string' || !r.yield.unit.trim()) {
      err('"yield" must be { "amount": <number>, "unit": "<text>" }, for example { "amount": 1, "unit": "brød" }');
    }
    if (r.course !== 'bakst') err('"yield" is only for "course": "bakst". Other recipes use "servings": 4.');
  } else if (r.servings !== DEFAULT_SERVINGS) {
    err(`"servings" must be ${DEFAULT_SERVINGS}. Scale the amounts to ${DEFAULT_SERVINGS} servings.`);
  }

  const t = r.time ?? {};
  if (!Number.isInteger(t.total) || t.total <= 0) err('"time.total" must be a positive whole number of minutes');
  for (const k of ['active']) {
    if (t[k] !== undefined && (!Number.isInteger(t[k]) || t[k] < 0)) err(`"time.${k}" must be a whole number of minutes`);
  }
  if (Number.isInteger(t.active) && Number.isInteger(t.total) && t.active > t.total) err('"time.active" cannot be larger than "time.total"');

  if (!EFFORTS.includes(r.effort)) err(`"effort" must be one of: ${EFFORTS.join(', ')}`);

  if (!Array.isArray(r.protein) || r.protein.length === 0) err('"protein" must list at least one value');
  else for (const p of r.protein) if (!PROTEINS.includes(p)) err(`unknown protein "${p}". Allowed: ${PROTEINS.join(', ')}`);

  if (r.course !== undefined && !COURSES.includes(r.course)) err(`"course" must be one of: ${COURSES.join(', ')}`);
  if (r.staple !== undefined && typeof r.staple !== 'boolean') err('"staple" must be true or false');
  if (RESERVED_IDS.includes(r.id)) err(`"${r.id}" is a reserved page name in the app. Choose another id.`);
  if (r.tags !== undefined && (!Array.isArray(r.tags) || r.tags.some((x) => typeof x !== 'string'))) err('"tags" must be a list of strings');

  const s = r.source ?? {};
  if (!SOURCE_TYPES.includes(s.type)) err(`"source.type" must be one of: ${SOURCE_TYPES.join(', ')}`);
  if (['nettside', 'instagram', 'tiktok', 'youtube'].includes(s.type) && !s.url) err(`"source.url" is required when source.type is "${s.type}"`);

  if (!Array.isArray(r.ingredients) || r.ingredients.length === 0) err('"ingredients" must not be empty');
  else {
    for (const g of r.ingredients) {
      for (const item of g.items) {
        if (typeof item?.name !== 'string' || !item.name.trim()) err('every ingredient needs a "name"');
        const name = String(item?.name ?? '').trim().toLowerCase();
        // Garlic is always counted in cloves, so the shopping list can add it up.
        if (name === 'hvitløk' && item.amount != null && item.unit !== 'fedd') err('"hvitløk" must use "unit": "fedd"');
        // Salt, pepper and sugar are separate ingredients, so the shopping list merges them.
        if (/\b(salt|pepper|sukker)\b.*\b(og|,)\b.*\b(salt|pepper|sukker)\b|\b(salt|pepper|sukker)\b\s*(og|,)\s*\b(salt|pepper|sukker)\b/.test(name)) {
          err(`ingredient "${item.name}": list salt, pepper and sugar as separate ingredients`);
        }
        if (item?.buy !== undefined && typeof item.buy !== 'boolean') err(`ingredient "${item?.name}": "buy" must be true or false`);
        if (item?.amount !== undefined && item.amount !== null && !(typeof item.amount === 'number' && item.amount > 0)) {
          err(`ingredient "${item?.name}": "amount" must be a positive number or null`);
        }
      }
    }
  }

  if (!Array.isArray(r.steps) || r.steps.length === 0 || r.steps.some((x) => typeof x !== 'string' || !x.trim())) {
    err('"steps" must be a non-empty list of strings');
  }
  if (r.tips !== undefined && (!Array.isArray(r.tips) || r.tips.some((x) => typeof x !== 'string'))) err('"tips" must be a list of strings');
  if (r.added !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(r.added)) err('"added" must be a date in the form YYYY-MM-DD');
}

export async function loadRecipes() {
  const files = (await readdir(RECIPES_DIR)).filter((f) => f.endsWith('.json')).sort();
  const errors = [];
  const recipes = [];

  for (const file of files) {
    let r;
    try {
      r = JSON.parse(await readFile(join(RECIPES_DIR, file), 'utf8'));
    } catch (e) {
      errors.push(`${file}: invalid JSON (${e.message})`);
      continue;
    }
    r.ingredients = normalizeIngredients(r.ingredients);
    validate(r, file, errors);
    if (r.image && !(await exists(join(IMAGES_DIR, r.image)))) {
      errors.push(`${file}: image "${r.image}" not found in recipes/images/`);
    }
    if (r.video && !(await exists(join(VIDEOS_DIR, r.video)))) {
      errors.push(`${file}: video "${r.video}" not found in recipes/videos/`);
    }
    recipes.push(r);
  }

  // Every backed-up video must belong to a recipe, so abandoned downloads do not pile up.
  const used = new Set(recipes.map((r) => r.video).filter(Boolean));
  const videos = (await exists(VIDEOS_DIR)) ? (await readdir(VIDEOS_DIR)).filter((f) => f.endsWith('.mp4')) : [];
  for (const v of videos) {
    if (!used.has(v)) errors.push(`recipes/videos/${v}: no recipe has "video": "${v}". Add the field or delete the file.`);
  }

  // Staples first, then everything else. Each group A–Z.
  recipes.sort((a, b) => Number(!!b.staple) - Number(!!a.staple) || a.title.localeCompare(b.title, 'nb'));
  return { recipes, errors };
}
