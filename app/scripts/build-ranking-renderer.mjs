/**
 * Bundle question_types/ranking/renderer.entry.js -> renderer.js
 * Keeps React and MaterialUI as globals injected by formplayer.
 */

import * as esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(appRoot, '..');
const entry = path.join(repoRoot, 'question_types/ranking/renderer.entry.js');
const outfile = path.join(repoRoot, 'question_types/ranking/renderer.js');

await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  outfile,
  absWorkingDir: appRoot,
  nodePaths: [path.join(appRoot, 'node_modules')],
  logLevel: 'info',
  loader: { '.js': 'jsx' },
  banner: {
    js: '/* Generated from renderer.entry.js — edit source and run pnpm run build:ranking-renderer */\n',
  },
});

console.log('Built question_types/ranking/renderer.js');
