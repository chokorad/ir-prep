import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const assets = (await readdir('dist', {recursive: true, withFileTypes: true}))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace(/^dist\//, '/')).sort();
const hash = createHash('sha256');
for (const file of assets) hash.update(file).update(await readFile(`dist${file}`));
const source = await readFile('scripts/sw.js', 'utf8');
await writeFile('dist/sw.js', `const CACHE = 'ir-prep-shell-${hash.digest('hex').slice(0, 16)}';\nconst ASSETS = ${JSON.stringify(assets)};\n${source}`);
