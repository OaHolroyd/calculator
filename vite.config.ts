import { createHash } from 'node:crypto';
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { defineConfig } from 'vite';

const serviceWorkerFile = 'service-worker.js';

const thirdPartyLicenses = [
  ['MathLive', 'node_modules/mathlive/LICENSE.txt'],
  ['CortexJS Compute Engine', 'node_modules/@cortex-js/compute-engine/LICENSE'],
  ['Complex.js (bundled by Compute Engine)', 'node_modules/complex.js/LICENSE'],
  ['@arnog/colors (bundled by Compute Engine)', 'licenses/arnog-colors-MIT.txt'],
  ['KaTeX fonts (bundled by MathLive)', 'licenses/katex-OFL.txt'],
  ['Inter font', 'public/fonts/inter/OFL.txt'],
] as const;

/**
 * Include the app license and the notices for the browser bundles, worker, and fonts.
 * @param directory Build output directory published to GitHub Pages.
 * @return Completion of both license files.
 */
async function publishLicenses(directory: string): Promise<void> {
  const [viteLicense, ...notices] = await Promise.all([
    readFile(resolve(import.meta.dirname, 'node_modules/vite/LICENSE.md'), 'utf8'),
    ...thirdPartyLicenses.map(async ([name, path]) => {
      const notice = await readFile(resolve(import.meta.dirname, path), 'utf8');
      return name + '\n\n' + notice.trim();
    }),
  ]);
  const viteCore = viteLicense.split(/^# Licenses of bundled dependencies/m, 1)[0].trim();
  const text = ['Calculator third-party notices', ...notices, 'Vite module-preload polyfill\n\n' + viteCore];
  await Promise.all([
    copyFile(resolve(import.meta.dirname, 'LICENSE'), join(directory, 'LICENSE.txt')),
    writeFile(join(directory, 'THIRD-PARTY-NOTICES.txt'), text.join('\n\n') + '\n'),
  ]);
}

/**
 * Embed the generated app files and their content revision in the service worker.
 * @param directory Build output directory containing the app and worker.
 * @return A promise that resolves once the worker has been updated.
 */
async function embedPrecache(directory: string): Promise<void> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && entry.name !== serviceWorkerFile) {
      const path = relative(directory, join(entry.parentPath, entry.name));
      files.push(path.split(sep).join('/'));
    }
  }
  files.sort();

  const hash = createHash('sha256');
  const workerPath = join(directory, serviceWorkerFile);
  const worker = await readFile(workerPath, 'utf8');
  hash.update(worker);
  for (const file of files) {
    const contents = await readFile(join(directory, file));
    hash.update(JSON.stringify([file, createHash('sha256').update(contents).digest('hex')]));
  }

  const precache = { revision: hash.digest('hex'), files };
  await writeFile(workerPath, `const PRECACHE = ${JSON.stringify(precache)};\n${worker}`);
}

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        'service-worker': resolve(import.meta.dirname, 'src/service-worker.ts'),
      },
      output: {
        /**
         * Place the worker at the app root so it can serve the entire app.
         * @param chunk Entry chunk being named.
         * @return Output path for the chunk.
         */
        entryFileNames(chunk) {
          return chunk.name === 'service-worker' ? serviceWorkerFile : 'assets/[name]-[hash].js';
        },
      },
    },
  },
  plugins: [{
    name: 'calculator-precache',
    apply: 'build',
    /**
     * Publish notices and update the worker after Vite writes the bundles and public files.
     * @param output Output configuration for this bundle.
     * @return A promise that resolves once the offline build is ready.
     */
    async writeBundle(output) {
      const directory = resolve(output.dir ?? 'dist');
      await publishLicenses(directory);
      await embedPrecache(directory);
    },
  }],
});
