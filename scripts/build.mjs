// Validates the recipes and builds the static site into dist/.
// --check: validate only, write nothing.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, IMAGES_DIR, loadRecipes } from './lib.mjs';

const checkOnly = process.argv.includes('--check');
const { recipes, errors } = await loadRecipes();

if (errors.length) {
  console.error(`Found ${errors.length} problem(s) in the recipes:\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`${recipes.length} recipe(s) OK.`);
if (checkOnly) process.exit(0);

const DIST = join(ROOT, 'dist');
await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await cp(join(ROOT, 'app'), DIST, { recursive: true });
await cp(IMAGES_DIR, join(DIST, 'images'), { recursive: true, filter: (src) => !src.endsWith('.gitkeep') });
await writeFile(join(DIST, 'recipes.json'), JSON.stringify({ recipes }));
await writeFile(join(DIST, '.nojekyll'), '');
console.log('Built dist/.');
