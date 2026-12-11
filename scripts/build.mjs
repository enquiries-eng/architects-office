import { build } from 'esbuild';
import { mkdir, rm, cp, writeFile, readFile, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Builds dist/ (Android app), docs/ (GitHub Pages) and single/index.html (one self-contained file).
for (const dir of ['dist', 'docs', 'single']) await rm(dir, { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'esm', target: ['es2022'], outfile: 'dist/app.js', legalComments: 'eof' });

// Single-file version, for sharing as one page.
const js = await readFile('dist/app.js', 'utf8');
const css = await readFile('dist/styles.css', 'utf8');
let single = await readFile('dist/index.html', 'utf8');
single = single
  .replace('<link rel="manifest" href="./manifest.webmanifest">', '')
  .replace('<link rel="icon" href="./icon.svg" type="image/svg+xml">', '')
  .replace('<link rel="stylesheet" href="./styles.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="./app.js"></script>', () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`);
await mkdir('single', { recursive: true });
await writeFile('single/index.html', single);

const assets = [];
for (const [name, ext] of [['app', 'js'], ['styles', 'css']]) {
  const original = `${name}.${ext}`;
  const contents = await readFile('dist/' + original);
  const hashed = `${name}.${createHash('sha256').update(contents).digest('hex').slice(0, 12)}.${ext}`;
  await rename('dist/' + original, 'dist/' + hashed);
  assets.push([original, hashed]);
}
const version = createHash('sha256').update(assets.map(a => a[1]).join()).digest('hex').slice(0, 10);
for (const file of ['index.html', 'sw.js']) {
  let contents = await readFile('dist/' + file, 'utf8');
  for (const [original, hashed] of assets) contents = contents.replaceAll('./' + original, './' + hashed);
  contents = contents.replaceAll('__VERSION__', version);
  await writeFile('dist/' + file, contents);
}
await cp('dist', 'docs', { recursive: true });
await writeFile('docs/.nojekyll', '');
console.log('Built Architects Office into dist/ (Android), docs/ (GitHub Pages) and single/ (one file).');
