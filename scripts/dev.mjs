// Local preview. Serves app/ and builds recipes.json on every request,
// so a page reload shows recipe changes right away.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { ROOT, IMAGES_DIR, loadRecipes } from './lib.mjs';

const PORT = Number(process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
};

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try {
    if (path === '/recipes.json') {
      const { recipes, errors } = await loadRecipes();
      for (const e of errors) console.warn(`  ! ${e}`);
      res.writeHead(200, { 'content-type': TYPES['.json'] });
      return res.end(JSON.stringify({ recipes }));
    }
    const file = path.startsWith('/images/')
      ? join(IMAGES_DIR, path.slice('/images/'.length))
      : join(ROOT, 'app', path === '/' ? 'index.html' : path);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
