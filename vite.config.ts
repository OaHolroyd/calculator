import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { defineConfig } from 'vite';

const serviceWorkerFile = 'service-worker.js';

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
     * Update the worker after Vite writes the bundles and public files.
     * @param output Output configuration for this bundle.
     * @return A promise that resolves once the offline build is ready.
     */
    async writeBundle(output) {
      await embedPrecache(resolve(output.dir ?? 'dist'));
    },
  }],
});
